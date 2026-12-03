/**
 * One wall's curve changed (CMD-135), the changes behind `grid_change_wall`'s `bulge`, `radius`
 * and `offset`.
 *
 * - `bulgeWall` curves a straight wall between its ends, toward a room along it or the outside,
 *   curves a curved one again, or with no bulge makes it straight. Its ends stay where they are,
 *   so no other wall moves; its doors and windows keep their share of its length.
 * - `moveCurve` gives a curved wall a new radius round the same centre: its ends move along their
 *   radius, each straight wall that ends on it is carried along its own line to meet it again
 *   (its doors and windows kept where they are in the building), and the doors and windows on the
 *   curve keep their place round its centre.
 *
 * Pure: a survey in, a patch out.
 */
import { curveFault, curveTangentAt, tolerance, wallAxis, wallCurve, wallLength, withPatterns, type FloorPlan, type Vec2, type Wall } from '@ongrid/floorplan/geometry'
import { alongCurve, arcThroughBulge, curveBulge, curveEndsAtRadius, type WallSide } from '@ongrid/floorplan/geometry/curveEdits'
import { english, joined, name, num, said as sentence, type Value } from '@ongrid/floorplan/messages'
import { surveyPlan, type Survey } from '../quantities/survey'
import { planAfter, roomNets } from './after'
import type { OpeningChange, Patch } from './edits'
import { EditRefused } from './refused'
import { r3 } from './seat'

type Pair = [number, number]
type WallChange = Patch['walls'] extends ReadonlyMap<string, infer C> ? C : never

/** A centre kept to a millionth of a metre and a sweep to a millionth of a degree, as the edits write a curve's (WRT-91). */
const r6 = (value: number): number => Number(value.toFixed(6)) + 0
const m2 = (value: number): Value => num(value.toFixed(2))
const m3 = (value: number): Value => num(r3(value).toFixed(3))
const refuse = (key: Parameters<typeof sentence>[0], values: Parameters<typeof sentence>[1] = {}): never => {
  throw new EditRefused(english(sentence(key, values)))
}

/** CMD-135: where `toward` may send a curve: a room along the wall, by id, or the outside. */
export const OUTSIDE = 'outside'

/** The rooms along a wall and the side of it each is on, going from its start: the side its outline runs along the wall with its floor on the left. */
export function roomSides(survey: Survey, wall: Wall): Map<string, WallSide> {
  const curve = wallCurve(wall)
  const axis = curve === null ? wallAxis(wall) : null
  const out = new Map<string, WallSide>()
  for (const room of survey.rooms) {
    for (const edge of room.edges) {
      if (edge.wall?.id !== wall.id || edge.length <= tolerance('noLength')) continue
      const dir = { x: (edge.to.x - edge.from.x) / edge.length, y: (edge.to.y - edge.from.y) / edge.length }
      let way: Vec2
      if (axis !== null) way = axis.dir
      else {
        const middle = { x: (edge.from.x + edge.to.x) / 2, y: (edge.from.y + edge.to.y) / 2 }
        way = curveTangentAt(curve!, alongCurve(curve!, middle, Infinity) ?? 0)
      }
      out.set(room.facts.id, dir.x * way.x + dir.y * way.y > 0 ? 'left' : 'right')
      break
    }
  }
  return out
}

/** The side of the wall `toward` names, and how to say it. */
function towardSide(survey: Survey, wall: Wall, toward: string): { side: WallSide; said: Value } {
  const sides = roomSides(survey, wall)
  const rooms = joined([...sides.keys()].map((id) => name(id)), 'join.comma', 'join.or')
  if (toward === OUTSIDE) {
    const taken = new Set(sides.values())
    if (taken.size === 0) refuse('edit.curve.refused.noRooms', { wall: name(wall.id) })
    if (taken.size === 2) refuse('edit.curve.refused.noOutside', { wall: name(wall.id), rooms })
    return { side: taken.has('left') ? 'right' : 'left', said: sentence('edit.curve.outside') }
  }
  const side = sides.get(toward)
  if (side === undefined) {
    if (sides.size === 0) refuse('edit.curve.refused.noRooms', { wall: name(wall.id) })
    refuse('edit.curve.refused.towardNotAlong', { room: name(toward), wall: name(wall.id), rooms })
  }
  return { side: side!, said: name(survey.byId.get(toward)!.facts.name) }
}

