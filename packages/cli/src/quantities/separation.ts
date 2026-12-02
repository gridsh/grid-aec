/**
 * ARE-103: `grid_measure what=separation`, whether two zones are kept apart except through a
 * named room: every door between them, and every way from the one to the other that does not
 * pass the named room, or the word that there is none.
 *
 * A room's zone is a fact of the person's own, `zone` (`facts zone=dirty` on its rooms text line,
 * or `grid_set_facts`); a door's direction is its fact `one way`, the id of the room it is passed
 * into. Grid reads these two facts only here, when asked, and checks nothing against them.
 *
 * The ways are the route's (`wayGraph`, `stairJoins`), from main's room graph: doors, doorless
 * openings and open sides on each floor, a window never; the doors out on a floor that does not
 * stand above the ground, outside being one place; the stairs and lifts between floors. A doorway
 * an item stands in is still a way here: an item moves, and the answer names it.
 */
import { groundLevel, planFloors } from '@ongrid/floorplan/geometry'
import { english, joined, name, said, type Said } from '@ongrid/floorplan/messages'
import { factKey, factOf, factText } from '@ongrid/floorplan/types/floorplan'
import { OUTSIDE, stairJoins, wayGraph, type RouteStep } from './measure'
import { roomCalledById, type Survey } from './survey'

/** The fact a room's zone is read from. */
export const ZONE_FACT = 'zone'
/** The fact on a door naming the room it is passed into, when it is passed one way only. */
export const ONE_WAY_FACT = 'one way'
/** The most ways listed in one answer, fewest doors first; the count says how many there are. */
export const SEPARATION_WAYS_MAX = 20
/** The most steps the search for the ways takes before it stops and says so. */
const SEARCH_STEPS_MAX = 200_000

export const SEPARATION_RULE = english(said('separation.rule'))

type StepType = RouteStep['type']

interface Edge {
  readonly from: string
  readonly to: string
  readonly via: string
  readonly type: StepType
}

export interface SeparationDoor {
  readonly via: string
  readonly type: StepType
  /** The room of the first zone, then the room of the second. */
  readonly rooms: readonly [string, string]
  /** Which ways it is passed: both, only from the first zone to the second, or only back. */
  readonly passed: 'both' | 'forward' | 'back'
}

export interface SeparationWay {
  /** From the last room of the first zone it leaves to the first room of the second it enters. */
  readonly rooms: readonly string[]
  readonly steps: readonly { readonly via: string; readonly type: StepType; readonly into: string }[]
}

export interface Separation {
  readonly from: { readonly zone: string; readonly rooms: readonly string[] }
  readonly to: { readonly zone: string; readonly rooms: readonly string[] }
  readonly through: readonly string[]
  /** True when no way from the first zone reaches the second but through `through`. */
  readonly kept: boolean
  /** False when no way leads from the first zone to the second at all, through `through` or not. */
  readonly joined: boolean
  readonly doors: readonly SeparationDoor[]
  readonly ways: readonly SeparationWay[]
  /** How many ways the search found; with `cut`, at least that many. */
  readonly found: number
  readonly cut: boolean
  /** The doors passed one way only, and the room each is passed into. */
  readonly oneWay: readonly { readonly via: string; readonly into: string }[]
  /** A `one way` fact naming neither room beside its door: the door is read as passed both ways. */
  readonly unread: readonly { readonly via: string; readonly value: string }[]
  /** Doorways an item stands in, counted as ways all the same. */
  readonly blocked: readonly { readonly via: string; readonly by: readonly string[] }[]
}

/** A refusal in Grid's words: the zone named is none of the plan's, or the zones are one. */
export class SeparationRefusal extends Error {}

/** The zone of every room that states one, by id, as the plan writes it. */
export function roomZones(survey: Survey): Map<string, string> {
  const zones = new Map<string, string>()
  for (const room of survey.plan.rooms) {
    const value = factOf(room, ZONE_FACT)
    if (value !== undefined && survey.byId.has(room.id) && survey.byId.get(room.id)!.facts.zoneOf === undefined) zones.set(room.id, factText(value))
  }
  return zones
}

