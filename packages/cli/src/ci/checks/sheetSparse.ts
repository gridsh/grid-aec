/**
 * SHT-88: the construction set's drawing sheets full enough, and its paper no larger than its
 * drawings need, as the set prints them (`sheet/set/printed.ts`):
 *
 * - `sheet/sparse`: a drawing sheet (a plan, an elevation, a section and the other families drawn
 *   to a scale, `DRAWING_FAMILIES`) whose ink, the box round everything it draws above its title
 *   block, covers less than `sheetSparseShare` of its drawing area: the paper inside its frame and
 *   the margin kept inside it, above the title block and the gap over it, as the set lays a page
 *   out (`sheet/set/page.ts`).
 * - `sheet/paper-large`: the set is printed on a paper larger than the smallest one, no smaller
 *   than the template's own (A3, or ANSI B on the US template), whose drawing area would hold
 *   every drawing of every drawing sheet at the scale it is printed at, with `sheetPaperRoom` to
 *   spare all round: A1 for a cabin whose drawings A3 holds. A plan may be turned a quarter to fit,
 *   as the set turns one. One finding for the set, naming the smaller paper.
 *
 * A drawing is what a sheet draws in one frame of its own (a floor, an elevation, a section), its
 * ink cut to that frame; an elevation or a section keeps the room under it for its title. Both are
 * Grid's layout, and warn (`SHEET_LAYOUT_SEVERITY`). A sheet with no frame or no title block is
 * not a page of the set's, and is not measured.
 */
import { limit, tolerance } from '@ongrid/floorplan/geometry'
import { num, said } from '@ongrid/floorplan/messages'
import { EVERY_PAPER, PAPER_NAMES, paperSize, type PaperName } from '../../sheet/drawingPapers'
import { GAP, PAD } from '../../sheet/drawingSheet'
import type { Clip, Point, PrintedPage } from '../../sheet/set/printed'
import { TEMPLATE_PAPER } from '../../sheet/set/settings'
import type { CiCheck, CiSheet } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { builtSheets, paperMm, sheetLabel, sheetWhere, SHEET_LAYOUT_SEVERITY } from './sheetCommon'

/** The families whose sheets are drawings to a scale of the building and its plot. */
export const DRAWING_FAMILIES: readonly string[] = ['site', 'setting-out', 'plans', 'roof', 'services', 'structure', 'elevations', 'sections', 'interior-elevations']

interface Box { readonly minX: number; readonly minY: number; readonly maxX: number; readonly maxY: number }

const widthOf = (box: Box): number => box.maxX - box.minX
const heightOf = (box: Box): number => box.maxY - box.minY

function boxOf(points: readonly Point[]): Box | null {
  if (points.length === 0) return null
  return {
    minX: Math.min(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
    maxX: Math.max(...points.map((p) => p.x)),
    maxY: Math.max(...points.map((p) => p.y)),
  }
}

const within = (box: Box, clip: Clip | Box | null): Box | null => {
  if (clip === null) return box
  const cut = { minX: Math.max(box.minX, clip.minX), minY: Math.max(box.minY, clip.minY), maxX: Math.min(box.maxX, clip.maxX), maxY: Math.min(box.maxY, clip.maxY) }
  return cut.minX > cut.maxX || cut.minY > cut.maxY ? null : cut
}

/** A segment's part inside a clip, as its two ends, or null when none of it is. */
function clipped(a: Point, b: Point, clip: Clip | null): Point[] | null {
  if (clip === null) return [a, b]
  let t0 = 0
  let t1 = 1
  const d = { x: b.x - a.x, y: b.y - a.y }
  for (const [p, q] of [[-d.x, a.x - clip.minX], [d.x, clip.maxX - a.x], [-d.y, a.y - clip.minY], [d.y, clip.maxY - a.y]] as const) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const r = q / p
    if (p < 0) t0 = Math.max(t0, r)
    else t1 = Math.min(t1, r)
    if (t0 > t1) return null
  }
  return [{ x: a.x + d.x * t0, y: a.y + d.y * t0 }, { x: a.x + d.x * t1, y: a.y + d.y * t1 }]
}

/** One piece of ink: the box of what it draws, cut to its clip, its parts and its clip. */
interface Ink { readonly box: Box; readonly parts: readonly string[]; readonly clip: Clip | null }

function inksOf(page: PrintedPage): Ink[] {
  const out: Ink[] = []
  const add = (points: readonly Point[] | null, parts: readonly string[], clip: Clip | null): void => {
    const box = points === null ? null : boxOf(points)
    const cut = box === null ? null : within(box, clip)
    if (cut !== null) out.push({ box: cut, parts, clip })
  }
  for (const line of page.lines) add(clipped(line.a, line.b, line.clip), line.parts, line.clip)
  for (const fill of page.fills) add(fill.points, fill.parts, fill.clip)
  for (const text of page.texts) add(text.box, text.parts, text.clip)
  return out
}

