/**
 * SHT-6: one printable sheet at a true scale. One floor of the plan, in the technical look
 * (SHT-1), drawn at 1:N on a chosen paper (A4 to A0; SHT-38: or a US paper) with a scale bar, a caption (what it is,
 * which floor, the scale), north and a title block (project, drawing, scale, date, status, and SHT-41's
 * client, architect, number, revision and phase from the sheet words). SHT-66: no label and
 * nothing else that says what drew it. Text is sized in millimetres on the paper: notes 2.5 mm,
 * titles 5 to 6 mm.
 *
 * The sheet is laid out in paper millimetres as SVG elements (`DrawingSheet.nodes`), the one
 * source of all three files: the SVG writes them out, the PDF draws them as paths and text
 * (`vector.ts`), and the PNG draws them the same way onto a canvas. The floor is the same
 * picture `grid draw --look technical` makes (`planPicture`), nested at its true size: its view
 * in plan metres becomes `view × 1000 / N` millimetres on the paper. Its lines are in paper
 * millimetres already (the look's pen set for 1:N), and its labels in pixels, which the sheet
 * sizes so that a dimension's figure prints at 2.5 mm (`PIXEL_MM`).
 */
import { buildFloorPlan, computeBounds, floorLevelOf, levelText, planFloors, planForFloor, resolveFloor, titlesNameLevels, withPatterns, type Bounds } from '@ongrid/floorplan/geometry'
import { decimalFor, DEFAULT_LANGUAGE, say, type Language } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { statedDisplay } from '@ongrid/floorplan/types/units'
import { FRAME_MARGIN, viewBoxOf } from '@ongrid/viewer/src/canvas2d/viewport'
import { footprintsShown, pictureFrame, planPicture, undecidedDoorsOf, type Picture, type PictureOptions } from '@ongrid/viewer/src/picture'
import { el, toSvg, type SvgChild, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import type { LabelledAs } from '@ongrid/viewer/src/canvas2d/labelPlacement'
import { TEXT_PX } from '@ongrid/viewer/src/picture/look'
import type { LoadedPlan } from '../command/plan'
import { planFacts } from '../describe/facts'
import { projectWithPlace } from '../describe/site'
import { notShownNote } from './limits'
import { SHEET_LOOK, sheetDate } from './pages'
import { placeDate, titleFieldRows, type TitleRows } from './titleFields'
import type { SheetWords } from '@ongrid/floorplan/types/sheet'
import { COMMON_SCALES, PAPER_NAMES, paperSize, SCALES_TRIED, scaleText, type PaperName } from './drawingPapers'
import { drawingChoices, scaleBarLength } from './usPapers'
import { turnedPicture, turnedSize } from '@ongrid/viewer/src/picture/turned'
import type { FloorView } from '../draw/floorViews'

export { PAPERS, PAPER_NAMES, EVERY_PAPER, paperSize, SCALES_TRIED, COMMON_SCALES, SCALE_MAX, scaleText, type PaperName } from './drawingPapers'

/** How long one picture pixel is on the paper: a dimension's figure (`TEXT_PX.dimension`) prints at 2.5 mm. */
export const PIXEL_MM = 2.5 / TEXT_PX.dimension

/** The sheet's own text sizes, in millimetres on the paper. */
export const TEXT_MM = { note: 2.5, field: 2.5, value: 3, caption: 3.5, drawing: 5, project: 6 } as const

export const MARGIN = 10
/** Space kept round the drawing inside its area, and between the blocks, in millimetres. */
export const PAD = 4
export const GAP = 5
const TITLE_BLOCK_WIDTH = 110
/** Below this, the caption and scale bar go above the title block, not beside it. */
const SIDE_MIN = 70
const BAR_TARGET = 50
const BAR_HEIGHT = 2
const NORTH_RADIUS = 5
export const LINE = { frame: 0.35, rule: 0.18, bar: 0.18 } as const
export const INK = '#000000'
export const QUIET = '#3c3c3c'
export const PAPER_FILL = '#ffffff'
const FONT = "'Source Sans 3', Helvetica, Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif"

/** Measures text in millimetres: the sheet's sans face at `size` mm, semibold when `bold`. */
export type MeasureText = (text: string, size: number, bold?: boolean) => number

export interface DrawingRequest {
  /** N in 1:N. 1:100 when it fits, else 1:200, else 1:500, when left out; SHT-38: imperial ones for a plan in feet. */
  readonly scale?: number
  /** The paper. The smallest that fits when left out, of the ISO papers or (SHT-38) the US ones. */
  readonly paper?: PaperName
  /** The floor, by id; the ground floor when left out. */
  readonly floor?: string
  /** Each room's width and depth (its room dimensions). On when left out. */
  readonly roomSizes?: boolean
  /** VEW-116: which rooms are labelled: every room, each unit once, or none. Every room when left out. */
  readonly labels?: LabelledAs
  /** SHT-20: cut a floor too large for the paper at the scale over pages, at that scale. Off when left out. */
  readonly split?: boolean
  /** VEW-122: a floor view's name, as asked: found beside the plan when the drawing is made (`makeDrawing`). */
  readonly viewName?: string
  /** VEW-122: a floor view: its floor, drawn turned by its turn (its annotations are the plan's, chosen before). */
  readonly view?: FloorView
  /**
   * SHT-88: the scales tried in turn for every floor whole, the largest drawing first; the one asked
   * for, else Grid's own (1:100, 1:200, 1:500), when left out. A floor too large at every one is
   * split, or refused, at the scale asked for, else at Grid's first.
   */
  readonly scales?: readonly number[]
  /**
   * SHT-88: the turns tried at each scale, in degrees counter-clockwise, every floor turned alike,
   * the first at which every floor fits: `[0, 90]` turns the floors a quarter only when they fit
   * no other way. The floor view's turn, else none, when left out. A turned floor is never split.
   */
  readonly turns?: readonly number[]
  /**
   * SHT-88: `floors` frames every floor by one box, round all of their drawings, so a corner the
   * floors share falls at the same place on each floor's page; the plot is left to the site plan
   * and frames none. Each floor by its own drawing, the plot with the floor it is drawn on, when
   * left out.
   */
  readonly frame?: 'floors'
}

export interface DrawingSheetOptions {
  /** The project's name: the sheet's words' name, else the plan's title, else the file's. */
  readonly project: string
  /** SHT-18: the drawing's own title, from the sheet words; Grid's ("Ground floor plan") when left out. */
  readonly drawing?: string
  readonly date: Date
  readonly language?: Language
  readonly measure: MeasureText
  /** SHT-28: the person's own words for each floor (the sheet words' `floors`), by floor id. */
  readonly floorWords?: Readonly<Record<string, readonly string[]>>
  /** SHT-41: the sheet words, for the title block's own fields (client, architect, number, revision, phase). */
  readonly titleWords?: SheetWords | null
  /**
   * SHT-66: the construction set's own title block (`set/titleBlock.ts`), for the floor's page; the
   * drawing's own when left out.
   */
  readonly block?: (words: DrawingWords, width: number, floor: string, scale: number) => TitleBlock
  /** SHT-66: the title block's width, in millimetres; 110 when left out. */
  readonly blockWidth?: number
  /** SHT-66: a page of a construction set: no caption and no notes in the foot, only the key, scale bar and north. */
  readonly plain?: boolean
  /** SHT-66: what the set adds to each floor's picture: its look, its marks, its dimension chains. */
  readonly picture?: Partial<PictureOptions>
  /** SHT-66: false leaves the north arrow off; drawn when the plan states its north when left out. */
  readonly north?: boolean
  /** SHT-66: every page turned this way, as a set is bound; the way each floor fits best when left out. */
  readonly orientation?: 'portrait' | 'landscape'
}

/** What the sheet says, as text, for an answer and for a test reading the PDF back. */
export interface DrawingWords {
  readonly project: string
  readonly drawing: string
  readonly caption: string
  readonly scale: string
  readonly date: string
  readonly status: string
  /** A side's export still prints this line under its title block; SHT-66: no sheet or drawing does. */
  readonly label?: string
  readonly notes: readonly string[]
  /** SHT-41: the title block's own rows from the sheet words, between the drawing and the scale; none when left out. */
  readonly fields?: TitleRows
}

export interface DrawingSheet {
  readonly paper: { readonly name: PaperName; readonly width: number; readonly height: number; readonly orientation: 'portrait' | 'landscape' }
  /** N in 1:N. */
  readonly scale: number
  readonly floor: string
  /** Where the floor's picture is on the paper, in millimetres, and the plan metres it shows (y down). */
  readonly drawing: { readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly view: Picture['view'] }
  /**
   * Where the scale bar is: its left end, and how many metres it is long and how many millimetres.
   * SHT-38: `figure` is its length in `unit`, feet for a plan whose lengths are in feet and inches.
   */
  readonly scaleBar: { readonly x: number; readonly y: number; readonly metres: number; readonly length: number; readonly figure: number; readonly unit: 'm' | 'ft' }
  /** The north arrow's middle and the turn the plan states, or null when it states none. */
  readonly north: { readonly x: number; readonly y: number; readonly turn: number } | null
  readonly words: DrawingWords
  /** The sheet's elements in paper millimetres, inside an `<svg>` of the paper's size. */
  readonly nodes: readonly SvgNode[]
  /** How the scale or the paper was chosen, when Grid chose it. */
  readonly chosen: { readonly scale: boolean; readonly paper: boolean }
  /** SHT-20: which part of its floor this page is, when the floor is split over pages; else null. */
  readonly part: SheetPart | null
  /** SHT-88: how far the floor is turned on the paper, in degrees counter-clockwise; none when left out. */
  readonly turn?: number
}

/** The floor does not fit the paper asked for at the scale asked for. The message says what would. */
export class DrawingDoesNotFit extends Error {
  override readonly name = 'DrawingDoesNotFit'
}

const n = (value: number): string => String(Math.round(value * 1000) / 1000)

/** The words of the sheet's foot, wrapped, and the height each block takes. */
export function wrap(measure: MeasureText, text: string, size: number, width: number, bold = false): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const joined = line ? `${line} ${word}` : word
    if (!line || measure(joined, size, bold) <= width) { line = joined; continue }
    lines.push(line)
    line = word
  }
  if (line) lines.push(line)
  return lines
}

