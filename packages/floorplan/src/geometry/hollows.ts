/**
 * CNT-69: a pool, a tank or a pit set into a room's floor: an item that states a `hollow` (C6).
 * It is never a room and never a wall. Its outline, on the plan, is its edge: the item's
 * `hollow.outline`, points from its middle along its width and towards its front, turned with it,
 * else its footprint. Its levels are measured from the floor of the room it is in: its bottom
 * `depth` below it, its water `water` over its bottom, its coping's top `coping` above the floor.
 *
 * What follows from it, each worked out here and read where it is used:
 *
 * - it opens its floor's slab over its outline (`envelope.ts`, an opening of kind `hollow`);
 * - it is no floor: every room its outline lies in loses the floor it covers, cut to that room
 *   (`roomHollowArea`, read by `roomFloorArea`, as a column's floor is), and the net area's rule
 *   says so (`MEASURES.net`);
 * - it is drawn as a hollow with water (`itemSymbol` and `itemSolid` in `items.ts`).
 *
 * Pure: plain functions of a plan.
 */

import type { Item } from '../types/floorplan'
import type { PlanIndex, Room } from './plan'
import { floorOf } from './floors'
import { tryRoomShape, type RoomShape } from './room'
import { roomZones } from './zones'
import { pointInPolygon } from './innerPoint'
import { intersectionArea, ringOf } from './polygons'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { signedArea } from './vec2'
import { isItemKind } from './itemKinds'

/** A hollow as Grid reads it, its levels in metres from the floor of the room it is in. */
export interface Hollow {
  /** Its edge on the plan, counter-clockwise. */
  readonly outline: readonly Vec2[]
  /** The area inside its edge, its water's area when it holds water, in square metres. */
  readonly area: number
  /** The length of its edge, in metres. */
  readonly perimeter: number
  /** From the floor down to its bottom: positive. */
  readonly depth: number
  /** The water over its bottom; 0 when it is dry. */
  readonly water: number
  /** Its coping's top above the floor; 0 when flush with it. */
  readonly coping: number
  /** Its water's volume: its area times its water, in cubic metres. */
  readonly volume: number
}

/** Whether an item states a hollow: a pool, a tank or a pit set into its room's floor. */
export function isHollow(item: Pick<Item, 'hollow'>): boolean {
  return item.hollow !== undefined
}

/**
 * The item's edge on the plan, counter-clockwise: its `hollow.outline` turned and moved to `at`,
 * else its footprint. Null for an item with no hollow.
 */
export function hollowOutline(item: Pick<Item, 'at' | 'size' | 'turn' | 'hollow'>): Vec2[] | null {
  if (item.hollow === undefined) return null
  const turn = ((item.turn ?? 0) * Math.PI) / 180
  const cos = Math.cos(turn)
  const sin = Math.sin(turn)
  const place = (a: number, b: number): Vec2 => ({ x: item.at[0] + cos * a - sin * b, y: item.at[1] + sin * a + cos * b })
  const w = item.size[0] / 2
  const d = item.size[1] / 2
  const points = item.hollow.outline === undefined
    ? [place(-w, -d), place(w, -d), place(w, d), place(-w, d)]
    : item.hollow.outline.map(([a, b]) => place(a, b))
  return signedArea(points) < 0 ? points.reverse() : points
}

/** Whether two segments cross or touch, other than at a shared end. */
function segmentsMeet(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const cross = (p: Vec2, q: Vec2, r: Vec2): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  const d1 = cross(c, d, a)
  const d2 = cross(c, d, b)
  const d3 = cross(a, b, c)
  const d4 = cross(a, b, d)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

/** What is wrong with an item's hollow, or null when it can be drawn: an outline that crosses itself or holds no floor. */
export function hollowFault(item: Pick<Item, 'at' | 'size' | 'turn' | 'hollow'>): 'outline' | null {
  const outline = hollowOutline(item)
  if (outline === null) return null
  if (!(Math.abs(signedArea(outline)) > tolerance('noArea'))) return 'outline'
  const n = outline.length
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      // Neighbouring edges share an end; every other pair must keep apart.
      if (j === i + 1 || (i === 0 && j === n - 1)) continue
      if (segmentsMeet(outline[i]!, outline[(i + 1) % n]!, outline[j]!, outline[(j + 1) % n]!)) return 'outline'
    }
  }
  return null
}

