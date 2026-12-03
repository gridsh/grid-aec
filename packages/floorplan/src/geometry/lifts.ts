/**
 * The plan's lifts (LVL-54).
 *
 * A lift is drawn one of two ways:
 *
 * - As a shaft: a room used as a lift on every floor it serves, one over the other. LVL-3's
 *   `floorJoins` joins each such room to the one on the next level it lies over; the rooms joined
 *   that way, floor after floor, are one lift, however many floors it serves. A lift room joined
 *   to none is a lift of one floor.
 * - As an inclined lift: a stair the plan states of kind `inclined-lift`, a car on a track up a
 *   slope between its two floors.
 *
 * Each lift has an id (its lowest room's, or the stair's), a name (the name every room of it
 * shares, else its lowest room's, else that room's id; the stair's own name for an inclined
 * lift), its rooms and its floors from lowest to highest. A stack of six lift rooms is one lift,
 * never six, and two shafts side by side are two.
 *
 * Pure, and never throws.
 */

import type { StairKind } from '../types/floorplan'
import type { FloorPlan } from './plan'
import { floorOf, planFloors } from './floors'
import type { FloorJoins } from './floorJoins'
import { floorJoins } from './floorJoins'

/** LVL-54: the kinds of stated stair that are lifts, never a way out. */
export function isLiftKind(kind: StairKind | undefined): boolean {
  return kind === 'inclined-lift'
}

export interface LiftOfPlan {
  readonly id: string
  readonly name: string
  /** `shaft`: rooms used as a lift, one over the other; `inclined`: a stated inclined lift. */
  readonly kind: 'shaft' | 'inclined'
  /** Its rooms, lowest floor first: for an inclined lift, the rooms its ends stand in, when known. */
  readonly rooms: readonly { readonly floor: string; readonly room: string }[]
  /** The floors it serves, lowest first. */
  readonly floors: readonly string[]
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** Every lift of the plan: each stack of lift rooms once, then each inclined lift, lowest first. */
export function liftsOfPlan(plan: FloorPlan, found: FloorJoins = floorJoins(plan)): LiftOfPlan[] {
  const floors = planFloors(plan)
  const order = new Map(floors.map((floor, i) => [floor.id, i] as const))
  const rank = (floor: string): number => order.get(floor) ?? floors.length
  const key = (at: { floor: string; room: string }): string => `${at.floor}\u0000${at.room}`
  const rooms = new Map<string, FloorPlan['rooms'][number]>()
  for (const room of plan.rooms) {
    if (room.use !== 'lift') continue
    const at = key({ floor: floorOf(room), room: room.id })
    if (!rooms.has(at)) rooms.set(at, room)
  }

  // The rooms joined floor to floor, as one set each.
  const parent = new Map<string, string>()
  const root = (at: string): string => {
    let top = at
    while (parent.has(top) && parent.get(top) !== top) top = parent.get(top)!
    parent.set(at, top)
    return top
  }
  for (const at of rooms.keys()) parent.set(at, at)
  for (const join of found.joins) {
    if (join.kind !== 'lift') continue
    const a = key(join.lower)
    const b = key(join.upper)
    if (!rooms.has(a) || !rooms.has(b)) continue
    const ra = root(a)
    const rb = root(b)
    if (ra !== rb) parent.set(rb, ra)
  }
  const sets = new Map<string, { floor: string; room: string }[]>()
  for (const [at, room] of rooms) {
    const top = root(at)
    const list = sets.get(top) ?? []
    list.push({ floor: floorOf(room), room: room.id })
    sets.set(top, list)
  }

  const lifts: LiftOfPlan[] = []
  for (const list of sets.values()) {
    list.sort((a, b) => rank(a.floor) - rank(b.floor) || byText(a.floor, b.floor) || byText(a.room, b.room))
    const lowest = list[0]!
    const names = [...new Set(list.map((at) => rooms.get(key(at))!.name.trim()))]
    const own = rooms.get(key(lowest))!.name.trim()
    const name = names.length === 1 && names[0] !== '' ? names[0]! : own !== '' ? own : lowest.room
    lifts.push({ id: lowest.room, name, kind: 'shaft', rooms: list, floors: [...new Set(list.map((at) => at.floor))] })
  }
  for (const stair of found.stairs) {
    if (!isLiftKind(stair.kind)) continue
    const ends = [stair.lower, stair.upper].filter((end) => end.room !== null).map((end) => ({ floor: end.floor, room: end.room! }))
    lifts.push({ id: stair.id, name: stair.name, kind: 'inclined', rooms: ends, floors: [stair.lower.floor, stair.upper.floor] })
  }
  return lifts.sort((a, b) => rank(a.floors[0]!) - rank(b.floors[0]!) || (a.kind === b.kind ? 0 : a.kind === 'shaft' ? -1 : 1) || byText(a.id, b.id))
}