/** A size that fits one line in `width`, down to `least`; below it, the text wraps at `least`. */
function fitted(measure: MeasureText, text: string, size: number, least: number, width: number, bold = false): { size: number; lines: string[] } {
  const wide = measure(text, size, bold)
  if (wide <= width) return { size, lines: [text] }
  const shrunk = Math.max(least, Math.floor(((size * width) / wide) * 10) / 10)
  return { size: shrunk, lines: wrap(measure, text, shrunk, width, bold) }
}

export const textNode = (x: number, y: number, size: number, words: string, extra: Record<string, string | number> = {}): SvgNode =>
  el('text', { x: n(x), y: n(y), fill: INK, 'font-family': FONT, 'font-size': n(size), ...extra }, [words])

const line = (x1: number, y1: number, x2: number, y2: number, width: number = LINE.rule): SvgNode =>
  el('line', { x1: n(x1), y1: n(y1), x2: n(x2), y2: n(y2), stroke: INK, 'stroke-width': n(width) })

/** One line's height for text of a size: 1.3 times it. */
export const lead = (size: number): number => size * 1.3

interface Field { readonly label: string; readonly value: string; readonly size: number; readonly least: number; readonly bold?: boolean }

/** A cell of the title block: its small label, then its value, wrapped to the cell. */
function cell(measure: MeasureText, field: Field, width: number): { lines: string[]; size: number; height: number } {
  const { size, lines } = fitted(measure, field.value, field.size, field.least, width - 2 * 1.5, field.bold)
  return { lines, size, height: 1.5 + lead(TEXT_MM.field) + lines.length * lead(size) + 0.8 }
}

function cellNodes(field: Field, laid: { lines: string[]; size: number }, x: number, y: number): SvgNode[] {
  const label = textNode(x + 1.5, y + 1.5 + TEXT_MM.field, TEXT_MM.field, field.label.toUpperCase(), { fill: QUIET })
  const values = laid.lines.map((words, i) => textNode(x + 1.5, y + 1.5 + lead(TEXT_MM.field) + (i + 1) * lead(laid.size) - 0.3 * laid.size, laid.size, words, field.bold ? { 'font-weight': 600 } : {}))
  return [label, ...values]
}

export interface TitleBlock { readonly width: number; readonly height: number; readonly nodes: (x: number, y: number) => SvgNode[] }

