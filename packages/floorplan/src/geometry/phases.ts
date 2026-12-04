/**
 * CNT-10 (C16, lab EL-10, CP4-4): existing, demolished and new, and a fit-out on a base plan.
 *
 * A plan that states a phase holds two states of the building: before the work (its existing and
 * demolished parts) and after it (its existing and new parts). Everything that measures or checks
 * the building reads one state (`planInState`), the one after the work unless it says otherwise;
 * the drawing and the exports read both, each part in its phase. A plan that states no phase and
 * names no base is one state, read exactly as it always was: every function here returns it as
 * it is.
 *
 * The phase a part is read in (`phaseOf`): its own; else, for an opening, its wall's when that is
 * demolished or new (a door goes with its wall, and is built with it); else `new` in a plan fitted
 * out in a base (the plan is the work) and `existing` in any other (it stands before and after).
 *
 * A base plan (`mergeBase`): its walls and openings, as they stand after its own work, are read
 * into the plan as existing. WRT-85: so are its columns, structural grids, stairs and fixtures,
 * which state no phase and so stand before and after the work, and a floor the plan lists by a
 * base floor's id takes the base's levels, slab, outline and roof where it states none. The
 * plan's own parts keep their ids; a base part with an id of the plan's is a clash, which the
 * caller refuses. CMD-85: unless the plan restates it: a wall or an opening of the plan with a base
 * wall's or opening's id that states its phase is read in that base part's place, as the
 * fit-out's own work on it (`demolished` takes it out, `existing` keeps it as the plan states it,
 * `new` builds it again), and a base opening in a base wall the plan restates as demolished goes
 * with its wall. The base's rooms are read in by `withBaseRooms` (`baseWork.ts`). Pure: plans in,
 * plans and issues out.
 */
import type { Floor, FloorPlan, Opening, Room, Wall } from './plan'
import type { WallEnds } from './wall'
import { wallJoints } from './joints'
import { rebuildPartners, rebuildsIn, wallsReadRebuilt, withRebuilds } from './rebuilds'
import { withoutReplacesGone } from './replaces'
import type { Column, Item, Phase } from '../types/floorplan'
import { english, name, said, type Said } from '../messages/say'
import type { MessageKey } from '../messages/en'

/** A state of the building: as it stands before the work, or as it will be after it. */
export type PlanState = 'before' | 'after'

export const PLAN_STATES: readonly PlanState[] = ['before', 'after']

/** A phase in words, as a sentence writes it (MSG-11: `issue.part.phase.*`, "existing", "to be demolished", "new"). */
export const PHASE_WORDS: Readonly<Record<Phase, MessageKey>> = { existing: 'issue.part.phase.existing', demolished: 'issue.part.phase.demolished', new: 'issue.part.phase.new' }

/** Whether the plan states a phase on any wall, opening or room, or names a base plan. */
export function planHasPhases(plan: Pick<FloorPlan, 'walls' | 'openings' | 'rooms' | 'base'> & Partial<Pick<FloorPlan, 'items' | 'columns'>>): boolean {
  if (plan.base !== undefined) return true
  return plan.walls.some((w) => w.phase !== undefined) || plan.openings.some((o) => o.phase !== undefined) || plan.rooms.some((r) => r.phase !== undefined) || (plan.items ?? []).some((i) => i.phase !== undefined) || (plan.columns ?? []).some((c) => c.phase !== undefined)
}

/** Whether a part in this phase stands in this state. */
export function standsIn(phase: Phase, state: PlanState): boolean {
  return state === 'before' ? phase !== 'new' : phase !== 'demolished'
}

/** The states a part in this phase stands in. */
const statesOf = (phase: Phase): PlanState[] => PLAN_STATES.filter((state) => standsIn(phase, state))

/** How a plan's parts are read: the phase of each, for a plan that has phases. */
export interface PhaseReading {
  readonly wall: (wall: Pick<Wall, 'phase'>) => Phase
  readonly opening: (opening: Pick<Opening, 'phase' | 'wall'>) => Phase
  readonly room: (room: Pick<Room, 'phase'>) => Phase
  /** CNT-74: a fixture and a column: their own, else the plan's unstated phase. */
  readonly item: (item: Pick<Item, 'phase'>) => Phase
  readonly column: (column: Pick<Column, 'phase'>) => Phase
}

