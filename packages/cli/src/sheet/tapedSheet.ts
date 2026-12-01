/**
 * SHT-31: the lengths taped on site, against the drawing, as a page of the check sheet. Every
 * taped length is listed, the ones that differ first, then the ones that cannot be measured, then
 * the ones that agree, each in the rows `tapedLengths` gives (`taped/table.ts`), worded by the
 * record's own sentences. The sheet measures nothing of its own. The check sheet's first page
 * says how many differ, so a sheet that finds nothing else never reads as clean while a tape is out.
 */
import { fixedText, tapedFiguresSaid, tapedMissingSaid, tapedWhatSaid, tapedWithinSaid, type TapedRow } from '@ongrid/floorplan/geometry'
import { name, num, sayValue, type MessageKey, type Values } from '@ongrid/floorplan/messages'
import type { Language } from '@ongrid/floorplan/messages'
import type { LoadedPlan } from '../command/plan'
import { tapedRows } from '../taped/table'
import type { Body, SheetRow, SheetTable } from './pages'

/** The words a taped page needs: the sheet's own `say`, and its language. */
export interface TapedWords {
  readonly language: Language
  readonly say: (key: MessageKey, values?: Values) => string
}

const rank = (row: TapedRow): number => (row.state === 'differs' ? 0 : row.state === 'not-measured' ? 1 : 2)

/** The rows in the order the page lists them: differing, then not measured, then agreeing; the plan's order within each. */
export function tapedOrder(rows: readonly TapedRow[]): TapedRow[] {
  return [...rows].sort((a, b) => rank(a) - rank(b) || a.index - b.index)
}

/** Drawn less taped to the millimetre, signed unless it is none: `+0.082`, `-0.105`. */
function offText(off: number, w: TapedWords): string {
  const text = fixedText(Math.abs(off), 3)
  const signed = Number(text) === 0 ? text : `${off > 0 ? '+' : '-'}${text}`
  return w.say('issue.part.metres', { n: num(signed) })
}

function countOf(rows: readonly TapedRow[]): { differ: number; missing: number } {
  return { differ: rows.filter((r) => r.state === 'differs').length, missing: rows.filter((r) => r.state === 'not-measured').length }
}

/** The line on the check sheet's first page when some taped length differs or cannot be measured; none otherwise. */
export function tapedNote(loaded: LoadedPlan, w: TapedWords): string[] {
  const rows = tapedRows(loaded.plan)
  const { differ, missing } = countOf(rows)
  if (differ === 0 && missing === 0) return []
  return [w.say('sheet.taped.summary', { total: rows.length, differ, missing })]
}

/** The check sheet's taped page; none for a plan that keeps no taped length. */
export function tapedBodies(loaded: LoadedPlan, title: string, w: TapedWords): Body[] {
  const rows = tapedRows(loaded.plan)
  if (rows.length === 0) return []
  const { differ, missing } = countOf(rows)
  const heading = w.say('sheet.taped')
  const said = (row: TapedRow): SheetRow => {
    const room = name(row.roomName)
    const what = w.say('report.taped.row', { room, what: tapedWhatSaid(row) })
    const why = tapedMissingSaid(row)
    const state = row.state === 'not-measured'
      ? w.say('report.taped.state.not-measured', { why: why ?? '' })
      : w.say(`report.taped.state.${row.state}` as MessageKey, { within: tapedWithinSaid(row) })
    return {
      name: what,
      detail: row.state === 'not-measured' ? state : `${state}${w.say('join.comma')}${sayValue(w.language, tapedFiguresSaid(row))}`,
      area: row.off === null ? w.say('sheet.notMeasured') : offText(row.off, w),
    }
  }
  const table: SheetTable = {
    heading: w.say('sheet.taped.heading', { total: rows.length, differ, missing }),
    rows: tapedOrder(rows).map(said),
    total: null,
    note: w.say('sheet.taped.rule'),
  }
  return [{
    kind: 'summary', floor: null, topLine: `${title} / ${heading}`, title: heading, subtitle: null,
    paragraphs: [], figures: [], picture: null, notes: [], table,
  }]
}
