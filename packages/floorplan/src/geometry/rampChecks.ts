/**
 * A ramp against what stands round it (CMD-125): its footprint against the columns, the walls and
 * the bays of the two floors it joins, its ends against the floor, the doorway or the ground they
 * meet, and its underside against the headroom of the deck below. Each is worth a look: the ramp is
 * still drawn and measured, and the line names the other part in `hits` and says by how much.
 *
 * The ramp is a sloped slab between its two levels: its top rises evenly along its middle line,
 * and its underside lies a slab below that (its upper floor's `slab`, else Grid's). A column or a
 * wall of its lower floor runs the full storey, so one in its footprint is in its way wherever the
 * ramp's top over it is below the upper floor's underside (higher, the ramp joins that floor). A part of its upper floor is in its way only where the ramp passes under it with less
 * than `rampHeadroom` between them, and a bay of its lower floor only where the ramp passes over
 * it with less than that. A door or a doorless opening the middle line crosses is one the ramp
 * passes through: its middle is held to the opening's and its width to the hole. Within
 * `rampEndReach` of an end, on that end's floor, the wall the end meets must have such an opening
 * where the line crosses it, and the end must lie in the wall's thickness; an end that meets no
 * wall must land in a room of its floor, unless it is at the ground or states its own level.
 *
 * Straight, non-virtual walls only, as for the bays (ARE-118). On a floor's slice it says nothing:
 * the whole plan's check says it once.
 *
 * Its own file, not `parking.ts`: it reads the walls, openings, columns, bays and rooms, which the
 * ramps' own checks do not.
 *
 * Pure: a plan in, issues out.
 */

import type { Column } from '../types/floorplan'
import type { FloorPlan, Opening, PlanIndex, Wall } from './plan'
import type { Issue } from './validate'
import { bayFootprint, baySaid, planRamps, rampSaid, soundBays, type RampLayout } from './parking'
import { columnFloorIds, columnFootprint, columnSaid, soundColumns } from './columns'
import { convexPenetration, roomShapes } from './items'
import { convexOverlap } from './use'
import { wallFloorIds } from './through'
import { isCurved, wallAxis, wallPlanSlices } from './wall'
import { floorOf, isFloorSlice, planFloors } from './floors'
import { floorElevations, SLAB_THICKNESS } from './elevations'
import { pointInPolygon } from './innerPoint'
import { limit, tolerance } from './tolerances'
import { metresText } from './rounding'
import type { Vec2 } from './vec2'
import { add, cross, distance, dot, normalize, scale, sub } from './vec2'
import { english, name, num, said, type Said } from '../messages/say'
import { withSaid } from './issueWords'

/** The codes this check gives, each a warning that leaves the ramp drawn. */
export const RAMP_PLACE_CODES: ReadonlySet<string> = new Set([
  'plan/ramp-on-column',
  'plan/ramp-through-wall',
  'plan/ramp-under-bay',
  'plan/ramp-headroom',
  'plan/ramp-end-wall',
  'plan/ramp-end-short',
  'plan/ramp-end-overshoots',
  'plan/ramp-end-off-centre',
  'plan/ramp-wider-than-opening',
  'plan/ramp-end-no-floor',
])

const note = (id: string, code: string, sentence: Said, hit?: string): Issue =>
  withSaid({ entity: 'plan', id, code, message: english(sentence), severity: 'warning', ...(hit === undefined ? {} : { hits: [hit] }) }, sentence)

const m = (value: number) => num(metresText(value))

/** A straight wall with material, ready to test a ramp against. */
interface SolidWall {
  readonly wall: Wall
  readonly floors: readonly string[]
  readonly slices: readonly Vec2[][]
  readonly holes: readonly Opening[]
}

/** Where a ramp's middle line, run on past its ends, crosses a wall's axis. */
interface Crossing {
  readonly wall: SolidWall
  /** Metres along the ramp's middle line from its lower end: below 0 before it, past its length beyond its upper end. */
  readonly along: number
  /** Metres along the wall from its start. */
  readonly at: number
  /** How square the ramp meets the wall: 1 straight across, towards 0 along it. */
  readonly square: number
}

