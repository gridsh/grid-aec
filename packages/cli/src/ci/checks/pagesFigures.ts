/**
 * SHT-84: the figures a composed set writes in its own text, against the plan's
 * (`pagesFigureText.ts` reads them, `pagesAnchors.ts` places the plan's, `pagesTables.ts` reads
 * the rows):
 *
 * - `pages/area-differs`: a text of the page's own, no further than `pagesFigureReach` from a
 *   room's label point on a plan part, that reads as an area and is not the room's net area as
 *   `grid_areas` measures it, to the places written. The nearest room's label takes each text.
 * - `pages/level-differs`: a text that reads as a level beside a level's line an elevation or a
 *   section draws (its middle no further than `pagesLevelReach` from the line, square to it, and
 *   `pagesLevelAlong` past its ends), or no further than `pagesFigureReach` from a level a plan
 *   part writes for a room, that is not the plan's level there, to the places written. The
 *   nearest line takes each text.
 * - `pages/count-differs`: a count in a table's row whose first cell is a type's mark (the id or
 *   the name the plan gives a door or window type, `types`) or an opening's, that is not the count
 *   `grid_schedule` gives for it: a type's openings, or one for an opening's own mark. The count is
 *   the row's cell under a column headed as one (`Count`, `Qty`, `No.`, `Nr`, `Cant.`, `Uds`),
 *   else a cell written as one (`6 no.`, `× 6`).
 *
 * Each fails, naming the page, the text and its place in millimetres, and gives the figure to write.
 */
import { name } from '@ongrid/floorplan/messages'
import { limit } from '@ongrid/floorplan/geometry'
import { showArea } from '@ongrid/floorplan/types/units'
import { openingTypeSchedule } from '../../quantities/schedule'
import type { CiCheck, CiContext } from '../context'
import type { CiComposed } from '../composed'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { partFigures, type PlacedLevelLine, type PlacedLevelMark, type PlacedRoom } from './pagesAnchors'
import { figureAgrees, figureWritten, readFigure, readFigures, rewritten, type WrittenFigure } from './pagesFigureText'
import { composedSet } from './pagesParts'
import { pageLabel, pageWhere, textPlace, type ComposedPage, type ComposedPart, type ComposedText } from './pagesRead'
import { pageTables, type TableRow } from './pagesTables'
import { cellMarks, planMarks } from './pagesTags'

interface Point { readonly x: number; readonly y: number }

/** How far a point is from a text's box: nought inside it. */
function toBox(p: Point, text: ComposedText): number {
  const dx = Math.max(text.box[0] - p.x, 0, p.x - text.box[2])
  const dy = Math.max(text.box[1] - p.y, 0, p.y - text.box[3])
  return Math.hypot(dx, dy)
}

const middle = (text: ComposedText): Point => ({ x: (text.box[0] + text.box[2]) / 2, y: (text.box[1] + text.box[3]) / 2 })

/** How far a point is from a line square to it, and how far past its ends along it. */
function besideLine(p: Point, line: PlacedLevelLine): { readonly across: number; readonly past: number } {
  const dx = line.to.x - line.from.x
  const dy = line.to.y - line.from.y
  const length = Math.hypot(dx, dy)
  if (length === 0) return { across: Math.hypot(p.x - line.from.x, p.y - line.from.y), past: 0 }
  const along = ((p.x - line.from.x) * dx + (p.y - line.from.y) * dy) / length
  const across = Math.abs((p.x - line.from.x) * dy - (p.y - line.from.y) * dx) / length
  return { across, past: along < 0 ? -along : along > length ? along - length : 0 }
}

const decimalComma = (context: CiContext): boolean => context.display.decimal === 'comma'

/** The page's own texts: the figures written beside Grid's drawings, not Grid's own. */
function ownTexts(page: ComposedPage): ComposedText[] {
  return page.texts.filter((text) => text.part === undefined)
}

