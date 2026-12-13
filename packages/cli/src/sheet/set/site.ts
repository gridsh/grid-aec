/**
 * SHT-69: the site plan of the construction set, as an office draws it: the plot with each side's
 * length and bearing, the set-back lines drawn and dimensioned, the building's footprint tied to
 * the boundary by the setting-out's distances (`settingOut`), the ways in, the spot levels the
 * person gives, the neighbours round it in grey, and north. Every figure is the core's
 * (`sitePlan`, `sitePlanSheet`); the drawing is the viewer's (`sitePlanNodes`,
 * `sitePlanSheetNodes`); nothing is measured here.
 *
 * The drawing stands at a true scale, 1:100, else 1:200, 1:250 or 1:500, whichever is the largest the
 * set's paper holds it at (on the US template 1" = 10', 20', 30' or 40'); a site too large for those is
 * drawn at the next usual scale that holds it, and a note says so. Under it: its title, its scale,
 * the notes, a scale bar and the north arrow. The set's title block is at the foot on the right.
 *
 * `oneDrawingPage` lays out a page of one drawing for the roof plan too (`roof.ts`).
 *
 * Pure: a loaded plan in, pages out, the same pages for the same plan.
 */
import { computeBounds, sitePlan, sitePlanSheet, type Bounds } from '@ongrid/floorplan/geometry'
import { say, type Language } from '@ongrid/floorplan/messages'
import { METRES, type Display } from '@ongrid/floorplan/types/units'
import { displayOfPicture } from '@ongrid/viewer/src/picture/planSvg'
import { sitePlanNodes, sitePlanSheetNodes, siteSheetKeepOff } from '@ongrid/viewer/src/picture/sitePlan'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { wordsOf, type DrawingWords } from '@ongrid/viewer/src/picture/words'
import { COMMON_SCALES, inFeet, lead, LINE, INK, PIXEL_MM, scaleBarNodes, scaleText, TEXT_MM, textNode, wrap } from '../drawingSheet'
import { IMPERIAL_COMMON } from '../usPapers'
import type { SetContext, SetFamily } from './context'
import { SET_LOOK } from './look'
import { areaOf, framedNodes, type SetPage } from './page'

/** The site's scales, tried in turn: 1:100 to 1:500, or 1" = 10' to 40' for a plan in feet. SHT-101: 1:100 first, so a small plot fills the larger paper a set may now be chosen on. */
const SITE_SCALES = [100, 200, 250, 500] as const
const SITE_SCALES_FEET = [120, 240, 360, 480] as const

/** The title's and the scale's sizes under the drawing, the gap between the drawing and them, and the scale bar's row, in millimetres. */
const TITLE_SIZE = 3.5
const DRAWING_GAP = 3
const NORTH_RADIUS = 5
const BAR_ROW = 2 * NORTH_RADIUS + 4
/** The paper kept round a drawing inside its place, in millimetres. */
const ROOM = 6
/** The paper the site plan keeps round the plot for the street names and the figures outside it, in drawing pixels. */
const SITE_REACH_PX = 34

const n = (value: number): string => String(Math.round(value * 1000) / 1000)

/** The north arrow: an arrowhead and an N in a circle, turned to the north the plan states (`turn`, radians counter-clockwise). */
export function northArrow(x: number, y: number, turn: number, language: Language): SvgNode {
  const degrees = (-turn * 180) / Math.PI
  return el('g', { 'data-part': 'north-arrow', transform: `translate(${n(x)} ${n(y)}) rotate(${n(degrees)})` }, [
    el('circle', { cx: 0, cy: 0, r: NORTH_RADIUS, fill: 'none', stroke: INK, 'stroke-width': n(LINE.rule) }),
    el('path', { d: 'M0,-4.2L2.2,2.6L0,1.3L-2.2,2.6Z', fill: INK }),
    textNode(0, -NORTH_RADIUS - 1, TEXT_MM.note, say(language, 'sheet.north.letter'), { 'text-anchor': 'middle', 'font-weight': 600 }),
  ])
}

