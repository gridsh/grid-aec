/**
 * Parking bays and ramps (CNT-19, C29; lab EL-11): where each bay lies, how many each floor holds
 * and by which numbers, and each ramp's two levels, its run and its slope, worked out once for
 * every view, measure and check that reads them.
 *
 * A bay is a thing of its own: never a room (it closes no outline and takes nothing off a room's
 * area) and never a wall. A ramp is a way for vehicles between two floors, stated once across them
 * as a stair is (LVL-3): the two levels it joins are its floors' levels in metres (LVL-1,
 * `floorElevations`), its length runs along its middle line, and its slope is the rise over that
 * length, in percent. A slope the plan states is kept beside the worked one and never replaces it.
 * LVL-39: an end of a ramp may state its own level (`fromLevel`, `toLevel`), the ground there
 * (`fromGround`, `toGround`) or a named spot level of the site (`fromPoint`, `toPoint`) instead of
 * reading its floor's, so a ramp from a footway needs no floor written to hold the footway's level.
 * Whether a car can turn into a bay or up a ramp is a swept-path check: these make one possible,
 * and nothing here makes it.
 *
 * Pure: a plan in, shapes, counts, figures and issues out. Never throws on a plan the schema reads.
 */

import { BAY_KINDS_STATED, type Bay, type BayKindStated, type Ramp, type RampSegment, type RampUse } from '../types/floorplan'
import type { FloorPlan } from './plan'
import { floorOf, floorsHoldingOnlyALevel, planFloors, wholePlan } from './floors'
import { floorElevations } from './elevations'
import { groundSurface } from './groundSurface'
import { intersectionArea, ringOf } from './polygons'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { add, distance, fromTuple, normalize, perp, scale, sub } from './vec2'
import { areaText, fixedText, metresText } from './rounding'
import { english, name, num, said, type Said } from '../messages/say'
import { withSaid } from './issueWords'
import { likelyId } from '../types/nearest'
import type { Issue } from './validate'

export type { Bay, Ramp } from '../types/floorplan'

// ── Bays ─────────────────────────────────────────────────────────────────────────────────────

/**
 * The floor a bay covers, counter-clockwise: its width across its own x and its length along its
 * own y, turned `turn` degrees counter-clockwise about its middle.
 */
export function bayFootprint(bay: Pick<Bay, 'at' | 'width' | 'length' | 'turn'>): Vec2[] {
  const [x, y] = bay.at
  const turn = ((bay.turn ?? 0) * Math.PI) / 180
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const w = bay.width / 2
  const l = bay.length / 2
  const corner = (u: number, v: number): Vec2 => ({ x: x + c * u - s * v, y: y + s * u + c * v })
  return [corner(-w, -l), corner(w, -l), corner(w, l), corner(-w, l)]
}

/** A bay whose numbers Grid can build: every one finite and within `largest`. */
export function soundBay(bay: Bay): boolean {
  const numbers = [bay.at[0], bay.at[1], bay.width, bay.length, bay.turn ?? 0]
  return numbers.every((value) => Number.isFinite(value) && Math.abs(value) <= tolerance('largest'))
}

/** A bay named in a sentence: by its number when it states one, else by its id. */
export function baySaid(bay: Pick<Bay, 'id' | 'number'>): Said {
  return bay.number === undefined
    ? said('issue.part.bay', { id: name(bay.id) })
    : said('issue.part.bay.numbered', { id: name(bay.id), number: name(bay.number) })
}

type BayFault = 'too-large' | 'duplicate-id' | 'unknown-floor'

/** The ids of every part a bay's or a ramp's id may not share. */
function otherIds(plan: FloorPlan): Set<string> {
  return new Set<string>([
    ...plan.walls.map((w) => w.id),
    ...plan.rooms.map((r) => r.id),
    ...plan.openings.map((o) => o.id),
    ...(plan.items ?? []).map((i) => i.id),
    ...(plan.columns ?? []).map((c) => c.id),
    ...(plan.stairs ?? []).map((s) => s.id),
  ])
}

function bayFaults(plan: FloorPlan): Map<Bay, BayFault> {
  const bays = plan.bays ?? []
  const faults = new Map<Bay, BayFault>()
  if (bays.length === 0) return faults
  const others = otherIds(plan)
  for (const ramp of plan.ramps ?? []) others.add(ramp.id)
  const counts = new Map<string, number>()
  for (const bay of bays) counts.set(bay.id, (counts.get(bay.id) ?? 0) + 1)
  const floorIds = new Set(planFloors(plan).map((floor) => floor.id))
  for (const bay of bays) {
    if (!soundBay(bay)) faults.set(bay, 'too-large')
    else if ((counts.get(bay.id) ?? 0) > 1 || others.has(bay.id)) faults.set(bay, 'duplicate-id')
    else if (!floorIds.has(floorOf(bay))) faults.set(bay, 'unknown-floor')
  }
  return faults
}

/** The bays the drawing's checks leave out of every view, count and export (`parkingIssues`). */
export function leftOutBays(plan: FloorPlan): ReadonlySet<Bay> {
  return new Set(bayFaults(plan).keys())
}

/** The bays that are drawn, counted and exported: every one the checks do not leave out. */
export function soundBays(plan: FloorPlan): Bay[] {
  const out = leftOutBays(plan)
  return (plan.bays ?? []).filter((bay) => !out.has(bay))
}

