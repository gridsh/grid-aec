/**
 * ARE-128: why a route between two rooms was not found, and the way out and back in when only the
 * outside joins them. `grid_measure what=route` calls `whyNoRoute` where a route comes back not
 * found; this module reads the survey and words nothing of its own: every sentence is a message
 * key in `packages/floorplan/src/messages`.
 */
import { buildingOfFloor, planBuildings } from '@ongrid/floorplan/geometry/buildings'
import { say } from '@ongrid/floorplan/messages'
import { routeBetween, type Route } from './measure'
import { roomCalledById, type Survey } from './survey'

/** Why no way was found: no door joins them, they stand in different buildings, or only the outside does. */
export type WhyNoRoute = 'no_door' | 'different_buildings' | 'outside_only'

/** A door a person leaves a room by, or comes in to it by, from outside. */
export interface OutsideDoor {
  readonly room: string
  readonly via: string
  readonly type: string
}

export interface RouteWhy {
  readonly reason: WhyNoRoute
  /** The building of each room, when the plan names buildings. */
  readonly buildings?: { readonly from: string; readonly to: string }
  /** The way out of the starting room, when it has one. */
  readonly out: OutsideDoor | null
  /** The way in to the room reached, from outside, when it has one. */
  readonly in: OutsideDoor | null
  /** The sentences, in order. */
  readonly lines: readonly string[]
}

/** The door a route to the outside ends by, or null when none is found. */
function leavesBy(survey: Survey, room: string): OutsideDoor | null {
  const route: Route | null = routeBetween(survey, room, 'outside')
  const last = route?.steps.at(-1)
  if (route === null || last === undefined || route.onto !== undefined) return null
  return { room, via: last.via, type: last.type }
}

const kindOf = (door: OutsideDoor): string => (door.type === 'door' ? 'door' : 'opening')

/** Why `from` reaches `to` by no way, or null when `to` is the outside (that answer has its own reasons). */
export function whyNoRoute(survey: Survey, from: string, to: string): RouteWhy | null {
  const start = survey.byId.get(from)
  const end = survey.byId.get(to)
  if (start === undefined || end === undefined) return null
  const out = leavesBy(survey, from)
  const into = leavesBy(survey, to)
  const named = buildingOfFloor(survey.plan)
  const here = named.get(start.facts.floor)
  const there = named.get(end.facts.floor)
  const names = new Map(planBuildings(survey.plan).map((b) => [b.id, b.name] as const))
  const room = (id: string): { name: string } => ({ name: roomCalledById(survey, id) })
  const lines: string[] = []
  let reason: WhyNoRoute
  if (here !== undefined && there !== undefined && here !== there) {
    reason = 'different_buildings'
    lines.push(say('en', 'route.why.differentBuildings', { from: room(from), fromBuilding: { name: names.get(here) ?? here }, to: room(to), toBuilding: { name: names.get(there) ?? there } }))
  } else if (out !== null && into !== null) {
    reason = 'outside_only'
    lines.push(say('en', 'route.why.outsideOnly', { from: room(from), to: room(to), kind: kindOf(into), via: { name: into.via } }))
  } else {
    reason = 'no_door'
    lines.push(say('en', 'route.why.noDoor', { from: room(from), to: room(to) }))
  }
  if (out !== null) lines.push(say('en', 'route.why.leave', { room: room(from), kind: kindOf(out), via: { name: out.via } }))
  else lines.push(say('en', 'route.why.noWayOut', { room: room(from) }))
  if (into !== null) lines.push(say('en', 'route.why.enter', { room: room(to), kind: kindOf(into), via: { name: into.via } }))
  else lines.push(say('en', 'route.why.noWayIn', { room: room(to) }))
  if (out !== null || into !== null) lines.push(say('en', 'route.why.measureEach', { from: room(from), to: room(to) }))
  return { reason, ...(here !== undefined && there !== undefined ? { buildings: { from: here, to: there } } : {}), out, in: into, lines }
}