/** The phase each part of the plan is read in (see the header). */
export function phaseReading(plan: Pick<FloorPlan, 'walls' | 'base'>): PhaseReading {
  const unstated: Phase = plan.base !== undefined ? 'new' : 'existing'
  const walls = new Map<string, Wall>()
  for (const wall of plan.walls) if (!walls.has(wall.id)) walls.set(wall.id, wall)
  const wall = (w: Pick<Wall, 'phase'>): Phase => w.phase ?? unstated
  return {
    wall,
    room: (r) => r.phase ?? unstated,
    item: (i) => i.phase ?? unstated,
    column: (c) => c.phase ?? unstated,
    opening: (o) => {
      if (o.phase !== undefined) return o.phase
      const on = walls.get(o.wall)
      const phase = on === undefined ? unstated : wall(on)
      return phase === 'demolished' || phase === 'new' ? phase : unstated
    },
  }
}

/** Each wall, opening, room, fixture and column's phase by id, for a plan that has phases; empty for one that has none. */
export function partPhases(plan: FloorPlan): Map<string, Phase> {
  const phases = new Map<string, Phase>()
  if (!planHasPhases(plan)) return phases
  const read = phaseReading(plan)
  for (const wall of plan.walls) if (!phases.has(wall.id)) phases.set(wall.id, read.wall(wall))
  for (const opening of plan.openings) if (!phases.has(opening.id)) phases.set(opening.id, read.opening(opening))
  for (const room of plan.rooms) if (!phases.has(room.id)) phases.set(room.id, read.room(room))
  for (const item of plan.items ?? []) if (!phases.has(item.id)) phases.set(item.id, read.item(item))
  for (const column of plan.columns ?? []) if (!phases.has(column.id)) phases.set(column.id, read.column(column))
  return phases
}

/**
 * The plan in one state: its walls, openings and rooms that stand then, with their phases as
 * stated; every other part as it is. A plan with no phases is returned as it is, and so is a
 * plan already in that state. CMD-88: a room or an opening on a wall rebuilt in its place names,
 * in each state, the wall of the pair that stands then (`withRebuilds`).
 */
export function planInState<P extends FloorPlan>(plan: P, state: PlanState): P {
  if (!planHasPhases(plan)) return plan
  const read = phaseReading(plan)
  // CMD-88: in a plan already read in one state, a wall rebuilt stands in both.
  const rebuilt = wallsReadRebuilt(plan)
  const walls = plan.walls.filter((w) => standsIn(read.wall(w), state) || rebuilt.has(w.id))
  const openings = plan.openings.filter((o) => standsIn(read.opening(o), state))
  const rooms = plan.rooms.filter((r) => standsIn(read.room(r), state))
  // CNT-74: the fixtures and columns that stand then; a list that loses none is left as it is.
  const items = (plan.items ?? []).filter((i) => standsIn(read.item(i), state))
  const columns = (plan.columns ?? []).filter((c) => standsIn(read.column(c), state))
  const keepsItems = items.length === (plan.items ?? []).length
  const keepsColumns = columns.length === (plan.columns ?? []).length
  if (walls.length === plan.walls.length && openings.length === plan.openings.length && rooms.length === plan.rooms.length && keepsItems && keepsColumns) return plan
  // CMD-139 (C40): a wall that replaces one gone in this state names it no more here.
  return withRebuilds({ ...plan, walls: withoutReplacesGone(walls), openings, rooms, ...(keepsItems ? {} : { items }), ...(keepsColumns ? {} : { columns }) }, rebuildsIn(plan, read.wall))
}

/**
 * SHT-40: the building as it stands in one state, a plan of that state alone: `planInState` with
 * every phase and the base taken off, so a reader that reads the plan after the work again (the
 * outlines an elevation is worked out from) keeps the parts to be demolished before it. A plan with
 * no phases is returned as it is.
 */
export function planStandingIn<P extends FloorPlan>(plan: P, state: PlanState): P {
  if (!planHasPhases(plan)) return plan
  const inState = planInState(plan, state)
  const plain = <T extends { readonly phase?: Phase }>(part: T): T => {
    if (part.phase === undefined) return part
    const own: { phase?: Phase } = { ...part }
    delete own.phase
    return own as T
  }
  const stood: { base?: unknown } = { ...inState, walls: inState.walls.map(plain), openings: inState.openings.map(plain), rooms: inState.rooms.map(plain) }
  delete stood.base
  return stood as P
}