/** Each room along the changed walls, its net area before and after, one line each. */
function areaLines(survey: Survey, patch: Patch, walls: ReadonlySet<string>): string[] {
  const after = surveyPlan(withPatterns(planAfter(survey.plan, patch)))
  const before = roomNets(survey)
  const now = roomNets(after)
  return survey.plan.rooms
    .filter((room) => room.boundary.some((id) => walls.has(id)) || (room.holes ?? []).some((hole) => hole.some((id) => walls.has(id))))
    .map((room) => english(sentence('edit.curve.area', { room: name(room.name), before: m2(before.get(room.id) ?? 0), after: m2(now.get(room.id) ?? 0) })))
}

/** The openings on a wall, each moved so its middle keeps its share of the length: refused by name when one no longer fits. */
function keptShare(plan: FloorPlan, wall: Wall, was: number, length: number, openings: Map<string, OpeningChange>, closed = false): string[] {
  const on = plan.openings.filter((o) => o.wall === wall.id)
  const placed = on.map((o) => ({ o, offset: r3(((o.offset + o.width / 2) * length) / was - o.width / 2) })).sort((a, b) => a.offset - b.offset)
  placed.forEach(({ o, offset }, i) => {
    if (!closed && (offset < -tolerance('joint') || offset + o.width > length + tolerance('joint'))) refuse('edit.curve.refused.openingOff', { opening: name(o.id), wall: name(wall.id), length: m2(length) })
    const next = placed[i + 1]
    if (next !== undefined && offset + o.width > next.offset + tolerance('joint')) refuse('edit.curve.refused.openingsMeet', { a: name(o.id), b: name(next.o.id), wall: name(wall.id) })
    if (offset !== o.offset) openings.set(o.id, { offset })
  })
  return on.map((o) => o.id)
}

const pairOf = (p: Vec2): Pair => [r3(p.x), r3(p.y)]

/** The wall with a new arc, read as the plan will read it, for its length and its faults. */
function withArc(wall: Wall, arc: { centre: Pair; sweep: number }, ends?: { start: Pair; end: Pair }): Wall {
  return { ...wall, ...(ends ?? {}), arc } as Wall
}

export interface BulgeRequest {
  /** Metres from the straight line between its ends to the curve's middle; 0 makes it straight. */
  readonly bulge: number
  /** A room along it, by id, or `outside`: the side it bulges to. Its present side when left out for a curved wall. */
  readonly toward?: string
}

