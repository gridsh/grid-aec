/**
 * SHT-89: how a composed set fills its pages and lays out its plans (`pagesRead.ts`). Each warns:
 *
 * - `pages/sparse`: a page of drawings whose Grid parts' boxes, together, cover less of its
 *   drawing area than `pagesSparseShare`. The line says the share, and the smallest paper on which
 *   the same drawings would cover enough, when there is one.
 * - `pages/scale-small`: a page holding one Grid part, placed at a scale whose next larger usual
 *   scale (`USUAL_SCALES`) would still fit the page's drawing area, turned a quarter or not. The
 *   line names the largest usual scale that fits.
 * - `pages/floors-apart`: the plans of two floors placed at one scale on two pages, where one
 *   point of the plan falls more than `pagesFloorsApart` apart on their pages: they do not
 *   register. The plan the most others register with is the one the rest are held to.
 *
 * **The drawing area** of a page is the page less `pagesMargin` round every edge, and less its
 * strip, where it has one: a band down its right or left side, or across its foot, at least
 * `pagesStripLeast` wide, outside every part and holding text. The band starts at a line along
 * it, at least `pagesStripLine` of the page's height (or width) long, that stands between the
 * parts and the band's texts; with no such line, where its first text starts. Of several bands,
 * one with such a line is the strip, then the one that leaves the larger area.
 *
 * A page with no Grid part, and the page holding the drawing list (`pagesList.ts`), the cover,
 * are held to neither of the first two, a cover's key drawing being drawn at the scale its page
 * leaves it; the plans of floors are held to register wherever they stand.
 */
import { limit, tolerance } from '@ongrid/floorplan/geometry'
import { name, said, type Value } from '@ongrid/floorplan/messages'
import { PAPER_NAMES, paperSize, type PaperName } from '../../sheet/drawingPapers'
import { US_PAPER_NAMES } from '../../sheet/usPapers'
import { andThen, apply, type Matrix } from '../../sheet/parts/transform'
import type { CiCheck, CiContext } from '../context'
import type { CiComposed } from '../composed'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { drawingLists } from './pagesList'
import { composedSet, partPlace } from './pagesParts'
import { pageLabel, pagePlace, pageWhere, type ComposedPage, type ComposedPart } from './pagesRead'
import { sameScale } from './pagesWhole'

/** The usual scales a drawing is placed at, as N in 1:N, largest first: those Grid's own set picks its plans from. */
export const USUAL_SCALES = [50, 100, 200, 500] as const

/** A box on the page, left, top, right, bottom, in millimetres. */
type Box = readonly [number, number, number, number]

/** A page's drawing area, and the strip taken off it, where it has one. */
export interface DrawingArea {
  readonly box: Box
  readonly strip: { readonly side: 'right' | 'left' | 'foot'; readonly width: number } | null
}

const widthOf = (box: Box): number => box[2] - box[0]
const heightOf = (box: Box): number => box[3] - box[1]
const areaOf = (box: Box): number => Math.max(0, widthOf(box)) * Math.max(0, heightOf(box))

/** The parts placed on a page with a box. */
const boxed = (page: ComposedPage): ComposedPart[] => page.parts.filter((part) => part.box !== null)

