/**
 * CMD-133: what a mark the person drew touches on its floor, worked out once when it is drawn.
 *
 * Rooms are read by their drawn outlines (`buildFloorPlan`, as the picture draws them); walls,
 * doors, windows, openings, items and the site's things by their boxes (`partBounds`, the boxes
 * the preview page and a crop already use), since a mark is rough. An area touches what it
 * overlaps; a line or an arrow what it crosses or comes within `markReach` of; a note the room it
 * lies in and what lies within `markReach`. Parts are listed nearest the mark's own point first.
 */
import { buildFloorPlan, planForFloor, pointInPolygon, type FloorPlan, type Vec2 } from '@ongrid/floorplan/geometry'
import { tolerance } from '@ongrid/floorplan/geometry/tolerances'
import { partBounds } from '../draw/partBoxes'
import { MARK_PARTS_MAX, type MarkShape, type TouchedPart } from './record'

export interface MarkTouches {
  readonly room: string | null
  readonly rooms: readonly string[]
  readonly parts: readonly TouchedPart[]
  readonly more: number
}

type Box = { readonly min: Vec2; readonly max: Vec2 }

const cross = (a: Vec2, b: Vec2, c: Vec2): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)

/** Whether segments ab and cd cross or touch. */
function segmentsMeet(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = cross(c, d, a)
  const d2 = cross(c, d, b)
  const d3 = cross(a, b, c)
  const d4 = cross(a, b, d)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true
  const on = (p: Vec2, q: Vec2, r: Vec2): boolean => Math.min(p.x, q.x) <= r.x && r.x <= Math.max(p.x, q.x) && Math.min(p.y, q.y) <= r.y && r.y <= Math.max(p.y, q.y)
  return (d1 === 0 && on(c, d, a)) || (d2 === 0 && on(c, d, b)) || (d3 === 0 && on(a, b, c)) || (d4 === 0 && on(a, b, d))
}

function pointToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length2 = dx * dx + dy * dy
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

const edges = (ring: readonly Vec2[]): Array<[Vec2, Vec2]> => ring.map((p, i) => [p, ring[(i + 1) % ring.length]!])
const runOf = (points: readonly Vec2[]): Array<[Vec2, Vec2]> => (points.length === 1 ? [[points[0]!, points[0]!]] : points.slice(1).map((p, i) => [points[i]!, p]))
const corners = (box: Box): Vec2[] => [box.min, { x: box.max.x, y: box.min.y }, box.max, { x: box.min.x, y: box.max.y }]
const inBox = (p: Vec2, box: Box): boolean => p.x >= box.min.x && p.x <= box.max.x && p.y >= box.min.y && p.y <= box.max.y

/** Whether two rings share any floor: a corner of one inside the other, or two edges that meet. */
function ringsOverlap(a: readonly Vec2[], b: readonly Vec2[]): boolean {
  if (a.some((p) => pointInPolygon(p, b)) || b.some((p) => pointInPolygon(p, a))) return true
  const eb = edges(b)
  return edges(a).some(([p, q]) => eb.some(([r, s]) => segmentsMeet(p, q, r, s)))
}

/** Whether a run of segments enters a ring: a point inside it, or a segment that meets an edge. */
function runEnters(run: readonly Vec2[], ring: readonly Vec2[]): boolean {
  if (run.some((p) => pointInPolygon(p, ring))) return true
  const er = edges(ring)
  return runOf(run).some(([p, q]) => er.some(([r, s]) => segmentsMeet(p, q, r, s)))
}

/** The least distance from a run of segments to a box: none when it enters it. */
function runToBox(run: readonly Vec2[], box: Box): number {
  if (run.some((p) => inBox(p, box))) return 0
  const ring = corners(box)
  const er = edges(ring)
  let least = Infinity
  for (const [p, q] of runOf(run)) {
    if (er.some(([r, s]) => segmentsMeet(p, q, r, s))) return 0
    for (const c of ring) least = Math.min(least, pointToSegment(c, p, q))
    for (const [r, s] of er) least = Math.min(least, pointToSegment(p, r, s), pointToSegment(q, r, s))
  }
  return least
}

/** The point a mark is about: a note's, an arrow's head, the middle of a line along its length, an area's middle. */
export function markPoint(shape: MarkShape, points: readonly Vec2[]): Vec2 {
  if (shape === 'note') return points[0]!
  if (shape === 'arrow') return points[points.length - 1]!
  if (shape === 'area') return { x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length }
  const run = runOf(points)
  const total = run.reduce((s, [a, b]) => s + Math.hypot(b.x - a.x, b.y - a.y), 0)
  let left = total / 2
  for (const [a, b] of run) {
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (left <= length && length > 0) return { x: a.x + ((b.x - a.x) * left) / length, y: a.y + ((b.y - a.y) * left) / length }
    left -= length
  }
  return points[0]!
}

/** The rooms and parts a mark of `shape` through `points` (plan metres) touches on `floor`. */
export function markTouches(plan: FloorPlan, floor: string, shape: MarkShape, points: ReadonlyArray<readonly [number, number]>): MarkTouches {
  const at = points.map(([x, y]) => ({ x, y }))
  const reach = tolerance('markReach')
  const key = markPoint(shape, at)
  const rooms = buildFloorPlan(planForFloor(plan, floor)).rooms.filter((room) => room.polygon.length >= 3)
  const touchedRooms = rooms.filter((room) => (shape === 'area' ? ringsOverlap(at, room.polygon) : runEnters(at, room.polygon)))
  const holding = touchedRooms.find((room) => pointInPolygon(key, room.polygon)) ?? rooms.find((room) => pointInPolygon(key, room.polygon))
  const room = holding?.id ?? touchedRooms[0]?.id ?? null
  const near = partBounds(plan, floor)
    .filter((part) => part.kind !== 'room')
    .flatMap((part) => {
      const box = part.bounds
      const touched = shape === 'area' ? ringsOverlap(at, corners(box)) : runToBox(at, box) <= reach
      return touched ? [{ id: part.id, kind: part.kind as string, from: runToBox([key], box) }] : []
    })
    .filter((part, i, all) => all.findIndex((other) => other.id === part.id) === i)
    .sort((a, b) => a.from - b.from)
  const listed = [...new Set([...(room !== null ? [room] : []), ...touchedRooms.map((r) => r.id)])]
  return { room, rooms: listed, parts: near.slice(0, MARK_PARTS_MAX).map(({ id, kind }) => ({ id, kind })), more: Math.max(0, near.length - MARK_PARTS_MAX) }
}
