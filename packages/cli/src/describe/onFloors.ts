/**
 * CMD-108: a description of some floors of a plan alone, so one typical floor of a tall building
 * is read without the other floors' text. The facts of the whole plan are cut to the floors
 * asked for, as a new value; the plan and its facts are never changed in place.
 */
import type { Connections, FloorFacts, HeightException, Heights, PlanFacts } from './facts'

function keptExceptions(list: readonly HeightException[], kept: ReadonlySet<string>): HeightException[] {
  return list.filter((entry) => kept.has(entry.floor))
}

function keptHeights(heights: Heights, kept: ReadonlySet<string>): Heights {
  return {
    ...heights,
    floorWalls: heights.floorWalls.filter((entry) => kept.has(entry.floor)),
    walls: keptExceptions(heights.walls, kept),
    windowSills: keptExceptions(heights.windowSills, kept),
    doorSills: keptExceptions(heights.doorSills, kept),
  }
}

/** Only what joins the floors kept to each other: a stair to a floor left out is not described. */
function keptConnections(connections: Connections, kept: ReadonlySet<string>): Connections {
  const both = (floors: readonly [string, string]): boolean => kept.has(floors[0]) && kept.has(floors[1])
  return {
    stairs: connections.stairs.filter((stair) => both([stair.lower, stair.upper])),
    stairRooms: connections.stairRooms.filter((pair) => both([pair[0], pair[1]])),
    lifts: connections.lifts.filter((pair) => both([pair[0], pair[1]])),
    // LVL-54: each lift with only the floors kept, and only when it still joins two of them.
    liftList: connections.liftList.map((lift) => ({ ...lift, floors: lift.floors.filter((floor) => kept.has(floor)) })).filter((lift) => lift.floors.length > 1),
    outOfLine: connections.outOfLine.filter((out) => both(out.floors)),
    unjoined: connections.unjoined.filter((floor) => kept.has(floor)),
    // The stairs and lifts that stand on a floor kept, with the places they serve.
    served: connections.served.filter((entry) => entry.standsOn.some((floor) => kept.has(floor))),
  }
}

/**
 * The facts of the floors given, in the plan's order. A floor laid out like one left out is
 * described in full, and a floor laid out like one kept is still said once.
 */
export function factsOnFloors(facts: PlanFacts, floorIds: readonly string[]): PlanFacts {
  const kept = new Set(floorIds)
  const floors: FloorFacts[] = facts.floors.filter((floor) => kept.has(floor.id)).map((floor) => (floor.repeats !== null && !kept.has(floor.repeats.of) ? { ...floor, repeats: null } : floor))
  const rooms = floors.flatMap((floor) => floor.rooms)
  return {
    ...facts,
    floors,
    rooms: new Map(rooms.map((room) => [room.id, room] as const)),
    openings: new Map(floors.flatMap((floor) => floor.openings.map((o) => [o.id, o] as const))),
    heights: keptHeights(facts.heights, kept),
    wallCount: floors.reduce((sum, floor) => sum + floor.walls.length, 0),
    openingCount: floors.reduce((sum, floor) => sum + floor.openings.length, 0),
    stairRooms: rooms.filter((room) => room.use === 'stair').length,
    building: { ...facts.building, floors: facts.building.floors.filter((entry) => kept.has(entry.floor)) },
    connections: keptConnections(facts.connections, kept),
  }
}
