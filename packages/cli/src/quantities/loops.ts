/**
 * ARE-127: a lap, the walk round a ring of rooms (a corridor round a core or a courtyard) out of a
 * room and back into it by another doorway, and the lap round a room whose floor goes round a hole.
 *
 * The doorways of a floor (`wayGraph`: doors, doorless openings and dividing lines between two
 * rooms) are the places a ring passes. Across a room it is walked from doorway to doorway on the
 * shortest line that keeps to its floor (`pathAcross`, the line `lengthAcross` measures), and each
 * doorway's wall is walked once, face to face, as a route walks it (`WALKED_RULE`). A ring through
 * a room is, for each pair of its doorways, the walk across it from one to the other and the
 * shortest way back that does not cross it. A ring that goes round a wall only (a room with two
 * doors onto one corridor) is no lap: what it goes round must be at least `loopRoundLeast` wide on
 * average, twice its area over its length.
 *
 * A room with one hole in its floor gives its lap along the middle of its band: the mean of its
 * outline's and its hole's perimeters, exact for a band of even width.
 *
 * Pure: a survey in, numbers out. The plan is never changed.
 */
import { planFloors, tolerance, type Vec2 } from '@ongrid/floorplan/geometry'
import { OUTSIDE, wayGraph } from './measure'
import type { Survey, SurveyRoom } from './survey'
import { crossingOf, pathAcross } from './walked'

/** A ring of rooms walked once round. */
export interface Lap {
  readonly floor: string
  /** The rooms in the order walked, the first not repeated at the end. */
  readonly rooms: readonly string[]
  /** The doorway out of each room in `rooms`, in order: the last leads back into the first. */
  readonly vias: readonly string[]
  /** In metres, once round. */
  readonly length: number
  /** The area the walked line goes round, in m². */
  readonly round: number
  /** The walked line's points on the drawing, closed back to the first. */
  readonly points: readonly Vec2[]
  /** `rooms` for a ring of rooms; `band` for a room whose floor goes round its hole. */
  readonly kind: 'rooms' | 'band'
}

/** The laps a call asks for, and the rooms whose ring was not measured. */
export interface Laps {
  readonly laps: readonly Lap[]
  /** Rooms with a hole of their own not measured as a band: they have more than one. */
  readonly manyHoles: readonly string[]
}

interface Side {
  readonly near: Vec2
  readonly far: Vec2
}

/** A floor's doorways between two rooms, each with where it is met on each side. */
interface FloorWays {
  readonly floor: string
  /** By room: the doorways out of it, each with the room across and where it is met in this room. */
  readonly doorways: ReadonlyMap<string, ReadonlyArray<{ readonly via: string; readonly other: string; readonly at: Side }>>
}

const far = (a: Vec2, b: Vec2): number => Math.hypot(b.x - a.x, b.y - a.y)

function polylineLength(points: readonly Vec2[]): number {
  let sum = 0
  for (let i = 1; i < points.length; i++) sum += far(points[i - 1]!, points[i]!)
  return sum
}

function ringArea(points: readonly Vec2[]): number {
  let twice = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!
    const b = points[(i + 1) % points.length]!
    twice += a.x * b.y - b.x * a.y
  }
  return Math.abs(twice) / 2
}

function perimeter(ring: readonly Vec2[]): number {
  let sum = 0
  for (let i = 0; i < ring.length; i++) sum += far(ring[i]!, ring[(i + 1) % ring.length]!)
  return sum
}

function floorWays(survey: Survey, floor: string): FloorWays {
  const { next } = wayGraph(survey, floor)
  const doorways = new Map<string, Array<{ via: string; other: string; at: Side }>>()
  for (const [room, ways] of next) {
    const here = survey.byId.get(room)
    if (here === undefined || here.polygon.length < 3) continue
    const seen = new Set<string>()
    for (const w of ways) {
      if (w.room === OUTSIDE || w.room === room || seen.has(w.via)) continue
      const other = survey.byId.get(w.room)
      if (other === undefined || other.polygon.length < 3) continue
      const crossing = crossingOf(survey, here, w.via, other)
      if (crossing === null) continue
      seen.add(w.via)
      if (!doorways.has(room)) doorways.set(room, [])
      doorways.get(room)!.push({ via: w.via, other: w.room, at: { near: crossing.near, far: crossing.far } })
    }
  }
  return { floor, doorways }
}

/** The walk across `room` from one doorway to another, as points, cached by the pair. */
function acrossOf(survey: Survey, cache: Map<string, Vec2[] | null>): (room: string, from: Vec2, to: Vec2, key: string) => Vec2[] | null {
  return (room, from, to, key) => {
    const known = cache.get(key)
    if (known !== undefined) return known
    const r = survey.byId.get(room)!
    const path = pathAcross(r, from, to)
    cache.set(key, path)
    return path
  }
}

/**
 * The shortest ring out of `room` and back into it by another doorway, round at least
 * `loopRoundLeast`, or null when the room is on no such ring.
 */