export function titleBlock(measure: MeasureText, words: DrawingWords, width: number, language: Language): TitleBlock {
  const project: Field = { label: say(language, 'sheet.block.project'), value: words.project, size: TEXT_MM.project, least: TEXT_MM.value, bold: true }
  const drawing: Field = { label: say(language, 'sheet.block.drawing'), value: words.drawing, size: TEXT_MM.drawing, least: TEXT_MM.value }
  const small: Field[] = [
    { label: say(language, 'sheet.block.scale'), value: words.scale, size: TEXT_MM.value, least: TEXT_MM.note },
    { label: say(language, 'sheet.block.date'), value: words.date, size: TEXT_MM.value, least: TEXT_MM.note },
    { label: say(language, 'sheet.block.status'), value: words.status, size: TEXT_MM.value, least: TEXT_MM.note },
  ]
  const third = width / 3
  const top = cell(measure, project, width)
  const middle = cell(measure, drawing, width)
  const row = small.map((field) => cell(measure, field, third))
  const rowHeight = Math.max(...row.map((c) => c.height))
  // SHT-41: the person's own rows, each cell an equal share of the row.
  const own = (words.fields ?? []).map((cells) => {
    const fields: Field[] = cells.map((c) => ({ label: c.label, value: c.value, size: TEXT_MM.value, least: TEXT_MM.note }))
    const laid = fields.map((field) => cell(measure, field, width / fields.length))
    return { fields, laid, height: Math.max(...laid.map((c) => c.height)) }
  })
  const ownHeight = own.reduce((sum, r) => sum + r.height, 0)
  const labelLines = words.label === undefined ? [] : wrap(measure, words.label, TEXT_MM.note, width - 3)
  const labelHeight = labelLines.length === 0 ? 0 : 1.2 + labelLines.length * lead(TEXT_MM.note) + 0.6
  const height = top.height + middle.height + ownHeight + rowHeight + labelHeight
  return {
    width,
    height,
    nodes: (x, y) => {
      const y1 = y + top.height
      const ownTop = y1 + middle.height
      const y2 = ownTop + ownHeight
      const y3 = y2 + rowHeight
      const ownNodes: SvgNode[] = []
      let rowTop = ownTop
      for (const r of own) {
        const share = width / r.fields.length
        ownNodes.push(line(x, rowTop, x + width, rowTop), ...r.fields.slice(1).map((_, i) => line(x + (i + 1) * share, rowTop, x + (i + 1) * share, rowTop + r.height)))
        r.fields.forEach((field, i) => ownNodes.push(...cellNodes(field, r.laid[i]!, x + i * share, rowTop)))
        rowTop += r.height
      }
      return [
        el('rect', { 'data-part': 'title-block', x: n(x), y: n(y), width: n(width), height: n(height), fill: 'none', stroke: INK, 'stroke-width': n(LINE.frame) }),
        line(x, y1, x + width, y1), line(x, y2, x + width, y2), line(x, y3, x + width, y3),
        line(x + third, y2, x + third, y3), line(x + 2 * third, y2, x + 2 * third, y3),
        ...cellNodes(project, top, x, y),
        ...cellNodes(drawing, middle, x, y1),
        ...(ownNodes.length === 0 ? [] : [el('g', { 'data-part': 'title-fields' }, ownNodes)]),
        ...small.flatMap((field, i) => cellNodes(field, row[i]!, x + i * third, y2)),
        ...labelLines.map((words, i) => textNode(x + 1.5, y3 + 1.2 + (i + 1) * lead(TEXT_MM.note) - 0.75, TEXT_MM.note, words, { 'data-part': 'guidance-label' })),
      ]
    },
  }
}

/** The scale bar's length in metres: 1, 2 or 5 times a power of ten, about `BAR_TARGET` mm long. */
export function scaleBarMetres(scale: number): number {
  return scaleBarLength(scale, false, BAR_TARGET).metres
}

/** SHT-38: the scale bar's length in the plan's unit: metres, or feet for a plan in feet and inches. */
export const scaleBarOf = (scale: number, feet: boolean): ReturnType<typeof scaleBarLength> => scaleBarLength(scale, feet, BAR_TARGET)

/** SHT-38: whether a plan's lengths are shown in feet and inches, so its scale bar is in feet. */
export const inFeet = (plan: FloorPlan): boolean => plan.display?.length === 'ft-in'

function figure(value: number, language: Language): string {
  const text = String(Math.round(value * 1000) / 1000)
  return decimalFor(language) === 'comma' ? text.replace('.', ',') : text
}

export function scaleBarNodes(scale: number, x: number, y: number, language: Language, feet = false): { nodes: SvgNode[]; metres: number; length: number; figure: number; unit: 'm' | 'ft' } {
  const { figure: shown, metres, unit } = scaleBarOf(scale, feet)
  const lead = Number(String(shown)[0])
  const parts = lead === 2 ? 4 : 5
  const length = (metres * 1000) / scale
  const step = length / parts
  const boxes = Array.from({ length: parts }, (_, i) =>
    el('rect', { x: n(x + i * step), y: n(y), width: n(step), height: n(BAR_HEIGHT), fill: i % 2 === 0 ? INK : PAPER_FILL, stroke: INK, 'stroke-width': n(LINE.bar) }))
  const labels = Array.from({ length: parts + 1 }, (_, i) => {
    const value = figure((shown / parts) * i, language)
    const baseline = y + BAR_HEIGHT + 1 + TEXT_MM.note
    // The last figure carries the unit and starts a little before its tick, so it reads from it.
    return i === parts
      ? textNode(x + length - 0.8, baseline, TEXT_MM.note, say(language, unit === 'ft' ? 'sheet.scaleBar.feet' : 'sheet.scaleBar.metres', { length: value }))
      : textNode(x + i * step, baseline, TEXT_MM.note, value, { 'text-anchor': 'middle' })
  })
  return { nodes: [el('g', { 'data-part': 'scale-bar' }, [...boxes, ...labels])], metres, length, figure: shown, unit }
}

/** The north arrow: an arrowhead and an N in a circle, turned to the north the plan states. */
function northNodes(x: number, y: number, turn: number, language: Language): SvgNode {
  const degrees = (-turn * 180) / Math.PI
  return el('g', { 'data-part': 'north-arrow', transform: `translate(${n(x)} ${n(y)}) rotate(${n(degrees)})` }, [
    el('circle', { cx: 0, cy: 0, r: NORTH_RADIUS, fill: 'none', stroke: INK, 'stroke-width': n(LINE.rule) }),
    el('path', { d: 'M0,-4.2L2.2,2.6L0,1.3L-2.2,2.6Z', fill: INK }),
    textNode(0, -NORTH_RADIUS - 1, TEXT_MM.note, say(language, 'sheet.north.letter'), { 'text-anchor': 'middle', 'font-weight': 600 }),
  ])
}

