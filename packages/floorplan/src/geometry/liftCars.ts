/**
 * LVL-41: the plan's lifts and their cars.
 *
 * A lift is drawn as a room used as a `lift` on every floor it serves (LVL-3), and the rooms of one
 * shaft are the ones `floorJoins` joins floor to floor. A shaft here is every room so joined,
 * lowest floor first; a lift room joined to none is a shaft of its own.
 *
 * Its car is what the person states on its rooms (`liftCar`): any room of the shaft may state it.
 * When two rooms state different cars, the shaft's car is the least of each figure (width, depth,
 * car door, landing door), and `differs` says so, so no measure is ever larger than a room states.
 *
 * Pure, and never throws.
 */

import type { FloorPlan } from './plan'
import { floorOf, planFloors } from './floors'
import type { FloorJoin } from './floorJoins'
import type { LiftCar } from '../types/floorplan'

/** One room of a shaft: its floor and id (an id may repeat from floor to floor). */
export interface LiftRoom {
  readonly floor: string
  readonly room: string
}

export interface LiftShaft {
  /** Its rooms, lowest floor first. */
  readonly rooms: readonly LiftRoom[]
  /** The car its rooms state; null when none does. */
  readonly car: LiftCar | null
  /** True when two of its rooms state different cars: `car` is then the least of each. */
  readonly differs: boolean
}

const key = (r: LiftRoom): string => `${r.floor}|${r.room}`

const sameCar = (a: LiftCar, b: LiftCar): boolean =>
  a.width === b.width && a.depth === b.depth && a.door === b.door && a.landingDoor === b.landingDoor

const lesser = (a: number | undefined, b: number | undefined): number | undefined =>
  a === undefined ? b : b === undefined ? a : Math.min(a, b)

function leastCar(cars: readonly LiftCar[]): LiftCar {
  return cars.reduce((a, b) => {
    const door = lesser(a.door, b.door)
    const landingDoor = lesser(a.landingDoor, b.landingDoor)
    return {
      width: Math.min(a.width, b.width),
      depth: Math.min(a.depth, b.depth),
      ...(door === undefined ? {} : { door }),
      ...(landingDoor === undefined ? {} : { landingDoor }),
    }
  })
}

/** The plan's lift shafts, from its rooms used as a lift and the joins between floors (`floorJoins(plan).joins`). */
export function planLifts(plan: FloorPlan, joins: readonly FloorJoin[]): LiftShaft[] {
  const order = new Map(planFloors(plan).map((f, i) => [f.id, { level: Number.isFinite(f.level) ? f.level : 0, i }] as const))
  const lifts = plan.rooms.filter((r) => r.use === 'lift').map((r) => ({ floor: floorOf(r), room: r.id, car: r.liftCar }))
  const parent = new Map(lifts.map((l) => [key(l), key(l)] as const))
  const find = (k: string): string => {
    let at = k
    while (parent.get(at) !== at) at = parent.get(at)!
    return at
  }
  for (const j of joins) {
    if (j.kind !== 'lift') continue
    const a = find(key(j.lower))
    const b = find(key(j.upper))
    if (parent.has(a) && parent.has(b) && a !== b) parent.set(b, a)
  }
  const groups = new Map<string, typeof lifts>()
  for (const l of lifts) {
    const root = find(key(l))
    groups.set(root, [...(groups.get(root) ?? []), l])
  }
  const rank = (r: LiftRoom): number => order.get(r.floor)?.level ?? 0
  const index = (r: LiftRoom): number => order.get(r.floor)?.i ?? 0
  const shafts = [...groups.values()].map((group) => {
    const rooms = [...group].sort((a, b) => rank(a) - rank(b) || index(a) - index(b) || (a.room < b.room ? -1 : a.room > b.room ? 1 : 0))
    const cars = rooms.flatMap((r) => (r.car === undefined ? [] : [r.car]))
    const differs = cars.some((c) => !sameCar(c, cars[0]!))
    return { rooms: rooms.map((r) => ({ floor: r.floor, room: r.room })), car: cars.length === 0 ? null : differs ? leastCar(cars) : cars[0]!, differs }
  })
  return shafts.sort((a, b) => rank(a.rooms[0]!) - rank(b.rooms[0]!) || (key(a.rooms[0]!) < key(b.rooms[0]!) ? -1 : 1))
}

/** The shaft a lift room belongs to, by its floor and id; undefined for a room that is no lift. */
export function liftShaftOf(shafts: readonly LiftShaft[], room: LiftRoom): LiftShaft | undefined {
  return shafts.find((s) => s.rooms.some((r) => r.floor === room.floor && r.room === room.room))
}
