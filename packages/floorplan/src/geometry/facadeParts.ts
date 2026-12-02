/**
 * The parts of a facade (SHT-63): a floor's chimneys, fascias, sign bands, pilasters, stall risers
 * and louvres (`facadeParts`, `FacadePartSchema`), and its roof's dormers (LVL-20), as the solids
 * the 3D view, the 3D files, the elevations and the sections draw.
 *
 * - **A part on a side** stands on the floor's outline as a roof's canopy does (LVL-29,
 *   `roofPartPlace`): a rectangle out from the outline's furthest edge on that side of the floor's
 *   frame, `depth` deep, `width` along the side round `at` (else the whole side), from its `base`
 *   (else the floor's level) to its `height`. A louvre is its blades, spread evenly up its height
 *   (`louvreBladeSpacing` apart when it states no number, each `louvreBladeThickness` thick).
 * - **A chimney** is a stack at `at`, `width` along the frame's east-west sides and `depth` across
 *   them, from its `base` (else the roof's underside where it stands, so it rises through the
 *   roof) to its `height`.
 * - **A dormer** is the solid under its own roof (its underside, as a section cuts it, and the
 *   roof's thickness over it) and over the top of the roof's slope it stands on, within its
 *   rectangle: its front, its sides and its roof, and nothing under the slope.
 *
 * The floor's frame is its roof's (`types/roofFrame.ts`), or, on a floor with no roof, the same
 * rectangle turned to the longest edge of its outline. Heights are metres above the floor's level.
 * Every solid is convex, its faces counter-clockwise seen from outside. Pure, and never throws.
 */

import type { MultiPolygon } from 'polygon-clipping'
import type { FacadePart, FloorPlan } from './plan'
import type { Vec2 } from './vec2'
import type { RoofPlane, RoofShapeOverFloor } from './roofs'
import { floorRoofShape, planeAt, roofUnderside } from './roofs'
import { roofPartPlace } from './roofParts'
import { floorOutline } from './spaces'
import { SLAB_THICKNESS, floorElevations } from './elevations'
import { wholePlan } from './floors'
import { cutOutline, ringOf } from './polygons'
import { limit, tolerance } from './tolerances'
import { roofFrame, type RoofFrame } from '../types/roofFrame'
import { said, type Said } from '../messages/say'

/** A point in the model: x and y on the plan, z up from the floor's level. */
export interface PartPoint {
  readonly x: number
  readonly y: number
  readonly z: number
}

/** A convex solid: its faces, each counter-clockwise seen from outside. */
export type PartSolid = readonly (readonly PartPoint[])[]

/** A solid standing straight up: its outline on the plan, counter-clockwise, from `bottom` to `top`. */
export interface PartBlock {
  readonly outline: readonly Vec2[]
  readonly bottom: number
  readonly top: number
}

/** What a facade's part is: a kind of `FacadePartSchema`, or a roof's dormer. */
export type FacadePartKind = FacadePart['kind'] | 'dormer'

/** Where a part of the facade stands, on its floor. */
export interface FacadePartPlace {
  readonly id: string
  readonly kind: FacadePartKind
  readonly floor: string
  /** It stands on or through the roof (a chimney, a dormer): the roof in front of it hides it. */
  readonly onRoof: boolean
  /** The blocks it is built of, standing straight up; none for a dormer. */
  readonly blocks: readonly PartBlock[]
  /** The same, or a dormer's one solid, as convex solids. */
  readonly solids: readonly PartSolid[]
}

/** A stated part that has no place, and why. */
export interface FacadePartProblem {
  readonly part: FacadePart
  readonly problem: Said
}

export interface FloorFacadeParts {
  readonly places: readonly FacadePartPlace[]
  readonly problems: readonly FacadePartProblem[]
}

const NONE: FloorFacadeParts = { places: [], problems: [] }

/** A box from `bottom` to `top` over an outline, as a solid: its foot, its top and a face on each side. */
export function blockSolid(block: PartBlock): PartSolid {
  const ring = block.outline
  const at = (p: Vec2, z: number): PartPoint => ({ x: p.x, y: p.y, z })
  const sides = ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    return [at(a, block.bottom), at(b, block.bottom), at(b, block.top), at(a, block.top)]
  })
  return [[...ring].reverse().map((p) => at(p, block.bottom)), ring.map((p) => at(p, block.top)), ...sides]
}

