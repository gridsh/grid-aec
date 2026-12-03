/**
 * ARE-121: what a place sees across the rooms of its floor.
 *
 * - What stops sight (`sightBlockers`): every wall on the floor as its body, each straight piece
 *   of its centre line (a curved wall's chords) as a rectangle of its thickness, with the holes of
 *   the openings that let sight through cut out of it: a doorless opening, a window unless its
 *   type says it is not glazed, and a door only when its type says it is (`openingGlazed`). A
 *   closed door's or an opaque window's hole stops sight in the opening's name. A glazed wall
 *   (`wallGlazed`) and a dividing line (a virtual wall) stop nothing; a column's footprint does.
 *   Fixtures and furniture stop nothing. Heights are not looked at: a part stops sight, or lets it
 *   through, at every height.
 * - The part of a target seen from a point (`seenPart`): the target less the shadow each edge that
 *   stops sight casts from the point. Only the edges that cross the hull of the point and the
 *   target can hide any of it, so a clear line costs no cutting.
 * - A place seen from (`sightAcross`): a point, or an area looked from a grid of points
 *   `sightStep` apart (wider when that gives more than `sightPointsMost`). For each target: the
 *   share seen from somewhere in the place (the parts seen from each point joined), the most seen
 *   from one point and where, the share of the place's points the whole target is seen from (all
 *   but `sightUnseen` of it), and what stops the lines from the best point to the parts not seen.
 * - The floor seen (`seenFloor`): swept from up to `sightPicturePoints` of the points, for the
 *   picture only.
 *
 * Measured in plan, on the floor of the place: nothing here says whether a place should see
 * another. A straight sightline through one opening, both ways, is another measure.
 *
 * Pure: no DOM, no network.
 */
import type { MultiPolygon, Pair, Polygon } from 'polygon-clipping'
import type { FloorPlan } from './plan'
import { wallsOnFloor } from './floors'
import { columnFootprint, columnsOnFloor } from './columns'
import { openingGlazed, wallGlazed } from './partTypes'
import { boxOfRings, convexHull, cutOutline, inPolygon, inRing, polygonArea, pointInside, type Box } from './polygons'
import { limit, tolerance } from './tolerances'
import { add, cross, length, normalize, scale, sub, type Vec2 } from './vec2'
import { wallSegments } from './wall'

/** What a part that stops sight is. */
export type SightBlockerKind = 'wall' | 'door' | 'window' | 'column'

/** One edge that stops sight, named by the part it belongs to. */
export interface SightBlocker {
  readonly id: string
  readonly kind: SightBlockerKind
  readonly a: Vec2
  readonly b: Vec2
}

/** The place looked from: one point, or an area (a room, a zone or an item's footprint). */
export type SightSource = { readonly kind: 'point'; readonly at: Vec2 } | { readonly kind: 'area'; readonly outline: Polygon }

/** A place looked at: its id and its floor as a polygon (rings of [x, y], the first its outside). */
export interface SightTarget {
  readonly id: string
  readonly outline: Polygon
}

/** A part that hides some of a target, with how much of it, in square metres, from the best point. */
export interface SightBlocked {
  readonly id: string
  readonly kind: SightBlockerKind
  readonly hides: number
}

export interface SightTargetFound {
  readonly id: string
  /** The target's area, square metres. */
  readonly area: number
  /** The share of it seen from somewhere in the place, 0 to 1. */
  readonly share: number
  /** The most of it seen from one point of the place, and that point. */
  readonly best: { readonly share: number; readonly at: Vec2 }
  /** The share of the place's points the whole of it is seen from, and the one of them nearest the place's middle. */
  readonly full: { readonly share: number; readonly at: Vec2 | null }
  /** What hides the rest of it from the best point, the most first. Empty when it is fully seen. */
  readonly blockedBy: readonly SightBlocked[]
  /** The part of it seen from somewhere in the place. */
  readonly seen: MultiPolygon
}

export interface SightFound {
  /** The points the place is looked from. */
  readonly points: readonly Vec2[]
  /** How far apart they are, metres; 0 for a point. */
  readonly step: number
  /** The middle of the points. */
  readonly middle: Vec2
  readonly targets: readonly SightTargetFound[]
}

