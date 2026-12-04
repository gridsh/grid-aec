/**
 * Stairs that join two floors (LVL-3, decided in LVL-2).
 *
 * A stair is stated once, as a designed object: the floor it starts on, the floor it ends on, its
 * width and its walking line (`Stair` in the schema). Everything else is worked out here, once,
 * for every view and check that reads a stair:
 *
 * - the rise, from the two floors' levels (LVL-1) and the floor offsets of the rooms it starts
 *   and ends in (LVL-7);
 * - the number of risers (the plan's, when it states one), their height, the going and the
 *   pitch;
 * - the flights and landings on plan, the riser lines across them, and the steps in 3D;
 * - the room it leaves from and the room it arrives in, which join the two floors for the
 *   way-out check (`floorJoins`).
 *
 * The walking line runs down the middle of the flight. Each point between its ends is a turn,
 * with a square landing as wide as the flight centred on it. Every flight has at least one tread,
 * and its last riser rises onto the landing or the floor above, so a stair of n risers has n
 * minus its flights of treads. Nothing here judges a riser or a going: that is for a check that
 * applies a figure from a building code, in `packages/rules`.
 *
 * LVL-35: a stair with `arc` is curved, or spiral when it turns a whole turn or more: one flight
 * round its centre, its walking line the arc from its foot to its head, its risers radial lines
 * across it and its outline the sector of a ring as wide as the stair. Its going is measured on
 * the walking line. Every stair whose going is shallower than Grid's own `stairGoingLeast` is
 * questioned (`stair/going-short`): treads that short are a ladder or an escalator drawn as a stair.
 * A ladder or an escalator (`kind`) is laid out the same way and never asked about its going.
 *
 * Pure, total and never throws: a stair that cannot be laid out is left out and its problem said.
 */

import type { FloorPlan, PlanIndex, Stair } from './plan'
import type { StairKind } from '../types/floorplan'
import { indexPlan } from './plan'
import { planFloors, planForFloor, wholePlan } from './floors'
import { floorElevations } from './elevations'
import { roomFloorOffset } from './steps'
import { tryRoomPolygon } from './room'
import type { Vec2 } from './vec2'
import { add, area, distance, fromTuple, normalize, perp, scale, sub } from './vec2'
import { limit, tolerance } from './tolerances'
import { metresText } from './rounding'
import { pointSaid } from './issueWords'
import { stairQuestions } from './stairChecks'
import type { Said } from '../messages/say'
import { english, joined, name as idName, num, said } from '../messages/say'

/** A line across the flight, from its left edge to its right, looking up the stair. */
export type RiserLine = readonly [Vec2, Vec2]

export interface StairFlight {
  /** The flight on plan: a rectangle as wide as the stair, counter-clockwise. */
  readonly outline: readonly Vec2[]
  /** Its stretch of the walking line, from its lower end to its upper end. */
  readonly from: Vec2
  readonly to: Vec2
  /** How many risers it climbs. Its first rises from the floor or landing below. */
  readonly risers: number
  /** How many of the stair's risers lie below it. */
  readonly risersBelow: number
  /** The depth of each of its treads, in metres. */
  readonly going: number
  /** Every riser's line, from the bottom: the first at `from`, the last at `to`. */
  readonly riserLines: readonly RiserLine[]
  /**
   * LVL-35: a curved flight's circle: its walking line runs round `centre` at `radius` from the
   * angle `start` (radians, from the plan's x axis, counter-clockwise) through `sweep` (radians,
   * signed, counter-clockwise positive) up the stair. `outline`'s sides are traced along it.
   * Absent on a straight flight.
   */
  readonly curve?: StairCurve
}

/** LVL-35: the circle a curved flight's walking line runs round, up the stair. */
export interface StairCurve {
  readonly centre: Vec2
  readonly radius: number
  readonly start: number
  readonly sweep: number
}

