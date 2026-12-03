/**
 * SHT-46: the client sheet's finishes pages, when the plan names any finish: each finish of each
 * surface with its quantity and the rooms it covers, then each room's finishes with its floor
 * area. Every figure is `planFinishes`' (CNT-15, CNT-51), as `grid_schedule of=finishes` gives it;
 * nothing is measured here.
 */
import type { MessageKey } from '@ongrid/floorplan/messages'
import { planFinishes, type FinishQuantities, type FinishSurface } from '../quantities/finishes'
import type { Survey } from '../quantities/survey'
import type { Body, SheetRow, SheetUnits, Words } from './pages'

/** The most rooms a finish's row names; the rest are counted. */
const ROOMS_NAMED = 6

const surfaceWord = (surface: FinishSurface, w: Words): string => w.say(`tool.finishes.total.${surface}` as MessageKey)

/** A surface's quantity in the sheet's units: an area, or skirting's length. */
function quantityText(surface: FinishSurface, quantity: number, units: SheetUnits): string {
  return surface === 'skirting' ? units.length(quantity) : `${units.area(quantity)} ${units.areaUnit}`
}

/** Whether the plan names a finish anywhere: the pages are printed only then. */
export function namesFinishes(finishes: FinishQuantities): boolean {
  return finishes.totals.some((total) => total.finish !== null)
}

/** The finishes pages of a client sheet; none when the plan names no finish. */
export function finishesBodies(survey: Survey, title: string, units: SheetUnits, w: Words): Body[] {
  const finishes = planFinishes(survey)
  if (!namesFinishes(finishes)) return []
  const names = new Map(finishes.rows.map((row) => [row.id, row.name]))
  const roomsText = (ids: readonly string[]): string => {
    const named = ids.slice(0, ROOMS_NAMED).map((id) => names.get(id) ?? id).join(w.say('join.comma'))
    return ids.length > ROOMS_NAMED ? w.say('sheet.finishes.roomsMore', { rooms: named, count: ids.length - ROOMS_NAMED }) : named
  }
  const totalRows: SheetRow[] = finishes.totals.map((total) => ({
    name: w.say('sheet.finishes.row', { surface: surfaceWord(total.surface, w), finish: total.finish ?? w.say('sheet.finishes.notStated') }),
    detail: total.rooms.length === 0 ? null : roomsText(total.rooms),
    area: quantityText(total.surface, total.quantity, units),
  }))
  const roomName = (id: string): string => names.get(id) ?? id
  const roomRows: SheetRow[] = finishes.rows
    .filter((row) => Object.values(row.surfaces).some((s) => s.finish !== null) || row.bands.length + row.faces.length > 0 || row.noSkirting)
    .map((row) => {
      const stated = (Object.entries(row.surfaces) as [FinishSurface, { finish: string | null }][])
        .filter(([, s]) => s.finish !== null)
        .map(([surface, s]) => w.say('sheet.finishes.row', { surface: surfaceWord(surface, w), finish: s.finish! }))
      const own = row.bands.length + row.faces.length
      return {
        name: row.zoneOf === null ? row.name : w.say('sheet.finishes.zoneOf', { zone: row.name, room: roomName(row.zoneOf) }),
        detail: [...stated, ...(row.noSkirting ? [w.say('tool.schedule.finishes.noSkirting')] : []), ...(own > 0 ? [w.say('sheet.finishes.own', { count: own })] : [])].join(w.say('join.comma')) || null,
        area: units.area(row.surfaces.floor.quantity),
      }
    })
  const body = (pageTitle: string, heading: string, rows: readonly SheetRow[], note: string | null): Body => ({
    kind: 'finishes', floor: null, topLine: `${title} / ${pageTitle}`, title: pageTitle, subtitle: null,
    paragraphs: [], figures: [], picture: null, notes: [],
    table: { heading, rows, total: null, note },
  })
  return [
    body(w.say('sheet.finishes'), w.say('sheet.finishes.heading'), totalRows, w.say('sheet.finishes.rule')),
    ...(roomRows.length === 0 ? [] : [body(w.say('sheet.finishes.byRoom'), w.say('sheet.finishes.byRoom.heading', { unit: units.areaUnit }), roomRows, null)]),
  ]
}
