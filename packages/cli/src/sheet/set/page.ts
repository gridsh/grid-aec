/**
 * SHT-66: a sheet of the construction set: its paper, its elements in paper millimetres (as a
 * drawing at a true scale has them, `drawingSheet.ts`), and what the index says of it. A family
 * that draws no floor lays its page out here: the paper, its border, the set's title block at the
 * foot on the right, and the area above the foot for the drawings, tables or index.
 *
 * Pure: no file, no canvas.
 */
import { el, type SvgChild, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { GAP, LINE, MARGIN, PAD, type TitleBlock } from '../drawingSheet'
import { paperSize, type PaperName } from '../drawingPapers'
import { NUMBER_PLACEHOLDER } from './titleBlock'
import { SET_INK, SET_PAPER } from './look'

export interface SetPaper {
  readonly name: PaperName
  readonly width: number
  readonly height: number
  readonly orientation: 'portrait' | 'landscape'
}

/** One sheet of the set. `number` is empty until the set is numbered (`numbered`). */
export interface SetPage {
  /** The family it belongs to, by its slot's name (`families.ts`). */
  readonly family: string
  readonly title: string
  /** Its scale as written (`1:100`, `1/4" = 1'-0"`), or null for a sheet drawn to no scale. */
  readonly scale: string | null
  /** N in 1:N of what it draws at a true scale. */
  readonly ratio?: number
  readonly paper: SetPaper
  readonly nodes: readonly SvgNode[]
  readonly number: string
  /** A plan's floor, by id. */
  readonly floor?: string
  /** SHT-20: which part of a floor split over pages it is. */
  readonly part?: { readonly index: number; readonly count: number }
  /** SHT-74: its revision letter, when the plan has issues: the latest whose changes reached it. */
  readonly revision?: string
  /** SHT-88: what its family says of how it was laid out (a stated scale that did not fit), for the set's notes. */
  readonly said?: readonly string[]
}

/** A set's paper, always turned landscape, as a set is bound. */
export function setPaperOf(name: PaperName): SetPaper {
  const size = paperSize(name)
  return { name, width: size.height, height: size.width, orientation: 'landscape' }
}

/** Where a page's drawings go: the paper inside its border, above the title block and a gap. */
export interface SetArea { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

const n = (value: number): string => String(Math.round(value * 1000) / 1000)

/** The area a page leaves for its content above a title block of that height. */
export function areaOf(paper: SetPaper, block: Pick<TitleBlock, 'height'>): SetArea {
  const footTop = paper.height - MARGIN - block.height
  return { x: MARGIN + PAD, y: MARGIN + PAD, width: paper.width - 2 * MARGIN - 2 * PAD, height: footTop - GAP - MARGIN - PAD }
}

/** A page's elements: the paper, its border, the content and the title block at the foot on the right. */
export function framedNodes(paper: SetPaper, block: TitleBlock, content: readonly SvgNode[]): SvgNode[] {
  return [
    el('rect', { 'data-part': 'paper', x: 0, y: 0, width: n(paper.width), height: n(paper.height), fill: SET_PAPER }),
    el('rect', { 'data-part': 'frame', x: MARGIN, y: MARGIN, width: n(paper.width - 2 * MARGIN), height: n(paper.height - 2 * MARGIN), fill: 'none', stroke: SET_INK, 'stroke-width': n(LINE.frame) }),
    ...content,
    ...block.nodes(paper.width - MARGIN - block.width, paper.height - MARGIN - block.height),
  ]
}

function replaced(children: readonly SvgChild[], number: string): SvgChild[] {
  return children.map((child) => (typeof child === 'string' ? (child === NUMBER_PLACEHOLDER ? number : child) : { ...child, children: replaced(child.children, number) }))
}

/** The page with its number written into its title block. */
export function numbered(page: SetPage, number: string): SetPage {
  return { ...page, number, nodes: replaced(page.nodes, number) as SvgNode[] }
}
