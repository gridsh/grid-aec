/**
 * ARE-132: the walk across the site, from a door out of a building to one of the site's things or
 * to another building's door, along the site's walking ways: its paths, roads, streets, lanes and
 * steps drawn by their walking line.
 *
 * The ways are walked on their centre lines, either way. They join where two centre lines cross,
 * and where one way's end lies on another's centre line or near its end, within half the wider
 * way's width (as the lanes measure joins lanes). A start steps straight onto its nearest way (and
 * any as near); an end is reached straight from the nearest points of the way nearest it. One
 * search from every start at once finds the best start, end and walk, each start counted with the
 * length already walked to it and each end with the length still to walk from it.
 *
 * A straight line across the ground is taken instead when the site has no walking way, or when it
 * is no longer than the walk off the paths would be (the start to its nearest way and the end to
 * its). Fences, hedges and walls are not looked at on a straight leg, and the climb of a ramp or
 * steps is left out: the lengths are on plan.
 *
 * Pure: a plan and points in, plain data out.
 */
import type { SiteThing, SiteThingKind } from '../types/floorplan'
import { pointInPolygon } from './innerPoint'
import type { FloorPlan } from './plan'
import { SITE_THING_WORDS } from './plot'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'

/** The kinds of site thing a person walks along. */
export const SITE_WALK_KINDS: readonly SiteThingKind[] = ['path', 'road', 'street', 'lane', 'steps']

/** One walking way of the site: its centre line and half its width. */
export interface SiteWay {
  readonly id: string
  readonly label: string
  readonly kind: SiteThingKind
  readonly points: readonly Vec2[]
  readonly half: number
}

/** Where a walk across the site may start: a point, with the length already walked to it, m. */
export interface SiteWalkStart {
  readonly point: Vec2
  readonly before: number
}

/** Where it may end: a point, a line or an area (three or more points), with the length still to walk from it, m. */
export interface SiteWalkEnd {
  readonly shape: readonly Vec2[]
  readonly after: number
}

/** The best walk across the site. */
export interface SiteWalk {
  /** Whether any start reaches any end; false when the ways the start and the end stand nearest do not join. */
  readonly found: boolean
  /** The start and end taken, by their index in the lists given. */
  readonly start: number
  readonly end: number
  /** Across the site only, m: off the paths and along them. */
  readonly length: number
  /** The parts of `length` walked straight across the ground, to and from the ways (or all of it when straight). */
  readonly offWays: number
  /** The ways walked along, in order, each once for each time it is entered. */
  readonly ways: readonly string[]
  /** The line walked, from the start's point to the point it reaches the end at. */
  readonly points: readonly Vec2[]
  /** True when no way was walked along: straight across the ground. */
  readonly straight: boolean
  /** With `found` false: the straight distance between the nearest start and end, for the answer to give. */
  readonly apart: number
}

const pointsOf = (thing: SiteThing): Vec2[] => (thing.points ?? []).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).map(([x, y]) => ({ x, y }))
const lineLength = (points: readonly Vec2[]): number => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y), 0)
const far = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y)

/** The site's walking ways: each path, road, street, lane or steps with a centre line of two points or more and a width. */
export function siteWays(plan: Pick<FloorPlan, 'site'>): SiteWay[] {
  return (plan.site?.things ?? []).flatMap((thing) => {
    if (!SITE_WALK_KINDS.includes(thing.kind) || thing.width === undefined) return []
    const points = pointsOf(thing)
    if (points.length < 2 || lineLength(points) <= tolerance('noLength')) return []
    return [{ id: thing.id, label: thing.label ?? SITE_THING_WORDS[thing.kind][0], kind: thing.kind, points, half: thing.width / 2 }]
  })
}

/** The nearest point of segment a–b to p, and its share t along it. */
function onSegment(a: Vec2, b: Vec2, p: Vec2): { point: Vec2; t: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return { point: { x: a.x + t * dx, y: a.y + t * dy }, t }
}

/** Where segments a–b and c–d cross, as shares along each, or null. */
function crossing(a: Vec2, b: Vec2, c: Vec2, d: Vec2): { t: number; u: number } | null {
  const rx = b.x - a.x
  const ry = b.y - a.y
  const sx = d.x - c.x
  const sy = d.y - c.y
  const den = rx * sy - ry * sx
  if (Math.abs(den) <= tolerance('noLength') ** 2) return null
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u } : null
}