/** A page's drawing area: the page less its margin, and less its strip. */
export function drawingArea(page: Pick<ComposedPage, 'width' | 'height' | 'parts' | 'texts' | 'lines'>): DrawingArea {
  const m = limit('pagesMargin')
  const inner: Box = [m, m, page.width - m, page.height - m]
  const boxes = page.parts.flatMap((part) => (part.box === null ? [] : [part.box]))
  if (boxes.length === 0) return { box: inner, strip: null }
  const right = Math.max(...boxes.map((b) => b[2]))
  const left = Math.min(...boxes.map((b) => b[0]))
  const foot = Math.max(...boxes.map((b) => b[3]))
  const own = page.texts.filter((text) => text.part === undefined && text.text.trim() !== '')
  const along = (vertical: boolean): { at: number; length: number }[] => page.lines.flatMap((l) => {
    const [x1, y1, x2, y2] = l
    const length = vertical ? Math.abs(y2 - y1) : Math.abs(x2 - x1)
    const straight = vertical ? Math.abs(x2 - x1) <= tolerance('pagesColumnSame') : Math.abs(y2 - y1) <= tolerance('pagesColumnSame')
    return straight ? [{ at: vertical ? (x1 + x2) / 2 : (y1 + y2) / 2, length }] : []
  })
  const least = limit('pagesStripLeast')
  const share = limit('pagesStripLine')
  const bands: { side: 'right' | 'left' | 'foot'; area: Box; width: number; lined: boolean }[] = []
  const rightTexts = own.filter((text) => text.box[0] >= right)
  if (rightTexts.length > 0) {
    const first = Math.min(...rightTexts.map((t) => t.box[0]))
    const line = along(true).filter((l) => l.at >= right && l.at <= first && l.length >= share * heightOf(inner)).sort((a, b) => b.at - a.at)[0]
    const edge = line?.at ?? first
    bands.push({ side: 'right', area: [inner[0], inner[1], edge, inner[3]], width: inner[2] - edge, lined: line !== undefined })
  }
  const leftTexts = own.filter((text) => text.box[2] <= left)
  if (leftTexts.length > 0) {
    const last = Math.max(...leftTexts.map((t) => t.box[2]))
    const line = along(true).filter((l) => l.at <= left && l.at >= last && l.length >= share * heightOf(inner)).sort((a, b) => a.at - b.at)[0]
    const edge = line?.at ?? last
    bands.push({ side: 'left', area: [edge, inner[1], inner[2], inner[3]], width: edge - inner[0], lined: line !== undefined })
  }
  const footTexts = own.filter((text) => text.box[1] >= foot)
  if (footTexts.length > 0) {
    const top = Math.min(...footTexts.map((t) => t.box[1]))
    const line = along(false).filter((l) => l.at >= foot && l.at <= top && l.length >= share * widthOf(inner)).sort((a, b) => b.at - a.at)[0]
    const edge = line?.at ?? top
    bands.push({ side: 'foot', area: [inner[0], inner[1], inner[2], edge], width: inner[3] - edge, lined: line !== undefined })
  }
  const strip = bands.filter((band) => band.width >= least).sort((a, b) => Number(b.lined) - Number(a.lined) || areaOf(b.area) - areaOf(a.area))[0]
  return strip === undefined ? { box: inner, strip: null } : { box: strip.area, strip: { side: strip.side, width: strip.width } }
}

/** The area the boxes cover together, inside a box: each spot once. */
export function coveredArea(boxes: readonly Box[], within: Box): number {
  const clipped = boxes
    .map((b): Box => [Math.max(b[0], within[0]), Math.max(b[1], within[1]), Math.min(b[2], within[2]), Math.min(b[3], within[3])])
    .filter((b) => b[2] > b[0] && b[3] > b[1])
  const xs = [...new Set(clipped.flatMap((b) => [b[0], b[2]]))].sort((a, b) => a - b)
  let total = 0
  for (let i = 0; i + 1 < xs.length; i++) {
    const [x0, x1] = [xs[i]!, xs[i + 1]!]
    const spans = clipped.filter((b) => b[0] <= x0 && b[2] >= x1).map((b) => [b[1], b[3]] as const).sort((a, b) => a[0] - b[0])
    let covered = 0
    let end = -Infinity
    for (const [y0, y1] of spans) {
      if (y1 <= end) continue
      covered += y1 - Math.max(y0, end)
      end = y1
    }
    total += covered * (x1 - x0)
  }
  return total
}

/** A share as a line gives it: to two places. */
const shareText = (share: number): string => (Math.floor(share * 100) / 100).toFixed(2)
const mm = (value: number): string => String(Math.round(value))

/** The page's paper family: the US papers for a page of a US size, else the ISO ones. */
function family(page: Pick<ComposedPage, 'width' | 'height'>): readonly PaperName[] {
  const near = (paper: PaperName): boolean => {
    const size = paperSize(paper)
    const [a, b] = [Math.min(page.width, page.height), Math.max(page.width, page.height)]
    return Math.abs(size.width - a) <= 1 && Math.abs(size.height - b) <= 1
  }
  return US_PAPER_NAMES.some(near) ? US_PAPER_NAMES : PAPER_NAMES
}

/** The smallest paper of the page's family, smaller than the page, on which the drawings fit with the same strip and cover enough; null where none does. */
function smallerPaper(page: ComposedPage, area: DrawingArea, covered: number): { readonly paper: PaperName; readonly share: number } | null {
  const boxes = boxed(page).map((part) => part.box!)
  const extent = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))] as const
  const [w, h] = [extent[2] - extent[0], extent[3] - extent[1]]
  const landscape = page.width >= page.height
  const m = limit('pagesMargin')
  const sized = family(page)
    .map((paper) => {
      const size = paperSize(paper)
      const [pw, ph] = landscape ? [size.height, size.width] : [size.width, size.height]
      return { paper, pw, ph }
    })
    .filter((one) => one.pw * one.ph < page.width * page.height - 1)
    .sort((a, b) => a.pw * a.ph - b.pw * b.ph)
  for (const { paper, pw, ph } of sized) {
    const strip = area.strip?.width ?? 0
    const across = pw - 2 * m - (area.strip?.side === 'foot' ? 0 : strip)
    const down = ph - 2 * m - (area.strip?.side === 'foot' ? strip : 0)
    if (w > across || h > down) continue
    const share = covered / (across * down)
    if (share >= limit('pagesSparseShare')) return { paper, share }
  }
  return null
}

