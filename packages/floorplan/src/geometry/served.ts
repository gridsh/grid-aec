/**
 * What a stair or a lift says it serves (LVL-46, `serves` in `types/serves.ts`): the floors and
 * places it reaches by name, drawn or not. A name that is a floor of the plan, by its id or its
 * name, is a floor; any other is a place the plan does not draw (the theatres, a plant deck).
 *
 * Pure, and it checks nothing: the plan states, Grid reads it back.
 */
import type { FloorPlan } from './plan'
import { floorOf, planFloors } from './floors'
import { planStairs } from './stairs'
import { brokenOnFloor } from './validate'

export interface Served {
  readonly kind: 'stair' | 'lift'
  /** The stair's id, or the lift room's. */
  readonly id: string
  /** What it is called: the stair's name or id, the room's name. */
  readonly name: string
  /** The floors of the plan it stands on: a stair's two ends, a lift room's own floor. */
  readonly standsOn: readonly string[]
  /** The names as stated, in order, each with the floor of the plan it is, or null for a place. */
  readonly names: readonly { readonly name: string; readonly floor: string | null }[]
  /** The names that are floors of the plan, as their ids. */
  readonly floors: readonly string[]
  /** The names that are no floor of the plan: places it does not draw. */
  readonly places: readonly string[]
}

/** A name as matched: trimmed and lower case. */
const key = (value: string): string => value.trim().toLowerCase()

/** Every stair and every room used as a lift that states what it serves, stairs first. */
export function servedBy(plan: FloorPlan): readonly Served[] {
  const floors = planFloors(plan)
  const floorId = (name: string): string | undefined => floors.find((f) => key(f.id) === key(name) || (f.name !== undefined && key(f.name) === key(name)))?.id
  const split = (stated: readonly string[]) => ({
    names: stated.map((name) => ({ name, floor: floorId(name) ?? null })),
    floors: stated.flatMap((n) => floorId(n) ?? []),
    places: stated.filter((n) => floorId(n) === undefined),
  })
  return [
    ...(plan.stairs ?? []).filter((s) => s.serves !== undefined).map((s): Served => ({ kind: 'stair', id: s.id, name: s.name ?? s.id, standsOn: [s.from, s.to], ...split(s.serves!) })),
    ...plan.rooms.filter((r) => r.use === 'lift' && r.serves !== undefined).map((r): Served => ({ kind: 'lift', id: r.id, name: r.name, standsOn: [floorOf(r)], ...split(r.serves!) })),
  ]
}

/** A room a route to a served name can end in, with the floor it is on. */
export interface ServingRoom {
  readonly served: Served
  readonly floor: string
  readonly room: string
}

/**
 * The rooms that serve `wanted` (a floor's id or name, or a place's name, in any case): a lift's
 * own room, and the rooms a stair leaves from and arrives in. Empty when nothing serves it.
 */
export function servingRooms(plan: FloorPlan, wanted: string): readonly ServingRoom[] {
  const matching = servedBy(plan).filter((s) => s.names.some((n) => key(n.name) === key(wanted) || (n.floor !== null && key(n.floor) === key(wanted))))
  if (matching.length === 0) return []
  const laid = matching.some((s) => s.kind === 'stair') ? planStairs(plan, brokenOnFloor).stairs : []
  return matching.flatMap((served): ServingRoom[] => {
    if (served.kind === 'lift') return [{ served, floor: served.standsOn[0]!, room: served.id }]
    const stair = laid.find((s) => s.id === served.id)
    if (stair === undefined) return []
    return [stair.lower, stair.upper].flatMap((end) => (end.room === null ? [] : [{ served, floor: end.floor, room: end.room }]))
  })
}
