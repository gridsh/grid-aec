/**
 * LVL-55: the plan's lifts as a zoning table: each car with its stops, the floors it passes and its
 * travel; the banks, cars that open onto the same landing room; floor by floor, the cars that stop
 * and pass there; and the floors with rooms that no passenger lift stops at.
 *
 * The cars are `liftCars` (`liftShafts.ts`), read from each floor's route graph as the check reads
 * it. Whether a car carries passengers is not a field of the plan: a car is a passenger lift unless
 * one of its rooms' names calls it a goods, service, freight or firefighting lift (`passengerFrom`
 * says so). Pure, and never throws.
 */

import type { FloorPlan } from './plan'
import { floorOf, planFloors, planForFloor } from './floors'
import { floorJoins } from './floorJoins'
import { floorElevations } from './elevations'
import { isOutdoor } from './outdoor'
import { floorGraph } from './rules/graph'
import type { FloorGraph } from './rules/graph'
import { drawable } from './rules/check'
import { liftCars, type LiftCar, type LiftRoomAt } from './liftShafts'

export interface LiftRow extends LiftCar {
  /** Whether it is read as a passenger lift. */
  readonly passenger: boolean
  /** `name` when a room's name says it is no passenger lift, else `assumed`. */
  readonly passengerFrom: 'name' | 'assumed'
  /** Its lowest and highest stop's floor, null when it stops nowhere. */
  readonly lowest: string | null
  readonly highest: string | null
  /** From its lowest stop's floor level to its highest's, in metres; null when it stops nowhere. */
  readonly travel: number | null
  /** The number of its bank. */
  readonly bank: number
}

export interface LiftZoningBank {
  /** Numbered from 1, by its lowest car. */
  readonly number: number
  /** Its cars, by id. */
  readonly cars: readonly string[]
  /** The floors any of its cars stops at, lowest first. */
  readonly stops: readonly string[]
  /** The floors its cars are drawn on and none stops at, lowest first. */
  readonly passes: readonly string[]
  /** The landing rooms its cars open onto, by floor. */
  readonly landings: readonly LiftRoomAt[]
  /** Whether every one of its cars is a passenger lift. */
  readonly passenger: boolean
}

/** One floor of the zoning table: the cars that stop there and the cars that pass it. */
export interface LiftFloor {
  readonly floor: string
  readonly stops: readonly string[]
  readonly passes: readonly string[]
  /** Whether a passenger lift stops here. */
  readonly reached: boolean
}

export interface PlanLifts {
  readonly cars: readonly LiftRow[]
  readonly banks: readonly LiftZoningBank[]
  /** Every floor with a room or a lift, lowest first. */
  readonly floors: readonly LiftFloor[]
  /** The floors with a room other than a lift that no passenger lift stops at, lowest first; none when the plan draws no lift. */
  readonly notReached: readonly string[]
}

/** The words in a lift room's name that say it carries no passengers. */
const NOT_PASSENGER = /\b(goods|service|freight|fire[\s-]?fight(?:ing|ers?)|firemen)\b/i

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** Each floor's route graph, read as the check reads it. */
function floorGraphs(plan: FloorPlan): Map<string, FloorGraph> {
  const graphs = new Map<string, FloorGraph>()
  for (const floor of planFloors(plan)) {
    try {
      const { storey, leftOut } = drawable(planForFloor(plan, floor.id))
      graphs.set(floor.id, floorGraph(storey, leftOut.rooms))
    } catch {
      // A floor that cannot be read has no lift stops.
    }
  }
  return graphs
}

/** The plan's lifts, banks and zoning table. */
export function liftZoning(plan: FloorPlan): PlanLifts {
  const floors = planFloors(plan)
  const order = new Map(floors.map((f, i) => [f.id, i] as const))
  const byFloor = (a: string, b: string): number => (order.get(a) ?? 0) - (order.get(b) ?? 0) || byText(a, b)
  let cars: LiftCar[] = []
  try {
    cars = liftCars(plan, floorJoins(plan).joins, floorGraphs(plan))
  } catch {
    cars = []
  }
  const levels = floorElevations(plan).floors
  const names = new Map(plan.rooms.map((room) => [`${floorOf(room)}\u0000${room.id}`, room.name] as const))

  // Banks: cars that open onto one landing room on some floor.
  const parent = cars.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)))
  const landingCar = new Map<string, number>()
  cars.forEach((car, i) => {
    for (const stop of car.stops) {
      for (const landing of stop.landings) {
        const k = `${stop.floor}\u0000${landing}`
        const other = landingCar.get(k)
        if (other === undefined) landingCar.set(k, i)
        else parent[find(i)] = find(other)
      }
    }
  })
  const bankOf = new Map<number, number>()
  cars.forEach((_, i) => {
    const root = find(i)
    if (!bankOf.has(root)) bankOf.set(root, bankOf.size + 1)
  })

  const rows: LiftRow[] = cars.map((car, i) => {
    const named = car.rooms.some((place) => NOT_PASSENGER.test(names.get(`${place.floor}\u0000${place.room}`) ?? ''))
    const lowest = car.stops[0]?.floor ?? null
    const highest = car.stops[car.stops.length - 1]?.floor ?? null
    const at = (floor: string | null): number | undefined => (floor === null ? undefined : levels.get(floor)?.floorLevel)
    const from = at(lowest)
    const to = at(highest)
    return {
      ...car,
      passenger: !named,
      passengerFrom: named ? 'name' : 'assumed',
      lowest,
      highest,
      travel: from === undefined || to === undefined ? null : to - from,
      bank: bankOf.get(find(i))!,
    }
  })

  const banks: LiftZoningBank[] = [...new Set(rows.map((r) => r.bank))].map((number) => {
    const mine = rows.filter((r) => r.bank === number)
    const stops = [...new Set(mine.flatMap((r) => r.stops.map((s) => s.floor)))].sort(byFloor)
    const drawn = new Set(mine.flatMap((r) => r.rooms.map((p) => p.floor)))
    const landings = new Map<string, LiftRoomAt>()
    for (const stop of mine.flatMap((r) => r.stops)) for (const room of stop.landings) landings.set(`${stop.floor}\u0000${room}`, { floor: stop.floor, room })
    return {
      number,
      cars: mine.map((r) => r.id),
      stops,
      passes: [...drawn].filter((f) => !stops.includes(f)).sort(byFloor),
      landings: [...landings.values()].sort((a, b) => byFloor(a.floor, b.floor) || byText(a.room, b.room)),
      passenger: mine.every((r) => r.passenger),
    }
  })

  // The zoning table, floor by floor: every floor with a room.
  const withRooms = new Set(plan.rooms.filter((room) => room.use !== 'lift' && room.void !== true && !isOutdoor(room)).map(floorOf))
  const table: LiftFloor[] = floors
    .filter((f) => withRooms.has(f.id) || rows.some((r) => r.rooms.some((p) => p.floor === f.id)))
    .map((f) => ({
      floor: f.id,
      stops: rows.filter((r) => r.stops.some((s) => s.floor === f.id)).map((r) => r.id),
      passes: rows.filter((r) => r.passes.some((p) => p.floor === f.id)).map((r) => r.id),
      reached: rows.some((r) => r.passenger && r.stops.some((s) => s.floor === f.id)),
    }))
  const notReached = rows.length === 0 ? [] : table.filter((f) => !f.reached && withRooms.has(f.floor)).map((f) => f.floor)
  return { cars: rows, banks, floors: table, notReached }
}