/** The ids of the parts read in this phase. */
export function idsInPhase(plan: FloorPlan, phase: Phase): Set<string> {
  const ids = new Set<string>()
  for (const [id, p] of partPhases(plan)) if (p === phase) ids.add(id)
  return ids
}

/** How many walls, openings, rooms, fixtures and columns are read in each phase; all zero for a plan with no phases. */
export function phaseCounts(plan: FloorPlan): Record<Phase, { walls: number; openings: number; rooms: number; items: number; columns: number }> {
  const none = () => ({ walls: 0, openings: 0, rooms: 0, items: 0, columns: 0 })
  const counts = { existing: none(), demolished: none(), new: none() }
  if (!planHasPhases(plan)) return counts
  const read = phaseReading(plan)
  for (const wall of plan.walls) counts[read.wall(wall)].walls++
  for (const opening of plan.openings) counts[read.opening(opening)].openings++
  for (const room of plan.rooms) counts[read.room(room)].rooms++
  for (const item of plan.items ?? []) counts[read.item(item)].items++
  for (const column of plan.columns ?? []) counts[read.column(column)].columns++
  return counts
}

/** One part that stands when its wall does not (`phaseIssues`). */
export interface PhaseClash {
  readonly code: 'opening/phase-wall' | 'room/phase-wall'
  readonly id: string
  readonly wall: string
  /** The phase the part is read in, and its wall's. */
  readonly phase: Phase
  readonly wallPhase: Phase
  /** In English, as every drawing issue's message is; `said` is the sentence by key (MSG-11). */
  readonly message: string
  readonly said: Said
}

/** The states a phase stands in, in words (`issue.part.states.*`): "before and after the work", "only before the work". */
const statesSaid = (phase: Phase): Said => {
  const states = statesOf(phase)
  return said(states.length === 2 ? 'issue.part.states.both' : states[0] === 'before' ? 'issue.part.states.before' : 'issue.part.states.after')
}

/** A part that stands when its wall does not, as its issue says it (`issue.opening/phase-wall`, `issue.room/phase-wall`). */
function clashSaid(code: PhaseClash['code'], part: string, phase: Phase, wall: string, wallPhase: Phase): Said {
  return said(`issue.${code}`, { part: name(part), phase: said(PHASE_WORDS[phase]), states: statesSaid(phase), wall: name(wall), wallPhase: said(PHASE_WORDS[wallPhase]), wallStates: statesSaid(wallPhase) })
}

/**
 * Each opening and room that stands in a state its wall does not: a new door in a wall to be
 * demolished, an existing room round a new wall. Such a part cannot be drawn in that state, so
 * it is left out of both. None in a plan with no phases.
 */
export function phaseClashes(plan: FloorPlan): PhaseClash[] {
  if (!planHasPhases(plan)) return []
  const read = phaseReading(plan)
  const walls = new Map<string, Wall>()
  for (const wall of plan.walls) if (!walls.has(wall.id)) walls.set(wall.id, wall)
  const clashes: PhaseClash[] = []
  // CMD-88: a wall rebuilt in its place stands before and after the work, as one wall of its pair
  // or the other; in a plan of one state (`planInState`) the other is no longer in it.
  const partners = rebuildPartners(rebuildsIn(plan, read.wall))
  const stands = (wall: Wall, state: PlanState): boolean => standsIn(read.wall(wall), state) || partners.has(wall.id)
  const missing = (phase: Phase, wall: Wall): boolean => statesOf(phase).some((state) => !stands(wall, state))
  for (const opening of plan.openings) {
    const wall = walls.get(opening.wall)
    if (wall === undefined) continue
    const phase = read.opening(opening)
    if (!missing(phase, wall)) continue
    const sentence = clashSaid('opening/phase-wall', opening.id, phase, wall.id, read.wall(wall))
    clashes.push({ code: 'opening/phase-wall', id: opening.id, wall: wall.id, phase, wallPhase: read.wall(wall), message: english(sentence), said: sentence })
  }
  for (const room of plan.rooms) {
    const phase = read.room(room)
    const ids = [...new Set([...room.boundary, ...(room.holes ?? []).flat()])]
    const wall = ids.map((id) => walls.get(id)).find((w): w is Wall => w !== undefined && missing(phase, w))
    if (wall === undefined) continue
    const sentence = clashSaid('room/phase-wall', room.id, phase, wall.id, read.wall(wall))
    clashes.push({ code: 'room/phase-wall', id: room.id, wall: wall.id, phase, wallPhase: read.wall(wall), message: english(sentence), said: sentence })
  }
  return clashes
}