/** The bays drawn and counted on a floor, in the plan's order. */
export function baysOnFloor(plan: FloorPlan, floorId: string): Bay[] {
  return soundBays(plan).filter((bay) => floorOf(bay) === floorId)
}

/** One floor's bays, counted. */
export interface FloorBays {
  readonly floor: string
  /** Every bay drawn on the floor, numbered or not. */
  readonly count: number
  /** The numbers its bays state, each once, in number order (2 before 10). */
  readonly numbers: readonly string[]
  /** How many of its bays state no number. */
  readonly unnumbered: number
  /**
   * ARE-88: its bays counted by kind, in the order of `BAY_KINDS_STATED`, kinds with no bay left
   * out. Left out when no bay on the floor states a kind, so a plan that states none reads as before.
   */
  readonly kinds?: readonly BayKindCount[]
}

/** ARE-88: how many bays are of one kind. */
export interface BayKindCount {
  readonly kind: BayKindStated
  readonly count: number
}

/** The kind a bay counts as: the one it states, else standard. */
export function bayKindOf(bay: Pick<Bay, 'kind'>): BayKindStated {
  return bay.kind ?? 'standard'
}

/** The short mark the drawing puts on a bay of each kind; a standard bay has none. */
export const BAY_KIND_SYMBOLS: Readonly<Record<BayKindStated, string>> = {
  standard: '',
  ev: 'EV',
  accessible: 'A',
  'parent-child': 'PC',
  motorcycle: 'M',
  compact: 'C',
  van: 'V',
}

const byNumber = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

/** Each floor's bays counted, in the floors' order, only floors that hold a bay. Empty for a plan with none. */
export function planBayCounts(plan: FloorPlan): FloorBays[] {
  const bays = soundBays(plan)
  if (bays.length === 0) return []
  const out: FloorBays[] = []
  for (const floor of planFloors(plan)) {
    const here = bays.filter((bay) => floorOf(bay) === floor.id)
    if (here.length === 0) continue
    const numbers = [...new Set(here.flatMap((bay) => (bay.number === undefined ? [] : [bay.number])))].sort(byNumber.compare)
    const kinds = here.some((bay) => bay.kind !== undefined)
      ? BAY_KINDS_STATED.map((kind) => ({ kind, count: here.filter((bay) => bayKindOf(bay) === kind).length })).filter((entry) => entry.count > 0)
      : undefined
    out.push({ floor: floor.id, count: here.length, numbers, unnumbered: here.filter((bay) => bay.number === undefined).length, ...(kinds === undefined ? {} : { kinds }) })
  }
  return out
}

// ── Ramps ────────────────────────────────────────────────────────────────────────────────────

/** LVL-39: where an end's level comes from: its floor (as before), a level the ramp states, the ground there, or a named spot level. */
export type RampEndSource = 'floor' | 'level' | 'ground' | 'point'

/** Where a ramp starts or ends: the floor it is drawn on, the end of its middle line there, and its level. */
export interface RampEnd {
  readonly floor: string
  readonly at: Vec2
  /** The end's level, in metres from the ground floor's (LVL-1): its floor's, unless `source` says the ramp states another. */
  readonly level: number
  /** LVL-39: where `level` comes from. */
  readonly source: RampEndSource
}

/** One edge of a ramp that turns: its length along it on plan and its slope in percent. */
export interface RampEdge {
  readonly length: number
  readonly slope: number
}

/** CMD-120: the edge on the inside of the turns (the shorter, the steeper) and the one outside. */
export interface RampEdges {
  readonly inner: RampEdge
  readonly outer: RampEdge
}

export interface RampLayout {
  readonly id: string
  /** Its name, else its id. */
  readonly name: string
  /** As stated: the floor its middle line starts on, and the one it ends on. */
  readonly from: string
  readonly to: string
  /** The lower and the upper end, whichever of `from` and `to` each is. */
  readonly lower: RampEnd
  readonly upper: RampEnd
  readonly width: number
  /** CMD-107: who it is for; `vehicle` when the plan states none. */
  readonly use: RampUse
  /** Its middle line, from the lower end to the upper end. */
  readonly line: readonly Vec2[]
  /** Its length along its middle line, on plan, in metres. */
  readonly length: number
  /** How far it climbs, in metres: the upper level less the lower. */
  readonly rise: number
  /** Its slope worked out from the levels and the run: metres of rise per 100 metres along it. */
  readonly slope: number
  /** The same slope as "1 in n": metres along it per metre of rise. */
  readonly oneIn: number
  /** The slope the plan states, in percent; null when it states none. */
  readonly statedSlope: number | null
  /** CMD-120: where its middle line turns, the length and slope of its inner and outer edge; null for a straight ramp. */
  readonly edges: RampEdges | null
  /**
   * On plan: a band as wide as the ramp along each stretch of its line, then a square at each turn,
   * counter-clockwise; WRT-114: for a curved ramp, the floor between its two arcs, half a turn a piece.
   */
  readonly pieces: readonly (readonly Vec2[])[]
  /** WRT-114: the arc its middle line follows, lower end first, when its points stand on one circle (`rampCircle`); else null. */
  readonly curve: RampCurve | null
  /** LVL-45: how it climbs, stretch by stretch from its lower end, when the plan states a profile; null when it states none. */
  readonly profile: RampProfile | null
}

