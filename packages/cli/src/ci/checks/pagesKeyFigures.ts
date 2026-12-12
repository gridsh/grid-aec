/**
 * SHT-90: the figures, units and words a composed set writes in its own lines, against the plan
 * (`pagesFigureText.ts` reads the figures, `quantities/keyFigures.ts` gives the plan's):
 *
 * - **A line** is a row of the page's own texts (`pagesTables.ts`: texts on one line, each within
 *   `pagesCellGapMost` of the one before), or a text of its own. A line that names a figure but
 *   writes none takes the first line to its right on the same line of the page that writes one:
 *   a label and its value in a table of key figures.
 * - `pages/figure-differs`: a line that holds a key figure's words (`figure.words.<word>`, in the
 *   plan's language and in English, or the plan's own names the figure answers to) and, in it, a
 *   figure of that figure's kind (a length or a size for a length, an area, an angle, a count beside
 *   the words) that is none of the key figures its words name, to the places written. The figures
 *   its words name are those that match the most of them; a figure found only by where it is
 *   measured from (`above the ground`) is the first of those, the top of the roof. Of several
 *   figures in a line, the one nearest the words; a size is held to the two sides of a footprint,
 *   a plot or an outdoor space, either way round.
 * - `pages/opening-differs`: a line that names a mark the schedule holds (`D4`, `W3`) and gives a
 *   width by height (`1.00 × 1.20 m`), a width (`2.40 m wide`), a height (`2.10 m high`) or a sill
 *   (`sill 0.90`) that is not the schedule's for that mark, to the places written. Each figure is
 *   the mark's nearest it; a width, a height or a sill is the word beside it within
 *   `pagesWordGapMost` characters. A sill with no unit is in metres under 10, in millimetres from 100.
 * - `pages/unit-mixed`: the page's own texts in a unit that is not the plan's, by the rule of
 *   `sheet/unit-mixed` (`sheetUnits.ts`).
 * - `pages/software-trace`: an id of the plan, Grid's name or a tool's in the page's own texts, by
 *   the rule of `sheet/software-trace` (`sheetTraces.ts`); the plan's own words and the schedule's
 *   marks are no trace.
 *
 * Sentences that are not figures ("both bedrooms are alike") are not read. Each fails, naming the
 * page, the text and its place in millimetres; the first two give the figure to write.
 */
import { limit, tolerance } from '@ongrid/floorplan/geometry'
import { joined, name, said, type Language, type Value } from '@ongrid/floorplan/messages'
import { showLength } from '@ongrid/floorplan/types/units'
import { figureWords, keyFigures, QUALIFIER_WORDS, sizeName, type FigureWord, type KeyFigure, type KeyFigureKind } from '../../quantities/keyFigures'
import { openingSchedule, type OpeningScheduleRow } from '../../quantities/schedule'
import { planWords } from '../construction'
import type { CiCheck, CiContext } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { figureAgrees, figureWritten, readFigures, rewritten, type WrittenFigure } from './pagesFigureText'
import { composedSet } from './pagesParts'
import { pageLabel, pageWhere, textPlace, type ComposedPage, type ComposedText } from './pagesRead'
import { pageRows } from './pagesTables'
import { cellMarks } from './pagesTags'
import { givenWords, idsOf, tracesIn } from './sheetTraces'
import { otherUnits, plannedUnits, unitSaid } from './sheetUnits'

/** The codes the two checks give: a set's own words, units and figures against the plan. */
export const OWN_WORDS_CODES: ReadonlySet<string> = new Set(['pages/figure-differs', 'pages/opening-differs', 'pages/unit-mixed', 'pages/software-trace'])

/** A text of a line, and where its words start in the line. */
interface Cell {
  readonly text: ComposedText
  readonly from: number
}

/** A line of a page: its cells, and their words joined by a space. */
interface Line {
  readonly cells: readonly Cell[]
  readonly text: string
  /** The middle of its line, up and down, and its least text size. */
  readonly y: number
  readonly size: number
  readonly left: number
}

/** A figure a line writes, in the cell it is written in, and where it stands in the line. */
interface Placed {
  readonly cell: Cell
  readonly figure: WrittenFigure
  readonly start: number
  readonly end: number
}

/** Where words stand in a line. */
interface Span {
  readonly start: number
  readonly end: number
}

