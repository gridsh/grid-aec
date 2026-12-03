/**
 * LVL-55: the lift cars of a plan, each a shaft drawn as a room used as a lift on every floor it
 * runs through (LVL-3), and the floors it stops at and passes.
 *
 * A car is the lift rooms `floorJoins` joins floor over floor, as one shaft. On a floor whose lift
 * room has a way through (a door, a doorless opening, an open side, a door blocked or locked: any
 * way the route graph knows of), the car stops; on a floor whose lift room has none, it passes. A
 * car with a stop somewhere passes its other floors without a door: that is no room without a
 * door, and the check reads it so (`passingLiftRooms`). A car with no stop anywhere is a shaft
 * nobody can reach, and stays said.
 *
 * Pure, and never throws. The check reads this with the route graphs it has already worked out;
 * `liftZoning` (`liftZoning.ts`) works them out for a reader.
 */

import type { FloorPlan } from './plan'
import { floorOf, planFloors } from './floors'
import type { FloorJoin } from './floorJoins'
import type { FloorGraph } from './rules/graph'

/** A lift room on one floor. */
export interface LiftRoomAt {
  readonly floor: string
  readonly room: string
}

/** A floor a car stops at: its room there, the rooms it opens onto and the openings it opens by. */
export interface LiftStop extends LiftRoomAt {
  /** The rooms on the other side of its ways through, by id: its landings. */
  readonly landings: readonly string[]
  /** Its ways through, by id: doors, doorless openings and open sides. */
  readonly openings: readonly string[]
}

export interface LiftCar {
  /** The id of its lowest room; its lowest room's floor and id, as `floor/room`, when two cars would share one. */
  readonly id: string
  /** The name its rooms give most often, else its id. */
  readonly name: string
  /** Every room of the shaft, lowest floor first. */
  readonly rooms: readonly LiftRoomAt[]
  /** The floors it stops at, lowest first. */
  readonly stops: readonly LiftStop[]
  /** The floors its shaft is drawn on with no way into it, lowest first. */
  readonly passes: readonly LiftRoomAt[]
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
const key = (floor: string, room: string): string => `${floor}\u0000${room}`

/** Each room's ways through on one floor's route graph, and the rooms beyond them. */
function waysOf(graph: FloorGraph): Map<string, { landings: Set<string>; openings: Set<string> }> {
  const ways = new Map<string, { landings: Set<string>; openings: Set<string> }>()
  const add = (room: string, opening: string, other?: string): void => {
    let found = ways.get(room)
    if (found === undefined) ways.set(room, (found = { landings: new Set(), openings: new Set() }))
    found.openings.add(opening)
    if (other !== undefined) found.landings.add(other)
  }
  const pair = (rooms: readonly string[], opening: string): void => {
    for (const room of rooms) {
      const other = rooms.find((r) => r !== room)
      add(room, opening, other)
    }
  }
  for (const link of [...graph.links, ...graph.betweenHomes]) pair(link.rooms, link.via)
  for (const one of [...graph.exits, ...graph.undrawn, ...graph.common, ...graph.intoNeighbour, ...graph.closedCourts]) add(one.room, one.opening)
  for (const edge of graph.openEdges) add(edge.room, edge.edge)
  for (const levels of graph.betweenLevels) pair([levels.lower, levels.upper], levels.opening)
  for (const door of [...graph.blocked, ...graph.closed]) pair(door.rooms, door.opening)
  return ways
}

/**
 * The plan's lift cars. `joins` are the plan's floor joins (`floorJoins`), and `graphs` each floor's
 * route graph by floor id; a lift room on a floor with no graph, or that the graph leaves out, is
 * in no car.
 */
export function liftCars(plan: FloorPlan, joins: readonly FloorJoin[], graphs: ReadonlyMap<string, FloorGraph>): LiftCar[] {
  const order = new Map(planFloors(plan).map((f, i) => [f.id, i] as const))
  const names = new Map(plan.rooms.map((room) => [key(floorOf(room), room.id), room.name] as const))
  // Every lift room the graphs know, by floor and id.
  const parent = new Map<string, string>()
  const at = new Map<string, LiftRoomAt>()
  for (const room of plan.rooms) {
    if (room.use !== 'lift') continue
    const floor = floorOf(room)
    if (!(graphs.get(floor)?.rooms.includes(room.id) ?? false)) continue
    const k = key(floor, room.id)
    parent.set(k, k)
    at.set(k, { floor, room: room.id })
  }
  const find = (k: string): string => {
    let root = k
    while (parent.get(root) !== root) root = parent.get(root)!
    return root
  }
  for (const join of joins) {
    if (join.kind !== 'lift') continue
    const a = key(join.lower.floor, join.lower.room)
    const b = key(join.upper.floor, join.upper.room)
    if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b))
  }
  const shafts = new Map<string, LiftRoomAt[]>()
  for (const [k, place] of at) {
    const root = find(k)
    shafts.set(root, [...(shafts.get(root) ?? []), place])
  }
  const low = (a: LiftRoomAt, b: LiftRoomAt): number => (order.get(a.floor) ?? 0) - (order.get(b.floor) ?? 0) || byText(a.floor, b.floor) || byText(a.room, b.room)
  const ways = new Map([...graphs].map(([floor, graph]) => [floor, waysOf(graph)] as const))
  const cars = [...shafts.values()].map((rooms) => rooms.sort(low)).sort((a, b) => low(a[0]!, b[0]!))
  const taken = new Set<string>()
  return cars.map((rooms) => {
    const lowest = rooms[0]!
    const id = taken.has(lowest.room) ? `${lowest.floor}/${lowest.room}` : lowest.room
    taken.add(lowest.room)
    const stops: LiftStop[] = []
    const passes: LiftRoomAt[] = []
    for (const place of rooms) {
      const found = ways.get(place.floor)?.get(place.room)
      if (found === undefined) passes.push(place)
      else stops.push({ ...place, landings: [...found.landings].sort(byText), openings: [...found.openings].sort(byText) })
    }
    const counts = new Map<string, number>()
    for (const place of rooms) {
      const name = names.get(key(place.floor, place.room))
      if (name !== undefined && name !== '') counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    const name = [...counts].sort((a, b) => b[1] - a[1] || byText(a[0], b[0]))[0]?.[0] ?? id
    return { id, name, rooms, stops, passes }
  })
}

/**
 * The lift rooms a car passes without stopping, by floor: the rooms of cars that stop somewhere
 * and have no way in on that floor. The check needs no door into them and looks for no route.
 */
export function passingLiftRooms(cars: readonly LiftCar[]): Map<string, Set<string>> {
  const passing = new Map<string, Set<string>>()
  for (const car of cars) {
    if (car.stops.length === 0) continue
    for (const { floor, room } of car.passes) {
      let rooms = passing.get(floor)
      if (rooms === undefined) passing.set(floor, (rooms = new Set()))
      rooms.add(room)
    }
  }
  return passing
}