/** LVL-45: one stretch of a ramp's profile, laid out from the ramp's lower end. */
export interface RampProfileStretch {
  /** Where it starts, in metres along the ramp from its lower end. */
  readonly along: number
  /** Its length along the ramp, in metres: as stated, or worked out (`worked`). */
  readonly length: number
  /** Its slope in percent: metres of rise per 100 metres along it; 0 for a level stretch. */
  readonly slope: number
  /** How far it climbs, in metres. */
  readonly rise: number
  /** Its level at its foot and its head, in metres, from the lower floor's level up. */
  readonly fromLevel: number
  readonly toLevel: number
  /** Its length was left out and worked out from the rise the other stretches leave. */
  readonly worked: boolean
}

/** LVL-45: a ramp's stated profile laid out from its lower end. */
export interface RampProfile {
  readonly stretches: readonly RampProfileStretch[]
  /** The length its stretches take along the ramp in all, in metres. */
  readonly length: number
  /** How far its stretches climb in all, in metres. */
  readonly climbs: number
  /** The stretch left to Grid was given no length: the stated ones climb the whole rise or more. */
  readonly noRoom: boolean
}

/** LVL-45: a place along a ramp where its slope changes; the floors at its two ends are level. */
export interface GradeChange {
  /** In metres along the ramp from its lower end. */
  readonly at: number
  /** The slope below the place and above it, in percent. */
  readonly from: number
  readonly to: number
  /** How much it changes, in percentage points. */
  readonly change: number
}

/**
 * WRT-114: the arc a curved ramp's middle line follows: round `centre` at `radius`, from the angle
 * `start` (radians, counter-clockwise from east) turning `sweep` radians, counter-clockwise
 * positive, more than a whole turn for a helix of more than one.
 */
export interface RampCurve {
  readonly centre: Vec2
  readonly radius: number
  readonly start: number
  readonly sweep: number
}

/** WRT-114: a stretch of a curved ramp as one floor draws it: at most half a turn, solid or dashed. */
export interface RampArc {
  readonly start: number
  readonly sweep: number
  /** A turn other than the one nearest the floor drawn, which lies over or under it: dashed. */
  readonly dashed: boolean
}

const TURN = 2 * Math.PI
/** The turn between two points a curved ramp's outline is traced by on plan: a drawing size, as a curved wall's stations. */
const RAMP_TRACE_STEP = TURN / 144

/** The circle through three points, or null when they stand on one line. */
function circleThrough(a: Vec2, b: Vec2, c: Vec2): { centre: Vec2; radius: number } | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y))
  const scaleOf = Math.max(distance(a, b), distance(b, c), distance(a, c))
  if (!(Math.abs(d) > tolerance('parallel') * scaleOf * scaleOf)) return null
  const a2 = a.x * a.x + a.y * a.y
  const b2 = b.x * b.x + b.y * b.y
  const c2 = c.x * c.x + c.y * c.y
  const centre = { x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d, y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d }
  return { centre, radius: distance(centre, a) }
}

/**
 * WRT-114: the arc a ramp's middle line follows, when it has four points or more standing on one
 * circle at equal steps of at most `rampArcStep`, all the same way round (as a helix's are);
 * null for any other line, which is read as the straight stretches between its points.
 */
export function rampCircle(points: readonly Vec2[]): RampCurve | null {
  if (points.length < 4) return null
  const circle = circleThrough(points[0]!, points[1]!, points[2]!)
  if (circle === null) return null
  const { centre, radius } = circle
  const near = tolerance('joint') * Math.max(1, radius)
  if (points.some((p) => Math.abs(distance(centre, p) - radius) > near)) return null
  const angle = (p: Vec2): number => Math.atan2(p.y - centre.y, p.x - centre.x)
  const steps = points.slice(1).map((p, i) => Math.atan2(Math.sin(angle(p) - angle(points[i]!)), Math.cos(angle(p) - angle(points[i]!))))
  const first = steps[0]!
  if (!(Math.abs(first) > tolerance('parallel')) || Math.abs(first) > (tolerance('rampArcStep') * Math.PI) / 180) return null
  if (steps.some((step) => Math.abs(step - first) * radius > near)) return null
  return { centre, radius, start: angle(points[0]!), sweep: steps.reduce((sum, step) => sum + step, 0) }
}

/** The point at `angle` on a circle. */
const onCircle = (centre: Vec2, radius: number, angle: number): Vec2 => ({ x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) })

/** The floor between radii `inner` (0 for none) and `outer` from `start` turning `sweep`, counter-clockwise. */
function sector(centre: Vec2, inner: number, outer: number, start: number, sweep: number): Vec2[] {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / RAMP_TRACE_STEP))
  const at = (k: number): number => start + (sweep * k) / n
  const outside = Array.from({ length: n + 1 }, (_, k) => onCircle(centre, outer, at(k)))
  const inside = inner > tolerance('noLength') ? Array.from({ length: n + 1 }, (_, k) => onCircle(centre, inner, at(n - k))) : [centre]
  const ring = [...outside, ...inside]
  return sweep < 0 ? ring.reverse() : ring
}

/** A sweep cut into stretches of at most half a turn, in order. */
function halves(start: number, sweep: number): Array<{ start: number; sweep: number }> {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / Math.PI - tolerance('parallel')))
  return Array.from({ length: n }, (_, k) => ({ start: start + (sweep * k) / n, sweep: sweep / n }))
}

