/**
 * SHT-66: a table drawn as lines and text in paper millimetres, for the set's index and
 * schedules: a heading over it, a row of column heads, and its rows, each cell wrapped to its
 * column. A table longer than its area goes on over as many areas as it takes, its heads again on
 * each. Black on white.
 *
 * Pure: the text is measured by the caller's `MeasureText`.
 */
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { lead, LINE, textNode, wrap, type MeasureText } from '../drawingSheet'
import { SET_INK } from './look'
import type { SetArea } from './page'

export interface SetColumn {
  readonly heading: string
  /** Its share of the table's width. */
  readonly share: number
  /** A figure's column reads from the right. */
  readonly align?: 'start' | 'end'
  /** QAR-24: what its cells are, written on each row's text as its `data-part`, for a reader of the page; the layout is the same. */
  readonly part?: string
}

export interface SetRow {
  readonly cells: readonly string[]
  /** A total, in bold over a heavier rule. */
  readonly total?: boolean
  /** SHT-99: what each of its cells is, written on its text as its `data-part`, over the column's: a total's count, for `grid ci` to hold to the rows. */
  readonly parts?: readonly (string | undefined)[]
}

export const TABLE_TEXT = 2.5
const HEADING = 4.5
const CELL_PAD = 1.2

const n = (value: number): string => String(Math.round(value * 1000) / 1000)
const rule = (x1: number, y: number, x2: number, width: number): SvgNode => el('line', { x1: n(x1), y1: n(y), x2: n(x2), y2: n(y), stroke: SET_INK, 'stroke-width': n(width) })

interface LaidRow { readonly lines: readonly (readonly string[])[]; readonly height: number; readonly bold: boolean; readonly parts?: readonly (string | undefined)[] }

function layRow(measure: MeasureText, cells: readonly string[], widths: readonly number[], bold: boolean, parts?: readonly (string | undefined)[]): LaidRow {
  const lines = widths.map((width, i) => (cells[i] ?? '') === '' ? [] : wrap(measure, cells[i]!, TABLE_TEXT, width - 2 * CELL_PAD, bold))
  return { lines, height: Math.max(1, ...lines.map((cell) => cell.length)) * lead(TABLE_TEXT) + 2 * CELL_PAD, bold, ...(parts === undefined ? {} : { parts }) }
}

function rowNodes(row: LaidRow, columns: readonly SetColumn[], widths: readonly number[], x: number, y: number, body = false): SvgNode[] {
  let left = x
  const out: SvgNode[] = []
  row.lines.forEach((lines, i) => {
    const end = columns[i]!.align === 'end'
    const part = row.parts?.[i] ?? (body && !row.bold ? columns[i]!.part : undefined)
    lines.forEach((line, k) => out.push(textNode(end ? left + widths[i]! - CELL_PAD : left + CELL_PAD, y + CELL_PAD + (k + 1) * lead(TABLE_TEXT) - 0.3 * TABLE_TEXT, TABLE_TEXT, line, {
      ...(end ? { 'text-anchor': 'end' } : {}),
      ...(row.bold ? { 'font-weight': 600 } : {}),
      ...(part === undefined ? {} : { 'data-part': part }),
    })))
    left += widths[i]!
  })
  return out
}

/**
 * The table laid out over areas of the size given: the nodes of each area, in order, at the
 * area's place. `heading` heads the first area, and `continued` the others. SHT-75: `next`, when
 * given, is the area of every page after the first, of the same width (a table that starts lower
 * on its first page, under other text).
 */
export function tableAreas(measure: MeasureText, heading: string, continued: string, columns: readonly SetColumn[], rows: readonly SetRow[], first: SetArea, next: SetArea = first): SvgNode[][] {
  const whole = columns.reduce((sum, column) => sum + column.share, 0)
  const widths = columns.map((column) => (first.width * column.share) / whole)
  const head = layRow(measure, columns.map((column) => column.heading), widths, true)
  const body = rows.map((row) => layRow(measure, row.cells, widths, row.total === true, row.parts))
  const titleHeight = lead(HEADING) + 2
  const pages: SvgNode[][] = []
  let at = 0
  do {
    const area = pages.length === 0 ? first : next
    const title = pages.length === 0 ? heading : continued
    const nodes: SvgNode[] = [textNode(area.x, area.y + HEADING, HEADING, title, { 'font-weight': 600, 'data-part': 'table-heading' })]
    let y = area.y + titleHeight
    nodes.push(rule(area.x, y, area.x + area.width, LINE.frame), ...rowNodes(head, columns, widths, area.x, y))
    y += head.height
    nodes.push(rule(area.x, y, area.x + area.width, LINE.frame))
    const start = at
    while (at < body.length && (y + body[at]!.height <= area.y + area.height || at === start)) {
      const row = body[at]!
      if (row.bold) nodes.push(rule(area.x, y, area.x + area.width, LINE.frame))
      nodes.push(...rowNodes(row, columns, widths, area.x, y, true))
      y += row.height
      nodes.push(rule(area.x, y, area.x + area.width, LINE.rule))
      at++
    }
    pages.push(nodes)
  } while (at < body.length)
  return pages
}
