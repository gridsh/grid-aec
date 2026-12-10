/**
 * Balconies on a facade (SHT-37): what the facade adds for a balcony (C26, `outdoor: balcony`), so
 * a front of flats reads as balconies and not as boxes or holes.
 *
 * - **its slab edge** (`balconyEdges`): a balcony on a floor that stands on a slab (not the lowest)
 *   stands on that slab, so each edge of its outline that turns toward the side is a band from the
 *   floor's level down by the slab's thickness (stated, else `SLAB_THICKNESS`). Its outline is its
 *   room's shape with its own walls, the ones that bound it and no room (`outdoorOnlyWalls`): the
 *   band runs under a railing's outside face. An edge a building wall stands on (the wall between
 *   the balcony and the flat, seen from behind) is no edge of the balcony's, and an edge the floor's
 *   own band runs along already (its slab's thickness stated, VEW-29) is not drawn twice. A
 *   projecting balcony with open edges is drawn as its slab; a recessed one (a loggia) shows its
 *   slab across its open front, with its back wall and its door behind.
 * - **its balustrade** (`balustradeOf`): a railing is a guard (SHT-60, `guards.ts`), the one source
 *   of a railing in a facade. A glass guard (`guard: glass`) is drawn as a balustrade: a handrail
 *   along its top, a base along its foot and posts at its ends and between its panels, with glass
 *   between, across the guard's own box. A guard is seen through and hides nothing, so the door
 *   behind a balcony is drawn whole. The sizes are Grid's own drawing sizes
 *   (`facadeHandrailDepth`, `facadeBalustradeBase`, `facadeBalustradePanel`): the plan holds none.
 *
 * - **a deck's platform edge** (`deckEdges`, SHT-71): a raised terrace on a floor at the ground
 *   (`isDeck`) is a platform, so each of its open edges that turns toward the side is a band from
 *   the deck's top down by its frame (`deckFrame`, or half its height when that is less), as long
 *   as the deck; an edge against a building wall is none. A deck has no guard unless the plan
 *   states a railing (`guards.ts` takes none round it), and the plan draws its open edges solid
 *   (`deckEdgeSpans`).
 *
 * A solid wall round a balcony (a parapet) stays a wall, drawn solid at its own height (VEW-35).
 * Pure, and never throws.
 */

import type { MultiPolygon, Polygon } from 'polygon-clipping'
import type { FacadeRect } from './facade'
import type { FloorPlan, Room, Wall } from './plan'
import type { FacadeGuard } from './guards'
import { indexPlan } from './plan'
import { floorOf } from './floors'
import { isOutdoor, outdoorKind, outdoorOnlyWalls } from './outdoor'
import { cutOutline, inRing, ringOf } from './polygons'
import { tryRoomShape } from './room'
import { roomFloorOffset } from './steps'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { wallPolygon } from './wall'

/** A balustrade as a facade sees it: its glass, the base it stands in, its handrail and its posts. */
export interface FacadeBalustrade {
  readonly glass: FacadeRect
  readonly base: FacadeRect
  readonly rail: FacadeRect
  /** At each end and between each two panels, left to right. */
  readonly posts: readonly FacadeRect[]
}

/** A face of a facade before its depth is known, as `facade.ts` collects them. */
export interface BalconySeen {
  readonly kind: 'slab'
  readonly floor: string
  readonly wall: null
  readonly points: readonly { readonly p: Vec2; readonly z: number }[]
  readonly openings: readonly never[]
}

/** What the facade knows of a floor's slab and outline. */
export interface BalconyFloor {
  readonly slab: { readonly kind: 'base' | 'floor'; readonly thickness: number; readonly thicknessStated: boolean } | null
  readonly outline: MultiPolygon | null
}

const fine = (metres: number): number => Number(metres.toFixed(6)) + 0
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y

/** How far `p` is from the segment `a`–`b`. */
function offSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const length2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
  const t = length2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length2)) : 0
  return Math.hypot(p.x - (a.x + (b.x - a.x) * t), p.y - (a.y + (b.y - a.y) * t))
}

/** Whether `p` lies within `near` of the ring's edges. */
const alongRing = (p: Vec2, ring: readonly Vec2[], near: number): boolean => ring.length >= 2 && ring.some((a, i) => offSegment(p, a, ring[(i + 1) % ring.length]!) <= near)

/** Whether `p` lies in the ring or within `near` of its edges. */
const touches = (p: Vec2, ring: readonly Vec2[], near: number): boolean => (ring.length >= 3 && inRing(p, ringOf(ring))) || alongRing(p, ring, near)

/** A ring with the points that do not turn it (within `facadeOnFace` of the line through their neighbours) taken out. */
function corners(ring: readonly (readonly [number, number])[]): Vec2[] {
  const closed = ring.length > 1 && ring[0]![0] === ring[ring.length - 1]![0] && ring[0]![1] === ring[ring.length - 1]![1]
  const points = (closed ? ring.slice(0, -1) : ring).map(([x, y]) => ({ x, y }))
  const near = tolerance('facadeOnFace')
  for (let i = 0; i < points.length && points.length > 3; ) {
    const before = points[(i - 1 + points.length) % points.length]!
    const after = points[(i + 1) % points.length]!
    if (offSegment(points[i]!, before, after) <= near && Math.hypot(after.x - before.x, after.y - before.y) > tolerance('noLength')) points.splice(i, 1)
    else i++
  }
  return points
}