export function bulgeWall(survey: Survey, wallId: string, request: BulgeRequest): Patch {
  const plan = survey.plan
  const wall = plan.walls.find((w) => w.id === wallId)!
  const curve = wallCurve(wall)
  if (curve?.closed === true) refuse('edit.curve.refused.closed', { wall: name(wall.id) })
  const was = wallLength(wall)
  const chord = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])
  const openings = new Map<string, OpeningChange>()
  const walls = new Map<string, WallChange>()
  const said: string[] = []
  if (request.bulge <= tolerance('noLength')) {
    if (curve === null) refuse('edit.curve.refused.straightAlready', { wall: name(wall.id) })
    if (wall.placedBy !== undefined) refuse('edit.curve.refused.faceStraighten', { wall: name(wall.id) })
    walls.set(wall.id, { start: [...wall.start] as Pair, end: [...wall.end] as Pair, arc: null })
    keptShare(plan, wall, was, chord, openings)
    said.push(english(sentence('edit.curve.straightened', { wall: name(wall.id), length: m2(chord), bulge: m2(curveBulge(wall)!.bulge), was: m2(was) })))
  } else {
    if (request.toward === undefined && curve === null) {
      refuse('edit.curve.refused.towardNeeded', { wall: name(wall.id), rooms: joined([...roomSides(survey, wall).keys()].map((id) => name(id)), 'join.comma', 'join.or') })
    }
    const toward = request.toward === undefined ? null : towardSide(survey, wall, request.toward)
    const side = toward?.side ?? curveBulge(wall)!.side
    const arc = arcThroughBulge({ x: wall.start[0], y: wall.start[1] }, { x: wall.end[0], y: wall.end[1] }, request.bulge, side)!
    const stated = { centre: [r6(arc.centre.x), r6(arc.centre.y)] as Pair, sweep: r6(arc.sweep) }
    const after = withArc(wall, stated)
    const fault = curveFault(after)
    if (fault !== null) throw new EditRefused(english(fault.said))
    const now = wallCurve(after)!
    walls.set(wall.id, { start: [...wall.start] as Pair, end: [...wall.end] as Pair, arc: stated })
    keptShare(plan, wall, was, now.length, openings)
    const towardSaid = toward?.said ?? sentence('edit.curve.sameSide')
    const figures = { wall: name(wall.id), bulge: m2(request.bulge), toward: towardSaid, radius: m2(now.radius), length: m2(now.length), was: m2(was) }
    said.push(english(curve === null ? sentence('edit.curve.bulged', figures) : sentence('edit.curve.rebulged', { ...figures, before: m2(curveBulge(wall)!.bulge) })))
  }
  const moved = plan.openings.filter((o) => o.wall === wall.id).map((o) => name(o.id))
  if (moved.length > 0) said.push(english(sentence('edit.curve.openingsShare', { openings: joined(moved, 'join.comma', 'join.and') })))
  const patch: Patch = { walls, openings, removeOpenings: new Set(), rooms: new Map(), said }
  return { ...patch, said: [...said, ...areaLines(survey, patch, new Set([wall.id]))] }
}

export interface MoveCurveRequest {
  /** The new radius, round the same centre. */
  readonly radius?: number
  /** Metres to move the curve: away from its centre (positive) or toward it. */
  readonly offset?: number
}