/** A base plan read into a fit-out (`mergeBase`). */
export interface BaseMerge {
  /** The fit-out with the base's walls and openings in it, as existing. */
  readonly plan: FloorPlan
  /** The ids of the walls and openings that came from the base: read-only. */
  readonly walls: ReadonlySet<string>
  readonly openings: ReadonlySet<string>
  /** WRT-75: the ids of the floors that came from the base, which the fit-out does not list. */
  readonly floors: ReadonlySet<string>
  /** WRT-85: the ids of the columns, structural grids, stairs and fixtures that came from the base: read-only. */
  readonly columns: ReadonlySet<string>
  readonly grids: ReadonlySet<string>
  readonly stairs: ReadonlySet<string>
  readonly items: ReadonlySet<string>
  /** WRT-85: each floor the fit-out lists that took a value from the base's floor, as the fit-out states it. */
  readonly ownFloors: ReadonlyMap<string, Floor>
  /** CMD-85: the ids of the rooms that came from the base (`withBaseRooms`): none from `mergeBase` alone. */
  readonly rooms: ReadonlySet<string>
  /** CMD-85: the base walls and openings the fit-out restates with a phase, read as the fit-out states them. */
  readonly restated: ReadonlySet<string>
  /** Base parts whose ids the fit-out uses for a part of its own. */
  readonly clashes: readonly string[]
}

/** WRT-85: what a floor the fit-out lists takes from the base's floor of the same id, where it states none. */
const FLOOR_FROM_BASE = ['elevation', 'height', 'slab', 'parapet', 'roof', 'outline', 'above', 'below'] as const satisfies readonly (keyof Floor)[]

/** The fit-out's floor with what it leaves unstated taken from the base's; the same object when it takes nothing. */
function floorOnBase(own: Floor, base: Floor): Floor {
  const taken: Partial<Record<keyof Floor, unknown>> = {}
  for (const key of FLOOR_FROM_BASE) if (own[key] === undefined && base[key] !== undefined) taken[key] = base[key]
  // `level` reads 0 when the file states none: a fit-out floor at 0 stands where the base's does.
  if (own.level === 0 && base.level !== 0) taken.level = base.level
  return Object.keys(taken).length === 0 ? own : ({ ...own, ...taken } as Floor)
}

/** The ids of `base`'s parts that `own` uses too, in the base's order. */
const sharedIds = (base: readonly { readonly id: string }[] | undefined, own: readonly { readonly id: string }[] | undefined): string[] => {
  const ids = new Set((own ?? []).map((part) => part.id))
  return (base ?? []).map((part) => part.id).filter((id) => ids.has(id))
}

/** A list of the fit-out's own parts followed by the base's, or left out when both are empty. */
function listed<K extends 'columns' | 'grids' | 'stairs' | 'items'>(key: K, plan: FloorPlan, base: FloorPlan): Partial<Pick<FloorPlan, K>> {
  const own = (plan[key] ?? []) as NonNullable<FloorPlan[K]>
  // CNT-74: the base's fixtures and columns stand before the fit-out, so they are read as existing.
  const stamped = key === 'items' || key === 'columns'
  const from = ((base[key] ?? []) as NonNullable<FloorPlan[K]>).map((part) => (stamped ? { ...part, phase: 'existing' } : part)) as NonNullable<FloorPlan[K]>
  if (from.length === 0) return {}
  return { [key]: [...own, ...from] } as Partial<Pick<FloorPlan, K>>
}

/**
 * A fit-out with its base: the base's walls and openings as they stand after its own work, each
 * read as existing, after the fit-out's own; the base's floors the fit-out does not list, and its
 * levels, slab, outline and roof on a floor it lists that states none; and the base's columns,
 * structural grids, stairs and fixtures after the fit-out's own (WRT-85). The base's rooms are
 * not read here: `withBaseRooms` (CMD-85) reads in those the fit-out does not replace. A base part
 * the fit-out restates (see the header) is read as the fit-out states it. `base` must have its
 * opening patterns expanded already. Neither plan is changed.
 */
