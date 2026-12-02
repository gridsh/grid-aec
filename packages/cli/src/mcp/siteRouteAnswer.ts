/**
 * ARE-132: `grid_measure what=route` across the site. A route call whose `to` names one of the
 * site's things, a building, a room in another building or a door out, or whose `room` (or
 * `from`) names a building or a door out, is answered here (`quantities/siteRoute.ts`): inside to
 * the door out, along the site's paths and roads, and inside again. So is a route between two
 * rooms of one building that no way joins inside, when the site has a way to walk along. Every
 * other route call goes on to the plain route, which answers as before.
 */
import { english, joined, name, said } from '@ongrid/floorplan/messages'
import { routeBetween } from '../quantities/measure'
import { buildingNamed, buildingOfRoom, doorsOut, SITE_ROUTE_RULE, siteHasWays, siteRouteAnswer, SiteRouteRefused, thingNamed, type SiteEnd, type SiteRouteAsk } from '../quantities/siteRoute'
import type { Survey } from '../quantities/survey'
import { displayFor } from '../quantities/units'
import type { EndAt, StartAt } from '../quantities/walked'
import { roomArg, ToolRefusal, type Answer, type ArgSpecs } from './toolkit'

/** The argument a route across the site takes besides the route's own. */
export const SITE_ROUTE_ARGS: ArgSpecs = {
  speed: { type: 'number', description: 'Walking speed in m/s. For a route across the site (to a site thing, another building, a room in another building or a door out), the speed its time is given at, such as 0.8 for a slow walk; Grid\'s own 1.2 m/s, said so, when left out.', examples: [0.8, 1.4], minimum: 0.1, maximum: 10 },
}

/** The route arguments a walk across the site does not take. */
const NOT_ACROSS = ['x', 'y', 'via', 'floor', 'width', 'avoid', 'keep_to', 'compare', 'walk', 'along_walls', 'step_limit', 'to_x', 'to_y'] as const

/** What one end names, a room first, then a building, a door out and a site thing; null when none. */
function endOf(survey: Survey, sent: string): SiteEnd | null {
  try {
    return { kind: 'room', id: roomArg(survey.plan, sent) }
  } catch {
    // Not a room: a building, a door out or a site thing.
  }
  const building = buildingNamed(survey, sent)
  if (building !== null) return { kind: 'building', id: building.id }
  if (doorsOut(survey).some((d) => d.door === sent)) return { kind: 'door', id: sent }
  const thing = thingNamed(survey, sent)
  return thing === null ? null : { kind: 'thing', id: thing.id }
}

/** The building an end stands in: a room's, a door's, a building itself; null for a site thing or no building. */
function buildingOfEnd(survey: Survey, end: SiteEnd): string | null {
  if (end.kind === 'building') return end.id
  if (end.kind === 'room') return buildingOfRoom(survey, end.id)
  if (end.kind === 'door') {
    const door = doorsOut(survey).find((d) => d.door === end.id)
    return door === undefined ? null : buildingOfRoom(survey, door.room)
  }
  return null
}

/**
 * The route across the site a call asks, or null when it asks the plain route. `survey` is read
 * only for a route call that names two ends. `speed` asked of any other call is refused.
 */
export function siteRouteAsked(what: string, args: Readonly<Record<string, unknown>>, survey: () => Survey): SiteRouteAsk | null {
  const notAcross = (): null => {
    if (args['speed'] !== undefined) throw new ToolRefusal(english(said('siteRoute.speedOnly')))
    return null
  }
  if (what !== 'route') return notAcross()
  const fromSent = args['from'] ?? args['room']
  const toSent = args['to']
  if (typeof fromSent !== 'string' || typeof toSent !== 'string' || toSent === 'outside') return notAcross()
  if (['via', 'x', 'y', 'avoid', 'keep_to', 'compare', 'walk'].some((key) => args[key] !== undefined)) return notAcross()
  const read = survey()
  const from = endOf(read, fromSent)
  const to = endOf(read, toSent)
  if (from === null || to === null || from.kind === 'thing') return notAcross()
  let noWayInside = false
  if (from.kind === 'room' && to.kind === 'room') {
    const a = buildingOfRoom(read, from.id)
    const b = buildingOfRoom(read, to.id)
    if (a === b || a === null || b === null) {
      // Two rooms of one building go across the site only when no way joins them inside.
      if (from.id === to.id || !siteHasWays(read) || routeBetween(read, from.id, to.id) !== null) return notAcross()
      noWayInside = true
    }
  } else {
    const a = buildingOfEnd(read, from)
    const b = buildingOfEnd(read, to)
    if (to.kind !== 'thing' && a !== null && a === b) {
      throw new ToolRefusal(english(said('siteRoute.sameBuilding', { from: name(fromSent), to: name(toSent), building: name(buildingNamed(read, a)?.name ?? a) })))
    }
  }
  const stray: string[] = NOT_ACROSS.filter((key) => args[key] !== undefined)
  if (args['start'] === 'farthest point') stray.push('start')
  if (stray.length > 0) throw new ToolRefusal(english(said('siteRoute.args', { args: joined(stray.map((key) => name(key)), 'join.comma') })))
  return {
    from,
    to,
    ...(args['start'] === undefined ? {} : { start: args['start'] as StartAt }),
    ...(args['end'] === undefined ? {} : { end: args['end'] as EndAt }),
    ...(args['speed'] === undefined ? {} : { speed: args['speed'] as number }),
    ...(noWayInside ? { noWayInside } : {}),
  }
}

/** The route across the site answered as the measure tool answers. */
export function siteRouteCall(args: Readonly<Record<string, unknown>>, survey: Survey, ask: SiteRouteAsk): Answer {
  const units = displayFor(args['units'], args['decimal'], survey.plan)
  let found: ReturnType<typeof siteRouteAnswer>
  try {
    found = siteRouteAnswer(survey, units, ask)
  } catch (error) {
    if (error instanceof SiteRouteRefused) throw new ToolRefusal(error.message)
    throw error
  }
  return { text: [...found.lines, SITE_ROUTE_RULE].join('\n'), data: { what: 'route', answer: found.data, rule: SITE_ROUTE_RULE } }
}
