/**
 * WRT-124: how much of the clear floor an item keeps in front of it is really clear, at the place
 * it was put: the walls, the other items and the doors' swings, each measured square from the
 * item's front out to the nearest of them. Placing an item against a wall or in a corner uses it
 * to say, in metres, how much room the item is short of, instead of leaving the finding to the
 * check alone.
 *
 * The clear floor is the rectangle `itemClearanceZones` gives, as wide as the item and as deep as
 * its clearance. It only grows with its depth, so the depth it can have before something stands in
 * it is found by halving, to the micrometre.
 *
 * Pure: a plan and an item in, the shortfall out.
 */
import type { FloorPlan, Item } from '../types/floorplan'
import type { Vec2 } from './vec2'
import { floorOf } from './floors'
import { planForFloor } from './floors'
import { indexPlan, openingsOf } from './plan'
import { buildFloorPlan } from './floorplan'
import { doorSweeps } from './door'
import { isInsetKind, liesUnderfoot } from './itemKinds'
import { convexPenetration, itemClearanceZones, itemPieces, isRaised } from './items'
import { tolerance } from './tolerances'
import { wallPlanSlices } from './wall'

/** What keeps an item's front clear floor from being all clear: how deep it is clear, and what is in the rest. */
export interface ClearFloorShort {
  /** The clear floor the item keeps in front of it, in metres. */
  readonly asked: number
  /** How much of it is clear, from the item's front out, in metres. */
  readonly clear: number
  /** What asked less what is clear, to the millimetre. */
  readonly short: number
  /** The room needed from the wall behind the item to the far edge of its clear floor: its depth and its clearance. */
  readonly needed: number
  /** The ids of the walls, items and doors that stand in the whole of it. */
  readonly walls: readonly string[]
  readonly items: readonly string[]
  readonly doors: readonly string[]
}

/** Below this a shape only touches the zone: nothing stands in it. */
const touch = (): number => tolerance('sameFace')

const mm = (v: number): number => Math.round(v * 1000) / 1000 + 0

/** One door's sweep as convex polygons: a quarter disc as a fan of 2° chords, a strip as it is. */
function sweepShapes(swing: readonly { readonly shape: 'arc'; readonly swing: { readonly arc: { readonly center: Vec2; readonly radius: number; readonly from: number; readonly to: number } } }[]): Vec2[][] {
  return swing.map(({ swing: { arc } }) => {
    const turn = Math.atan2(Math.sin(arc.to - arc.from), Math.cos(arc.to - arc.from))
    const steps = Math.max(1, Math.ceil(Math.abs(turn) / ((2 * Math.PI) / 180)))
    const points: Vec2[] = [arc.center]
    for (let i = 0; i <= steps; i++) {
      const angle = arc.from + (turn * i) / steps
      points.push({ x: arc.center.x + Math.cos(angle) * arc.radius, y: arc.center.y + Math.sin(angle) * arc.radius })
    }
    return points
  })
}

/**
 * How much of an item's clear floor in front is clear where it stands, or null when it keeps none
 * or all of it is clear. `item` need not be in `plan`; what is of the plan, apart from an item
 * with the same id, is what stands in its way. A wall, another item that stands on the floor, or a
 * door's swing on the item's floor counts; a rug, a thing hung above the cut and a sink set into
 * a worktop do not, as the check does not count them.
 */
export function clearFloorShort(plan: FloorPlan, item: Item): ClearFloorShort | null {
  const asked = item.clearance
  if (asked === undefined || !(asked > 0)) return null
  const floor = floorOf(item)
  const zoneAt = (depth: number): Vec2[] | null => {
    const front = itemClearanceZones({ ...item, clearance: depth, clearSides: undefined }).find((z) => z.side === 'front')
    return front === undefined ? null : front.zone
  }
  const index = indexPlan(plan)
  const walls: { id: string; slices: Vec2[][] }[] = []
  for (const wall of plan.walls) {
    if (wall.virtual === true || floorOf(wall) !== floor) continue
    try {
      const slices = wallPlanSlices(wall, openingsOf(index, wall.id))
      if (slices.length > 0) walls.push({ id: wall.id, slices })
    } catch {
      // A wall that cannot be built is reported by its own checks.
    }
  }
  const others = (plan.items ?? [])
    .filter((o) => o.id !== item.id && floorOf(o) === floor && !liesUnderfoot(o.kind) && !isRaised(o) && !isInsetKind(o.kind))
    .map((o) => ({ id: o.id, pieces: itemPieces(o) }))
  const doors: { id: string; shapes: Vec2[][] }[] = []
  if (plan.openings.some((o) => o.type === 'door')) {
    try {
      const drawing = buildFloorPlan(planForFloor(plan, floor))
      for (const drawn of drawing.openings) {
        const opening = plan.openings.find((o) => o.id === drawn.id)
        if (opening === undefined || opening.type !== 'door' || (opening as { phase?: string }).phase === 'demolished') continue
        const sweeps = doorSweeps(drawn, opening)
        if (sweeps === null || sweeps.length === 0) continue
        const arcs = sweeps.filter((s): s is Extract<typeof s, { shape: 'arc' }> => s.shape === 'arc')
        const strips = sweeps.filter((s): s is Extract<typeof s, { shape: 'strip' }> => s.shape === 'strip').map((s) => [...s.polygon])
        doors.push({ id: drawn.id, shapes: [...sweepShapes(arcs), ...strips] })
      }
    } catch {
      // A floor that cannot be drawn has no swings to measure.
    }
  }
  const standing = (zone: readonly Vec2[]): { walls: string[]; items: string[]; doors: string[] } => ({
    walls: walls.filter((w) => w.slices.some((slice) => convexPenetration(zone, slice) > touch())).map((w) => w.id),
    items: others.filter((o) => o.pieces.some((piece) => convexPenetration(zone, piece) > touch())).map((o) => o.id),
    doors: doors.filter((d) => d.shapes.some((shape) => convexPenetration(zone, shape) > touch())).map((d) => d.id),
  })
  const whole = zoneAt(asked)
  if (whole === null) return null
  const all = standing(whole)
  if (all.walls.length + all.items.length + all.doors.length === 0) return null
  const blocked = (depth: number): boolean => {
    const zone = zoneAt(depth)
    if (zone === null) return false
    const hit = standing(zone)
    return hit.walls.length + hit.items.length + hit.doors.length > 0
  }
  let lo = 0
  let hi = asked
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (blocked(mid)) hi = mid
    else lo = mid
  }
  const short = mm(asked - lo)
  if (!(short > tolerance('itemOverlap'))) return null
  return { asked, clear: mm(lo), short, needed: mm(item.size[1] + asked), ...all }
}