/** The paper in an orientation, with the drawing area above the foot and the foot's own top. */
interface Layout {
  readonly paper: DrawingSheet['paper']
  readonly area: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  readonly footTop: number
  readonly side: boolean
}

interface Foot {
  readonly block: TitleBlock
  readonly captionLines: string[]
  readonly noteLines: string[]
  readonly sideWidth: number
  readonly side: boolean
  readonly height: number
  /** SHT-28: the key, drawn in the foot under the notes. */
  readonly key: FootKey | null
}

const BAR_ROW = 2 * NORTH_RADIUS + 4

function footOf(measure: MeasureText, words: DrawingWords, innerWidth: number, language: Language, keyAt?: (widthMm: number) => FootKey | null, own?: { readonly block?: (width: number) => TitleBlock; readonly width?: number }): Foot {
  const wanted = own?.width ?? TITLE_BLOCK_WIDTH
  const side = innerWidth - wanted - GAP >= SIDE_MIN
  const blockWidth = side ? wanted : innerWidth
  const block = own?.block?.(blockWidth) ?? titleBlock(measure, words, blockWidth, language)
  const sideWidth = (side ? innerWidth - wanted - GAP : innerWidth) - PAD
  const captionLines = wrap(measure, words.caption, TEXT_MM.caption, sideWidth)
  const noteLines = words.notes.flatMap((note) => wrap(measure, note, TEXT_MM.note, sideWidth))
  const key = keyAt?.(sideWidth) ?? null
  const keyHeight = key === null ? 0 : key.height + 2
  const text = captionLines.length * lead(TEXT_MM.caption) + 1 + noteLines.length * lead(TEXT_MM.note) + 2 + keyHeight + BAR_ROW + 3
  const height = side ? Math.max(block.height, text) : block.height + GAP + text
  return { block, captionLines, noteLines, sideWidth, side, height, key }
}

function layoutOf(name: PaperName, orientation: 'portrait' | 'landscape', foot: (innerWidth: number) => Foot): Layout & { foot: Foot } {
  const size = paperSize(name)
  const width = orientation === 'portrait' ? size.width : size.height
  const height = orientation === 'portrait' ? size.height : size.width
  const innerWidth = width - 2 * MARGIN
  const laid = foot(innerWidth)
  const footTop = height - MARGIN - laid.height
  const area = { x: MARGIN + PAD, y: MARGIN + PAD, width: innerWidth - 2 * PAD, height: footTop - GAP - MARGIN - PAD }
  return { paper: { name, width, height, orientation }, area, footTop, side: laid.side, foot: laid }
}

/** The floor's size on the paper at 1:N, in millimetres, with the space kept round it. */
function drawnSize(framed: Bounds, scale: number): { width: number; height: number } {
  return { width: (framed.width * 1000) / scale, height: (framed.height * 1000) / scale }
}

const fits = (size: { width: number; height: number }, area: Layout['area']): boolean => size.width <= area.width && size.height <= area.height

/** The orientations to try for a drawing of this shape: the one that matches it first. */
const orientations = (size: { width: number; height: number }, fixed?: 'portrait' | 'landscape'): ('portrait' | 'landscape')[] =>
  fixed !== undefined ? [fixed] : size.width > size.height ? ['landscape', 'portrait'] : ['portrait', 'landscape']

/** The first paper (and orientation) at a scale the floor fits, smallest first, or null. */
function paperFor(framed: Bounds, scale: number, papers: readonly PaperName[], foot: (innerWidth: number) => Foot, fixed?: 'portrait' | 'landscape'): (Layout & { foot: Foot }) | null {
  const size = drawnSize(framed, scale)
  for (const name of papers) {
    for (const orientation of orientations(size, fixed)) {
      const laid = layoutOf(name, orientation, foot)
      if (fits(size, laid.area)) return laid
    }
  }
  return null
}

/** SHT-20: what a refusal adds: the floor by its name on a plan of several, and the pages a split would take. */
interface NotFitExtra { readonly floor?: string; readonly split: number; readonly paper: PaperName }

/** SHT-38: the papers and scales a drawing chooses among (`drawingChoices`). */
type Choices = ReturnType<typeof drawingChoices<PaperName>>

function doesNotFit(framed: Bounds, request: DrawingRequest, foot: (innerWidth: number) => Foot, extra: NotFitExtra, choices: Choices): DrawingDoesNotFit {
  const scale = choices.tried[0]!
  const size = drawnSize(framed, scale)
  const at = `At ${scaleText(scale)} ${extra.floor === undefined ? "the floor's drawing" : `the drawing of ${extra.floor}`} is ${Math.ceil(size.width)} x ${Math.ceil(size.height)} mm`
  const paper = paperFor(framed, scale, choices.family, foot)
  const larger = paper === null ? null : `${paper.paper.name} fits it`
  const smaller = request.paper === undefined
    ? null
    : (() => {
        const want = choices.common.find((s) => s > scale && paperFor(framed, s, [request.paper!], foot) !== null)
        return want === undefined ? null : `${scaleText(want)} fits ${request.paper}`
      })()
  const split = `--split prints it at ${scaleText(scale)} over ${extra.split} pages of ${extra.paper}`
  const offers = [larger, smaller, split].filter((offer): offer is string => offer !== null)
  // The room is what the paper leaves after its margins and the title block, not its size: a
  // drawing that seems to fit the paper may not fit that.
  const roomOn = request.paper ?? choices.family[choices.family.length - 1]!
  const rooms = (['portrait', 'landscape'] as const).map((orientation) => layoutOf(roomOn, orientation, foot).area)
  const room = rooms.reduce((best, area) => (area.width * area.height > best.width * best.height ? area : best))
  const where = `larger than the ${Math.floor(room.width)} x ${Math.floor(room.height)} mm ${roomOn} leaves for it after its margins and title block`
  return new DrawingDoesNotFit(`${at}, ${where}${offers.length > 0 ? `: ${offers.join(', or ')}` : ''}.`)
}

