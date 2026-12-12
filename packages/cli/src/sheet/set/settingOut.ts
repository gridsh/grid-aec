/**
 * SHT-67: the setting-out sheet, what a builder pegs the building out from: a plan of the
 * building's outline on its plot at a true scale, with the origin, every numbered point and each
 * outside wall's distance to the boundary line it faces, and a table of the points (number, E, N,
 * what each is). Every figure is `settingOut`'s (`@ongrid/floorplan/geometry/settingOut`); nothing
 * is measured here.
 *
 * The page is a true-scale drawing sheet (`drawingSheet.ts`): its frame, title block, scale bar
 * and north arrow, in paper millimetres. The plan stands at the left, the table at the right above
 * the title block; a table longer than the page goes on over more pages of the same paper. The
 * paper is the one asked for, else the smallest of A3 to A0 the plan fits at 1:100 or 1:200; the
 * scale 1:100, else 1:200, whichever fits it. A plot too large for either on the paper is drawn
 * at the next common scale that fits, and the sheet says so.
 *
 * Pure: a loaded plan in, pages out, the same pages for the same plan.
 */
import { computeBounds, planFloors, resolveFloor, type Bounds, type Vec2 } from '@ongrid/floorplan/geometry'
import { boundaryEdgeSaid, plotBoundary } from '@ongrid/floorplan/geometry/plot'
import { settingOut, type SettingOut } from '@ongrid/floorplan/geometry/settingOut'
import { DEFAULT_LANGUAGE, say, sayValue, type Language } from '@ongrid/floorplan/messages'
import { showLength, statedDisplay, type Display } from '@ongrid/floorplan/types/units'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import type { LoadedPlan } from '../../command/plan'
import { projectWithPlace } from '../../describe/site'
import { COMMON_SCALES, GAP, INK, inFeet, lead, LINE, MARGIN, PAD, PAPER_FILL, QUIET, scaleBarNodes, scaleText, TEXT_MM, textNode, titleBlock, wrap, type DrawingSheet, type DrawingSheetOptions, type DrawingWords, type MeasureText } from '../drawingSheet'
import { paperSize, type PaperName } from '../drawingPapers'
import { sheetDate } from '../pages'
import { placeDate, titleFieldRows } from '../titleFields'
import type { SetContext, SetFamily } from './context'
import type { SetPage } from './page'
import { SET_BLOCK_WIDTH } from './titleBlock'

/** What the setting-out sheet is asked. */
export interface SettingOutRequest {
  /** N in 1:N; 1:100, else 1:200, whichever fits, when left out. */
  readonly scale?: number
  /** The paper; the smallest of A3 to A0 the plan fits when left out. */
  readonly paper?: PaperName
  /** The floor set out, by id; the floor on the ground when left out. */
  readonly floor?: string
  /** The boundary's corner the coordinates are measured from, by number; the one down and to the left when left out. */
  readonly corner?: number
}

/** The scales tried in turn, and the papers, smallest first. */
const SCALES = [100, 200] as const
const PAPERS: readonly PaperName[] = ['A3', 'A2', 'A1', 'A0']
/** The table's width, the title block's, at the right of the page. */
const COLUMN = 110
/** Room kept round the drawing for the points' numbers and the figures, in millimetres. */
const ROOM = 8
/** A point's dot, and how far its number stands from it, in millimetres. */
const DOT = 0.45
const LABEL_GAP = 0.8
/** The north arrow's and the origin's marks, in millimetres. */
const NORTH_RADIUS = 5
const ORIGIN_RADIUS = 1.6
const AXIS = 9
const TICK = 1.2
const BAR_ROW = 2 * NORTH_RADIUS + 4
/** The boundary drawn chain-dotted, the centre lines dash-dotted, in millimetres. */
const BOUNDARY_DASH = '6 1.5 1 1.5'
const CENTRE_DASH = '3 1 0.6 1'
const OUTLINE_PEN = 0.5

const n = (value: number): string => String(Math.round(value * 1000) / 1000)

interface Cell { readonly text: string; readonly end?: boolean }
interface Column { readonly width: number; readonly end?: boolean }
interface Table { readonly heading: string; readonly columns: readonly Column[]; readonly head: readonly string[]; readonly rows: readonly (readonly Cell[])[] }

