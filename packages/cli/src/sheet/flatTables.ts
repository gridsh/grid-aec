/**
 * SHT-58: each flat's areas on a client sheet, when the plan lists its flats.
 *
 * The cover has one table of the flats, one row each, and the rooms in no flat apart as the common
 * parts. A floor page lists its rooms by flat: a flat's rooms, then the flat's area on this floor
 * (a duplex has one per level), then the common parts the same way. Neither adds a flat to the
 * common parts: that figure is nobody's. Pure: every figure is `planAreas`'. The sheet's pages
 * (`pages.ts`) decide when to use these and write the rooms' rows (`tableOf`).
 */
import type { MessageKey, Values } from '@ongrid/floorplan/messages'
import type { FloorAreas, PlanAreas } from '../quantities/areas'
import type { SheetRow, SheetTable, SheetUnits, Words } from './pages'

/** The part of `Words` and `SheetUnits` this module reads. */
type Say = (key: MessageKey, values?: Values) => string

/** Whether a room is in its floor's net: the rooms a flat's area adds up. */
function inNet(r: FloorAreas['rooms'][number]): boolean {
  return r.zoneOf === undefined && r.countedWith === undefined && r.outdoor === undefined && r.void !== true
}

/** The flats' table for the cover: a row per flat, then the common parts; no total. */
export function flatsTable(areas: PlanAreas, floorName: (id: string) => string, units: SheetUnits, w: Words): SheetTable | null {
  if (areas.flats.length === 0 || areas.notInFlats === null) return null
  const say: Say = w.say
  const rows: SheetRow[] = areas.flats.map((flat) => {
    const levels = flat.floors.length > 1 ? flat.floors.map((floor) => say('sheet.flats.level', { floor: floorName(floor), area: units.area(flat.byFloor[floor] ?? 0) })) : []
    const parts = [...(flat.typeName === null ? [] : [flat.typeName]), ...levels]
    return { name: flat.name, detail: parts.length === 0 ? null : parts.join(say('join.comma')), area: `${units.area(flat.net)}` }
  })
  rows.push({ name: say('sheet.flats.common'), detail: null, area: units.area(areas.notInFlats) })
  return { heading: say('sheet.flats', { unit: units.areaUnit }), rows, total: null, note: say('sheet.flats.note') }
}

/**
 * A floor page's rooms by flat. `ownerOf` says which flat a room is in (null for none) and
 * `tableOf` writes a group's rows and its total as the sheet writes a floor's. Null when no
 * room of the floor is in a flat.
 */
export function floorFlatTable(
  floor: FloorAreas, areas: PlanAreas, ownerOf: (room: string) => string | null,
  tableOf: (slice: FloorAreas) => SheetTable, w: Words, units: SheetUnits,
): SheetTable | null {
  const say: Say = w.say
  const groups = new Map<string | null, FloorAreas['rooms'][number][]>()
  for (const room of floor.rooms) {
    const owner = areas.flats.some((f) => f.id === ownerOf(room.id)) ? ownerOf(room.id) : null
    groups.set(owner, [...(groups.get(owner) ?? []), room])
  }
  if ([...groups.keys()].every((owner) => owner === null)) return null
  const rows: SheetRow[] = []
  const order: (string | null)[] = [...areas.flats.map((f) => f.id).filter((id) => groups.has(id)), ...(groups.has(null) ? [null] : [])]
  for (const owner of order) {
    const rooms = groups.get(owner)!
    const slice: FloorAreas = { ...floor, rooms, net: rooms.filter(inNet).reduce((sum, r) => sum + (r.net ?? 0), 0) }
    const table = tableOf(slice)
    const flat = owner === null ? undefined : areas.flats.find((f) => f.id === owner)
    const name = flat === undefined ? say('sheet.flats.common') : flat.name
    rows.push({ name, detail: flat?.typeName ?? null, area: '' })
    rows.push(...table.rows)
    rows.push({ name: flat === undefined ? say('sheet.flats.commonHere') : say('sheet.flats.onFloor', { flat: name }), detail: null, area: table.total?.area ?? '' })
  }
  return { heading: say('sheet.flats.rooms', { unit: units.areaUnit }), rows, total: null, note: say('areas.measure.net.measures') }
}