/** A way's stations at its points: the length along it to each. */
function stationsOf(points: readonly Vec2[]): number[] {
  const out = [0]
  for (let i = 1; i < points.length; i++) out.push(out[i - 1]! + far(points[i - 1]!, points[i]!))
  return out
}

/** The point at a station along a line. */
function pointAt(points: readonly Vec2[], stations: readonly number[], station: number): Vec2 {
  for (let i = 1; i < points.length; i++) {
    if (station <= stations[i]! || i === points.length - 1) {
      const len = stations[i]! - stations[i - 1]!
      const t = len === 0 ? 0 : Math.max(0, Math.min(1, (station - stations[i - 1]!) / len))
      const a = points[i - 1]!
      const b = points[i]!
      return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }
    }
  }
  return points[0]!
}

/** The nearest point of a line to p: its distance, its station and the point. */
function nearestOn(points: readonly Vec2[], stations: readonly number[], p: Vec2): { distance: number; station: number; point: Vec2 } {
  let best = { distance: Infinity, station: 0, point: points[0]! }
  for (let i = 1; i < points.length; i++) {
    const near = onSegment(points[i - 1]!, points[i]!, p)
    const distance = far(near.point, p)
    if (distance < best.distance) best = { distance, station: stations[i - 1]! + near.t * (stations[i]! - stations[i - 1]!), point: near.point }
  }
  return best
}

/** The edges of an end's shape: a point is one, a line its pieces, an area its sides closed. */
function edgesOf(shape: readonly Vec2[]): [Vec2, Vec2][] {
  if (shape.length === 1) return [[shape[0]!, shape[0]!]]
  const edges: [Vec2, Vec2][] = []
  for (let i = 1; i < shape.length; i++) edges.push([shape[i - 1]!, shape[i]!])
  if (shape.length >= 3) edges.push([shape.at(-1)!, shape[0]!])
  return edges
}

/** The distance from p to an end's shape: 0 inside an area. */
function toShape(shape: readonly Vec2[], p: Vec2): { distance: number; point: Vec2 } {
  if (shape.length >= 3 && pointInPolygon(p, shape)) return { distance: 0, point: p }
  let best = { distance: Infinity, point: shape[0]! }
  for (const [a, b] of edgesOf(shape)) {
    const near = onSegment(a, b, p).point
    const distance = far(near, p)
    if (distance < best.distance) best = { distance, point: near }
  }
  return best
}

/**
 * Each piece of a way's nearest points to an end's shape: its station, the point on the way, the
 * point on the shape and the distance. A piece that runs alongside the shape gives both ends of
 * the stretch it is nearest along, so the walk takes whichever is nearer its way there.
 */
function closestToShape(points: readonly Vec2[], stations: readonly number[], shape: readonly Vec2[]): { station: number; on: Vec2; at: Vec2; distance: number }[] {
  const out: { station: number; on: Vec2; at: Vec2; distance: number }[] = []
  const edges = edgesOf(shape)
  const eps = tolerance('noLength')
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    const len = stations[i]! - stations[i - 1]!
    const found: { t: number; at: Vec2; distance: number }[] = []
    for (const [c, d] of edges) {
      const crossed = c === d ? null : crossing(a, b, c, d)
      if (crossed !== null) found.push({ t: crossed.t, at: { x: a.x + crossed.t * (b.x - a.x), y: a.y + crossed.t * (b.y - a.y) }, distance: 0 })
      for (const [p, t] of [[a, 0], [b, 1]] as const) {
        const near = onSegment(c, d, p).point
        found.push({ t, at: near, distance: far(near, p) })
      }
      for (const q of [c, d]) {
        const near = onSegment(a, b, q)
        found.push({ t: near.t, at: q, distance: far(near.point, q) })
      }
    }
    // A piece that starts inside an area reaches it there.
    if (shape.length >= 3 && pointInPolygon(a, shape)) found.push({ t: 0, at: a, distance: 0 })
    const best = Math.min(...found.map((f) => f.distance))
    const taken: number[] = []
    for (const f of found) {
      if (f.distance > best + eps || taken.some((t) => Math.abs(t - f.t) * len <= eps)) continue
      taken.push(f.t)
      out.push({ station: stations[i - 1]! + f.t * len, on: { x: a.x + f.t * (b.x - a.x), y: a.y + f.t * (b.y - a.y) }, at: f.at, distance: f.distance })
    }
  }
  return out
}

