/**
 * SHT-66: the one title block of every sheet of a construction set, as a drafting office draws
 * one: the project (with its site's name and address), the client and architect when the words
 * give them, the sheet's title, its scale, date and revision, its status, who drew and who
 * checked it, and the sheet number, largest, at its foot. Every family's pages use it, the plans
 * through `drawingSheet.ts`'s `block` hook and the others through `page.ts`.
 *
 * The number is written once the set is numbered: the block is laid out with a placeholder that
 * `page.ts` replaces (`NUMBER_PLACEHOLDER`), so a number never changes the block's size.
 * Black on white: no grey, no fill.
 *
 * SHT-74: over the project, the revision table when the plan has issues: each issue's letter, day,
 * description and who issued it, oldest first. The sheet's own letter is written once the set
 * knows what each issue changed: the block is laid out with `REVISION_PLACEHOLDER` in the
 * revision's cell, which `revisions.ts` replaces.
 */
import { limit } from '@ongrid/floorplan/geometry/tolerances'
import { say, type Language } from '@ongrid/floorplan/messages'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { lead, LINE, textNode, wrap, type MeasureText, type TitleBlock } from '../drawingSheet'
import { SET_INK } from './look'

/** What the block says. Empty values print their label only, for a person to fill by hand. */
export interface SetBlockWords {
  readonly project: string
  readonly client: string | null
  readonly architect: string | null
  readonly title: string
  readonly scale: string
  readonly date: string
  readonly revision: string
  readonly status: string
  readonly drawnBy: string
  readonly checkedBy: string
  /** SHT-74: the revision table's rows, oldest first; none (or empty) leaves the table out. */
  readonly revisions?: readonly SetRevisionRow[]
}

/** SHT-74: one row of the revision table, as written. */
export interface SetRevisionRow {
  readonly letter: string
  readonly date: string
  readonly description: string
  readonly by: string
}

/** SHT-74: stands for the sheet's revision letter until the set knows it. */
export const REVISION_PLACEHOLDER = '\u2063revision\u2063'

/** Stands for the sheet number until the set is numbered. */
export const NUMBER_PLACEHOLDER = '⁣number⁣'

/** The block's width on every page, in millimetres. */
export const SET_BLOCK_WIDTH = 120

/** FIX-10: the labels are never under Grid's own least text (`sheetTextLeast`); the block's height follows. */
const SIZE = { label: Math.max(1.8, limit('sheetTextLeast')), value: 2.8, project: 4.5, title: 4, number: 9 } as const
const PAD = 1.4

const n = (value: number): string => String(Math.round(value * 1000) / 1000)
const rule = (x1: number, y1: number, x2: number, y2: number): SvgNode => el('line', { x1: n(x1), y1: n(y1), x2: n(x2), y2: n(y2), stroke: SET_INK, 'stroke-width': n(LINE.rule) })

interface Cell { readonly label: string; readonly value: string; readonly size: number; readonly bold?: boolean; readonly part?: string }

/** A row of cells sharing the block's width equally: each cell's label above its value, wrapped to the cell. */
function rowOf(measure: MeasureText, cells: readonly Cell[], width: number): { height: number; nodes: (x: number, y: number) => SvgNode[] } {
  const share = width / cells.length
  const laid = cells.map((cell) => ({ cell, lines: cell.value === '' ? [] : wrap(measure, cell.value, cell.size, share - 2 * PAD, cell.bold === true) }))
  const height = Math.max(...laid.map(({ cell, lines }) => PAD + lead(SIZE.label) + Math.max(1, lines.length) * lead(cell.size) + 0.6))
  return {
    height,
    nodes: (x, y) => laid.flatMap(({ cell, lines }, i) => {
      const left = x + i * share
      const label = textNode(left + PAD, y + PAD + SIZE.label, SIZE.label, cell.label.toUpperCase())
      const values = lines.map((line, k) => textNode(left + PAD, y + PAD + lead(SIZE.label) + (k + 1) * lead(cell.size) - 0.3 * cell.size, cell.size, line, {
        ...(cell.bold === true ? { 'font-weight': 600 } : {}),
        ...(cell.part === undefined ? {} : { 'data-part': cell.part }),
      }))
      return [...(i === 0 ? [] : [rule(left, y, left, y + height)]), label, ...values]
    }),
  }
}

/** SHT-74: the revision table's columns: their shares of the block's width. */
const REVISION_SHARES = [1, 2.4, 5.2, 2.2] as const
const REVISION_TEXT = Math.max(2.2, limit('sheetTextLeast'))