/** A plane cutting a solid: what is kept has `n·p + c >= 0`. */
interface Cut {
  readonly n: PartPoint
  readonly c: number
}

const side = (cut: Cut, p: PartPoint): number => cut.n.x * p.x + cut.n.y * p.y + cut.n.z * p.z + cut.c

/** A convex solid cut by a plane, the part kept closed by the cut's own face; null when nothing is kept. */
export function cutSolid(solid: PartSolid, cut: Cut): PartSolid | null {
  const near = tolerance('noLength')
  const faces: PartPoint[][] = []
  const onCut: PartPoint[] = []
  for (const face of solid) {
    const kept: PartPoint[] = []
    for (let i = 0; i < face.length; i++) {
      const a = face[i]!
      const b = face[(i + 1) % face.length]!
      const da = side(cut, a)
      const db = side(cut, b)
      if (da >= -near) kept.push(a)
      if (Math.abs(da) <= near) onCut.push(a)
      if ((da > near && db < -near) || (da < -near && db > near)) {
        const t = da / (da - db)
        const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }
        kept.push(p)
        onCut.push(p)
      }
    }
    if (kept.length >= 3) faces.push(kept)
  }
  if (faces.length === 0) return null
  // The cut's own face, round its points counter-clockwise seen from outside (against n).
  const unique = onCut.filter((p, i) => onCut.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) <= near) === i)
  if (unique.length >= 3) {
    const middle = unique.reduce((m, p) => ({ x: m.x + p.x / unique.length, y: m.y + p.y / unique.length, z: m.z + p.z / unique.length }), { x: 0, y: 0, z: 0 })
    const out = { x: -cut.n.x, y: -cut.n.y, z: -cut.n.z }
    const helper = Math.abs(out.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 }
    const crossOf = (a: PartPoint, b: PartPoint): PartPoint => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })
    const e1 = crossOf(helper, out)
    const e2 = crossOf(out, e1)
    const angle = (p: PartPoint): number => {
      const d = { x: p.x - middle.x, y: p.y - middle.y, z: p.z - middle.z }
      return Math.atan2(d.x * e2.x + d.y * e2.y + d.z * e2.z, d.x * e1.x + d.y * e1.y + d.z * e1.z)
    }
    faces.push([...unique].sort((a, b) => angle(a) - angle(b)))
  }
  return faces
}

/** The floor's frame: its roof's, else the rectangle round its outline turned to its longest edge. */
function frameOf(shape: RoofShapeOverFloor | null, rings: readonly (readonly Vec2[])[]): RoofFrame | null {
  if (shape !== null) return shape.frame
  const lines = rings.flatMap((ring) => ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length]!
    return { start: [a.x, a.y] as const, end: [b.x, b.y] as const }
  }))
  return roofFrame(lines)
}

/** A rectangle on the plan, counter-clockwise, round `at`: `width` along `east`, `depth` along `north`. */
function stackOutline(frame: RoofFrame, at: Vec2, width: number, depth: number): Vec2[] {
  const point = (u: number, v: number): Vec2 => ({ x: at.x + u * frame.east.x + v * frame.north.x, y: at.y + u * frame.east.y + v * frame.north.y })
  return [point(-width / 2, -depth / 2), point(width / 2, -depth / 2), point(width / 2, depth / 2), point(-width / 2, depth / 2)]
}

/** A dormer as the solid under its own roof and over the top of the slope it stands on. */
function dormerSolid(place: RoofShapeOverFloor['dormers'][number], thickness: number): PartSolid | null {
  const ring = place.outline
  const over = (plane: RoofPlane): number => Math.max(...ring.map((p) => planeAt(plane, p)))
  const low = Math.min(...ring.map((p) => planeAt(place.plane, p)))
  const high = Math.max(...place.planes.map(over)) + thickness
  let solid: PartSolid | null = blockSolid({ outline: ring, bottom: low, top: high })
  // Over the top of the roof's slope: z >= plane + thickness.
  solid = cutSolid(solid, { n: { x: -place.plane.gx, y: -place.plane.gy, z: 1 }, c: -(place.plane.z0 + thickness) })
  // Under each plane of its own roof's top: z <= plane + thickness.
  for (const plane of place.planes) {
    if (solid === null) return null
    solid = cutSolid(solid, { n: { x: plane.gx, y: plane.gy, z: -1 }, c: plane.z0 + thickness })
  }
  return solid
}