/**
 * WRT-114: a curved ramp's arcs as the floor at its `end` draws them: the turn nearest that floor
 * solid and the rest dashed (all solid when no floor is said), in stretches of half a turn at most.
 */
export function rampArcsOn(curve: RampCurve, end: 'lower' | 'upper' | null): RampArc[] {
  const total = Math.abs(curve.sweep)
  const way = Math.sign(curve.sweep)
  const near = Math.min(total, TURN)
  // The solid stretch, as the share of the sweep from the lower end: the first turn, or the last.
  const solid: [number, number] = end === null ? [0, total] : end === 'lower' ? [0, near] : [total - near, total]
  const out: RampArc[] = []
  const add = (from: number, to: number, dashed: boolean): void => {
    if (!(to - from > tolerance('noLength'))) return
    for (const piece of halves(curve.start + way * from, way * (to - from))) out.push({ ...piece, dashed })
  }
  add(0, solid[0], true)
  add(solid[0], solid[1], false)
  add(solid[1], total, true)
  return out
}

/** WRT-114: the stretch an up arrow is drawn on: the middle line's last stretch, or for a curved ramp its tangent at the upper end, the width long. */
export function rampArrowLine(layout: Pick<RampLayout, 'line' | 'curve' | 'width'>): readonly Vec2[] {
  const curve = layout.curve
  if (curve === null) return layout.line
  const end = curve.start + curve.sweep
  const tip = onCircle(curve.centre, curve.radius, end)
  const way = Math.sign(curve.sweep)
  const tangent = { x: -Math.sin(end) * way, y: Math.cos(end) * way }
  return [sub(tip, scale(tangent, layout.width)), tip]
}

/** WRT-114: the point halfway along a ramp's middle line, on its arc for a curved one; null to leave it to the line. */
export function rampMiddle(layout: Pick<RampLayout, 'curve'>): Vec2 | null {
  const curve = layout.curve
  return curve === null ? null : onCircle(curve.centre, curve.radius, curve.start + curve.sweep / 2)
}

type RampFault = 'too-large' | 'duplicate-id' | 'unknown-floor' | 'same-floor' | 'no-rise' | 'no-run' | 'unknown-point'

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

/** A ramp named in a sentence: by its name when it states one, else by its id. */
export function rampSaid(ramp: Pick<Ramp, 'id' | 'name'>): Said {
  return ramp.name === undefined || ramp.name.trim() === ''
    ? said('issue.part.ramp', { id: name(ramp.id) })
    : said('issue.part.ramp.named', { id: name(ramp.id), name: name(ramp.name) })
}

function soundRamp(ramp: Ramp): boolean {
  const numbers = [ramp.width, ramp.slope ?? 1, ramp.fromLevel ?? 0, ramp.toLevel ?? 0, ...ramp.run.flat()]
  return numbers.every((value) => Number.isFinite(value) && Math.abs(value) <= tolerance('largest'))
}

/** LVL-39: whether a ramp states the level of an end itself, by a level, the ground or a named point. */
const statesEnd = (ramp: Ramp, end: 'from' | 'to'): boolean => ramp[`${end}Level`] !== undefined || ramp[`${end}Ground`] !== undefined || ramp[`${end}Point`] !== undefined

/** The plan's ramps laid out, and why each one that could not be is left out. */
export interface PlanRamps {
  /** Every ramp that could be laid out, in the plan's order. */
  readonly ramps: readonly RampLayout[]
  readonly faults: ReadonlyMap<Ramp, RampFault>
}

const NO_RAMPS: PlanRamps = { ramps: [], faults: new Map() }
const laidOut = new WeakMap<FloorPlan, PlanRamps>()

/**
 * The plan's ramps, each laid out from the whole plan (a floor's slice keeps every ramp and reads
 * the levels of the plan it was cut from), or left out with its fault.
 */