export function mergeBase(plan: FloorPlan, base: FloorPlan): BaseMerge {
  const shell = planInState(base, 'after')
  const own = new Set<string>([...plan.walls, ...plan.openings, ...plan.rooms, ...(plan.items ?? []), ...(plan.stairs ?? [])].map((part) => part.id))
  // CMD-85: a wall or opening of the plan with a base part's id of the same kind, its phase stated, restates it.
  const restates = <P extends { readonly id: string; readonly phase?: Phase }>(mine: readonly P[], theirs: readonly { readonly id: string }[]): Map<string, Phase> => {
    const ids = new Set(theirs.map((part) => part.id))
    return new Map(mine.filter((part) => part.phase !== undefined && ids.has(part.id)).map((part) => [part.id, part.phase!] as const))
  }
  const restatedWalls = restates(plan.walls, shell.walls)
  const restatedOpenings = restates(plan.openings, shell.openings)
  const clashes = [
    ...new Set([
      ...shell.walls.map((part) => part.id).filter((id) => own.has(id) && !restatedWalls.has(id)),
      ...shell.openings.map((part) => part.id).filter((id) => own.has(id) && !restatedOpenings.has(id)),
      ...sharedIds(shell.columns, plan.columns),
      ...sharedIds(shell.grids, plan.grids),
      ...sharedIds(shell.stairs, plan.stairs),
      ...sharedIds(shell.items, plan.items),
    ]),
  ]
  const walls = shell.walls.filter((wall) => !restatedWalls.has(wall.id)).map((wall): Wall => ({ ...wall, phase: 'existing' }))
  const openings = shell.openings
    .filter((opening) => !restatedOpenings.has(opening.id))
    .map((opening): Opening => ({ ...opening, phase: restatedWalls.get(opening.wall) === 'demolished' ? 'demolished' : 'existing' }))
  const baseFloors = new Map((shell.floors ?? []).map((floor) => [floor.id, floor]))
  const floorIds = new Set((plan.floors ?? []).map((floor) => floor.id))
  const ownFloors = new Map<string, Floor>()
  const listedFloors = (plan.floors ?? []).map((floor) => {
    const from = baseFloors.get(floor.id)
    const read = from === undefined ? floor : floorOnBase(floor, from)
    if (read !== floor) ownFloors.set(floor.id, floor)
    return read
  })
  const floors = [...listedFloors, ...(shell.floors ?? []).filter((floor) => !floorIds.has(floor.id))]
  const merged: FloorPlan = {
    ...plan,
    walls: [...plan.walls, ...walls],
    openings: [...plan.openings, ...openings],
    ...(floors.length > 0 ? { floors } : {}),
    ...listed('columns', plan, shell),
    ...listed('grids', plan, shell),
    ...listed('stairs', plan, shell),
    ...listed('items', plan, shell),
  }
  const fromBase = new Set((shell.floors ?? []).map((floor) => floor.id).filter((id) => !floorIds.has(id)))
  const idsOf = (parts: readonly { readonly id: string }[] | undefined): Set<string> => new Set((parts ?? []).map((part) => part.id))
  return {
    plan: merged,
    walls: idsOf(walls),
    openings: idsOf(openings),
    floors: fromBase,
    columns: idsOf(shell.columns),
    grids: idsOf(shell.grids),
    stairs: idsOf(shell.stairs),
    items: idsOf(shell.items),
    ownFloors,
    rooms: new Set(),
    restated: new Set([...restatedWalls.keys(), ...restatedOpenings.keys()]),
    clashes,
  }
}

/**
 * The corners of walls of a plan with phases, each state's joined among its own walls: the walls
 * that stand after the work together, and each wall to be demolished with the walls that stand
 * before it. With no phases, `wallJoints` of them all.
 */
export function phasedJoints(walls: readonly Wall[], phases: ReadonlyMap<string, Phase>): ReadonlyMap<string, WallEnds> {
  if (phases.size === 0) return wallJoints(walls)
  const after = wallJoints(walls.filter((w) => phases.get(w.id) !== 'demolished'))
  if (!walls.some((w) => phases.get(w.id) === 'demolished')) return after
  const before = wallJoints(walls.filter((w) => phases.get(w.id) !== 'new'))
  const joints = new Map(after)
  for (const wall of walls) {
    const ends = before.get(wall.id)
    if (phases.get(wall.id) === 'demolished' && ends !== undefined) joints.set(wall.id, ends)
  }
  return joints
}
