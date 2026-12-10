/**
 * A figure's outline on paper (LIN-3): its pieces seen from one side, joined, rounded, thinned to
 * the paper's tolerance and put on the micrometre grid.
 *
 * - A ball seen from any side is a disc, so a hull of balls is seen as the hull of their discs
 *   (A. M. Andrew, "Another efficient algorithm for convex hulls in two dimensions", 1979).
 * - A wheel's rim is the join of short capsules round it, so it keeps its hole however it is turned.
 * - The body's capsules are joined (`polygon-clipping`, MIT), then rounded by two passes of corner
 *   cutting (G. M. Chaikin, "An algorithm for high speed curve generation", 1974).
 * - Every ring is thinned so no point moves more than the paper's tolerance (D. H. Douglas and
 *   T. K. Peucker, "Algorithms for the reduction of the number of points required to represent a
 *   digitized line or its caricature", 1973), joined again so no ring crosses another, and every
 *   point is rounded to the micrometre: the same figure gives the same numbers on every system.
 */
import polygonClipping from 'polygon-clipping'
import type { MultiPolygon, Pair, Polygon, Ring } from 'polygon-clipping'
import { cosDeg, sinDeg } from '../recipes/maths'
import { TOLERANCES, tolerance } from '../geometry/tolerances'
import type { Hull, Rim, V3 } from './body'
import type { Point } from './types'

/** How a point in space lands on paper: across is `x · p`, up is `y · p`, both unit and square to each other. */
export interface Projection {
  readonly x: V3
  readonly y: V3
}

/** A disc as points round it, sixteen of them. */
const DISC: readonly Pair[] = Array.from({ length: 16 }, (_, k) => [cosDeg(22.5 * k), sinDeg(22.5 * k)] as Pair)

const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const on = (p: Projection, q: V3): Pair => [dot(p.x, q), dot(p.y, q)]
const cross = (o: Pair, a: Pair, b: Pair): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

/** The convex hull of points, counter-clockwise, by Andrew's monotone chain. */
export function convexHull(points: readonly Pair[]): Pair[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (sorted.length < 3) return sorted
  const lower: Pair[] = []
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop()
    lower.push(p)
  }
  const upper: Pair[] = []
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]!
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop()
    upper.push(p)
  }
  lower.pop()
  upper.pop()
  return [...lower, ...upper]
}

/** Discs round projected centres, as points. */
function discs(centres: readonly (readonly [Pair, number])[]): Pair[] {
  const out: Pair[] = []
  for (const [c, r] of centres) for (const [cx, cy] of DISC) out.push([c[0] + r * cx, c[1] + r * cy])
  return out
}

/** A hull seen through `p`: a convex ring, counter-clockwise. */
export function seenHull(h: Hull, p: Projection): Pair[] {
  const points = discs(h.balls.map((b) => [on(p, b.c), b.r] as const))
  for (const q of h.points) points.push(on(p, q))
  return convexHull(points)
}

/** A rim seen through `p`: capsules between points round it, each a convex ring. */
export function seenRim(rim: Rim, p: Projection): Pair[][] {
  const steps = 24
  const round: Pair[] = []
  for (let k = 0; k < steps; k++) {
    const deg = (360 * k) / steps
    const c = cosDeg(deg) * rim.radius
    const s = sinDeg(deg) * rim.radius
    round.push(on(p, [rim.centre[0] + c * rim.u[0] + s * rim.v[0], rim.centre[1] + c * rim.u[1] + s * rim.v[1], rim.centre[2] + c * rim.u[2] + s * rim.v[2]]))
  }
  return round.map((a, k) => convexHull(discs([[a, rim.tube], [round[(k + 1) % steps]!, rim.tube]])))
}

const closed = (ring: readonly Pair[]): Ring => (ring.length > 0 ? [...ring, ring[0]!] : [])
const open = (ring: Ring): Pair[] => {
  const last = ring.length - 1
  return last > 0 && ring[0]![0] === ring[last]![0] && ring[0]![1] === ring[last]![1] ? ring.slice(0, last) : [...ring]
}

const rounded = (v: number, grid: number): number => (grid > 0 ? Math.round(v / grid) * grid + 0 : v)

