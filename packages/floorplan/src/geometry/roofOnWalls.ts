/**
 * SHT-52: where the flat roof Grid lays stands when its floor states a height the walls fall short
 * of. A floor that states its height stacks its storey at it, but a roof with nothing over it has
 * nothing to hold it up there: it lies on the walls, so a kiosk with 3.0 m walls on a floor stated
 * 3.5 m has its roof at 3.0 m, not 0.5 m above them. Only where the tallest drawn wall is a storey high
 * (`storeyLowest`) and the tallest wall falls short by more than `sameFloorLevel`: a floor whose
 * walls are all lower than a storey is left to its own height, as is one that states a roof of its
 * own (its eaves are its roof's) or has a floor over any part of it or a floor beside it on its level (`envelope.ts` asks only then:
 * a step that states its height keeps it, LVL-15). `floor/wall-heights-differ` still
 * names the figures. Pure; never throws.
 */
import type { Floor, FloorPlan } from './plan'
import { tallestDrawnWall } from './elevations'
import { limit, tolerance } from './tolerances'

/** The height of Grid's flat roof over `floor`, from its floor level: `clear`, or the tallest wall when that is lower. */
export function roofOnWalls(plan: FloorPlan, floor: Floor, clear: number): number {
  if (floor.roof !== undefined || floor.height === undefined || !Number.isFinite(floor.height) || !(floor.height > 0)) return clear
  const tallest = tallestDrawnWall(plan, floor)
  if (!(tallest >= limit('storeyLowest')) || !(clear - tallest > tolerance('sameFloorLevel'))) return clear
  return tallest
}
