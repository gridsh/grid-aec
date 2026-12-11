/**
 * VEW-104: what the work does to the openings and the rooms, as the drawing shows it.
 *
 * A new opening made through a wall that stands before the work takes a stretch of that wall out:
 * the stretch is drawn and written as to be demolished, and the opening marked new. A new opening
 * in a new wall takes nothing out, and its wall's own phase already says it is new. A room to be
 * demolished whose floor no room stands on after the work (a shed taken down) is named where it
 * stood; rooms knocked into one are not, since the room they become stands on their floor.
 *
 * Read from a drawing, so every picture of it answers the same. A drawing of a plan with no
 * phases has neither. Pure.
 */
import type { PlanDrawing, PlanOpening, PlanRoom } from './floorplan'
import { pointInPolygon } from './innerPoint'

/** Whether this opening is new and its wall stands before the work: it takes a stretch of the wall out. */
export function openingCutsWall(opening: Pick<PlanOpening, 'phase' | 'wallId'>, drawing: Pick<PlanDrawing, 'walls'>): boolean {
  if (opening.phase !== 'new') return false
  const host = drawing.walls.find((wall) => wall.id === opening.wallId)
  return host !== undefined && host.phase === 'existing' && !host.virtual
}

/** The openings that take a stretch of a wall standing before the work out, in the drawing's order. */
export function wallCuts(drawing: Pick<PlanDrawing, 'walls' | 'openings'>): PlanOpening[] {
  return drawing.openings.filter((opening) => openingCutsWall(opening, drawing))
}

/**
 * The rooms to be demolished that no room stands on after the work, in the drawing's order: no
 * room after the work holds the demolished room's label point, nor has its own label point inside
 * the demolished room (a label point may fall in a new wall, between the rooms it parts).
 */
export function clearedRooms(drawing: Pick<PlanDrawing, 'rooms' | 'demolishedRooms'>): PlanRoom[] {
  const covered = (gone: PlanRoom): boolean => drawing.rooms.some((room) => pointInPolygon(gone.labelAt, room.polygon, room.holes) || pointInPolygon(room.labelAt, gone.polygon, gone.holes))
  return (drawing.demolishedRooms ?? []).filter((gone) => !covered(gone))
}
