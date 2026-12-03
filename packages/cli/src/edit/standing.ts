/**
 * CNT-63: the fixtures and furniture standing in the rooms a merge, a split or a change of use
 * makes. Two furnished offices knocked into a meeting room keep their desks unless the call says
 * otherwise, and the answer says so, counted by kind, with the call that takes them out: no item
 * is kept, or taken out, in silence.
 *
 * `items` says what becomes of them: `keep` (they stay where they stand), `remove` (taken out with
 * the change) or, for a split, `move` (an item the new wall runs through is set on the side of the
 * wall its middle is on, its footprint clear of the wall's face). `itemKinds` limits the choice to
 * some kinds; the others are kept. A split names the items its new wall runs through whatever the
 * choice, so a wall never goes through a desk in silence.
 *
 * An item stands in the room the fit checks put it in (`itemRoom`), read on the plan after the
 * change: a merged room holds what stood in either room, each part of a split what stands on its
 * side. A zone holds what stands in it.
 *
 * Pure: a survey and a patch in, the patch with the items' lines and changes out.
 */
import { indexPlan, itemFootprint, itemKindWord, itemRoom, roomShapes, tryRoomShape, type Item } from '@ongrid/floorplan/geometry'
import { english, joined, name as idName, num, said as sentence, type Joined } from '@ongrid/floorplan/messages'
import type { Survey } from '../quantities/survey'
import { planAfter } from './after'
import type { Patch } from './edits'
import { EditRefused } from './refused'
import { r3 } from './seat'

type Pair = readonly [number, number]

/** What becomes of the items standing in the rooms a change makes. `move` is a split's only. */
export const STANDING_CHOICES = ['keep', 'remove', 'move'] as const
export type StandingChoice = (typeof STANDING_CHOICES)[number]

export interface StandingRequest {
  readonly items?: StandingChoice
  /** The kinds the choice is for (desk, chair); every kind when left out. */
  readonly itemKinds?: readonly string[]
}

/** A split's new wall, square to the drawing, which the items may stand in the way of. */
export interface NewWall {
  readonly start: Pair
  readonly end: Pair
  readonly thickness: number
}

/** One room's items, as the answer's `standing` gives them. */
export interface StandingRoom {
  readonly room: string
  readonly name: string
  readonly items: readonly string[]
  readonly kept: readonly string[]
  readonly removed: readonly string[]
  readonly moved: readonly string[]
}

/** "8 × desk and 8 × chair", in the order the kinds first stand in the plan. */
function counted(items: readonly Item[]): Joined {
  const byKind = new Map<string, number>()
  for (const item of items) byKind.set(item.kind, (byKind.get(item.kind) ?? 0) + 1)
  return joined([...byKind].map(([kind, count]) => sentence('edit.standing.count', { count: num(String(count)), kind: itemKindWord(kind) })), 'join.comma', 'join.and')
}

const ids = (items: readonly Item[]): Joined => joined(items.map((item) => idName(item.id)), 'join.comma')

/** How far an item's footprint must go across the new wall to stand clear of it, and which way; null when the wall misses it. */
function pushOff(item: Item, wall: NewWall): [number, number] | null {
  const across = Math.abs(wall.end[0] - wall.start[0]) < Math.abs(wall.end[1] - wall.start[1]) // the wall runs north-south
  const a = across ? 0 : 1
  const b = 1 - a
  const line = wall.start[a]
  const half = wall.thickness / 2
  const along = [Math.min(wall.start[b], wall.end[b]), Math.max(wall.start[b], wall.end[b])]
  const foot = itemFootprint(item)
  const lo = Math.min(...foot.map((p) => (a === 0 ? p.x : p.y)))
  const hi = Math.max(...foot.map((p) => (a === 0 ? p.x : p.y)))
  const lo2 = Math.min(...foot.map((p) => (b === 0 ? p.x : p.y)))
  const hi2 = Math.max(...foot.map((p) => (b === 0 ? p.x : p.y)))
  if (hi <= line - half || lo >= line + half || hi2 <= along[0]! || lo2 >= along[1]!) return null
  const by = item.at[a] < line ? line - half - hi : line + half - lo
  // Rounded away from the wall, so the item is never left a fraction of a millimetre in it.
  const at = item.at[a] + by
  const moved = by < 0 ? Math.floor(at * 1000) / 1000 : Math.ceil(at * 1000) / 1000
  return a === 0 ? [moved, item.at[1]] : [item.at[0], moved]
}

/**
 * The patch with what stands in `rooms` (by id, in the plan after the change) said and dealt
 * with as `request` asks. `newWalls` is a split's new wall, or a corner room's two.
 */
