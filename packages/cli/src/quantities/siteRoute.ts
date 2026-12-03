/**
 * ARE-132: a route across the site, from a room, a building or a door out to one of the site's
 * things (a pool, a courtyard, a clubhouse drawn as a thing of its own), another building, a room
 * in another building or a door out: walked inside to the door out as every route is
 * (`everyWay` to outside, each way out weighed), across the site along its walking ways
 * (`siteWalk` in the core), and inside again to a room at the end. One length, each part's share
 * and a walking time.
 *
 * Nothing is measured here but the ends: the walk is the core's and the routes inside are the
 * route measure's.
 */
import { buildingOfFloor, groundLevel, limit, planBuildings, planFloors, siteWalk, siteWays, type SiteWalkEnd, type SiteWalkStart, type Vec2 } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said } from '@ongrid/floorplan/messages'
import type { SiteThing } from '@ongrid/floorplan/types/floorplan'
import type { Display } from '@ongrid/floorplan/types/units'
import { everyWay, OUTSIDE, siteThingThing, wayGraph } from './measure'
import { roomCalledById, type Survey } from './survey'
import { lengthText } from './units'
import { crossingOf, type EndAt, type StartAt } from './walked'

export const SITE_ROUTE_RULE = english(said('siteRoute.rule'))

/** What one end of a route across the site names. */
export type SiteEnd =
  | { readonly kind: 'room'; readonly id: string }
  | { readonly kind: 'building'; readonly id: string }
  | { readonly kind: 'door'; readonly id: string }
  | { readonly kind: 'thing'; readonly id: string }

/** A door out of the building on the ground: the room it leads out of and its outside face. */
export interface DoorOut {
  readonly door: string
  readonly room: string
  readonly floor: string
  readonly point: Vec2
}

/** A refusal worded in Grid's words: the tool turns it into its own. */
export class SiteRouteRefused extends Error {}

/** Every door out on the ground of the floors given (every floor when none): the ways out a route takes. */
export function doorsOut(survey: Survey, floors?: readonly string[]): DoorOut[] {
  const ground = groundLevel(survey.plan)
  const out: DoorOut[] = []
  for (const floor of floors ?? planFloors(survey.plan).map((f) => f.id)) {
    const { next, openings } = wayGraph(survey, floor, true)
    for (const [roomId, ways] of next) {
      const room = survey.byId.get(roomId)
      if (room === undefined) continue
      for (const way of ways) {
        const opening = openings.get(way.via)
        if (way.room !== OUTSIDE || opening === undefined || opening.type === 'window' || !ground.wayOutBy(floor, opening)) continue
        const crossed = crossingOf(survey, room, way.via)
        if (crossed !== null) out.push({ door: way.via, room: roomId, floor, point: crossed.far })
      }
    }
  }
  return out
}

/** A building's id, its name and its floors; null when the plan names none by that id or name. */
export function buildingNamed(survey: Survey, sent: string): { readonly id: string; readonly name: string; readonly floors: readonly string[] } | null {
  const buildings = planBuildings(survey.plan)
  const wanted = sent.trim().toLowerCase()
  const found = buildings.find((b) => b.id === sent) ?? buildings.filter((b) => b.name.trim().toLowerCase() === wanted).at(0)
  return found === undefined ? null : { id: found.id, name: found.name, floors: found.floors }
}

/** The site thing an id (or its own unique label) names, or null. */
export function thingNamed(survey: Survey, sent: string): SiteThing | null {
  const things = survey.plan.site?.things ?? []
  const byId = things.find((t) => t.id === sent)
  if (byId !== undefined) return byId
  const wanted = sent.trim().toLowerCase()
  const labelled = things.filter((t) => t.label !== undefined && t.label.trim().toLowerCase() === wanted)
  return labelled.length === 1 ? labelled[0]! : null
}

/** The building a room stands in, by its floor; null when the plan names no building for it. */
export function buildingOfRoom(survey: Survey, room: string): string | null {
  const floor = survey.byId.get(room)?.facts.floor
  return floor === undefined ? null : (buildingOfFloor(survey.plan).get(floor) ?? null)
}