/**
 * The slab edge of each balcony on a floor, as bands across the facade of the side `direction`
 * points to: from the floor's level down by its slab's thickness, under each edge of the
 * balcony's outline that turns toward the side. Empty on a floor with no slab or on the ground.
 */
export function balconyEdges(slice: FloorPlan, floor: string, floorLevel: number, env: BalconyFloor, direction: Vec2): BalconySeen[] {
  const slab = env.slab
  if (slab === null || slab.kind === 'base' || !(slab.thickness > 0)) return []
  const balconies = slice.rooms.filter((room) => isOutdoor(room) && outdoorKind(room) === 'balcony' && floorOf(room) === floor)
  if (balconies.length === 0) return []
  const index = indexPlan(slice)
  const own = outdoorOnlyWalls(index)
  const near = tolerance('facadeOnFace')
  const solid = (wall: Wall): boolean => wall.virtual !== true && wall.thickness > 0 && floorOf(wall) === floor
  // The walls of the building on this floor, as outlines: an edge one stands on is not the balcony's.
  const building = slice.walls.filter((wall) => solid(wall) && !own.has(wall.id)).flatMap((wall) => safeOutline(wall))
  const stated = slab.thicknessStated && env.outline !== null ? env.outline.flatMap((polygon) => polygon.map((ring) => corners(ring))) : []
  const out: BalconySeen[] = []
  for (const room of balconies) {
    const shape = tryRoomShape(room, index)
    if (shape === null || shape.polygon.length < 3) continue
    const ids = new Set(room.boundary)
    const walls = slice.walls.filter((wall) => solid(wall) && own.has(wall.id) && ids.has(wall.id)).flatMap((wall) => safeOutline(wall, true))
    const outline = cutOutline('union', [[ringOf(shape.polygon)]], walls.map((ring): Polygon => [ringOf(ring)]))
    if (outline === null) continue
    const top = floorLevel + roomFloorOffset(room)
    out.push(...edgeBands(outline, floor, top, top - slab.thickness, direction, (middle) => building.some((wall) => touches(middle, wall, near)) || stated.some((edge) => alongRing(middle, edge, near))))
  }
  return out
}

/**
 * The bands under each edge of an outline that turns toward the side `direction` points to, from
 * `bottom` to `top`, less the edges `against` holds (a wall stands on them, or a band runs along
 * them already).
 */
function edgeBands(outline: MultiPolygon, floor: string, top: number, bottom: number, direction: Vec2, against: (middle: Vec2) => boolean): BalconySeen[] {
  const near = tolerance('facadeOnFace')
  const out: BalconySeen[] = []
  for (const polygon of outline) {
    const ring = corners(polygon[0] ?? [])
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % ring.length]!
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      if (!(length > tolerance('noLength'))) continue
      const e = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
      // Outer rings run counter-clockwise: the outside is on the right of every edge.
      if (dot({ x: e.y, y: -e.x }, direction) <= tolerance('facadeFacing')) continue
      if (Math.abs(e.x * -direction.y + e.y * direction.x) * length <= near) continue
      if (against({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })) continue
      out.push({
        kind: 'slab',
        floor,
        wall: null,
        points: [
          { p: a, z: fine(bottom) },
          { p: b, z: fine(bottom) },
          { p: b, z: fine(top) },
          { p: a, z: fine(top) }
        ],
        openings: []
      })
    }
  }
  return out
}

/**
 * SHT-71: whether a room is a deck: outdoor space of the terrace kind (a deck, a patio, decking)
 * on a floor that stands on the ground. Its open edges are the platform's own: a facade draws
 * their edge and a plan draws them solid, and Grid takes no guard along them (`guards.ts`): a
 * deck has a guard only where the plan states one.
 */
export function isDeck(room: Pick<Room, 'outdoor'>, onGround: boolean): boolean {
  return onGround && isOutdoor(room) && outdoorKind(room) === 'terrace'
}

/**
 * SHT-71: the platform edge of each deck on a floor standing on the ground, as bands across the
 * facade of the side `direction` points to: under each edge of the deck that turns toward the side
 * and no wall of the building stands on, from its top down by its frame, the boards and joists
 * under its top (`deckFrame`, or half its height above the ground when that is less), as a deck
 * placed as a thing is drawn. A deck no higher than the ground (`sameFloorLevel`) has no edge to
 * see. Empty on a floor that is not on the ground.
 */