function areaFindings(context: CiContext, page: ComposedPage, placed: ReadonlyMap<ComposedPart, readonly PlacedRoom[]>): CiFinding[] {
  const rooms = [...placed].flatMap(([part, list]) => list.map((room) => ({ part, room })))
  if (rooms.length === 0) return []
  const out: CiFinding[] = []
  for (const text of ownTexts(page)) {
    const figures = readFigures(text.text, 'area', decimalComma(context))
    if (figures.length === 0) continue
    const nearest = rooms
      .map((one) => ({ ...one, far: toBox(one.room.at, text) }))
      .filter((one) => one.far <= limit('pagesFigureReach'))
      .sort((a, b) => a.far - b.far)[0]
    if (nearest === undefined) continue
    const measured = context.areas.floors.find((floor) => floor.floor === nearest.room.floor)?.rooms.find((room) => room.id === nearest.room.id)?.net
    if (measured === undefined || measured === null) continue
    const figure = figures[0]!
    if (figureAgrees(figure, measured)) continue
    const unit = figure.unit === 'ft2' ? { ...context.display, area: 'ft2' as const } : { ...context.display, area: 'm2' as const }
    out.push(finding({
      code: 'pages/area-differs',
      severity: 'fail',
      where: [pageWhere(page), nearest.part.part, nearest.room.id],
      about: pageLabel(page),
      found: words('ci.found.pagesAreaDiffers', {
        text: name(text.text),
        place: textPlace(text),
        room: name(nearest.room.name),
        part: name(nearest.part.part),
        written: written(figure),
        measured: showArea(measured, unit, figure.unit === 'ft2' ? 1 : 2),
      }),
      fits: words('ci.fits.pagesFigure', { text: name(rewritten(text.text, figure, measured)) }),
      fix: fixOf('pages/area-differs'),
    }))
  }
  return out
}

/** A figure as read, in the unit and to the places written. */
function written(figure: WrittenFigure): string {
  if (figure.kind === 'area') return `${figureWritten(figure.value, figure)} ${figure.unit === 'ft2' ? 'sq ft' : 'm²'}`
  if (figure.unit === 'm') return `${figureWritten(figure.value, figure)} m`
  return figureWritten(figure.value, figure)
}

/** The plan's level, written as the text writes its own. */
function levelSaid(value: number, like: WrittenFigure): string {
  return like.unit === 'm' ? `${figureWritten(value, { ...like, style: { ...like.style, places: 3, sign: like.style.sign === '' ? '+' : like.style.sign } })} m` : figureWritten(value, { ...like, style: { ...like.style, sign: like.style.sign === '' ? '+' : like.style.sign } })
}

function levelFindings(context: CiContext, page: ComposedPage, lines: ReadonlyMap<ComposedPart, readonly PlacedLevelLine[]>, marks: ReadonlyMap<ComposedPart, readonly PlacedLevelMark[]>): CiFinding[] {
  const along = [...lines].flatMap(([part, list]) => list.map((line) => ({ part, line })))
  const at = [...marks].flatMap(([part, list]) => list.map((mark) => ({ part, mark })))
  if (along.length === 0 && at.length === 0) return []
  const out: CiFinding[] = []
  for (const text of ownTexts(page)) {
    const figure = readFigure(text.text, 'level', decimalComma(context))
    if (figure === null) continue
    const m = middle(text)
    const byLine = along
      .map((one) => ({ ...one, beside: besideLine(m, one.line) }))
      .filter((one) => one.beside.across <= limit('pagesLevelReach') && one.beside.past <= limit('pagesLevelAlong'))
      .sort((a, b) => a.beside.across - b.beside.across || a.beside.past - b.beside.past)[0]
    const byMark = byLine !== undefined ? undefined : at
      .map((one) => ({ ...one, far: toBox(one.mark.at, text) }))
      .filter((one) => one.far <= limit('pagesFigureReach'))
      .sort((a, b) => a.far - b.far)[0]
    const level = byLine?.line ?? byMark?.mark
    const part = byLine?.part ?? byMark?.part
    if (level === undefined || part === undefined || figureAgrees(figure, level.value)) continue
    out.push(finding({
      code: 'pages/level-differs',
      severity: 'fail',
      where: [pageWhere(page), part.part],
      about: pageLabel(page),
      found: words('ci.found.pagesLevelDiffers', {
        text: name(text.text),
        place: textPlace(text),
        level: name(level.words),
        part: name(part.part),
        written: written(figure),
        plan: levelSaid(level.value, figure),
      }),
      fits: words('ci.fits.pagesFigure', { text: name(rewritten(text.text, figure, level.value)) }),
      fix: fixOf('pages/level-differs'),
    }))
  }
  return out
}