/** LVL-35: the point at `angle` round a curve's centre, `radius` from it. */
export function onStairCurve(curve: StairCurve, angle: number, radius: number = curve.radius): Vec2 {
  return { x: curve.centre.x + radius * Math.cos(angle), y: curve.centre.y + radius * Math.sin(angle) }
}

/** LVL-35: the angles a curve's edge is traced at from `from` to `to`, both included, no step wider than `arcStep`. */
export function stairCurveAngles(from: number, to: number): number[] {
  const steps = Math.max(1, Math.ceil(Math.abs(to - from) / tolerance('arcStep')))
  return Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps)
}

export interface StairLanding {
  /** A square as wide as the flight, centred on a turn of the walking line, counter-clockwise. */
  readonly outline: readonly Vec2[]
  /** How many of the stair's risers lie below it: its floor stands that many risers up. */
  readonly risersBelow: number
}

/** Where a stair starts or ends: the floor, and the room there, if any holds the end. */
export interface StairEnd {
  readonly floor: string
  readonly room: string | null
  /** The end of the walking line on that floor. */
  readonly at: Vec2
  /** The height of the floor there, in metres from the ground floor's level: storey and room offset. */
  readonly level: number
}

export interface StairLayout {
  readonly id: string
  readonly name: string
  /** LVL-35: a stair, a ladder or an escalator (LVL-54: or an inclined lift or a stair-lift), as the plan states it; a stair when it states none. */
  readonly kind: StairKind
  /** As stated: the floor the walking line starts on, and the one it ends on. */
  readonly from: string
  readonly to: string
  /** The lower and the upper end, whichever of `from` and `to` each is. */
  readonly lower: StairEnd
  readonly upper: StairEnd
  readonly width: number
  /** The walking line, from the lower end to the upper end. */
  readonly line: readonly Vec2[]
  /** How far it climbs, in metres. */
  readonly rise: number
  readonly risers: number
  /** Whether the plan states the number of risers, or Grid worked it out. */
  readonly risersStated: boolean
  /** The height of each riser, in metres. */
  readonly riserHeight: number
  /** The depth of the shortest tread, in metres: every flight's going is at least this. */
  readonly going: number
  /** The steepest flight's pitch, in degrees from the horizontal. */
  readonly pitch: number
  readonly flights: readonly StairFlight[]
  readonly landings: readonly StairLanding[]
  /** The plan area of its flights and landings, in square metres, counted once for the stair. */
  readonly footprint: number
}

export type StairProblemCode =
  | 'stair/unknown-floor'
  | 'stair/same-floor'
  | 'stair/no-rise'
  | 'stair/run-too-short'
  | 'stair/too-few-risers'
  | 'stair/end-in-no-room'
  | 'stair/duplicate-id'
  | 'stair/arc-ends-apart'
  | 'stair/arc-too-tight'
  | 'stair/going-short'
  | 'stair/steps-off-stride'
  | 'stair/crosses-wall'
  | 'stair/outside-rooms'
  | 'stair/headroom-short'

/** Why a stair is left out, or what is worth a look on one that is laid out. */
export interface StairProblem {
  readonly stair: string
  readonly code: StairProblemCode
  /** An error leaves the stair out; a warning keeps it and says what is worth a look. */
  readonly severity: 'error' | 'warning'
  /** The sentence in English, made from `said`. */
  readonly message: string
  /** MSG-11: the sentence by its key and values (`issue.<code>`). */
  readonly said: Said
}

const problem = (stair: string, code: StairProblemCode, severity: StairProblem['severity'], sentence: Said): StairProblem => ({
  stair,
  code,
  severity,
  message: english(sentence),
  said: sentence
})

export interface PlanStairs {
  /** Every stair that could be laid out, in the plan's order. */
  readonly stairs: readonly StairLayout[]
  readonly problems: readonly StairProblem[]
}

const NO_STAIRS: PlanStairs = { stairs: [], problems: [] }

/** The most risers a stair is tried with when the plan states none: a 100 m climb at 0.17 m a riser. */
const MOST_RISERS = 600

