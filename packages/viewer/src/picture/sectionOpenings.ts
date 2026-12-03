/**
 * SHT-48: the doors and windows of a section, drawn as what stands in them.
 *
 * The core says where each one is (`SectionOpening` for those the line cuts, `SectionFaceOpening`
 * for those seen in a face beyond) and this draws them:
 *
 * - a window the line cuts across its wall: the glass as a double line between a frame at its
 *   sill and its head, the head closed by a line, and a sill that projects past the outside face
 *   (flush where the wall has no outside there);
 * - a door cut across its wall: its leaf, a head frame over it, and the head line;
 * - an opening with nothing in it: its head line only;
 * - a door or window the line runs along, or one seen beyond the cut: a frame inset in the hole and
 *   a leaf (a handle on a door) or glass (two glints on a window), never an empty inner box.
 *
 * Sizes are in pixels, as the section's other marks are. Pure: no DOM.
 */
import type { SectionFaceOpening, SectionOpening, Vec2 } from '@ongrid/floorplan/geometry'
import { pathOf } from '../canvas2d/viewport'
import type { Attrs, SvgNode } from './svgNode'
import { el } from './svgNode'
import { lengthText } from './look'

/** The frame's member and the glass gap, the sill's thickness and how far it projects, a leaf's thickness, a handle's radius, in pixels. */
const FRAME_PX = 3
const GLASS_GAP_PX = 2
const SILL_PX = 3
const SILL_REACH_PX = 7
const LEAF_PX = 3
const HANDLE_PX = 1.5
/** The least a mark may be across, in pixels, before only the hole itself is drawn. */
const LEAST_PX = 6

/** What the marks are drawn with: the look's inks and the metres a pixel is. */
export interface OpeningPens {
  readonly ink: string
  readonly paper: string
  readonly solid: string
  /** The line widths in metres: the heavy one the cut is outlined with, the light one beyond faces are. */
  readonly heavy: number
  readonly light: number
  readonly mpp: number
}

const n = lengthText
const rect = (x0: number, x1: number, y0: number, y1: number): Vec2[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
const line = (a: Vec2, b: Vec2): string => `M${a.x.toFixed(4)},${(-a.y).toFixed(4)}L${b.x.toFixed(4)},${(-b.y).toFixed(4)}`

const box = (part: string, ring: readonly Vec2[], fill: string, stroke: string, width: number): SvgNode =>
  el('path', { 'data-part': part, d: pathOf(ring), fill, stroke, 'stroke-width': n(width), 'stroke-linejoin': 'miter' })
const stroke = (part: string, d: string, ink: string, width: number): SvgNode => el('path', { 'data-part': part, d, fill: 'none', stroke: ink, 'stroke-width': n(width) })

/** A door or window seen straight on, in the hole `[from, to] x [sill, head]`: a frame inset, then a leaf with its handle or the glass with its glints. */
export function leafNodes(o: Pick<SectionFaceOpening, 'type' | 'from' | 'to' | 'sill' | 'head'>, pens: OpeningPens): SvgNode[] {
  if (o.type === 'opening') return []
  const f = FRAME_PX * pens.mpp
  const w = o.to - o.from
  const h = o.head - o.sill
  if (w < LEAST_PX * pens.mpp || h < LEAST_PX * pens.mpp) return []
  const inner = rect(o.from + f, o.to - f, o.sill + (o.type === 'door' ? 0 : f), o.head - f)
  const nodes: SvgNode[] = [box('section-opening-frame', inner, pens.paper, pens.ink, pens.light)]
  if (o.type === 'door') {
    // The handle on the side the leaf would be lifted from, at the height a hand holds it.
    const at = { x: o.to - f - 2.5 * f, y: o.sill + h * 0.45 }
    nodes.push(el('circle', { 'data-part': 'section-opening-handle', cx: n(at.x), cy: n(-at.y), r: n(HANDLE_PX * pens.mpp), fill: pens.ink }))
  } else {
    const g = (x: number, y: number, k: number): string => line({ x, y }, { x: x + k * 0.25 * Math.min(w, h), y: y + k * 0.25 * Math.min(w, h) })
    nodes.push(stroke('section-opening-glint', g(o.from + 2 * f, o.sill + 2 * f, 1) + g(o.from + 3.5 * f, o.sill + 2 * f, 1), pens.ink, pens.light))
  }
  return nodes
}

/** The doors and windows seen in a face beyond the cut, drawn right after the face so later faces hide them. */
export function faceOpeningNodes(openings: readonly SectionFaceOpening[], pens: OpeningPens): SvgNode[] {
  return openings.flatMap((o) => {
    const nodes = leafNodes(o, pens)
    return nodes.length === 0 ? [] : [el('g', { 'data-part': 'section-opening-beyond', 'data-id': o.id, 'data-type': o.type }, nodes)]
  })
}

/** One cut opening: across its wall as a section of its parts, along it as the opening seen straight on. */
function cutOpening(o: SectionOpening, pens: OpeningPens): SvgNode[] {
  const attrs: Attrs = { 'data-part': 'section-opening', 'data-id': o.id, 'data-type': o.type, 'data-floor': o.floor, 'data-view': o.along === true ? 'along' : 'across' }
  if (o.along === true) {
    const hole = box('section-opening-edge', rect(o.from, o.to, o.sill, o.head), 'none', pens.ink, pens.heavy)
    return [el('g', attrs, [hole, ...leafNodes(o, pens)])]
  }
  const m = (o.from + o.to) / 2
  const f = FRAME_PX * pens.mpp
  const head = stroke('section-opening-head', line({ x: o.from, y: o.head }, { x: o.to, y: o.head }), pens.ink, pens.heavy)
  if (o.type === 'opening') return [el('g', attrs, [head])]
  const nodes: SvgNode[] = []
  const depth = Math.min(o.to - o.from, 3 * f)
  const [x0, x1] = [m - depth / 2, m + depth / 2]
  if (o.type === 'window') {
    // The sill: a board over the wall's top, past the outside face when the wall has one here.
    const reach = SILL_REACH_PX * pens.mpp
    const board = rect(o.outside === 'left' ? o.from - reach : o.from, o.outside === 'right' ? o.to + reach : o.to, o.sill - SILL_PX * pens.mpp, o.sill)
    nodes.push(box('section-opening-sill', board, pens.solid, pens.ink, pens.heavy))
    const gap = Math.min(GLASS_GAP_PX * pens.mpp, depth)
    for (const x of [m - gap / 2, m + gap / 2]) nodes.push(stroke('section-opening-glass', line({ x, y: o.sill }, { x, y: o.head }), pens.ink, pens.light))
    nodes.push(box('section-opening-frame', rect(x0, x1, o.sill, o.sill + f), pens.paper, pens.ink, pens.heavy))
  } else {
    const leaf = Math.min(LEAF_PX * pens.mpp, o.to - o.from)
    nodes.push(box('section-opening-leaf', rect(m - leaf / 2, m + leaf / 2, o.sill, o.head - f), pens.paper, pens.ink, pens.heavy))
  }
  nodes.push(box('section-opening-frame', rect(x0, x1, o.head - f, o.head), pens.paper, pens.ink, pens.heavy), head)
  return [el('g', attrs, nodes)]
}

/** Every cut opening, over the cut. */
export function cutOpeningNodes(openings: readonly SectionOpening[], pens: OpeningPens): SvgNode[] {
  const nodes = openings.flatMap((o) => cutOpening(o, pens))
  return nodes.length === 0 ? [] : [el('g', { 'data-part': 'section-opening-group' }, nodes)]
}