/** Whether a page is held to how it is filled: it holds a Grid part, and no drawing list. */
function heldPages(composed: CiComposed): ComposedPage[] {
  const listed = new Set(drawingLists(composed.set).map((list) => list.page))
  return composed.set.pages.filter((page) => boxed(page).length > 0 && !listed.has(page))
}

/** The middle of the box round a page's parts. */
function partsMiddle(page: ComposedPage): string {
  const boxes = boxed(page).map((part) => part.box!)
  return pagePlace({ x: (Math.min(...boxes.map((b) => b[0])) + Math.max(...boxes.map((b) => b[2]))) / 2, y: (Math.min(...boxes.map((b) => b[1])) + Math.max(...boxes.map((b) => b[3]))) / 2 })
}

function sparseFindings(page: ComposedPage): CiFinding[] {
  const area = drawingArea(page)
  const whole = areaOf(area.box)
  if (whole <= 0) return []
  const covered = coveredArea(boxed(page).map((part) => part.box!), area.box)
  const share = covered / whole
  const least = limit('pagesSparseShare')
  if (share >= least) return []
  const smaller = smallerPaper(page, area, covered)
  const values = { share: shareText(share), least: shareText(least), width: mm(widthOf(area.box)), height: mm(heightOf(area.box)), place: partsMiddle(page) }
  return [finding({
    code: 'pages/sparse',
    severity: 'warn',
    where: [pageWhere(page)],
    about: pageLabel(page),
    found: words(area.strip === null ? 'ci.found.sparse' : 'ci.found.sparseStrip', { ...values, strip: mm(area.strip?.width ?? 0) }),
    fits: smaller === null ? words('ci.fits.sparse', values) : words('ci.fits.sparsePaper', { ...values, paper: smaller.paper, share: shareText(smaller.share) }),
    fix: fixOf('pages/sparse'),
  })]
}

/** The largest usual scale, larger than the one a part is placed at, at which it would fit the area: upright first, then turned. */
function largerScale(part: ComposedPart, area: Box): { readonly scale: number; readonly turned: boolean; readonly width: number; readonly height: number } | null {
  const placed = part.placedScale!
  const [w, h] = [widthOf(part.box!), heightOf(part.box!)]
  let best: { scale: number; turned: boolean; width: number; height: number } | null = null
  for (const scale of [...USUAL_SCALES].sort((a, b) => b - a)) {
    if (!(scale < placed) || sameScale(scale, placed)) continue
    const grow = placed / scale
    const [gw, gh] = [w * grow, h * grow]
    if (gw <= widthOf(area) && gh <= heightOf(area)) best = { scale, turned: false, width: gw, height: gh }
    else if (gh <= widthOf(area) && gw <= heightOf(area)) best = { scale, turned: true, width: gh, height: gw }
    else break
  }
  return best
}

function scaleFindings(page: ComposedPage): CiFinding[] {
  const parts = boxed(page)
  if (parts.length !== 1) return []
  const part = parts[0]!
  if (part.placedScale === null) return []
  const area = drawingArea(page).box
  const larger = largerScale(part, area)
  if (larger === null) return []
  // A part the page grows is drawn again at the scale that prints at the larger one.
  const grown = part.scale !== null ? part.scale / part.placedScale : 1
  const values = {
    part: name(part.part),
    place: partPlace(part),
    placed: `1:${Math.round(part.placedScale)}`,
    scale: `1:${larger.scale}`,
    width: mm(widthOf(part.box!)),
    height: mm(heightOf(part.box!)),
    areaWidth: mm(widthOf(area)),
    areaHeight: mm(heightOf(area)),
    grownWidth: mm(larger.width),
    grownHeight: mm(larger.height),
    drawAt: `1:${Math.round(larger.scale * grown)}`,
  }
  return [finding({
    code: 'pages/scale-small',
    severity: 'warn',
    where: [pageWhere(page), part.part],
    about: pageLabel(page),
    found: words('ci.found.scaleSmall', values),
    fits: words(larger.turned ? 'ci.fits.scaleSmallTurned' : 'ci.fits.scaleSmall', values),
    fix: fixOf('pages/scale-small'),
  })]
}

