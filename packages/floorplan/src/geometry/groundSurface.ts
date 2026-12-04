/**
 * CNT-49: the ground on a slope.
 *
 * A plan may state the ground round the building in more than one place (C7): at its sides
 * (`site.groundSides`, C4's four sides of the building's extent), as a fall (`site.fall`, a slope
 * in percent toward a compass point of the drawing, through `site.ground`, else 0, at the middle of
 * the building), or along edges of the plot (`site.groundEdges`, the level at each corner of the
 * edge: a street that falls along it). Grid takes the one even slope, a plane over the plan, that
 * fits every stated level best (least squares):
 *
 * - a side is its level at the two ends of that face of the building's extent;
 * - an edge of the plot is its level at its two corners;
 * - `ground`, stated beside a side or an edge, is its level at the middle of the building;
 * - with a fall stated, the slope is the fall's and only the height is fitted;
 * - levels that lie along one line alone leave the ground level across that line.
 *
 * Levels that lie on one even slope are met exactly. When they do not, `offBy` is how far the
 * slope taken is off the furthest of them, and `worst` names it, so it is said, never hidden.
 *
 * VEW-86: with spot levels stated (`site.spotLevels`, the ground's level at points of the plan),
 * the ground passes through every stated level instead (`groundSpots.ts`): `at` reads the
 * triangulated ground, and `along` its profile between two points, which the sections and
 * elevations draw. `gradient` and `slope` stay the even slope that fits the levels best, for the
 * words; `offBy` is then how far apart two levels stated at one point are, halved.
 *
 * LVL-30: breaklines (`site.breaklines`, a level at each point of a line) and level pads
 * (`site.pads`, an area flat at one level) are part of the same ground: their points are levels
 * stated, and their lines are edges of the triangles, so the ground runs straight along a
 * breakline and bends at it, and lies flat on a pad, its edge the top or the foot of the bank
 * round it. A level stated inside a pad is left out of the triangles; `offBy` and `worst` then
 * say how far the pad is off it. `facets` gives the ground as planar pieces for the 3D views.
 *
 * A plan that states none of them has no surface (null): its ground is LVL-4's one level.
 * Pure, and never throws.
 */

import type { FloorPlan } from './plan'
import { planBounds } from './floorplan'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { boundaryEdgeCount, type FallToward } from '../types/floorplan'
import { spotGround, type GroundFacet, type GroundProfile, type SpotPoint } from './groundSpots'
import { pointInPolygon } from './innerPoint'
import { thingGround } from './siteLevels'

/** CNT-49: where a stated level is: a side of the building, an edge of the plot, the fall's middle or the site's ground. */
export type GroundSource =
  | { readonly kind: 'side'; readonly side: 'north' | 'east' | 'south' | 'west' }
  | { readonly kind: 'edge'; readonly edge: number }
  | { readonly kind: 'ground' }
  /** VEW-86: a spot level, by its number in `site.spotLevels` (from 1). */
  | { readonly kind: 'spot'; readonly spot: number }
  /** LVL-30: a point of a breakline, by the line's number in `site.breaklines` (from 1). */
  | { readonly kind: 'breakline'; readonly line: number }
  /** LVL-30: a corner of a level pad, by its number in `site.pads` (from 1). */
  | { readonly kind: 'pad'; readonly pad: number }
  /** ARE-90: a point of a site thing that states its level, by the thing's id. */
  | { readonly kind: 'thing'; readonly thing: string }

/** One stated level at a point of the plan. */
export interface GroundControl {
  readonly at: Vec2
  readonly level: number
  readonly from: GroundSource
}

/** The ground on a slope: a plane over the plan, `level = c + gx * x + gy * y`. */
export interface GroundSurface {
  /** The ground's level at a point of the plan. */
  readonly at: (p: Vec2) => number
  /** How much the ground rises per metre along x and along y. */
  readonly gradient: Vec2
  /** The level at the plan's origin. */
  readonly c: number
  /** The fall, in percent: how steep it is at its steepest. */
  readonly slope: number
  /** The way it falls on the drawing (a unit vector), or null when it is level. */
  readonly toward: Vec2 | null
  /** The lowest and the highest ground under the building's walls. */
  readonly low: number
  readonly high: number
  /** The stated levels it is fitted to. */
  readonly controls: readonly GroundControl[]
  /** How far it is off the furthest stated level, metres; 0 when every one is met. */
  readonly offBy: number
  /** The stated level it is furthest off, when `offBy` is more than nothing. */
  readonly worst: GroundControl | null
  /**
   * VEW-86: the ground's profile from `a` to `b` (`[metres from a, level]`), when it passes
   * through spot levels; absent on one even slope, which is a straight line along any line.
   */
  readonly along?: (a: Vec2, b: Vec2) => GroundProfile
  /**
   * LVL-30: the ground as planar pieces covering the plan out to `reach` metres past every level
   * stated, when it passes through spot levels, breaklines or pads; absent on one even slope.
   */
  readonly facets?: (reach: number) => GroundFacet[]
}