/** The floor's picture, sized so that its view is the framed floor and the space round it. */
export function floorPicture(plan: FloorPlan, options: PictureOptions, framed: Bounds, scale: number, widthPx?: number): Picture {
  const pad = (PAD * scale) / 1000
  const want = { width: framed.width + 2 * pad, height: framed.height + 2 * pad }
  const cx = (framed.min.x + framed.max.x) / 2
  const cy = (framed.min.y + framed.max.y) / 2
  // `planPicture` frames with `FRAME_MARGIN` round its frame: a frame that much smaller is
  // framed to exactly the size wanted.
  const grow = 1 + 2 * FRAME_MARGIN
  const half = { x: want.width / grow / 2, y: want.height / grow / 2 }
  const frame = computeBounds([{ x: cx - half.x, y: cy - half.y }, { x: cx + half.x, y: cy + half.y }])
  const metresPerPixel = (PIXEL_MM * scale) / 1000
  const width = widthPx ?? Math.max(1, Math.round(want.width / metresPerPixel))
  const height = widthPx === undefined ? Math.max(1, Math.round(want.height / metresPerPixel)) : Math.max(1, Math.round((widthPx * want.height) / want.width))
  return planPicture(plan, { ...options, frame, width, height, paperScale: scale })
}

/** One floor, read once for every page it is drawn on. */
interface FloorToDraw {
  readonly id: string
  readonly name: string
  readonly framed: Bounds
  /** VEW-122: the frame before the floor view's turn, which the picture is drawn in; `framed` is the box round it turned. */
  readonly unturned: Bounds
  /** VEW-122: the floor view's turn, in degrees counter-clockwise; 0 for none. */
  readonly turn: number
  readonly north: { readonly turn: number } | null
  /** SHT-88: the north as the plan states it, before any turn, or null when it is left off. */
  readonly upNorth: { readonly turn: number } | null
  readonly pictureOptions: PictureOptions
  readonly wordsAt: (scale: number, paper: PaperName, part?: SheetPart) => DrawingWords
  /** SHT-28: the key the floor's picture carries, wrapped to a width in millimetres; null when it has none or the floor is not the one asked for. */
  readonly keyAt: (scale: number, widthMm: number) => FootKey | null
}

/** SHT-28: a key as the picture makes it (pixel units), and the height it takes on the paper. */
interface FootKey { readonly height: number; readonly nodes: readonly SvgNode[] }

/** SHT-20: which part of a floor split over pages a sheet is, counted from 1, and how many. */
export interface SheetPart { readonly index: number; readonly count: number }

function floorToDraw(loaded: LoadedPlan, floorId: string, request: DrawingRequest, options: DrawingSheetOptions): FloorToDraw {
  const { plan } = loaded
  const language = options.language ?? DEFAULT_LANGUAGE
  const floors = planFloors(plan)
  const floorIndex = floors.findIndex((floor) => floor.id === floorId)
  const floor = floors[floorIndex] ?? { id: floorId, name: floorId }
  const map = request.floor !== undefined
  const pictureOptions: PictureOptions = {
    floor: floorId,
    look: SHEET_LOOK,
    roomSizes: request.roomSizes !== false,
    ...(request.labels === undefined ? {} : { labels: { labelled: request.labels } }),
    // The sheet has its own title block, caption and notes: the band under the drawing is left off.
    show: { title: false, key: false },
    language,
    // SHT-66: the set's look, marks and dimension chains.
    ...(options.picture ?? {}),
  }
  const unturned = pictureFrame(plan, pictureOptions)
  // VEW-122: a floor view's turn: the paper fits the box round the turned floor, and north turns with it.
  const turn = request.view?.turn ?? 0
  const framed = turn === 0 ? unturned : turnedBounds(unturned, turn)
  const plainNorth = buildFloorPlan(planForFloor(withPatterns(plan), floorId)).north
  // The north's turn is in radians and the view's in degrees.
  const turnedNorth = plainNorth === null || turn === 0 ? plainNorth : { ...plainNorth, turn: plainNorth.turn + (turn * Math.PI) / 180 }
  const north = options.north === false ? null : turnedNorth
  const facts = planFacts(plan)
  // SHT-41: the block's dates in the form of the place the plan states, else as every sheet writes them.
  const dateOf = (day: Date): string => placeDate(day, plan) ?? sheetDate(day, language)
  const undecided = undecidedDoorsOf(plan, floorId).length > 0
  const floorLevel = titlesNameLevels(plan) ? floorLevelOf(plan, floorId) : null
  // VEW-108: a floor whose flats are drawn as footprints is a site plan.
  // VEW-117: on a plan of more than one floor, the title carries the floor's finished floor level.
  const drawingTitle = footprintsShown(plan, pictureOptions) ? say(language, 'drawing.site.title') : floorLevel === null ? say(language, 'sheet.drawing.title', { floor: floor.name }) : say(language, 'sheet.drawing.title.level', { floor: floor.name, level: levelText(floorLevel, statedDisplay({ ...(plan.display ?? {}), language })) })
  const wordsAt = (scale: number, paper: PaperName, part?: SheetPart): DrawingWords => {
    const scaleOn = say(language, 'sheet.block.scaleOn', { scale: scaleText(scale), paper })
    const caption = floors.length > 1
      ? say(language, 'sheet.drawing.caption.many', { floor: floor.name, number: floorIndex + 1, count: floors.length, scale: scaleText(scale), paper })
      : say(language, 'sheet.drawing.caption.one', { floor: floor.name, scale: scaleText(scale), paper })
    const notes = options.plain === true ? [] : [
      ...(map ? options.floorWords?.[floorId] ?? [] : []),
      ...(part === undefined ? [] : [say(language, 'sheet.drawing.part', { part: part.index, parts: part.count })]),
      notShownNote(plan, floorId, facts.connections.stairs.length > 0, language),
      ...(undecided ? [say(language, 'sheet.undecided')] : []),
      ...(turnedNorth === null ? [say(language, 'sheet.north.notStated')] : []),
    ]
    return {
      // CNT-50: the site's name and address after the project's, as the plan states them.
      project: projectWithPlace(options.project, plan, language),
      drawing: options.drawing ?? drawingTitle,
      caption: options.plain === true ? '' : caption,
      scale: scaleOn,
      date: dateOf(options.date),
      // SHT-66: the status the plan's sheet settings give, else a draft.
      status: plan.sheets?.status ?? say(language, 'sheet.status.draft'),
      notes,
      // SHT-41: on a drawing of every floor, the number says which floor's page it is.
      fields: titleFieldRows(options.titleWords, language, dateOf, map ? undefined : { index: floorIndex + 1, count: floors.length }),
    }
  }
  // SHT-28: the one floor asked for carries the key its picture would, in the foot.
  const keyAt = (scale: number, widthMm: number): FootKey | null => {
    if (!map) return null
    const picture = floorPicture(plan, { ...pictureOptions, show: { title: false } }, unturned, scale, Math.max(1, Math.round(widthMm / PIXEL_MM)))
    return picture.key === null ? null : { height: picture.key.height * PIXEL_MM, nodes: picture.key.nodes }
  }
  return { id: floorId, name: floor.name, framed, unturned, turn, north, upNorth: options.north === false ? null : plainNorth, pictureOptions, wordsAt, keyAt }
}

