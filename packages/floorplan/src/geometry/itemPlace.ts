/**
 * MOD-4: where an item stands, as the plan states it, kept with the item's blocks in the scene so a
 * file can write the item once in its own frame and place it: its middle (`at`), its width and
 * depth (`size`), its `height`, how far it is turned and how high its underside is above its
 * room's floor. Pure.
 */
import type { Item } from '../types/floorplan'
import { itemElevation } from './items'
import { itemHollow } from './hollows'
import type { Vec2 } from './vec2'
import type { ItemBlock } from './items'

/**
 * What the scene keeps of an item's place. Its blocks stay where they stand in the storey; this is
 * how they came to stand there.
 */
export interface ItemPlace {
  /** The middle of its footprint on the plan, metres, as the plan states it. */
  readonly at: readonly [number, number]
  /** Its width, along its back, and its depth, from its back to its front, metres. */
  readonly size: readonly [number, number]
  /** From its underside to its top, metres. */
  readonly height: number
  /** Degrees counter-clockwise about `at`, as the plan states it; 0 where it states none. */
  readonly turn: number
  /**
   * Metres from its room's floor to its underside, as it is drawn: its `elevation` where the plan states one,
   * 0 where it states none, and 0 for a hollow set into the floor, which is drawn at its floor whatever it states.
   */
  readonly elevation: number
  /** Metres from its storey's z = 0 to its underside: where its room's floor is under it, and its elevation. */
  readonly base: number
  /**
   * What the item's own shape is made of, as text: two items with one `shape` are one solid, whatever
   * their places, turns and heights above the floor. A key is built from what the plan states of the
   * item bar what only places or describes it, so a new field of an item is part of the shape until
   * it is named here.
   */
  readonly shape: string
  /** The library entry it was placed from, where the plan states one. */
  readonly entry?: string
}

/** What an item states that does not change the solid it is drawn as: where it is, what it is called, what is kept clear of it. */
const NOT_SHAPE: ReadonlySet<string> = new Set(['id', 'at', 'turn', 'label', 'floor', 'elevation', 'library', 'fromLibrary', 'clearance', 'clearSides', 'pass', 'properties', 'phase'])

/** The shape key of an item: its own fields in a fixed order, less what only places or names it. */
function shapeOf(item: Item): string {
  const kept = Object.entries(item as unknown as Record<string, unknown>)
    .filter(([key, value]) => !NOT_SHAPE.has(key) && value !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return JSON.stringify(kept)
}

/** The place of `item`, standing on a floor `floor` metres up in its storey (a raked floor's row, a raised room's floor). */
export function itemPlace(item: Item, floor: number): ItemPlace {
  // A hollow is raised below its floor (`itemSolid` adds no elevation to it), so it is not hung above it.
  const elevation = itemHollow(item) === null ? itemElevation(item) : 0
  return {
    at: [item.at[0], item.at[1]],
    size: [item.size[0], item.size[1]],
    height: item.height,
    turn: item.turn ?? 0,
    elevation,
    base: floor + elevation,
    shape: shapeOf(item),
    ...(item.library === undefined ? {} : { entry: item.library })
  }
}

/**
 * The blocks of an item in its own frame: its middle at (0, 0), unturned, its underside at z = 0.
 * The first axis is its width (to its right, seen from its front), the second its depth toward its
 * front, as the plan states them (`itemBlockSymbol` draws the same frame). Turning and moving the
 * result back by `place` gives the blocks again, to rounding. A file that wants its front toward
 * glTF's +z gives this a turn half a circle more and turns the node the same.
 */
export function blocksInOwnFrame(blocks: readonly ItemBlock[], place: Pick<ItemPlace, 'at' | 'turn' | 'base'>): ItemBlock[] {
  const angle = (place.turn * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const own = (p: Vec2): Vec2 => {
    const dx = p.x - place.at[0]
    const dy = p.y - place.at[1]
    return { x: dx * cos + dy * sin, y: 0 - dx * sin + dy * cos }
  }
  return blocks.map((b) => ({ ...b, outline: b.outline.map(own), bottom: b.bottom - place.base, top: b.top - place.base }))
}