const sameWord = (a: string, b: string): boolean => a === b || factKey(a) === factKey(b)

/** Every way from place to place, one-way doors in their own direction only. */
function edgesOf(survey: Survey): { edges: Edge[]; oneWay: Separation['oneWay']; unread: Separation['unread']; blocked: Separation['blocked'] } {
  const ground = groundLevel(survey.plan)
  const doors = new Map(survey.plan.openings.map((o) => [o.id, o] as const))
  const raw: Edge[] = []
  const blocked: { via: string; by: readonly string[] }[] = []
  const typeOf = (via: string): StepType => doors.get(via)?.type ?? 'open side'
  for (const floor of planFloors(survey.plan)) {
    const graph = wayGraph(survey, floor.id)
    const outsideHere = !ground.aboveGround(floor.id)
    for (const [room, steps] of graph.next) {
      for (const step of steps) {
        if (step.room !== OUTSIDE) raw.push({ from: room, to: step.room, via: step.via, type: typeOf(step.via) })
        else if (outsideHere) {
          raw.push({ from: room, to: OUTSIDE, via: step.via, type: typeOf(step.via) })
          raw.push({ from: OUTSIDE, to: room, via: step.via, type: typeOf(step.via) })
        }
      }
    }
    for (const b of graph.blocked) {
      const [a, c] = b.rooms
      if (a === undefined) continue
      const other = c ?? (outsideHere ? OUTSIDE : undefined)
      if (other === undefined) continue
      blocked.push({ via: b.opening, by: b.by })
      raw.push({ from: a, to: other, via: b.opening, type: typeOf(b.opening) }, { from: other, to: a, via: b.opening, type: typeOf(b.opening) })
    }
  }
  for (const join of stairJoins(survey.plan, true).joins) {
    const type: StepType = join.kind === 'lift' || join.lift === true ? 'lift' : 'stair'
    raw.push({ from: join.lower.room, to: join.upper.room, via: join.via, type }, { from: join.upper.room, to: join.lower.room, via: join.via, type })
  }
  const oneWay = new Map<string, string>()
  const unread = new Map<string, string>()
  const placeWord = (place: string): string => (place === OUTSIDE ? 'outside' : place)
  const edges = raw.filter((edge) => {
    const opening = doors.get(edge.via)
    const value = opening === undefined ? undefined : factOf(opening, ONE_WAY_FACT)
    if (value === undefined) return true
    const into = factText(value)
    if (sameWord(into, placeWord(edge.to))) {
      oneWay.set(edge.via, edge.to)
      return true
    }
    if (sameWord(into, placeWord(edge.from))) return false
    unread.set(edge.via, into)
    return true
  })
  const unique = new Map<string, Edge>()
  for (const edge of edges) unique.set(`${edge.from}\u0000${edge.to}\u0000${edge.via}`, edge)
  return {
    edges: [...unique.values()],
    oneWay: [...oneWay].map(([via, into]) => ({ via, into })).sort((a, b) => byText(a.via, b.via)),
    unread: [...unread].map(([via, value]) => ({ via, value })).sort((a, b) => byText(a.via, b.via)),
    blocked: [...new Map(blocked.map((b) => [b.via, b] as const)).values()].sort((a, b) => byText(a.via, b.via)),
  }
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** Whether any room of `to` is reached from a room of `from` without entering `avoid`. */
function reaches(next: ReadonlyMap<string, readonly Edge[]>, from: readonly string[], to: ReadonlySet<string>, avoid: ReadonlySet<string>): boolean {
  const seen = new Set(from.filter((r) => !avoid.has(r)))
  const queue = [...seen]
  while (queue.length > 0) {
    const at = queue.shift()!
    if (to.has(at)) return true
    for (const edge of next.get(at) ?? []) {
      if (avoid.has(edge.to) || seen.has(edge.to)) continue
      seen.add(edge.to)
      queue.push(edge.to)
    }
  }
  return false
}

/**
 * Whether the rooms of zone `fromZone` are kept apart from those of `toZone` except through the
 * rooms `through`: the doors between the zones and the ways that do not pass `through`.
 */
export function separation(survey: Survey, fromZone: string, toZone: string, through: readonly string[]): Separation {
  const zones = roomZones(survey)
  const known = [...new Set(zones.values())].sort(byText)
  const roomsOf = (zone: string): string[] => {
    const rooms = [...zones].filter(([, z]) => sameWord(z, zone)).map(([id]) => id)
    if (rooms.length > 0) return rooms
    throw new SeparationRefusal(english(known.length === 0 ? said('separation.noZones') : said('separation.unknownZone', { zone: name(zone), zones: joined(known.map((z) => name(z)), 'join.comma') })))
  }
  const fromRooms = roomsOf(fromZone)
  const toRooms = roomsOf(toZone)
  if (fromRooms.some((r) => toRooms.includes(r))) throw new SeparationRefusal(english(said('separation.sameZone')))
  const fromWord = zones.get(fromRooms[0]!)!
  const toWord = zones.get(toRooms[0]!)!
  const { edges, oneWay, unread, blocked } = edgesOf(survey)
  const next = new Map<string, Edge[]>()
  for (const edge of edges) {
    if (!next.has(edge.from)) next.set(edge.from, [])
    next.get(edge.from)!.push(edge)
  }
  for (const list of next.values()) list.sort((a, b) => byText(a.via, b.via) || byText(a.to, b.to))
  const A = new Set(fromRooms)
  const B = new Set(toRooms)
  const avoid = new Set(through)

  // The doors between the zones, each once, with the ways it is passed.
  const doorsBy = new Map<string, { via: string; type: StepType; rooms: [string, string]; forward: boolean; back: boolean }>()
  for (const edge of edges) {
    const forward = A.has(edge.from) && B.has(edge.to)
    const back = B.has(edge.from) && A.has(edge.to)
    if (!forward && !back) continue
    const rooms: [string, string] = forward ? [edge.from, edge.to] : [edge.to, edge.from]
    const key = `${edge.via}\u0000${rooms[0]}\u0000${rooms[1]}`
    const was = doorsBy.get(key) ?? { via: edge.via, type: edge.type, rooms, forward: false, back: false }
    doorsBy.set(key, { ...was, forward: was.forward || forward, back: was.back || back })
  }
  const doors: SeparationDoor[] = [...doorsBy.entries()].sort(([a], [b]) => byText(a, b)).map(([, d]) => ({
    via: d.via,
    type: d.type,
    rooms: d.rooms,
    passed: d.forward && d.back ? 'both' : d.forward ? 'forward' : 'back',
  }))

  const kept = !reaches(next, fromRooms, B, avoid)
  const joinedAtAll = kept ? reaches(next, fromRooms, B, new Set()) : true

  // The ways round, each from the last room of the first zone to the first room of the second.
  const ways: SeparationWay[] = []
  let steps = 0
  let cut = false
  if (!kept) {
    const walk = (path: string[], taken: SeparationWay['steps'][number][]): void => {
      if (cut) return
      const at = path[path.length - 1]!
      for (const edge of next.get(at) ?? []) {
        if (++steps > SEARCH_STEPS_MAX) {
          cut = true
          return
        }
        if (avoid.has(edge.to) || A.has(edge.to) || path.includes(edge.to)) continue
        const step = { via: edge.via, type: edge.type, into: edge.to }
        if (B.has(edge.to)) ways.push({ rooms: [...path, edge.to], steps: [...taken, step] })
        else walk([...path, edge.to], [...taken, step])
        if (cut) return
      }
    }
    for (const start of fromRooms.filter((r) => !avoid.has(r)).sort(byText)) walk([start], [])
  }
  const wayKey = (w: SeparationWay): string => w.steps.map((s) => s.via).join('\u0000')
  ways.sort((a, b) => a.steps.length - b.steps.length || byText(a.rooms[0]!, b.rooms[0]!) || byText(wayKey(a), wayKey(b)))
  return {
    from: { zone: fromWord, rooms: [...fromRooms].sort(byText) },
    to: { zone: toWord, rooms: [...toRooms].sort(byText) },
    through: [...through],
    kept,
    joined: joinedAtAll,
    doors,
    ways: ways.slice(0, SEPARATION_WAYS_MAX),
    found: ways.length,
    cut,
    oneWay,
    unread,
    blocked,
  }
}

export interface SeparationAnswer {
  readonly lines: readonly string[]
  readonly data: Record<string, unknown>
}

/** The separation worded: the zones, the doors between them, the verdict and the ways round. */
export function separationAnswer(survey: Survey, fromZone: string, toZone: string, through: readonly string[]): SeparationAnswer {
  const found = separation(survey, fromZone, toZone, through)
  const say = (value: Said): string => english(value)
  const place = (id: string): Said | ReturnType<typeof name> => (id === OUTSIDE ? said('separation.outside') : name(roomCalledById(survey, id)))
  const places = (ids: readonly string[]): ReturnType<typeof joined> => joined(ids.map(place), 'join.comma')
  const kind = (type: StepType, via: string): string => `${type} ${via}`
  const passing = joined(found.through.map(place), 'join.comma', 'join.or')
  const from = name(found.from.zone)
  const to = name(found.to.zone)
  const lines = [say(said('separation.heading', { from, to, fromRooms: places(found.from.rooms), toRooms: places(found.to.rooms), through: passing }))]
  if (found.doors.length === 0) lines.push(say(said('separation.doors.none', { from, to })))
  else {
    const each = found.doors.map((d) => said('separation.door', {
      door: kind(d.type, d.via),
      a: place(d.rooms[0]),
      b: place(d.rooms[1]),
      passed: d.passed === 'both' ? said('separation.passed.both') : said('separation.passed.into', { room: place(d.passed === 'forward' ? d.rooms[1] : d.rooms[0]) }),
    }))
    lines.push(say(said('separation.doors', { from, to, doors: joined(each, 'join.semicolon') })))
  }
  if (found.kept) lines.push(say(found.joined ? said('separation.kept', { from, to, through: passing }) : said('separation.notJoined', { from, to, through: passing })))
  else {
    const count = found.cut ? said('separation.ways.atLeast', { count: found.found }) : found.found
    lines.push(say(found.found === 1 && !found.cut ? said('separation.ways.one', { from, to, through: passing }) : said('separation.ways', { count, from, to, through: passing })))
    for (const way of found.ways) {
      lines.push(say(said('separation.way', { rooms: places(way.rooms), steps: joined(way.steps.map((s) => kind(s.type, s.via)), 'join.comma') })))
    }
    if (found.found > found.ways.length) lines.push(say(said('separation.ways.listed', { shown: found.ways.length })))
  }
  for (const u of found.unread) lines.push(say(said('separation.oneWay.unread', { door: u.via, value: name(u.value) })))
  for (const b of found.blocked) lines.push(say(said('separation.blocked', { door: b.via, items: joined(b.by.map((i) => name(i)), 'join.comma') })))
  const outsideWord = (id: string): string => (id === OUTSIDE ? 'outside' : id)
  return {
    lines,
    data: {
      measures: 'geometry',
      ruleApplied: false,
      zoneFact: ZONE_FACT,
      oneWayFact: ONE_WAY_FACT,
      from: found.from,
      to: found.to,
      through: found.through,
      kept: found.kept,
      joined: found.joined,
      doors: found.doors,
      ways: found.ways.map((w) => ({ rooms: w.rooms.map(outsideWord), steps: w.steps.map((s) => ({ ...s, into: outsideWord(s.into) })) })),
      found: found.found,
      cut: found.cut,
      oneWay: found.oneWay.map((o) => ({ ...o, into: outsideWord(o.into) })),
      unread: found.unread,
      blocked: found.blocked,
    },
  }
}
