/**
 * CMD-69: a room given another use, with the rooms and doors that serve only it, in one call:
 * "make the two studios one lounge". `grid_rename_room` makes every change of use through here.
 *
 * The steps are the edits Grid already has, each worked out on the plan as the step before
 * leaves it and written as one change (`thenPatch`):
 *
 * 1. Each room of `with` knocked into the room (`mergeRooms`), keeping the room's id and name.
 * 2. The rooms that serve only the room or a room knocked in (an ensuite, a walk-in store): a room,
 *    not a zone, on the same floor, used as a bathroom, toilet, store or utility room, whose every
 *    door and doorless opening joins it to one of them. A window is no way in, and a bedroom off a
 *    hall is never one, as its use is none of those. `ensuites` keeps them (the default, and the
 *    answer names them with the calls that change them), or `merge` knocks them in too;
 *    `ensuite_use` gives the kept ones a use of their own.
 * 3. The fixtures (toilet, basin, shower, bath, kitchen run) that stood in a room knocked in of
 *    another use than the room's new one are taken out with it, unless `items` says otherwise.
 * 4. A door of a room knocked in that joins the room to a room, or the outside, it already has a
 *    door to is taken out (`doors one`, the default); the room's own doors are kept.
 * 5. The name, use, finishes and heating (`renameRoom`, with its lines on the checks), and the
 *    type fact as a merge writes it.
 * 6. What stands in the room is named, kept or taken out as `items` says (`withStanding`).
 *
 * The answer gives the beds, bathrooms, beds per bathroom and net floor per bed of the plan before
 * and after: Grid's own count of what is drawn (`planBeds`, `planAreas`), citing no document.
 *
 * Pure: a survey in, a patch out. The plan read is never changed: each step reads the plan after
 * the steps before as a new plan.
 */
import { indexPlan, itemKindDefinition, itemKindWord, itemRoom, roomShapes, type FinishSurface, type FloorPlan, type Item } from '@ongrid/floorplan/geometry'
import { english, joined, name as idName, num, said as sentence, type Joined, type MessageKey, type Values } from '@ongrid/floorplan/messages'
import type { RoomUse } from '@ongrid/floorplan/types/floorplan'
import { planAreas } from '../quantities/areas'
import { planBeds } from '../quantities/beds'
import { roomCalledById, sideNames, surveyPlan, type Survey } from '../quantities/survey'
import { planAfter } from './after'
import { emptyPatch, type Patch, type RoomChange } from './edits'
import { leftBehindByParking } from './fromParking'
import { mergeRooms, typeFactOf } from './merge'
import { EditRefused } from './refused'
import { renameRoom, type FinishOrNone, type UseOrNone } from './rename'
import { thenPatch } from './sequence'
import { withStanding, type StandingChoice } from './standing'

/** What becomes of the rooms that serve only the room: kept as they are, or knocked in too. */
export const ENSUITE_CHOICES = ['keep', 'merge'] as const
export type EnsuiteChoice = (typeof ENSUITE_CHOICES)[number]

/** What becomes of a door that joins the room to a room it already has a door to. */
export const DOOR_CHOICES = ['one', 'keep'] as const
export type DoorChoice = (typeof DOOR_CHOICES)[number]

/** The uses of a room that serves another: an ensuite bathroom or WC, a walk-in store, a utility room. */
const SERVING_USES: ReadonlySet<string> = new Set<RoomUse>(['bathroom', 'toilet', 'storage', 'utility'])

export interface ConvertRequest {
  readonly name?: string
  readonly use?: UseOrNone
  readonly finishes?: Partial<Record<FinishSurface, FinishOrNone>>
  readonly conditioned?: boolean
  /** The type fact's value, as a merge writes it. */
  readonly type?: string
  /** The rooms knocked into it, in order. */
  readonly with?: readonly string[]
  readonly ensuites?: EnsuiteChoice
  /** A use for the rooms that serve only it, which are kept. */
  readonly ensuiteUse?: RoomUse
  readonly doors?: DoorChoice
  readonly items?: Exclude<StandingChoice, 'move'>
  readonly itemKinds?: readonly string[]
}