export function deckEdges(slice: FloorPlan, floor: string, floorLevel: number, ground: number, onGround: boolean, direction: Vec2): BalconySeen[] {
  const decks = slice.rooms.filter((room) => floorOf(room) === floor && isDeck(room, onGround))
  if (decks.length === 0) return []
  const index = indexPlan(slice)
  const near = tolerance('facadeOnFace')
  const building = slice.walls.filter((wall) => wall.virtual !== true && wall.thickness > 0 && floorOf(wall) === floor && wall.railing !== true && wall.guard === undefined).flatMap((wall) => safeOutline(wall))
  const out: BalconySeen[] = []
  for (const room of decks) {
    const top = floorLevel + roomFloorOffset(room)
    const height = top - ground
    if (!(height > tolerance('sameFloorLevel'))) continue
    const shape = tryRoomShape(room, index)
    if (shape === null || shape.polygon.length < 3) continue
    const outline = cutOutline('union', [[ringOf(shape.polygon)]], [])
    if (outline === null) continue
    const frame = Math.min(limit('deckFrame'), height / 2)
    out.push(...edgeBands(outline, floor, top, top - frame, direction, (middle) => building.some((wall) => touches(middle, wall, near + tolerance('deckAgainstWall')))))
  }
  return out
}

/**
 * SHT-71: where a virtual wall is a raised deck's edge on its plan, as distances along it: each
 * stretch with outdoor terrace standing above its storey's floor (`sameFloorLevel`) on one face and
 * nothing, or only rooms lower than that, on the other, stretches that touch joined. A plan draws
 * them solid, the edge of a platform, never dashed as a dividing line between two rooms, nor thin
 * as an open edge or a railing.
 */
export function deckEdgeSpans(
  stretches: readonly { readonly from: number; readonly to: number; readonly left: readonly string[]; readonly right: readonly string[] }[],
  roomOf: (id: string) => Room | undefined
): [number, number][] {
  const rise = tolerance('sameFloorLevel')
  const deckLevel = (ids: readonly string[]): number | null => {
    const levels = ids.flatMap((id) => {
      const room = roomOf(id)
      return room !== undefined && isOutdoor(room) && outdoorKind(room) === 'terrace' && roomFloorOffset(room) > rise ? [roomFloorOffset(room)] : []
    })
    return levels.length === 0 ? null : Math.max(...levels)
  }
  const below = (ids: readonly string[], level: number): boolean => ids.every((id) => {
    const room = roomOf(id)
    return room === undefined || roomFloorOffset(room) < level - rise
  })
  const deckOn = (near: readonly string[], far: readonly string[]): boolean => {
    const level = deckLevel(near)
    return level !== null && below(far, level)
  }
  const spans: [number, number][] = []
  for (const stretch of stretches) {
    if (!(stretch.to - stretch.from > tolerance('noLength')) || !(deckOn(stretch.left, stretch.right) || deckOn(stretch.right, stretch.left))) continue
    const last = spans[spans.length - 1]
    if (last !== undefined && Math.abs(last[1] - stretch.from) <= tolerance('noLength')) last[1] = stretch.to
    else spans.push([stretch.from, stretch.to])
  }
  return spans
}

/**
 * A wall's outline on the plan, or none where it cannot be worked out. A balcony's own wall runs
 * half its thickness past each end (`reach`), so where two of them meet at a corner the outline
 * turns it square, with no notch.
 */
function safeOutline(wall: Wall, reach = false): Vec2[][] {
  try {
    const half = reach ? wall.thickness / 2 : 0
    const ring = wallPolygon(wall, { start: { left: half, right: half }, end: { left: half, right: half } })
    return ring.length >= 3 && ring.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) ? [ring] : []
  } catch {
    return []
  }
}

/**
 * The balustrade a glass guard is drawn as, across the guard's box from its foot to its top;
 * undefined for a guard of another kind (a rail or a solid guard is drawn as SHT-60 draws it), or
 * one with no width or height.
 */
export function balustradeOf(guard: Pick<FacadeGuard, 'kind' | 'u0' | 'u1' | 'bottom' | 'top'>): FacadeBalustrade | undefined {
  if (guard.kind !== 'glass') return undefined
  const room = tolerance('noLength')
  const box = guard
  const bottom = guard.bottom
  const top = guard.top
  const width = box.u1 - box.u0
  if (!(top - bottom > room) || !(width > room)) return undefined
  const rect = (u0: number, u1: number, from: number, to: number): FacadeRect => ({ u0: fine(u0), u1: fine(u1), bottom: fine(from), top: fine(to) })
  const railBottom = Math.max(bottom, top - limit('facadeHandrailDepth'))
  const baseTop = Math.min(railBottom, bottom + limit('facadeBalustradeBase'))
  const post = Math.min(limit('facadeHandrailDepth'), width / 2)
  const panels = Math.max(1, Math.ceil(width / limit('facadeBalustradePanel') - room))
  const posts = Array.from({ length: panels + 1 }, (_, k) => {
    const at = box.u0 + (width * k) / panels
    const u0 = Math.min(box.u1 - post, Math.max(box.u0, at - post / 2))
    return rect(u0, u0 + post, baseTop, railBottom)
  })
  return {
    glass: rect(box.u0, box.u1, baseTop, railBottom),
    base: rect(box.u0, box.u1, bottom, baseTop),
    rail: rect(box.u0, box.u1, railBottom, top),
    posts
  }
}