/**
 * Treads for each flight: at least one each, `treads` in all, shared as the lengths are, so the
 * goings come out as near alike as whole treads allow.
 */
function shareTreads(lengths: readonly number[], treads: number): number[] {
  const total = lengths.reduce((a, b) => a + b, 0)
  const counts = lengths.map((l) => Math.max(1, Math.round((l * treads) / total)))
  const going = (i: number): number => lengths[i]! / counts[i]!
  let sum = counts.reduce((a, b) => a + b, 0)
  while (sum > treads) {
    // Take a tread from the flight whose treads are shortest, keeping one on each.
    let pick = -1
    for (let i = 0; i < counts.length; i++) if (counts[i]! > 1 && (pick < 0 || going(i) < going(pick))) pick = i
    if (pick < 0) break
    counts[pick]!--
    sum--
  }
  while (sum < treads) {
    // Give one to the flight whose treads are longest.
    let pick = 0
    for (let i = 1; i < counts.length; i++) if (going(i) > going(pick)) pick = i
    counts[pick]!++
    sum++
  }
  return counts
}

/**
 * The number of risers when the plan states none: the one that brings twice the riser plus the
 * mean going nearest the stride (`stairStepLength`). At least two per flight, one tread each.
 */
function workedRisers(rise: number, lengths: readonly number[]): number {
  const flights = lengths.length
  const run = lengths.reduce((a, b) => a + b, 0)
  const stride = limit('stairStepLength')
  let best = 2 * flights
  let bestScore = Infinity
  for (let n = 2 * flights; n <= MOST_RISERS; n++) {
    const score = Math.abs((2 * rise) / n + run / (n - flights) - stride)
    if (score < bestScore) {
      best = n
      bestScore = score
    }
  }
  return best
}

/** A rectangle along `from`→`to`, `half` either side, counter-clockwise. */
function band(from: Vec2, to: Vec2, half: number): Vec2[] {
  const side = scale(perp(normalize(sub(to, from))), half)
  return [sub(from, side), sub(to, side), add(to, side), add(from, side)]
}

/** A square of side `2·half` centred on `at`, its sides along `dir`, counter-clockwise. */
function square(at: Vec2, dir: Vec2, half: number): Vec2[] {
  const along = scale(dir, half)
  return band(sub(at, along), add(at, along), half)
}

/** Even-odd ray cast. */
export function contains(polygon: readonly Vec2[], point: Vec2): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!
    const b = polygon[j]!
    if (a.y > point.y !== b.y > point.y) {
      const x = a.x + ((point.y - a.y) * (b.x - a.x)) / (b.y - a.y)
      if (point.x < x) inside = !inside
    }
  }
  return inside
}

/** One floor's rooms that can be drawn, with their outlines, smallest first. */
interface FloorRooms {
  readonly rooms: readonly { readonly id: string; readonly outline: readonly Vec2[]; readonly offset: number }[]
}

function floorRooms(plan: FloorPlan, floor: string, broken: (slice: FloorPlan) => ReadonlySet<string>): FloorRooms {
  const slice = planForFloor(plan, floor)
  const index: PlanIndex = indexPlan(slice)
  const left = broken(slice)
  const rooms = slice.rooms.flatMap((room) => {
    if (left.has(room.id)) return []
    const outline = tryRoomPolygon(room, index)
    return outline === null ? [] : [{ id: room.id, outline, offset: roomFloorOffset(room), size: area(outline) }]
  })
  // The smallest room that holds a point is the one there: a lift pod inside a hall.
  rooms.sort((a, b) => a.size - b.size)
  return { rooms }
}

/**
 * The room an end of the walking line stands in: the one that holds the end, or, when the end
 * sits on a wall's face or a room's edge, the point a step past it, away from the stair.
 */