/** A table laid into slots: each piece the rows of one slot, with its heading on the first. */
interface Piece { readonly table: Table; readonly first: boolean; readonly rows: readonly (readonly Cell[])[] }

interface Slot { readonly x: number; readonly y: number; readonly height: number }

const rowLines = (measure: MeasureText, table: Table, row: readonly Cell[]): string[][] =>
  row.map((cell, i) => wrap(measure, cell.text, TEXT_MM.note, table.columns[i]!.width - 2))
const rowHeight = (lines: readonly (readonly string[])[]): number => Math.max(1, ...lines.map((l) => l.length)) * lead(TEXT_MM.note) + 0.8
// Read when a table is laid, not when the module loads: the set's sheets and the parts import each other through the checks.
const headingHeight = (): number => lead(TEXT_MM.value) + 1
const headHeight = (): number => lead(TEXT_MM.note) + 1.2

/** The tables flowed into slots in turn, each slot's rows under the table's heading row again. */
function flow(measure: MeasureText, tables: readonly Table[], slots: (index: number) => Slot): { pieces: Piece[]; slot: number }[] {
  const out: { pieces: Piece[]; slot: number }[] = []
  let index = 0
  let used = 0
  let current: Piece[] = []
  const next = (): void => {
    out.push({ pieces: current, slot: index })
    current = []
    index += 1
    used = 0
  }
  for (const table of tables) {
    let rows: (readonly Cell[])[] = []
    let first = true
    const gap = used === 0 ? 0 : GAP
    const top = (first ? headingHeight() : 0) + headHeight()
    if (used + gap + top + (table.rows.length === 0 ? 0 : rowHeight(rowLines(measure, table, table.rows[0]!))) > slots(index).height && used > 0) next()
    used += used === 0 ? top : gap + top
    for (const row of table.rows) {
      const height = rowHeight(rowLines(measure, table, row))
      if (used + height > slots(index).height && rows.length > 0) {
        current.push({ table, first, rows })
        next()
        rows = []
        first = false
        used = headHeight()
      }
      rows.push(row)
      used += height
    }
    current.push({ table, first, rows })
  }
  if (current.length > 0) out.push({ pieces: current, slot: index })
  return out
}

/** One slot's tables, drawn from its top. */
function tableNodes(measure: MeasureText, pieces: readonly Piece[], slot: Slot): SvgNode[] {
  const nodes: SvgNode[] = []
  let y = slot.y
  pieces.forEach((piece, k) => {
    if (k > 0) y += GAP
    const { table } = piece
    const width = table.columns.reduce((sum, c) => sum + c.width, 0)
    if (piece.first) {
      nodes.push(textNode(slot.x, y + TEXT_MM.value, TEXT_MM.value, table.heading, { 'data-part': 'table-heading', 'font-weight': 600 }))
      y += headingHeight()
    }
    const cellNodes = (cells: readonly Cell[], top: number, extra: Record<string, string | number>): SvgNode[] => {
      let x = slot.x
      return cells.flatMap((cell, i) => {
        const column = table.columns[i]!
        const lines = wrap(measure, cell.text, TEXT_MM.note, column.width - 2)
        const at = column.end === true ? x + column.width - 1 : x + 1
        x += column.width
        return lines.map((words, j) => textNode(at, top + (j + 1) * lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, words, { ...(column.end === true ? { 'text-anchor': 'end' } : {}), ...extra }))
      })
    }
    nodes.push(...cellNodes(table.head.map((text) => ({ text })), y, { fill: QUIET }))
    y += headHeight()
    nodes.push(el('line', { x1: n(slot.x), y1: n(y - 0.6), x2: n(slot.x + width), y2: n(y - 0.6), stroke: INK, 'stroke-width': n(LINE.rule) }))
    for (const row of piece.rows) {
      nodes.push(...cellNodes(row, y, {}))
      y += rowHeight(rowLines(measure, table, row))
    }
  })
  return [el('g', { 'data-part': 'setting-out-table' }, nodes)]
}

/** The north arrow, turned to the north the plan states. */
function northNodes(x: number, y: number, turn: number, language: Language): SvgNode {
  const degrees = (-turn * 180) / Math.PI
  return el('g', { 'data-part': 'north-arrow', transform: `translate(${n(x)} ${n(y)}) rotate(${n(degrees)})` }, [
    el('circle', { cx: 0, cy: 0, r: NORTH_RADIUS, fill: 'none', stroke: INK, 'stroke-width': n(LINE.rule) }),
    el('path', { d: 'M0,-4.2L2.2,2.6L0,1.3L-2.2,2.6Z', fill: INK }),
    textNode(0, -NORTH_RADIUS - 1, TEXT_MM.note, say(language, 'sheet.north.letter'), { 'text-anchor': 'middle', 'font-weight': 600 }),
  ])
}

