/**
 * ARE-127: dead ends. For each room, the walk from its farthest point to its nearest way out and
 * to its second (by another door out), and its dead end: how far a person walks before a second,
 * independent way out opens to them.
 *
 * A room has two independent ways out when two ways lead from it out of the building that pass
 * no doorway in common: it has no dead end, whatever its nearest way does. Else the dead end is
 * walked along the nearest way, from the farthest point to the doorway into the first room on it
 * that has two such ways; the whole walk when no room on it has (one way out). The ways are the
 * route's (`routeSearch` in `measure.ts`): the doors, openings and dividing lines of each floor,
 * the stairs between floors and the doors out of a floor that does not stand above the ground.
 *
 * The farthest point is `farthestPoint`'s, the two nearest ways out `everyWay`'s (one for each
 * door out, shortest walked first) and the dead end is walked as a route is (`walkRoute`,
 * `WALKED_RULE`). A measure, never a rule: no figure is set against it here.
 *
 * Pure: a survey in, numbers out.
 */
import { groundLevel, planFloors, type Vec2 } from '@ongrid/floorplan/geometry'
import { outdoorIds } from '@ongrid/floorplan/geometry/outdoor'
import { farthestPoint } from './farthest'
import { everyWay, OUTSIDE, stairJoins, stairPassages, wayGraph, type Route } from './measure'
import type { Survey } from './survey'
import { walkRoute } from './walked'

/** One way out from a room's farthest point. */
export interface WayOut {
  /** The door or opening out. */
  readonly exit: string
  readonly length: number
  readonly rooms: readonly string[]
}

/** A room's dead end. */
export interface DeadEnd {
  readonly room: string
  readonly floor: string
  /** The farthest point, where the walks start. */
  readonly point: Vec2
  readonly nearest: WayOut
  /** The nearest way out by another door out; null when the room has one door out to reach. */
  readonly second: WayOut | null
  /** The walk before a second, independent way out opens; 0 when the room has two. */
  readonly deadEnd: number
  /** The room where the second way opens: the room itself, a room on the nearest way, or null (one way out). */
  readonly partIn: string | null
  /** The doorway into `partIn` the dead end ends at; null when it is the room itself or there is none. */
  readonly partAt: string | null
}

export interface DeadEnds {
  /** Longest dead end first. */
  readonly rooms: readonly DeadEnd[]
  /** Rooms no way out is measured from. */
  readonly unreached: readonly string[]
}

/** The ways of the whole building, room to room and out, as a route reads them; each way once. */
interface Ways {
  /** By node (`floor\0room`, or `OUTSIDE`): each way on, with the way's own key. */
  readonly next: ReadonlyMap<string, ReadonlyArray<{ readonly to: string; readonly way: string }>>
}

const nodeKey = (floor: string, room: string): string => `${floor}\u0000${room}`

function buildingWays(survey: Survey): Ways {
  const next = new Map<string, Array<{ to: string; way: string }>>()
  const add = (a: string, b: string, way: string): void => {
    for (const [x, y] of [[a, b], [b, a]] as const) {
      if (!next.has(x)) next.set(x, [])
      const list = next.get(x)!
      if (!list.some((w) => w.to === y && w.way === way)) list.push({ to: y, way })
    }
  }
  const { aboveGround } = groundLevel(survey.plan)
  for (const floor of planFloors(survey.plan)) {
    for (const [room, ways] of wayGraph(survey, floor.id).next) {
      for (const w of ways) {
        if (w.room === OUTSIDE) {
          if (!aboveGround(floor.id)) add(nodeKey(floor.id, room), OUTSIDE, `${floor.id}\u0000${w.via}`)
        } else add(nodeKey(floor.id, room), nodeKey(floor.id, w.room), `${floor.id}\u0000${w.via}`)
      }
    }
  }
  for (const join of stairJoins(survey.plan).joins) add(nodeKey(join.lower.floor, join.lower.room), nodeKey(join.upper.floor, join.upper.room), `stair\u0000${join.via}`)
  return { next }
}

/**
 * Whether two ways lead from `from` out of the building with no doorway in common: two paths that
 * share no way, found as two augmenting paths of a flow of one through each way.
 */