export function planRamps(plan: FloorPlan): PlanRamps {
  const { whole } = wholePlan(plan)
  const ramps = whole.ramps ?? []
  if (ramps.length === 0) return NO_RAMPS
  const found = laidOut.get(whole)
  if (found !== undefined) return found
  const faults = new Map<Ramp, RampFault>()
  const out: RampLayout[] = []
  const others = otherIds(whole)
  for (const bay of whole.bays ?? []) others.add(bay.id)
  const counts = new Map<string, number>()
  for (const ramp of ramps) counts.set(ramp.id, (counts.get(ramp.id) ?? 0) + 1)
  const floorIds = new Set(planFloors(whole).map((floor) => floor.id))
  let levels: ReadonlyMap<string, { readonly floorLevel: number }> = new Map()
  try {
    levels = floorElevations(whole).floors
  } catch {
    // Levels that cannot be worked out leave every ramp with no rise.
  }
  let surface: ReturnType<typeof groundSurface> | undefined
  const groundAt = (p: Vec2): number => {
    if (surface === undefined) {
      try {
        surface = groundSurface(whole)
      } catch {
        surface = null
      }
    }
    const site = whole.site?.ground
    return surface?.at(p) ?? (site !== undefined && Number.isFinite(site) ? site : 0)
  }
  for (const ramp of ramps) {
    const fault = rampFault(ramp, counts, others, floorIds)
    if (fault !== null) {
      faults.set(ramp, fault)
      continue
    }
    const points = ramp.run.map(fromTuple)
    // LVL-39: an end's level is the one the ramp states, else its floor's.
    const endLevel = (end: 'from' | 'to', at: Vec2): { level: number; source: RampEndSource } | null => {
      const floor = levels.get(ramp[end])?.floorLevel ?? 0
      const level = ramp[`${end}Level`]
      if (level !== undefined) return { level, source: 'level' }
      const point = ramp[`${end}Point`]
      if (point !== undefined) {
        const named = (whole.site?.spotLevels ?? []).filter((spot) => spot.label?.trim() === point.trim())
        return named.length === 0 ? null : { level: named.reduce((sum, spot) => sum + spot.level, 0) / named.length, source: 'point' }
      }
      if (ramp[`${end}Ground`] !== undefined) return { level: groundAt(at), source: 'ground' }
      return { level: floor, source: 'floor' }
    }
    const fromEnd = endLevel('from', points[0]!)
    const toEnd = endLevel('to', points[points.length - 1]!)
    if (fromEnd === null || toEnd === null) {
      faults.set(ramp, 'unknown-point')
      continue
    }
    const fromLevel = fromEnd.level
    const toLevel = toEnd.level
    // WRT-114: a middle line on one circle is the arc through its points, measured along the arc.
    const circle = rampCircle(points)
    const length = circle !== null ? circle.radius * Math.abs(circle.sweep) : points.slice(1).reduce((sum, p, i) => sum + distance(points[i]!, p), 0)
    const rise = Math.abs(toLevel - fromLevel)
    if (!(rise > tolerance('noLength'))) {
      faults.set(ramp, 'no-rise')
      continue
    }
    if (!(length > tolerance('noLength'))) {
      faults.set(ramp, 'no-run')
      continue
    }
    const up = toLevel >= fromLevel
    const line = up ? points : [...points].reverse()
    const half = ramp.width / 2
    const pieces: Vec2[][] = []
    const curve: RampCurve | null = circle === null ? null : up ? circle : { ...circle, start: circle.start + circle.sweep, sweep: -circle.sweep }
    if (curve !== null) {
      for (const piece of halves(curve.start, curve.sweep)) pieces.push(sector(curve.centre, Math.max(0, curve.radius - half), curve.radius + half, piece.start, piece.sweep))
    }
    for (let i = 1; i < line.length && curve === null; i++) {
      if (distance(line[i - 1]!, line[i]!) > tolerance('noLength')) pieces.push(band(line[i - 1]!, line[i]!, half))
    }
    for (let i = 1; i < line.length - 1 && curve === null; i++) {
      const dir = distance(line[i - 1]!, line[i]!) > tolerance('noLength') ? normalize(sub(line[i]!, line[i - 1]!)) : { x: 1, y: 0 }
      pieces.push(square(line[i]!, dir, half))
    }
    const profile = ramp.profile === undefined ? null : layProfile(ramp.profile, rise, up)
    const end = (floor: string, at: Vec2, level: number, source: RampEndSource): RampEnd => ({ floor, at, level, source })
    const lower = up ? end(ramp.from, points[0]!, fromLevel, fromEnd.source) : end(ramp.to, points[points.length - 1]!, toLevel, toEnd.source)
    const upper = up ? end(ramp.to, points[points.length - 1]!, toLevel, toEnd.source) : end(ramp.from, points[0]!, fromLevel, fromEnd.source)
    out.push({
      id: ramp.id,
      name: ramp.name === undefined || ramp.name.trim() === '' ? ramp.id : ramp.name,
      from: ramp.from,
      to: ramp.to,
      lower,
      upper,
      width: ramp.width,
      use: ramp.use ?? 'vehicle',
      line,
      length,
      rise,
      slope: (rise / length) * 100,
      oneIn: length / rise,
      statedSlope: ramp.slope ?? null,
      edges: curve === null ? rampEdges(line, half, rise) : arcEdges(curve, half, rise),
      pieces,
      curve,
      profile,
    })
  }
  const result: PlanRamps = { ramps: out, faults }
  laidOut.set(whole, result)
  return result
}

function rampFault(ramp: Ramp, counts: ReadonlyMap<string, number>, others: ReadonlySet<string>, floorIds: ReadonlySet<string>): RampFault | null {
  if (!soundRamp(ramp)) return 'too-large'
  if ((counts.get(ramp.id) ?? 0) > 1 || others.has(ramp.id)) return 'duplicate-id'
  if (!floorIds.has(ramp.from) || !floorIds.has(ramp.to)) return 'unknown-floor'
  // LVL-39: one floor at both ends is a ramp when an end states its own level.
  if (ramp.from === ramp.to && !statesEnd(ramp, 'from') && !statesEnd(ramp, 'to')) return 'same-floor'
  return null
}

/**
 * LVL-45: a stated profile laid out from the ramp's lower end. Stated from the `from` end, so a
 * ramp that goes down from `from` takes it in reverse. A stretch with no length takes what the
 * rise leaves after the others, at its slope; none left, it is given no length (`noRoom`).
 */
function layProfile(stated: readonly RampSegment[], rise: number, up: boolean): RampProfile {
  const ordered = up ? stated : [...stated].reverse()
  const known = ordered.reduce((sum, s) => sum + (s.length === undefined ? 0 : (s.length * s.slope) / 100), 0)
  const left = rise - known
  const open = ordered.some((s) => s.length === undefined)
  const noRoom = open && !(left > tolerance('noLength'))
  const stretches: RampProfileStretch[] = []
  let along = 0
  let level = 0
  for (const s of ordered) {
    const worked = s.length === undefined
    const length = !worked ? s.length! : noRoom || s.slope === 0 ? 0 : left / (s.slope / 100)
    const climbs = (length * s.slope) / 100
    stretches.push({ along, length, slope: s.slope, rise: climbs, fromLevel: level, toLevel: level + climbs, worked })
    along += length
    level += climbs
  }
  return { stretches, length: along, climbs: level, noRoom }
}