/** A louvre's blades, evenly up its height, each a block across its rectangle. */
function louvreBlades(part: FacadePart, outline: readonly Vec2[], base: number): PartBlock[] {
  const rise = part.height - base
  const count = part.blades ?? Math.max(1, Math.round(rise / limit('louvreBladeSpacing')))
  const thick = Math.min(limit('louvreBladeThickness'), rise / count)
  return Array.from({ length: count }, (_, i) => {
    const middle = base + (rise * (i + 0.5)) / count
    return { outline, bottom: middle - thick / 2, top: middle + thick / 2 }
  })
}

/**
 * The parts of the facade on a floor of `plan` (the plan as drawn, after the work): its stated
 * parts and its roof's dormers, each with its solids, and each stated part with no place with why.
 * `clearHeight` is the floor's own, where a chimney on a roof Grid works out (a flat roof on the
 * walls) stands; left out, such a chimney's foot is its floor's level.
 */
export function floorFacadeParts(plan: FloorPlan, floor: string, clearHeight?: number): FloorFacadeParts {
  const stated = (plan.floors ?? []).find((f) => f.id === floor)
  if (stated === undefined) return NONE
  const parts = stated.facadeParts ?? []
  const shape = floorRoofShape(plan, floor)
  const dormers = shape?.dormers ?? []
  if (parts.length === 0 && dormers.length === 0) return NONE
  const places: FacadePartPlace[] = []
  const problems: FacadePartProblem[] = []
  if (parts.length > 0) {
    const rings = (floorOutline(plan, floor) ?? []).filter((ring) => ring.length >= 3)
    const outline: MultiPolygon = rings.map((ring) => [ringOf(ring)])
    const frame = frameOf(shape, rings)
    for (const part of parts) {
      if (frame === null) {
        problems.push({ part, problem: said('issue.floor/facade-part-misplaced.nowhere', { side: part.side ?? 'north' }) })
        continue
      }
      if (part.kind === 'chimney') {
        const at = { x: part.at![0], y: part.at![1] }
        const ring = stackOutline(frame, at, part.width!, part.depth)
        const base = part.base ?? (shape !== null ? Math.min(...[at, ...ring].map((p) => roofUnderside(shape, p))) : (clearHeight ?? 0))
        if (!(part.height > base + tolerance('joint'))) {
          problems.push({ part, problem: said('issue.floor/facade-part-misplaced.low') })
          continue
        }
        const block = { outline: ring, bottom: base, top: part.height }
        places.push({ id: part.id, kind: part.kind, floor, onRoof: true, blocks: [block], solids: [blockSolid(block)] })
        continue
      }
      const placed = roofPartPlace({ id: part.id, kind: 'canopy', side: part.side!, depth: part.depth, height: part.height, ...(part.width === undefined ? {} : { width: part.width }), ...(part.at === undefined ? {} : { at: part.at }) }, frame, outline)
      if ('problem' in placed) {
        problems.push({ part, problem: said('issue.floor/facade-part-misplaced.nowhere', { side: part.side! }) })
        continue
      }
      const base = part.base ?? 0
      const blocks = part.kind === 'louvre' ? louvreBlades(part, placed.outline, base) : [{ outline: placed.outline, bottom: base, top: part.height }]
      places.push({ id: part.id, kind: part.kind, floor, onRoof: false, blocks, solids: blocks.map(blockSolid) })
    }
  }
  for (const place of dormers) {
    const solid = dormerSolid(place, SLAB_THICKNESS)
    if (solid !== null) places.push({ id: place.dormer.id, kind: 'dormer', floor, onRoof: true, blocks: [], solids: [solid] })
  }
  return { places, problems }
}