/** The plan's beds and bathrooms, and the ratios the answer gives before and after. */
export interface PlanFigures {
  readonly beds: number
  readonly bathrooms: number
  readonly bedsPerBathroom: number | null
  readonly netPerBed: number | null
}

const r2 = (value: number): number => Math.round(value * 100) / 100

/** The beds as `planBeds` counts them, the rooms and zones used as bathrooms, and the net floor as `grid_areas` gives it. */
export function planFigures(survey: Survey): PlanFigures {
  const beds = planBeds(survey).total
  const bathrooms = survey.rooms.filter((room) => room.facts.use === 'bathroom').length
  const net = planAreas(survey).net
  return { beds, bathrooms, bedsPerBathroom: beds === 0 || bathrooms === 0 ? null : r2(beds / bathrooms), netPerBed: beds === 0 ? null : r2(net / beds) }
}

const refused = (key: MessageKey, values?: Values): EditRefused => new EditRefused(english(sentence(key, values)))
const say = (key: MessageKey, values?: Values): string => english(sentence(key, values))

/** The plan without its items: the walls and rooms of a step never depend on them, and what stands is named once, at the end. */
function withoutItems(plan: FloorPlan): FloorPlan {
  const copy = { ...plan }
  delete copy.items
  return copy
}

/** The rooms that serve only the rooms in `into`: every way in joins them to one of those. */
function servingOnly(survey: Survey, roomId: string, into: ReadonlySet<string>): string[] {
  const floor = survey.byId.get(roomId)?.facts.floor
  return survey.rooms
    .filter((room) => {
      const { id, use, zoneOf } = room.facts
      if (into.has(id) || zoneOf !== undefined || room.facts.floor !== floor || use === undefined || !SERVING_USES.has(use)) return false
      const ways = room.openings.filter((opening) => opening.type !== 'window')
      return ways.length > 0 && ways.every((opening) => sideNames(opening).every((side) => side === id || into.has(side)))
    })
    .map((room) => room.facts.id)
}

/** "2 × toilet and 1 × basin". */
function counted(items: readonly Item[]): Joined {
  const byKind = new Map<string, number>()
  for (const item of items) byKind.set(item.kind, (byKind.get(item.kind) ?? 0) + 1)
  return joined([...byKind].map(([kind, count]) => sentence('edit.standing.count', { count: num(String(count)), kind: itemKindWord(kind) })), 'join.comma', 'join.and')
}

const change = (before: number | null, after: number | null, unit?: 'area') => {
  const value = (figure: number | null) => (figure === null ? sentence('edit.convert.none') : unit === 'area' ? sentence('edit.convert.area', { area: num(figure.toFixed(2)) }) : num(String(figure)))
  return sentence('edit.convert.change', { before: value(before), after: value(after) })
}