/** The way each compass point of the drawing lies, north up it (C4). */
const TOWARD: Readonly<Record<FallToward, Vec2>> = {
  north: { x: 0, y: 1 },
  'north-east': { x: Math.SQRT1_2, y: Math.SQRT1_2 },
  east: { x: 1, y: 0 },
  'south-east': { x: Math.SQRT1_2, y: -Math.SQRT1_2 },
  south: { x: 0, y: -1 },
  'south-west': { x: -Math.SQRT1_2, y: -Math.SQRT1_2 },
  west: { x: -1, y: 0 },
  'north-west': { x: -Math.SQRT1_2, y: Math.SQRT1_2 }
}

/** Whether the plan states the ground on a slope at all. */
export function statesSlope(plan: FloorPlan): boolean {
  const site = plan.site
  return site !== undefined && (site.groundSides !== undefined || site.fall !== undefined || (site.groundEdges ?? []).length > 0 || statesSpots(plan))
}

/** VEW-86: whether the plan states spot levels, so its ground passes through them. LVL-30: or breaklines or pads. ARE-90: or a site thing's level. */
export function statesSpots(plan: FloorPlan): boolean {
  const site = plan.site
  return (site?.spotLevels ?? []).length > 0 || (site?.breaklines ?? []).length > 0 || (site?.pads ?? []).length > 0 || thingsOfGround(plan).parts.length > 0
}

/** ARE-90: the site things' part of the ground; none beside a fall, which gives the ground one even slope. */
export function thingsOfGround(plan: FloorPlan): ReturnType<typeof thingGround> {
  return plan.site === undefined || plan.site.fall !== undefined ? { parts: [], setAside: [] } : thingGround(plan.site)
}

/** LVL-30: a pad's corners as points of the plan, the last left off when it repeats the first. */
function padRing(pad: NonNullable<NonNullable<FloorPlan['site']>['pads']>[number]): Vec2[] {
  return pad.points.slice(0, boundaryEdgeCount(pad.points)).map((p) => ({ x: p[0], y: p[1] }))
}

/** LVL-30: whether a point lies inside a pad, further than `noLength` from its edge. */
function insidePad(p: Vec2, ring: readonly Vec2[]): boolean {
  const near = tolerance('noLength')
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = [ring[i]!, ring[(i + 1) % ring.length]!]
    const d = { x: b.x - a.x, y: b.y - a.y }
    const len2 = d.x * d.x + d.y * d.y
    const t = len2 > 0 ? Math.max(0, Math.min(1, (d.x * (p.x - a.x) + d.y * (p.y - a.y)) / len2)) : 0
    if (Math.hypot(a.x + d.x * t - p.x, a.y + d.y * t - p.y) <= near) return false
  }
  return pointInPolygon(p, ring)
}

/**
 * LVL-30: the levels and lines the ground's triangles are made from: every stated level but those
 * inside a pad (the pad is flat at its own level there), each breakline's points in order and each
 * pad's edge round it at the pad's level.
 */
function groundShape(plan: FloorPlan, controls: readonly GroundControl[]): { points: SpotPoint[]; lines: SpotPoint[][] } {
  const site = plan.site
  const things = thingsOfGround(plan).parts
  const rings = [...(site?.pads ?? []).map(padRing), ...things.flatMap((part) => part.pads.map((pad) => [...pad.ring]))]
  const kept = (p: Vec2): boolean => !rings.some((ring) => insidePad(p, ring))
  const points = controls.filter((c) => kept(c.at)).map((c) => ({ at: c.at, level: c.level }))
  const lines: SpotPoint[][] = []
  for (const line of site?.breaklines ?? []) {
    const chain = line.points.map((p) => ({ at: { x: p[0], y: p[1] }, level: p[2] }))
    if (chain.every((p) => kept(p.at))) lines.push(chain)
  }
  ;(site?.pads ?? []).forEach((pad, i) => {
    const ring = rings[i]!
    if (ring.length >= 3) lines.push([...ring, ring[0]!].map((at) => ({ at, level: pad.level })))
  })
  // ARE-90: the things' lines and the edges of their pads. A line inside a pad is left out, as a breakline's is.
  for (const part of things) {
    for (const line of part.lines) if (line.every((p) => kept(p.at))) lines.push(line.map((p) => ({ at: p.at, level: p.level })))
    for (const pad of part.pads) lines.push([...pad.ring, pad.ring[0]!].map((at) => ({ at, level: pad.level })))
  }
  return { points, lines }
}