/** The words a column of counts is headed by. */
const COUNT_HEAD = /^(?:count|qty\.?|quantity|no\.?|nos\.?|nr\.?|number|n[º°]|n\.[º°]|#|total|cant\.?|cantidad|uds?\.?|unidades)$/i
/** A cell that says it is a count by a word of its own, read when no column is headed as one. */
const COUNT_WORDED = /^\s*(?:[x×]\s*\d{1,4}|\d{1,4}\s*(?:no\.?|nr\.?|nos\.?|off|pcs\.?|uds?\.?|[x×]))\s*$/i

const overlaps = (a: ComposedText, b: ComposedText): boolean => Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0]) > 0

/** The count a row writes, and the cell it is in. */
function rowCount(row: TableRow, head: ComposedText | null): { readonly cell: ComposedText; readonly figure: WrittenFigure } | null {
  const cells = row.cells.slice(1)
  const cell = head === null ? cells.find((one) => COUNT_WORDED.test(one.text)) : cells.find((one) => overlaps(one, head))
  if (cell === undefined) return null
  const figure = readFigure(cell.text, 'count')
  return figure === null ? null : { cell, figure }
}

/** What grid_schedule counts for a mark: each type's openings, by its id and its name; one for an opening's own mark. */
function scheduleCounts(context: CiContext): ReadonlyMap<string, number> {
  const counts = new Map<string, number>()
  for (const [mark] of planMarks(context)) counts.set(mark, 1)
  const types = [...(context.plan.types?.doors ?? []).map((type) => ({ type, of: 'door' as const })), ...(context.plan.types?.windows ?? []).map((type) => ({ type, of: 'window' as const }))]
  if (types.length === 0) return counts
  const rows = [...openingTypeSchedule(context.survey, 'door').rows, ...openingTypeSchedule(context.survey, 'window').rows]
  for (const { type } of types) {
    const count = rows.filter((row) => row.typeId === type.id && row.phase !== 'demolished').reduce((sum, row) => sum + row.count, 0)
    counts.set(type.id, count)
    counts.set(type.name, count)
  }
  return counts
}

function countFindings(context: CiContext, page: ComposedPage, counts: ReadonlyMap<string, number>): CiFinding[] {
  const out: CiFinding[] = []
  for (const table of pageTables(page)) {
    let head: ComposedText | null = null
    for (const row of table.rows) {
      const heading = row.cells.find((cell) => COUNT_HEAD.test(cell.text.trim()))
      if (heading !== undefined) {
        head = heading
        continue
      }
      const first = row.cells[0]!.text.trim()
      const mark = counts.has(first) ? first : cellMarks(first).find((one) => counts.has(one))
      if (mark === undefined) continue
      const count = rowCount(row, head)
      if (count === null) continue
      const expected = counts.get(mark)!
      if (figureAgrees(count.figure, expected)) continue
      out.push(finding({
        code: 'pages/count-differs',
        severity: 'fail',
        where: [pageWhere(page), mark],
        about: pageLabel(page),
        found: words('ci.found.pagesCountDiffers', { text: name(count.cell.text), place: textPlace(count.cell), mark: name(mark), written: String(count.figure.value), count: expected }),
        fits: words('ci.fits.pagesFigure', { text: name(rewritten(count.cell.text, count.figure, expected)) }),
        fix: fixOf('pages/count-differs'),
      }))
    }
  }
  return out
}

function figureFindings(context: CiContext, composed: CiComposed): CiFinding[] {
  const counts = scheduleCounts(context)
  return composed.set.pages.flatMap((page) => {
    const rooms = new Map<ComposedPart, readonly PlacedRoom[]>()
    const lines = new Map<ComposedPart, readonly PlacedLevelLine[]>()
    const marks = new Map<ComposedPart, readonly PlacedLevelMark[]>()
    for (const part of page.parts) {
      const figures = partFigures(composed, context.plan, part)
      if (figures.rooms.length > 0) rooms.set(part, figures.rooms)
      if (figures.lines.length > 0) lines.set(part, figures.lines)
      if (figures.marks.length > 0) marks.set(part, figures.marks)
    }
    return [...areaFindings(context, page, rooms), ...levelFindings(context, page, lines, marks), ...countFindings(context, page, counts)]
  })
}

export const pagesFiguresCheck: CiCheck = {
  name: words('ci.check.pagesFigures'),
  composed: true,
  run(context) {
    const composed = composedSet(context)
    return composed === null ? [] : figureFindings(context, composed)
  },
}