/**
 * LVL-45: every place along a laid-out ramp where its slope changes, from its foot up: the level
 * floor onto its first stretch, between stretches, and its last stretch onto the level floor. A
 * ramp with no profile is one stretch at its worked slope, so it changes by that slope at each end.
 */
export function rampGradeChanges(layout: Pick<RampLayout, 'slope' | 'length' | 'profile'>): GradeChange[] {
  const stretches = layout.profile === null
    ? [{ along: 0, length: layout.length, slope: layout.slope }]
    : layout.profile.stretches.filter((s) => s.length > tolerance('noLength'))
  if (stretches.length === 0) return []
  const changes: GradeChange[] = []
  const place = (at: number, from: number, to: number): void => {
    if (from !== to) changes.push({ at, from, to, change: Math.abs(to - from) })
  }
  place(0, 0, stretches[0]!.slope)
  for (let i = 1; i < stretches.length; i++) place(stretches[i]!.along, stretches[i - 1]!.slope, stretches[i]!.slope)
  const last = stretches[stretches.length - 1]!
  place(last.along + last.length, last.slope, 0)
  return changes
}

/** CMD-107: whether people walk a ramp: one marked pedestrian or shared. */
export function rampWalkable(ramp: Pick<RampLayout, 'use'>): boolean {
  return ramp.use !== 'vehicle'
}

/**
 * CMD-120: the two edges of a ramp whose middle line turns, each offset half the width with mitred
 * corners: a turn of angle t shortens the edge on its inside by 2·half·tan(t/2) and lengthens the
 * other. Null for a straight ramp, or one too wide for its bends to leave an edge any length.
 */
function rampEdges(line: readonly Vec2[], half: number, rise: number): RampEdges | null {
  let left = 0
  let right = 0
  let turned = false
  const dirs: Vec2[] = []
  for (let i = 1; i < line.length; i++) {
    if (distance(line[i - 1]!, line[i]!) <= tolerance('noLength')) continue
    dirs.push(normalize(sub(line[i]!, line[i - 1]!)))
    const length = distance(line[i - 1]!, line[i]!)
    left += length
    right += length
  }
  for (let i = 1; i < dirs.length; i++) {
    const a = dirs[i - 1]!
    const b = dirs[i]!
    const turn = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y)
    if (Math.abs(turn) < Math.PI / 180 * 0.5) continue
    if (Math.abs(turn) > Math.PI * 0.95) return null
    turned = true
    const cut = 2 * half * Math.tan(turn / 2)
    left -= cut
    right += cut
  }
  if (!turned || !(left > tolerance('noLength')) || !(right > tolerance('noLength'))) return null
  const edge = (length: number): RampEdge => ({ length, slope: (rise / length) * 100 })
  return left <= right ? { inner: edge(left), outer: edge(right) } : { inner: edge(right), outer: edge(left) }
}

/**
 * CMD-120 with WRT-114: the two edges of a curved ramp, each half the width from its middle line's
 * arc: the inner one on the arc of the radius less half the width, the outer one more. Null when
 * the ramp is too wide for its inner edge to have any length (it crosses its centre).
 */
function arcEdges(curve: RampCurve, half: number, rise: number): RampEdges | null {
  const turn = Math.abs(curve.sweep)
  const inner = turn * (curve.radius - half)
  if (!(inner > tolerance('noLength'))) return null
  const edge = (length: number): RampEdge => ({ length, slope: (rise / length) * 100 })
  return { inner: edge(inner), outer: edge(turn * (curve.radius + half)) }
}

/** The ramps that start or end on a floor, laid out. */
export function rampsOnFloor(plan: FloorPlan, floorId: string): RampLayout[] {
  return planRamps(plan).ramps.filter((ramp) => ramp.lower.floor === floorId || ramp.upper.floor === floorId)
}

/** A ramp's slope in percent, to one decimal, as text without the unit. */
export const slopeText = (percent: number): string => fixedText(percent, 1)

/** A ramp's slope as "1 in n", the n to one decimal, as text. */
export const oneInText = (oneIn: number): string => fixedText(oneIn, 1)

// ── What is worth a look ─────────────────────────────────────────────────────────────────────

const issueOf = (id: string, code: string, sentence: Said, severity: Issue['severity']): Issue =>
  withSaid({ entity: 'plan', id, code, message: english(sentence), severity }, sentence)

/**
 * The drawing's checks on the plan's bays and ramps (CNT-19). Errors leave the bay or the ramp out
 * of every view, count and export (its id is not put in `broken`, which an id shared with another
 * part would leave out too): a number Grid cannot build, an id another part has, a floor the plan
 * does not have, and for a ramp the same floor at both ends, two floors at one level, or a middle
 * line with no length. Warnings keep it: two bays of one floor with one number, two bays that
 * overlap, and a ramp whose stated slope is not the one its levels and its run give.
 */