/** From a plan point (metres, y up) to the page a plan part is placed on; null for a part placed with no frame of its drawing. */
function planToPage(part: ComposedPart): Matrix | null {
  return part.drawing === undefined ? null : andThen(part.drawing, part.transform)
}

/** The points of the plan two plans are held at: the corners of the box round its walls. */
function planPoints(context: CiContext): { x: number; y: number }[] {
  const ends = context.plan.walls.flatMap((wall) => [wall.start, wall.end]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
  if (ends.length === 0) return [{ x: 0, y: 0 }, { x: 1, y: 1 }]
  const xs = ends.map((p) => p[0])
  const ys = ends.map((p) => p[1])
  return [{ x: Math.min(...xs), y: Math.min(...ys) }, { x: Math.max(...xs), y: Math.max(...ys) }]
}

interface PlacedPlan {
  readonly page: ComposedPage
  readonly part: ComposedPart
  /** Where the plan's points fall on its page. */
  readonly at: readonly { x: number; y: number }[]
}

/** How far apart two plans place the plan's points: the most of them. */
const apart = (a: PlacedPlan, b: PlacedPlan): number => Math.max(...a.at.map((p, i) => Math.hypot(p.x - b.at[i]!.x, p.y - b.at[i]!.y)))

function floorsFindings(context: CiContext, composed: CiComposed): CiFinding[] {
  const points = planPoints(context)
  const plans: PlacedPlan[] = composed.set.pages.flatMap((page) => page.parts.flatMap((part) => {
    if (part.kind !== 'plan' || part.of === null || part.placedScale === null || part.box === null) return []
    const m = planToPage(part)
    if (m === null) return []
    return [{ page, part, at: points.map((p) => apply(m, { x: p.x, y: -p.y })) }]
  }))
  const close = tolerance('pagesFloorsApart')
  const out: CiFinding[] = []
  const done = new Set<PlacedPlan>()
  for (const one of plans) {
    if (done.has(one)) continue
    // The plans at one scale, and of them the one the most others of another floor and page register with.
    const group = plans.filter((other) => sameScale(other.part.placedScale!, one.part.placedScale!))
    for (const g of group) done.add(g)
    const against = (a: PlacedPlan, b: PlacedPlan): boolean => a.page !== b.page && a.part.of !== b.part.of
    const held = [...group].sort((a, b) => group.filter((o) => against(o, b) && apart(o, b) <= close).length - group.filter((o) => against(o, a) && apart(o, a) <= close).length)[0]!
    for (const other of group) {
      if (other === held || !against(other, held)) continue
      const far = apart(other, held)
      if (far <= close) continue
      const dx = held.at[0]!.x - other.at[0]!.x
      const dy = held.at[0]!.y - other.at[0]!.y
      const turned = Math.abs(apart(other, held) - Math.hypot(dx, dy)) > close
      const values = {
        part: name(other.part.part),
        place: partPlace(other.part),
        far: far.toFixed(1),
        held: name(held.part.part),
        page: pageLabel(held.page),
        scale: `1:${Math.round(other.part.placedScale!)}`,
        move: moveSaid(dx, dy),
      }
      out.push(finding({
        code: 'pages/floors-apart',
        severity: 'warn',
        where: [pageWhere(other.page), other.part.part],
        about: pageLabel(other.page),
        found: words('ci.found.floorsApart', values),
        fits: words(turned ? 'ci.fits.floorsApartTurned' : 'ci.fits.floorsApart', values),
        fix: fixOf('pages/floors-apart'),
      }))
    }
  }
  return out
}

/** A move on the page in words: `12.0 mm left`, `3.0 mm right and 2.0 mm up`. */
function moveSaid(dx: number, dy: number): Value {
  const parts: string[] = []
  if (Math.abs(dx) >= 0.05) parts.push(words(dx > 0 ? 'ci.move.right' : 'ci.move.left', { by: Math.abs(dx).toFixed(1) }))
  if (Math.abs(dy) >= 0.05) parts.push(words(dy > 0 ? 'ci.move.down' : 'ci.move.up', { by: Math.abs(dy).toFixed(1) }))
  return parts.length === 0 ? said('ci.move.none') : parts.join(words('ci.move.and'))
}

export const pagesFillCheck: CiCheck = {
  name: words('ci.check.pagesFill'),
  composed: true,
  warnsOnly: true,
  run(context) {
    const composed = composedSet(context)
    if (composed === null) return []
    const held = heldPages(composed)
    return [...held.flatMap((page) => [...sparseFindings(page), ...scaleFindings(page)]), ...floorsFindings(context, composed)]
  },
}
