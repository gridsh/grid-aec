/**
 * CMD-131: what a drafter changed (`Reading`) made into one change of the plan, through the edits
 * the other tools make. Each step is worked out on the plan the steps before it leave and the
 * steps are made one patch (`thenPatch`, as CMD-69 does), so the read is written, checked and
 * undone once:
 *
 * 1. Each wall moved, by `moveRoomSide` on a room it bounds, named by its id: the walls that end on
 *    it follow, and its openings stay where they stand in the building.
 * 2. Each door, window and opening slid along its wall, or given its new width, height or sill.
 * 3. Each item moved or turned (`moveItem`), then the items taken out (`removeItems`).
 * 4. The openings taken out, the rooms renamed and renumbered, the columns moved.
 *
 * A step an edit refuses is left out and said, with the edit's reason; the rest goes on. A read
 * with nothing to change is refused, with what was not read. Pure: a survey and a reading in.
 */
import { tolerance, wallAxis, wallLength, type FloorPlan } from '@ongrid/floorplan/geometry'
import { name as nameValue, num } from '@ongrid/floorplan/messages'
import { planAfter } from '../edit/after'
import { emptyPatch, EditRefused, moveRoomSide, type OpeningChange, type Patch, type RoomChange } from '../edit/edits'
import { moveItem, removeItems } from '../edit/items'
import { thenPatch } from '../edit/sequence'
import { roomSide } from '../edit/sideNames'
import { surveyPlan, type Survey } from '../quantities/survey'
import { metresText } from '@ongrid/floorplan/geometry'
import type { ReadBack } from './readBack'
import { sayEn } from './refused'

const r6 = (value: number): number => Math.round(value * 1e6) / 1e6 + 0
const metres = (value: number): ReturnType<typeof num> => num(metresText(Math.abs(value)))

export function readBackPatch(survey: Survey, read: ReadBack): Patch {
  const { reading } = read
  const original: FloorPlan = survey.plan
  let combined = emptyPatch([])
  let now = survey
  const notRead = [...reading.notRead]
  const step = (make: (at: Survey) => Patch, refused: (why: string) => string): void => {
    try {
      combined = thenPatch(combined, make(now))
      now = surveyPlan(planAfter(original, combined))
    } catch (error) {
      if (!(error instanceof EditRefused)) throw error
      notRead.push(refused(error.message))
    }
  }

  // 1. The walls, each by a side of a room it bounds.
  for (const [id, d] of reading.walls) {
    const wall = original.walls.find((w) => w.id === id)!
    const room = now.plan.rooms.find((r) => r.boundary.includes(id) || (r.holes ?? []).some((hole) => hole.includes(id)))
    if (room === undefined || !now.byId.has(room.id)) {
      notRead.push(sayEn('readBack.wall.noRoom', { wall: nameValue(id), by: metres(d) }))
      continue
    }
    step((at) => {
      const out = roomSide(at, room.id, id).out
      const n = wallAxis(wall).normal
      const by = r6(d * (n.x * out.x + n.y * out.y))
      return moveRoomSide(at, room.id, id, by)
    }, (why) => sayEn('readBack.wall.refused', { wall: nameValue(id), why }))
  }

  // 2. The openings, on their walls as the moves leave them.
  for (const [id, change] of reading.openings) {
    step((at) => {
      const opening = at.plan.openings.find((o) => o.id === id)!
      const wall = at.plan.walls.find((w) => w.id === opening.wall)!
      const offset = r6(opening.offset + (change.along ?? 0))
      const width = change.width ?? opening.width
      if (offset < 0 || offset + width > wallLength(wall) + tolerance('readBackMoved')) throw new EditRefused(sayEn('readBack.opening.outside', { opening: nameValue(id), wall: nameValue(wall.id) }))
      const patch: OpeningChange = {
        ...(change.along === undefined ? {} : { offset, ...(opening.anchor === undefined ? {} : { anchor: null }) }),
        ...(change.width === undefined ? {} : { width: r6(change.width) }),
        ...(change.height === undefined ? {} : { height: r6(change.height) }),
        ...(change.sill === undefined ? {} : { sill: r6(change.sill) }),
      }
      const said: string[] = []
      if (change.along !== undefined) said.push(sayEn(change.along > 0 ? 'readBack.opening.slid.end' : 'readBack.opening.slid.start', { opening: nameValue(id), by: metres(change.along), wall: nameValue(wall.id) }))
      for (const field of ['width', 'height', 'sill'] as const) {
        const value = change[field]
        if (value !== undefined) said.push(sayEn(`readBack.opening.${field}`, { opening: nameValue(id), value: metres(value) }))
      }
      return { ...emptyPatch(said), openings: new Map([[id, patch]]) }
    }, (why) => why)
  }

  // 3. The items, moved or turned, then those taken out.
  for (const [id, place] of reading.items) {
    step((at) => moveItem(at, { id, at: [r6(place.at[0]), r6(place.at[1])], turn: r6(place.turn) }), (why) => sayEn('readBack.item.refused', { item: nameValue(id), why }))
  }
  if (reading.removeItems.size > 0) step((at) => removeItems(at, { ids: [...reading.removeItems] }), (why) => why)

  // 4. The openings taken out, the rooms, the columns.
  if (reading.removeOpenings.size > 0) {
    const ids = [...reading.removeOpenings]
    step(() => ({ ...emptyPatch(ids.map((id) => sayEn('readBack.opening.removed', { opening: nameValue(id) }))), removeOpenings: new Set(ids) }), (why) => why)
  }
  for (const [id, change] of reading.rooms) {
    const room = original.rooms.find((r) => r.id === id)!
    const roomChange: RoomChange = { ...(change.name === undefined ? {} : { name: change.name }), ...(change.number === undefined ? {} : { number: change.number }) }
    const said = [
      ...(change.name === undefined ? [] : [sayEn('readBack.room.renamed', { room: nameValue(room.name || id), name: nameValue(change.name) })]),
      ...(change.number === undefined ? [] : [sayEn('readBack.room.numbered', { room: nameValue(change.name ?? (room.name || id)), number: nameValue(change.number) })]),
    ]
    step(() => ({ ...emptyPatch(said), rooms: new Map([[id, roomChange]]) }), (why) => why)
  }
  const columns = new Map<string, Readonly<Record<string, unknown>>>()
  const columnsSaid: string[] = []
  for (const [id, place] of reading.columns) {
    const column = (original.columns ?? []).find((c) => c.id === id)!
    columns.set(id, { at: [r6(place.at[0]), r6(place.at[1])], ...(place.turn === null ? {} : { turn: r6(place.turn) }) })
    columnsSaid.push(sayEn('readBack.column.moved', { column: nameValue(id), by: metres(Math.hypot(place.at[0] - column.at[0], place.at[1] - column.at[1])) }))
  }

  const changed = combined.said.length + columnsSaid.length
  const unnamed = [...read.unnamed].map(([layer, count]) => sayEn('readBack.unnamed', { count, layer: nameValue(layer) }))
  if (changed === 0) throw new EditRefused(sayEn('readBack.nothing', { file: nameValue(read.shown), lines: [...notRead, ...unnamed].join(' ') }))
  const said = [sayEn('readBack.read', { file: nameValue(read.shown), count: changed }), ...combined.said, ...columnsSaid, ...notRead, ...unnamed, sayEn('readBack.against', {})]
  return {
    ...combined,
    said,
    ...(columns.size === 0 ? {} : { parts: new Map([['columns', columns]]) }),
    extra: { readBack: { file: read.shown, format: read.format, notRead, unnamed: Object.fromEntries(read.unnamed) } },
  }
}