/** SHT-88: the floor turned on the paper by `turn` degrees counter-clockwise, its north with it. */
function floorTurned(floor: FloorToDraw, turn: number): FloorToDraw {
  if (turn === floor.turn) return floor
  const framed = turn === 0 ? floor.unturned : turnedBounds(floor.unturned, turn)
  const north = floor.upNorth === null ? null : { turn: floor.upNorth.turn + (turn * Math.PI) / 180 }
  return { ...floor, framed, turn, north }
}

/** SHT-88: every floor framed by the one box round all of their drawings, each turned as it was. */
function framedTogether(floors: readonly FloorToDraw[]): FloorToDraw[] {
  const drawn = floors.filter((floor) => floor.unturned.width > 0 || floor.unturned.height > 0)
  if (drawn.length === 0) return [...floors]
  const box = computeBounds(drawn.flatMap((floor) => [floor.unturned.min, floor.unturned.max]))
  return floors.map((floor) => ({ ...floor, unturned: box, framed: floor.turn === 0 ? box : turnedBounds(box, floor.turn) }))
}

/** SHT-88: the plan without its plot (the boundary, the things on it, the water and the lots), which the site plan draws. */
export function plotless(plan: FloorPlan): FloorPlan {
  const site = plan.site
  if (site === undefined || (site.boundary === undefined && (site.things ?? []).length === 0 && (site.water ?? []).length === 0 && (site.lots ?? []).length === 0)) return plan
  const { boundary: _boundary, things: _things, water: _water, lots: _lots, ...kept } = site
  void _boundary
  void _things
  void _water
  void _lots
  return { ...plan, site: kept }
}

/** VEW-122: the box round a frame turned about its middle. */
function turnedBounds(frame: Bounds, turn: number): Bounds {
  const size = turnedSize(frame.width, frame.height, turn)
  const cx = (frame.min.x + frame.max.x) / 2
  const cy = (frame.min.y + frame.max.y) / 2
  return computeBounds([{ x: cx - size.width / 2, y: cy - size.height / 2 }, { x: cx + size.width / 2, y: cy + size.height / 2 }])
}

type Laid = Layout & { foot: Foot }

/** The floor's foot at a scale and paper, as the layout measures it. */
const footFor = (floor: FloorToDraw, scale: number, paper: PaperName, options: DrawingSheetOptions, part?: SheetPart) => {
  const language = options.language ?? DEFAULT_LANGUAGE
  const words = floor.wordsAt(scale, paper, part)
  return (innerWidth: number): Foot => footOf(options.measure, words, innerWidth, language, (widthMm) => floor.keyAt(scale, widthMm), ownBlock(options, words, floor.id, scale))
}

/** SHT-66: the set's own title block for a floor's page, and its width, when the options give one. */
function ownBlock(options: DrawingSheetOptions, words: DrawingWords, floor: string, scale: number): { block?: (width: number) => TitleBlock; width?: number } | undefined {
  if (options.block === undefined) return undefined
  const make = options.block
  return { block: (width) => make(words, width, floor, scale), ...(options.blockWidth === undefined ? {} : { width: options.blockWidth }) }
}

/**
 * SHT-20: how a floor too large for a paper at a scale is cut, in the orientation of fewest
 * pages: its columns and rows. The words are measured with a part note of two figures, as long
 * as any.
 */
function splitOf(floor: FloorToDraw, scale: number, paper: PaperName, options: DrawingSheetOptions): { orientation: 'portrait' | 'landscape'; columns: number; rows: number } {
  const size = drawnSize(floor.framed, scale)
  const foot = footFor(floor, scale, paper, options, { index: 99, count: 99 })
  const ways = orientations(size, options.orientation).map((orientation) => {
    const { area } = layoutOf(paper, orientation, foot)
    return { orientation, columns: Math.max(1, Math.ceil(size.width / area.width)), rows: Math.max(1, Math.ceil(size.height / area.height)) }
  })
  return ways.reduce((best, way) => (way.columns * way.rows < best.columns * best.rows ? way : best))
}

/** The pages a floor too large for the paper takes when split, for a refusal to offer. */
const splitPages = (floor: FloorToDraw, scale: number, paper: PaperName, options: DrawingSheetOptions): number => {
  const way = splitOf(floor, scale, paper, options)
  return way.columns * way.rows
}

/** Leaves out the picture's own north arrow: the sheet draws its own, beside the scale bar. */
export function withoutNorth(nodes: readonly SvgNode[]): SvgNode[] {
  return nodes.filter((node) => node.attrs['data-part'] !== 'north-arrow')
}

/** The dashed line on a cut side of a part, where the next part continues. */
const MATCH_DASH = '4 1.5'

interface PartCut { readonly part: SheetPart; readonly frame: Bounds; readonly cuts: { readonly left: boolean; readonly right: boolean; readonly top: boolean; readonly bottom: boolean } }