function roomAt(found: FloorRooms, at: Vec2, away: Vec2): { id: string; offset: number } | null {
  const step = tolerance('stepPastFace')
  for (const point of [at, add(at, scale(away, step))]) {
    const room = found.rooms.find((r) => contains(r.outline, point))
    if (room !== undefined) return { id: room.id, offset: room.offset }
  }
  return null
}

/** The direction from `b` to `a`, or none when they coincide. */
const away = (a: Vec2, b: Vec2): Vec2 => (distance(a, b) > 0 ? normalize(sub(a, b)) : { x: 0, y: 0 })

const known = (value: number): boolean => Number.isFinite(value) && Math.abs(value) <= tolerance('largest')

/**
 * Lays out one stair from its two ends' levels. Null, with the problem said, when it cannot be.
 */
function layOut(
  stair: Stair,
  name: string,
  ends: { readonly from: StairEnd; readonly to: StairEnd },
  problems: StairProblem[]
): StairLayout | null {
  const id = idName(stair.id)
  const fail = (code: StairProblemCode, sentence: Said): null => {
    problems.push(problem(stair.id, code, 'error', sentence))
    return null
  }
  const upward = ends.to.level >= ends.from.level
  const lower = upward ? ends.from : ends.to
  const upper = upward ? ends.to : ends.from
  const rise = upper.level - lower.level
  if (rise < tolerance('sameFloorLevel')) {
    return fail('stair/no-rise', said('issue.stair/no-rise', { stair: id }))
  }

  // From the lower end up, so every figure below reads upwards.
  const stated = stair.run.map(fromTuple)
  const line = upward ? stated : [...stated].reverse()
  const half = stair.width / 2
  const turns = line.length - 2
  const flightsAt: { from: Vec2; to: Vec2; dir: Vec2 }[] = []
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i]!
    const b = line[i + 1]!
    const length = distance(a, b)
    const cut = (i > 0 ? half : 0) + (i < line.length - 2 ? half : 0)
    if (length - cut < tolerance('lineInside')) {
      const why = cut > 0 ? said('issue.stair/run-too-short.landings', { width: num(metresText(stair.width)) }) : said('issue.stair/run-too-short.tread')
      return fail('stair/run-too-short', said('issue.stair/run-too-short', { stair: id, length: num(metresText(length)), why }))
    }
    const dir = normalize(sub(b, a))
    flightsAt.push({ from: i > 0 ? add(a, scale(dir, half)) : a, to: i < line.length - 2 ? sub(b, scale(dir, half)) : b, dir })
  }
  const lengths = flightsAt.map((f) => distance(f.from, f.to))
  const fewest = 2 * flightsAt.length
  const risersStated = stair.risers !== undefined
  const risers = stair.risers ?? workedRisers(rise, lengths)
  if (risers < fewest) {
    const flights = flightsAt.length
    return fail(
      'stair/too-few-risers',
      said('issue.stair/too-few-risers', {
        stair: id,
        risers: said(risers === 1 ? 'issue.stair/too-few-risers.risers.one' : 'issue.stair/too-few-risers.risers.many', { n: risers }),
        flights: said(flights === 1 ? 'issue.stair/too-few-risers.flights.one' : 'issue.stair/too-few-risers.flights.many', { n: flights }),
        fewest
      })
    )
  }
  const treads = shareTreads(lengths, risers - flightsAt.length)
  const riserHeight = rise / risers

  const flights: StairFlight[] = []
  const landings: StairLanding[] = []
  let below = 0
  flightsAt.forEach((flight, i) => {
    const going = lengths[i]! / treads[i]!
    const side = scale(perp(flight.dir), half)
    const riserLines: RiserLine[] = []
    for (let k = 0; k <= treads[i]!; k++) {
      const at = add(flight.from, scale(flight.dir, k * going))
      riserLines.push([add(at, side), sub(at, side)])
    }
    flights.push({
      outline: band(flight.from, flight.to, half),
      from: flight.from,
      to: flight.to,
      risers: treads[i]! + 1,
      risersBelow: below,
      going,
      riserLines
    })
    below += treads[i]! + 1
    if (i < turns) landings.push({ outline: square(line[i + 1]!, flight.dir, half), risersBelow: below })
  })
  const going = Math.min(...flights.map((f) => f.going))
  const pitch = (Math.atan2(riserHeight, going) * 180) / Math.PI

  return {
    id: stair.id,
    name,
    kind: stair.kind ?? 'stair',
    from: stair.from,
    to: stair.to,
    lower,
    upper,
    width: stair.width,
    line,
    rise,
    risers,
    risersStated,
    riserHeight,
    going,
    pitch,
    flights,
    landings,
    footprint: [...flights.map((f) => area(f.outline)), ...landings.map((l) => area(l.outline))].reduce((a, b) => a + b, 0)
  }
}

