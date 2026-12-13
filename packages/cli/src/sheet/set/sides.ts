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
 *
 * SHT-88: the elevations and the sections are packed (`packedSidePages`): two or more to a sheet at
 * one scale, in rows, the elevations of a row standing on one ground line, the rows centred in the
 * drawing area. They are tried at the plans' scale, then one step down; a sheet a drawing only when
 * no two fit together at either. A stated scale at which a drawing does not fit falls to the next
 * usual one that does, with a note, so nothing is drawn past the sheet's frame.
 *
 * SHT-101: `sidesFit` says whether each drawing fits a sheet alone at a scale, which the set's
 * paper is chosen by (`paperChoice.ts`).
 */
import type { Bounds } from '@ongrid/floorplan/geometry'
import { viewBoxOf } from '@ongrid/viewer/src/canvas2d/viewport'
import type { Picture } from '@ongrid/viewer/src/picture/planSvg'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { say } from '@ongrid/floorplan/messages'
import { lead, scaleBarNodes, scaleBarOf, textNode } from '../drawingSheet'
import { COMMON_SCALES, scaleText } from '../drawingPapers'
import { inFeet } from '../drawingSheet'
import { IMPERIAL_COMMON } from '../usPapers'
import type { SetContext } from './context'
import { heldRuns, heldScale } from './held'
import { areaOf, framedNodes, type SetArea, type SetPage, type SetPaper } from './page'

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
  /** SHT-88: the level of its ground line, in metres up, when it stands on one: the drawings of a row stand on one line. */
  readonly ground?: number
}

const TITLE_SIZE = 3.5
const SCALE_SIZE = 2.5
/** SHT-68: how far the scale bar's figures reach under the written scale's line, and how far right of the scale it starts, in millimetres. */
const SCALE_BAR_ROOM = 3.5
const SCALE_BAR_GAP = 4
/** The room a drawing's title, scale and scale bar take under it, in millimetres. */
const TITLE_ROOM = 2 + lead(TITLE_SIZE) + lead(SCALE_SIZE) + SCALE_BAR_ROOM
/** SHT-88: that room, for the check that asks what paper would hold a drawing with its title. */
export const SIDE_TITLE_ROOM = TITLE_ROOM
const GAP = 8
const n = (value: number): string => String(Math.round(value * 1000) / 1000)

/** SHT-88: the usual scales a set's drawing is tried at, the largest drawing first: 1:50 on, or 1/4" = 1'-0" on for a plan in feet. */
export function usualScales(context: SetContext): number[] {
  return inFeet(context.loaded.plan) ? IMPERIAL_COMMON.filter((scale) => scale >= 48) : COMMON_SCALES.filter((scale) => scale >= 50)
}

/** The scale a view starts from: the plans', else 1:100, or 1/4" = 1'-0" for a plan in feet. */
const startScale = (context: SetContext): number => context.planScale ?? (inFeet(context.loaded.plan) ? 48 : 100)