/** One page: the floor, or a part of it, at a scale on a paper turned one way. */
function pageOf(loaded: LoadedPlan, floor: FloorToDraw, scale: number, paperName: PaperName, orientation: 'portrait' | 'landscape', options: DrawingSheetOptions, request: DrawingRequest, cut?: PartCut, areaHeight?: number): DrawingSheet {
  const language = options.language ?? DEFAULT_LANGUAGE
  const words = floor.wordsAt(scale, paperName, cut?.part)
  const laid = layoutOf(paperName, orientation, (innerWidth) => footOf(options.measure, words, innerWidth, language, (widthMm) => floor.keyAt(scale, widthMm), ownBlock(options, words, floor.id, scale)))
  const { paper, area, foot } = laid
  const framed = cut?.frame ?? floor.framed

  // VEW-122: drawn in its own frame, then turned; a turned floor is never cut over pages.
  const picture = floor.turn === 0 || cut !== undefined
    ? floorPicture(loaded.plan, floor.pictureOptions, framed, scale)
    : turnedPicture(floorPicture(loaded.plan, floor.pictureOptions, floor.unturned, scale), floor.turn)
  const drawn = { width: (picture.view.width * 1000) / scale, height: (picture.view.height * 1000) / scale }
  // SHT-88: floors framed together are set in the height every floor's page leaves, so they register.
  const drawing = { x: area.x + (area.width - drawn.width) / 2, y: area.y + (Math.min(area.height, areaHeight ?? area.height) - drawn.height) / 2, width: drawn.width, height: drawn.height, view: picture.view }
  const floorNode = el('svg', {
    'data-part': 'floor-drawing',
    x: n(drawing.x), y: n(drawing.y), width: n(drawing.width), height: n(drawing.height),
    viewBox: viewBoxOf(picture.view), preserveAspectRatio: 'xMidYMid meet',
  }, withoutNorth(picture.nodes))

  // SHT-20: a part's cut sides, where the part itself ends inside the space kept round it.
  const matchLines: SvgNode[] = []
  if (cut !== undefined) {
    const part = { width: (framed.width * 1000) / scale, height: (framed.height * 1000) / scale }
    const left = drawing.x + (drawing.width - part.width) / 2
    const top = drawing.y + (drawing.height - part.height) / 2
    const dashed = (x1: number, y1: number, x2: number, y2: number): SvgNode =>
      el('line', { 'data-part': 'match-line', x1: n(x1), y1: n(y1), x2: n(x2), y2: n(y2), stroke: INK, 'stroke-width': n(LINE.frame), 'stroke-dasharray': MATCH_DASH })
    if (cut.cuts.left) matchLines.push(dashed(left, drawing.y, left, drawing.y + drawing.height))
    if (cut.cuts.right) matchLines.push(dashed(left + part.width, drawing.y, left + part.width, drawing.y + drawing.height))
    if (cut.cuts.top) matchLines.push(dashed(drawing.x, top, drawing.x + drawing.width, top))
    if (cut.cuts.bottom) matchLines.push(dashed(drawing.x, top + part.height, drawing.x + drawing.width, top + part.height))
  }

  // The foot: the title block at the right, the caption, notes, scale bar and north beside it,
  // or above it on a narrow paper.
  const innerRight = paper.width - MARGIN
  const footBottom = paper.height - MARGIN
  const blockX = innerRight - foot.block.width
  const blockY = footBottom - foot.block.height
  const sideX = MARGIN + PAD
  const sideTop = foot.side ? footBottom - foot.height : laid.footTop
  const caption = foot.captionLines.map((line, i) => textNode(sideX, sideTop + (i + 1) * lead(TEXT_MM.caption) - 0.3 * TEXT_MM.caption, TEXT_MM.caption, line, { 'data-part': 'caption', 'font-weight': 600 }))
  const notesTop = sideTop + foot.captionLines.length * lead(TEXT_MM.caption) + 1
  const notes = foot.noteLines.map((line, i) => textNode(sideX, notesTop + (i + 1) * lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, line, { 'data-part': 'note', fill: QUIET }))
  const keyTop = notesTop + foot.noteLines.length * lead(TEXT_MM.note) + 1
  const key = foot.key === null ? [] : [el('g', { 'data-part': 'key', transform: `translate(${n(sideX)} ${n(keyTop)}) scale(${n(PIXEL_MM)})` }, foot.key.nodes as SvgChild[])]
  const barRowTop = keyTop + (foot.key === null ? 1 : foot.key.height + 1)
  const bar = scaleBarNodes(scale, sideX + 2, barRowTop + NORTH_RADIUS - BAR_HEIGHT, language, inFeet(loaded.plan))
  const northAt = { x: sideX + Math.min(foot.sideWidth - NORTH_RADIUS - 1, bar.length + 22 + NORTH_RADIUS), y: barRowTop + NORTH_RADIUS + 1.5 }
  const { north } = floor
  const nodes: SvgNode[] = [
    el('rect', { 'data-part': 'paper', x: 0, y: 0, width: n(paper.width), height: n(paper.height), fill: PAPER_FILL }),
    el('rect', { 'data-part': 'frame', x: MARGIN, y: MARGIN, width: n(paper.width - 2 * MARGIN), height: n(paper.height - 2 * MARGIN), fill: 'none', stroke: INK, 'stroke-width': n(LINE.frame) }),
    floorNode,
    ...matchLines,
    ...caption,
    ...notes,
    ...key,
    ...bar.nodes,
    ...(north === null ? [] : [northNodes(northAt.x, northAt.y, north.turn, language)]),
    ...foot.block.nodes(blockX, blockY),
  ]
  return {
    paper,
    scale,
    floor: floor.id,
    drawing,
    scaleBar: { x: sideX + 2, y: barRowTop + NORTH_RADIUS - BAR_HEIGHT, metres: bar.metres, length: bar.length, figure: bar.figure, unit: bar.unit },
    north: north === null ? null : { ...northAt, turn: north.turn },
    words,
    nodes,
    chosen: { scale: request.scale === undefined, paper: request.paper === undefined },
    part: cut?.part ?? null,
    turn: cut === undefined ? floor.turn : 0,
  }
}

/** SHT-20: a floor cut into parts in a grid, read top row first, left to right, each a page. */
function splitPagesOf(loaded: LoadedPlan, floor: FloorToDraw, scale: number, paper: PaperName, options: DrawingSheetOptions, request: DrawingRequest): DrawingSheet[] {
  const { orientation, columns, rows } = splitOf(floor, scale, paper, options)
  const { framed } = floor
  const width = framed.width / columns
  const height = framed.height / rows
  const count = columns * rows
  const pages: DrawingSheet[] = []
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      // The plan's y is up and the page's down: the top row is the plan's largest y.
      const minX = framed.min.x + column * width
      const maxY = framed.max.y - row * height
      const frame = computeBounds([{ x: minX, y: maxY - height }, { x: minX + width, y: maxY }])
      const cuts = { left: column > 0, right: column < columns - 1, top: row > 0, bottom: row < rows - 1 }
      pages.push(pageOf(loaded, floor, scale, paper, orientation, options, request, { part: { index: pages.length + 1, count }, frame, cuts }))
    }
  }
  return pages
}