/** The extent the drawing shows, in plan metres: the plot, the building and every point. */
export function extentOf(out: SettingOut): Bounds {
  return computeBounds([...(out.boundary ?? []), ...out.outline.flat(), ...out.points.map((p) => p.at), ...out.distances.flatMap((d) => [d.from, d.to]), out.frame.origin])
}

/** The figures as the coordinates are given: to the millimetre, in the plan's length unit. */
function coordinateDisplay(display: Display): Display {
  if (display.length === 'ft-in') return { ...display, precision: Math.max(display.precision ?? 0, 3) }
  const decimals = { m: 3, cm: 1, mm: 0, shaku: 2, ken: 3 }[display.length]
  return { ...display, precision: decimals }
}

interface Words { readonly words: DrawingWords; readonly tables: readonly Table[] }

/** The setting-out drawing as drawn on paper: its elements, and where its origin and each point's dot and number stand. */
export interface SettingOutDrawn {
  readonly nodes: SvgNode[]
  readonly origin: Vec2
  readonly dots: readonly { readonly number: number; readonly at: Vec2 }[]
  /** Each point's number: the middle of its foot, where its words stand. */
  readonly numbers: readonly { readonly number: number; readonly at: Vec2 }[]
}

/**
 * SHT-81: the setting-out drawing on paper, the plan's metres taken there by `toPaper`: the
 * boundary chain-dotted, the walls' centre lines, the building's outline, each outside wall's
 * distance to the boundary, the origin with its arrows, and each numbered point with its number
 * placed clear of the rest. The setting-out sheet draws it on its page and the setting-out part
 * alone (`parts/settingOutPart.ts`), so the two never differ.
 */
