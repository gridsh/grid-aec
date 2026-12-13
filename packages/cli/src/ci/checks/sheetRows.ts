/**
 * SHT-99: every total a table of the construction set prints that counts its rows counts them, as
 * the set prints them (`sheet/set/printed.ts`):
 *
 * - `sheet/rows-miscounted`: the room schedule's total (`ROOMS_COUNT`) against its rows, each
 *   by its number (`ROOM_ROW_MARK`); the door and window schedule's (`OPENINGS_COUNT`, its doors,
 *   windows and openings added up) against its rows, each by its mark (`SCHEDULE_ROW_MARK`); and
 *   the take-off's count of wall segments (`TAKEOFF_SEGMENTS_COUNT`) against its segments' rows,
 *   each by its tag (`TAKEOFF_ROW_TAG`). A table goes on over as many sheets as it takes: its rows
 *   are counted on all of them, and the finding names the sheet its total is on.
 *
 * A total that does not count what it closes contradicts the table it is in, and fails.
 */
import { name, num, said, type MessageKey } from '@ongrid/floorplan/messages'
import { OPENINGS_COUNT, ROOM_ROW_MARK, ROOMS_COUNT, SCHEDULE_ROW_MARK } from '../../sheet/set/schedules'
import { TAKEOFF_ROW_TAG, TAKEOFF_SEGMENTS_COUNT } from '../../sheet/set/takeoff'
import type { CiCheck, CiSheet } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { builtSheets, sheetLabel, sheetWhere } from './sheetCommon'

/** The tables whose totals count their rows: the part each row's text carries, and the part its total's. */
export const COUNTED_TABLES = [
  { table: 'rooms', row: ROOM_ROW_MARK, total: ROOMS_COUNT, all: false },
  { table: 'openings', row: SCHEDULE_ROW_MARK, total: OPENINGS_COUNT, all: true },
  { table: 'segments', row: TAKEOFF_ROW_TAG, total: TAKEOFF_SEGMENTS_COUNT, all: false },
] as const

/**
 * The whole numbers a text writes, in order, a figure's group marks read through: `7 rooms, 6 in
 * the area` is 7 and 6, `1,204 rooms` is 1204.
 */
export function countsIn(text: string): number[] {
  return [...text.matchAll(/\d{1,3}(?:[,.   ]\d{3})+(?!\d)|\d+/g)].map((m) => Number(m[0].replace(/\D/g, '')))
}

/** The count a total prints: its first whole number, or, for a total of several kinds (2 doors, 5 windows, 0 openings), all of them added up. */
function printedCount(text: string, all: boolean): number | null {
  const counts = countsIn(text)
  if (counts.length === 0) return null
  return all ? counts.reduce((sum, n) => sum + n, 0) : counts[0]!
}

export function miscountedRows(sheets: readonly CiSheet[]): CiFinding[] {
  return COUNTED_TABLES.flatMap(({ table, row, total, all }) => {
    const rows = sheets.reduce((sum, sheet) => sum + sheet.printed.texts.filter((text) => text.parts[0] === row).length, 0)
    return sheets.flatMap((sheet) => sheet.printed.texts.filter((text) => text.parts[0] === total).flatMap((text) => {
      const printed = printedCount(text.text, all)
      if (printed === null || printed === rows) return []
      return [finding({
        code: 'sheet/rows-miscounted',
        severity: 'fail',
        where: [sheetWhere(sheet)],
        about: sheetLabel(sheet),
        found: words('ci.found.rowsMiscounted', { what: said(`ci.rows.${table}` as MessageKey), total: name(text.text), printed: num(String(printed)), rows: num(String(rows)) }),
        fits: words('ci.fits.rowsMiscounted', { rows: num(String(rows)) }),
        fix: fixOf('sheet/rows-miscounted'),
      })]
    }))
  })
}

export const sheetRowsCheck: CiCheck = {
  name: words('ci.check.sheetRows'),
  sheets: true,
  run(context) {
    const sheets = builtSheets(context)
    return sheets === null ? [] : miscountedRows(sheets)
  },
}