/** A point for a sentence. */
const pointAt = (p: Vec2): Said => pointSaid(metresText(p.x, 3), metresText(p.y, 3))

/**
 * LVL-35: the walking line of a curved stair as stated, from `run`'s first point round its
 * centre, traced at every `arcStep` at most; null when its end is off the arc or it curves
 * tighter than half its width, with the problem said.
 */
function curvedLine(stair: Stair & { readonly arc: NonNullable<Stair['arc']> }, problems: StairProblem[]): Vec2[] | null {
  const centre = fromTuple(stair.arc.centre)
  const foot = fromTuple(stair.run[0]!)
  const head = fromTuple(stair.run[stair.run.length - 1]!)
  const radius = distance(centre, foot)
  const id = idName(stair.id)
  if (radius - stair.width / 2 < tolerance('lineInside')) {
    problems.push(
      problem(stair.id, 'stair/arc-too-tight', 'error', said('issue.stair/arc-too-tight', { stair: id, centre: pointAt(centre), radius: num(metresText(radius)), width: num(metresText(stair.width)) }))
    )
    return null
  }
  const start = Math.atan2(foot.y - centre.y, foot.x - centre.x)
  const sweep = (stair.arc.sweep * Math.PI) / 180
  const curve: StairCurve = { centre, radius, start, sweep }
  const meant = onStairCurve(curve, start + sweep)
  const apart = distance(meant, head)
  if (apart > tolerance('arcEnds')) {
    problems.push(
      problem(
        stair.id,
        'stair/arc-ends-apart',
        'error',
        said('issue.stair/arc-ends-apart', { stair: id, sweep: num(String(stair.arc.sweep)), centre: pointAt(centre), meant: pointAt(meant), end: pointAt(head), apart: num(metresText(apart)) })
      )
    )
    return null
  }
  return stairCurveAngles(start, start + sweep).map((angle) => onStairCurve(curve, angle))
}

/**
 * LVL-35: lays out a curved stair as one flight round its centre, from its lower end up: radial
 * riser lines from its left edge to its right looking up, the going on the walking line, and an
 * outline that is the sector of a ring as wide as the stair (a whole ring, closed at its foot,
 * when it turns a whole turn or more).
 */