/** The building's walls' ends, or the corners of its extent, or the origin. */
function buildingPoints(plan: FloorPlan): Vec2[] {
  const points: Vec2[] = []
  for (const w of plan.walls) {
    for (const p of [w.start, w.end]) if (Number.isFinite(p[0]) && Number.isFinite(p[1])) points.push({ x: p[0], y: p[1] })
  }
  if (points.length > 0) return points
  for (const floor of plan.floors ?? []) for (const p of floor.outline ?? []) points.push({ x: p[0], y: p[1] })
  if (points.length > 0) return points
  for (const p of plan.site?.boundary ?? []) points.push({ x: p[0], y: p[1] })
  return points.length > 0 ? points : [{ x: 0, y: 0 }]
}

function extentOf(plan: FloorPlan): { min: Vec2; max: Vec2 } {
  try {
    const b = planBounds(plan)
    if ([b.min.x, b.min.y, b.max.x, b.max.y].every(Number.isFinite) && b.max.x >= b.min.x && b.max.y >= b.min.y) return { min: b.min, max: b.max }
  } catch {
    // Read from the points below.
  }
  const points = buildingPoints(plan)
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  return { min: { x: Math.min(...xs), y: Math.min(...ys) }, max: { x: Math.max(...xs), y: Math.max(...ys) } }
}

/** The stated levels, each at its point of the plan. */
export function groundControls(plan: FloorPlan): GroundControl[] {
  const site = plan.site
  if (site === undefined) return []
  const { min, max } = extentOf(plan)
  const out: GroundControl[] = []
  const sides = site.groundSides
  if (sides !== undefined) {
    const ends: Record<'north' | 'east' | 'south' | 'west', [Vec2, Vec2]> = {
      north: [{ x: min.x, y: max.y }, { x: max.x, y: max.y }],
      east: [{ x: max.x, y: min.y }, { x: max.x, y: max.y }],
      south: [{ x: min.x, y: min.y }, { x: max.x, y: min.y }],
      west: [{ x: min.x, y: min.y }, { x: min.x, y: max.y }]
    }
    for (const side of ['north', 'east', 'south', 'west'] as const) {
      const level = sides[side]
      if (level === undefined || !Number.isFinite(level)) continue
      for (const at of ends[side]) out.push({ at, level, from: { kind: 'side', side } })
    }
  }
  const boundary = site.boundary
  if (boundary !== undefined) {
    const edges = boundaryEdgeCount(boundary)
    for (const g of site.groundEdges ?? []) {
      if (!(g.edge >= 1 && g.edge <= edges)) continue
      const a = boundary[g.edge - 1]!
      const b = boundary[g.edge % edges]!
      out.push({ at: { x: a[0], y: a[1] }, level: g.start, from: { kind: 'edge', edge: g.edge } })
      out.push({ at: { x: b[0], y: b[1] }, level: g.end ?? g.start, from: { kind: 'edge', edge: g.edge } })
    }
  }
  site.spotLevels?.forEach((spot, i) => out.push({ at: { x: spot.at[0], y: spot.at[1] }, level: spot.level, from: { kind: 'spot', spot: i + 1 } }))
  // LVL-30: every point of a breakline, and every corner of a pad at its level.
  site.breaklines?.forEach((line, i) => line.points.forEach((p) => out.push({ at: { x: p[0], y: p[1] }, level: p[2], from: { kind: 'breakline', line: i + 1 } })))
  site.pads?.forEach((pad, i) => padRing(pad).forEach((at) => out.push({ at, level: pad.level, from: { kind: 'pad', pad: i + 1 } })))
  // ARE-90: every point of a site thing that states its level. When nothing else gives the ground
  // its shape, the building's corners stand on the site's one ground level, so a sunken terrace
  // does not take the whole site down with it.
  const things = thingsOfGround(plan).parts
  if (things.length > 0 && out.length === 0) {
    const points = buildingPoints(plan)
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    for (const at of [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]) out.push({ at, level: site.ground ?? 0, from: { kind: 'ground' } })
  }
  for (const part of things) {
    const from = { kind: 'thing', thing: part.thing } as const
    for (const pad of part.pads) for (const at of pad.ring) out.push({ at, level: pad.level, from })
    for (const line of part.lines) for (const p of line) out.push({ at: p.at, level: p.level, from })
    for (const p of part.points) out.push({ at: p.at, level: p.level, from })
  }
  if (site.ground !== undefined && Number.isFinite(site.ground) && (out.length > 0 || site.fall !== undefined)) {
    out.push({ at: { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2 }, level: site.ground, from: { kind: 'ground' } })
  }
  return out
}