/**
 * The join of polygons, retried with every point rounded to coarser grids when the library cannot
 * close a ring, as Grid's other joins are (`joinGrids`). Empty when every try fails.
 */
export function join(polygons: readonly Polygon[]): MultiPolygon {
  const usable = polygons.filter((p) => p.length > 0 && p[0]!.length >= 4)
  if (usable.length === 0) return []
  for (const grid of TOLERANCES.joinGrids.values) {
    const snapped = usable.map((poly) => poly.map((ring) => ring.map(([x, y]) => [rounded(x, grid), rounded(y, grid)] as Pair)))
    try {
      return polygonClipping.union(snapped[0]!, ...snapped.slice(1))
    } catch {
      continue
    }
  }
  return []
}

/** The part of `a` inside `b`, or none when the library cannot work it out. */
export function overlap(a: MultiPolygon, b: MultiPolygon): MultiPolygon {
  if (a.length === 0 || b.length === 0) return []
  for (const grid of TOLERANCES.joinGrids.values) {
    const snap = (m: MultiPolygon): MultiPolygon => m.map((poly) => poly.map((ring) => ring.map(([x, y]) => [rounded(x, grid), rounded(y, grid)] as Pair)))
    try {
      return polygonClipping.intersection(snap(a), snap(b))
    } catch {
      continue
    }
  }
  return []
}

/** The part of `a` outside `b`. */
export function without(a: MultiPolygon, b: MultiPolygon): MultiPolygon {
  if (a.length === 0 || b.length === 0) return a
  for (const grid of TOLERANCES.joinGrids.values) {
    const snap = (m: MultiPolygon): MultiPolygon => m.map((poly) => poly.map((ring) => ring.map(([x, y]) => [rounded(x, grid), rounded(y, grid)] as Pair)))
    try {
      return polygonClipping.difference(snap(a), snap(b))
    } catch {
      continue
    }
  }
  return a
}

/** One pass of corner cutting on a closed ring: each side gives the points a quarter and three quarters along it. */
function chaikinOnce(ring: readonly Pair[]): Pair[] {
  const out: Pair[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    out.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]])
  }
  return out
}

/** A ring rounded by `passes` of corner cutting. */
export function chaikin(ring: readonly Pair[], passes: number): Pair[] {
  let out = [...ring]
  for (let k = 0; k < passes; k++) out = chaikinOnce(out)
  return out
}

/** Every ring of a join rounded by two passes of corner cutting. */
export function roundedRings(m: MultiPolygon): Polygon[] {
  return m.map((poly) => poly.map((ring) => closed(chaikin(open(ring), 2))))
}

/** How far `p` lies from the segment from `a` to `b`. */
function offSegment(p: Pair, a: Pair, b: Pair): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l2 = dx * dx + dy * dy
  let t = l2 > 0 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0
  t = Math.max(0, Math.min(1, t))
  const ex = a[0] + t * dx - p[0]
  const ey = a[1] + t * dy - p[1]
  return Math.sqrt(ex * ex + ey * ey)
}

/** An open line thinned so no point it drops lies farther than `tolerance` from what is kept. */
function thinLine(points: readonly Pair[], tolerance: number): Pair[] {
  if (points.length <= 2) return [...points]
  const keep = new Array<boolean>(points.length).fill(false)
  keep[0] = true
  keep[points.length - 1] = true
  const stack: [number, number][] = [[0, points.length - 1]]
  while (stack.length > 0) {
    const [i, j] = stack.pop()!
    let far = -1
    let worst = tolerance
    for (let k = i + 1; k < j; k++) {
      const d = offSegment(points[k]!, points[i]!, points[j]!)
      if (d > worst) {
        worst = d
        far = k
      }
    }
    if (far >= 0) {
      keep[far] = true
      stack.push([i, far], [far, j])
    }
  }
  return points.filter((_, k) => keep[k])
}