/** The item's hollow as Grid reads it, or null for an item with none, or one whose outline cannot be drawn. */
export function itemHollow(item: Pick<Item, 'at' | 'size' | 'turn' | 'hollow'>): Hollow | null {
  if (item.hollow === undefined || hollowFault(item) !== null) return null
  const outline = hollowOutline(item)!
  const surface = Math.abs(signedArea(outline))
  let perimeter = 0
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i]!
    const q = outline[(i + 1) % outline.length]!
    perimeter += Math.hypot(q.x - p.x, q.y - p.y)
  }
  const water = item.hollow.water ?? 0
  return { outline, area: surface, perimeter, depth: item.hollow.depth, water, coping: item.hollow.coping ?? 0, volume: surface * water }
}

/**
 * Whether an item's hollow holds water above its coping: its water deeper than its depth and its
 * coping together, past `sameFloorLevel`.
 */
export function hollowOverflows(item: Pick<Item, 'hollow'>): boolean {
  const h = item.hollow
  if (h === undefined || h.water === undefined) return false
  return h.water > h.depth + (h.coping ?? 0) + tolerance('sameFloorLevel')
}

/** A hollow item Grid can read: a kind it holds, finite numbers, and an outline it can draw. */
function readable(item: Item): boolean {
  if (item.hollow === undefined || !isItemKind(item.kind)) return false
  const numbers = [item.at[0], item.at[1], item.size[0], item.size[1], item.turn ?? 0, item.hollow.depth, item.hollow.water ?? 0, item.hollow.coping ?? 0]
  if (!numbers.every((value) => Number.isFinite(value) && Math.abs(value) <= tolerance('largest'))) return false
  return hollowFault(item) === null
}

/** The hollow items of a plan Grid can read, in plan order. */
export function planHollowItems(items: readonly Item[] | undefined): Item[] {
  return (items ?? []).filter(readable)
}

type Taken = ReadonlyMap<string, { readonly area: number; readonly items: readonly string[] }>

/** What the hollows take off each room of an index, by room id, worked out once per index. */
const taken = new WeakMap<PlanIndex, Taken>()
const EMPTY: Taken = new Map()

/** The floor the hollows set into a room cover inside its outline, less its holes, in square metres; 0 for a room with none. */
export function roomHollowArea(room: Room, index: PlanIndex): number {
  return hollowsTaken(index).get(room.id)?.area ?? 0
}

/** The hollow items set into a room, by id, in plan order. Empty for a room with none. */
export function roomHollows(room: Room, index: PlanIndex): readonly string[] {
  return hollowsTaken(index).get(room.id)?.items ?? []
}

/** The room a hollow is in: the smallest room on its floor whose floor holds its middle, or null. */
export function hollowRoom(item: Item, rooms: readonly { readonly room: Room; readonly shape: RoomShape }[]): Room | null {
  const at = { x: item.at[0], y: item.at[1] }
  let best: { room: Room; area: number } | null = null
  for (const { room, shape } of rooms) {
    if (floorOf(room) !== floorOf(item)) continue
    if (!pointInPolygon(at, shape.polygon, shape.holes)) continue
    const size = Math.abs(signedArea(shape.polygon))
    if (best === null || size < best.area) best = { room, area: size }
  }
  return best?.room ?? null
}

function hollowsTaken(index: PlanIndex): Taken {
  const items = planHollowItems(index.plan.items)
  if (items.length === 0) return EMPTY
  let found = taken.get(index)
  if (found !== undefined) return found
  const out = new Map<string, { area: number; items: string[] }>()
  try {
    const zones = roomZones(index)
    const rooms = index.plan.rooms.flatMap((room) => {
      if (zones.zoneOf.has(room.id)) return []
      const shape = tryRoomShape(room, index)
      return shape === null ? [] : [{ room, shape }]
    })
    for (const item of items) {
      const outline = hollowOutline(item)!
      // Every room its outline lies in loses its own share, so a pool across a room line comes off both.
      for (const { room, shape } of rooms) {
        if (floorOf(room) !== floorOf(item)) continue
        let cut: number
        try {
          cut = intersectionArea([ringOf(shape.polygon), ...shape.holes.map(ringOf)], [ringOf(outline)])
        } catch {
          cut = hollowRoom(item, [{ room, shape }]) === null ? 0 : Math.abs(signedArea(outline))
        }
        if (!(cut > tolerance('noArea'))) continue
        const entry = out.get(room.id) ?? { area: 0, items: [] }
        entry.area += cut
        entry.items.push(item.id)
        out.set(room.id, entry)
      }
    }
  } catch {
    // A plan whose rooms cannot be read takes nothing off them.
  }
  found = out
  taken.set(index, found)
  return found
}