/** The usual scales a view is tried at, largest drawing first: from the plans' scale when they have one. */
export function sideScales(context: SetContext, stated: number | undefined): number[] {
  if (stated !== undefined) return [stated]
  const from = startScale(context)
  return [...new Set([from, ...usualScales(context).filter((scale) => scale > from)])]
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

/** SHT-88: a drawing drawn at a scale, as the packing measures it, in millimetres on the paper. */
interface Drawn {
  readonly item: SideItem
  readonly picture: Picture
  readonly width: number
  readonly height: number
  /** How far its ground line is below its top; 0 for a drawing that hangs from its top. */
  readonly ground: number
  /** The width its slot takes: the drawing's, else its title's or its scale's with the bar, the wider. */
  readonly slot: number
  /** The width its title and its scale take, the wider. */
  readonly words: number
}

function drawnAt(context: Pick<SetContext, 'loaded' | 'language' | 'measure'>, item: SideItem, scale: number): Drawn {
  const picture = item.draw(scale)
  const width = (picture.view.width * 1000) / scale
  const height = (picture.view.height * 1000) / scale
  // The picture's y runs down from its view's top: the ground at level g is at y = -g.
  const ground = item.ground === undefined ? 0 : Math.min(height, Math.max(0, ((-item.ground - picture.view.y) * 1000) / scale))
  const bar = scaleBarOf(scale, inFeet(context.loaded.plan))
  const barText = say(context.language, bar.unit === 'ft' ? 'sheet.scaleBar.feet' : 'sheet.scaleBar.metres', { length: bar.figure })
  const title = context.measure(item.title, TITLE_SIZE, true)
  const written = context.measure(scaleText(scale), SCALE_SIZE) + SCALE_BAR_GAP + (bar.metres * 1000) / scale + context.measure(barText, SCALE_SIZE)
  return { item, picture, width, height, ground, slot: Math.max(width, title, written), words: Math.max(title, written) }
}

/**
 * SHT-101: whether each drawing fits a sheet of that title on a paper at a scale, alone, with its
 * title, scale and bar under it, as the packing lays it out: what the set's paper is chosen by.
 * Each scale's drawings are drawn once, whatever paper they are measured against.
 */
export function sidesFit(context: Pick<SetContext, 'loaded' | 'language' | 'measure' | 'block'>, title: string, items: readonly SideItem[]): (paper: SetPaper, scale: number) => boolean {
  const drawnBy = new Map<number, Drawn[]>()
  return (paper, scale) => {
    const drawn = drawnBy.get(scale) ?? items.map((item) => drawnAt(context, item, scale))
    drawnBy.set(scale, drawn)
    const area = areaOf(paper, context.block(title, scaleText(scale)))
    return drawn.every((one) => sheetRows([one], area) !== null)
  }
}

/** A row's width, the depth of its drawings above and below their shared line, and its height with the titles. */
function rowOf(row: readonly Drawn[]): { width: number; above: number; below: number; height: number } {
  const width = row.reduce((sum, one) => sum + one.slot, 0) + (row.length - 1) * GAP
  const above = Math.max(...row.map((one) => one.ground))
  const below = Math.max(...row.map((one) => one.height - one.ground))
  return { width, above, below, height: above + below + TITLE_ROOM }
}

/** The drawings in `rows` rows of as near the same count as can be, the first rows the fuller, in order. */
function chunks(drawn: readonly Drawn[], rows: number): Drawn[][] {
  const out: Drawn[][] = []
  let at = 0
  for (let r = 0; r < rows; r++) {
    const count = Math.floor(drawn.length / rows) + (r < drawn.length % rows ? 1 : 0)
    out.push(drawn.slice(at, at + count))
    at += count
  }
  return out
}

/** The rows a sheet holds the drawings in, the fewest that fit the area, or null when they do not fit one sheet. */
function sheetRows(drawn: readonly Drawn[], area: SetArea): Drawn[][] | null {
  for (let rows = 1; rows <= drawn.length; rows++) {
    const laid = chunks(drawn, rows)
    const measured = laid.map(rowOf)
    const height = measured.reduce((sum, row) => sum + row.height, 0) + (rows - 1) * GAP
    if (measured.every((row) => row.width <= area.width) && height <= area.height) return laid
  }
  return null
}

/** The drawings on as few sheets as hold them in order, each sheet's rows; null when one does not fit a sheet alone. */
function packed(drawn: readonly Drawn[], area: SetArea): Drawn[][][] | null {
  const sheets: Drawn[][][] = []
  let at = 0
  while (at < drawn.length) {
    let found: Drawn[][] | null = null
    for (let count = drawn.length - at; count >= 1 && found === null; count--) found = sheetRows(drawn.slice(at, at + count), area)
    if (found === null) return null
    sheets.push(found)
    at += found.reduce((sum, row) => sum + row.length, 0)
  }
  // As many to each sheet as can be, where every sheet still holds its share: four on two sheets go two and two.
  const even = chunks(drawn, sheets.length).map((group) => sheetRows(group, area))
  return even.every((rows) => rows !== null) ? (even as Drawn[][][]) : sheets
}

/** One sheet's rows laid out, centred in the area: each drawing on its row's line, its title, scale and bar under the row. */
function placedSheet(context: SetContext, rows: readonly (readonly Drawn[])[], scale: number, area: SetArea): SvgNode[] {
  const measured = rows.map(rowOf)
  const total = measured.reduce((sum, row) => sum + row.height, 0) + (rows.length - 1) * GAP
  const written = scaleText(scale)
  const feet = inFeet(context.loaded.plan)
  let top = area.y + Math.max(0, (area.height - total) / 2)
  return rows.flatMap((row, r) => {
    const { width, above, below, height } = measured[r]!
    const line = top + above
    const titleY = line + below + 2 + TITLE_SIZE
    const scaleY = titleY + lead(SCALE_SIZE)
    let x = area.x + Math.max(0, (area.width - width) / 2)
    top += height + GAP
    return row.flatMap((one) => {
      const left = x + (one.slot - one.width) / 2
      // The words start under the drawing's left edge, and stay inside its slot.
      const textLeft = Math.max(x, Math.min(left, x + one.slot - one.words))
      x += one.slot + GAP
      const bar = scaleBarNodes(scale, textLeft + context.measure(written, SCALE_SIZE) + SCALE_BAR_GAP, scaleY - SCALE_SIZE * 0.7, context.language, feet)
      return [
        el('svg', { 'data-part': 'side-drawing', ...(one.item.view === undefined ? {} : { 'data-view': one.item.view }), x: n(left), y: n(line - one.ground), width: n(one.width), height: n(one.height), viewBox: viewBoxOf(one.picture.view), preserveAspectRatio: 'xMidYMid meet' }, one.picture.nodes),
        textNode(textLeft, titleY, TITLE_SIZE, one.item.title, { 'font-weight': 600, 'data-part': 'view-title' }),
        textNode(textLeft, scaleY, SCALE_SIZE, written, { 'data-part': 'view-scale' }),
        ...bar.nodes,
      ]
    })
  })
}

/**
 * SHT-88: the family's sheets, packed: at the stated scale, else the next usual one at which every
 * drawing fits a sheet (its note says so); with none stated, at the plans' scale or one step down,
 * the first at which the drawings go two or more to a sheet, else as many to a sheet as fit at the
 * largest scale each fits.
 */
export function packedSidePages(context: SetContext, family: string, title: string, items: readonly SideItem[], stated: number | undefined): SetPage[] {
  if (items.length === 0) return []
  // SHT-100: after an issue, each drawing stays on the sheet it was on, at the scale the family was printed at, unless one is stated.
  const runs = heldRuns(context.held, items.map((item) => item.view ?? `${family}:${item.title}`))
  const kept = stated === undefined && runs !== null ? heldScale(context.held, family) : undefined
  const from = stated ?? kept ?? startScale(context)
  const ladder: readonly number[] = stated === undefined ? usualScales(context) : inFeet(context.loaded.plan) ? IMPERIAL_COMMON : COMMON_SCALES
  const tried = [...new Set([from, ...ladder.filter((scale) => scale > from)])]
  const area = areaOf(context.paper, context.block(title, scaleText(from)))
  const drawnBy = new Map<number, Drawn[]>()
  const drawn = (scale: number): Drawn[] => {
    const known = drawnBy.get(scale) ?? items.map((item) => drawnAt(context, item, scale))
    drawnBy.set(scale, known)
    return known
  }
  // Each run of drawings one sheet held, and each run of new ones, packed on sheets of its own.
  const at = (scale: number): Drawn[][][] | null => {
    if (runs === null) return packed(drawn(scale), area)
    const out: Drawn[][][] = []
    for (const run of runs) {
      const sheets = packed(run.map((i) => drawn(scale)[i]!), area)
      if (sheets === null) return null
      out.push(...sheets)
    }
    return out
  }
  let chosen: { scale: number; sheets: Drawn[][][] } | null = null
  if (kept !== undefined) {
    // The held scale, on as many sheets as it takes: a drawing that no longer fits its sheet goes on an inserted one after it.
    const sheets = at(kept)
    if (sheets !== null) chosen = { scale: kept, sheets }
  } else if (stated === undefined) {
    for (const scale of tried.slice(0, 2)) {
      const sheets = at(scale)
      if (sheets !== null && sheets.length <= Math.ceil(items.length / 2)) {
        chosen = { scale, sheets }
        break
      }
    }
  }
  for (const scale of tried) {
    if (chosen !== null) break
    const sheets = at(scale)
    if (sheets !== null) chosen = { scale, sheets }
  }
  // Too large for a sheet at every usual scale: a sheet a drawing, at the smallest.
  const { scale, sheets } = chosen ?? { scale: tried.at(-1)!, sheets: drawn(tried.at(-1)!).map((one) => [[one]]) }
  const fell = stated ?? kept
  const said = fell !== undefined && scale !== fell ? [say(context.language, 'sheet.set.sides.scaleFall', { family: title, paper: context.paper.name, from: scaleText(fell), to: scaleText(scale) })] : []
  return sheets.map((rows, i) => ({
    family, title, scale: scaleText(scale), ratio: scale, paper: context.paper, number: '',
    nodes: framedNodes(context.paper, context.block(title, scaleText(scale)), placedSheet(context, rows, scale, area)),
    ...(i === 0 && said.length > 0 ? { said } : {}),
  }))
}