export function settingOutDrawing(out: SettingOut, toPaper: (p: Vec2) => Vec2, measure: MeasureText, language: Language, length: (metres: number) => string): SettingOutDrawn {
  const points = (ring: readonly Vec2[]): string => ring.map((p) => { const q = toPaper(p); return `${n(q.x)},${n(q.y)}` }).join(' ')

  const drawing: SvgNode[] = []
  if (out.boundary !== null) drawing.push(el('polygon', { 'data-part': 'boundary', points: points(out.boundary), fill: 'none', stroke: INK, 'stroke-width': n(LINE.frame), 'stroke-dasharray': BOUNDARY_DASH }))
  for (const tag of out.tags) {
    const a = toPaper(tag.start)
    const b = toPaper(tag.end)
    drawing.push(el('line', { 'data-part': 'centre-line', 'data-tag': tag.tag, x1: n(a.x), y1: n(a.y), x2: n(b.x), y2: n(b.y), stroke: QUIET, 'stroke-width': n(LINE.rule), 'stroke-dasharray': CENTRE_DASH }))
  }
  for (const ring of out.outline) drawing.push(el('polygon', { 'data-part': 'outline', points: points(ring), fill: 'none', stroke: INK, 'stroke-width': n(OUTLINE_PEN), 'stroke-linejoin': 'miter' }))

  // What a number keeps off: every dot, every figure and every number placed before it.
  const taken: { x0: number; y0: number; x1: number; y1: number }[] = []
  const clear = (box: { x0: number; y0: number; x1: number; y1: number }): number => taken.filter((t) => box.x0 < t.x1 && t.x0 < box.x1 && box.y0 < t.y1 && t.y0 < box.y1).length

  // The distances: a line square to the boundary from the face, ticked at both ends, its figure along it.
  for (const d of out.distances) {
    const a = toPaper(d.from)
    const b = toPaper(d.to)
    const long = Math.hypot(b.x - a.x, b.y - a.y)
    if (long <= 0) continue
    const along = { x: (b.x - a.x) / long, y: (b.y - a.y) / long }
    const tick = { x: ((along.x - along.y) * TICK) / 2 / Math.SQRT2, y: ((along.y + along.x) * TICK) / 2 / Math.SQRT2 }
    let degrees = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
    if (degrees > 90) degrees -= 180
    if (degrees <= -90) degrees += 180
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const text = length(d.distance)
    const wide = measure(text, TEXT_MM.note)
    drawing.push(el('g', { 'data-part': 'boundary-distance', 'data-tags': d.tags.join(' '), 'data-edge': d.edge }, [
      el('line', { x1: n(a.x), y1: n(a.y), x2: n(b.x), y2: n(b.y), stroke: INK, 'stroke-width': n(LINE.rule) }),
      ...[a, b].map((end) => el('line', { x1: n(end.x - tick.x), y1: n(end.y - tick.y), x2: n(end.x + tick.x), y2: n(end.y + tick.y), stroke: INK, 'stroke-width': n(LINE.frame) })),
      el('g', { transform: `translate(${n(middle.x)} ${n(middle.y)}) rotate(${n(degrees)})` }, [textNode(0, -0.8, TEXT_MM.note, text, { 'text-anchor': 'middle', 'data-part': 'distance-figure' })]),
    ]))
    const reach = Math.max(wide / 2, TEXT_MM.note) + 0.5
    taken.push({ x0: middle.x - reach, y0: middle.y - reach, x1: middle.x + reach, y1: middle.y + reach })
  }

  // The origin: a circle crossed, the E and N arrows from it, and its name.
  const o = toPaper(out.frame.origin)
  const east = { x: out.frame.east.x, y: -out.frame.east.y }
  const north = { x: out.frame.north.x, y: -out.frame.north.y }
  const arrow = (way: Vec2, letter: string): SvgNode[] => {
    const tip = { x: o.x + way.x * AXIS, y: o.y + way.y * AXIS }
    const side = { x: -way.y, y: way.x }
    const head = `M${n(tip.x)},${n(tip.y)}L${n(tip.x - way.x * 1.6 + side.x * 0.6)},${n(tip.y - way.y * 1.6 + side.y * 0.6)}L${n(tip.x - way.x * 1.6 - side.x * 0.6)},${n(tip.y - way.y * 1.6 - side.y * 0.6)}Z`
    const at = { x: tip.x + way.x * 2, y: tip.y + way.y * 2 + TEXT_MM.note * 0.35 }
    taken.push({ x0: at.x - 1.5, y0: at.y - TEXT_MM.note, x1: at.x + 1.5, y1: at.y + 0.5 })
    return [
      el('line', { x1: n(o.x), y1: n(o.y), x2: n(tip.x), y2: n(tip.y), stroke: INK, 'stroke-width': n(LINE.rule) }),
      el('path', { d: head, fill: INK }),
      textNode(at.x, at.y, TEXT_MM.note, letter, { 'text-anchor': 'middle', 'font-weight': 600 }),
    ]
  }
  const originName = say(language, 'sheet.settingOut.origin.mark')
  drawing.push(el('g', { 'data-part': 'origin' }, [
    el('circle', { cx: n(o.x), cy: n(o.y), r: ORIGIN_RADIUS, fill: PAPER_FILL, stroke: INK, 'stroke-width': n(LINE.frame) }),
    el('line', { x1: n(o.x - ORIGIN_RADIUS), y1: n(o.y), x2: n(o.x + ORIGIN_RADIUS), y2: n(o.y), stroke: INK, 'stroke-width': n(LINE.rule) }),
    el('line', { x1: n(o.x), y1: n(o.y - ORIGIN_RADIUS), x2: n(o.x), y2: n(o.y + ORIGIN_RADIUS), stroke: INK, 'stroke-width': n(LINE.rule) }),
    ...arrow(east, say(language, 'sheet.settingOut.east.letter')),
    ...arrow(north, say(language, 'sheet.north.letter')),
    textNode(o.x - east.x * 2.5 - north.x * 2.5, o.y - east.y * 2.5 - north.y * 2.5 + TEXT_MM.note, TEXT_MM.note, originName, { 'text-anchor': 'end', 'font-weight': 600 }),
  ]))
  taken.push({ x0: o.x - ORIGIN_RADIUS, y0: o.y - ORIGIN_RADIUS, x1: o.x + ORIGIN_RADIUS, y1: o.y + ORIGIN_RADIUS })

  // The points: a dot each (open on a centre line alone), and its number beside it, clear of the rest.
  const dots = out.points.map((p) => ({ p, at: toPaper(p.at) }))
  for (const { at } of dots) taken.push({ x0: at.x - DOT, y0: at.y - DOT, x1: at.x + DOT, y1: at.y + DOT })
  const numbers: SvgNode[] = []
  const numberAt: { number: number; at: Vec2 }[] = []
  const ways = [[1, -1], [1, 1], [-1, -1], [-1, 1], [1, 0], [-1, 0], [0, -1], [0, 1]] as const
  for (const { p, at } of dots) {
    const text = String(p.number)
    const wide = measure(text, TEXT_MM.note)
    const high = TEXT_MM.note * 0.75
    let best: { box: { x0: number; y0: number; x1: number; y1: number }; hits: number } | null = null
    for (const reach of [LABEL_GAP, LABEL_GAP + 1.5, LABEL_GAP + 3]) {
      for (const [dx, dy] of ways) {
        const cx = at.x + dx * (DOT + reach + wide / 2)
        const cy = at.y + dy * (DOT + reach + high / 2)
        const box = { x0: cx - wide / 2, y0: cy - high / 2, x1: cx + wide / 2, y1: cy + high / 2 }
        const hits = clear(box)
        if (best === null || hits < best.hits) best = { box, hits }
        if (hits === 0) break
      }
      if (best !== null && best.hits === 0) break
    }
    taken.push(best!.box)
    numberAt.push({ number: p.number, at: { x: (best!.box.x0 + best!.box.x1) / 2, y: best!.box.y1 } })
    numbers.push(textNode((best!.box.x0 + best!.box.x1) / 2, best!.box.y1, TEXT_MM.note, text, { 'text-anchor': 'middle', 'data-part': 'point-number' }))
  }
  drawing.push(el('g', { 'data-part': 'points' }, [
    ...dots.map(({ p, at }) => el('circle', { 'data-point': p.number, cx: n(at.x), cy: n(at.y), r: DOT, fill: p.corner || p.face.length > 0 ? INK : PAPER_FILL, stroke: INK, 'stroke-width': n(LINE.rule) })),
    ...numbers,
  ]))
  return { nodes: drawing, origin: o, dots: dots.map(({ p, at }) => ({ number: p.number, at })), numbers: numberAt }
}

