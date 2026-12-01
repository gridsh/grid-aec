/**
 * SHT-36: the clear height a floor or a room states (`clearHeight`): the height free to use, from
 * its floor up to the underside of the structure over it (the roof's beams, trusses or frame).
 *
 * Grid models no structure. A clear height is set under what the plan does know: the eaves of the
 * roof the floor states (LVL-6), else the underside of the slab or roof over the storey (the
 * floor's height, as the floors are stacked). The difference is the depth the structure takes
 * under it. A clear height at or above that underside is kept and said, with no depth.
 *
 * A room's own clear height is measured from its own floor (its `floorOffset` taken in) and is
 * read before its floor's; a floor's is measured from the floor's level.
 *
 * Pure: derived, nothing stored.
 */
import type { Floor, FloorPlan, Room } from './plan'
import { floorElevations } from './elevations'
import { floorOf, planFloors } from './floors'
import { roomFloorOffset } from './steps'
import { tolerance } from './tolerances'
import type { SectionRoom } from './section'
import type { SectionChainEnd } from './sectionDimensions'

/** What a clear height is set under: the eaves of the roof the floor states, or the underside over the storey. */
export type ClearUnderKind = 'eaves' | 'underside'

/** A clear height, in metres above its floor's level, and what it is set under. */
export interface ClearHeight {
  /** Whose figure it is: the room's own, or its floor's. */
  readonly source: 'room' | 'floor'
  /** As stated: from the room's own floor for a room's, from the floor's level for a floor's. */
  readonly stated: number
  /** Its top, in metres above the floor's level. */
  readonly top: number
  /** What it is set under, in metres above the floor's level. */
  readonly under: { readonly kind: ClearUnderKind; readonly level: number }
  /** The depth between its top and what it is set under; null when it stands at or above it. */
  readonly depth: number | null
}

/** A clear height the plan states, with the floor and the room (none for a floor's own) it is stated on. */
export interface StatedClearHeight extends ClearHeight {
  readonly floor: string
  readonly room: string | null
}

const positive = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value) && value > 0

/** What a clear height on `floor` is set under, in metres above its level: its stated roof's eaves, else its storey's top. */
function underOf(floor: Floor, storeyHeight: number): ClearHeight['under'] {
  return positive(floor.roof?.eaves) ? { kind: 'eaves', level: floor.roof.eaves } : { kind: 'underside', level: storeyHeight }
}

function made(source: ClearHeight['source'], stated: number, top: number, under: ClearHeight['under']): ClearHeight {
  const depth = under.level - top
  return { source, stated, top, under, depth: depth > tolerance('lengthEqual') ? depth : null }
}

/**
 * The clear height a room has, its own or its floor's, on `floor`, whose storey is `storeyHeight`
 * metres high (`floorElevations`' clear height); null when neither states one.
 */
export function roomClearHeight(room: Pick<Room, 'clearHeight' | 'floorOffset'>, floor: Floor, storeyHeight: number): ClearHeight | null {
  const under = underOf(floor, storeyHeight)
  if (positive(room.clearHeight)) return made('room', room.clearHeight, roomFloorOffset(room as Room) + room.clearHeight, under)
  if (positive(floor.clearHeight)) return made('floor', floor.clearHeight, floor.clearHeight, under)
  return null
}

/** Every clear height the plan states: each floor's own, then each room's own, in the plan's order. */
export function statedClearHeights(plan: FloorPlan): StatedClearHeight[] {
  let floors: Floor[]
  try {
    floors = planFloors(plan)
  } catch {
    return []
  }
  const elevations = floorElevations(plan)
  const storeyOf = (floor: Floor): number => elevations.floors.get(floor.id)?.clearHeight ?? 0
  const out: StatedClearHeight[] = []
  for (const floor of floors) {
    if (positive(floor.clearHeight)) out.push({ floor: floor.id, room: null, ...made('floor', floor.clearHeight, floor.clearHeight, underOf(floor, storeyOf(floor))) })
  }
  const byId = new Map(floors.map((f) => [f.id, f]))
  for (const room of plan.rooms) {
    if (!positive(room.clearHeight)) continue
    const floor = byId.get(floorOf(room))
    if (floor === undefined) continue
    out.push({ floor: floor.id, room: room.id, ...roomClearHeight(room, floor, storeyOf(floor))! })
  }
  return out
}

/** SHT-36: a room's clear height on a section, as levels from the datum. */
export interface SectionClear {
  readonly source: ClearHeight['source']
  /** The level of its top. */
  readonly level: number
  /** What it is set under, and that level. */
  readonly under: ClearUnderKind
  readonly underLevel: number
  readonly depth: number | null
}

/** The `clear` a section's room carries, on a floor standing at `base` with a storey `storeyHeight` high; nothing when none is stated. */
export function sectionClear(room: Pick<Room, 'clearHeight' | 'floorOffset'>, floor: Floor, storeyHeight: number, base: number): { clear?: SectionClear } {
  const clear = roomClearHeight(room, floor, storeyHeight)
  if (clear === null) return {}
  return { clear: { source: clear.source, level: base + clear.top, under: clear.under.kind, underLevel: base + clear.under.level, depth: clear.depth } }
}

/** SHT-36: the points a section's detail chain takes from a room's clear height: its top, and the eaves or underside it is set under. */
export function clearPoints(room: Pick<SectionRoom, 'room' | 'clear'>, floor: string): { at: number; mark: SectionChainEnd }[] {
  const clear = room.clear
  if (clear === undefined) return []
  return [
    { at: clear.level, mark: { kind: 'clear', id: room.room } },
    { at: clear.underLevel, mark: { kind: clear.under, id: floor } }
  ]
}