/** A page of the set as laid out: its paper, its drawing area and where its foot starts, or null when it has no frame or no title block. */
export interface SheetLayout {
  readonly paper: { readonly width: number; readonly height: number }
  readonly area: Box
  readonly footTop: number
}

const isPart = (parts: readonly string[], name: string): boolean => parts[0] === name

export function sheetLayout(page: PrintedPage): SheetLayout | null {
  const paperShape = page.covers.find((cover) => isPart(cover.parts, 'paper')) ?? page.fills.find((fill) => isPart(fill.parts, 'paper'))
  const paper = paperShape === undefined ? null : boxOf(paperShape.points)
  const frame = boxOf(page.lines.filter((line) => isPart(line.parts, 'frame')).flatMap((line) => [line.a, line.b]))
  const block = boxOf(page.lines.filter((line) => isPart(line.parts, 'title-block')).flatMap((line) => [line.a, line.b]))
  if (paper === null || frame === null || block === null) return null
  const area = { minX: frame.minX + PAD, minY: frame.minY + PAD, maxX: frame.maxX - PAD, maxY: block.minY - GAP }
  if (widthOf(area) <= 0 || heightOf(area) <= 0) return null
  return { paper: { width: widthOf(paper), height: heightOf(paper) }, area, footTop: block.minY }
}

/** The ink a sheet draws above its foot: everything but its paper, its frame and its title block, and what stands in the foot beside it. */
function drawnInk(page: PrintedPage, layout: SheetLayout): Ink[] {
  const foot = layout.footTop - GAP / 2
  return inksOf(page).filter((ink) => !['paper', 'frame', 'title-block'].includes(ink.parts[0] ?? '') && ink.box.minY < foot)
}

/** How near two edges on the paper are one: the touch the text check reads a line by, far under any pen. */
const EPSILON = tolerance('sheetTextTouch')

const unionOf = (boxes: readonly Box[]): Box | null => boxOf(boxes.flatMap((box) => [{ x: box.minX, y: box.minY }, { x: box.maxX, y: box.maxY }]))

/** A sheet's ink box inside its drawing area, and the share of the area it covers. */
export function sheetFill(page: PrintedPage): { readonly layout: SheetLayout; readonly ink: Box | null; readonly share: number } | null {
  const layout = sheetLayout(page)
  if (layout === null) return null
  const union = unionOf(drawnInk(page, layout).map((ink) => ink.box))
  const ink = union === null ? null : within(union, layout.area)
  const share = ink === null ? 0 : (widthOf(ink) * heightOf(ink)) / (widthOf(layout.area) * heightOf(layout.area))
  return { layout, ink, share }
}

/** The words under an elevation or a section: its title, its scale and its scale bar. */
const isWords = (parts: readonly string[]): boolean => parts[0] === 'view-title' || parts[0] === 'view-scale' || parts.includes('scale-bar')

/**
 * Each drawing a sheet draws in a frame of its own, as the room it takes: its ink cut to that
 * frame, and under an elevation or a section the title, scale and scale bar written under it.
 */
function drawingsOf(page: PrintedPage, layout: SheetLayout): { width: number; height: number }[] {
  const inks = drawnInk(page, layout)
  const groups = new Map<string, { clip: Clip; boxes: Box[]; side: boolean }>()
  for (const ink of inks) {
    if (ink.clip === null) continue
    const key = `${ink.clip.minX},${ink.clip.minY},${ink.clip.maxX},${ink.clip.maxY}`
    const kept = groups.get(key) ?? { clip: ink.clip, boxes: [], side: false }
    kept.boxes.push(ink.box)
    if (ink.parts.includes('side-drawing')) kept.side = true
    groups.set(key, kept)
  }
  const sides = [...groups.values()].filter((group) => group.side)
  for (const ink of inks) {
    if (ink.clip !== null || !isWords(ink.parts)) continue
    // The drawing above it whose frame it starts under, the nearest.
    const above = sides
      .filter((group) => group.clip.maxY <= ink.box.minY + EPSILON && group.clip.minX < ink.box.maxX && ink.box.minX < group.clip.maxX)
      .sort((a, b) => b.clip.maxY - a.clip.maxY)[0]
    above?.boxes.push(ink.box)
  }
  return [...groups.values()].flatMap(({ boxes }) => {
    const box = unionOf(boxes)
    return box === null ? [] : [{ width: widthOf(box), height: heightOf(box) }]
  })
}