/** Whether the site has a way to walk along. */
export function siteHasWays(survey: Survey): boolean {
  return siteWays(survey.plan).length > 0
}

/** One way in or out of a building, with what is walked inside. */
interface Leg {
  readonly door: string
  /** The room walked from or to, inside; null for a building or a door. */
  readonly room: string | null
  readonly rooms: readonly string[]
  readonly inside: number
  readonly point: Vec2
  readonly building: string | null
}

/** The legs out of (or into) one end of the route, each with what is walked inside. */
function legsOf(survey: Survey, end: SiteEnd, at: StartAt | undefined): Leg[] | null {
  if (end.kind === 'thing') return null
  if (end.kind === 'room') {
    return everyWay(survey, end.id, 'outside', at === undefined ? {} : { start: at }).flatMap((route) => {
      if (route.length === null || route.endPoint === null || !route.endPoint.at.startsWith('outside') || route.onto !== undefined) return []
      return [{ door: route.steps.at(-1)!.via, room: end.id, rooms: route.rooms, inside: route.length, point: route.endPoint.point, building: buildingOfRoom(survey, end.id) }]
    })
  }
  if (end.kind === 'building') {
    const building = buildingNamed(survey, end.id)!
    return doorsOut(survey, building.floors).map((d) => ({ door: d.door, room: null, rooms: [d.room], inside: 0, point: d.point, building: building.id }))
  }
  return doorsOut(survey).filter((d) => d.door === end.id).map((d) => ({ door: d.door, room: null, rooms: [d.room], inside: 0, point: d.point, building: buildingOfRoom(survey, d.room) }))
}

/** What a route across the site is asked: its two ends, where it starts and ends in a room, the walking speed. */
export interface SiteRouteAsk {
  readonly from: SiteEnd
  readonly to: SiteEnd
  readonly start?: StartAt
  readonly end?: EndAt
  readonly speed?: number
  /** Set when the two rooms are joined by no way inside, so the answer says why it goes outside. */
  readonly noWayInside?: boolean
}

const roundData = (v: number): number => Math.round(v * 1000) / 1000

/** The walking time worded: seconds under a minute, else minutes and seconds. */
function timeSaid(seconds: number): Said {
  const whole = Math.round(seconds)
  return whole < 60 ? said('siteRoute.time.seconds', { seconds: whole }) : said('siteRoute.time.minutes', { minutes: Math.floor(whole / 60), seconds: whole % 60 })
}

