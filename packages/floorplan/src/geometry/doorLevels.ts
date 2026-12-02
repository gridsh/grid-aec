/**
 * VEW-117: a floor's level, and the level of the ground at each outside door.
 *
 * A plan of more than one floor names each floor's finished floor level (the top of its slab, from
 * the plan's datum) in its title, and marks every door in an outside wall with the level of the
 * ground it opens onto, where Grid knows that ground: the door states it (`ontoGround`), the site's
 * slope gives it at the door's place, or the door is the one the plan names as its front. A door
 * with no known ground is left unmarked, not guessed. A plan of one floor is titled as before.
 *
 * Pure: where each mark is, in plan metres and metres of level. Words and drawing are the callers'.
 */
import type { FloorPlan, Opening } from './plan'
import type { PlanDrawing } from './floorplan'
import { floorElevations } from './elevations'
import { planFloors } from './floors'
import { groundLevel } from './ground'
import { indexPlan } from './plan'
import { planWallSides, stretchAt } from './exposure'
import type { Vec2 } from './vec2'
import { add, scale } from './vec2'

/** The ground at one outside door. */
export interface DoorLevelMark {
  readonly opening: string
  /** The middle of the door on the face of its wall that looks outside. */
  readonly at: Vec2
  /** The way out from that face, a unit direction on the plan. */
  readonly out: Vec2
  /** The level of the ground the door opens onto, in metres from the plan's datum. */
  readonly level: number
  /** The door's floor level, in metres from the same datum. */
  readonly floorLevel: number
}

/** A floor's finished floor level in metres from the plan's datum, or null when the plan does not hold the floor. */
export function floorLevelOf(plan: FloorPlan, floor: string): number | null {
  const level = floorElevations(plan).floors.get(floor)?.floorLevel
  return level !== undefined && Number.isFinite(level) ? level : null
}

/** Whether titles give each floor's level: a plan of more than one floor. */
export function titlesNameLevels(plan: FloorPlan): boolean {
  return planFloors(plan).length > 1
}

/** The ground at each outside door of `floor` that has a known ground, in the drawing's order. */
export function doorLevelMarks(plan: FloorPlan, floor: string, drawing: PlanDrawing): DoorLevelMark[] {
  const floorLevel = floorLevelOf(plan, floor)
  if (floorLevel === null) return []
  const sides = planWallSides(indexPlan(plan))
  const ground = groundLevel(plan)
  const stated = new Map<string, Opening>(plan.openings.map((o) => [o.id, o] as const))
  const found: DoorLevelMark[] = []
  const seen = new Set<string>()
  for (const drawn of drawing.openings) {
    if (drawn.type !== 'door' || seen.has(drawn.id)) continue
    seen.add(drawn.id)
    const opening = stated.get(drawn.id)
    const wall = sides.get(drawn.wallId)
    if (opening === undefined || wall === undefined || wall.exposure !== 'exterior') continue
    const stretch = stretchAt(wall, opening.offset + opening.width / 2)
    if (stretch === null) continue
    // Outside is the face with no room on it; a stretch with rooms (or none) on both faces has no outside face.
    const out = stretch.left.length === 0 && stretch.right.length > 0 ? drawn.normal : stretch.right.length === 0 && stretch.left.length > 0 ? scale(drawn.normal, -1) : null
    if (out === null) continue
    const own = ground.doorGround(floor, opening)
    if (own === null) continue
    const middle = scale(add(drawn.from, drawn.to), 0.5)
    found.push({ opening: drawn.id, at: add(middle, scale(out, drawn.thickness / 2)), out, level: floorLevel - own.height, floorLevel })
  }
  return found
}
