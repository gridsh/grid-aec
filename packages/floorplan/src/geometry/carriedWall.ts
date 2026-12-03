/**
 * SHT-61: the wall a dividing line carries above it (`above` on a virtual wall): an arcade open
 * below and a clerestory wall over it, a beam's downstand, a bulkhead between two open rooms. The
 * line stays a line on the floor for the rooms, the areas and every check; the section and the 3D
 * view draw the wall over it from here.
 *
 * Its top, when the line does not state one, is what a solid wall on the line would reach: the
 * highest room either side that states its height, else its floor's height, else a solid wall's
 * default; its thickness, a solid wall's default. No figure of its own.
 */
import { WALL_DEFAULTS } from '../types/floorplan'
import { floorOf } from './floors'
import type { FloorPlan, Wall } from './plan'

/** The wall a dividing line carries: a solid wall on the same line, `height` its top, and its foot. */
export interface CarriedWall {
  /** The line as a solid wall from its floor to the top of the carried wall: its foot is `from`. */
  readonly wall: Wall
  /** Metres from the line's floor to the carried wall's underside. */
  readonly from: number
  /** Metres from the line's floor to its top. */
  readonly top: number
}

const positive = (value: number | undefined): value is number => value !== undefined && Number.isFinite(value) && value > 0

/** The top a carried wall stating none reaches, by the rooms either side and the floor (see the header). */
function workedOutTop(plan: FloorPlan, wall: Wall): number {
  const sides = plan.rooms.filter((room) => room.boundary.includes(wall.id)).map((room) => room.height)
  const stated = sides.filter(positive)
  if (stated.length > 0) return Math.max(...stated)
  const floor = (plan.floors ?? []).find((f) => f.id === floorOf(wall))
  return positive(floor?.height) ? floor.height : WALL_DEFAULTS.solid.height
}

/** The wall `wall` carries over it; null when it is no dividing line, carries none, or its top is not above its foot. */
export function carriedWall(plan: FloorPlan, wall: Wall): CarriedWall | null {
  const above = wall.above
  if (wall.virtual !== true || above === undefined || !positive(above.from)) return null
  const top = positive(above.to) ? above.to : workedOutTop(plan, wall)
  if (!(top > above.from)) return null
  const thickness = positive(above.thickness) ? above.thickness : WALL_DEFAULTS.solid.thickness
  const solid: Wall = { ...wall, thickness, height: top }
  delete solid.virtual
  delete solid.above
  return { wall: solid, from: above.from, top }
}
