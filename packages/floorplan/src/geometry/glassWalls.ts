/**
 * WRT-104: a glass wall in plan. A wall whose type is glazed (`wallGlazed`: a curtain wall, a
 * glazed partition) is drawn as glass, not as solid wall: its cut filled as a window's is, and
 * one glass line along the middle of each of its solid runs, straight or along its curve, broken
 * where a door or window stands in it. The drawing draws these lines and works out none. Where a
 * corner stops the glass short of its axis's end (against a solid wall's face, FIX-6), the line
 * stops there too, so it runs from face to face.
 *
 * Pure: no React, no Three, no DOM.
 */
import type { FloorPlan, Opening, Wall } from './plan'
import type { Vec2 } from './vec2'
import { curvePointAt, curveStationsBetween, wallCurve } from './arc'
import { wallGlazed } from './partTypes'
import type { WallEnds } from './wall'
import { wallLength, wallParts, wallPointAt } from './wall'

/**
 * The glass lines of a glazed wall, one per solid run along its middle; null for a wall that is not
 * glass. `ends` are the wall's corners as joined (`wallJoints`): an end stopped short of its axis's
 * end shortens the line by as much.
 */
export function glassLines(plan: Pick<FloorPlan, 'types'>, wall: Wall, openings: readonly Opening[], ends?: WallEnds): readonly (readonly Vec2[])[] | null {
  if (wall.virtual === true || !wallGlazed(plan, wall)) return null
  const curve = wallCurve(wall)
  const [first, last] = glassSpan(wall, ends)
  return wallParts(wall, openings)
    .map((part) => ({ ...part, from: Math.max(part.from, first), to: Math.min(part.to, last) }))
    .filter((part) => part.kind === 'solid' && part.to > part.from)
    .map((part) => (curve === null ? [wallPointAt(wall, part.from), wallPointAt(wall, part.to)] : curveStationsBetween(curve, part.from, part.to).map((s) => curvePointAt(curve, s))))
}

/**
 * FIX-6: where along a glazed wall's axis its glass runs, from its start: the whole length, less
 * what a corner takes off either end (the middle of the end as cut, where it stops short of the
 * axis's end). A corner that carries an end on past the axis adds nothing.
 */
export function glassSpan(wall: Wall, ends?: WallEnds): readonly [number, number] {
  const length = wallLength(wall)
  if (ends === undefined) return [0, length]
  const middle = (end: WallEnds['start']): number => Math.min(0, (end.left + end.right) / 2)
  return [-middle(ends.start), length + middle(ends.end)]
}
