/**
 * Curved walls changed (CMD-135): the geometry behind the edits that bulge a straight wall, move
 * a curve round its own centre, split a room with a curved side radially and build a room along
 * a curve.
 *
 * A curved wall (C21, `arc.ts`) is an arc round `arc.centre`, turning `arc.sweep` degrees from
 * `start` to `end`, counter-clockwise positive. Here are the arcs a change gives: the one through
 * two ends whose middle stands a distance off the straight line between them, the pieces a curve
 * is cut into at distances along it, and where a straight line from a point meets a wall's centre
 * line. Pure: numbers in, numbers out; the edits that write them are the CLI's
 * (`edit/curveWall.ts`, `edit/curveRooms.ts`).
 */

import type { Wall } from './plan'
import type { Vec2 } from './vec2'
import { curvePointAt, wallCurve, type WallCurve } from './arc'
import { tolerance } from './tolerances'

const TURN = 2 * Math.PI
const DEGREES = 180 / Math.PI

/** Which side of a wall, going from its start to its end. */
export type WallSide = 'left' | 'right'

/** A curved wall's arc as a plan states it: its centre, and its sweep in degrees. */
export interface StatedArc {
  readonly centre: Vec2
  readonly sweep: number
}

/**
 * The arc from `start` to `end` whose middle stands `bulge` metres off the straight line between
 * them, on its `side` going from `start` to `end`. A bulge of half the distance between the ends
 * is a half circle; more turns past it. Null when the ends are one point or the bulge is nothing:
 * the wall is straight.
 *
 * The radius is (bulge² + (chord/2)²) / (2 bulge) and the sweep 4·atan(bulge / (chord/2)). A
 * curve bulging to the right of its way turns counter-clockwise round a centre on its left, so its
 * sweep is positive; to the left, negative.
 */
export function arcThroughBulge(start: Vec2, end: Vec2, bulge: number, side: WallSide): StatedArc | null {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const chord = Math.hypot(dx, dy)
  if (chord <= tolerance('noLength') || bulge <= tolerance('noLength')) return null
  const half = chord / 2
  const radius = (bulge * bulge + half * half) / (2 * bulge)
  const left = { x: -dy / chord, y: dx / chord }
  // The centre is radius - bulge from the chord's middle, away from the bulge (past it for more than a half circle).
  const away = (side === 'right' ? 1 : -1) * (radius - bulge)
  const centre = { x: (start.x + end.x) / 2 + left.x * away, y: (start.y + end.y) / 2 + left.y * away }
  const turn = 4 * Math.atan(bulge / half)
  return { centre, sweep: (side === 'right' ? 1 : -1) * turn * DEGREES }
}

/**
 * How far a curved wall's middle stands off the straight line between its ends, and to which side
 * going from its start: the bulge `arcThroughBulge` makes it from. Null for a straight wall or a
 * whole circle, which has no ends.
 */
export function curveBulge(wall: Wall): { readonly bulge: number; readonly side: WallSide } | null {
  const curve = wallCurve(wall)
  if (curve === null || curve.closed) return null
  return { bulge: curve.radius * (1 - Math.cos(curve.sweep / 2)), side: curve.sweep > 0 ? 'right' : 'left' }
}

/** Where a curve's ends go when its radius becomes `radius` round the same centre and through the same angles. */
export function curveEndsAtRadius(curve: WallCurve, radius: number): { readonly start: Vec2; readonly end: Vec2 } {
  const at = (angle: number): Vec2 => ({ x: curve.centre.x + radius * Math.cos(angle), y: curve.centre.y + radius * Math.sin(angle) })
  return { start: at(curve.startAngle), end: at(curve.startAngle + curve.sweep) }
}

/** One piece of a curve cut at distances along it: from `lo` to `hi` metres along the curve, as an arc of its own. */
export interface CurvePiece {
  readonly lo: number
  readonly hi: number
  readonly start: Vec2
  readonly end: Vec2
  readonly arc: StatedArc
}

/**
 * A curve cut at the distances `cuts` along it (from its start, along its centre line), as the
 * arcs of its pieces in the order the curve runs. An open curve is cut at the cuts strictly
 * between its ends; a whole circle at two cuts or more, round from the first. A cut at an end, or
 * nearer another than `joint`, cuts nothing.
 */