function layOutCurved(
  stair: Stair & { readonly arc: NonNullable<Stair['arc']> },
  name: string,
  ends: { readonly from: StairEnd; readonly to: StairEnd },
  stated: readonly Vec2[],
  problems: StairProblem[]
): StairLayout | null {
  const id = idName(stair.id)
  const upward = ends.to.level >= ends.from.level
  const lower = upward ? ends.from : ends.to
  const upper = upward ? ends.to : ends.from
  const rise = upper.level - lower.level
  if (rise < tolerance('sameFloorLevel')) {
    problems.push(problem(stair.id, 'stair/no-rise', 'error', said('issue.stair/no-rise', { stair: id })))
    return null
  }
  const centre = fromTuple(stair.arc.centre)
  const radius = distance(centre, stated[0]!)
  const sweepStated = (stair.arc.sweep * Math.PI) / 180
  const footAngle = Math.atan2(stated[0]!.y - centre.y, stated[0]!.x - centre.x)
  const curve: StairCurve = upward ? { centre, radius, start: footAngle, sweep: sweepStated } : { centre, radius, start: footAngle + sweepStated, sweep: -sweepStated }
  const line = upward ? [...stated] : [...stated].reverse()
  const length = radius * Math.abs(curve.sweep)
  const risersStated = stair.risers !== undefined
  const risers = stair.risers ?? workedRisers(rise, [length])
  if (risers < 2) {
    problems.push(
      problem(
        stair.id,
        'stair/too-few-risers',
        'error',
        said('issue.stair/too-few-risers', {
          stair: id,
          risers: said('issue.stair/too-few-risers.risers.one', { n: risers }),
          flights: said('issue.stair/too-few-risers.flights.one', { n: 1 }),
          fewest: 2
        })
      )
    )
    return null
  }
  const treads = risers - 1
  const going = length / treads
  const riserHeight = rise / risers
  const half = stair.width / 2
  // Looking up the stair, its left is towards the centre when it turns counter-clockwise.
  const [left, right] = curve.sweep > 0 ? [radius - half, radius + half] : [radius + half, radius - half]
  const riserLines: RiserLine[] = []
  for (let k = 0; k <= treads; k++) {
    const angle = curve.start + (curve.sweep * k) / treads
    riserLines.push([onStairCurve(curve, angle, left), onStairCurve(curve, angle, right)])
  }
  // Counter-clockwise: the outer edge the way the angle grows, then the inner edge back.
  const whole = Math.abs(curve.sweep) >= 2 * Math.PI
  const lo = whole ? curve.start : Math.min(curve.start, curve.start + curve.sweep)
  const hi = whole ? curve.start + 2 * Math.PI : Math.max(curve.start, curve.start + curve.sweep)
  const outline = [
    ...stairCurveAngles(lo, hi).map((angle) => onStairCurve(curve, angle, radius + half)),
    ...stairCurveAngles(hi, lo).map((angle) => onStairCurve(curve, angle, radius - half))
  ]
  const flight: StairFlight = {
    outline,
    from: line[0]!,
    to: line[line.length - 1]!,
    risers,
    risersBelow: 0,
    going,
    riserLines,
    curve
  }
  return {
    id: stair.id,
    name,
    kind: stair.kind ?? 'stair',
    from: stair.from,
    to: stair.to,
    lower,
    upper,
    width: stair.width,
    line,
    rise,
    risers,
    risersStated,
    riserHeight,
    going,
    pitch: (Math.atan2(riserHeight, going) * 180) / Math.PI,
    flights: [flight],
    landings: [],
    footprint: Math.min(2 * Math.PI, Math.abs(curve.sweep)) * radius * stair.width
  }
}

/** What validation leaves out of a floor's slice, without the checks that read the whole plan. */
export type BrokenOnFloor = (slice: FloorPlan) => ReadonlySet<string>

/**
 * Every stair in the plan, laid out, and what stands in the way of the rest. A floor's slice
 * (`planForFloor`) reads the stairs of the plan it was cut from that start or end on its floor.
 *
 * `broken` says which rooms of a floor cannot be drawn: they hold no end of a stair. The
 * validation passes its own answer, so this never asks it again.
 */