const middleY = (text: ComposedText): number => (text.box[1] + text.box[3]) / 2

function lineOf(texts: readonly ComposedText[]): Line {
  const cells: Cell[] = []
  let at = 0
  for (const text of texts) {
    cells.push({ text, from: at })
    at += text.text.length + 1
  }
  return {
    cells,
    text: texts.map((text) => text.text).join(' '),
    y: texts.reduce((sum, text) => sum + middleY(text), 0) / texts.length,
    size: Math.min(...texts.map((text) => text.size)),
    left: Math.min(...texts.map((text) => text.box[0])),
  }
}

/** The page's lines: its rows, and each of its own texts in no row. */
function pageLines(page: ComposedPage): Line[] {
  const rows = pageRows(page)
  const inRow = new Set(rows.flatMap((row) => row.cells))
  const own = page.texts.filter((text) => text.part === undefined && text.text.trim() !== '' && !inRow.has(text))
  return [...rows.map((row) => lineOf(row.cells)), ...own.map((text) => lineOf([text]))]
}

/** A phrase as a pattern: its words with any space between them, a plural after it, standing as words. */
function phrasePattern(phrase: string): RegExp {
  const body = phrase.trim().split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')
  // A word of one or two capitals (W, H, GIA) is read as written; any other in any case.
  const exact = /^[A-Z]{1,3}$/.test(phrase.trim())
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?:s|es)?(?![\\p{L}\\p{N}])`, exact ? 'gu' : 'giu')
}

const patterns = new Map<string, RegExp>()
function spansOf(text: string, phrases: readonly string[]): Span[] {
  const out: Span[] = []
  for (const phrase of phrases) {
    if (phrase.trim() === '') continue
    let pattern = patterns.get(phrase)
    if (pattern === undefined) {
      pattern = phrasePattern(phrase)
      patterns.set(phrase, pattern)
    }
    for (const found of text.matchAll(pattern)) out.push({ start: found.index, end: found.index + found[0].length })
  }
  return out
}

/** How far apart two spans of a line are, in characters: nought where they touch or overlap. */
const gap = (a: Span, b: Span): number => Math.max(0, b.start - a.end, a.start - b.end)
const nearest = (spans: readonly Span[], at: Span): number => Math.min(...spans.map((span) => gap(span, at)))

/** The words of a language for each figure word, worked out once per check. */
type Phrases = Readonly<Record<FigureWord, readonly string[]>>

/** A key figure's matches in a line: the words of it the line holds, and where. */
interface Found {
  readonly figure: KeyFigure
  readonly score: number
  readonly subject: boolean
  readonly spans: readonly Span[]
}

function foundIn(line: Line, figures: readonly KeyFigure[], phrases: Phrases): Found[] {
  const out: Found[] = []
  for (const figure of figures) {
    let score = 0
    let subject = false
    const spans: Span[] = []
    for (const word of figure.words) {
      const at = spansOf(line.text, phrases[word])
      if (at.length === 0) continue
      score += 1
      if (!QUALIFIER_WORDS.has(word)) subject = true
      spans.push(...at)
    }
    const named = spansOf(line.text, figure.names)
    if (named.length > 0) {
      score += 1
      subject = true
      spans.push(...named)
    }
    if (score > 0) out.push({ figure, score, subject, spans })
  }
  return out
}

/** The key figures of a kind a line's words name: those that match the most; by where they are measured from alone, the first of them. */
function named(found: readonly Found[], kind: KeyFigureKind): Found[] {
  const of = found.filter((one) => one.figure.kind === kind)
  if (of.length === 0) return []
  const best = Math.max(...of.map((one) => one.score))
  const top = of.filter((one) => one.score === best)
  return top.some((one) => one.subject) ? top.filter((one) => one.subject) : [top[0]!]
}

/** Each figure of a kind a line writes, in its cells, placed in the line. */
function placed(line: Line, kind: Parameters<typeof readFigures>[1], decimalComma: boolean): Placed[] {
  return line.cells.flatMap((cell) => readFigures(cell.text.text, kind, decimalComma).map((figure) => ({ cell, figure, start: cell.from + figure.start, end: cell.from + (figure.by?.end ?? figure.end) })))
}

/** The lengths a line writes that no size it writes holds. */
function lonely(lengths: readonly Placed[], sizes: readonly Placed[]): Placed[] {
  return lengths.filter((one) => !sizes.some((size) => size.cell === one.cell && one.start >= size.start && one.end <= size.end))
}

/** A count written beside a figure's words: a whole number before them (`3 bedrooms`), or after them, plural or after a colon (`Bedrooms: 3`). */
function countsBeside(line: Line, spans: readonly Span[]): Placed[] {
  const out: Placed[] = []
  const most = limit('pagesWordGapMost')
  for (const cell of line.cells) {
    const text = cell.text.text
    for (const found of text.matchAll(/(?<![\d.,\p{L}])(\d{1,4})(?![\d.,]|\s*(?:mm|cm|m\b|m²|m2|ft|sq|'|"|°|%|×|x\s*\d))/gu)) {
      const start = cell.from + found.index
      const end = start + found[1]!.length
      const before = spans.find((span) => span.start >= end && span.start - end <= most && /^[\s\-‐:=no.]*$/i.test(line.text.slice(end, span.start)))
      const after = spans.find((span) => span.end <= start && start - span.end <= most && /^\s*[:=]?\s*$/.test(line.text.slice(span.end, start)) && (/:|=/.test(line.text.slice(span.end, start)) || /(?:s|es)$/i.test(line.text.slice(span.start, span.end))))
      if (before === undefined && after === undefined) continue
      const at = found.index
      out.push({ cell, figure: { kind: 'count', value: Number(found[1]), half: 0, unit: 'count', start: at, end: at + found[1]!.length, style: { places: 0, comma: false, thousands: false, sign: '' } }, start, end })
    }
  }
  return out
}

/** The figure written nearest a figure's words. */
function nearestTo(figures: readonly Placed[], spans: readonly Span[]): Placed | null {
  return [...figures].sort((a, b) => nearest(spans, a) - nearest(spans, b) || a.start - b.start)[0] ?? null
}

/** The line to the right of a line, on the same line of the page, that writes a figure: a label's value. */
function valueBeside(line: Line, lines: readonly Line[], has: (other: Line) => boolean): Line | null {
  return lines
    .filter((other) => other !== line && other.left > line.left && Math.abs(other.y - line.y) <= tolerance('pagesRowSame') * Math.min(other.size, line.size) && has(other))
    .sort((a, b) => a.left - b.left)[0] ?? null
}

/** A written figure as a line says it: in its unit, to the places written. */
function writtenSaid(figure: WrittenFigure): string {
  const unit = figure.unit === 'm' || figure.unit === 'cm' || figure.unit === 'mm' ? ` ${figure.unit}` : figure.unit === 'deg' ? '°' : figure.unit === 'm2' ? ' m²' : figure.unit === 'ft2' ? ' sq ft' : ''
  if (figure.by !== undefined) return `${figureWritten(figure.value, figure)} × ${writtenSaid(figure.by)}`
  return `${figureWritten(figure.value, figure)}${unit}`
}

/** Whether a written figure is a key figure's, by its kind: a length or an area in metres, an angle in degrees, a count. */
const agrees = (figure: WrittenFigure, key: KeyFigure): boolean => (key.kind === 'count' ? figure.value === key.metric : figureAgrees(figure, key.metric))

/** The two sides of each group the figures name: a footprint, a plot, an outdoor space. */
function groupsOf(figures: readonly KeyFigure[], every: readonly KeyFigure[]): [KeyFigure, KeyFigure][] {
  const groups = [...new Set(figures.map((figure) => figure.group).filter((group) => group !== undefined))]
  return groups.flatMap((group) => {
    const both = every.filter((figure) => figure.group === group && figure.kind === 'length')
    return both.length === 2 ? [[both[0]!, both[1]!] as [KeyFigure, KeyFigure]] : []
  })
}

interface FigureCheck {
  readonly context: CiContext
  readonly page: ComposedPage
  readonly figures: readonly KeyFigure[]
  readonly phrases: Phrases
  readonly decimalComma: boolean
  readonly language: Language
}

function differs(check: FigureCheck, at: Placed, key: KeyFigure, plan: string, fixed: string, figure: string = key.name): CiFinding {
  return finding({
    code: 'pages/figure-differs',
    severity: 'fail',
    where: [pageWhere(check.page), key.key],
    about: pageLabel(check.page),
    found: words('ci.found.pagesFigureDiffers', { text: name(at.cell.text.text), place: textPlace(at.cell.text), written: writtenSaid(at.figure), figure, plan }),
    fits: words('ci.fits.pagesFigure', { text: name(fixed) }),
    fix: fixOf('pages/figure-differs'),
  })
}

/** The figure-differs findings of a line: one for each kind its words name whose written figure is none of them. */
function lineFigures(check: FigureCheck, line: Line, lines: readonly Line[]): CiFinding[] {
  const found = foundIn(line, check.figures, check.phrases)
  if (found.length === 0) return []
  const out: CiFinding[] = []
  const dc = check.decimalComma
  const writes = (kind: KeyFigureKind) => (other: Line): boolean => (kind === 'length' ? placed(other, 'length', dc).length > 0 : kind === 'count' ? /^\s*\d{1,4}\s*$/.test(other.text) : placed(other, kind, dc).length > 0)
  for (const kind of ['length', 'area', 'angle', 'count'] as const) {
    const names = named(found, kind)
    if (names.length === 0) continue
    const spans = names.flatMap((one) => one.spans)
    const keys = names.map((one) => one.figure)
    // A label whose value stands to its right on the same line of the page.
    const own = kind === 'count' ? countsBeside(line, spans) : placed(line, kind, dc)
    const beside = own.length > 0 ? null : valueBeside(line, lines, writes(kind))
    const from = beside === null ? line : beside
    if (kind === 'length') {
      const sizes = placed(from, 'size', dc)
      const groups = groupsOf(keys, check.figures)
      const size = groups.length > 0 ? nearestTo(sizes, beside === null ? spans : [{ start: 0, end: 0 }]) : null
      if (size !== null) {
        const a = size.figure
        const b = size.figure.by!
        if (groups.some(([long, short]) => (agrees(a, long) && agrees(b, short)) || (agrees(a, short) && agrees(b, long)))) continue
        const [long, short] = groups[0]!
        const turned = a.value < b.value
        const [first, second] = turned ? [short, long] : [long, short]
        out.push(differs(check, size, first, `${first.text} × ${second.text}`, rewritten(size.cell.text.text, a, first.metric, second.metric), sizeName(long, check.language)))
        continue
      }
      const one = nearestTo(lonely(placed(from, 'length', dc), sizes), beside === null ? spans : [{ start: 0, end: 0 }])
      if (one === null || keys.some((key) => agrees(one.figure, key))) continue
      out.push(differs(check, one, keys[0]!, keys[0]!.text, rewritten(one.cell.text.text, one.figure, keys[0]!.metric)))
      continue
    }
    const candidates = kind === 'count' ? (beside === null ? own : placed(beside, 'count', dc)) : placed(from, kind, dc)
    const one = nearestTo(candidates, beside === null ? spans : [{ start: 0, end: 0 }])
    if (one === null || keys.some((key) => agrees(one.figure, key))) continue
    out.push(differs(check, one, keys[0]!, keys[0]!.text, rewritten(one.cell.text.text, one.figure, keys[0]!.metric)))
  }
  return out
}

/** A width, a height or a sill a line writes for a mark, with the figure it is read from. */
interface Dimension {
  readonly what: 'size' | 'width' | 'height' | 'sill'
  readonly at: Placed
}

/** A sill written with no unit, after its word: in metres under 10, in millimetres from 100. */
function bareSills(line: Line, sill: readonly Span[]): Placed[] {
  const out: Placed[] = []
  for (const span of sill) {
    const after = /^\s*(?:at|height|of)?\s*[:=]?\s*(\d+(?:[.,]\d+)?)(?![\d.,]|\s*(?:mm|cm|m\b|'|"|ft))/iu.exec(line.text.slice(span.end))
    if (after === null) continue
    const start = span.end + after.index + after[0].length - after[1]!.length
    const cell = [...line.cells].reverse().find((one) => one.from <= start)!
    const written = after[1]!.replace(',', '.')
    const value = Number(written)
    const places = written.includes('.') ? written.split('.')[1]!.length : 0
    const per = value < 10 && places > 0 ? 1 : value >= 100 && places === 0 ? 1000 : null
    if (per === null) continue
    const local = start - cell.from
    out.push({ cell, start, end: start + after[1]!.length, figure: { kind: 'length', value: value / per, half: (0.5 * 10 ** -places) / per, unit: per === 1000 ? 'mm' : 'm', start: local, end: local + after[1]!.length, style: { places, comma: after[1]!.includes(','), thousands: false, sign: '' } } })
  }
  return out
}

/** The widths, heights, sizes and sills a line writes. */
function dimensions(line: Line, phrases: Phrases, decimalComma: boolean): Dimension[] {
  const sizes = placed(line, 'size', decimalComma)
  const out: Dimension[] = sizes.map((at) => ({ what: 'size', at }))
  const most = limit('pagesWordGapMost')
  const by = (word: 'width' | 'height' | 'sill'): Span[] => spansOf(line.text, phrases[word])
  const spans = { width: by('width'), height: by('height'), sill: by('sill') }
  const taken = new Set<number>()
  for (const one of lonely(placed(line, 'length', decimalComma), sizes)) {
    const near = (['width', 'height', 'sill'] as const)
      .flatMap((what) => spans[what].map((span) => ({ what, far: gap(span, one) })))
      .filter((one) => one.far <= most)
      .sort((a, b) => a.far - b.far)[0]
    if (near === undefined) continue
    out.push({ what: near.what, at: one })
    taken.add(one.start)
  }
  for (const at of bareSills(line, spans.sill)) if (!taken.has(at.start)) out.push({ what: 'sill', at })
  return out
}

function openingFindings(context: CiContext, page: ComposedPage, lines: readonly Line[], rows: ReadonlyMap<string, OpeningScheduleRow>, phrases: Phrases): CiFinding[] {
  const out: CiFinding[] = []
  const display = context.display
  const length = (metres: number): string => showLength(metres, display)
  for (const line of lines) {
    const marks = [...new Set(cellMarks(line.text))].filter((mark) => rows.has(mark))
    if (marks.length === 0) continue
    const markSpans = new Map(marks.map((mark) => [mark, spansOf(line.text, [mark])] as const))
    const dims = dimensions(line, phrases, context.display.decimal === 'comma')
    const byMark = new Map<string, Dimension[]>()
    for (const dim of dims) {
      const mark = [...marks].sort((a, b) => nearest(markSpans.get(a)!, dim.at) - nearest(markSpans.get(b)!, dim.at))[0]!
      byMark.set(mark, [...(byMark.get(mark) ?? []), dim])
    }
    for (const [mark, list] of byMark) {
      const row = rows.get(mark)!
      const wrong = list.filter((dim) => {
        const f = dim.at.figure
        if (dim.what === 'size') return !(figureAgrees(f, row.width) && figureAgrees(f.by!, row.height))
        return !figureAgrees(f, dim.what === 'width' ? row.width : dim.what === 'height' ? row.height : row.sill)
      })
      if (wrong.length === 0) continue
      const saidOf = (dim: Dimension, plan: boolean): Value => {
        const f = dim.at.figure
        if (dim.what === 'size') return said('ci.opening.size', plan ? { width: length(row.width), height: length(row.height) } : { width: writtenSaid({ ...f, by: undefined } as WrittenFigure), height: writtenSaid(f.by!) })
        const value = plan ? length(dim.what === 'width' ? row.width : dim.what === 'height' ? row.height : row.sill) : writtenSaid(f)
        return said(`ci.opening.${dim.what}`, { [dim.what]: value })
      }
      const first = wrong[0]!
      let fixed = first.at.cell.text.text
      for (const dim of wrong.filter((one) => one.at.cell === first.at.cell).sort((a, b) => b.at.figure.start - a.at.figure.start)) {
        const f = dim.at.figure
        fixed = dim.what === 'size' ? rewritten(fixed, f, row.width, row.height) : rewritten(fixed, f, dim.what === 'width' ? row.width : dim.what === 'height' ? row.height : row.sill)
      }
      out.push(finding({
        code: 'pages/opening-differs',
        severity: 'fail',
        where: [pageWhere(page), mark],
        about: pageLabel(page),
        found: words('ci.found.pagesOpeningDiffers', {
          text: name(first.at.cell.text.text),
          place: textPlace(first.at.cell.text),
          mark: name(mark),
          written: joined(wrong.map((dim) => saidOf(dim, false)), 'join.comma', 'join.and'),
          plan: joined(wrong.map((dim) => saidOf(dim, true)), 'join.comma', 'join.and'),
        }),
        fits: words('ci.fits.pagesFigure', { text: name(fixed) }),
        fix: fixOf('pages/opening-differs'),
      }))
    }
  }
  return out
}

/** The figure words in the plan's language and in English. */
function phrasesOf(context: CiContext): Phrases {
  const language = context.plan.display?.language ?? 'en'
  return Object.fromEntries(['footprint', 'plot', 'net', 'gross', 'outdoor', 'deck', 'terrace', 'balcony', 'porch', 'garden', 'courtyard', 'carport', 'storeys', 'aboveGround', 'belowGround', 'aboveFloor', 'ridge', 'eaves', 'topOfRoof', 'parapet', 'pitch', 'glass', 'bedrooms', 'doors', 'windows', 'rooms', 'flats', 'width', 'height', 'sill'].map((word) => [word, figureWords(word as FigureWord, language)])) as unknown as Phrases
}

function figureFindings(context: CiContext, pages: readonly ComposedPage[]): CiFinding[] {
  const phrases = phrasesOf(context)
  const language = context.plan.display?.language ?? 'en'
  const figures = keyFigures(context.plan, { areas: context.areas, language }).figures
  const rows = new Map(openingSchedule(context.survey).rows.map((row) => [row.mark, row] as const))
  const decimalComma = context.display.decimal === 'comma'
  return pages.flatMap((page) => {
    const lines = pageLines(page)
    const check: FigureCheck = { context, page, figures, phrases, decimalComma, language }
    // A line that names an opening's mark is the opening's, not a key figure's.
    const keyLines = lines.filter((line) => !cellMarks(line.text).some((mark) => rows.has(mark)))
    return [...keyLines.flatMap((line) => lineFigures(check, line, keyLines)), ...openingFindings(context, page, lines, rows, phrases)]
  })
}

export const pagesKeyFiguresCheck: CiCheck = {
  name: words('ci.check.pagesKeyFigures'),
  composed: true,
  run(context) {
    const composed = composedSet(context)
    return composed === null ? [] : figureFindings(context, composed.set.pages)
  },
}

function wordFindings(context: CiContext, pages: readonly ComposedPage[]): CiFinding[] {
  const planned = plannedUnits(context.plan)
  const ids = idsOf(context.plan)
  const given = givenWords(planWords(context.plan))
  const marks = new Set([...openingSchedule(context.survey).rows.map((row) => row.mark), ...[...(context.plan.types?.doors ?? []), ...(context.plan.types?.windows ?? [])].flatMap((type) => [type.id, type.name])])
  return pages.flatMap((page) => {
    const own = page.texts.filter((text) => text.part === undefined && text.text.trim() !== '')
    const out: CiFinding[] = []
    const units = otherUnits(own.map((text) => text.text), planned)
    const unitAt = own.find((text) => otherUnits([text.text], planned) !== null)
    if (units !== null && unitAt !== undefined) {
      out.push(finding({
        code: 'pages/unit-mixed',
        severity: 'fail',
        where: [pageWhere(page)],
        about: pageLabel(page),
        found: words('ci.found.pagesFirstAt', { found: said('ci.found.unitMixed', { units }), place: textPlace(unitAt) }),
        fits: words('ci.fits.unitMixed', { length: unitSaid(planned.length), area: unitSaid(planned.area) }),
        fix: fixOf('pages/unit-mixed'),
      }))
    }
    const traced = (texts: readonly ComposedText[]): Value | null => tracesIn(texts.map((text) => ({ text: text.text, tag: false, author: false })), ids, given, marks)
    const traces = traced(own)
    const traceAt = own.find((text) => traced([text]) !== null)
    if (traces !== null && traceAt !== undefined) {
      out.push(finding({
        code: 'pages/software-trace',
        severity: 'fail',
        where: [pageWhere(page)],
        about: pageLabel(page),
        found: words('ci.found.pagesFirstAt', { found: said('ci.found.trace', { traces }), place: textPlace(traceAt) }),
        fits: words('ci.fits.trace'),
        fix: fixOf('pages/software-trace'),
      }))
    }
    return out
  })
}

export const pagesWordsCheck: CiCheck = {
  name: words('ci.check.pagesWords'),
  composed: true,
  run(context) {
    const composed = composedSet(context)
    return composed === null ? [] : wordFindings(context, composed.set.pages)
  },
}