function ringThrough(survey: Survey, ways: FloorWays, room: string, across: ReturnType<typeof acrossOf>): Lap | null {
  const own = ways.doorways.get(room) ?? []
  if (own.length < 2) return null
  // Where each doorway is met from each side: room -> via -> the point on that room's face.
  const metIn = (r: string, via: string): Vec2 | undefined => (ways.doorways.get(r) ?? []).find((d) => d.via === via)?.at.near
  let best: Lap | null = null
  for (const start of own) {
    // Dijkstra over (room, via) states: standing in `room` at doorway `via`, from `start`'s far side.
    type State = { readonly room: string; readonly via: string }
    const key = (s: State): string => `${s.room}\u0000${s.via}`
    const cost = new Map<string, number>()
    const back = new Map<string, { readonly from: State; readonly path: readonly Vec2[] }>()
    const states = new Map<string, State>()
    const done = new Set<string>()
    const first: State = { room: start.other, via: start.via }
    const firstAt = metIn(start.other, start.via)
    if (firstAt === undefined) continue
    cost.set(key(first), far(start.at.near, firstAt))
    states.set(key(first), first)
    for (;;) {
      let at: string | null = null
      for (const [k, c] of cost) if (!done.has(k) && (at === null || c < cost.get(at)!)) at = k
      if (at === null) break
      done.add(at)
      const s = states.get(at)!
      if (s.room === room) continue
      const from = metIn(s.room, s.via)!
      for (const d of ways.doorways.get(s.room) ?? []) {
        if (d.via === s.via) continue
        const path = across(s.room, from, d.at.near, `${s.room}\u0000${s.via}\u0000${d.via}`)
        if (path === null) continue
        const into = d.other
        const intoAt = metIn(into, d.via)
        if (intoAt === undefined) continue
        // Back into `room` only by another of its doorways.
        if (into === room && d.via === start.via) continue
        const next: State = { room: into, via: d.via }
        const k = key(next)
        const c = cost.get(at)! + polylineLength(path) + far(d.at.near, intoAt)
        if (!done.has(k) && c < (cost.get(k) ?? Infinity)) {
          cost.set(k, c)
          states.set(k, next)
          back.set(k, { from: s, path: [...path, intoAt] })
        }
      }
    }
    for (const end of own) {
      if (end.via === start.via) continue
      const k = key({ room, via: end.via })
      if (!done.has(k)) continue
      const inside = across(room, end.at.near, start.at.near, `${room}\u0000${end.via}\u0000${start.via}`)
      if (inside === null) continue
      // Back from the end: each doorway passed after the start, with the room it leads into and
      // the line walked to it; the last leads back into `room`.
      const pieces: (readonly Vec2[])[] = []
      const order: State[] = []
      for (let s: State = { room, via: end.via }; ; ) {
        const step = back.get(key(s))
        if (step === undefined) break
        pieces.unshift(step.path)
        order.unshift(s)
        s = step.from
      }
      // The walked line, from the start doorway round to it again.
      const points: Vec2[] = [start.at.near, firstAt]
      for (const piece of pieces) points.push(...piece.slice(1))
      points.push(...inside.slice(1))
      const rooms = [room, start.other, ...order.slice(0, -1).map((s) => s.room)]
      const vias = [start.via, ...order.map((s) => s.via)]
      const length = polylineLength(points)
      const round = ringArea(points)
      if (length <= 0 || (2 * round) / length < tolerance('loopRoundLeast')) continue
      if (best === null || length < best.length - tolerance('noLength')) best = { floor: ways.floor, rooms, vias, length, round, points, kind: 'rooms' }
    }
  }
  return best
}

/** The lap round a room's one hole, along the middle of its band. */
function bandLap(room: SurveyRoom): Lap | null {
  if (room.holes.length !== 1 || room.polygon.length < 3) return null
  const hole = room.holes[0]!
  const length = (perimeter(room.polygon) + perimeter(hole)) / 2
  return { floor: room.facts.floor, rooms: [room.facts.id], vias: [], length, round: ringArea(hole), points: [...hole, hole[0]!], kind: 'band' }
}

const ringKey = (lap: Lap): string => `${lap.kind}\u0000${lap.floor}\u0000${lap.kind === 'band' ? lap.rooms[0] : [...lap.vias].sort().join('\u0000')}`

/**
 * With `room`, the shortest lap through it (and round its hole, when its floor has one); with no
 * room, every ring of `floor`, or of every floor, once, shortest first.
 */
export function lapsOf(survey: Survey, ask: { readonly room?: string; readonly floor?: string } = {}): Laps {
  const cache = new Map<string, Vec2[] | null>()
  const across = acrossOf(survey, cache)
  const found = new Map<string, Lap>()
  const manyHoles: string[] = []
  const floors = ask.room !== undefined ? [survey.byId.get(ask.room)!.facts.floor] : ask.floor !== undefined ? [ask.floor] : planFloors(survey.plan).map((f) => f.id)
  for (const floor of floors) {
    const ways = floorWays(survey, floor)
    const rooms = survey.rooms.filter((r) => r.facts.floor === floor && r.polygon.length >= 3 && r.facts.zoneOf === undefined && (ask.room === undefined || r.facts.id === ask.room))
    for (const room of rooms) {
      if (room.holes.length > 1) manyHoles.push(room.facts.id)
      for (const lap of [bandLap(room), ringThrough(survey, ways, room.facts.id, across)]) {
        if (lap === null) continue
        const k = ringKey(lap)
        if (!found.has(k)) found.set(k, lap)
      }
    }
  }
  const laps = [...found.values()].sort((a, b) => a.length - b.length || (a.rooms.join() < b.rooms.join() ? -1 : 1))
  return { laps, manyHoles }
}
