/**
 * SHT-45: a section's rooms and a facade's faces filled by room use (`colourBy: 'use'`), as a floor
 * plan fills its rooms (SHT-7): each use's tint from the look (`tints.uses`), and the uses in a key
 * under the drawing. A key that is there already keeps its place; the uses' band goes under it.
 *
 * Pure: no DOM, no React.
 */
import { ROOM_USES, type FloorPlan, type RoomUse } from '@ongrid/floorplan/types/floorplan'
import { floorOf, indexPlan } from '@ongrid/floorplan/geometry'
import type { PictureKey } from './faults'
import type { Look } from './look'
import { el } from './svgNode'
import { drawingText, roomUseWord, type DrawingWords } from './words'
import { writingBand, type KeyEntry } from './writing'

/** How opaque a section's room fill is over what is seen beyond it, so its lines still read. */
export const SECTION_TINT = 0.7

/** Each room's use by its floor and id, for the rooms that state one. */
export function roomUses(plan: FloorPlan): ReadonlyMap<string, RoomUse> {
  const uses = new Map<string, RoomUse>()
  for (const room of plan.rooms) if (room.use !== undefined) uses.set(`${floorOf(room)}\u0000${room.id}`, room.use)
  return uses
}

/** The use of the room behind each wall, by wall id: the first room it bounds that states one, outdoor space aside. */
export function wallUses(plan: FloorPlan): ReadonlyMap<string, RoomUse> {
  const uses = new Map<string, RoomUse>()
  for (const [wall, rooms] of indexPlan(plan).roomsByWall) {
    const room = rooms.find((r) => r.use !== undefined && r.outdoor === undefined)
    if (room?.use !== undefined) uses.set(wall, room.use)
  }
  return uses
}

/** The key's entries for the uses drawn, in the order Grid lists uses. */
export function usesKeyEntries(shown: Iterable<RoomUse>, look: Look, words: DrawingWords): KeyEntry[] {
  const drawn = new Set(shown)
  return ROOM_USES.filter((use) => drawn.has(use)).map((use) => ({ swatch: 'fill' as const, color: look.tints.uses[use], words: drawingText(words, 'drawing.key.use', { use: roomUseWord(words, use) }) }))
}

/** A key band with `second` under `first`; either alone when the other is null. */
export function keysTogether(first: PictureKey | null, second: PictureKey | null): PictureKey | null {
  if (first === null || second === null) return first ?? second
  return { height: first.height + second.height, nodes: [...first.nodes, el('g', { 'data-part': 'key-uses', transform: `translate(0 ${first.height})` }, [...second.nodes])] }
}

/** The uses' key band under a drawing `width` pixels wide; null with no use drawn. */
export function usesKeyBand(shown: Iterable<RoomUse>, look: Look, words: DrawingWords, width: number): PictureKey | null {
  const entries = usesKeyEntries(shown, look, words)
  return entries.length === 0 ? null : writingBand(null, entries, width, look.colors, words)
}