/** Every edge that stops sight on a floor. */
export function sightBlockers(plan: FloorPlan, floor: string): SightBlocker[] {
  const out: SightBlocker[] = []
  const none = tolerance('noLength')
  const rectangle = (id: string, kind: SightBlockerKind, corners: readonly Vec2[]): void => {
    for (let i = 0; i < corners.length; i++) out.push({ id, kind, a: corners[i]!, b: corners[(i + 1) % corners.length]! })
  }
  for (const wall of wallsOnFloor(plan, floor)) {
    if (wall.virtual === true || wallGlazed(plan, wall)) continue
    let segments: ReturnType<typeof wallSegments>
    try {
      segments = wallSegments(wall)
    } catch {
      continue
    }
    const holes = plan.openings
      .filter((o) => o.wall === wall.id)
      .map((o) => ({ id: o.id, kind: (o.type === 'door' ? 'door' : 'window') as SightBlockerKind, from: o.offset, to: o.offset + o.width, through: o.type === 'opening' || openingGlazed(plan, o) }))
    const half = wall.thickness / 2
    for (const seg of segments) {
      if (seg.to - seg.from < none) continue
      const cuts = [...new Set([seg.from, seg.to, ...holes.flatMap((h) => [h.from, h.to]).filter((x) => x > seg.from && x < seg.to)])].sort((x, y) => x - y)
      const at = (s: number): Vec2 => add(seg.start, scale(seg.dir, s - seg.from))
      for (let i = 0; i + 1 < cuts.length; i++) {
        const lo = cuts[i]!
        const hi = cuts[i + 1]!
        if (hi - lo < none) continue
        const mid = (lo + hi) / 2
        const hole = holes.find((h) => h.from <= mid && mid <= h.to)
        if (hole?.through === true) continue
        const p = at(lo)
        const q = at(hi)
        const n = scale(seg.normal, half)
        const corners = half < none ? [p, q] : [add(p, n), add(q, n), sub(q, n), sub(p, n)]
        rectangle(hole === undefined ? wall.id : hole.id, hole === undefined ? 'wall' : hole.kind, corners)
      }
    }
  }
  for (const column of columnsOnFloor(plan, floor)) rectangle(column.id, 'column', columnFootprint(column))
  return out
}

const vecOf = ([x, y]: Pair): Vec2 => ({ x, y })

/** Whether two segments meet, ends and touching included. */
function segmentsMeet(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const none = tolerance('noLength')
  const side = (p: Vec2, q: Vec2, r: Vec2): number => cross(sub(q, p), sub(r, p))
  const d1 = side(c, d, a)
  const d2 = side(c, d, b)
  const d3 = side(a, b, c)
  const d4 = side(a, b, d)
  if (((d1 > none && d2 < -none) || (d1 < -none && d2 > none)) && ((d3 > none && d4 < -none) || (d3 < -none && d4 > none))) return true
  const within = (p: Vec2, q: Vec2, r: Vec2): boolean => Math.min(p.x, q.x) - none <= r.x && r.x <= Math.max(p.x, q.x) + none && Math.min(p.y, q.y) - none <= r.y && r.y <= Math.max(p.y, q.y) + none
  return (Math.abs(d1) <= none && within(c, d, a)) || (Math.abs(d2) <= none && within(c, d, b)) || (Math.abs(d3) <= none && within(a, b, c)) || (Math.abs(d4) <= none && within(a, b, d))
}

/** Whether a segment meets a convex ring (or, when it has fewer than three corners, its line). */
function meetsHull(e: SightBlocker, hull: readonly Vec2[]): boolean {
  if (hull.length < 3) return hull.length === 2 && segmentsMeet(e.a, e.b, hull[0]!, hull[1]!)
  const ring = hull.map((p): Pair => [p.x, p.y])
  if (inRing(e.a, ring) || inRing(e.b, ring)) return true
  for (let i = 0; i < hull.length; i++) if (segmentsMeet(e.a, e.b, hull[i]!, hull[(i + 1) % hull.length]!)) return true
  return false
}

/** The shadow an edge casts from a point, reaching at least `reach` from it; null for an edge seen end on. */
function shadowOf(p: Vec2, e: SightBlocker, reach: number): Polygon | null {
  const none = tolerance('noLength')
  const da = sub(e.a, p)
  const db = sub(e.b, p)
  const la = length(da)
  const lb = length(db)
  if (la < none || lb < none || Math.abs(cross(da, db)) < none * Math.max(la, lb)) return null
  const ua = scale(da, 1 / la)
  const ub = scale(db, 1 / lb)
  // Three far points, the middle on the bisector: the far side stays beyond `reach` for any edge
  // seen across less than a half turn.
  const far = 2 * reach + la + lb
  const ring: Pair[] = [e.a, e.b, add(p, scale(ub, far)), add(p, scale(normalize(add(ua, ub)), far)), add(p, scale(ua, far))].map((v): Pair => [v.x, v.y])
  return [ring]
}

