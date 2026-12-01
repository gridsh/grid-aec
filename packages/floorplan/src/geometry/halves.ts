/**
 * Split half-decks (LVL-42): which floors a floor stands over.
 *
 * A building of staggered half-decks (a split-level car park, a split-level house) is drawn as half
 * floors: each half a floor of its own, a half level up from the other. In `level` order the floor
 * next below a half is the other half, beside it, not the half under it. Here a floor is set over
 * the floors at the nearest lower level that lie under it, skipping a level that holds only the
 * other half, so each half is read with the same half below: its stair rooms and lift shafts are
 * lined up with those under it (`floorJoins`), and a wall or a column that rises `through` floors
 * stands on the halves it serves, not the other half (`wallFloorIds`).
 *
 * A floor's footprint is the box round the centre lines of its own walls (its curved walls round
 * their curve) and its stated outline: never the walls that rise through it from a floor below, so
 * this reads none of what it decides. Two floors lie one over the other when their boxes overlap,
 * each way, by more than `stackShift` and the thickest wall of either floor: the two halves of a
 * split level meet at the wall between them (each drawn with its own copy of it), and neither is
 * under the other, as LVL-11 reads their outlines. Boxes, not outlines, so two halves that
 * interlock as an L are read as one over the other, as every floor was before. A floor with no
 * footprint (no wall of its own and no outline) is taken to lie over, and under, every floor.
 *
 * Pure, and never throws on a plan the schema reads. Worked out once per plan.
 */

import type { Floor, FloorPlan } from './plan'
import { floorOf, planFloors } from './floors'
import { tolerance } from './tolerances'
import { wallPath } from './wall'
import { curveFault } from './arc'

/** A floor's footprint: the box round its own walls' centre lines and its outline, and its thickest wall. */
interface Footprint {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
  readonly thickest: number
}

interface Halves {
  readonly floors: readonly Floor[]
  readonly footprints: ReadonlyMap<string, Footprint>
  readonly under: Map<string, readonly string[]>
  readonly over: Map<string, boolean>
}

const levelOf = (floor: Floor): number => (Number.isFinite(floor.level) ? floor.level : 0)

const cache = new WeakMap<FloorPlan, Halves>()

function halvesOf(plan: FloorPlan): Halves {
  let found = cache.get(plan)
  if (found === undefined) {
    found = { floors: planFloors(plan), footprints: footprints(plan), under: new Map(), over: new Map() }
    cache.set(plan, found)
  }
  return found
}

/** Each floor's footprint, from its own walls and its stated outline; a floor with neither has none. */
function footprints(plan: FloorPlan): Map<string, Footprint> {
  const points = new Map<string, { xs: number[]; ys: number[]; thickest: number }>()
  const at = (floor: string) => {
    let entry = points.get(floor)
    if (entry === undefined) {
      entry = { xs: [], ys: [], thickest: 0 }
      points.set(floor, entry)
    }
    return entry
  }
  for (const wall of plan.walls) {
    const entry = at(floorOf(wall))
    const path = wall.arc !== undefined && curveFault(wall) === null ? wallPath(wall) : [{ x: wall.start[0], y: wall.start[1] }, { x: wall.end[0], y: wall.end[1] }]
    for (const p of path) {
      entry.xs.push(p.x)
      entry.ys.push(p.y)
    }
    if (wall.virtual !== true && Number.isFinite(wall.thickness)) entry.thickest = Math.max(entry.thickest, wall.thickness)
  }
  for (const floor of plan.floors ?? []) {
    for (const [x, y] of floor.outline ?? []) {
      const entry = at(floor.id)
      entry.xs.push(x)
      entry.ys.push(y)
    }
  }
  const boxes = new Map<string, Footprint>()
  for (const [floor, { xs, ys, thickest }] of points) {
    const finite = xs.every(Number.isFinite) && ys.every(Number.isFinite)
    if (xs.length === 0 || !finite) continue
    boxes.set(floor, { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), thickest })
  }
  return boxes
}

/** Whether two footprints lie one over the other: they overlap, each way, by more than a wall they share. */
function lieOver(a: Footprint | undefined, b: Footprint | undefined): boolean {
  if (a === undefined || b === undefined) return true
  const shared = tolerance('stackShift') + Math.max(a.thickest, b.thickest)
  const across = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)
  const along = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)
  return across > shared && along > shared
}

/**
 * The floors a floor stands over: those at the nearest lower level (by `level`) that lie under
 * it, in the plan's order of floors. A level whose floors all stand beside it (the other half of a
 * split level) is passed over. None when no lower floor lies under it: the lowest floor, or the
 * lower half of a split level, a half level up beside the floor it steps from.
 */
export function floorsUnder(plan: FloorPlan, floorId: string): readonly string[] {
  const halves = halvesOf(plan)
  const known = halves.under.get(floorId)
  if (known !== undefined) return known
  const floor = halves.floors.find((f) => f.id === floorId)
  let found: readonly string[] = []
  if (floor !== undefined) {
    const here = levelOf(floor)
    const mine = halves.footprints.get(floorId)
    const levels = [...new Set(halves.floors.map(levelOf).filter((level) => level < here))].sort((a, b) => b - a)
    for (const level of levels) {
      const under = halves.floors.filter((f) => levelOf(f) === level && lieOver(mine, halves.footprints.get(f.id)))
      if (under.length === 0) continue
      found = under.map((f) => f.id)
      break
    }
  }
  halves.under.set(floorId, found)
  return found
}

/**
 * Whether a floor stands over `base`, floor under floor (`floorsUnder`, followed down): a floor of
 * the same half as `base`, or one over both halves of it. A floor stands over itself.
 */
export function standsOverFloor(plan: FloorPlan, floorId: string, base: string): boolean {
  if (floorId === base) return true
  const halves = halvesOf(plan)
  const key = `${floorId}\u0000${base}`
  const known = halves.over.get(key)
  if (known !== undefined) return known
  const result = floorsUnder(plan, floorId).some((under) => standsOverFloor(plan, under, base))
  halves.over.set(key, result)
  return result
}