/** The words and the units a drawing on a set's page writes in: the set's language, the plan's units. */
export function drawingWordsOf(context: SetContext): { words: DrawingWords; units: Display } {
  const shown = displayOfPicture(context.loaded.plan, { language: context.language })
  const words = wordsOf(shown)
  return { words, units: { ...(shown ?? METRES), decimal: words.decimal } }
}

/** One drawing for a page: what it frames in plan metres, the room it keeps round that on each side in its pixels, and its nodes at a scale. */
export interface OneDrawing {
  readonly family: string
  readonly title: string
  readonly frame: Bounds
  /** Drawing pixels kept past the frame on each side, for what is drawn outside it. */
  readonly reach: { readonly left: number; readonly right: number; readonly bottom: number; readonly top: number }
  /** The scales tried, largest drawing first; past the last, `fallback` in turn, with the note `scaleUp`. */
  readonly scales: readonly number[]
  readonly fallback: readonly number[]
  readonly scaleUp: (asked: number, scale: number) => string
  /** Its nodes in plan screen terms (y down the sheet is minus y on the plan), `mpp` metres a drawing pixel. */
  readonly draw: (scale: number, mpp: number) => SvgNode[]
  /** The notes under its title. */
  readonly notes: readonly string[]
  /** The north the plan states, radians counter-clockwise from up the drawing; null for none. */
  readonly north: number | null
}

/**
 * A page of one drawing at a true scale: the drawing in the set's area, centred in what the foot
 * leaves above it; under it, its title, its scale, its notes, a scale bar and the north arrow; the
 * set's title block at the foot on the right.
 */
export function oneDrawingPage(context: SetContext, drawing: OneDrawing): SetPage {
  const { paper, measure, language } = context
  const feet = inFeet(context.loaded.plan)
  const sized = (scale: number): { width: number; height: number; pad: { left: number; right: number; bottom: number; top: number } } => {
    const mm = (px: number): number => px * PIXEL_MM + ROOM
    const pad = { left: mm(drawing.reach.left), right: mm(drawing.reach.right), bottom: mm(drawing.reach.bottom), top: mm(drawing.reach.top) }
    return { width: (drawing.frame.width * 1000) / scale + pad.left + pad.right, height: (drawing.frame.height * 1000) / scale + pad.top + pad.bottom, pad }
  }
  const layout = (scale: number, notes: readonly string[]) => {
    const block = context.block(drawing.title, scaleText(scale))
    const area = areaOf(paper, block)
    const noteLines = notes.flatMap((note) => wrap(measure, note, TEXT_MM.note, area.width))
    const foot = lead(TITLE_SIZE) + lead(TEXT_MM.note) + noteLines.length * lead(TEXT_MM.note) + BAR_ROW
    return { block, area, noteLines, foot, room: { width: area.width, height: area.height - foot - DRAWING_GAP } }
  }
  const fits = (scale: number, notes: readonly string[]): boolean => {
    const size = sized(scale)
    const { room } = layout(scale, notes)
    return size.width <= room.width && size.height <= room.height
  }
  let scale = drawing.scales.find((one) => fits(one, drawing.notes))
  let notes = drawing.notes
  if (scale === undefined) {
    const asked = drawing.scales[0]!
    const larger = drawing.fallback.find((one) => fits(one, [...drawing.notes, drawing.scaleUp(asked, one)]))
    scale = larger ?? drawing.fallback[drawing.fallback.length - 1] ?? drawing.scales[drawing.scales.length - 1]!
    notes = [...drawing.notes, drawing.scaleUp(asked, scale)]
  }
  const { block, area, noteLines, room } = layout(scale, notes)
  const size = sized(scale)
  const k = 1000 / scale
  const left = area.x + Math.max(0, (room.width - size.width) / 2)
  const top = area.y + Math.max(0, (room.height - size.height) / 2)
  const view = {
    x: drawing.frame.min.x - size.pad.left / k,
    y: -(drawing.frame.max.y + size.pad.top / k),
    width: size.width / k,
    height: size.height / k,
  }
  const mpp = (PIXEL_MM * scale) / 1000
  const picture = el('svg', { 'data-part': 'set-drawing', 'data-family': drawing.family, x: n(left), y: n(top), width: n(size.width), height: n(size.height), viewBox: `${n(view.x)} ${n(view.y)} ${n(view.width)} ${n(view.height)}`, preserveAspectRatio: 'xMidYMid meet' }, drawing.draw(scale, mpp))
  // The foot under the drawing: its title, scale and notes, then the scale bar and north.
  const footTop = Math.min(top + size.height, area.y + room.height) + DRAWING_GAP
  const titleY = footTop + TITLE_SIZE
  const scaleY = titleY + lead(TEXT_MM.note)
  const notesTop = scaleY
  const foot: SvgNode[] = [
    textNode(area.x, titleY, TITLE_SIZE, drawing.title, { 'font-weight': 600, 'data-part': 'view-title' }),
    textNode(area.x, scaleY, TEXT_MM.note, scaleText(scale), { 'data-part': 'view-scale' }),
    ...noteLines.map((line, i) => textNode(area.x, notesTop + (i + 1) * lead(TEXT_MM.note), TEXT_MM.note, line, { 'data-part': 'note' })),
  ]
  const barTop = notesTop + noteLines.length * lead(TEXT_MM.note) + 2
  const bar = scaleBarNodes(scale, area.x + 2, barTop + NORTH_RADIUS - 1, language, feet)
  const north = drawing.north === null || context.settings.north === false ? [] : [northArrow(area.x + bar.length + 22 + NORTH_RADIUS, barTop + NORTH_RADIUS + 1.5, drawing.north, language)]
  return {
    family: drawing.family,
    title: drawing.title,
    scale: scaleText(scale),
    ratio: scale,
    paper,
    nodes: framedNodes(paper, block, [picture, ...foot, ...bar.nodes, ...north]),
    number: '',
  }
}

