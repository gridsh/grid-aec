/**
 * SHT-67: the setting-out of the building on its plot: what a builder needs to peg it out on site
 * from the drawings alone.
 *
 * - The frame: E and N, in metres, along the plan's own axes (N up the drawing), from an origin at
 *   a corner of the plot's boundary (C13, `plotBoundary`): the corner asked for by its number, else
 *   the one furthest down and to the left of the drawing, named by the way it lies from the plot's
 *   middle (its south-west corner, on a plot drawn north up). With no plot, or one whose boundary
 *   cannot be measured, the origin is the building's own south-west outside corner, and
 *   `frame.plot` says so.
 * - The points, numbered from 1: every outside corner of the building (the outer edge of the
 *   floor's outline, clockwise from its north-west corner, as the outside walls are tagged), then
 *   each wall segment's ends (`wallTags`) on its centre line and, on an outside wall, on its outside
 *   face, in tag order. A point two of them share is one point, with each thing it is.
 * - The distances: each outside wall's outside face to the boundary line it faces (the edge its
 *   outward normal meets from the face's middle, else the nearest), the least of the face's points,
 *   measured square to that line: what a tape held square off the boundary reads. Negative when
 *   the face stands past the line.
 *
 * The floor set out is the one on the ground (`siteFloors`), unless another is asked for. Pure: a
 * plan in, figures out. Nothing here is stored in the plan.
 */
import type { FloorPlan } from './plan'
import { planFloors } from './floors'
import { siteFloors } from './site'
import { plotBoundary, type BoundaryEdge } from './plot'
import { bearingOf, compassPoint, planOrientation, type CompassPoint } from './orientation'
import { compassAxes, outlineCorners, wallTagsOn, type WallTag } from './wallTags'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { add, centroid, cross, dot, scale, sub } from './vec2'

/** What `settingOut` is asked. */
export interface SettingOutOptions {
  /** The floor set out, by id; the floor on the ground when left out. */
  readonly floor?: string
  /** The boundary's corner the coordinates are measured from, by number (corner 1 is its first point); the one down and to the left when left out. */
  readonly corner?: number
}

/** The frame the coordinates are given in. */
export interface SettingOutFrame {
  /** The origin, on the plan. */
  readonly origin: Vec2
  /** The boundary's corner it is, by number; null with no plot. */
  readonly corner: number | null
  /** The way the corner lies from the plot's middle, or the building's, with no plot: `south-west`. */
  readonly way: CompassPoint
  /** Whether the origin is a corner of the plot: false when the plan states no boundary Grid can measure, and the origin is the building's corner. */
  readonly plot: boolean
  /** E and N as directions on the plan: along its axes, N up the drawing. */
  readonly east: Vec2
  readonly north: Vec2
  /** The plan's own north, as a direction on the plan, for the drawing's arrow; null when the plan states none. */
  readonly trueNorth: Vec2 | null
}

/** What a point is: a corner of the building, and the ends of tagged segments it is, on their centre lines and outside faces. */
export interface SettingOutRole {
  readonly corner: boolean
  /** The segments whose centre line ends here, by tag. */
  readonly centre: readonly string[]
  /** The outside walls' segments whose outside face ends here, by tag. */
  readonly face: readonly string[]
}

/** One numbered point to peg out. */
export interface SettingOutPoint extends SettingOutRole {
  readonly number: number
  /** On the plan. */
  readonly at: Vec2
  /** Metres east and north of the origin, along the frame. */
  readonly e: number
  readonly n: number
}

/** An outside wall's distance from the boundary line it faces. */
export interface BoundaryDistance {
  /** The wall's segments, by tag, in order. */
  readonly tags: readonly string[]
  /** The wall, by id: for the code that reads it. It never prints. */
  readonly wall: string
  /** The boundary edge it faces, by number, and the way that edge faces out of the plot. */
  readonly edge: number
  readonly faces: CompassPoint
  /** The edge's name, `the east boundary`. */
  readonly edgeName: string
  /** The least distance from the wall's outside face to the edge's line, square to the line; negative past it. */
  readonly distance: number
  /** The point of the face it is measured from, and its foot on the boundary line, on the plan. */
  readonly from: Vec2
  readonly to: Vec2
}