export function withStanding(survey: Survey, patch: Patch, rooms: readonly string[], request: StandingRequest, newWalls?: NewWall | readonly NewWall[]): Patch {
  // WRT-101: a room cut from a corner has two new walls.
  const walls: readonly NewWall[] = newWalls === undefined ? [] : 'start' in newWalls ? [newWalls] : newWalls
  const pushed = (item: Item): [number, number] | null => {
    for (const wall of walls) {
      const to = pushOff(item, wall)
      if (to !== null) return to
    }
    return null
  }
  const choice = request.items ?? 'keep'
  const kinds = request.itemKinds === undefined ? null : new Set(request.itemKinds)
  if (kinds !== null && choice === 'keep') throw new EditRefused(english(sentence('edit.standing.kindsAlone')))
  const after = planAfter(survey.plan, patch)
  const items = after.items ?? []
  if (items.length === 0) {
    if (kinds !== null) throw new EditRefused(english(sentence('edit.standing.none')))
    return patch
  }
  const index = indexPlan(after)
  // Rooms, and the zones asked about, so an item in a zone stands in the zone (the smallest room holding it).
  const shapes = roomShapes(index)
  for (const id of rooms) {
    const room = after.rooms.find((r) => r.id === id)
    if (room === undefined || room.partOf === undefined) continue
    const shape = tryRoomShape(room, index)
    if (shape !== null) shapes.push({ room, shape })
  }
  const nameOf = (id: string): string => after.rooms.find((r) => r.id === id)?.name ?? id
  const said: string[] = []
  const guessed: string[] = []
  const removeItems = new Set(patch.removeItems ?? [])
  const moves = new Map(patch.items ?? [])
  const standing: StandingRoom[] = []
  const all: Item[] = []
  for (const id of rooms) {
    const here = items.filter((item) => itemRoom(item, shapes)?.id === id)
    if (here.length === 0) continue
    all.push(...here)
    const room = idName(nameOf(id))
    const chosen = here.filter((item) => kinds === null || kinds.has(item.kind))
    const others = here.filter((item) => !chosen.includes(item))
    const removed = choice === 'remove' ? chosen : []
    const moved: Item[] = []
    if (choice === 'move' && walls.length > 0) {
      for (const item of chosen) {
        const to = pushed(item)
        if (to === null) continue
        moved.push(item)
        moves.set(item.id, { at: to, turn: item.turn ?? 0 })
        const distance = Math.hypot(to[0] - item.at[0], to[1] - item.at[1])
        said.push(english(sentence('edit.standing.moved', { item: idName(item.id), distance: num(r3(distance).toFixed(2)), room })))
      }
    }
    for (const item of removed) removeItems.add(item.id)
    const kept = here.filter((item) => !removed.includes(item))
    if (removed.length > 0) said.push(english(sentence('edit.standing.removed', { items: counted(removed), room })))
    if (choice === 'keep') guessed.push(english(sentence('edit.standing.kept', { items: counted(here), room })))
    else if (others.length > 0) said.push(english(sentence('edit.standing.otherKinds', { items: counted(others), room })))
    else if (choice === 'move' && removed.length === 0 && moved.length === 0) said.push(english(sentence('edit.standing.clear', { items: counted(here), room })))
    standing.push({ room: id, name: nameOf(id), items: here.map((item) => item.id), kept: kept.map((item) => item.id), removed: removed.map((item) => item.id), moved: moved.map((item) => item.id) })
  }
  if (kinds !== null) {
    const missing = [...kinds].filter((kind) => !all.some((item) => item.kind === kind))
    if (missing.length === kinds.size) {
      const there = [...new Set(all.map((item) => item.kind))]
      throw new EditRefused(english(sentence(there.length === 0 ? 'edit.standing.none' : 'edit.standing.noKind', { kinds: joined(missing.map((kind) => idName(kind)), 'join.comma', 'join.and'), there: joined(there.map((kind) => idName(kind)), 'join.comma', 'join.and') })))
    }
  }
  // The items the new wall still runs through, whatever was asked.
  if (walls.length > 0) {
    const through = all.filter((item) => !removeItems.has(item.id) && !moves.has(item.id) && pushed(item) !== null)
    if (through.length > 0) guessed.push(english(sentence('edit.standing.through', { items: counted(through), ids: ids(through) })))
  }
  if (standing.length === 0) return patch
  return {
    ...patch,
    said: [...patch.said, ...said],
    guessed: [...(patch.guessed ?? []), ...guessed],
    ...(removeItems.size === 0 ? {} : { removeItems }),
    ...(moves.size === 0 ? {} : { items: moves }),
    extra: { ...(patch.extra ?? {}), standing },
  }
}