/** The ramp's checks against the columns, walls, bays, openings and rooms of the plan (CMD-125). */
export function rampPlaceIssues(plan: FloorPlan, index: PlanIndex, broken: ReadonlySet<string>): Issue[] {
  if (isFloorSlice(plan)) return []
  const { ramps } = planRamps(plan)
  if (ramps.length === 0) return []
  const walls: SolidWall[] = plan.walls.flatMap((wall) => {
    if (broken.has(wall.id) || wall.virtual === true || isCurved(wall) || !(wall.thickness > 0)) return []
    if (Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]) <= tolerance('noLength')) return []
    const openings = plan.openings.filter((opening) => opening.wall === wall.id && !broken.has(opening.id))
    return [{ wall, floors: wallFloorIds(plan, wall), slices: wallPlanSlices(wall, openings), holes: openings.filter((opening) => opening.type !== 'window') }]
  })
  const columns = soundColumns(plan).map((column) => ({ column, footprint: columnFootprint(column), floors: columnFloorIds(plan, column) }))
  const bays = soundBays(plan)
  const shapes = roomShapes(index, broken)
  let levels: ReadonlyMap<string, { readonly floorLevel: number }> = new Map()
  try {
    levels = floorElevations(plan).floors
  } catch {
    // Levels that cannot be worked out leave the ramps unlaid already.
  }
  const floors = planFloors(plan)
  const ground = plan.site?.ground !== undefined && Number.isFinite(plan.site.ground) ? plan.site.ground : 0
  const groundFloor = floors.reduce<{ id: string; off: number } | null>((best, floor) => {
    const off = Math.abs((levels.get(floor.id)?.floorLevel ?? 0) - ground)
    return best === null || off < best.off ? { id: floor.id, off } : best
  }, null)?.id

  const issues: Issue[] = []
  for (const ramp of ramps) {
    const slab = floors.find((floor) => floor.id === ramp.upper.floor)?.slab ?? SLAB_THICKNESS
    const lowerDeck = levels.get(ramp.lower.floor)?.floorLevel ?? ramp.lower.level
    const upperUnderside = (levels.get(ramp.upper.floor)?.floorLevel ?? ramp.upper.level) - slab
    const topAt = (along: number): number => ramp.lower.level + (ramp.rise * Math.min(Math.max(along, 0), ramp.length)) / ramp.length
    const words = { ramp: rampSaid((plan.ramps ?? []).find((stated) => stated.id === ramp.id) ?? { id: ramp.id }) }
    const headroom = limit('rampHeadroom')
    const clash = tolerance('rampClash')
    const sameFloor = ramp.lower.floor === ramp.upper.floor

    // ── The openings it passes through and the walls its ends meet ───────────────────────────
    const met = new Set<Wall>()
    const endMet = { lower: false, upper: false }
    for (const crossing of crossings(ramp, walls)) {
      const { wall, along, at, square } = crossing
      const onLower = wall.floors.includes(ramp.lower.floor)
      const onUpper = wall.floors.includes(ramp.upper.floor)
      const reach = limit('rampEndReach')
      // A wall of the upper floor is met near the upper end only; one of the lower floor anywhere short of the upper end.
      const nearLower = onLower && along <= reach
      const nearUpper = onUpper && along >= ramp.length - reach
      if (!(onLower && along <= ramp.length + (sameFloor ? reach : 0)) && !nearUpper) continue
      const end: 'lower' | 'upper' | null = nearLower && nearUpper ? (Math.abs(along) <= Math.abs(along - ramp.length) ? 'lower' : 'upper') : nearLower ? 'lower' : nearUpper ? 'upper' : null
      // How far past the end the wall's middle stands: above 0 the end stops before it.
      const beyond = end === 'lower' ? -along : end === 'upper' ? along - ramp.length : 0
      const face = wall.wall.thickness / 2 / Math.max(square, tolerance('relativeNoise'))
      const floor = end === 'upper' ? ramp.upper.floor : ramp.lower.floor
      const hole = wall.holes.find((opening) => at >= opening.offset - tolerance('noLength') && at <= opening.offset + opening.width + tolerance('noLength'))
      if (hole === undefined) {
        if (end === null || beyond < -face - clash) continue
        met.add(wall.wall)
        endMet[end] = true
        const gap = beyond - face
        const sentence = gap > clash
          ? said('issue.plan/ramp-end-wall', { ...words, wall: name(wall.wall.id), floor: name(floor), gap: m(gap) })
          : said('issue.plan/ramp-end-wall.in', { ...words, wall: name(wall.wall.id), floor: name(floor) })
        issues.push(note(ramp.id, 'plan/ramp-end-wall', sentence, wall.wall.id))
        continue
      }
      met.add(wall.wall)
      const opening = { opening: name(hole.id), wall: name(wall.wall.id), width: m(hole.width) }
      const off = Math.abs(at - (hole.offset + hole.width / 2))
      const across = ramp.width / Math.max(square, tolerance('relativeNoise'))
      if (across > hole.width + clash) {
        issues.push(note(ramp.id, 'plan/ramp-wider-than-opening', said('issue.plan/ramp-wider-than-opening', { ...words, ...opening, across: m(across) }), hole.id))
      } else if (off > tolerance('rampEndOffCentre')) {
        issues.push(note(ramp.id, 'plan/ramp-end-off-centre', said('issue.plan/ramp-end-off-centre', { ...words, ...opening, off: m(off) }), hole.id))
      }
      if (end === null) continue
      endMet[end] = true
      if (beyond > face + clash) {
        issues.push(note(ramp.id, 'plan/ramp-end-short', said('issue.plan/ramp-end-short', { ...words, ...opening, floor: name(floor), gap: m(beyond - face) }), hole.id))
      } else if (beyond < -face - clash) {
        issues.push(note(ramp.id, 'plan/ramp-end-overshoots', said('issue.plan/ramp-end-overshoots', { ...words, ...opening, floor: name(floor), gap: m(-beyond - face) }), hole.id))
      }
    }

    // ── What stands in its footprint ─────────────────────────────────────────────────────────
    /** The lowest and the highest station along the ramp of the part of `shape` it covers, or null when it covers none. */
    const under = (shape: readonly Vec2[]): { readonly low: number; readonly high: number } | null => {
      let low = Infinity
      let high = -Infinity
      for (const piece of ramp.pieces) {
        for (const p of convexOverlap(shape, piece)) {
          const along = stationOf(ramp.line, p)
          low = Math.min(low, along)
          high = Math.max(high, along)
        }
      }
      return high >= low ? { low, high } : null
    }
    const depthInto = (shape: readonly Vec2[]): number => Math.max(0, ...ramp.pieces.map((piece) => convexPenetration(piece, shape)))
    /** Whether a part of the upper floor over `span` leaves the ramp less than the headroom under it. */
    const tooLowOver = (span: { readonly high: number }): boolean => upperUnderside - topAt(span.high) < headroom
    /**
     * Whether a part of the lower floor under `span`, which rises to the upper floor's underside,
     * stands in the ramp: its top dips below that underside over it. Where its top is within the
     * upper floor's slab the ramp joins that floor, as a wall under a floor's edge does.
     */
    const inTheWay = (span: { readonly low: number } | null): boolean => span !== null && topAt(span.low) < upperUnderside
    /** The floor on which a part standing on `on` is in the ramp's way over `span`, or null. */
    const blockedOn = (on: readonly string[], span: { readonly low: number; readonly high: number } | null): string | null => {
      if (on.includes(ramp.lower.floor) && inTheWay(span)) return ramp.lower.floor
      if (on.includes(ramp.upper.floor) && span !== null && tooLowOver(span)) return ramp.upper.floor
      return null
    }

    for (const { column, footprint, floors: on } of columns) {
      if (!on.includes(ramp.lower.floor) && !on.includes(ramp.upper.floor)) continue
      const depth = depthInto(footprint)
      if (depth <= clash) continue
      const floor = blockedOn(on, under(footprint))
      if (floor === null) continue
      issues.push(note(ramp.id, 'plan/ramp-on-column', said('issue.plan/ramp-on-column', { ...words, column: columnSaid(column as Column), floor: name(floor), depth: m(depth) }), column.id))
    }
    for (const { wall, floors: on, slices } of walls) {
      if (met.has(wall)) continue
      if (!on.includes(ramp.lower.floor) && !on.includes(ramp.upper.floor)) continue
      let depth = 0
      let span: { low: number; high: number } | null = null
      for (const slice of slices) {
        const into = depthInto(slice)
        if (into <= clash) continue
        depth = Math.max(depth, into)
        const part = under(slice)
        if (part !== null) span = span === null ? { ...part } : { low: Math.min(span.low, part.low), high: Math.max(span.high, part.high) }
      }
      if (depth <= clash) continue
      const floor = blockedOn(on, span)
      if (floor === null) continue
      issues.push(note(ramp.id, 'plan/ramp-through-wall', said('issue.plan/ramp-through-wall', { ...words, wall: name(wall.id), floor: name(floor), depth: m(depth) }), wall.id))
    }
    for (const bay of bays) {
      const floor = floorOf(bay)
      if (floor !== ramp.lower.floor && floor !== ramp.upper.floor) continue
      const footprint = bayFootprint(bay)
      if (depthInto(footprint) <= clash) continue
      const span = under(footprint)
      if (span === null) continue
      if (floor === ramp.lower.floor) {
        const clear = topAt(span.low) - slab - lowerDeck
        if (clear >= headroom) continue
        issues.push(note(ramp.id, 'plan/ramp-headroom', said('issue.plan/ramp-headroom', { ...words, bay: baySaid(bay), floor: name(floor), clear: m(Math.max(0, clear)), headroom: m(headroom) }), bay.id))
      } else {
        const clear = upperUnderside - topAt(span.high)
        if (clear >= headroom) continue
        issues.push(note(ramp.id, 'plan/ramp-under-bay', said('issue.plan/ramp-under-bay', { ...words, bay: baySaid(bay), floor: name(floor), clear: m(Math.max(0, clear)), headroom: m(headroom) }), bay.id))
      }
    }

    // ── An end that meets no wall lands on its floor or on the ground ────────────────────────
    for (const which of ['lower', 'upper'] as const) {
      if (endMet[which]) continue
      const end = ramp[which]
      if (end.source !== 'floor' || end.floor === groundFloor) continue
      const rooms = shapes.filter(({ room }) => floorOf(room) === end.floor)
      if (rooms.length === 0) continue
      const line = ramp.line
      const out = which === 'lower' ? normalize(sub(line[0]!, line[1]!)) : normalize(sub(line[line.length - 1]!, line[line.length - 2]!))
      const past = add(end.at, scale(out, clash))
      if (rooms.some(({ shape }) => pointInPolygon(past, shape.polygon, shape.holes))) continue
      issues.push(note(ramp.id, 'plan/ramp-end-no-floor', said('issue.plan/ramp-end-no-floor', { ...words, floor: name(end.floor), x: m(end.at.x), y: m(end.at.y) })))
    }
  }
  return issues
}