export interface SettingOut {
  readonly floor: string
  readonly frame: SettingOutFrame
  /** The plot's corners, on the plan; null with no plot. */
  readonly boundary: readonly Vec2[] | null
  /** The building's outline on the floor: each piece's outside corners, clockwise from its north-west one. */
  readonly outline: readonly (readonly Vec2[])[]
  readonly points: readonly SettingOutPoint[]
  /** One per outside wall, in tag order; none with no plot. */
  readonly distances: readonly BoundaryDistance[]
  /** The tags of the floor's segments, as the points name them. */
  readonly tags: readonly WallTag[]
}

/** The setting-out of the floor on the ground (or the floor asked for) on its plot. */
export function settingOut(plan: FloorPlan, options: SettingOutOptions = {}): SettingOut {
  const floor = options.floor ?? siteFloors(plan)[0] ?? planFloors(plan)[0]!.id
  const tags = wallTagsOn(plan, floor)
  // The outline's corners come out of a polygon join with its rounding: each is the face's own
  // corner where an outside face ends there, else rounded to the joints' micrometre.
  const ends = tags.flatMap((tag) => tag.face ?? [])
  const steps = Math.round(1 / tolerance('joint'))
  const exact = (p: Vec2): Vec2 =>
    ends.find((q) => Math.hypot(q.x - p.x, q.y - p.y) <= tolerance('roomsWritten')) ?? { x: Math.round(p.x * steps) / steps, y: Math.round(p.y * steps) / steps }
  const outline = outlineCorners(plan, floor).map((ring) => ring.map(exact))
  const read = plotBoundary(plan)
  const plot = read !== null && read.problem === null && read.points.length >= 3 ? read : null
  const orientation = planOrientation(plan)
  const east = { x: 1, y: 0 }
  const north = orientation.yAxis === 'down' ? { x: 0, y: -1 } : { x: 0, y: 1 }
  const compass = compassAxes(plan)
  const corners = outline.flat()

  // The origin: the corner asked for, else the one with the least east and north together.
  const lowest = (points: readonly Vec2[]): number => {
    let best = 0
    points.forEach((p, i) => {
      const q = points[best]!
      const lead = dot(p, east) + dot(p, north) - (dot(q, east) + dot(q, north))
      if (lead < -tolerance('joint') || (Math.abs(lead) <= tolerance('joint') && dot(p, north) < dot(q, north))) best = i
    })
    return best
  }
  const wayFrom = (middle: Vec2, p: Vec2): CompassPoint => compassPoint(bearingOf(sub(p, middle), orientation, orientation.north ?? (orientation.yAxis === 'down' ? 180 : 0)) ?? 0)
  let frameCorner: number | null = null
  let origin: Vec2 = { x: 0, y: 0 }
  let way: CompassPoint = 'south-west'
  if (plot !== null) {
    const asked = options.corner
    const index = asked !== undefined && Number.isInteger(asked) && asked >= 1 && asked <= plot.points.length ? asked - 1 : lowest(plot.points)
    frameCorner = index + 1
    origin = plot.points[index]!
    way = wayFrom(centroid(plot.points), origin)
  } else if (corners.length > 0) {
    origin = corners[lowest(corners)]!
    way = wayFrom(centroid(corners), origin)
  }
  const frame: SettingOutFrame = { origin, corner: frameCorner, way, plot: plot !== null, east, north, trueNorth: compass.stated ? compass.north : null }
  const coordinates = (p: Vec2): { e: number; n: number } => ({ e: dot(sub(p, origin), east), n: dot(sub(p, origin), north) })

  // The points: the building's corners, then each segment's ends, one point where two meet.
  const same = tolerance('roomsWritten')
  const found: { at: Vec2; corner: boolean; centre: string[]; face: string[] }[] = []
  const keyed = new Map<string, number>()
  const key = (p: Vec2): string => `${Math.round(p.x / same)},${Math.round(p.y / same)}`
  const pointAt = (p: Vec2): { at: Vec2; corner: boolean; centre: string[]; face: string[] } => {
    const k = key(p)
    const known = keyed.get(k)
    if (known !== undefined) return found[known]!
    const made = { at: p, corner: false, centre: [] as string[], face: [] as string[] }
    keyed.set(k, found.length)
    found.push(made)
    return made
  }
  const once = (list: string[], tag: string): void => {
    if (!list.includes(tag)) list.push(tag)
  }
  for (const p of corners) pointAt(p).corner = true
  for (const tag of tags) {
    once(pointAt(tag.start).centre, tag.tag)
    once(pointAt(tag.end).centre, tag.tag)
    if (tag.face !== null) {
      once(pointAt(tag.face[0]).face, tag.tag)
      once(pointAt(tag.face[1]).face, tag.tag)
    }
  }
  const points = found.map((p, i): SettingOutPoint => ({ number: i + 1, at: p.at, ...coordinates(p.at), corner: p.corner, centre: p.centre, face: p.face }))

  const distances = plot === null ? [] : wallDistances(tags, plot.edges)
  return { floor, frame, boundary: plot === null ? null : plot.points, outline, points, distances, tags }
}

