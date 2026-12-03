/**
 * A floor inside the roof of the floor below it, read as a loft under that roof (LVL-56).
 *
 * A floor states its roof (`Floor.roof`, LVL-6) as planes above its own level. A floor written
 * over it whose level lies inside that roof (above the lower floor's level and under its ridge) is
 * the room in the roof, a loft: a cabin's sleeping loft inside its gable. Without this reading it
 * stood out of the gable as a storey of its own, its walls at their full height and Grid's flat roof
 * on them, and the gable had a hole where the loft stood.
 *
 * Only a floor that states its `elevation` is asked about, and only when the middle of the box
 * round its walls lies under the roof: a floor Grid stacks stands on the storey below, over its
 * roof, as a first floor over a lean-to does (the lean-to meets it at an abutment).
 *
 * Here such a floor is read as a loft under the roof below (`loftUnderRoof`) when it states no roof
 * of its own and every solid wall of it stands under that roof (inside its eaves, and inside what it
 * covers when it states `over`). Its roof shape (`floorRoofShape`) is then the roof below, lowered
 * by the step between the two floors' levels, so its walls and ceilings are cut to that roof as the
 * lower floor's are, and the sections, the 3D view, the headroom and the exports read them so. The
 * roof below covers the loft (`planEnvelope` does not take the loft's outline off it), and no roof
 * of its own is laid over the loft. Its rooflights, dormers, overhang and parts stay the lower
 * floor's: the loft's copy has the planes alone, with the dormers that raise the underside.
 *
 * Otherwise (the floor states a roof of its own, or a wall of it stands past the roof's eaves) it
 * is said why, with the ridge (`floor/in-roof-below`), and the floor stands as before.
 *
 * The levels are worked out from the floors under the floor asked about alone, as
 * `floorElevations` stacks them, so reading a loft never reads its own height. Only a sloped
 * roof is read: a level at or over a flat roof's underside is on top of it. Pure, and never throws.
 */

import type { Floor, FloorPlan, Roof, Wall } from './plan'
import type { Issue } from './validate'
import { floorRoofShape, type DormerPlace, type RoofPlane, type RoofShapeOverFloor } from './roofs'
import { floorOf, planFloors, wallsOnFloor, wholePlan } from './floors'
import { SLAB_THICKNESS, stackBuildings, tallestDrawnWall } from './elevations'
import { buildingOfFloor } from './buildings'
import { inPieces, ringOf } from './polygons'
import { tolerance, tolerancesAsStated } from './tolerances'
import { inRoofFrame } from '../types/roofFrame'
import { metresText } from './rounding'
import { english, name, num, said, type Value } from '../messages/say'
import { withSaid } from './issueWords'
import type { Vec2 } from './vec2'

/** The roof of a lower floor that a floor's level lies inside, and the two levels. */
interface InRoof {
  /** The floor whose roof it is. */
  readonly under: Floor
  /** That roof, as planes above the lower floor's level. */
  readonly shape: RoofShapeOverFloor
  /** The two floors' floor levels, m from the ground floor's level. */
  readonly lowerLevel: number
  readonly level: number
}

/** LVL-56: a floor read as a loft under the roof of a floor below it. */
export interface LoftReading {
  readonly kind: 'loft'
  readonly floor: string
  /** The floor whose roof the loft is under. */
  readonly under: string
  /** How far the loft's level stands over that floor's, m. */
  readonly step: number
  /** The roof below, lowered by `step`: as planes above the loft's own level. */
  readonly shape: RoofShapeOverFloor
}

/** LVL-56: a floor inside the roof of a floor below it that is not read as a loft, and why. */
export interface LoftRefused {
  readonly kind: 'refused'
  readonly floor: string
  readonly under: string
  /** It states a roof of its own, or a wall of it stands past the roof below (its id and a point). */
  readonly why: { readonly kind: 'own-roof' } | { readonly kind: 'past-roof'; readonly wall: string; readonly at: Vec2 }
  /** The two levels and the roof's eaves and ridge, m from the ground floor's level. */
  readonly level: number
  readonly lowerLevel: number
  readonly eaves: number
  readonly ridge: number
}