export function curvePieces(curve: WallCurve, cuts: readonly number[]): CurvePiece[] {
  const near = tolerance('joint')
  const sorted = [...cuts]
    .map((s) => (curve.closed ? ((s % curve.length) + curve.length) % curve.length : s))
    .filter((s) => curve.closed || (s > near && s < curve.length - near))
    .sort((a, b) => a - b)
    .filter((s, i, all) => i === 0 || s - all[i - 1]! > near)
  const stops = curve.closed
    ? sorted.length < 2 ? [] : [...sorted, sorted[0]! + curve.length]
    : [0, ...sorted, curve.length]
  const sign = Math.sign(curve.sweep)
  const out: CurvePiece[] = []
  for (let i = 0; i + 1 < stops.length; i++) {
    const lo = stops[i]!
    const hi = stops[i + 1]!
    out.push({
      lo,
      hi,
      start: curvePointAt(curve, lo),
      end: curvePointAt(curve, hi),
      arc: { centre: curve.centre, sweep: (sign * (hi - lo) * DEGREES) / curve.radius },
    })
  }
  return out
}

/**
 * How far along an open curve, or round a whole circle, a point on its circle lies: null when it
 * lies on the circle beyond the curve's ends by more than `reach` metres along it.
 */
export function alongCurve(curve: WallCurve, p: Vec2, reach: number): number | null {
  const angle = Math.atan2(p.y - curve.centre.y, p.x - curve.centre.x)
  const turned = ((((angle - curve.startAngle) * Math.sign(curve.sweep)) % TURN) + TURN) % TURN
  const s = turned * curve.radius
  if (curve.closed) return s >= curve.length ? 0 : s
  if (s <= curve.length + reach) return Math.min(s, curve.length)
  if (TURN * curve.radius - s <= reach) return 0
  return null
}

/** Where a ray meets a wall's centre line: `t` metres from its origin, `along` metres along the wall from its start. */
export interface RayHit {
  readonly t: number
  readonly along: number
  readonly point: Vec2
}

/**
 * Where the ray from `origin` along the unit direction `dir` meets the wall's centre line, nearest
 * first, farther than `from` metres from the origin: a straight wall's line within `reach` metres
 * past either of its ends, a curve's circle within `reach` along it past its ends.
 */
export function rayMeetsWall(origin: Vec2, dir: Vec2, wall: Wall, from: number, reach: number): RayHit[] {
  const curve = wallCurve(wall)
  const hits: RayHit[] = []
  if (curve === null) {
    const a = { x: wall.start[0], y: wall.start[1] }
    const d = { x: wall.end[0] - a.x, y: wall.end[1] - a.y }
    const len = Math.hypot(d.x, d.y)
    if (len <= tolerance('noLength')) return []
    const u = { x: d.x / len, y: d.y / len }
    const denom = dir.x * u.y - dir.y * u.x
    if (Math.abs(denom) <= tolerance('parallel')) return []
    const w = { x: a.x - origin.x, y: a.y - origin.y }
    const t = (w.x * u.y - w.y * u.x) / denom
    const along = (w.x * dir.y - w.y * dir.x) / denom
    if (t > from && along >= -reach && along <= len + reach) hits.push({ t, along: Math.max(0, Math.min(len, along)), point: { x: origin.x + dir.x * t, y: origin.y + dir.y * t } })
    return hits
  }
  // |origin + t·dir - centre|² = radius²
  const w = { x: origin.x - curve.centre.x, y: origin.y - curve.centre.y }
  const b = w.x * dir.x + w.y * dir.y
  const c = w.x * w.x + w.y * w.y - curve.radius * curve.radius
  const disc = b * b - c
  if (disc < 0) return []
  const root = Math.sqrt(disc)
  for (const t of [-b - root, -b + root]) {
    if (t <= from) continue
    const point = { x: origin.x + dir.x * t, y: origin.y + dir.y * t }
    const along = alongCurve(curve, point, reach)
    if (along !== null) hits.push({ t, along, point })
  }
  return hits.sort((p, q) => p.t - q.t)
}

/** A curve's arc in degrees, as a plan states it. */
export function statedArcOf(curve: WallCurve): StatedArc {
  return { centre: curve.centre, sweep: curve.sweep * DEGREES }
}