/** Each outside wall's distance from the boundary line it faces, in tag order. */
function wallDistances(tags: readonly WallTag[], edges: readonly BoundaryEdge[]): BoundaryDistance[] {
  const byWall = new Map<string, WallTag[]>()
  for (const tag of tags) {
    if (!tag.outside || tag.face === null || tag.outward === null) continue
    const list = byWall.get(tag.wall)
    if (list === undefined) byWall.set(tag.wall, [tag])
    else list.push(tag)
  }
  const out: BoundaryDistance[] = []
  for (const [wall, segments] of byWall) {
    // The face's points: each segment's two ends and its middle, so a curved face is read along it.
    const face = segments.flatMap((s) => [s.face![0], add(s.middle, scale(s.outward!, s.thickness / 2)), s.face![1]])
    // The face's middle: on the segment that holds the wall's middle.
    const half = Math.max(...segments.map((s) => s.to)) / 2
    const holding = segments.find((s) => s.from <= half && half <= s.to) ?? segments[0]!
    const share = holding.length > 0 ? (half - holding.from) / holding.length : 0
    const middle = add(add(holding.start, scale(sub(holding.end, holding.start), share)), scale(holding.outward!, holding.thickness / 2))
    const edge = facedEdge(middle, holding.outward!, edges)
    if (edge === null) continue
    const into = scale(edge.outward, -1)
    const from = (p: Vec2): number => dot(sub(p, edge.from), into)
    let least = Infinity
    let at = middle
    for (const p of face) {
      const d = from(p)
      if (d < least - tolerance('roomsWritten')) {
        least = d
        at = p
      }
    }
    // A face square to the line is measured from its middle, where the drawing shows it.
    if (Math.abs(from(middle) - least) <= tolerance('roomsWritten')) at = middle
    out.push({ tags: segments.map((s) => s.tag), wall, edge: edge.edge, faces: edge.faces, edgeName: edge.name, distance: from(at), from: at, to: add(at, scale(edge.outward, from(at))) })
  }
  return out
}

/** The edge a face looks at: the nearest its outward normal meets from `from`, else the nearest edge. */
function facedEdge(from: Vec2, out: Vec2, edges: readonly BoundaryEdge[]): BoundaryEdge | null {
  let best: BoundaryEdge | null = null
  let reach = Infinity
  for (const edge of edges) {
    const along = sub(edge.to, edge.from)
    const turn = cross(out, along)
    if (Math.abs(turn) <= tolerance('parallel') * Math.hypot(along.x, along.y)) continue
    const gap = sub(edge.from, from)
    const t = cross(gap, along) / turn
    const u = cross(gap, out) / turn
    if (t > 0 && u >= 0 && u <= 1 && t < reach) {
      reach = t
      best = edge
    }
  }
  if (best !== null) return best
  let nearest = Infinity
  for (const edge of edges) {
    const along = sub(edge.to, edge.from)
    const long = Math.hypot(along.x, along.y)
    if (long <= tolerance('noLength')) continue
    const t = Math.max(0, Math.min(long, dot(sub(from, edge.from), along) / long))
    const foot = add(edge.from, scale(along, t / long))
    const gap = Math.hypot(from.x - foot.x, from.y - foot.y)
    if (gap < nearest) {
      nearest = gap
      best = edge
    }
  }
  return best
}