/** The site plan's page, or none when the plan states no plot and no neighbours round it. */
function sitePages(context: SetContext): SetPage[] {
  const { plan } = context.loaded
  const drawn = sitePlan(plan)
  if ((drawn.site === null && drawn.context.length === 0) || drawn.bounds === null) return []
  const sheet = sitePlanSheet(plan)
  const { words, units } = drawingWordsOf(context)
  const language = context.language
  const feet = inFeet(plan)
  const scales = feet ? SITE_SCALES_FEET : SITE_SCALES
  const ladder = feet ? IMPERIAL_COMMON : COMMON_SCALES
  const points = [drawn.bounds.min, drawn.bounds.max, ...sheet.access.map((a) => a.at), ...sheet.levels.map((l) => l.at)]
  const notes = [
    ...(sheet.sides.length === 0 ? [] : [say(language, 'sheet.site.sides')]),
    ...(sheet.sides.length > 0 && !sheet.northStated ? [say(language, 'sheet.site.northUp')] : []),
    ...(sheet.ties.some((t) => t.kind === 'building') ? [say(language, 'sheet.site.ties')] : []),
    ...(sheet.levels.length === 0 ? [] : [say(language, 'sheet.site.levels')]),
  ]
  const title = say(language, 'drawing.site.title')
  return [oneDrawingPage(context, {
    family: 'site',
    title,
    frame: computeBounds(points),
    reach: { left: SITE_REACH_PX, right: SITE_REACH_PX, bottom: SITE_REACH_PX, top: SITE_REACH_PX },
    scales,
    fallback: ladder.filter((one) => one > scales[scales.length - 1]!),
    scaleUp: (asked, scale) => say(language, 'sheet.set.scaleUp', { asked: scaleText(asked), scale: scaleText(scale), paper: context.paper.name }),
    draw: (scale, mpp) => [
      // The neighbours grey, the building outlined, and the set-backs' figures and the streets' names clear of the sheet's dimensions.
      ...sitePlanNodes(drawn, SET_LOOK, mpp, words, units, { paperScale: scale, sheet: { neighbours: 'grey', buildings: 'outline', keepOff: siteSheetKeepOff(sheet, mpp) } }),
      ...sitePlanSheetNodes(sheet, SET_LOOK, mpp, words, units, scale),
    ],
    notes,
    north: drawn.north?.turn ?? null,
  })]
}

export const siteFamily: SetFamily = { pages: sitePages }