/**
 * The parts of the facade the 3D view raises from a plan: on a floor's slice, that floor's; on a
 * plan that is no slice, every floor's, each from its own floor's level (C5), as its walls are.
 * The whole plan is read only when a floor has a part or a dormer.
 */
export function sceneFacadeParts(plan: FloorPlan): FacadePartPlace[] {
  const { floor } = wholePlan(plan)
  const floors = plan.floors ?? []
  const ids = floor !== null ? [floor] : floors.map((f) => f.id)
  const wanted = ids.filter((id) => {
    const f = floors.find((x) => x.id === id)
    return f !== undefined && ((f.facadeParts ?? []).length > 0 || (f.roof?.dormers ?? []).length > 0)
  })
  if (wanted.length === 0) return []
  const whole = floor === null ? plan : wholePlan(plan).whole
  const levels = floorElevations(whole).floors
  return [...new Set(wanted)].flatMap((id) => floorFacadeParts(whole, id, levels.get(id)?.clearHeight).places)
}

/** What covers a part from the front, as a facade sees it: a plane of the roof and the pieces of it. */
export interface PartCover {
  readonly plane: RoofPlane
  readonly pieces: MultiPolygon
}

/**
 * A solid as a facade sees it, looking against `direction` with `across` to the right: how far
 * its nearest point stands the side's way (`near`), and the outline it shows across the view as
 * `[u, z]` rings, `z` from the ground floor's level (`lift` is its floor's). Where a plane of
 * `covers` (at `lift`, `thickness` thick) stands in front of its nearest point, what that plane
 * hides of it is cut away. No ring when nothing of it shows.
 */
export function partSeen(solid: PartSolid, direction: Vec2, across: Vec2, lift: number, covers: readonly PartCover[] = [], thickness = SLAB_THICKNESS): { near: number; rings: [number, number][][] } {
  const points = solid.flat()
  const dot = (p: { x: number; y: number }, d: Vec2): number => p.x * d.x + p.y * d.y
  const near = Math.max(...points.map((p) => dot(p, direction)))
  const hull = convexHull(points.map((p): [number, number] => [dot(p, across), p.z + lift]))
  if (hull.length < 3) return { near, rings: [] }
  const shown: MultiPolygon = [[[...hull, hull[0]!]]]
  const hidden: MultiPolygon[] = []
  if (covers.length > 0) {
    const reach = Math.max(1, ...covers.flatMap((c) => c.pieces.flat(3).map(Math.abs)), ...points.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)))) * 4
    const front = near + tolerance('noLength')
    const at = (u: number, d: number): [number, number] => [across.x * u + direction.x * d, across.y * u + direction.y * d]
    const ahead: MultiPolygon = [[[at(-reach, front), at(reach, front), at(reach, reach), at(-reach, reach), at(-reach, front)]]]
    for (const cover of covers) {
      const nearer = cutOutline('intersection', cover.pieces, [ahead]) ?? []
      for (const polygon of nearer) {
        const ring = (polygon[0] ?? []).map(([x, y]): [number, number] => [dot({ x, y }, across), lift + planeAt(cover.plane, { x, y }) + thickness])
        if (ring.length >= 4) hidden.push([[ring]])
      }
    }
  }
  const left = hidden.length === 0 ? shown : (cutOutline('difference', shown, hidden) ?? shown)
  const rings = left.map((polygon) => {
    const ring = polygon[0] ?? []
    const open = ring.length > 1 && ring[0]![0] === ring[ring.length - 1]![0] && ring[0]![1] === ring[ring.length - 1]![1] ? ring.slice(0, -1) : ring
    return open.map(([u, z]): [number, number] => [u, z])
  })
  return { near, rings: rings.filter((ring) => ring.length >= 3) }
}

/** The convex hull of points, counter-clockwise, with no point repeated. */
function convexHull(points: readonly [number, number][]): [number, number][] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (sorted.length < 3) return sorted
  const turn = (o: [number, number], a: [number, number], b: [number, number]): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: readonly [number, number][]): [number, number][] => {
    const out: [number, number][] = []
    for (const p of list) {
      while (out.length >= 2 && turn(out[out.length - 2]!, out[out.length - 1]!, p) <= tolerance('noLength') ** 2) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}