/**
 * The gradient that fits the levels best: the least-squares solution of the plane through their
 * mean, the shortest one where they leave it open (levels along one line, or at one point).
 * LVL-53 reads it for a room's sloping floor too.
 */
export function fitGradient(points: readonly { readonly at: Vec2; readonly level: number }[], mean: Vec2, level: number): Vec2 {
  let sxx = 0
  let sxy = 0
  let syy = 0
  let sxz = 0
  let syz = 0
  for (const p of points) {
    const dx = p.at.x - mean.x
    const dy = p.at.y - mean.y
    const dz = p.level - level
    sxx += dx * dx
    sxy += dx * dy
    syy += dy * dy
    sxz += dx * dz
    syz += dy * dz
  }
  // The 2 by 2 matrix's eigenvectors, and the part of (sxz, syz) along each kept one.
  const trace = sxx + syy
  const det = sxx * syy - sxy * sxy
  const disc = Math.sqrt(Math.max(0, (trace * trace) / 4 - det))
  const l1 = trace / 2 + disc
  const l2 = trace / 2 - disc
  const small = Math.max(l1, 1) * tolerance('noLength')
  const vector = (l: number): Vec2 => {
    const v = Math.abs(sxy) > tolerance('noLength') ? { x: l - syy, y: sxy } : sxx >= syy ? (l === l1 ? { x: 1, y: 0 } : { x: 0, y: 1 }) : l === l1 ? { x: 0, y: 1 } : { x: 1, y: 0 }
    const n = Math.hypot(v.x, v.y)
    return n === 0 ? { x: 1, y: 0 } : { x: v.x / n, y: v.y / n }
  }
  let g = { x: 0, y: 0 }
  for (const l of [l1, l2]) {
    if (!(l > small)) continue
    const v = vector(l)
    const k = (v.x * sxz + v.y * syz) / l
    g = { x: g.x + k * v.x, y: g.y + k * v.y }
  }
  return g
}

/** CNT-49: the ground on a slope the plan states, or null when it states none. See the module's header. */
export function groundSurface(plan: FloorPlan): GroundSurface | null {
  if (!statesSlope(plan)) return null
  const site = plan.site!
  const controls = groundControls(plan)
  const { min, max } = extentOf(plan)
  const middle = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2 }
  let gradient: Vec2
  let c: number
  const fall = site.fall
  if (fall !== undefined && Number.isFinite(fall.slope)) {
    const d = TOWARD[fall.toward]
    gradient = { x: (-fall.slope / 100) * d.x + 0, y: (-fall.slope / 100) * d.y + 0 }
    const offsets = controls.map((p) => p.level - (gradient.x * p.at.x + gradient.y * p.at.y))
    c = offsets.length === 0 ? -(gradient.x * middle.x + gradient.y * middle.y) : offsets.reduce((a, b) => a + b, 0) / offsets.length
  } else if (controls.length === 0) {
    gradient = { x: 0, y: 0 }
    c = site.ground ?? 0
  } else {
    const mean = { x: controls.reduce((a, p) => a + p.at.x, 0) / controls.length, y: controls.reduce((a, p) => a + p.at.y, 0) / controls.length }
    const level = controls.reduce((a, p) => a + p.level, 0) / controls.length
    gradient = fitGradient(controls, mean, level)
    c = level - (gradient.x * mean.x + gradient.y * mean.y)
  }
  // VEW-86: through every stated level once spot levels are stated. LVL-30: bending along every
  // breakline and pad edge, flat on every pad.
  const shape = statesSpots(plan) ? groundShape(plan, controls) : null
  const spots = shape === null ? null : spotGround(shape.points, shape.lines)
  const at = spots === null ? (p: Vec2): number => c + gradient.x * p.x + gradient.y * p.y : spots.at
  let offBy = 0
  let worst: GroundControl | null = null
  for (const p of controls) {
    const off = Math.abs(p.level - at(p.at))
    if (off > offBy) {
      offBy = off
      worst = p
    }
  }
  if (!(offBy > tolerance('sameFloorLevel'))) {
    offBy = 0
    worst = null
  }
  const levels = buildingPoints(plan).map(at)
  const steep = Math.hypot(gradient.x, gradient.y)
  return {
    at,
    gradient,
    c,
    slope: steep * 100,
    toward: steep > tolerance('noSlope') ? { x: -gradient.x / steep, y: -gradient.y / steep } : null,
    low: Math.min(...levels),
    high: Math.max(...levels),
    controls,
    offBy,
    worst,
    ...(spots === null ? {} : { along: spots.along, facets: spots.facets })
  }
}
