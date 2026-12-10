/**
 * QAR-23: every room is reached from an entrance. A room no route reaches from a way out
 * (`room/no-route-out`, or `room/no-route-to-door-out` where the way out is not drawn), a room
 * with no way in at all (`room/no-door`), a ground floor with no door to the outside
 * (`floor/no-exit`) and a floor above it that nothing joins to it (`floor/no-stair`) each fail,
 * naming the nearest room it could open to: a reached room it shares a wall with, the hall or
 * landing first, then the longest wall; through the rooms it does reach when it shares a wall
 * with none ("a door from Bed 1 to Hall"); else a door to the outside.
 *
 * Each is a design finding: a room reached by a way the plan does not draw (a hatch, a door
 * from the neighbour's) may be kept on purpose by listing it in `accepted` (C48). The plan's own
 * routes find each (`checkPlanSanity`), as `grid check` gives them.
 */
import { floorOf, isOutdoor, type RuleFinding } from '@ongrid/floorplan/geometry'
import { joined, name, type Value } from '@ongrid/floorplan/messages'
import type { Room, Wall } from '@ongrid/floorplan/types/floorplan'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, spoken, words, type CiFinding } from '../finding'
import { planRules } from './setbacks'

/** The rooms a person passes through to the others: tried first for a door. */
const CIRCULATION: ReadonlySet<string> = new Set(['corridor', 'stair', 'foyer', 'concourse', 'reception', 'waiting'])
/** The rooms no door is put to: a lift or a shaft is no way through. */
const NO_DOOR: ReadonlySet<string> = new Set(['lift', 'shaft'])

const placeKey = (floor: string, room: string): string => `${floor}\u0000${room}`

interface Floorplan {
  readonly rooms: readonly Room[]
  readonly walls: ReadonlyMap<string, Wall>
}

function wallLength(wall: Wall): number {
  return Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1])
}

/** The length of wall two rooms share, by the walls both name. */
function shared(a: Room, b: Room, walls: ReadonlyMap<string, Wall>): number {
  const theirs = new Set(b.boundary)
  return [...new Set(a.boundary)].filter((id) => theirs.has(id)).reduce((sum, id) => sum + (walls.has(id) ? wallLength(walls.get(id)!) : 0), 0)
}

/** The rooms that share a wall with `room` and may take a door, the hall first, then the longest wall, then by id. */
function neighbours(room: Room, plan: Floorplan): Room[] {
  return plan.rooms
    .filter((other) => other.id !== room.id && !NO_DOOR.has(other.use ?? '') && shared(room, other, plan.walls) > 0)
    .sort((a, b) => {
      const hall = Number(CIRCULATION.has(b.use ?? '')) - Number(CIRCULATION.has(a.use ?? ''))
      return hall !== 0 ? hall : shared(room, b, plan.walls) - shared(room, a, plan.walls) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    })
}

/** A room's outside walls, the longest first. */
const outsideWalls = (room: Room, plan: Floorplan): Wall[] =>
  room.boundary.flatMap((id) => {
    const wall = plan.walls.get(id)
    return wall !== undefined && wall.kind === 'exterior' ? [wall] : []
  })

