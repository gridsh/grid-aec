/**
 * SHT-84: the tables a composed page writes, read from the texts the parts file holds
 * (`pagesRead.ts`), for the checks that read a schedule's rows: the tags it lists, the counts in
 * them, and any list of rows a page writes. Only the page's own texts are read, not a part's, and
 * only those written level.
 *
 * - **A row** is two or more texts on one line: their middles no further apart, up and down, than
 *   `pagesRowSame` of the smaller text's size, and each no further than `pagesCellGapMost` from
 *   the one before it, left to right. Texts on one line further apart than that are rows of two
 *   tables side by side. Each text of a row is a **cell**, left to right.
 * - **A table** is two or more rows one under the other: each row's middle no further below the
 *   last row's than `pagesRowPitchMost` times their text's size, and its first cell starting
 *   within `pagesColumnSame` of where the table's first column starts. Its first row is the top one.
 *
 * Pure: a page in, its tables out.
 */
import { limit, tolerance } from '@ongrid/floorplan/geometry'
import type { ComposedPage, ComposedText } from './pagesRead'

export interface TableRow {
  /** Its cells, left to right. */
  readonly cells: readonly ComposedText[]
  /** The middle of its line, up and down, on the page. */
  readonly y: number
  /** Its largest text's size. */
  readonly size: number
}

export interface PageTable {
  /** Its rows, top to bottom. */
  readonly rows: readonly TableRow[]
}

const middleY = (text: ComposedText): number => (text.box[1] + text.box[3]) / 2

/** The page's rows: its own level texts on one line, split where they stand too far apart. */
export function pageRows(page: ComposedPage): TableRow[] {
  const texts = page.texts
    .filter((text) => text.part === undefined && (text.angle ?? 0) === 0 && text.text.trim() !== '')
    .sort((a, b) => middleY(a) - middleY(b) || a.box[0] - b.box[0] || a.index - b.index)
  const lines: ComposedText[][] = []
  for (const text of texts) {
    const line = lines.find((one) => one.every((other) => Math.abs(middleY(other) - middleY(text)) <= tolerance('pagesRowSame') * Math.min(other.size, text.size)))
    if (line === undefined) lines.push([text])
    else line.push(text)
  }
  const rows: TableRow[] = []
  for (const line of lines) {
    const cells = [...line].sort((a, b) => a.box[0] - b.box[0] || a.index - b.index)
    let run: ComposedText[] = []
    const close = (): void => {
      if (run.length >= 2) rows.push({ cells: run, y: run.reduce((sum, cell) => sum + middleY(cell), 0) / run.length, size: Math.max(...run.map((cell) => cell.size)) })
      run = []
    }
    for (const cell of cells) {
      const last = run[run.length - 1]
      if (last !== undefined && cell.box[0] - last.box[2] > limit('pagesCellGapMost')) close()
      run.push(cell)
    }
    close()
  }
  return rows.sort((a, b) => a.y - b.y || a.cells[0]!.box[0] - b.cells[0]!.box[0])
}

/** The page's tables: rows stacked one under the other, their first cells in one column. */
export function pageTables(page: ComposedPage): PageTable[] {
  const open: { rows: TableRow[]; left: number }[] = []
  for (const row of pageRows(page)) {
    const left = row.cells[0]!.box[0]
    const table = open.find((one) => {
      const last = one.rows[one.rows.length - 1]!
      return Math.abs(one.left - left) <= tolerance('pagesColumnSame') && row.y > last.y && row.y - last.y <= limit('pagesRowPitchMost') * Math.max(row.size, last.size)
    })
    if (table === undefined) open.push({ rows: [row], left })
    else table.rows.push(row)
  }
  return open.filter((table) => table.rows.length >= 2).map((table) => ({ rows: table.rows }))
}

/** Every cell of every table of the set's pages, with its page. */
export function tableCells(pages: readonly ComposedPage[]): { readonly page: ComposedPage; readonly cell: ComposedText; readonly row: TableRow; readonly first: boolean }[] {
  return pages.flatMap((page) => pageTables(page).flatMap((table) => table.rows.flatMap((row) => row.cells.map((cell, i) => ({ page, cell, row, first: i === 0 })))))
}