/** A closed ring thinned to `tolerance`: split at its first point and the point farthest from it, each half thinned. */
export function thinRing(ring: readonly Pair[], tolerance: number): Pair[] {
  if (ring.length <= 4) return [...ring]
  const first = ring[0]!
  let far = 0
  let most = -1
  for (let k = 1; k < ring.length; k++) {
    const dx = ring[k]![0] - first[0]
    const dy = ring[k]![1] - first[1]
    const d = dx * dx + dy * dy
    if (d > most) {
      most = d
      far = k
    }
  }
  const a = thinLine(ring.slice(0, far + 1), tolerance)
  const b = thinLine([...ring.slice(far), first], tolerance)
  return [...a, ...b.slice(1, -1)]
}

/** Twice a ring's signed area: positive counter-clockwise. */
export function ringArea2(ring: readonly Pair[] | readonly Point[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    sum += a[0] * b[1] - b[0] * a[1]
  }
  return sum
}

/**
 * A join's rings, thinned to `tolerance` metres, joined again, every point rounded to the
 * micrometre, each outer ring counter-clockwise and starting at its lowest point (then leftmost)
 * and followed by its holes clockwise, the polygons in order of their first points.
 */
export function finished(m: MultiPolygon, toleranceMetres: number): Point[][] {
  const grid = tolerance('shellGrid')
  const thinned: Polygon[] = m.map((poly) => poly.map((ring) => closed(thinRing(open(ring), toleranceMetres))).filter((ring) => ring.length >= 4))
  const again = join(thinned.filter((p) => p.length > 0))
  const polys: Point[][][] = []
  for (const poly of again) {
    const rings: Point[][] = []
    for (const [k, ring] of poly.entries()) {
      const pts: Point[] = []
      for (const [x, y] of open(ring)) {
        const q: Point = [rounded(x, grid), rounded(y, grid)]
        const last = pts[pts.length - 1]
        if (!last || last[0] !== q[0] || last[1] !== q[1]) pts.push(q)
      }
      while (pts.length > 1 && pts[0]![0] === pts[pts.length - 1]![0] && pts[0]![1] === pts[pts.length - 1]![1]) pts.pop()
      if (pts.length < 3) continue
      const area = ringArea2(pts)
      if (area === 0) continue
      const outer = k === 0
      if ((area > 0) !== outer) pts.reverse()
      rings.push(startLowest(pts))
    }
    if (rings.length > 0 && ringArea2(rings[0]!) > 0) polys.push(rings)
  }
  polys.sort((a, b) => a[0]![0]![1] - b[0]![0]![1] || a[0]![0]![0] - b[0]![0]![0])
  return polys.flat()
}

/** A ring started at its lowest point, the leftmost of those. */
function startLowest(ring: Point[]): Point[] {
  let best = 0
  for (let k = 1; k < ring.length; k++) {
    const p = ring[k]!
    const q = ring[best]!
    if (p[1] < q[1] || (p[1] === q[1] && p[0] < q[0])) best = k
  }
  return [...ring.slice(best), ...ring.slice(0, best)]
}

/** Rings as `finished` gives them, by piece: each outer ring, then the holes after it. */
export function ringGroups<T extends readonly Point[]>(rings: readonly T[]): T[][] {
  const out: T[][] = []
  for (const ring of rings) {
    if (ringArea2(ring) > 0 || out.length === 0) out.push([ring])
    else out[out.length - 1]!.push(ring)
  }
  return out
}

/** Rings as a join takes them: each outer ring with the holes after it. */
export function asPolygons(rings: readonly (readonly Point[])[]): MultiPolygon {
  const out: Polygon[] = []
  for (const ring of rings) {
    const r = closed(ring.map((p) => [p[0], p[1]] as Pair))
    if (ringArea2(ring) > 0 || out.length === 0) out.push([r])
    else out[out.length - 1]!.push(r)
  }
  return out
}

/** The area of rings as `finished` gives them: outer rings less their holes. */
export function ringsArea(rings: readonly (readonly Point[])[]): number {
  return rings.reduce((sum, ring) => sum + ringArea2(ring) / 2, 0)
}

/** The area of a join. */
export function multiArea(m: MultiPolygon): number {
  let sum = 0
  for (const poly of m) for (const ring of poly) sum += ringArea2(open(ring)) / 2
  return sum
}
