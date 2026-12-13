/**
 * SHT-66: the cover of the construction set: the project, the drawing index (every sheet that
 * follows, by its number, title, scale and revision, in the set's order), and the symbols and
 * abbreviations the set uses, each only when a sheet uses it. Made last, once every other sheet
 * is drawn and numbered; an index too long for one cover goes on over the next.
 *
 * SHT-75: under the project, the author's own words from the words file beside the plan: the
 * design idea, then "Assumed, please confirm" (their lines, then the brief's assumed wishes not
 * already said, `coverWords.ts`), "To be decided" and "Notes", a heading only over a list that
 * has lines; then the areas by level and the key figures, from the figures the areas and the
 * room schedule print (`planAreas`), never worked out again, the key figures as `grid_figures`
 * gives them (SHT-90, `quantities/keyFigures.ts`); then the index. Words that do not
 * fit go on over the next cover page, as the index does, and nothing is cut.
 */
import { buildFloorPlan, planFloors, planForFloor, withPatterns } from '@ongrid/floorplan/geometry'
import { say, type MessageKey } from '@ongrid/floorplan/messages'
import { statedDisplay } from '@ongrid/floorplan/types/units'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { planAreas } from '../../quantities/areas'
import { keyFigures } from '../../quantities/keyFigures'
import { surveyPlan } from '../../quantities/survey'
import { lead, LINE, textNode, wrap } from '../drawingSheet'
import { sheetSectionLines } from '../sideDrawings'
import type { SetContext, SetFamily } from './context'
import { AUTHOR_WORDS, coverAssumed } from './coverWords'
import { SET_INK, SET_PAPER } from './look'
import { areaOf, framedNodes, type SetArea, type SetPage } from './page'
import { areaWords } from './schedules'
import { tableAreas, TABLE_TEXT, type SetColumn, type SetRow } from './table'

const PROJECT_SIZE = 7
const HEADING = 4.5
const GLYPH = 10
const GAP = 10
const n = (value: number): string => String(Math.round(value * 1000) / 1000)

type SetSymbol = 'section' | 'interior' | 'north' | 'door' | 'window' | 'room' | 'scaleBar'

