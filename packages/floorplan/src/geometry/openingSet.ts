/**
 * VEW-119 (C2): where a door's or window's frame stands in the depth of its wall (`set` on the
 * opening): flush with its inside face, in its middle, flush with its outside face, or a depth in
 * metres from the outside face to the frame. Worked out here once, so the 3D model, the plan
 * drawing, the facade, the IFC and the estimate put the frame in the same place.
 *
 * The outside face is the face of the wall, at the opening's middle, with no room on it (or only
 * outdoor space, C26). On a wall with rooms on both faces, or on neither, it is the wall's right
 * face as walked from start to end, the face its normal does not point at.
 *
 * Across the wall is measured from its axis toward its left face (`openingParts`' terms). A set
 * deeper than the wall leaves room for its frame is read as `inside`, and the check says so
 * (`opening/set-too-deep`). An opening that states no set stands as it did before VEW-119.
 *
 * Pure: it reads the plan and never throws.
 */

import type { FloorPlan, Opening, Wall } from '../types/floorplan'
import type { DoorSide } from './door'
import type { PlanIndex } from './plan'
import { indexPlan } from './plan'
import { stretchAt, wallSides } from './exposure'
import { outdoorIds } from './outdoor'
import { limit, tolerance } from './tolerances'

/** Where a set opening's frame stands across its wall. */
export interface OpeningSetAt {
  /** The face of the wall that is outside. */
  readonly outside: DoorSide
  /** The frame's middle, in metres from the wall's axis toward its left face. */
  readonly centre: number
  /** The frame's depth across the wall: `frameDepth`, no deeper than the wall. */
  readonly depth: number
  /** A depth that left the frame no room: read as `inside`. */
  readonly tooDeep: boolean
}

/** A door's or window's reveals: the depth of wall outside its frame and inside it, in metres. */
export interface OpeningReveals {
  readonly outside: number
  readonly inside: number
}

/** The face of an opening's wall that is outside, at its middle. */
export function openingOutside(index: PlanIndex, opening: Opening): DoorSide {
  const sides = wallSides(index, opening.wall)
  const stretch = sides === null ? null : stretchAt(sides, opening.offset + opening.width / 2)
  if (stretch === null) return 'right'
  const outdoor = outdoorIds(index.plan)
  const indoor = (rooms: readonly string[]): number => rooms.filter((id) => !outdoor.has(id)).length
  const [left, right] = [indoor(stretch.left), indoor(stretch.right)]
  return left === 0 && right > 0 ? 'left' : 'right'
}

/** Whether an opening's set is read at all: a door or window in a wall with a thickness. */
function setRead(opening: Pick<Opening, 'type' | 'set'>, wall: Pick<Wall, 'thickness' | 'virtual'>): boolean {
  return opening.set !== undefined && opening.type !== 'opening' && wall.virtual !== true && wall.thickness > 0
}

/** Where a set opening's frame stands across its wall, or null when it states no set (or has no wall to stand in). */
export function openingSetAt(opening: Pick<Opening, 'type' | 'set'>, wall: Pick<Wall, 'thickness' | 'virtual'>, outside: DoorSide): OpeningSetAt | null {
  if (!setRead(opening, wall)) return null
  const set = opening.set!
  const depth = Math.min(limit('frameDepth'), wall.thickness)
  const room = wall.thickness - depth
  const tooDeep = typeof set === 'number' && set > room + tolerance('noLength')
  // Metres from the outside face to the frame's outer face.
  const fromOutside = set === 'outside' ? 0 : set === 'middle' ? room / 2 : set === 'inside' || tooDeep ? room : Math.min(set, room)
  const sign = outside === 'left' ? 1 : -1
  return { outside, centre: sign * (wall.thickness / 2 - fromOutside - depth / 2), depth, tooDeep }
}

/** The same, its outside face found in the plan: what the 3D model, the facade and the IFC read. */
export function planOpeningSetAt(plan: FloorPlan, opening: Opening, wall: Wall): OpeningSetAt | null {
  if (!setRead(opening, wall)) return null
  return openingSetAt(opening, wall, openingOutside(indexPlan(plan), opening))
}

/**
 * The reveals of a door or window: the depth of its wall outside its frame and inside it. A
 * window with no set has its frame in the middle; a door with none, a frame lining the whole
 * depth, so no reveal. A doorless opening, or one in a dividing line, has none.
 */
export function openingReveals(opening: Pick<Opening, 'type' | 'set'>, wall: Pick<Wall, 'thickness' | 'virtual'>, outside: DoorSide): OpeningReveals {
  if (opening.type === 'opening' || wall.virtual === true || !(wall.thickness > 0)) return { outside: 0, inside: 0 }
  const at = openingSetAt(opening, wall, outside)
  if (at === null) {
    if (opening.type === 'door') return { outside: 0, inside: 0 }
    const each = (wall.thickness - Math.min(limit('frameDepth'), wall.thickness)) / 2
    return { outside: each, inside: each }
  }
  const half = wall.thickness / 2
  const outer = outside === 'left' ? half - (at.centre + at.depth / 2) : at.centre - at.depth / 2 + half
  return { outside: Math.max(0, outer), inside: Math.max(0, wall.thickness - at.depth - outer) }
}