export const reachCheck: CiCheck = {
  name: words('ci.check.reach'),
  run(context) {
    const plan = context.plan
    if (plan.rooms.length === 0) return []
    const report = planRules(context)
    const wayOutNotDrawn = new Set(report.notChecked.filter((n) => n.reason === 'way_out_not_drawn' || n.reason === 'way_out_through_common_parts').map((n) => n.floor))
    const kinds = new Set(['no_route_to_exit', 'room_without_door', 'no_exit', 'no_stair'])
    const rules = report.findings.filter((rule) => kinds.has(rule.code))
    if (rules.length === 0) return []
    // The rooms no entrance reaches: those named, and every room of a floor with no way out or no stair.
    const cutOff = new Set<string>()
    const cutFloors = new Set(rules.filter((rule) => rule.code === 'no_exit' || rule.code === 'no_stair').map((rule) => rule.floor))
    for (const rule of rules) for (const room of rule.rooms) cutOff.add(placeKey(rule.floor, room))
    const floorPlans = new Map<string, Floorplan>()
    const floorPlan = (floor: string): Floorplan => {
      let known = floorPlans.get(floor)
      if (known === undefined) {
        const walls = new Map(plan.walls.filter((w) => floorOf(w) === floor).map((w) => [w.id, w] as const))
        known = { rooms: plan.rooms.filter((r) => floorOf(r) === floor && !isOutdoor(r)), walls }
        floorPlans.set(floor, known)
      }
      return known
    }
    const reached = (floor: string, room: Room): boolean => !cutFloors.has(floor) && !cutOff.has(placeKey(floor, room.id))

    /** Where a door would bring a room a route: a reached room beside it, else through the rooms beside it, else outside. */
    const doorFor = (floor: string, room: Room): string => {
      const on = floorPlan(floor)
      const seen = new Set([room.id])
      let ring: Room[] = [room]
      while (ring.length > 0) {
        const next: Room[] = []
        for (const step of ring) {
          for (const other of neighbours(step, on)) {
            if (seen.has(other.id)) continue
            seen.add(other.id)
            if (reached(floor, other)) {
              return step === room
                ? words('ci.fits.doorTo', { room: spoken(context.room(other.id)) })
                : words('ci.fits.doorBetween', { from: spoken(context.room(step.id)), to: spoken(context.room(other.id)) })
            }
            next.push(other)
          }
        }
        ring = next
      }
      return outsideWalls(room, on).length > 0 ? words('ci.fits.doorOut') : words('ci.fits.doorReached')
    }

    const out: CiFinding[] = []
    for (const rule of rules) out.push(...reachFinding(context, rule, wayOutNotDrawn, floorPlan, doorFor))
    return out
  },
}

function reachFinding(
  context: CiContext,
  rule: RuleFinding,
  wayOutNotDrawn: ReadonlySet<string>,
  floorPlan: (floor: string) => Floorplan,
  doorFor: (floor: string, room: Room) => string,
): CiFinding[] {
  const plan = context.plan
  if (rule.code === 'no_exit' || rule.code === 'no_stair') {
    const floor = rule.floor
    if (rule.code === 'no_stair') {
      const from = rule.stairFrom ?? ''
      const below: Value = from === '' ? name('') : context.floor(from)
      return [
        finding({
          code: 'floor/no-stair',
          severity: 'fail',
          where: [floor],
          about: context.floor(floor),
          found: words('ci.found.noStair', { floor: spoken(below) }),
          fits: words('ci.fits.stair', { floor: spoken(below) }),
          fix: fixOf('floor/no-stair', { belowId: from, floorId: floor }),
        }),
      ]
    }
    // The room to put the door out in: one with an outside wall, the hall first, then the longest outside wall.
    const on = floorPlan(floor)
    const outside = on.rooms
      .map((room) => ({ room, length: outsideWalls(room, on).reduce((sum, wall) => sum + wallLength(wall), 0) }))
      .filter((r) => r.length > 0)
      .sort((a, b) => Number(CIRCULATION.has(b.room.use ?? '')) - Number(CIRCULATION.has(a.room.use ?? '')) || b.length - a.length)[0]
    return [
      finding({
        code: 'floor/no-exit',
        severity: 'fail',
        where: [floor],
        about: context.floor(floor),
        found: words('ci.found.noExit'),
        fits: outside === undefined ? words('ci.fits.doorOut') : words('ci.fits.doorOutFrom', { room: spoken(context.room(outside.room.id)) }),
        fix: fixOf('floor/no-exit'),
      }),
    ]
  }
  const id = rule.rooms[0]
  const room = plan.rooms.find((r) => r.id === id)
  if (id === undefined || room === undefined) return []
  const code = rule.code === 'room_without_door' ? 'room/no-door' : wayOutNotDrawn.has(rule.floor) ? 'room/no-route-to-door-out' : 'room/no-route-out'
  const through = [...new Set((rule.through ?? []).map((step) => step.room))]
  const found =
    code === 'room/no-door'
      ? words('ci.found.noDoor')
      : through.length === 0
        ? words('ci.found.noRouteAlone')
        : words('ci.found.noRoute', { rooms: spoken(joined(through.map((r) => context.room(r)), 'join.comma', 'join.and')) })
  return [
    finding({
      code,
      severity: 'fail',
      where: [id],
      about: context.room(id),
      found,
      fits: doorFor(rule.floor, room),
      fix: fixOf(code),
    }),
  ]
}