/** A paper's name by its size turned landscape, in millimetres, or null for none Grid prints on. */
function paperNamed(width: number, height: number): PaperName | null {
  return EVERY_PAPER.find((name) => {
    const size = paperSize(name)
    return Math.abs(size.height - width) <= EPSILON && Math.abs(size.width - height) <= EPSILON
  }) ?? null
}

const areaOfPaper = (name: PaperName): number => paperSize(name).width * paperSize(name).height

/** The papers smaller than `name` of its own series, no smaller than the template's, smallest first. */
function smallerPapers(name: PaperName): PaperName[] {
  const iso = (PAPER_NAMES as readonly string[]).includes(name)
  const floor = iso ? TEMPLATE_PAPER.iso : TEMPLATE_PAPER.us
  const series = EVERY_PAPER.filter((one) => (PAPER_NAMES as readonly string[]).includes(one) === iso && (iso || one.startsWith('ANSI')))
  return series
    .filter((one) => areaOfPaper(one) < areaOfPaper(name) && areaOfPaper(one) >= areaOfPaper(floor))
    .sort((a, b) => areaOfPaper(a) - areaOfPaper(b))
}

function sparse(sheet: CiSheet): CiFinding[] {
  if (!DRAWING_FAMILIES.includes(sheet.family)) return []
  const fill = sheetFill(sheet.printed)
  const least = limit('sheetSparseShare')
  if (fill === null || fill.share >= least) return []
  const { area } = fill.layout
  return [finding({
    code: 'sheet/sparse',
    severity: SHEET_LAYOUT_SEVERITY,
    where: [sheetWhere(sheet)],
    about: sheetLabel(sheet),
    found: words('ci.found.sheetSparse', {
      width: paperMm(fill.ink === null ? 0 : widthOf(fill.ink)),
      height: paperMm(fill.ink === null ? 0 : heightOf(fill.ink)),
      share: num(fill.share.toFixed(2)),
      areaWidth: paperMm(widthOf(area)),
      areaHeight: paperMm(heightOf(area)),
    }),
    fits: words('ci.fits.sheetSparse', { least: num(String(least)) }),
    fix: fixOf('sheet/sparse'),
  })]
}

/** The smallest paper that holds every drawing of the set's drawing sheets at its scale, when it is smaller than the set's; null when none is. */
export function smallerPaper(sheets: readonly CiSheet[]): { readonly paper: PaperName; readonly smaller: PaperName; readonly count: number } | null {
  const drawn = sheets.filter((sheet) => DRAWING_FAMILIES.includes(sheet.family)).flatMap((sheet) => {
    const layout = sheetLayout(sheet.printed)
    return layout === null ? [] : [{ sheet, layout, drawings: drawingsOf(sheet.printed, layout) }]
  })
  if (drawn.length === 0) return null
  const { layout } = drawn[0]!
  const paper = paperNamed(layout.paper.width, layout.paper.height)
  if (paper === null) return null
  const room = 2 * limit('sheetPaperRoom')
  // The margins, the frame and the foot are the same on every paper: the area is the paper less them.
  const less = { width: layout.paper.width - widthOf(layout.area), height: layout.paper.height - heightOf(layout.area) }
  const holds = (name: PaperName): boolean => {
    const size = paperSize(name)
    const area = { width: size.height - less.width - room, height: size.width - less.height - room }
    return drawn.every(({ sheet, drawings }) => drawings.every((one) => {
      const upright = one.width <= area.width && one.height <= area.height
      // A plan is turned a quarter where that fits it, as the set turns one.
      const turned = sheet.family === 'plans' && one.height <= area.width && one.width <= area.height
      return upright || turned
    }))
  }
  const smaller = smallerPapers(paper).find(holds)
  return smaller === undefined ? null : { paper, smaller, count: drawn.length }
}

function paperLarge(sheets: readonly CiSheet[]): CiFinding[] {
  const found = smallerPaper(sheets)
  if (found === null) return []
  return [finding({
    code: 'sheet/paper-large',
    severity: SHEET_LAYOUT_SEVERITY,
    where: [],
    about: said('ci.thing.paper', { paper: found.paper }),
    found: words('ci.found.paperLarge', { count: found.count, smaller: found.smaller }),
    fits: words('ci.fits.paperLarge', { smaller: found.smaller }),
    fix: fixOf('sheet/paper-large', { smaller: found.smaller }),
  })]
}

export const sheetSparseCheck: CiCheck = {
  name: words('ci.check.sheetSparse'),
  sheets: true,
  run(context) {
    const sheets = builtSheets(context)
    if (sheets === null) return []
    return [...sheets.flatMap(sparse), ...paperLarge(sheets)]
  },
}
