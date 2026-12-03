/**
 * SHT-29: a section or an elevation on one page at a true scale, for its PDF and SVG.
 *
 * The drawing is the viewer's own picture in the technical look (`facadePicture`,
 * `sectionPicture`), sized to the scale as the sheet sizes its sides (`facadePaperPixels`,
 * `sectionPaperPixels`), so 1 mm on the page is N mm of the building at 1:N. Under it, the foot the
 * drawing at a scale has (SHT-6): the caption, the notes, a scale bar, and the title block at the
 * right with the project, the drawing, the scale, the date, the status and the label. The page is
 * the smallest paper the drawing fits whole at the scale, turned the way it fits.
 *
 * Nothing is measured or drawn here but where the parts go. The elements are paper millimetres,
 * drawn by `drawVector` into the PDF and written as they are into the SVG.
 */
import { viewBoxOf } from '@ongrid/viewer/src/canvas2d/viewport'
import type { Picture } from '@ongrid/viewer/src/picture/planSvg'
import { el, toSvg, type SvgChild, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import type { Language } from '@ongrid/floorplan/messages'
import { GAP, INK, lead, LINE, MARGIN, PAD, PAPER_FILL, QUIET, scaleBarNodes, TEXT_MM, textNode, titleBlock, wrap, type DrawingWords, type MeasureText } from '../sheet/drawingSheet'
import { PAPER_NAMES, PAPERS, type IsoPaperName as PaperName } from '../sheet/drawingPapers'

/** The title block's width on the page, in millimetres, as the drawing at a scale has it. */
const BLOCK_WIDTH = 110
/** The scale bar's row under the notes, in millimetres. */
const BAR_ROW = 12

const n = (value: number): string => String(Math.round(value * 1000) / 1000)

export interface SidePage {
  readonly paper: { readonly name: PaperName; readonly width: number; readonly height: number; readonly orientation: 'portrait' | 'landscape' }
  /** N in 1:N. */
  readonly scale: number
  /** Where the drawing is on the paper, in millimetres. */
  readonly drawing: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  readonly words: DrawingWords
  /** The page's elements in paper millimetres. */
  readonly nodes: readonly SvgNode[]
}

/** The drawing does not fit the largest paper at the scale. The message says so. */
export class SideDoesNotFit extends Error {
  override readonly name = 'SideDoesNotFit'
}

interface Foot {
  readonly height: number
  readonly sideWidth: number
  readonly captionLines: readonly string[]
  readonly noteLines: readonly string[]
  readonly block: ReturnType<typeof titleBlock>
}

function footOf(measure: MeasureText, words: DrawingWords, innerWidth: number, language: Language): Foot {
  const block = titleBlock(measure, words, BLOCK_WIDTH, language)
  const sideWidth = innerWidth - BLOCK_WIDTH - GAP - PAD
  const captionLines = wrap(measure, words.caption, TEXT_MM.caption, sideWidth)
  const noteLines = words.notes.flatMap((note) => wrap(measure, note, TEXT_MM.note, sideWidth))
  const text = captionLines.length * lead(TEXT_MM.caption) + 1 + noteLines.length * lead(TEXT_MM.note) + 2 + BAR_ROW
  return { height: Math.max(block.height, text), sideWidth, captionLines, noteLines, block }
}

/** The drawing's size on the paper at its scale, in millimetres. */
export function drawnSize(picture: Pick<Picture, 'view'>, scale: number): { readonly width: number; readonly height: number } {
  return { width: (picture.view.width * 1000) / scale, height: (picture.view.height * 1000) / scale }
}

/** The room a paper turned one way leaves the drawing, above its foot. */
function areaOn(name: PaperName, orientation: 'portrait' | 'landscape', foot: (innerWidth: number) => Foot): { width: number; height: number; foot: Foot; paper: SidePage['paper'] } {
  const size = PAPERS[name]
  const width = orientation === 'portrait' ? size.width : size.height
  const height = orientation === 'portrait' ? size.height : size.width
  const laid = foot(width - 2 * MARGIN)
  return { width: width - 2 * MARGIN - 2 * PAD, height: height - 2 * MARGIN - laid.height - GAP - PAD, foot: laid, paper: { name, width, height, orientation } }
}

/**
 * The page: the drawing at the scale, on the smallest paper it fits whole, landscape first for a
 * wide drawing. `SideDoesNotFit` when it fits none, with the words `tooLarge` gives.
 */
export function sidePage(picture: Picture, words: DrawingWords, scale: number, measure: MeasureText, language: Language, tooLarge: (paper: PaperName) => string): SidePage {
  const size = drawnSize(picture, scale)
  const turns: ('portrait' | 'landscape')[] = size.width >= size.height ? ['landscape', 'portrait'] : ['portrait', 'landscape']
  const foot = (innerWidth: number): Foot => footOf(measure, words, innerWidth, language)
  for (const name of PAPER_NAMES) {
    for (const orientation of turns) {
      const area = areaOn(name, orientation, foot)
      if (size.width <= area.width && size.height <= area.height) return laidOut(picture, words, scale, area, language)
    }
  }
  throw new SideDoesNotFit(tooLarge(PAPER_NAMES[PAPER_NAMES.length - 1]!))
}

function laidOut(picture: Picture, words: DrawingWords, scale: number, area: ReturnType<typeof areaOn>, language: Language): SidePage {
  const { paper, foot } = area
  const size = drawnSize(picture, scale)
  const drawing = { x: MARGIN + PAD + (area.width - size.width) / 2, y: MARGIN + PAD + (area.height - size.height) / 2, width: size.width, height: size.height }
  const drawingNode = el('svg', {
    'data-part': 'side-drawing',
    x: n(drawing.x), y: n(drawing.y), width: n(drawing.width), height: n(drawing.height),
    viewBox: viewBoxOf(picture.view), preserveAspectRatio: 'xMidYMid meet',
  }, picture.nodes)
  const footBottom = paper.height - MARGIN
  const footTop = footBottom - foot.height
  const sideX = MARGIN + PAD
  const caption = foot.captionLines.map((line, i) => textNode(sideX, footTop + (i + 1) * lead(TEXT_MM.caption) - 0.3 * TEXT_MM.caption, TEXT_MM.caption, line, { 'data-part': 'caption', 'font-weight': 600 }))
  const notesTop = footTop + foot.captionLines.length * lead(TEXT_MM.caption) + 1
  const notes = foot.noteLines.map((line, i) => textNode(sideX, notesTop + (i + 1) * lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, line, { 'data-part': 'note', fill: QUIET }))
  const barTop = notesTop + foot.noteLines.length * lead(TEXT_MM.note) + 3
  const bar = scaleBarNodes(scale, sideX + 2, barTop, language)
  const nodes: SvgNode[] = [
    el('rect', { 'data-part': 'paper', x: 0, y: 0, width: n(paper.width), height: n(paper.height), fill: PAPER_FILL }),
    el('rect', { 'data-part': 'frame', x: MARGIN, y: MARGIN, width: n(paper.width - 2 * MARGIN), height: n(paper.height - 2 * MARGIN), fill: 'none', stroke: INK, 'stroke-width': n(LINE.frame) }),
    drawingNode,
    ...caption,
    ...notes,
    ...bar.nodes,
    ...foot.block.nodes(paper.width - MARGIN - foot.block.width, footBottom - foot.block.height),
  ]
  return { paper, scale, drawing, words, nodes }
}

/** The page as an SVG file, sized in millimetres: printed at 100%, it is at its scale. */
export function sidePageSvg(page: SidePage): string {
  const root = el('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    width: `${n(page.paper.width)}mm`,
    height: `${n(page.paper.height)}mm`,
    viewBox: `0 0 ${n(page.paper.width)} ${n(page.paper.height)}`,
    role: 'img',
    'aria-label': page.words.caption,
  }, page.nodes as SvgChild[])
  return `${toSvg(root)}\n`
}