export function parkingIssues(plan: FloorPlan, options: { readonly ramps?: boolean } = {}): Issue[] {
  const issues: Issue[] = []
  if ((plan.bays ?? []).length > 0) issues.push(...bayIssues(plan))
  // A ramp is laid out from the floors' levels, which `floorElevations` works out with the
  // drawing's checks run without spaces: those leave the ramps out (`ramps: false`).
  if ((plan.ramps ?? []).length > 0 && options.ramps !== false) issues.push(...rampIssues(plan))
  return issues
}

function bayIssues(plan: FloorPlan): Issue[] {
  const issues: Issue[] = []
  const faults = bayFaults(plan)
  const floorIds = planFloors(plan).map((floor) => floor.id)
  for (const bay of plan.bays ?? []) {
    const fault = faults.get(bay)
    if (fault === undefined) continue
    const noun = baySaid(bay)
    if (fault === 'unknown-floor') {
      const floor = floorOf(bay)
      const meant = likelyId(floor, floorIds)
      const sentence = meant === null
        ? said('issue.plan/bay-unknown-floor', { bay: noun, floor: name(floor) })
        : said('issue.plan/bay-unknown-floor.meant', { bay: noun, floor: name(floor), meant: name(meant) })
      issues.push(issueOf(bay.id, 'plan/bay-unknown-floor', sentence, 'error'))
    } else {
      issues.push(issueOf(bay.id, `plan/bay-${fault}`, said(`issue.plan/bay-${fault}`, { bay: noun }), 'error'))
    }
  }
  const sound = soundBays(plan)
  // Two bays of one floor with one number: each is counted, and the number marks both.
  const seen = new Map<string, Bay>()
  for (const bay of sound) {
    if (bay.number === undefined) continue
    const key = `${floorOf(bay)}\u0000${bay.number.trim()}`
    const first = seen.get(key)
    if (first === undefined) {
      seen.set(key, bay)
      continue
    }
    issues.push(issueOf(bay.id, 'plan/bay-number-repeated', said('issue.plan/bay-number-repeated', { bay: baySaid(bay), other: baySaid(first), number: name(bay.number), floor: name(floorOf(bay)) }), 'warning'))
  }
  // Two bays that overlap: each is counted, so the floor holds fewer than its count.
  const rings = sound.map((bay) => ringOf(bayFootprint(bay)))
  for (let i = 0; i < sound.length; i++) {
    for (let j = i + 1; j < sound.length; j++) {
      const a = sound[i]!
      const b = sound[j]!
      if (floorOf(a) !== floorOf(b)) continue
      // Far apart: no need to cut them.
      if (distance(fromTuple(a.at), fromTuple(b.at)) > (Math.hypot(a.width, a.length) + Math.hypot(b.width, b.length)) / 2) continue
      let shared = 0
      try {
        shared = intersectionArea([rings[i]!], [rings[j]!])
      } catch {
        continue
      }
      if (!(shared > tolerance('bayOverlap'))) continue
      issues.push(issueOf(b.id, 'plan/bays-overlap', said('issue.plan/bays-overlap', { bay: baySaid(b), other: baySaid(a), area: num(areaText(shared)) }), 'warning'))
    }
  }
  return issues
}