function twoWaysOut(ways: Ways, from: string): boolean {
  // The flow along each way, by `way\0from\0to`: 1 one way, -1 the other.
  const flow = new Map<string, number>()
  const flowOf = (way: string, a: string, b: string): number => flow.get(`${way}\u0000${a}\u0000${b}`) ?? 0
  for (let found = 0; found < 2; found++) {
    const back = new Map<string, { at: string; way: string }>([[from, { at: '', way: '' }]])
    const queue = [from]
    while (queue.length > 0 && !back.has(OUTSIDE)) {
      const at = queue.shift()!
      for (const w of ways.next.get(at) ?? []) {
        if (back.has(w.to) || flowOf(w.way, at, w.to) >= 1) continue
        back.set(w.to, { at, way: w.way })
        queue.push(w.to)
      }
    }
    if (!back.has(OUTSIDE)) return false
    for (let at = OUTSIDE; at !== from; ) {
      const step = back.get(at)!
      flow.set(`${step.way}\u0000${step.at}\u0000${at}`, flowOf(step.way, step.at, at) + 1)
      flow.set(`${step.way}\u0000${at}\u0000${step.at}`, flowOf(step.way, at, step.at) - 1)
      at = step.at
    }
  }
  return true
}

const wayOut = (r: Route): WayOut => ({ exit: r.steps.at(-1)!.via, length: r.length!, rooms: r.rooms })

/** The dead end of one room, or null when no way out is measured from it. */
function deadEndIn(survey: Survey, ways: Ways, twoOut: (key: string) => boolean, room: string): DeadEnd | null {
  const far = farthestPoint(survey, room, 'outside')
  if (far === null) return null
  const start = { x: far.point.x, y: far.point.y, as: 'farthest point' as const }
  const found = everyWay(survey, room, 'outside', { start }).filter((r) => r.length !== null && r.steps.length > 0)
  if (found.length === 0) return null
  const [first, second] = found as [Route, Route | undefined]
  const floor = survey.byId.get(room)!.facts.floor
  const base = { room, floor, point: far.point, nearest: wayOut(first), second: second === undefined ? null : wayOut(second) }
  if (twoOut(nodeKey(floor, room))) return { ...base, deadEnd: 0, partIn: room, partAt: null }
  // Along the nearest way, the first room with two ways out of its own.
  const opens = first.rooms.findIndex((r, i) => i > 0 && twoOut(nodeKey(first.floors[i]!, r)))
  if (opens < 0) return { ...base, deadEnd: first.length!, partIn: null, partAt: null }
  const rooms = first.rooms.slice(0, opens + 1)
  const vias = first.steps.slice(0, opens).map((s) => s.via)
  const walked = walkRoute(survey, rooms, vias, false, stairPassages(vias, stairJoins(survey.plan)), { start, end: 'door' }).walked
  if (walked === null) return null
  return { ...base, deadEnd: walked.length, partIn: rooms.at(-1)!, partAt: vias.at(-1)! }
}

/** The dead end of one room, or null when no way out is measured from it. */
export function deadEndOf(survey: Survey, room: string): DeadEnd | null {
  return deadEndsOf(survey, { room }).rooms[0] ?? null
}

/**
 * The dead end of `room`, or of every room of `floor`, or of every floor: outdoor spaces and zones
 * left out, as the farthest points of a floor leave them. Longest first.
 */
export function deadEndsOf(survey: Survey, ask: { readonly room?: string; readonly floor?: string } = {}): DeadEnds {
  const outdoor = outdoorIds(survey.plan)
  const ways = buildingWays(survey)
  const known = new Map<string, boolean>()
  const twoOut = (key: string): boolean => {
    if (!known.has(key)) known.set(key, twoWaysOut(ways, key))
    return known.get(key)!
  }
  const floors = new Set(ask.floor !== undefined ? [ask.floor] : planFloors(survey.plan).map((f) => f.id))
  const rooms: DeadEnd[] = []
  const unreached: string[] = []
  for (const r of survey.rooms) {
    const id = r.facts.id
    if (ask.room !== undefined ? id !== ask.room : !floors.has(r.facts.floor) || outdoor.has(id) || r.facts.zoneOf !== undefined) continue
    if (r.polygon.length < 3) continue
    const found = deadEndIn(survey, ways, twoOut, id)
    if (found === null) unreached.push(id)
    else rooms.push(found)
  }
  rooms.sort((a, b) => b.deadEnd - a.deadEnd || (a.room < b.room ? -1 : a.room > b.room ? 1 : 0))
  return { rooms, unreached }
}