const levelOf = (floor: Floor): number => (Number.isFinite(floor.level) ? floor.level : 0)

/** Each whole plan's readings by floor, worked out once while the tolerances are as stated. */
const readings = new WeakMap<FloorPlan, Map<string, LoftReading | LoftRefused | null>>()
/** Each whole plan's tallest drawn wall by floor, so a stack of lofts reads each floor once. */
const tallest = new WeakMap<FloorPlan, Map<string, number>>()

/**
 * LVL-56: how a floor stands in the roof of a floor below it: read as a loft under it, refused
 * with why, or null when its level lies inside no sloped roof below it. A floor's slice reads its
 * whole plan, since the roof is another floor's.
 */
export function loftUnderRoof(stated: FloorPlan, floorId: string): LoftReading | LoftRefused | null {
  try {
    // A slice keeps the whole floor list: a floor with no sloped roof under it never reads the whole plan (MSG-38).
    const asked = (stated.floors ?? []).find((f) => f.id === floorId)
    if (asked === undefined || asked.elevation === undefined || !(stated.floors ?? []).some((f) => f.id !== floorId && f.roof !== undefined && f.roof.shape !== 'flat' && levelOf(f) < levelOf(asked))) return null
    const plan = wholePlan(stated).whole
    const kept = tolerancesAsStated()
    let byFloor = kept ? readings.get(plan) : undefined
    if (byFloor?.has(floorId)) return byFloor.get(floorId)!
    const found = readingOf(plan, floorId)
    if (kept) {
      if (byFloor === undefined) {
        byFloor = new Map()
        readings.set(plan, byFloor)
      }
      byFloor.set(floorId, found)
    }
    return found
  } catch {
    return null
  }
}

/** LVL-56: the loft reading alone: the floor read as a loft under the roof below, else null. */
export function loftOf(plan: FloorPlan, floorId: string): LoftReading | null {
  const found = loftUnderRoof(plan, floorId)
  return found?.kind === 'loft' ? found : null
}

/** LVL-56: whether `upper` is read as a loft under the roof of `lower`. */
export function isLoftOver(plan: FloorPlan, upper: string, lower: string): boolean {
  return loftOf(plan, upper)?.under === lower
}

function readingOf(plan: FloorPlan, floorId: string): LoftReading | LoftRefused | null {
  const inRoof = roofAround(plan, floorId)
  if (inRoof === null) return null
  const { under, shape, lowerLevel, level } = inRoof
  const floor = planFloors(plan).find((f) => f.id === floorId)!
  const refused = (why: LoftRefused['why']): LoftRefused => ({
    kind: 'refused',
    floor: floorId,
    under: under.id,
    why,
    level,
    lowerLevel,
    eaves: lowerLevel + shape.roof.eaves,
    ridge: lowerLevel + shape.top
  })
  if (floor.roof !== undefined) return refused({ kind: 'own-roof' })
  const past = wallPastRoof(wallsOnFloor(plan, floorId), shape)
  if (past !== null) return refused({ kind: 'past-roof', ...past })
  const step = level - lowerLevel
  return { kind: 'loft', floor: floorId, under: under.id, step, shape: lowered(shape, floorId, step) }
}

/**
 * The sloped roof of a floor below that the floor's level lies inside, the nearest of them: a
 * floor of its building, at a lower `level`, whose level is lower by more than `sameFloorLevel`
 * and whose ridge is higher by more than that, with a wall of the floor over the roof's rectangle.
 * Null when there is none, or the floor states it has more of the building above or below it.
 */