function rampIssues(plan: FloorPlan): Issue[] {
  const issues: Issue[] = []
  const { ramps, faults } = planRamps(plan)
  const floorIds = planFloors(plan).map((floor) => floor.id)
  // A floor's slice keeps every ramp: it says those that start or end on it, the whole plan all.
  const { floor: sliceFloor } = wholePlan(plan)
  const here = (from: string, to: string): boolean => sliceFloor === null || from === sliceFloor || to === sliceFloor
  for (const ramp of plan.ramps ?? []) {
    const fault = faults.get(ramp)
    if (fault === undefined || !here(ramp.from, ramp.to)) continue
    const noun = rampSaid(ramp)
    const code = `plan/ramp-${fault}`
    if (fault === 'unknown-floor') {
      const floor = floorIds.includes(ramp.from) ? ramp.to : ramp.from
      const meant = likelyId(floor, floorIds)
      const sentence = meant === null
        ? said('issue.plan/ramp-unknown-floor', { ramp: noun, floor: name(floor) })
        : said('issue.plan/ramp-unknown-floor.meant', { ramp: noun, floor: name(floor), meant: name(meant) })
      issues.push(issueOf(ramp.id, code, sentence, 'error'))
    } else if (fault === 'same-floor') {
      issues.push(issueOf(ramp.id, code, said('issue.plan/ramp-same-floor', { ramp: noun, floor: name(ramp.from) }), 'error'))
    } else if (fault === 'unknown-point') {
      const point = ramp.fromPoint !== undefined && !(wholePlan(plan).whole.site?.spotLevels ?? []).some((spot) => spot.label?.trim() === ramp.fromPoint!.trim()) ? ramp.fromPoint : ramp.toPoint
      issues.push(issueOf(ramp.id, code, said('issue.plan/ramp-unknown-point', { ramp: noun, point: name(point ?? '') }), 'error'))
    } else if (fault === 'no-rise') {
      issues.push(issueOf(ramp.id, code, said('issue.plan/ramp-no-rise', { ramp: noun, from: name(ramp.from), to: name(ramp.to) }), 'error'))
    } else {
      issues.push(issueOf(ramp.id, code, said(`issue.plan/ramp-${fault}`, { ramp: noun }), 'error'))
    }
  }
  // LVL-39: a floor written only to hold a level is questioned: the ramp states the level itself.
  const bare = floorsHoldingOnlyALevel(wholePlan(plan).whole)
  for (const ramp of plan.ramps ?? []) {
    if (faults.has(ramp) || !here(ramp.from, ramp.to)) continue
    for (const floor of new Set([ramp.from, ramp.to])) {
      if (bare.has(floor)) issues.push(issueOf(ramp.id, 'plan/ramp-level-only-floor', said('issue.plan/ramp-level-only-floor', { ramp: rampSaid(ramp), floor: name(floor) }), 'warning'))
    }
  }
  // WRT-114: a curved ramp wider than twice its middle line's radius crosses its own centre.
  for (const layout of ramps) {
    if (layout.curve === null || !here(layout.from, layout.to)) continue
    if (layout.curve.radius - layout.width / 2 > tolerance('sameFace')) continue
    const ramp = (plan.ramps ?? []).find((r) => r.id === layout.id)!
    issues.push(issueOf(layout.id, 'plan/ramp-past-centre', said('issue.plan/ramp-past-centre', { ramp: rampSaid(ramp), width: num(metresText(layout.width)), radius: num(metresText(layout.curve.radius)) }), 'warning'))
  }
  // CMD-120: a very steep ramp, by its steepest edge, stated slope or none.
  for (const layout of ramps) {
    if (!here(layout.from, layout.to)) continue
    const steepest = Math.max(layout.slope, layout.edges?.inner.slope ?? 0)
    if (!(steepest > limit('rampVerySteep'))) continue
    const ramp = (plan.ramps ?? []).find((r) => r.id === layout.id)!
    issues.push(issueOf(layout.id, 'plan/ramp-very-steep', said('issue.plan/ramp-very-steep', { ramp: rampSaid(ramp), slope: num(slopeText(steepest)), most: num(slopeText(limit('rampVerySteep'))) }), 'warning'))
  }
  for (const layout of ramps) {
    if (layout.statedSlope === null || !here(layout.from, layout.to)) continue
    if (!(Math.abs(layout.statedSlope - layout.slope) > tolerance('rampSlopeDiffers'))) continue
    const ramp = (plan.ramps ?? []).find((r) => r.id === layout.id)!
    issues.push(
      issueOf(
        layout.id,
        'plan/ramp-slope-differs',
        said('issue.plan/ramp-slope-differs', {
          ramp: rampSaid(ramp),
          stated: num(slopeText(layout.statedSlope)),
          worked: num(slopeText(layout.slope)),
          rise: num(metresText(layout.rise)),
          length: num(metresText(layout.length)),
        }),
        'warning'
      )
    )
  }
  for (const layout of ramps) {
    if (!here(layout.from, layout.to)) continue
    const ramp = (plan.ramps ?? []).find((r) => r.id === layout.id)!
    issues.push(...profileIssues(layout, rampSaid(ramp)))
  }
  return issues
}

/**
 * LVL-45: a stated profile that does not climb the floors' rise, or needs another run than the
 * one drawn, and the sharpest change of grade along the ramp past Grid's own figure.
 */
function profileIssues(layout: RampLayout, noun: Said): Issue[] {
  const issues: Issue[] = []
  const profile = layout.profile
  if (profile !== null) {
    const code = 'plan/ramp-profile-rise-differs'
    if (profile.noRoom) {
      issues.push(issueOf(layout.id, code, said(`issue.${code}.open`, { ramp: noun, climbs: num(metresText(profile.climbs)), rise: num(metresText(layout.rise)) }), 'warning'))
    } else if (Math.abs(profile.climbs - layout.rise) > tolerance('rampProfileRiseDiffers')) {
      issues.push(issueOf(layout.id, code, said(`issue.${code}`, { ramp: noun, climbs: num(metresText(profile.climbs)), rise: num(metresText(layout.rise)) }), 'warning'))
    }
    if (Math.abs(profile.length - layout.length) > tolerance('rampProfileLengthDiffers')) {
      const key = profile.length > layout.length ? 'issue.plan/ramp-profile-length-differs' : 'issue.plan/ramp-profile-length-differs.shorter'
      issues.push(issueOf(layout.id, 'plan/ramp-profile-length-differs', said(key, { ramp: noun, needed: num(metresText(profile.length)), length: num(metresText(layout.length)) }), 'warning'))
    }
  }
  const sharp = rampGradeChanges(layout).filter((c) => c.change > tolerance('rampGradeChange'))
  if (sharp.length > 0) {
    const worst = sharp.reduce((a, b) => (b.change > a.change ? b : a))
    const end = profile === null ? layout.length : profile.length
    const where = worst.at <= tolerance('noLength')
      ? said('ramp.place.foot')
      : worst.at >= end - tolerance('noLength')
        ? said('ramp.place.head')
        : said('ramp.place.along', { at: num(metresText(worst.at)) })
    const values = {
      ramp: noun,
      change: num(slopeText(worst.change)),
      where,
      from: num(slopeText(worst.from)),
      to: num(slopeText(worst.to)),
      most: num(slopeText(tolerance('rampGradeChange'))),
      count: sharp.length,
    }
    issues.push(issueOf(layout.id, 'plan/ramp-grade-change', said(sharp.length === 1 ? 'issue.plan/ramp-grade-change' : 'issue.plan/ramp-grade-change.more', values), 'warning'))
  }
  return issues
}