/** The setting-out sheet's pages. */
export function settingOutSheets(loaded: LoadedPlan, request: SettingOutRequest, options: DrawingSheetOptions): DrawingSheet[] {
  const { plan } = loaded
  const language = options.language ?? DEFAULT_LANGUAGE
  const measure = options.measure
  const floorId = request.floor === undefined ? undefined : resolveFloor(plan, request.floor)
  const out = settingOut(plan, { ...(floorId === undefined ? {} : { floor: floorId }), ...(request.corner === undefined ? {} : { corner: request.corner }) })
  const floor = planFloors(plan).find((f) => f.id === out.floor) ?? { id: out.floor, name: out.floor }
  const display = statedDisplay({ ...(plan.display ?? {}), language })
  const figures = coordinateDisplay(display)
  // A figure that rounds to nought is nought, never minus nought.
  const nought = showLength(0, figures, { unit: false })
  const coordinate = (value: number): string => {
    const shown = showLength(value, figures, { unit: false })
    return shown === `-${nought}` ? nought : shown
  }
  const length = (value: number): string => showLength(value, display, { unit: false })
  const unit = display.length
  const edges = plotBoundary(plan)?.edges ?? []
  const join = (list: readonly string[]): string => list.join(say(language, 'join.comma'))
  const dateOf = (day: Date): string => placeDate(day, plan) ?? sheetDate(day, language)

  // The tables: the points, then each outside wall's distance to the boundary.
  const corners = out.points.filter((p) => p.corner).length
  const what = (p: SettingOut['points'][number]): string => join([
    ...(p.corner ? [say(language, 'sheet.settingOut.what.corner')] : []),
    ...(p.face.length === 0 ? [] : [say(language, 'sheet.settingOut.what.face', { tags: join(p.face) })]),
    ...(p.centre.length === 0 ? [] : [say(language, 'sheet.settingOut.what.centre', { tags: join(p.centre) })]),
  ])
  const pointsTable: Table = {
    heading: say(language, 'sheet.settingOut.table.points', { unit }),
    columns: [{ width: 10, end: true }, { width: 22, end: true }, { width: 22, end: true }, { width: COLUMN - 54 }],
    head: [say(language, 'sheet.settingOut.table.number'), say(language, 'sheet.settingOut.east.letter'), say(language, 'sheet.north.letter'), say(language, 'sheet.settingOut.table.what')],
    rows: out.points.map((p) => [{ text: String(p.number), end: true }, { text: coordinate(p.e), end: true }, { text: coordinate(p.n), end: true }, { text: what(p) }]),
  }
  const edgeName = (edge: number): string => {
    const found = edges.find((e) => e.edge === edge)
    return found === undefined ? String(edge) : sayValue(language, boundaryEdgeSaid(edges, found))
  }
  const distancesTable: Table = {
    heading: say(language, 'sheet.settingOut.table.distances', { unit }),
    columns: [{ width: 36 }, { width: 50 }, { width: COLUMN - 86, end: true }],
    head: [say(language, 'sheet.settingOut.table.walls'), say(language, 'sheet.settingOut.table.boundary'), say(language, 'sheet.settingOut.table.distance')],
    rows: out.distances.map((d) => [{ text: join(d.tags) }, { text: edgeName(d.edge) }, { text: length(d.distance), end: true }]),
  }
  const tables = out.distances.length === 0 ? [pointsTable] : [pointsTable, distancesTable]

  const wordsFor = (scale: number, paper: PaperName, asked: number | null, page: { index: number; count: number } | null): Words => {
    const scaleOn = say(language, 'sheet.block.scaleOn', { scale: scaleText(scale), paper })
    const notes = [
      out.frame.plot
        ? say(language, 'sheet.settingOut.origin.plot', { corner: out.frame.corner ?? 1, way: say(language, `describe.way.${out.frame.way}`) })
        : say(language, 'sheet.settingOut.origin.building', { way: say(language, `describe.way.${out.frame.way}`) }),
      say(language, 'sheet.settingOut.points', { corners }),
      ...(out.distances.length === 0 ? [] : [say(language, 'sheet.settingOut.distances')]),
      ...(asked === null ? [] : [say(language, 'sheet.settingOut.scaleUp', { asked: scaleText(asked), scale: scaleText(scale), paper })]),
      ...(page === null ? [] : [say(language, 'sheet.settingOut.page', { page: page.index, pages: page.count })]),
      ...(out.frame.trueNorth === null ? [say(language, 'sheet.north.notStated')] : []),
    ]
    return {
      words: {
        project: projectWithPlace(options.project, plan, language),
        drawing: options.drawing ?? say(language, 'sheet.settingOut.title'),
        caption: say(language, out.frame.plot ? 'sheet.settingOut.caption' : 'sheet.settingOut.caption.noPlot', { floor: floor.name, scale: scaleText(scale), paper }),
        scale: scaleOn,
        date: dateOf(options.date),
        status: say(language, 'sheet.status.draft'),
        notes,
        fields: titleFieldRows(options.titleWords, language, dateOf),
      },
      tables,
    }
  }

  // SHT-66: in the construction set, the set's own title block and width, and no caption in the foot.
  const blockWidth = options.blockWidth ?? COLUMN

  /** The first page's parts on a paper turned one way: where the drawing, the foot and the table go. */
  const layoutOf = (paperName: PaperName, orientation: 'portrait' | 'landscape', words: DrawingWords, scale: number) => {
    const size = paperSize(paperName)
    const width = orientation === 'portrait' ? size.width : size.height
    const height = orientation === 'portrait' ? size.height : size.width
    const block = options.block === undefined ? titleBlock(measure, words, blockWidth, language) : options.block(words, blockWidth, out.floor, scale)
    const blockX = width - MARGIN - blockWidth
    const blockY = height - MARGIN - block.height
    const left = MARGIN + PAD
    const sideWidth = blockX - GAP - left
    // The table's column stands at the right above the title block, as wide as the wider of the two.
    const columnX = width - MARGIN - Math.max(blockWidth, COLUMN)
    const captionLines = options.plain === true ? [] : wrap(measure, words.caption, TEXT_MM.caption, sideWidth)
    const noteLines = words.notes.flatMap((note) => wrap(measure, note, TEXT_MM.note, sideWidth))
    const footHeight = captionLines.length * lead(TEXT_MM.caption) + 1 + noteLines.length * lead(TEXT_MM.note) + 2 + BAR_ROW + 1
    const footTop = height - MARGIN - PAD - footHeight
    const area = { x: left, y: MARGIN + PAD, width: columnX - GAP - left, height: footTop - GAP - (MARGIN + PAD) }
    const table: Slot = { x: width - MARGIN - COLUMN, y: MARGIN + PAD, height: blockY - GAP - (MARGIN + PAD) }
    return { paper: { name: paperName, width, height, orientation }, block, blockX, blockY, captionLines, noteLines, footTop, area, table }
  }

  // The scale and paper: 1:100, else 1:200, on the paper asked for, else the smallest that fits.
  const extent = extentOf(out)
  const drawnSize = (scale: number) => ({ width: (extent.width * 1000) / scale + 2 * ROOM, height: (extent.height * 1000) / scale + 2 * ROOM })
  const papers = request.paper === undefined ? PAPERS : [request.paper]
  const scales = request.scale === undefined ? [...SCALES] : [request.scale]
  const fallback = COMMON_SCALES.filter((s) => s > scales[scales.length - 1]!)
  const tryLay = (scale: number, paper: PaperName) => {
    const size = drawnSize(scale)
    // SHT-66: a set binds every sheet one way round.
    const ways = options.orientation !== undefined ? [options.orientation] : size.width >= size.height ? (['landscape', 'portrait'] as const) : (['portrait', 'landscape'] as const)
    for (const orientation of ways) {
      const laid = layoutOf(paper, orientation, wordsFor(scale, paper, null, { index: 99, count: 99 }).words, scale)
      if (size.width <= laid.area.width && size.height <= laid.area.height) return { scale, paper, orientation }
    }
    return null
  }
  let chosen: { scale: number; paper: PaperName; orientation: 'portrait' | 'landscape' } | null = null
  // The paper first: a set keeps one paper, and the scale is the one that fits it.
  for (const paper of papers) {
    for (const scale of scales) {
      chosen = tryLay(scale, paper)
      if (chosen !== null) break
    }
    if (chosen !== null) break
  }
  let asked: number | null = null
  if (chosen === null) {
    const paper = papers[papers.length - 1]!
    for (const scale of fallback) {
      chosen = tryLay(scale, paper)
      if (chosen !== null) break
    }
    chosen ??= { scale: fallback[fallback.length - 1] ?? scales[scales.length - 1]!, paper, orientation: options.orientation ?? 'landscape' }
    asked = scales[0]!
  }
  const { scale, paper: paperName, orientation } = chosen

  // How many pages the table takes: measured with words as long as any page's.
  const first = layoutOf(paperName, orientation, wordsFor(scale, paperName, asked, { index: 99, count: 99 }).words, scale)
  // Each further page: the table in columns across it, above the title block.
  const moreSlots = (() => {
    const slots: Slot[] = []
    for (let x = MARGIN + PAD; x + COLUMN <= first.paper.width - MARGIN - PAD; x += COLUMN + GAP) slots.push({ x, y: MARGIN + PAD, height: first.blockY - GAP - (MARGIN + PAD) })
    return slots
  })()
  const slotAt = (index: number): Slot => (index === 0 ? first.table : moreSlots[(index - 1) % moreSlots.length]!)
  const flowed = flow(measure, tables, slotAt)
  const pageOfSlot = (slot: number): number => (slot === 0 ? 0 : 1 + Math.floor((slot - 1) / moreSlots.length))
  const pageCount = 1 + (flowed.length === 0 ? 0 : pageOfSlot(flowed[flowed.length - 1]!.slot))

  // The drawing: plan metres to paper millimetres, the plan's y up the page.
  const k = 1000 / scale
  const size = drawnSize(scale)
  const origin = { x: first.area.x + (first.area.width - size.width) / 2 + ROOM, y: first.area.y + (first.area.height - size.height) / 2 + ROOM }
  const toPaper = (p: Vec2): Vec2 => ({ x: origin.x + (p.x - extent.min.x) * k, y: origin.y + (extent.max.y - p.y) * k })
  const drawing = settingOutDrawing(out, toPaper, measure, language, length).nodes

  const frameOf = (paper: DrawingSheet['paper']): SvgNode[] => [
    el('rect', { 'data-part': 'paper', x: 0, y: 0, width: n(paper.width), height: n(paper.height), fill: PAPER_FILL }),
    el('rect', { 'data-part': 'frame', x: MARGIN, y: MARGIN, width: n(paper.width - 2 * MARGIN), height: n(paper.height - 2 * MARGIN), fill: 'none', stroke: INK, 'stroke-width': n(LINE.frame) }),
  ]
  const view = { x: extent.min.x - ROOM / k, y: -(extent.max.y + ROOM / k), width: size.width / k, height: size.height / k }
  const drawingBox = { x: origin.x - ROOM, y: origin.y - ROOM, width: size.width, height: size.height, view }

  const pages: DrawingSheet[] = []
  for (let page = 0; page < pageCount; page++) {
    const { words } = wordsFor(scale, paperName, asked, pageCount > 1 ? { index: page + 1, count: pageCount } : null)
    const laid = layoutOf(paperName, orientation, words, scale)
    const slots = flowed.filter((f) => pageOfSlot(f.slot) === page)
    const tablesDrawn = slots.flatMap((f) => tableNodes(measure, f.pieces, slotAt(f.slot)))
    const nodes: SvgNode[] = [...frameOf(laid.paper)]
    const sideX = MARGIN + PAD
    const caption = laid.captionLines.map((line, i) => textNode(sideX, laid.footTop + (i + 1) * lead(TEXT_MM.caption) - 0.3 * TEXT_MM.caption, TEXT_MM.caption, line, { 'data-part': 'caption', 'font-weight': 600 }))
    const notesTop = laid.footTop + laid.captionLines.length * lead(TEXT_MM.caption) + 1
    const notes = laid.noteLines.map((line, i) => textNode(sideX, notesTop + (i + 1) * lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, line, { 'data-part': 'note', fill: QUIET }))
    const barTop = notesTop + laid.noteLines.length * lead(TEXT_MM.note) + 2
    const bar = scaleBarNodes(scale, sideX + 2, barTop + NORTH_RADIUS - 1, language, inFeet(plan))
    const northAt = { x: sideX + bar.length + 22 + NORTH_RADIUS, y: barTop + NORTH_RADIUS + 1.5 }
    // SHT-66: a set's settings may leave the north arrow off.
    const trueNorth = options.north === false ? null : out.frame.trueNorth
    const turn = trueNorth === null ? null : Math.atan2(-trueNorth.x, trueNorth.y)
    if (page === 0) nodes.push(el('g', { 'data-part': 'setting-out-drawing' }, drawing))
    nodes.push(...tablesDrawn, ...caption, ...notes)
    if (page === 0) nodes.push(...bar.nodes, ...(turn === null ? [] : [northNodes(northAt.x, northAt.y, turn, language)]))
    nodes.push(...laid.block.nodes(laid.blockX, laid.blockY))
    pages.push({
      paper: laid.paper,
      scale,
      floor: out.floor,
      drawing: drawingBox,
      scaleBar: { x: sideX + 2, y: barTop + NORTH_RADIUS - 1, metres: bar.metres, length: bar.length, figure: bar.figure, unit: bar.unit },
      north: turn === null ? null : { ...northAt, turn },
      words,
      nodes,
      chosen: { scale: request.scale === undefined || asked !== null, paper: request.paper === undefined },
      part: pageCount > 1 ? { index: page + 1, count: pageCount } : null,
    })
  }
  return pages
}

/**
 * SHT-66's slot for the setting-out: the sheet in the construction set, on the set's paper turned
 * as the set binds it, under the set's title block, with the set's settings for its north arrow.
 */
function settingOutPages(context: SetContext): SetPage[] {
  const { loaded, settings, measure, language, date } = context
  const sheets = settingOutSheets(loaded, { paper: context.paper.name }, {
    project: context.project,
    date,
    language,
    measure,
    plain: true,
    north: settings.north,
    orientation: context.paper.orientation,
    blockWidth: SET_BLOCK_WIDTH,
    block: (words, width, _floor, scale) => context.block(words.drawing, scaleText(scale), width),
  })
  return sheets.map((sheet) => ({
    family: 'setting-out',
    title: sheet.words.drawing,
    scale: scaleText(sheet.scale),
    ratio: sheet.scale,
    paper: sheet.paper,
    nodes: sheet.nodes,
    number: '',
    floor: sheet.floor,
    ...(sheet.part === null ? {} : { part: sheet.part }),
  }))
}

export const settingOutFamily: SetFamily = { pages: settingOutPages }