function roofAround(plan: FloorPlan, floorId: string): InRoof | null {
  const floors = planFloors(plan)
  const floor = floors.find((f) => f.id === floorId)
  // Only a floor that states its elevation is set inside a roof on purpose: one Grid stacks stands
  // on the storey below, over its roof (a first floor over a lean-to keeps the lean-to's abutment).
  if (floor === undefined || floor.elevation === undefined || levelOf(floor) <= 0 || (floor.below !== undefined && floor.below !== 'outside')) return null
  const building = buildingsByFloor(plan)
  const mine = building.get(floorId) ?? ''
  const roofed = floors.filter(
    (f) =>
      f.id !== floorId &&
      levelOf(f) < levelOf(floor) &&
      (building.get(f.id) ?? '') === mine &&
      f.roof !== undefined &&
      f.roof.shape !== 'flat' &&
      (f.above === undefined || f.above === 'outside')
  )
  if (roofed.length === 0) return null
  const walls = wallsOnFloor(plan, floorId).filter((w) => w.virtual !== true)
  if (walls.length === 0) return null
  // The middle of the box round its walls: a floor beside the roof, over what it does not cover, is no loft in it.
  const xs = walls.flatMap((w) => [w.start[0], w.end[0]])
  const ys = walls.flatMap((w) => [w.start[1], w.end[1]])
  const middle = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
  const levels = levelsUnder(plan, floor, floors)
  const level = levels.get(floorId)
  if (level === undefined || !Number.isFinite(level)) return null
  const same = tolerance('sameFloorLevel')
  let best: InRoof | null = null
  for (const under of roofed) {
    const lowerLevel = levels.get(under.id)
    if (lowerLevel === undefined || !Number.isFinite(lowerLevel) || !(level > lowerLevel + same)) continue
    const shape = floorRoofShape(plan, under.id)
    if (shape === null || shape.planes.length === 0 || !(lowerLevel + shape.top > level + same)) continue
    if (!underRoof(shape, middle, 0)) continue
    if (best === null || lowerLevel > best.lowerLevel) best = { under, shape, lowerLevel, level }
  }
  return best
}

/**
 * The floor levels of the floors under `floor` (by `level`) and of `floor` itself, stacked as
 * `floorElevations` stacks them: `floor` stands where they put it whatever its own walls are, so
 * its height is never read here.
 */
function levelsUnder(plan: FloorPlan, floor: Floor, floors: readonly Floor[]): Map<string, number> {
  const below = floors.filter((f) => levelOf(f) < levelOf(floor))
  const entries = [...below.map((f) => ({ floor: f, tallest: tallestOf(plan, f) })), { floor, tallest: 0 }]
  const stacked = stackBuildings(plan, entries, SLAB_THICKNESS)
  return new Map([...stacked].map(([id, storey]) => [id, storey.floorLevel] as const))
}

function tallestOf(plan: FloorPlan, floor: Floor): number {
  const kept = tolerancesAsStated()
  let byFloor = kept ? tallest.get(plan) : undefined
  if (byFloor?.has(floor.id)) return byFloor.get(floor.id)!
  const found = tallestDrawnWall(plan, floor)
  if (kept) {
    if (byFloor === undefined) {
      byFloor = new Map()
      tallest.set(plan, byFloor)
    }
    byFloor.set(floor.id, found)
  }
  return found
}

/**
 * The first solid wall of the floor with an end outside the roof below (its rectangle, its eaves
 * rings when they close, or what it covers when it states `over`), give or take the wall's half
 * thickness and `gap`; null when every wall stands under it.
 */
function wallPastRoof(walls: readonly Wall[], shape: RoofShapeOverFloor): { wall: string; at: Vec2 } | null {
  for (const wall of walls) {
    if (wall.virtual === true) continue
    const slack = tolerance('gap') + (Number.isFinite(wall.thickness) ? wall.thickness / 2 : 0)
    for (const [x, y] of [wall.start, wall.end]) {
      const p = { x, y }
      if (!underRoof(shape, p, slack)) return { wall: wall.id, at: p }
    }
  }
  return null
}

function underRoof(shape: RoofShapeOverFloor, p: Vec2, slack: number): boolean {
  if (!inRoofFrame(shape.frame, p, slack)) return false
  const near = (pieces: Parameters<typeof inPieces>[0]): boolean => inPieces(pieces, p) || nearRings(pieces.flatMap((polygon) => polygon), p, slack)
  if (shape.eavesRings.length > 0 && !near(shape.eavesRings.map((ring) => [ringOf(ring)]))) return false
  return shape.cover === null || near(shape.cover)
}