export function planStairs(plan: FloorPlan, broken: BrokenOnFloor): PlanStairs {
  const { whole, floor: sliceFloor } = wholePlan(plan)
  const stairs = whole.stairs ?? []
  if (stairs.length === 0) return NO_STAIRS
  const floors = new Map(planFloors(whole).map((f) => [f.id, f] as const))
  const elevations = floorElevations(whole)
  const roomsOn = new Map<string, FloorRooms>()
  const rooms = (floor: string): FloorRooms => {
    let found = roomsOn.get(floor)
    if (found === undefined) {
      found = floorRooms(whole, floor, broken)
      roomsOn.set(floor, found)
    }
    return found
  }

  const laidOut: StairLayout[] = []
  const problems: StairProblem[] = []
  const seen = new Set<string>()
  for (const stair of stairs) {
    if (sliceFloor !== null && stair.from !== sliceFloor && stair.to !== sliceFloor) continue
    const name = stair.name ?? stair.id
    if (seen.has(stair.id)) {
      problems.push(problem(stair.id, 'stair/duplicate-id', 'error', said('issue.stair/duplicate-id', { stair: idName(stair.id) })))
      continue
    }
    seen.add(stair.id)
    const unknown = [stair.from, stair.to].filter((id) => !floors.has(id))
    if (unknown.length > 0) {
      const floorsNamed = joined([...new Set(unknown)].map((floor) => idName(floor)), 'join.and')
      problems.push(problem(stair.id, 'stair/unknown-floor', 'error', said('issue.stair/unknown-floor', { stair: idName(stair.id), floors: floorsNamed })))
      continue
    }
    if (stair.from === stair.to) {
      const floor = idName(floors.get(stair.from)!.name || stair.from)
      problems.push(problem(stair.id, 'stair/same-floor', 'error', said('issue.stair/same-floor', { stair: idName(stair.id), floor })))
      continue
    }
    const stated = stair.run.map(fromTuple)
    const arcSound = stair.arc === undefined || (known(stair.arc.centre[0]) && known(stair.arc.centre[1]))
    if (!stated.every((p) => known(p.x) && known(p.y)) || !known(stair.width) || !arcSound) {
      problems.push(problem(stair.id, 'stair/run-too-short', 'error', said('issue.stair/run-too-short.tooLarge', { stair: idName(stair.id) })))
      continue
    }
    // LVL-35: a curved stair's walking line is its arc, traced; its ends step away along it.
    const curved = stair.arc === undefined ? null : curvedLine({ ...stair, arc: stair.arc }, problems)
    if (stair.arc !== undefined && curved === null) continue
    const points = curved ?? stated
    // An end's room: the one the walking line's end stands in, stepping away from the stair.
    const first = points[0]!
    const last = points[points.length - 1]!
    const end = (floor: string, at: Vec2, outward: Vec2): StairEnd => {
      const room = roomAt(rooms(floor), at, outward)
      return { floor, room: room?.id ?? null, at, level: (elevations.floors.get(floor)?.floorLevel ?? 0) + (room?.offset ?? 0) }
    }
    const ends = {
      from: end(stair.from, first, away(first, points[1]!)),
      to: end(stair.to, last, away(last, points[points.length - 2]!))
    }
    const layout = stair.arc === undefined ? layOut(stair, name, ends, problems) : layOutCurved({ ...stair, arc: stair.arc }, name, ends, points, problems)
    if (layout === null) continue
    laidOut.push(layout)
    // A ladder's rungs and an escalator's steps are not treads to walk: only a stair is asked.
    // LVL-54: a stair-lift's treads are walked, so it is asked as a stair is.
    if ((layout.kind === 'stair' || layout.kind === 'stair-lift') && layout.going < limit('stairGoingLeast')) {
      problems.push(
        problem(stair.id, 'stair/going-short', 'warning', said('issue.stair/going-short', { stair: idName(stair.id), going: num(metresText(layout.going)), least: num(metresText(limit('stairGoingLeast'))) }))
      )
    }
    for (const side of [layout.lower, layout.upper]) {
      if (side.room !== null) continue
      const floorName = floors.get(side.floor)!.name || side.floor
      const key = side === layout.lower ? 'issue.stair/end-in-no-room' : 'issue.stair/end-in-no-room.arrives'
      problems.push(problem(stair.id, 'stair/end-in-no-room', 'warning', said(key, { stair: idName(stair.id), floor: idName(floorName) })))
    }
    // LVL-48: stated risers off the stride, a flight through a wall, a flight in open air.
    for (const asked of stairQuestions(layout, whole, rooms)) problems.push(problem(stair.id, asked.code, 'warning', asked.said))
  }
  return { stairs: laidOut, problems }
}