/** SHT-20: every page of a drawing, at one scale on one paper, and how they were chosen. */
export interface DrawingSet {
  readonly sheets: readonly DrawingSheet[]
  readonly scale: number
  readonly paper: PaperName
  readonly chosen: { readonly scale: boolean; readonly paper: boolean }
  /** The floors drawn, in order: one when a floor was asked for, else every floor. */
  readonly floors: readonly string[]
  /** SHT-38: the scales tried, in turn: the one asked for, else Grid's for the plan's units. */
  readonly tried: readonly number[]
}

/**
 * SHT-20: lays out every floor (or the one asked for) at one scale on one paper, the scale and
 * paper every floor fits whole. With `split`, a floor that fits no paper asked for is cut over
 * pages at that scale; without it, the drawing is refused (`DrawingDoesNotFit`) with what fits.
 */
export function drawingSheets(asked: LoadedPlan, request: DrawingRequest, options: DrawingSheetOptions): DrawingSet {
  // SHT-88: floors framed together leave the plot to the site plan.
  const together = request.frame === 'floors'
  const loaded: LoadedPlan = together && plotless(asked.plan) !== asked.plan ? { ...asked, plan: plotless(asked.plan) } : asked
  const { plan } = loaded
  const ids = request.floor === undefined ? planFloors(plan).map((floor) => floor.id) : [resolveFloor(plan, request.floor)]
  const own = (ids.length > 0 ? ids : [resolveFloor(plan, undefined)]).map((id) => floorToDraw(loaded, id, request, options))
  const floors = together ? framedTogether(own) : own
  const several = planFloors(plan).length > 1

  // SHT-38: ISO or US papers, metric or imperial scales, by what is asked and the plan's units.
  const choices = drawingChoices<PaperName>(request, inFeet(plan), { papers: PAPER_NAMES, tried: SCALES_TRIED, common: COMMON_SCALES })
  const scales = choices.tried
  const papers = choices.papers
  // The words depend on the paper's name only through the caption and the scale's cell: they are
  // measured with the longest name tried, so a page never takes more foot than was measured.
  const measured = papers.reduce((longest, name) => (name.length > longest.length ? name : longest))
  /** The smallest paper every floor fits whole at a scale, each turned its own way, or null. */
  const everyFloorOn = (drawn: readonly FloorToDraw[], scale: number): { paper: PaperName; laid: Laid[] } | null => {
    for (const paper of papers) {
      const laid = drawn.map((floor) => paperFor(floor.framed, scale, [paper], footFor(floor, scale, measured, options), options.orientation))
      if (laid.every((one) => one !== null)) return { paper, laid: laid as Laid[] }
    }
    return null
  }
  // SHT-88: the scales asked for in turn, and at each the turns asked for, every floor turned alike.
  const turns = request.turns ?? [null]
  let whole: { scale: number; paper: PaperName; laid: Laid[]; floors: readonly FloorToDraw[] } | null = null
  for (const scale of request.scales ?? scales) {
    for (const turn of turns) {
      const drawn = turn === null ? floors : floors.map((floor) => floorTurned(floor, turn))
      const found = everyFloorOn(drawn, scale)
      if (found !== null) { whole = { scale, ...found, floors: drawn }; break }
    }
    if (whole !== null) break
  }
  const chosen = { scale: request.scale === undefined, paper: request.paper === undefined }
  if (whole !== null) {
    const { laid, scale, paper } = whole
    // SHT-88: floors framed together are set at one height on their pages: the least any of them leaves.
    const height = together ? Math.min(...laid.map((one) => one.area.height)) : undefined
    const sheets = whole.floors.map((floor, i) => pageOf(loaded, floor, scale, paper, laid[i]!.paper.orientation, options, request, undefined, height))
    return { sheets, scale, paper, chosen, floors: floors.map((floor) => floor.id), tried: request.scales ?? scales }
  }

  const scale = scales[0]!
  if (request.split !== true) {
    // The first floor that fits nothing asked for is the one named.
    const floor = floors.find((one) => paperFor(one.framed, scale, papers, footFor(one, scale, measured, options)) === null) ?? floors[0]!
    const paper = request.paper ?? choices.family[choices.family.length - 1]!
    throw doesNotFit(floor.framed, request, footFor(floor, scale, measured, options), {
      ...(several ? { floor: floor.name } : {}),
      split: splitPages(floor, scale, paper, options),
      paper,
    }, choices)
  }
  // Split: the scale asked, else the first tried (1:100, or 1/4" = 1'-0" for a plan in feet); the
  // paper asked, else the largest (A0, or ARCH E), the fewest pages. SHT-88: a floor split is never turned.
  const paper = request.paper ?? choices.family[choices.family.length - 1]!
  const upright = request.turns === undefined ? floors : floors.map((floor) => floorTurned(floor, 0))
  const sheets = upright.flatMap((floor) => {
    const laid = paperFor(floor.framed, scale, [paper], footFor(floor, scale, paper, options), options.orientation)
    return laid === null ? splitPagesOf(loaded, floor, scale, paper, options, request) : [pageOf(loaded, floor, scale, paper, laid.paper.orientation, options, request)]
  })
  return { sheets, scale, paper, chosen, floors: floors.map((floor) => floor.id), tried: request.scales ?? scales }
}

/** Lays out one floor's sheet (the floor asked for, else the lowest). Throws `DrawingDoesNotFit` when it fits no paper asked for. */
export function drawingSheet(loaded: LoadedPlan, request: DrawingRequest, options: DrawingSheetOptions): DrawingSheet {
  const floor = resolveFloor(loaded.plan, request.floor)
  return drawingSheets(loaded, { ...request, floor, split: false }, options).sheets[0]!
}

/** The sheet as an SVG file, sized in millimetres: printed at 100%, it is at its scale. */
export function drawingSheetSvg(sheet: DrawingSheet): string {
  const { paper } = sheet
  const root = el('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    width: `${n(paper.width)}mm`,
    height: `${n(paper.height)}mm`,
    viewBox: `0 0 ${n(paper.width)} ${n(paper.height)}`,
    role: 'img',
    'aria-label': sheet.words.caption,
  }, sheet.nodes as SvgChild[])
  return `${toSvg(root)}\n`
}