/**
 * Where the ramp's middle line, run on `rampEndReach` past each end, crosses the axis of each
 * wall standing on one of its two floors, lowest along the ramp first.
 */
function crossings(ramp: RampLayout, walls: readonly SolidWall[]): Crossing[] {
  const reach = limit('rampEndReach')
  const line = ramp.line
  const first = line[0]!
  const last = line[line.length - 1]!
  const down = normalize(sub(first, line[1]!))
  const up = normalize(sub(last, line[line.length - 2]!))
  const stretches: { from: Vec2; to: Vec2; start: number }[] = [{ from: add(first, scale(down, reach)), to: first, start: -reach }]
  let run = 0
  for (let i = 1; i < line.length; i++) {
    stretches.push({ from: line[i - 1]!, to: line[i]!, start: run })
    run += distance(line[i - 1]!, line[i]!)
  }
  stretches.push({ from: last, to: add(last, scale(up, reach)), start: ramp.length })
  const out: Crossing[] = []
  for (const wall of walls) {
    if (!wall.floors.includes(ramp.lower.floor) && !wall.floors.includes(ramp.upper.floor)) continue
    const axis = wallAxis(wall.wall)
    stretches.forEach(({ from, to, start }, i) => {
      const step = sub(to, from)
      const size = Math.hypot(step.x, step.y)
      if (size <= tolerance('noLength')) return
      const turn = cross(step, axis.dir)
      if (Math.abs(turn) <= tolerance('relativeNoise') * size) return
      const gap = sub(axis.start, from)
      const v = cross(gap, axis.dir) / turn
      const u = cross(gap, step) / turn
      // A crossing at a turn is the next stretch's start, so each stretch takes its end only when it is the last.
      if (v < 0 || v > 1 || (v === 1 && i < stretches.length - 1) || u < -tolerance('noLength') || u > axis.length + tolerance('noLength')) return
      out.push({ wall, along: start + v * size, at: u, square: Math.abs(dot(scale(step, 1 / size), axis.normal)) })
    })
  }
  return out.sort((a, b) => a.along - b.along)
}

/** How far along a middle line, from its start, the point of it nearest `p` lies. */
function stationOf(line: readonly Vec2[], p: Vec2): number {
  let best = Infinity
  let at = 0
  let run = 0
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!
    const b = line[i]!
    const size = distance(a, b)
    const t = size <= tolerance('noLength') ? 0 : Math.min(Math.max(dot(sub(p, a), sub(b, a)) / (size * size), 0), 1)
    const near = distance(p, add(a, scale(sub(b, a), t)))
    if (near < best) {
      best = near
      at = run + t * size
    }
    run += size
  }
  return at
}