export function convertRoom(survey: Survey, roomId: string, request: ConvertRequest): Patch {
  const plan = survey.plan
  const room = plan.rooms.find((r) => r.id === roomId)!
  const called = idName(room.name)
  /** The room as the answer calls it once changed. */
  const becomes = idName(request.name ?? room.name)
  const target = request.use === undefined ? room.use : request.use === 'none' ? undefined : request.use
  const useChanges = target !== room.use
  const asked = request.with !== undefined || request.ensuites !== undefined || request.ensuiteUse !== undefined || request.doors !== undefined || request.type !== undefined
  // A new name or finish alone is a rename, as it always was.
  if (!useChanges && !asked) return renameRoom(survey, roomId, request)

  const withIds = [...new Set(request.with ?? [])]
  if (withIds.includes(roomId)) throw refused('edit.convert.with.self', { room: called })
  if (request.ensuiteUse !== undefined && request.ensuites === 'merge') throw refused('edit.convert.ensuiteUse.merge', { room: called })
  const into = new Set([roomId, ...withIds])
  const ensuites = servingOnly(survey, roomId, into)
  if (ensuites.length === 0 && (request.ensuiteUse !== undefined || request.ensuites === 'merge')) throw refused('edit.convert.ensuites.none', { room: called })
  const mergeIn = [...withIds, ...(request.ensuites === 'merge' ? ensuites : [])]
  if (!useChanges && mergeIn.length === 0 && (request.items !== undefined || request.itemKinds !== undefined)) throw refused('edit.standing.useOnly')
  const names = (ids: readonly string[]): Joined => joined(ids.map((id) => idName(roomCalledById(survey, id))), 'join.comma', 'join.and')

  let patch: Patch = emptyPatch([])
  let now = survey
  const step = (make: (on: Survey) => Patch): void => {
    patch = thenPatch(patch, make(surveyPlan(withoutItems(now.plan))))
    now = surveyPlan(planAfter(plan, patch))
  }

  // 1 and 2: the rooms knocked in, one at a time, the room keeping its id, name and use until step 5.
  for (const other of mergeIn) {
    step((on) => {
      const kept = on.plan.rooms.find((r) => r.id === roomId)!
      return mergeRooms(on, roomId, other, { name: kept.name, ...(kept.use === undefined ? {} : { use: kept.use }), ...(request.type === undefined ? {} : { type: request.type }), doubledDoors: false })
    })
  }
  if (request.ensuites === 'merge') patch = { ...patch, said: [...patch.said, say('edit.convert.ensuites.merged', { rooms: names(ensuites), room: becomes })] }

  // 3: the fixtures of a room knocked in of another use.
  const fixturesRemoved: string[] = []
  if (request.items === undefined && mergeIn.length > 0 && (plan.items ?? []).length > 0) {
    const shapes = roomShapes(indexPlan(plan))
    const byRoom = new Map<string, Item[]>()
    for (const item of plan.items ?? []) {
      if (itemKindDefinition(item.kind)?.group !== 'fixture') continue
      const stood = itemRoom(item, shapes)
      if (stood === null || !mergeIn.includes(stood.id) || stood.use === target) continue
      byRoom.set(stood.id, [...(byRoom.get(stood.id) ?? []), item])
    }
    const lines: string[] = []
    for (const [from, items] of byRoom) {
      const was = plan.rooms.find((r) => r.id === from)?.use
      lines.push(say('edit.convert.fixtures', { items: counted(items), from: idName(roomCalledById(survey, from)), was: was ?? sentence('edit.convert.noUse'), room: becomes, use: target ?? sentence('edit.convert.noUse') }))
      fixturesRemoved.push(...items.map((item) => item.id))
    }
    if (fixturesRemoved.length > 0) step(() => ({ ...emptyPatch(lines), removeItems: new Set(fixturesRemoved) }))
  }

  // 4: a door a room knocked in brought, into a room the room has a door to already.
  const doorsRemoved: string[] = []
  if (mergeIn.length > 0) {
    const own = new Set(survey.byId.get(roomId)!.openings.map((opening) => opening.id))
    const byOther = new Map<string, string[]>()
    for (const opening of now.byId.get(roomId)?.openings ?? []) {
      if (opening.type !== 'door') continue
      const [a, b] = sideNames(opening)
      const other = a === roomId ? b : a
      if (other === roomId) continue
      byOther.set(other, [...(byOther.get(other) ?? []), opening.id])
    }
    const said: string[] = []
    const guessed: string[] = []
    for (const [other, doors] of byOther) {
      if (doors.length < 2) continue
      const ownDoors = doors.filter((id) => own.has(id))
      const keep = ownDoors.length > 0 ? ownDoors : [doors[0]!]
      const extra = doors.filter((id) => !keep.includes(id))
      if (extra.length === 0) continue
      const into = now.byId.has(other) ? idName(roomCalledById(now, other)) : sentence('edit.convert.outside')
      if (request.doors === 'keep') {
        guessed.push(say('edit.convert.doors.doubled', { room: becomes, count: num(String(doors.length)), other: into, doors: joined(doors.map((id) => idName(id)), 'join.comma', 'join.and'), kept: idName(keep[0]!) }))
        continue
      }
      for (const id of extra) said.push(say('edit.convert.doors.removed', { door: idName(id), room: becomes, kept: idName(keep[0]!), other: into }))
      doorsRemoved.push(...extra)
    }
    if (doorsRemoved.length > 0 || guessed.length > 0) step(() => ({ ...emptyPatch(said), guessed, removeOpenings: new Set(doorsRemoved) }))
  }

  // 5: the name, use, finishes and heating, as a rename makes them, then the type fact.
  const renaming = (request.name !== undefined && request.name !== room.name) || useChanges || request.finishes !== undefined || request.conditioned !== undefined
  if (renaming) {
    const asks = { ...(request.name === undefined ? {} : { name: request.name }), ...(request.use === undefined ? {} : { use: request.use }), ...(request.finishes === undefined ? {} : { finishes: request.finishes }), ...(request.conditioned === undefined ? {} : { conditioned: request.conditioned }) }
    step((on) => renameRoom(on, roomId, asks))
  }
  if (request.type !== undefined && mergeIn.length === 0) {
    const stated = now.plan.rooms.find((r) => r.id === roomId)!
    const fact = typeFactOf(stated)
    if (fact?.value !== request.type) {
      const line = fact === null ? say('edit.convert.type.new', { room: becomes, type: idName(request.type) }) : say('edit.convert.type.changed', { room: becomes, type: idName(request.type), was: idName(fact.value) })
      step(() => {
        const typed = emptyPatch([line])
        ;(typed.rooms as Map<string, RoomChange>).set(roomId, { properties: { ...(stated.properties ?? {}), [fact?.key ?? 'type']: request.type! } })
        return typed
      })
    }
  }

  // The rooms that serve only it, kept: given their own use, or named with the calls that change them.
  const keptEnsuites = request.ensuites === 'merge' ? [] : ensuites
  if (keptEnsuites.length > 0 && request.ensuiteUse !== undefined) {
    const use = request.ensuiteUse
    step(() => {
      const used = emptyPatch([say('edit.convert.ensuites.used', { rooms: names(keptEnsuites), room: becomes, use })])
      for (const id of keptEnsuites) (used.rooms as Map<string, RoomChange>).set(id, { use })
      return used
    })
  } else if (keptEnsuites.length > 0) {
    const listed = joined(keptEnsuites.map((id) => sentence('edit.convert.ensuite', { room: idName(roomCalledById(survey, id)), use: survey.byId.get(id)!.facts.use! })), 'join.comma', 'join.and')
    patch = { ...patch, guessed: [...(patch.guessed ?? []), say('edit.convert.ensuites.kept', { rooms: listed, room: becomes })] }
  }

  // 6: what stands in the room, named, kept or taken out as asked.
  const standing = { ...(request.items === undefined || request.items === 'keep' ? {} : { items: request.items }), ...(request.itemKinds === undefined ? {} : { itemKinds: request.itemKinds }) }
  if (request.items === 'keep' && request.itemKinds !== undefined) throw refused('edit.standing.kindsAlone')
  if (patch.said.length === 0) throw refused('edit.convert.nothing', { room: called })
  const done = useChanges || mergeIn.length > 0 ? withStanding(survey, patch, [roomId], standing) : patch
  const before = planFigures(survey)
  const after = planFigures(surveyPlan(planAfter(plan, done)))
  const figures = before.beds + before.bathrooms + after.beds + after.bathrooms > 0
    ? [say('edit.convert.figures', { beds: change(before.beds, after.beds), bathrooms: change(before.bathrooms, after.bathrooms), ratio: change(before.bedsPerBathroom, after.bedsPerBathroom), area: change(before.netPerBed, after.netPerBed, 'area') })]
    : []
  // WRT-99: what a garage keeps once it is a room people use.
  const parking = useChanges ? leftBehindByParking(survey, roomId, target, request.name ?? room.name, mergeIn) : null
  const ensuitesData = { rooms: ensuites, became: ensuites.length === 0 ? null : request.ensuites === 'merge' ? 'merged' : request.ensuiteUse !== undefined ? 'used' : 'kept' }
  return {
    ...done,
    said: [...done.said, ...(parking?.said ?? []), ...figures],
    extra: { ...(done.extra ?? {}), converted: { merged: mergeIn, ensuites: ensuitesData, doorsRemoved, fixturesRemoved, figures: { before, after }, ...(parking === null ? {} : { fromParking: parking.data }) } },
  }
}
