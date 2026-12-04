/**
 * LVL-57 (C36): a sloping ceiling, a room's `ceiling.slope`, as a plane.
 *
 * Two marks: the ceiling rises steadily from the first mark's height to the second's along the
 * line between them and is level square to it. Three: the plane through them. Every height here is
 * metres above the room's own floor, as the marks state them; a reader in the storey's frame raises
 * the plane by the room's floor offset (`raisedBy`).
 *
 * The ceiling is the slope, never higher than the room's stated `height` (`slopeCap`), and never
 * higher than the roof its floor states (each reader takes the lower of the two, as it does for a
 * flat ceiling). Where the slope reaches the floor the room has no air (`slopeAtLeast` at 0).
 *
 * The plane's lowest and highest over a floor are at corners: `planeCorners` gives, for several
 * planes, the height at every corner of the part of the floor each one is the lowest over, which
 * the volumes and the headroom both read. Pure, and never throws on a plan the schema read.
 */
import type { MultiPolygon } from 'polygon-clipping'
import type { CeilingMark, Room } from '../types/floorplan'
import type { RoofPlane } from './roofs'
import type { Vec2 } from './vec2'
import { cutOutline, multiArea } from './polygons'
import { tolerance } from './tolerances'

/** The plane through a sloping ceiling's marks, heights above the room's floor; null when they give none. */
export function ceilingSlopePlane(marks: readonly CeilingMark[]): RoofPlane | null {
  const [a, b, c] = marks
  if (a === undefined || b === undefined) return null
  const spread = tolerance('ceilingSlopeSpread')
  const ux = b.at[0] - a.at[0]
  const uy = b.at[1] - a.at[1]
  const length = Math.hypot(ux, uy)
  if (!(length >= spread)) return null
  let gx: number
  let gy: number
  if (c === undefined) {
    // Steady along a→b, level square to it.
    const rise = (b.height - a.height) / (length * length)
    gx = rise * ux
    gy = rise * uy
  } else {
    const vx = c.at[0] - a.at[0]
    const vy = c.at[1] - a.at[1]
    const det = ux * vy - uy * vx
    if (!(Math.abs(det) / length >= spread)) return null
    const dh1 = b.height - a.height
    const dh2 = c.height - a.height
    gx = (dh1 * vy - dh2 * uy) / det
    gy = (ux * dh2 - vx * dh1) / det
  }
  const z0 = a.height - gx * a.at[0] - gy * a.at[1]
  return [z0, gx, gy].every(Number.isFinite) ? { z0, gx, gy } : null
}

/** The room's sloping ceiling as a plane above its floor, or null when it states none. */
export function roomCeilingPlane(room: Room): RoofPlane | null {
  const marks = room.ceiling?.slope
  return marks === undefined ? null : ceilingSlopePlane(marks)
}

/** Whether the room states a sloping ceiling Grid can read. */
export const hasSlopedCeiling = (room: Room): boolean => roomCeilingPlane(room) !== null

/** The most a sloping ceiling rises to over its floor: the room's stated height, or null when it states none. */
export function slopeCap(room: Room): number | null {
  return room.height !== undefined && Number.isFinite(room.height) && room.height > 0 ? room.height : null
}

/** The plane raised by `by` metres: a height above the room's floor read above its storey's. */
export const raisedBy = (plane: RoofPlane, by: number): RoofPlane => ({ z0: plane.z0 + by, gx: plane.gx, gy: plane.gy })

/** A level plane at `height`. */
export const levelPlane = (height: number): RoofPlane => ({ z0: height, gx: 0, gy: 0 })

const heightAt = (plane: RoofPlane, x: number, y: number): number => plane.z0 + plane.gx * x + plane.gy * y