/** The part of a target seen from a point, and its share of the target. */
export function seenPart(p: Vec2, target: Polygon, blockers: readonly SightBlocker[]): { readonly seen: MultiPolygon; readonly share: number } {
  const area = polygonArea(target)
  if (area < tolerance('areaReported')) {
    const middle = pointInside(target, boxOfRings(target))
    return firstBlocker(p, middle, blockers) === null ? { seen: [target], share: 1 } : { seen: [], share: 0 }
  }
  const hull = convexHull([p, ...target[0]!.map(vecOf)])
  const near = blockers.filter((e) => meetsHull(e, hull))
  if (near.length === 0) return { seen: [target], share: 1 }
  const reach = Math.max(...target[0]!.map((q) => length(sub(vecOf(q), p))))
  const shadows = near.map((e) => shadowOf(p, e, reach)).filter((s): s is Polygon => s !== null)
  if (shadows.length === 0) return { seen: [target], share: 1 }
  const seen = cutOutline('difference', target, shadows)
  if (seen === null) {
    const middle = pointInside(target, boxOfRings(target))
    return firstBlocker(p, middle, blockers) === null ? { seen: [target], share: 1 } : { seen: [], share: 0 }
  }
  const seenArea = seen.reduce((sum, piece) => sum + polygonArea(piece), 0)
  return { seen, share: Math.min(1, seenArea / area) }
}

/** The nearest edge a line from `a` to `b` meets past `a`, and where; null when the line is clear. */
export function firstBlocker(a: Vec2, b: Vec2, blockers: readonly SightBlocker[]): { readonly blocker: SightBlocker; readonly at: Vec2 } | null {
  const none = tolerance('noLength')
  const d = sub(b, a)
  let best: { blocker: SightBlocker; t: number } | null = null
  for (const e of blockers) {
    const f = sub(e.b, e.a)
    const den = cross(d, f)
    if (Math.abs(den) < none) continue
    const w = sub(e.a, a)
    const t = cross(w, f) / den
    const u = cross(w, d) / den
    if (t <= none || t > 1 + none || u < -none || u > 1 + none) continue
    if (best === null || t < best.t) best = { blocker: e, t }
  }
  return best === null ? null : { blocker: best.blocker, at: add(a, scale(d, best.t)) }
}

/** The points an area is looked from, and how far apart. */
export function sourcePoints(source: SightSource): { readonly points: Vec2[]; readonly step: number } {
  if (source.kind === 'point') return { points: [source.at], step: 0 }
  const box = boxOfRings(source.outline)
  const most = limit('sightPointsMost')
  const area = polygonArea(source.outline)
  let step = Math.max(limit('sightStep'), Math.sqrt(area / most))
  for (;;) {
    const points: Vec2[] = []
    const nx = Math.max(1, Math.floor((box.x1 - box.x0) / step))
    const ny = Math.max(1, Math.floor((box.y1 - box.y0) / step))
    // The grid centred on the area's box, so a place is looked from its middle and evenly round it.
    const x0 = (box.x0 + box.x1) / 2 - ((nx - 1) * step) / 2
    const y0 = (box.y0 + box.y1) / 2 - ((ny - 1) * step) / 2
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p = { x: x0 + i * step, y: y0 + j * step }
      if (inPolygon(p, source.outline)) points.push(p)
    }
    if (points.length <= most) return { points: points.length > 0 ? points : [pointInside(source.outline, box)], step }
    step *= Math.sqrt(points.length / most)
  }
}

const middleOf = (points: readonly Vec2[]): Vec2 => scale(points.reduce((sum, p) => add(sum, p), { x: 0, y: 0 }), 1 / points.length)

/** What a place sees of each target on its floor. */
export function sightAcross(plan: FloorPlan, floor: string, source: SightSource, targets: readonly SightTarget[]): SightFound {
  const blockers = sightBlockers(plan, floor)
  const { points, step } = sourcePoints(source)
  const middle = middleOf(points)
  // Nearest the middle first, so a tie goes to the point a person would stand at.
  const order = points.map((p, i) => ({ p, i, d: length(sub(p, middle)) })).sort((a, b) => a.d - b.d || a.i - b.i).map((x) => x.p)
  const fully = 1 - tolerance('sightUnseen')
  const found = targets.map((target): SightTargetFound => {
    const area = polygonArea(target.outline)
    const each = order.map((p) => ({ p, ...seenPart(p, target.outline, blockers) }))
    let best = each[0]!
    for (const x of each) if (x.share > best.share + tolerance('sightUnseen') / 2) best = x
    const whole = each.filter((x) => x.share >= fully)
    const share = whole.length > 0 ? { share: 1, seen: [target.outline] } : seenShare(target.outline, area, each.map((x) => x.seen))
    return {
      id: target.id,
      area,
      share: share.share,
      best: { share: best.share, at: best.p },
      full: { share: whole.length / each.length, at: whole[0]?.p ?? null },
      blockedBy: best.share >= fully ? [] : blockedFrom(best.p, target.outline, best.seen, blockers),
      seen: share.seen,
    }
  })
  return { points, step, middle, targets: found }
}

