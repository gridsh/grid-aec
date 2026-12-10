/**
 * SHT-66: the elevations' and the sections' sheets of the construction set: drawings of one kind
 * laid out in a grid on the set's paper, every one at one true scale, each titled under it with
 * its scale, as a planner titles a view, and a scale bar beside its scale (SHT-68), so a print at
 * another size still measures. The scale is the one the settings give, else the plans'
 * if every drawing fits one sheet at it, else the next usual one that does; a building too large
 * for that gets a sheet a drawing, at the largest usual scale each fits.
 *
 * The pictures are the viewer's own (`facadePicture`, `sectionPicture`) in the set's look; nothing
 * here works out a face or a cut. Pure but for the measuring of the titles.
 */
import type { Bounds } from '@ongrid/floorplan/geometry'
import { viewBoxOf } from '@ongrid/viewer/src/canvas2d/viewport'
import type { Picture } from '@ongrid/viewer/src/picture/planSvg'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { lead, scaleBarNodes, textNode } from '../drawingSheet'
import { COMMON_SCALES, scaleText } from '../drawingPapers'
import { inFeet } from '../drawingSheet'
import { IMPERIAL_COMMON } from '../usPapers'
import type { SetContext } from './context'
import { areaOf, framedNodes, type SetArea, type SetPage } from './page'

/** One drawing to lay out: its title, what it frames in metres (grown by `grow` for its margin), and the picture at a scale. */
export interface SideItem {
  readonly title: string
  readonly frame: (scale: number) => Bounds
  readonly grow: number
  readonly draw: (scale: number) => Picture
  /** An elevation stands on its cell's foot, so the grounds of a row line up; a section hangs from its top. */
  readonly stands: boolean
  /** SHT-74: what it draws, for the clouds of what changed: `elevation:<side>` or `section:<letter>`. */
  readonly view?: string
}

const TITLE_SIZE = 3.5
const SCALE_SIZE = 2.5
/** SHT-68: how far the scale bar's figures reach under the written scale's line, and how far right of the scale it starts, in millimetres. */
const SCALE_BAR_ROOM = 3.5
const SCALE_BAR_GAP = 4
/** The room a drawing's title, scale and scale bar take under it, in millimetres. */
const TITLE_ROOM = 2 + lead(TITLE_SIZE) + lead(SCALE_SIZE) + SCALE_BAR_ROOM
const GAP = 8
const n = (value: number): string => String(Math.round(value * 1000) / 1000)

/** The usual scales a view is tried at, largest drawing first: from the plans' scale when they have one. */
export function sideScales(context: SetContext, stated: number | undefined): number[] {
  if (stated !== undefined) return [stated]
  const feet = inFeet(context.loaded.plan)
  const ladder = feet ? IMPERIAL_COMMON.filter((scale) => scale >= 48) : COMMON_SCALES.filter((scale) => scale >= 50)
  const from = context.planScale ?? (feet ? 48 : 100)
  return [...new Set([from, ...ladder.filter((scale) => scale > from)])]
}

const sizeAt = (item: SideItem, scale: number): { width: number; height: number } => {
  const frame = item.frame(scale)
  return { width: (frame.width * item.grow * 1000) / scale, height: (frame.height * item.grow * 1000) / scale + TITLE_ROOM }
}

/** The items in a grid of the fewest columns at which each fits its cell, or null when none does. */
function gridOf(sizes: readonly { width: number; height: number }[], area: SetArea): { columns: number; cell: { width: number; height: number } } | null {
  for (let columns = 1; columns <= sizes.length; columns++) {
    const rows = Math.ceil(sizes.length / columns)
    const cell = { width: (area.width - (columns - 1) * GAP) / columns, height: (area.height - (rows - 1) * GAP) / rows }
    if (sizes.every((size) => size.width <= cell.width && size.height <= cell.height)) return { columns, cell }
  }
  return null
}

/** One drawing at its scale, with its title and scale under it and its scale bar beside the scale, in a cell at (`x`, `y`). */
function placed(context: SetContext, item: SideItem, scale: number, x: number, y: number, cell: { width: number; height: number }): SvgNode[] {
  const picture = item.draw(scale)
  const drawn = { width: (picture.view.width * 1000) / scale, height: (picture.view.height * 1000) / scale }
  const left = x + (cell.width - drawn.width) / 2
  const top = item.stands ? y + cell.height - TITLE_ROOM - drawn.height : y
  const titleY = top + drawn.height + 2 + TITLE_SIZE
  const scaleY = titleY + lead(SCALE_SIZE)
  const written = scaleText(scale)
  // SHT-68: the bar's top level with the written scale's letters, a little right of them.
  const bar = scaleBarNodes(scale, left + context.measure(written, SCALE_SIZE) + SCALE_BAR_GAP, scaleY - SCALE_SIZE * 0.7, context.language, inFeet(context.loaded.plan))
  return [
    el('svg', { 'data-part': 'side-drawing', ...(item.view === undefined ? {} : { 'data-view': item.view }), x: n(left), y: n(top), width: n(drawn.width), height: n(drawn.height), viewBox: viewBoxOf(picture.view), preserveAspectRatio: 'xMidYMid meet' }, picture.nodes),
    textNode(left, titleY, TITLE_SIZE, item.title, { 'font-weight': 600, 'data-part': 'view-title' }),
    textNode(left, scaleY, SCALE_SIZE, written, { 'data-part': 'view-scale' }),
    ...bar.nodes,
  ]
}

/** SHT-72: whether every item fits one sheet of that title together at the scale. */
export function fitOneSheet(context: SetContext, title: string, items: readonly SideItem[], scale: number): boolean {
  const area = areaOf(context.paper, context.block(title, scaleText(scale)))
  return items.length > 0 && gridOf(items.map((item) => sizeAt(item, scale)), area) !== null
}

/** The family's sheets: every item on one sheet at the largest scale tried that fits them all, else one a sheet. */
export function sidePages(context: SetContext, family: string, title: string, items: readonly SideItem[], scales: readonly number[]): SetPage[] {
  if (items.length === 0) return []
  const probe = context.block(title, scaleText(scales[0]!))
  const area = areaOf(context.paper, probe)
  const page = (scale: number, content: SvgNode[]): SetPage => ({
    family, title, scale: scaleText(scale), ratio: scale, paper: context.paper, number: '',
    nodes: framedNodes(context.paper, context.block(title, scaleText(scale)), content),
  })
  for (const scale of scales) {
    const grid = gridOf(items.map((item) => sizeAt(item, scale)), area)
    if (grid === null) continue
    const content = items.flatMap((item, i) => {
      const column = i % grid.columns
      const row = Math.floor(i / grid.columns)
      return placed(context, item, scale, area.x + column * (grid.cell.width + GAP), area.y + row * (grid.cell.height + GAP), grid.cell)
    })
    return [page(scale, content)]
  }
  // A sheet a drawing, each at the largest scale tried it fits, else the smallest tried.
  return items.map((item) => {
    const scale = scales.find((one) => gridOf([sizeAt(item, one)], area) !== null) ?? scales.at(-1)!
    return page(scale, placed(context, item, scale, area.x, area.y, { width: area.width, height: area.height }))
  })
}