/** Whether a point lies within `slack` of an edge of any of the rings. */
function nearRings(rings: readonly (readonly (readonly [number, number])[])[], p: Vec2, slack: number): boolean {
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i]!
      const [bx, by] = ring[(i + 1) % ring.length]!
      const [dx, dy] = [bx - ax, by - ay]
      const along = dx * dx + dy * dy
      const t = along > 0 ? Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / along)) : 0
      if (Math.hypot(p.x - ax - t * dx, p.y - ay - t * dy) <= slack) return true
    }
  }
  return false
}

/** The roof below as the loft reads it: every height lowered by `step`, with the planes and dormers alone. */
function lowered(shape: RoofShapeOverFloor, floor: string, step: number): RoofShapeOverFloor {
  const down = (plane: RoofPlane): RoofPlane => ({ ...plane, z0: plane.z0 - step })
  const { rooflights: _rooflights, dormers: _dormers, overhang: _overhang, parts: _parts, ...planes } = shape.roof
  void [_rooflights, _dormers, _overhang, _parts]
  const roof: Roof = { ...planes, eaves: shape.roof.eaves - step, ...(shape.roof.ridge === undefined ? {} : { ridge: shape.roof.ridge - step }) }
  return {
    ...shape,
    floor,
    roof,
    planes: shape.planes.map(down),
    top: shape.top - step,
    dormers: shape.dormers.map((d): DormerPlace => ({ ...d, plane: down(d.plane), planes: d.planes.map(down), top: d.top - step })),
    wings: shape.wings.map((wing) => ({ ...wing, planes: wing.planes.map(down) }))
  }
}

function buildingsByFloor(plan: FloorPlan): ReadonlyMap<string, string> {
  if ((plan.buildings ?? []).length === 0) return new Map()
  try {
    return buildingOfFloor(plan)
  } catch {
    return new Map()
  }
}

/**
 * LVL-56: what the check says of the floors standing inside the roof of a floor below them: each
 * read as a loft under it (`floor/loft-in-roof`), and each that is not, with why and the ridge
 * (`floor/in-roof-below`). Whole plans only.
 */
export function loftIssues(plan: FloorPlan): Issue[] {
  const issues: Issue[] = []
  let floors: Floor[]
  try {
    floors = planFloors(plan)
  } catch {
    return []
  }
  if (!floors.some((f) => f.roof !== undefined && f.roof.shape !== 'flat')) return []
  const at = (value: number): Value => num(metresText(value))
  const byId = new Map(floors.map((f) => [f.id, f] as const))
  for (const floor of floors) {
    if (!plan.walls.some((w) => floorOf(w) === floor.id)) continue
    const found = loftUnderRoof(plan, floor.id)
    if (found === null) continue
    const under = byId.get(found.under)!
    const values = { floor: name(floor.name || floor.id), under: name(under.name || under.id), shape: under.roof!.shape }
    if (found.kind === 'loft') {
      const sentence = said('issue.floor/loft-in-roof', {
        ...values,
        step: at(found.step),
        eaves: at(found.shape.roof.eaves),
        ridge: at(found.shape.top)
      })
      issues.push(withSaid({ entity: 'floor', id: floor.id, code: 'floor/loft-in-roof', severity: 'warning', message: english(sentence) }, sentence))
      continue
    }
    const why =
      found.why.kind === 'own-roof'
        ? said('issue.part.inRoofBelow.ownRoof', { roof: floor.roof!.shape })
        : said('issue.part.inRoofBelow.past', { wall: name(found.why.wall), x: at(found.why.at.x), y: at(found.why.at.y) })
    const sentence = said('issue.floor/in-roof-below', {
      ...values,
      level: at(found.level),
      eaves: at(found.eaves),
      ridge: at(found.ridge),
      why
    })
    issues.push(withSaid({ entity: 'floor', id: floor.id, code: 'floor/in-roof-below', severity: 'warning', message: english(sentence) }, sentence))
  }
  return issues
}