/** The share of a target seen from any of the points: the parts each sees, joined. */
function seenShare(target: Polygon, area: number, parts: readonly MultiPolygon[]): { readonly share: number; readonly seen: MultiPolygon } {
  const pieces = parts.flatMap((part) => part)
  if (pieces.length === 0) return { share: 0, seen: [] }
  const joined = cutOutline('union', pieces[0]!, pieces.slice(1)) ?? pieces
  const seenArea = joined.reduce((sum, piece) => sum + polygonArea(piece), 0)
  return area <= 0 ? { share: 1, seen: [target] } : { share: Math.min(1, seenArea / area), seen: joined }
}

/** What hides each part of a target not seen from a point, the most hidden first. */
function blockedFrom(p: Vec2, target: Polygon, seen: MultiPolygon, blockers: readonly SightBlocker[]): SightBlocked[] {
  const hidden = seen.length === 0 ? [target] : (cutOutline('difference', target, seen) ?? [])
  const by = new Map<string, { id: string; kind: SightBlockerKind; hides: number }>()
  for (const piece of hidden) {
    const at = pointInside(piece, boxOfRings(piece))
    const hit = firstBlocker(p, at, blockers)
    if (hit === null) continue
    const key = `${hit.blocker.kind}:${hit.blocker.id}`
    const had = by.get(key)
    by.set(key, { id: hit.blocker.id, kind: hit.blocker.kind, hides: (had?.hides ?? 0) + polygonArea(piece) })
  }
  return [...by.values()].sort((a, b) => b.hides - a.hides || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** The floor seen from one point, swept round it to every corner of what stops sight, inside a box. */
export function seenFrom(p: Vec2, blockers: readonly SightBlocker[], box: Box): Polygon {
  const turn = tolerance('sightTurn')
  const corners = [{ x: box.x0, y: box.y0 }, { x: box.x1, y: box.y0 }, { x: box.x1, y: box.y1 }, { x: box.x0, y: box.y1 }]
  const angles = new Set<number>()
  for (const q of [...corners, ...blockers.flatMap((e) => [e.a, e.b])]) {
    const a = Math.atan2(q.y - p.y, q.x - p.x)
    angles.add(a - turn).add(a).add(a + turn)
  }
  const none = tolerance('noLength')
  const ring: Pair[] = []
  for (const a of [...angles].sort((x, y) => x - y)) {
    const d = { x: Math.cos(a), y: Math.sin(a) }
    // Where the ray leaves the box.
    let reach = Infinity
    if (d.x > none) reach = Math.min(reach, (box.x1 - p.x) / d.x)
    if (d.x < -none) reach = Math.min(reach, (box.x0 - p.x) / d.x)
    if (d.y > none) reach = Math.min(reach, (box.y1 - p.y) / d.y)
    if (d.y < -none) reach = Math.min(reach, (box.y0 - p.y) / d.y)
    if (!Number.isFinite(reach) || reach < 0) reach = 0
    for (const e of blockers) {
      const f = sub(e.b, e.a)
      const den = cross(d, f)
      if (Math.abs(den) < none) continue
      const w = sub(e.a, p)
      const t = cross(w, f) / den
      const u = cross(w, d) / den
      if (t > none && t < reach && u >= -none && u <= 1 + none) reach = t
    }
    ring.push([p.x + d.x * reach, p.y + d.y * reach])
  }
  return [ring]
}

/**
 * The floor seen from some of a place's points (up to `sightPicturePoints`, spread over them),
 * kept to the floor given: for the picture only.
 */
export function seenFloor(plan: FloorPlan, floor: string, points: readonly Vec2[], floorArea: MultiPolygon): MultiPolygon {
  if (floorArea.length === 0 || points.length === 0) return []
  const blockers = sightBlockers(plan, floor)
  const box = boxOfRings(floorArea.flatMap((polygon) => polygon))
  const margin = limit('sightStep')
  const frame = { x0: Math.min(box.x0, ...points.map((p) => p.x)) - margin, y0: Math.min(box.y0, ...points.map((p) => p.y)) - margin, x1: Math.max(box.x1, ...points.map((p) => p.x)) + margin, y1: Math.max(box.y1, ...points.map((p) => p.y)) + margin }
  const most = limit('sightPicturePoints')
  const picked = points.length <= most ? points : Array.from({ length: most }, (_, i) => points[Math.floor((i * points.length) / most)]!)
  const swept = picked.map((p) => seenFrom(p, blockers, frame))
  const joined = cutOutline('union', swept[0]!, swept.slice(1))
  if (joined === null) return []
  return cutOutline('intersection', joined, [floorArea]) ?? []
}

/** A ring of points as a polygon of one ring. */
export const polygonOf = (outline: readonly Vec2[], holes: readonly (readonly Vec2[])[] = []): Polygon => [outline.map((v): Pair => [v.x, v.y]), ...holes.map((h) => h.map((v): Pair => [v.x, v.y]))]
