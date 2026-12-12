/**
 * SHT-89: the drawing list a composed set writes, read from its pages' tables (`pagesTables.ts`),
 * for `pages/kind-missing` (a set with no list) and `pages/list-differs` (a list that is not the
 * set), and so the checks of how full a page is leave the list's page alone.
 *
 * - **The set's pattern** is how its pages are numbered: the letters of each page's number and
 *   the mark after them, `A-` for `A-101`, `A` for `A101`, `S.` for `S.2` (`pagesRead.ts` reads
 *   the numbers).
 * - **A drawing list** is a table two or more of whose rows start with a sheet number of the
 *   set's pattern. Each such row is a row of the list: its number, then its title and its scale.
 *   A door's mark (`D1`) is no sheet number of a set numbered `A-101`, so a schedule is no list,
 *   and a title block, one number to a page, is none either.
 * - **A row's scale** is each of its cells that reads as a scale (`1:50`, `1:50 at A3`,
 *   `1/4" = 1'-0"`; `1:50, 1:100` gives both), or one that says the drawings' scales are as shown
 *   (`as shown`, `various`), or none (`—`, `-`, `NTS`, `none`). **Its title** is its other cells,
 *   read in turn, and the page's title agrees with it when it is all of them or one of them, in
 *   any case and spacing.
 *
 * Pure: the set in, its lists out.
 */
import { pageTables, type TableRow } from './pagesTables'
import { readScale, readSheetNumber, sheetKey, type ComposedPage, type ComposedSet, type ComposedText, type WrittenScale } from './pagesRead'

/** A row of a drawing list. */
export interface ListRow {
  /** The page the list is on. */
  readonly page: ComposedPage
  readonly row: TableRow
  /** The cell that gives its number, and the number as read. */
  readonly numberCell: ComposedText
  readonly number: string
  /** Its title cells, in turn; empty where it gives none. */
  readonly title: readonly ComposedText[]
  /** Each scale it gives. */
  readonly scales: readonly WrittenScale[]
  /** Its scale says the drawings are as shown, or that it has none. */
  readonly asShown: boolean
  readonly none: boolean
}

/** A drawing list: its page and its rows, top to bottom. */
export interface DrawingList {
  readonly page: ComposedPage
  readonly rows: readonly ListRow[]
}

const AS_SHOWN = /^(?:as\s+shown|as\s+noted|various|varies|as\s+drawn)$/i
const NO_SCALE = /^(?:[-–—]+|n\.?\s*t\.?\s*s\.?|n\/?a|none)$/i

/** The pattern a sheet number is written in: its letters and the mark after them, in capitals. */
export function numberPattern(number: string): string | null {
  const found = /^([A-Z]{1,3})([-.]?)\d/i.exec(number.trim())
  return found === null ? null : `${found[1]!.toUpperCase()}${found[2]!}`
}

/** The scales a cell gives, each part of it parted by commas, semicolons, ampersands or "and". */
function cellScales(text: string): WrittenScale[] {
  return text.split(/[,;&]|\band\b/i).flatMap((piece) => {
    const scale = readScale(piece)
    return scale === null ? [] : [scale]
  })
}

/** A row of a table read as a row of a drawing list, when its first cell is a sheet number of the set's pattern. */
function listRow(page: ComposedPage, row: TableRow, patterns: ReadonlySet<string>): ListRow | null {
  const first = row.cells[0]!
  const number = readSheetNumber(first.text)
  if (number === null) return null
  const pattern = numberPattern(number)
  if (pattern === null || !patterns.has(pattern)) return null
  const title: ComposedText[] = []
  const scales: WrittenScale[] = []
  let asShown = false
  let none = false
  for (const cell of row.cells.slice(1)) {
    const text = cell.text.trim()
    if (AS_SHOWN.test(text)) asShown = true
    else if (NO_SCALE.test(text)) none = true
    else {
      const given = cellScales(text)
      if (given.length > 0) scales.push(...given)
      else title.push(cell)
    }
  }
  return { page, row, numberCell: first, number, title, scales, asShown, none }
}

/** The patterns the set's pages are numbered in. */
export function setPatterns(set: ComposedSet): Set<string> {
  return new Set(set.pages.flatMap((page) => {
    const pattern = page.number === null ? null : numberPattern(page.number)
    return pattern === null ? [] : [pattern]
  }))
}

/** The drawing lists of the set, page by page: each table two or more of whose rows start with a sheet number of the set's pattern. */
export function drawingLists(set: ComposedSet): DrawingList[] {
  const patterns = setPatterns(set)
  if (patterns.size === 0) return []
  const out: DrawingList[] = []
  for (const page of set.pages) {
    for (const table of pageTables(page)) {
      const rows = table.rows.flatMap((row) => {
        const read = listRow(page, row, patterns)
        return read === null ? [] : [read]
      })
      if (rows.length >= 2) out.push({ page, rows })
    }
  }
  return out
}

/** A title as two are compared: in lower case, its spaces made one. */
const titleKey = (text: string): string => text.toLowerCase().replace(/\s+/g, ' ').trim()

/** Whether a row's title is the page's: all its title cells, or one of them. */
export function titleAgrees(row: ListRow, title: string): boolean {
  const key = titleKey(title)
  if (titleKey(row.title.map((cell) => cell.text).join(' ')) === key) return true
  return row.title.some((cell) => titleKey(cell.text) === key)
}

/** The row's title as it is written. */
export const rowTitle = (row: ListRow): string => row.title.map((cell) => cell.text.trim()).join(' ')

/** A sheet number as the list and the pages compare it. */
export const listKey = (number: string): string => sheetKey(number)
