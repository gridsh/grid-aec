/**
 * WRT-113: a room that wraps a neighbour, and a polygon edge that follows one, in rooms text.
 *
 *   room <id> "<name>" <use> wraps <room> depth <d> [from <deg>] [sweep <deg>]
 *   room <id> "<name>" <use> polygon x,y x,y follows <room> x,y ...
 *
 * `wraps` makes a band round the neighbour's outer edge: its inside face one wall off the
 * neighbour's (the wall the two would have between them), `depth` deep. `from` and `sweep` keep
 * the sector of it seen from the neighbour's middle, from that angle (degrees counter-clockwise
 * from east) turning that far; the rooms already written on the floor cut it, each with its own
 * wall between. What is left must be one piece with no hole: a ring wholly round the neighbour is
 * refused, as a room holds no hole.
 *
 * `follows <room>` between two points of a polygon runs that edge along the neighbour's outer
 * edge, one wall off it, from the point on it nearest the first point to the point nearest the
 * next, the shorter way round.
 *
 * The outline is the neighbour's moved out (`offsetOutline`): a corner on a curve of it moves out
 * along the curve's radius, so the pieces stay at the curve's stations, face the neighbour's one
 * by one and are joined into curved walls (WRT-78) on the circle the curve's radius and the wall
 * make; a corner between two straight sides is mitred. The shapes carry their circles.
 *
 * Pure: outlines in, outlines out.
 */
import polygonClipping, { type Pair, type Polygon } from 'polygon-clipping'
import { tolerance } from '../geometry/tolerances'
import { curveOfPiece, type CurveCircle } from './curves'

type P = readonly [number, number]

/** An outline with the circles its curved pieces lie on. */
export interface Outline {
  readonly poly: readonly P[]
  readonly curves?: readonly CurveCircle[] | undefined
}

/** Why a wrap cannot be made: it is a ring with a hole, it comes in pieces, or nothing is left. */
export type WrapFault = { readonly fault: 'ring' } | { readonly fault: 'pieces'; readonly count: number } | { readonly fault: 'none' }

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]]
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]]
const mul = (a: P, k: number): P => [a[0] * k, a[1] * k]
const dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1]
const cross = (a: P, b: P): number => a[0] * b[1] - a[1] * b[0]
const len = (a: P): number => Math.hypot(a[0], a[1])
const unit = (a: P): P => {
  const l = len(a)
  return l > 0 ? [a[0] / l, a[1] / l] : [0, 0]
}
const none = (): number => tolerance('noLength')

function signedArea(pts: readonly P[]): number {
  let s = 0
  for (let i = 0; i < pts.length; i++) s += cross(pts[i]!, pts[(i + 1) % pts.length]!)
  return s / 2
}

const ccw = (pts: readonly P[]): P[] => (signedArea(pts) < 0 ? [...pts].reverse() : [...pts])

/** A side moved out: a straight line (a point on it and its way) or a circle. */
type Moved = { readonly line: true; readonly p: P; readonly d: P } | { readonly line: false; readonly c: P; readonly r: number }

/** The point of two moved sides that meet nearest `near`; null when they do not meet. */
function meet(a: Moved, b: Moved, near: P): P | null {
  if (a.line && b.line) {
    const den = cross(a.d, b.d)
    if (Math.abs(den) < tolerance('parallel')) return null
    const s = cross(sub(b.p, a.p), b.d) / den
    return add(a.p, mul(a.d, s))
  }
  if (!a.line && !b.line) {
    // Two circles: the same one, or two meeting without a kink, share the point along their radius.
    if (len(sub(a.c, b.c)) < none() && Math.abs(a.r - b.r) < none()) return add(a.c, mul(unit(sub(near, a.c)), a.r))
    const d = len(sub(b.c, a.c))
    if (d < none() || d > a.r + b.r + tolerance('joint') || d < Math.abs(a.r - b.r) - tolerance('joint')) return add(a.c, mul(unit(sub(near, a.c)), a.r))
    const x = (d * d + a.r * a.r - b.r * b.r) / (2 * d)
    const h = Math.sqrt(Math.max(0, a.r * a.r - x * x))
    const e = unit(sub(b.c, a.c))
    const m = add(a.c, mul(e, x))
    const n: P = [-e[1], e[0]]
    const p1 = add(m, mul(n, h))
    const p2 = sub(m, mul(n, h))
    return len(sub(p1, near)) <= len(sub(p2, near)) ? p1 : p2
  }
  const line = (a.line ? a : b) as Extract<Moved, { line: true }>
  const circle = (a.line ? b : a) as Extract<Moved, { line: false }>
  const f = sub(line.p, circle.c)
  const B = dot(f, line.d)
  const C = dot(f, f) - circle.r * circle.r
  const disc = B * B - C
  if (disc < -tolerance('joint')) return null
  const root = Math.sqrt(Math.max(0, disc))
  const p1 = add(line.p, mul(line.d, -B + root))
  const p2 = add(line.p, mul(line.d, -B - root))
  return len(sub(p1, near)) <= len(sub(p2, near)) ? p1 : p2
}