export function moveCurve(survey: Survey, wallId: string, request: MoveCurveRequest): Patch {
  const plan = survey.plan
  const wall = plan.walls.find((w) => w.id === wallId)!
  const curve = wallCurve(wall)
  if (curve === null) refuse('edit.curve.refused.notCurved', { wall: name(wall.id) })
  const fault = curveFault(wall)
  if (fault !== null) throw new EditRefused(english(fault.said))
  const c = curve!
  const radius = request.radius ?? c.radius + (request.offset ?? 0)
  const by = radius - c.radius
  if (Math.abs(by) < tolerance('touch')) refuse('edit.curve.refused.same', { wall: name(wall.id), radius: m3(c.radius) })
  const halfOf = wall.virtual === true ? 0 : wall.thickness / 2
  if (radius <= halfOf + tolerance('touch')) refuse('edit.curve.refused.tooSmall', { wall: name(wall.id), radius: m3(radius), half: m3(halfOf) })
  const ends = curveEndsAtRadius(c, radius)
  const stated = { centre: [wall.arc!.centre[0], wall.arc!.centre[1]] as Pair, sweep: wall.arc!.sweep }
  const after = withArc(wall, stated, { start: pairOf(ends.start), end: c.closed ? pairOf(ends.start) : pairOf(ends.end) })
  const afterFault = curveFault(after)
  if (afterFault !== null) throw new EditRefused(english(afterFault.said))
  const walls = new Map<string, WallChange>([[wall.id, { start: after.start as Pair, end: after.end as Pair, arc: stated }]])
  const openings = new Map<string, OpeningChange>()
  const length = wallCurve(after)!.length
  const onCurve = keptShare(plan, wall, c.length, length, openings, c.closed)

  // The straight walls that end on the curve, within its thickness, carried along their own lines.
  const floor = wall.floor ?? 'ground'
  const half = wall.virtual === true ? 0 : wall.thickness / 2
  const carried: string[] = []
  for (const other of plan.walls) {
    if (other.id === wall.id || (other.floor ?? 'ground') !== floor) continue
    const change: { start?: Pair; end?: Pair } = {}
    let startBy = 0
    for (const key of ['start', 'end'] as const) {
      const p = { x: other[key][0], y: other[key][1] }
      const w = { x: p.x - c.centre.x, y: p.y - c.centre.y }
      const rho = Math.hypot(w.x, w.y)
      const reach = (other.virtual === true ? 0 : other.thickness / 2) + tolerance('wallContact')
      if (Math.abs(rho - c.radius) > half + tolerance('wallContact') || alongCurve(c, p, reach) === null) continue
      if (other.arc !== undefined) refuse('edit.curve.refused.carryCurve', { other: name(other.id), wall: name(wall.id) })
      const axis = wallAxis(other)
      // |p + λ·dir - centre| = rho + by, the root nearest where it is.
      const b = w.x * axis.dir.x + w.y * axis.dir.y
      const disc = b * b - rho * rho + (rho + by) * (rho + by)
      if (disc < 0) refuse('edit.curve.refused.carryMiss', { other: name(other.id), wall: name(wall.id) })
      const roots = [-b - Math.sqrt(disc), -b + Math.sqrt(disc)]
      const lambda = Math.abs(roots[0]!) < Math.abs(roots[1]!) ? roots[0]! : roots[1]!
      const to = { x: p.x + axis.dir.x * lambda, y: p.y + axis.dir.y * lambda }
      const fixed = key === 'start' ? axis.end : axis.start
      const before = { x: p.x - fixed.x, y: p.y - fixed.y }
      const now = { x: to.x - fixed.x, y: to.y - fixed.y }
      if (Math.hypot(now.x, now.y) <= tolerance('touch') || before.x * now.x + before.y * now.y <= 0) refuse('edit.curve.refused.carryShort', { other: name(other.id), wall: name(wall.id) })
      change[key] = pairOf(to)
      // An opening is placed from the wall's start: one that moves slides each back by as much.
      if (key === 'start') startBy = lambda
    }
    if (change.start === undefined && change.end === undefined) continue
    walls.set(other.id, change)
    carried.push(other.id)
    const s = change.start ?? (other.start as Pair)
    const e = change.end ?? (other.end as Pair)
    const newLength = Math.hypot(e[0] - s[0], e[1] - s[1])
    for (const o of plan.openings) {
      if (o.wall !== other.id) continue
      const offset = r3(o.offset - startBy)
      if (offset < -tolerance('joint') || offset + o.width > newLength + tolerance('joint')) refuse('edit.curve.refused.openingOff', { opening: name(o.id), wall: name(other.id), length: m2(newLength) })
      if (offset !== o.offset) openings.set(o.id, { offset })
    }
  }

  const said = [english(sentence('edit.curve.radius', { wall: name(wall.id), before: m2(c.radius), after: m2(radius), length: m2(length), was: m2(c.length), by: m2(Math.abs(by)), way: sentence(by > 0 ? 'edit.curve.way.out' : 'edit.curve.way.in') }))]
  if (carried.length > 0) said.push(english(sentence('edit.curve.carried', { walls: joined(carried.map((id) => name(id)), 'join.comma', 'join.and') })))
  if (onCurve.length > 0) said.push(english(sentence('edit.curve.openingsRound', { openings: joined(onCurve.map((id) => name(id)), 'join.comma', 'join.and') })))
  const patch: Patch = { walls, openings, removeOpenings: new Set(), rooms: new Map(), said }
  return { ...patch, said: [...said, ...areaLines(survey, patch, new Set([wall.id, ...carried]))] }
}