/** A large polygon over the part of the plan where `a` is no higher than `b`, round `pieces`. */
export function halfPlane(a: RoofPlane, b: RoofPlane, pieces: MultiPolygon): MultiPolygon {
  const xs = pieces.flatMap((polygon) => polygon.flatMap((ring) => ring.map(([x]) => x)))
  const ys = pieces.flatMap((polygon) => polygon.flatMap((ring) => ring.map(([, y]) => y)))
  if (xs.length === 0) return []
  const span = 1 + Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)
  const box: [number, number][] = [
    [Math.min(...xs) - span, Math.min(...ys) - span],
    [Math.max(...xs) + span, Math.min(...ys) - span],
    [Math.max(...xs) + span, Math.max(...ys) + span],
    [Math.min(...xs) - span, Math.max(...ys) + span],
  ]
  // a - b = c0 + cx·x + cy·y ≤ 0: clip the box to it, one edge at a time.
  const f = (x: number, y: number): number => a.z0 - b.z0 + (a.gx - b.gx) * x + (a.gy - b.gy) * y
  const out: [number, number][] = []
  for (let i = 0; i < box.length; i++) {
    const p = box[i]!
    const q = box[(i + 1) % box.length]!
    const fp = f(p[0], p[1])
    const fq = f(q[0], q[1])
    if (fp <= 0) out.push(p)
    if ((fp < 0 && fq > 0) || (fp > 0 && fq < 0)) {
      const t = fp / (fp - fq)
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])])
    }
  }
  return out.length < 3 ? [] : [[out]]
}

/** The part of `pieces` where `a` is no higher than `b`. */
export function whereNoHigher(a: RoofPlane, b: RoofPlane, pieces: MultiPolygon): MultiPolygon {
  if (pieces.length === 0) return []
  const half = halfPlane(a, b, pieces)
  if (half.length === 0) return []
  const cut = cutOutline('intersection', pieces, [half]) ?? []
  return multiArea(cut) <= tolerance('noArea') ? [] : cut
}

/** The part of `pieces` with at least `height` under `plane`. */
export const slopeAtLeast = (plane: RoofPlane, height: number, pieces: MultiPolygon): MultiPolygon => whereNoHigher(levelPlane(height), plane, pieces)

/** Each plane with the part of `pieces` it is the lowest over (the earlier one where two are equal). */
export function lowestRegions(planes: readonly RoofPlane[], pieces: MultiPolygon): { readonly plane: RoofPlane; readonly region: MultiPolygon }[] {
  return planes.map((plane, i) => {
    let region: MultiPolygon = pieces
    planes.forEach((other, j) => {
      if (j === i || region.length === 0) return
      const half = halfPlane(plane, other, pieces)
      region = half.length === 0 ? [] : (cutOutline('intersection', region, [half]) ?? [])
    })
    return { plane, region }
  })
}

/**
 * The ceiling's height at every corner of the floor and of each piece of it under one plane: a
 * plane's least and most over a polygon are at its corners, and where two planes meet over the
 * floor (a ridge, a hip, a slope meeting its flat top) the pieces have corners on that line.
 */
export function planeCorners(planes: readonly RoofPlane[], pieces: MultiPolygon): number[] {
  const heights: number[] = []
  for (const { plane, region } of lowestRegions(planes, pieces)) {
    for (const polygon of region) for (const ring of polygon) for (const [x, y] of ring) heights.push(heightAt(plane, x, y))
  }
  return heights
}

/** The corners of `planeCorners`, as points, for a reader whose height at a point is more than the planes. */
export function cornerPoints(planes: readonly RoofPlane[], pieces: MultiPolygon): Vec2[] {
  const points: Vec2[] = []
  for (const { region } of lowestRegions(planes, pieces)) {
    for (const polygon of region) for (const ring of polygon) for (const [x, y] of ring) points.push({ x, y })
  }
  return points
}

/**
 * The ceiling along a line from `a` to `b`, `length` metres apart: its height above the room's floor
 * at each point where it turns, from 0 to `length`, the lower of the slope and `cap`. Two points, or
 * three where the slope meets its cap.
 */
export function slopeAlong(plane: RoofPlane, cap: number | null, a: Vec2, b: Vec2, length: number): { readonly at: number; readonly height: number }[] {
  const ha = heightAt(plane, a.x, a.y)
  const hb = heightAt(plane, b.x, b.y)
  const top = cap ?? Number.POSITIVE_INFINITY
  const out: { at: number; height: number }[] = [{ at: 0, height: Math.min(top, ha) }]
  if ((ha - top) * (hb - top) < 0) out.push({ at: (length * (top - ha)) / (hb - ha), height: top })
  out.push({ at: length, height: Math.min(top, hb) })
  return out
}