/** The route across the site worded, with its data. Throws `SiteRouteRefused` for an end with no door out. */
export function siteRouteAnswer(survey: Survey, display: Display, ask: SiteRouteAsk): { lines: string[]; data: Record<string, unknown> } {
  const L = (v: number): string => lengthText(v, display)
  const buildingName = (id: string | null): string => (id === null ? '' : (buildingNamed(survey, id)?.name ?? id))
  const thingName = (thing: SiteThing): string => (thing.label === undefined || thing.label === thing.id ? thing.id : `${thing.label} (${thing.id})`)
  const placeName = (end: SiteEnd): string => {
    if (end.kind === 'room') return roomCalledById(survey, end.id)
    if (end.kind === 'building') return buildingName(end.id)
    if (end.kind === 'thing') return thingName(thingNamed(survey, end.id)!)
    return end.id
  }
  const from = legsOf(survey, ask.from, ask.start)!
  if (from.length === 0) throw new SiteRouteRefused(english(said('siteRoute.noWayOut', { place: name(placeName(ask.from)) })))
  const to = legsOf(survey, ask.to, ask.end)
  if (to !== null && to.length === 0) throw new SiteRouteRefused(english(said('siteRoute.noWayOut', { place: name(placeName(ask.to)) })))
  const thing = ask.to.kind === 'thing' ? thingNamed(survey, ask.to.id)! : null
  const floor = planFloors(survey.plan)[0]?.id ?? ''
  const thingShape = thing === null ? null : (siteThingThing(thing, floor)?.shape ?? null)
  if (thing !== null && thingShape === null) throw new SiteRouteRefused(english(said('siteRoute.noWayOut', { place: name(thingName(thing)) })))

  const starts: SiteWalkStart[] = from.map((leg) => ({ point: leg.point, before: leg.inside }))
  const ends: SiteWalkEnd[] = to === null ? [{ shape: thingShape!, after: 0 }] : to.map((leg) => ({ shape: [leg.point], after: leg.inside }))
  const walk = siteWalk(survey.plan, starts, ends)!
  const speed = ask.speed ?? limit('walkingSpeed')
  const speedFrom = ask.speed === undefined ? 'grid' : 'asked'
  const fromName = name(placeName(ask.from))
  const toName = name(placeName(ask.to))
  const lines: Said[] = []
  if (ask.noWayInside === true) lines.push(said('siteRoute.yard'))
  if (!walk.found) {
    lines.push(said('siteRoute.none', { from: fromName, to: toName, apart: L(walk.apart) }))
    return { lines: lines.map((l) => english(l)), data: { found: false, across: 'site', from: ask.from, to: ask.to, apart: roundData(walk.apart) } }
  }
  const out = from[walk.start]!
  const into = to === null ? null : to[walk.end]!
  const length = out.inside + walk.length + (into?.inside ?? 0)
  const seconds = length / speed
  lines.push(said('siteRoute.walk', { from: fromName, to: toName, length: L(length), time: timeSaid(seconds), speed, speedFrom: said(`siteRoute.speed.${speedFrom}`) }))
  const roomsSaid = (rooms: readonly string[]) => joined(rooms.map((r) => name(roomCalledById(survey, r))), 'join.comma')
  if (out.room !== null) {
    const through = out.rooms.slice(1)
    lines.push(said(through.length === 0 ? 'siteRoute.leave.room' : 'siteRoute.leave.through', { length: L(out.inside), room: name(roomCalledById(survey, out.room)), ...(through.length === 0 ? {} : { rooms: roomsSaid(through) }), door: name(out.door) }))
  }
  else lines.push(said('siteRoute.leave.door', { building: name(out.building === null ? roomCalledById(survey, out.rooms[0]!) : buildingName(out.building)), door: name(out.door) }))
  if (walk.straight) lines.push(said(siteHasWays(survey) ? 'siteRoute.across.straight' : 'siteRoute.across.noWays', { length: L(walk.length) }))
  else lines.push(said('siteRoute.across', { length: L(walk.length), ways: joined(walk.ways.map((id) => name(thingName(thingNamed(survey, id)!))), 'join.comma'), off: L(walk.offWays) }))
  if (into === null) lines.push(said('siteRoute.arrive.thing', { thing: toName }))
  else if (into.room !== null) {
    const through = [...into.rooms].reverse().slice(0, -1)
    lines.push(said(through.length === 0 ? 'siteRoute.arrive.room' : 'siteRoute.arrive.through', { length: L(into.inside), door: name(into.door), ...(through.length === 0 ? {} : { rooms: roomsSaid(through) }), room: name(roomCalledById(survey, into.room)) }))
  }
  else lines.push(said('siteRoute.arrive.door', { building: name(into.building === null ? roomCalledById(survey, into.rooms[0]!) : buildingName(into.building)), door: name(into.door) }))

  const legData = (leg: Leg, rooms: readonly string[]) => ({ door: leg.door, room: leg.room, building: leg.building, rooms, length: roundData(leg.inside) })
  return {
    lines: lines.map((l) => english(l)),
    data: {
      found: true,
      across: 'site',
      from: ask.from,
      to: ask.to,
      length: roundData(length),
      seconds: Math.round(seconds),
      speed,
      speedFrom,
      leave: legData(out, out.rooms),
      site: { length: roundData(walk.length), offWays: roundData(walk.offWays), ways: walk.ways, straight: walk.straight, points: walk.points.map((p) => ({ x: roundData(p.x), y: roundData(p.y) })) },
      arrive: into === null ? { thing: ask.to.id } : legData(into, [...into.rooms].reverse()),
    },
  }
}