/**
 * An outline moved out by `by` (in when `by` is below 0): each straight side along its normal, each
 * piece of a curve onto the circle `by` out from its own (larger where the curve bows out of the
 * room, smaller where it bows in), each corner where its two sides meet. The circles come with it.
 */
export function offsetOutline(outline: Outline, by: number): { poly: P[]; curves: CurveCircle[] } {
  const poly = ccw(outline.poly)
  const n = poly.length
  const curves: CurveCircle[] = []
  const moved: Moved[] = poly.map((p, i) => {
    const q = poly[(i + 1) % n]!
    const curve = curveOfPiece(outline.curves, p, q)
    if (curve !== null) {
      // The room's inside is on the left of a counter-clockwise side: a centre there bows the curve out.
      const out = cross(sub(q, p), sub(curve.c, p)) > 0 ? 1 : -1
      const r = curve.r + out * by
      if (!curves.some((c) => len(sub(c.c, curve.c)) < none() && Math.abs(c.r - r) < none())) curves.push({ c: curve.c, r })
      return { line: false, c: curve.c, r }
    }
    const d = unit(sub(q, p))
    return { line: true, p: add(p, mul([d[1], -d[0]], by)), d }
  })
  const out = poly.map((p, i) => {
    const before = moved[(i - 1 + n) % n]!
    const after = moved[i]!
    const prev = poly[(i - 1 + n) % n]!
    const next = poly[(i + 1) % n]!
    const normal = unit(add(unit([p[1] - prev[1], prev[0] - p[0]]), unit([next[1] - p[1], p[0] - next[0]])))
    return meet(before, after, add(p, mul(normal, by))) ?? add(p, mul(normal, by))
  })
  return { poly: out, curves }
}

/** The ring of a polygon-clipping polygon as an open outline, counter-clockwise. */
const ringOf = (ring: readonly Pair[]): P[] => ccw(ring.slice(0, -1).map((p) => [p[0], p[1]] as P))
const closed = (poly: readonly P[]): Pair[] => [...poly.map((p) => [p[0], p[1]] as Pair), [poly[0]![0], poly[0]![1]]]

/**
 * The band round `neighbour`: from `gap` out to `gap + depth`, kept to the sector from `from`
 * turning `sweep` radians round the neighbour's middle when given, less each of `others` moved
 * out by its own wall. One outline with its circles, or why there is none.
 */
export function wrapShape(
  neighbour: Outline,
  gap: number,
  depth: number,
  sector: { readonly from: number; readonly sweep: number } | null,
  others: ReadonlyArray<{ readonly outline: Outline; readonly gap: number }>,
): { poly: P[]; curves: CurveCircle[] } | WrapFault {
  const inner = offsetOutline(neighbour, gap)
  const outer = offsetOutline(neighbour, gap + depth)
  let region: Polygon[]
  if (sector === null) region = polygonClipping.difference([closed(outer.poly)], [closed(inner.poly)])
  else {
    // A sector is walked along each ring between the two rays, so no corner on a ray is met twice.
    const xs = neighbour.poly.map((p) => p[0])
    const ys = neighbour.poly.map((p) => p[1])
    const centre: P = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
    const [a0, a1] = sector.sweep >= 0 ? [sector.from, sector.from + sector.sweep] : [sector.from + sector.sweep, sector.from]
    const out = between(outer.poly, centre, a0, a1)
    const inside = between(inner.poly, centre, a0, a1)
    if (out === null || inside === null) return { fault: 'none' }
    region = [[closed(ccw([...out, ...[...inside].reverse()]))]]
  }
  const cutCurves: CurveCircle[] = []
  for (const other of others) {
    const moved = offsetOutline(other.outline, other.gap)
    cutCurves.push(...moved.curves)
    region = polygonClipping.difference(region, [closed(moved.poly)])
  }
  const area = (poly: Polygon): number => poly.reduce((s, ring, k) => s + (k === 0 ? 1 : -1) * Math.abs(signedArea(ring.slice(0, -1) as P[])), 0)
  const pieces = region.filter((poly) => area(poly) > tolerance('areaEqual'))
  if (pieces.length === 0) return { fault: 'none' }
  if (pieces.length > 1) return { fault: 'pieces', count: pieces.length }
  if (pieces[0]!.length > 1) return { fault: 'ring' }
  return { poly: ringOf(pieces[0]![0]!), curves: [...inner.curves, ...outer.curves, ...cutCurves] }
}