/** A symbol as the set draws it, in a `GLYPH`-millimetre box from (`x`, `y`). */
function glyph(symbol: SetSymbol, x: number, y: number): SvgNode[] {
  const cx = x + GLYPH / 2
  const cy = y + GLYPH / 2
  const stroke = { stroke: SET_INK, 'stroke-width': n(LINE.rule) }
  const mark = (text: string): SvgNode => textNode(cx, cy + 0.9, TABLE_TEXT, text, { 'text-anchor': 'middle', 'font-weight': 600 })
  switch (symbol) {
    case 'section':
      return [
        el('circle', { cx: n(cx - 1), cy: n(cy), r: 3, fill: SET_PAPER, ...stroke }),
        el('path', { d: `M${n(cx + 2)},${n(cy - 2)}L${n(cx + 4.5)},${n(cy)}L${n(cx + 2)},${n(cy + 2)}Z`, fill: SET_INK }),
        textNode(cx - 1, cy + 0.9, TABLE_TEXT, 'A', { 'text-anchor': 'middle', 'font-weight': 600 }),
      ]
    case 'interior':
      // SHT-72: a disc with an arrow at each wall drawn, each with its view's number.
      return [
        ...[[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => el('path', { d: `M${n(cx + dx! * 3.4)},${n(cy + dy! * 3.4)}L${n(cx + dx! * 1.2 - dy! * 1.2)},${n(cy + dy! * 1.2 + dx! * 1.2)}L${n(cx + dx! * 1.2 + dy! * 1.2)},${n(cy + dy! * 1.2 - dx! * 1.2)}Z`, fill: SET_INK })),
        el('circle', { cx: n(cx), cy: n(cy), r: 1.5, fill: SET_PAPER, ...stroke }),
        textNode(cx, cy - 3.9, TABLE_TEXT * 0.7, '1', { 'text-anchor': 'middle', 'font-weight': 600 }),
      ]
    case 'north':
      return [
        el('circle', { cx: n(cx), cy: n(cy + 1), r: 3.4, fill: 'none', ...stroke }),
        el('path', { d: `M${n(cx)},${n(cy - 1.9)}L${n(cx + 1.5)},${n(cy + 2.8)}L${n(cx)},${n(cy + 1.9)}L${n(cx - 1.5)},${n(cy + 2.8)}Z`, fill: SET_INK }),
        textNode(cx, cy - 3, TABLE_TEXT * 0.8, 'N', { 'text-anchor': 'middle', 'font-weight': 600 }),
      ]
    case 'door': return [mark('D1')]
    case 'window': return [mark('W1')]
    case 'room': return [mark('1')]
    case 'scaleBar':
      return Array.from({ length: 4 }, (_, i) => el('rect', { x: n(x + i * 2.5), y: n(cy - 0.8), width: 2.5, height: 1.6, fill: i % 2 === 0 ? SET_INK : SET_PAPER, ...stroke }))
  }
}

/** The symbols the set's sheets use, in the order the key lists them. */
function symbolsUsed(context: SetContext, others: readonly SetPage[]): SetSymbol[] {
  const { plan } = context.loaded
  const floors = planFloors(plan)
  const north = context.settings.north && floors.length > 0 && buildFloorPlan(planForFloor(withPatterns(plan), floors[0]!.id)).north !== null
  const doors = plan.openings.some((o) => o.type === 'door')
  const windows = plan.openings.some((o) => o.type === 'window')
  return [
    ...(sheetSectionLines(plan).length > 0 ? ['section' as const] : []),
    ...(others.some((page) => page.family === 'interior-elevations') ? ['interior' as const] : []),
    ...(north ? ['north' as const] : []),
    ...(doors ? ['door' as const] : []),
    ...(windows ? ['window' as const] : []),
    ...(plan.rooms.length > 0 ? ['room' as const] : []),
    'scaleBar' as const,
  ]
}

/** The key's two lists, symbols then abbreviations, laid in a column of `width` millimetres from (`x`, `y`). */
function keyNodes(context: SetContext, others: readonly SetPage[], x: number, y: number, width: number): { nodes: SvgNode[]; end: number } {
  const s = (key: MessageKey): string => say(context.language, key)
  const { plan } = context.loaded
  const out: SvgNode[] = [textNode(x, y + HEADING, HEADING, s('sheet.set.symbols'), { 'font-weight': 600 })]
  let top = y + lead(HEADING) + 2
  for (const symbol of symbolsUsed(context, others)) {
    out.push(...glyph(symbol, x, top))
    const lines = wrap(context.measure, s(`sheet.set.symbol.${symbol}` as MessageKey), TABLE_TEXT, width - GLYPH - 3)
    lines.forEach((line, i) => out.push(textNode(x + GLYPH + 3, top + GLYPH / 2 + 0.9 + i * lead(TABLE_TEXT), TABLE_TEXT, line)))
    top += Math.max(GLYPH, lines.length * lead(TABLE_TEXT) + 4)
  }
  top += 4
  const abbreviations: MessageKey[] = [
    ...(plan.openings.some((o) => o.type === 'door') ? ['sheet.set.abbr.door' as const] : []),
    ...(plan.openings.some((o) => o.type === 'window') ? ['sheet.set.abbr.window' as const] : []),
    ...(plan.openings.some((o) => o.type !== 'door' && o.type !== 'window') ? ['sheet.set.abbr.opening' as const] : []),
    ...(others.some((page) => page.scale === null) ? ['sheet.set.abbr.notToScale' as const] : []),
    'sheet.set.abbr.revision',
  ]
  out.push(textNode(x, top + HEADING, HEADING, s('sheet.set.abbreviations'), { 'font-weight': 600 }))
  top += lead(HEADING) + 2
  for (const key of abbreviations) {
    for (const line of wrap(context.measure, s(key), TABLE_TEXT, width)) {
      out.push(textNode(x, top + TABLE_TEXT, TABLE_TEXT, line))
      top += lead(TABLE_TEXT)
    }
  }
  return { nodes: out, end: top }
}

const IDEA_TEXT = 3.2
const LIST_TEXT = 2.8
const BULLET = '•'
const INDENT = 4
/** The least height left under the words for the index to start on the same page: its heading, heads and two rows. */
const INDEX_LEAST = 30

/** A piece of the cover's words: its height, its space above (dropped at a page's top), and its nodes at a top of `y`. */
interface Piece {
  readonly part: string
  readonly height: number
  readonly above: number
  readonly nodes: (y: number) => SvgNode[]
  /** A heading stays with the piece after it; `continued` heads its section again on the next page. */
  readonly heading?: boolean
  readonly continued?: string
}

/** The cover's words as pieces, in their order, in a column `width` wide from `x`. */
function wordPieces(context: SetContext, x: number, width: number): Piece[] {
  const s = (key: MessageKey, values?: Parameters<typeof say>[2]): string => say(context.language, key, values)
  const { measure, words } = context
  const pieces: Piece[] = []
  const heading = (part: string, title: string): void => {
    pieces.push({ part, height: lead(HEADING), above: GAP * 0.6, heading: true, continued: s('sheet.set.continued', { title }), nodes: (y) => [textNode(x, y + HEADING, HEADING, title, { 'font-weight': 600 })] })
  }
  const lines = (part: string, title: string, texts: readonly string[]): void => {
    if (texts.length === 0) return
    heading(part, title)
    for (const text of texts) {
      const wrapped = wrap(measure, text, LIST_TEXT, width - INDENT)
      pieces.push({
        part, height: wrapped.length * lead(LIST_TEXT), above: 1, continued: s('sheet.set.continued', { title }),
        nodes: (y) => [
          textNode(x, y + lead(LIST_TEXT) - 0.3 * LIST_TEXT, LIST_TEXT, BULLET),
          ...wrapped.map((line, i) => textNode(x + INDENT, y + (i + 1) * lead(LIST_TEXT) - 0.3 * LIST_TEXT, LIST_TEXT, line, { 'data-part': AUTHOR_WORDS })),
        ],
      })
    }
  }
  // The idea, under the project's name, a paragraph at a time, line by line.
  for (const [p, paragraph] of (words?.idea ?? []).entries()) {
    for (const [i, line] of wrap(measure, paragraph, IDEA_TEXT, width).entries()) {
      pieces.push({ part: 'cover-idea', height: lead(IDEA_TEXT), above: i === 0 && p > 0 ? 2 : 0, continued: s('sheet.set.continued', { title: context.project }), nodes: (y) => [textNode(x, y + lead(IDEA_TEXT) - 0.3 * IDEA_TEXT, IDEA_TEXT, line, { 'data-part': AUTHOR_WORDS })] })
    }
  }
  lines('cover-assumed', s('sheet.set.cover.assumed'), coverAssumed(words?.assumed ?? [], context.briefAssumed ?? []))
  lines('cover-to-decide', s('sheet.set.cover.toDecide'), words?.toDecide ?? [])
  lines('cover-notes', s('sheet.set.cover.notes'), words?.notes ?? [])
  // SHT-100: what the set says of how it was numbered, under the notes, in Grid's words.
  const numbering = context.numberingNotes ?? []
  if (numbering.length > 0) {
    if ((words?.notes ?? []).length === 0) heading('cover-numbering', s('sheet.set.cover.notes'))
    for (const text of numbering) {
      const wrapped = wrap(measure, text, LIST_TEXT, width - INDENT)
      pieces.push({
        part: 'cover-numbering', height: wrapped.length * lead(LIST_TEXT), above: 1, continued: s('sheet.set.continued', { title: s('sheet.set.cover.notes') }),
        nodes: (y) => [
          textNode(x, y + lead(LIST_TEXT) - 0.3 * LIST_TEXT, LIST_TEXT, BULLET),
          ...wrapped.map((line, i) => textNode(x + INDENT, y + (i + 1) * lead(LIST_TEXT) - 0.3 * LIST_TEXT, LIST_TEXT, line)),
        ],
      })
    }
  }
  return pieces
}

/** SHT-75: the areas by level and the key figures, in the set's units, as the areas and room schedule print them. */
export function figurePieces(context: SetContext, x: number, width: number): Piece[] {
  const s = (key: MessageKey, values?: Parameters<typeof say>[2]): string => say(context.language, key, values)
  const plan = context.loaded.plan
  if (plan.rooms.length === 0) return []
  const display = statedDisplay({ ...(plan.display ?? {}), language: context.language })
  const area = areaWords(display)
  const areas = planAreas(surveyPlan(plan))
  const figure = (value: number | null): string => (value === null ? s('sheet.set.notKnown') : area.figure(value))
  const pieces: Piece[] = []
  const row = (part: string, cells: readonly [string, string, string], bold: boolean): Piece => ({
    part, height: lead(TABLE_TEXT) + 1, above: 0,
    nodes: (y) => {
      const at = y + lead(TABLE_TEXT) - 0.3 * TABLE_TEXT + 0.5
      const weight: Record<string, number> = bold ? { 'font-weight': 600 } : {}
      return [
        textNode(x, at, TABLE_TEXT, cells[0], weight),
        textNode(x + width * 0.75, at, TABLE_TEXT, cells[1], { 'text-anchor': 'end', ...weight }),
        textNode(x + width, at, TABLE_TEXT, cells[2], { 'text-anchor': 'end', ...weight }),
        ...(bold ? [el('line', { x1: n(x), y1: n(y + lead(TABLE_TEXT) + 1), x2: n(x + width), y2: n(y + lead(TABLE_TEXT) + 1), stroke: SET_INK, 'stroke-width': n(LINE.rule) })] : []),
      ]
    },
  })
  const title = s('sheet.set.cover.areas', { unit: area.unit })
  pieces.push({ part: 'cover-areas', height: lead(HEADING), above: GAP * 0.6, heading: true, nodes: (y) => [textNode(x, y + HEADING, HEADING, title, { 'font-weight': 600 })] })
  pieces.push({ ...row('cover-areas', [s('sheet.set.cover.level'), s('sheet.set.cover.gross'), s('sheet.set.cover.net')], true), heading: true })
  const names = new Map(planFloors(plan).map((floor) => [floor.id, floor.name] as const))
  for (const floor of areas.floors) pieces.push(row('cover-areas', [names.get(floor.floor) ?? floor.floor, figure(floor.grossInternal), figure(floor.net)], false))
  pieces.push(row('cover-areas', [s('sheet.set.total'), figure(areas.grossInternal), figure(areas.net)], true))
  // The key figures: the totals again, the storeys (above and below ground, of the tallest building) and the height to the top of the roof.
  // SHT-90: as grid_figures gives them (`keyFigures`), so the cover and the tool say the same.
  const key = keyFigures(plan, { language: context.language, areas })
  const text = (id: string): string | undefined => key.figures.find((one) => one.key === id)?.text
  const height = text('top.ground')
  const figures: [MessageKey, string][] = [
    ['sheet.set.cover.figure.gross', text('gross') ?? `${figure(null)} ${area.unit}`],
    ['sheet.set.cover.figure.net', text('net')!],
    ['sheet.set.cover.figure.storeys', text('storeys')!],
    ...(height === undefined ? [] : [['sheet.set.cover.figure.height', height] as [MessageKey, string]]),
  ]
  const figuresTitle = s('sheet.set.cover.figures')
  pieces.push({ part: 'cover-figures', height: lead(HEADING), above: GAP * 0.6, heading: true, nodes: (y) => [textNode(x, y + HEADING, HEADING, figuresTitle, { 'font-weight': 600 })] })
  for (const [key, value] of figures) {
    pieces.push({
      part: 'cover-figures', height: lead(TABLE_TEXT) + 0.6, above: 0,
      nodes: (y) => [
        textNode(x, y + lead(TABLE_TEXT) - 0.3 * TABLE_TEXT, TABLE_TEXT, s(key)),
        textNode(x + width, y + lead(TABLE_TEXT) - 0.3 * TABLE_TEXT, TABLE_TEXT, value, { 'text-anchor': 'end', 'font-weight': 600, 'data-part': 'cover-figure' }),
      ],
    })
  }
  return pieces
}

/** The pieces laid down the column from `top` on the first page and `area.y` on the others; each page's nodes, and where the last one ends. */
function flow(pieces: readonly Piece[], area: SetArea, top: number, x: number): { pages: SvgNode[][]; end: number } {
  const bottom = area.y + area.height
  const pages: SvgNode[][] = [[]]
  let y = top
  let fresh = true
  const groups = new Map<string, SvgNode[]>()
  const close = (): void => {
    pages[pages.length - 1]!.push(...[...groups].map(([part, nodes]) => el('g', { 'data-part': part }, nodes)))
    groups.clear()
  }
  for (const [i, piece] of pieces.entries()) {
    const above = fresh ? 0 : piece.above
    // A heading keeps the piece after it on its page.
    const kept = piece.heading === true ? (pieces[i + 1]?.height ?? 0) + (pieces[i + 1]?.above ?? 0) : 0
    if (!fresh && y + above + piece.height + kept > bottom) {
      close()
      pages.push([])
      y = area.y
      fresh = true
      // A section that goes on over the page says so, unless the page starts with its heading.
      if (piece.heading !== true && piece.continued !== undefined) {
        const title = piece.continued
        groups.set(piece.part, [textNode(x, y + HEADING, HEADING, title, { 'font-weight': 600 })])
        y += lead(HEADING) + 1
        fresh = false
      }
    }
    const at = y + (fresh ? 0 : piece.above)
    groups.set(piece.part, [...(groups.get(piece.part) ?? []), ...piece.nodes(at)])
    y = at + piece.height
    fresh = false
  }
  close()
  return { pages, end: y }
}

function cover(context: SetContext, others: readonly SetPage[]): SetPage[] {
  const s = (key: MessageKey): string => say(context.language, key)
  const title = s('sheet.set.cover')
  const block = context.block(title, null)
  const area = areaOf(context.paper, block)
  const projectLines = wrap(context.measure, context.project, PROJECT_SIZE, area.width * 0.62, true)
  const head = projectLines.map((line, i) => textNode(area.x, area.y + (i + 1) * lead(PROJECT_SIZE) - 0.3 * PROJECT_SIZE, PROJECT_SIZE, line, { 'font-weight': 600, 'data-part': 'cover-project' }))
  const below = area.y + projectLines.length * lead(PROJECT_SIZE) + GAP
  const indexWidth = area.width * 0.62
  // SHT-75: the author's words and the figures, down the index's column, over as many pages as they take.
  const words = flow(wordPieces(context, area.x, indexWidth), area, below, area.x)
  const column: SetArea = { x: area.x, y: area.y, width: indexWidth, height: area.height }
  const startY = words.end === below ? below : words.end + GAP
  const onPage = area.y + area.height - startY >= INDEX_LEAST
  const indexArea: SetArea = onPage ? { ...column, y: startY, height: area.y + area.height - startY } : column
  const columns: SetColumn[] = [
    { heading: s('sheet.set.index.number'), share: 1.2 },
    { heading: s('sheet.set.index.title'), share: 4 },
    { heading: s('sheet.set.index.scale'), share: 1.8 },
    { heading: s('sheet.set.index.revision'), share: 0.8 },
  ]
  const revision = context.words?.revision ?? ''
  // SHT-74: each sheet's own letter, when the plan has issues.
  const rows: SetRow[] = others.map((page) => ({ cells: [page.number, page.title, page.scale ?? s('sheet.set.index.noScale'), page.revision ?? revision] }))
  // SHT-100: a sheet of the last issue that no sheet holds now keeps its number, unused, and its row says it was withdrawn.
  for (const gone of [...(context.withdrawn?.sheets ?? [])].reverse()) {
    const at = gone.after === null ? 0 : rows.findIndex((row) => row.cells[0] === gone.after) + 1
    rows.splice(at, 0, { cells: [gone.number, gone.title, s('sheet.set.index.withdrawn'), context.withdrawn!.letter] })
  }
  const index = s('sheet.set.index')
  const areas = tableAreas(context.measure, index, say(context.language, 'sheet.set.continued', { title: index }), columns, rows, indexArea, column)
  // The index starts on the last page of words, or on the page after it when too little is left.
  const first = words.pages.length - (onPage ? 1 : 0)
  const count = Math.max(words.pages.length, first + areas.length)
  const keyX = area.x + indexWidth + GAP
  const keyWidth = area.x + area.width - keyX
  // FIX-7: the areas by level and the key figures stand in the right column under the symbols key, so the words and the index keep the left column to themselves; they go over the next page's right column only when the key and they do not fit.
  const key = keyNodes(context, others, keyX, below, keyWidth)
  const column2: SetArea = { x: keyX, y: area.y, width: keyWidth, height: area.height }
  const figures = flow(figurePieces(context, keyX, keyWidth), column2, key.end + GAP * 0.6, keyX)
  const pagesOf = Math.max(count, figures.pages.length)
  return Array.from({ length: pagesOf }, (_, i) => ({
    family: 'cover', title, scale: null, paper: context.paper, number: '',
    nodes: framedNodes(context.paper, block, [
      ...(i === 0 ? head : []),
      ...(words.pages[i] ?? []),
      ...(i >= first && areas[i - first] !== undefined ? [el('g', { 'data-part': 'drawing-index' }, areas[i - first]!)] : []),
      ...(i === 0 ? [el('g', { 'data-part': 'set-key' }, key.nodes)] : []),
      ...(figures.pages[i] ?? []),
    ]),
  }))
}

export const coverFamily: SetFamily = { pages: cover }