/** SHT-74: the revision table: a row of labels, then one row an issue, each cell wrapped to its column. */
function revisionTable(measure: MeasureText, rows: readonly SetRevisionRow[], width: number, language: Language): { height: number; nodes: (x: number, y: number) => SvgNode[] } {
  const whole = REVISION_SHARES.reduce((sum, share) => sum + share, 0)
  const widths = REVISION_SHARES.map((share) => (width * share) / whole)
  const labels = (['sheet.set.revisions.letter', 'sheet.set.revisions.date', 'sheet.set.revisions.description', 'sheet.set.revisions.by'] as const).map((key) => say(language, key).toUpperCase())
  const head = PAD + lead(SIZE.label)
  const laid = rows.map((row) => {
    const cells = [row.letter, row.date, row.description, row.by].map((value, i) => (value === '' ? [] : wrap(measure, value, REVISION_TEXT, widths[i]! - 2 * PAD, i === 0)))
    return { row, cells, height: Math.max(1, ...cells.map((lines) => lines.length)) * lead(REVISION_TEXT) + 0.8 }
  })
  const height = head + laid.reduce((sum, one) => sum + one.height, 0) + 0.6
  return {
    height,
    nodes: (x, y) => {
      const lefts = widths.map((_, i) => x + widths.slice(0, i).reduce((sum, w) => sum + w, 0))
      const out: SvgNode[] = labels.map((text, i) => textNode(lefts[i]! + PAD, y + PAD + SIZE.label, SIZE.label, text))
      out.push(...lefts.slice(1).map((left) => rule(left, y, left, y + height)))
      let top = y + head
      for (const { row, cells, height: rowHeight } of laid) {
        out.push(el('g', { 'data-part': 'revision-row', 'data-letter': row.letter }, cells.flatMap((lines, i) => lines.map((line, k) => textNode(lefts[i]! + PAD, top + (k + 1) * lead(REVISION_TEXT) - 0.3 * REVISION_TEXT, REVISION_TEXT, line, i === 0 ? { 'font-weight': 600 } : {})))))
        top += rowHeight
      }
      return out
    },
  }
}

/** The set's title block, `width` millimetres wide, its labels in the set's language. */
export function setTitleBlock(measure: MeasureText, words: SetBlockWords, width: number, language: Language): TitleBlock {
  const label = (key: Parameters<typeof say>[1]): string => say(language, key)
  const table = words.revisions === undefined || words.revisions.length === 0 ? [] : [revisionTable(measure, words.revisions, width, language)]
  const rows = [
    [{ label: label('sheet.block.project'), value: words.project, size: SIZE.project, bold: true }],
    ...(words.client === null && words.architect === null ? [] : [[
      ...(words.client === null ? [] : [{ label: label('sheet.block.client'), value: words.client, size: SIZE.value }]),
      ...(words.architect === null ? [] : [{ label: label('sheet.block.architect'), value: words.architect, size: SIZE.value }]),
    ]]),
    [{ label: label('sheet.block.title'), value: words.title, size: SIZE.title, bold: true, part: 'sheet-title' }],
    [
      { label: label('sheet.block.scale'), value: words.scale, size: SIZE.value },
      { label: label('sheet.block.date'), value: words.date, size: SIZE.value },
      { label: label('sheet.block.revision'), value: words.revision, size: SIZE.value, part: 'sheet-revision' },
    ],
    [
      { label: label('sheet.block.status'), value: words.status, size: SIZE.value },
      { label: label('sheet.block.drawnBy'), value: words.drawnBy, size: SIZE.value },
      { label: label('sheet.block.checkedBy'), value: words.checkedBy, size: SIZE.value },
    ],
    [{ label: label('sheet.block.sheet'), value: NUMBER_PLACEHOLDER, size: SIZE.number, bold: true, part: 'sheet-number' }],
  ].map((cells) => rowOf(measure, cells, width))
  rows.unshift(...table)
  const height = rows.reduce((sum, row) => sum + row.height, 0)
  return {
    width,
    height,
    nodes: (x, y) => {
      const out: SvgNode[] = [el('rect', { 'data-part': 'title-block', x: n(x), y: n(y), width: n(width), height: n(height), fill: 'none', stroke: SET_INK, 'stroke-width': n(LINE.frame) })]
      let top = y
      rows.forEach((row, i) => {
        if (i > 0) out.push(rule(x, top, x + width, top))
        out.push(...row.nodes(x, top))
        top += row.height
      })
      return out
    },
  }
}