type Edge = { readonly to: string; readonly length: number; readonly way: number; readonly off: number }

/**
 * The best walk from any start to any end across the site, counting each start's `before` and
 * each end's `after`. Null when there are no starts or no ends.
 */
export function siteWalk(plan: Pick<FloorPlan, 'site'>, starts: readonly SiteWalkStart[], ends: readonly SiteWalkEnd[]): SiteWalk | null {
  const usable = ends.map((end) => end.shape.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)))
  if (starts.length === 0 || usable.every((shape) => shape.length === 0)) return null
  const ways = siteWays(plan).map((way) => ({ ...way, stations: stationsOf(way.points) }))
  const eps = tolerance('noLength')

  // The straight walk from each start to each end, best first.
  let straight: { start: number; end: number; total: number; length: number; at: Vec2 } | null = null
  starts.forEach((start, i) => {
    usable.forEach((shape, j) => {
      if (shape.length === 0) return
      const reach = toShape(shape, start.point)
      const total = start.before + reach.distance + ends[j]!.after
      if (straight === null || total < straight.total - eps) straight = { start: i, end: j, total, length: reach.distance, at: reach.point }
    })
  })
  const straightWalk = (s: { start: number; end: number; length: number; at: Vec2 }): SiteWalk => ({
    found: true, start: s.start, end: s.end, length: s.length, offWays: s.length, ways: [], points: [starts[s.start]!.point, s.at], straight: true, apart: 0,
  })
  if (ways.length === 0) return straightWalk(straight!)

  // Each way's stations: its points, where another way crosses it or ends on it, and where starts and ends step on.
  const stations = ways.map((way) => new Set<number>(way.stations))
  const joins: { a: [number, number]; b: [number, number]; length: number }[] = []
  ways.forEach((way, i) => {
    ways.forEach((other, j) => {
      if (j <= i) return
      for (let p = 1; p < way.points.length; p++) {
        for (let q = 1; q < other.points.length; q++) {
          const crossed = crossing(way.points[p - 1]!, way.points[p]!, other.points[q - 1]!, other.points[q]!)
          if (crossed === null) continue
          const si = way.stations[p - 1]! + crossed.t * (way.stations[p]! - way.stations[p - 1]!)
          const sj = other.stations[q - 1]! + crossed.u * (other.stations[q]! - other.stations[q - 1]!)
          stations[i]!.add(si)
          stations[j]!.add(sj)
          joins.push({ a: [i, si], b: [j, sj], length: 0 })
        }
      }
    })
    for (const end of [0, way.stations.at(-1)!]) {
      const p = end === 0 ? way.points[0]! : way.points.at(-1)!
      ways.forEach((other, j) => {
        if (j === i) return
        const near = nearestOn(other.points, other.stations, p)
        if (near.distance > Math.max(way.half, other.half) + eps) return
        stations[j]!.add(near.station)
        joins.push({ a: [i, end], b: [j, near.station], length: near.distance })
      })
    }
  })

  const key = (way: number, station: number): string => `${way}:${station}`
  const edges = new Map<string, Edge[]>()
  const link = (a: string, b: string, length: number, way: number, off = 0): void => {
    edges.set(a, [...(edges.get(a) ?? []), { to: b, length, way, off }])
  }

  // Each start steps onto its nearest way, and any other as near.
  const START = (i: number): string => `start:${i}`
  const startOff: number[] = []
  starts.forEach((start, i) => {
    const near = ways.map((way) => nearestOn(way.points, way.stations, start.point))
    const nearest = Math.min(...near.map((n) => n.distance))
    startOff.push(nearest)
    near.forEach((n, w) => {
      if (n.distance > nearest + eps) return
      stations[w]!.add(n.station)
      link(START(i), key(w, n.station), n.distance, -1, n.distance)
    })
  })
  // Each end is reached from the nearest points of its nearest way, and of any other as near.
  const END = 'end'
  const endAt = new Map<string, { end: number; at: Vec2 }>()
  const endOff: number[] = []
  usable.forEach((shape, j) => {
    if (shape.length === 0) {
      endOff.push(Infinity)
      return
    }
    const near = ways.map((way) => closestToShape(way.points, way.stations, shape))
    const nearest = Math.min(...near.flat().map((n) => n.distance))
    endOff.push(nearest)
    near.forEach((pieces, w) => {
      for (const piece of pieces) {
        if (piece.distance > nearest + eps) continue
        stations[w]!.add(piece.station)
        const node = `end:${j}:${w}:${piece.station}`
        endAt.set(node, { end: j, at: piece.at })
        link(key(w, piece.station), node, piece.distance, -1, piece.distance)
        link(node, END, ends[j]!.after, -1)
      }
    })
  })

  stations.forEach((own, i) => {
    const sorted = [...own].sort((a, b) => a - b)
    for (let k = 1; k < sorted.length; k++) {
      const a = key(i, sorted[k - 1]!)
      const b = key(i, sorted[k]!)
      const length = sorted[k]! - sorted[k - 1]!
      link(a, b, length, i)
      link(b, a, length, i)
    }
  })
  for (const join of joins) {
    const a = key(...join.a)
    const b = key(...join.b)
    link(a, b, join.length, -1)
    link(b, a, join.length, -1)
  }

  // Dijkstra from every start at once, each from the length already walked to it.
  const dist = new Map<string, number>(starts.map((s, i) => [START(i), s.before]))
  const back = new Map<string, { from: string; edge: Edge }>()
  const done = new Set<string>()
  for (;;) {
    let current: string | null = null
    for (const [node, d] of dist) if (!done.has(node) && (current === null || d < dist.get(current)!)) current = node
    if (current === null || current === END) break
    done.add(current)
    for (const edge of edges.get(current) ?? []) {
      const d = dist.get(current)! + edge.length
      if (d < (dist.get(edge.to) ?? Infinity) - eps * eps) {
        dist.set(edge.to, d)
        back.set(edge.to, { from: current, edge })
      }
    }
  }

  const s = straight as { start: number; end: number; total: number; length: number; at: Vec2 } | null
  const total = dist.get(END)
  // Straight across the ground when no longer than the walk off the paths would be.
  const straightFits = s !== null && s.length <= startOff[s.start]! + endOff[s.end]! + eps
  if (total === undefined) {
    if (straightFits) return straightWalk(s)
    return { found: false, start: s?.start ?? 0, end: s?.end ?? 0, length: 0, offWays: 0, ways: [], points: [], straight: false, apart: s?.length ?? 0 }
  }
  if (straightFits && s.total <= total + eps) return straightWalk(s)

  // The way back from the end to the start it came from.
  const path: { node: string; edge: Edge }[] = []
  let node = back.get(END)!.from
  for (; back.has(node); node = back.get(node)!.from) path.unshift({ node, edge: back.get(node)!.edge })
  const start = Number(node.slice('start:'.length))
  const reached = endAt.get(back.get(END)!.from)!
  const pointOf = (n: string): Vec2 => {
    if (n.startsWith('end:')) return endAt.get(n)!.at
    const [w, station] = n.split(':').map(Number) as [number, number]
    return pointAt(ways[w]!.points, ways[w]!.stations, station)
  }
  const points: Vec2[] = [starts[start]!.point]
  const order: number[] = []
  let length = 0
  let offWays = 0
  path.forEach((step, k) => {
    const to = pointOf(step.node)
    if (step.edge.way >= 0 && k > 0) {
      // Along a way: its own points between the two stations.
      const way = ways[step.edge.way]!
      const fromStation = Number(path[k - 1]!.node.split(':')[1])
      const toStation = Number(step.node.split(':')[1])
      const lo = Math.min(fromStation, toStation)
      const hi = Math.max(fromStation, toStation)
      const inner = way.points.filter((_, k) => way.stations[k]! > lo + eps && way.stations[k]! < hi - eps)
      points.push(...(toStation >= fromStation ? inner : [...inner].reverse()))
      if (order.at(-1) !== step.edge.way) order.push(step.edge.way)
    }
    if (far(points.at(-1)!, to) > eps) points.push(to)
    length += step.edge.length
    offWays += step.edge.off
  })
  return { found: true, start, end: reached.end, length, offWays, ways: order.map((i) => ways[i]!.id), points, straight: false, apart: 0 }
}