/** Where a ray from `c` at angle `a` first crosses a closed outline: the side (from corner `i`) and how far along it. */
function crossing(ring: readonly P[], c: P, a: number): { i: number; t: number; at: P } | null {
  const u: P = [Math.cos(a), Math.sin(a)]
  let best: { i: number; t: number; at: P; s: number } | null = null
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]!
    const e = sub(ring[(i + 1) % ring.length]!, p)
    const den = cross(u, e)
    if (Math.abs(den) < tolerance('noArea')) continue
    const w = sub(p, c)
    const s = cross(w, e) / den
    const t = cross(w, u) / den
    if (s > 0 && t >= -tolerance('relativeNoise') && t < 1 - tolerance('relativeNoise') && (best === null || s < best.s)) best = { i, t: Math.max(0, t), at: add(p, mul(e, Math.max(0, t))), s }
  }
  return best
}

/** The stretch of a counter-clockwise outline round `c` from the ray at `a0` to the ray at `a1`, both crossings included; null when a ray misses it. */
function between(ring: readonly P[], c: P, a0: number, a1: number): P[] | null {
  const from = crossing(ring, c, a0)
  const to = crossing(ring, c, a1)
  if (from === null || to === null) return null
  const n = ring.length
  const out: P[] = [from.at]
  if (!(from.i === to.i && to.t >= from.t && a1 - a0 < Math.PI)) {
    let i = (from.i + 1) % n
    for (let k = 0; k < n; k++) {
      out.push(ring[i]!)
      if (i === to.i) break
      i = (i + 1) % n
    }
  }
  out.push(to.at)
  return out.filter((p, k) => k === 0 || len(sub(p, out[k - 1]!)) > none())
}

/** The point of a closed outline nearest `p`: the side it is on (from corner `i`), how far along it, and the point, on its circle when the side is a piece of one. */
function nearestOn(ring: readonly P[], p: P, curves: readonly CurveCircle[]): { i: number; t: number; at: P } {
  let best = { i: 0, t: 0, at: ring[0]!, d: Infinity }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    const ab = sub(b, a)
    const l2 = dot(ab, ab)
    const t = l2 > 0 ? Math.min(1, Math.max(0, dot(sub(p, a), ab) / l2)) : 0
    const at = add(a, mul(ab, t))
    const d = len(sub(p, at))
    if (d < best.d) best = { i, t, at, d }
  }
  const curve = curveOfPiece(curves, ring[best.i]!, ring[(best.i + 1) % ring.length]!)
  if (curve !== null) best = { ...best, at: add(curve.c, mul(unit(sub(best.at, curve.c)), curve.r)) }
  return best
}

/**
 * The points an edge from `p` to `q` takes to follow `neighbour`'s outer edge one `gap` off it:
 * the point on it nearest `p`, its corners the shorter way round to the point nearest `q`, and
 * that point; `p` and `q` themselves left out. The circles come with them.
 */
export function followEdge(neighbour: Outline, gap: number, p: P, q: P): { points: P[]; curves: CurveCircle[] } {
  const moved = offsetOutline(neighbour, gap)
  const ring = moved.poly
  const n = ring.length
  const from = nearestOn(ring, p, moved.curves)
  const to = nearestOn(ring, q, moved.curves)
  const walk = (forward: boolean): P[] => {
    const out: P[] = [from.at]
    if (from.i === to.i && (forward ? to.t >= from.t : to.t <= from.t)) return [...out, to.at]
    let i = forward ? (from.i + 1) % n : from.i
    for (let k = 0; k <= n; k++) {
      out.push(ring[i]!)
      if (forward ? i === to.i : (i - 1 + n) % n === to.i) break
      i = forward ? (i + 1) % n : (i - 1 + n) % n
    }
    return [...out, to.at]
  }
  const length = (pts: readonly P[]): number => pts.slice(1).reduce((s, b, k) => s + len(sub(b, pts[k]!)), 0)
  const ahead = walk(true)
  const back = walk(false)
  const path = length(ahead) <= length(back) ? ahead : back
  // The ends are left out where they are the polygon's own points; corners met twice once.
  const points: P[] = []
  for (const point of path) {
    const last = points[points.length - 1]
    if (last !== undefined && len(sub(point, last)) <= none()) continue
    points.push(point)
  }
  if (points.length > 0 && len(sub(points[0]!, p)) <= tolerance('joint')) points.shift()
  if (points.length > 0 && len(sub(points[points.length - 1]!, q)) <= tolerance('joint')) points.pop()
  return { points, curves: moved.curves }
}
