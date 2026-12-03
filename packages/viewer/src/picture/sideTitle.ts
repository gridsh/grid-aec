/**
 * VEW-92: an elevation's and a section's title as a planner writes it, and the band under a
 * drawing at a paper scale: its title and a scale bar.
 *
 * An elevation is named by the way its side faces by the plan's stated north ("North elevation"),
 * and as the front when the plan's front (C7, `front`) faces that side. With no north stated the
 * title says it is a side of the drawing, never a compass point it does not know. A section is
 * named by its letter. At a paper scale the title ends with it: "North (front) elevation 1:100".
 *
 * Nothing here works out a face: the facade's compass is the core's (`planFacade`), the front's
 * way is `planFacing`'s. Pure: no DOM.
 */
import { planFacing, withPatterns, type Facade, type FacadeSide, type FloorPlan, type Vec2 } from '@ongrid/floorplan/geometry'
import { num, said } from '@ongrid/floorplan/messages'
import type { PictureKey } from './faults'
import { TEXT_PX, lengthText, type Look } from './look'
import { roundLength } from './sitePlan'
import { el, type SvgNode } from './svgNode'
import { drawingText, type DrawingWords } from './words'

/** The way each side of the drawing lies from the building (C4: north is +Y, the drawing's top). */
const SIDE_WAY: Readonly<Record<FacadeSide, Vec2>> = { north: { x: 0, y: 1 }, east: { x: 1, y: 0 }, south: { x: 0, y: -1 }, west: { x: -1, y: 0 } }

/** The band's margin, its scale bar's height and pieces, in pixels; and how long the bar is on paper, in millimetres. */
const BAND_MARGIN_PX = 16
const BAR_PX = 6
const BAR_PIECES = 5
export const BAR_PAPER_MM = 50
/** The bar takes at most this share of the picture's width. */
const BAR_SHARE = 0.4

/** The scale as written on a drawing: `1:100`. */
export const scaleWords = (scale: number): string => `1:${scale}`

/** The side of the drawing the plan's front faces, or null when it names none or it faces nowhere. */
export function frontSide(plan: FloorPlan): FacadeSide | null {
  const facing = planFacing(withPatterns(plan))
  const front = facing.front
  if (front === null || 'missing' in front) return null
  const stretches = facing.walls.filter((w) => w.wall === front.wall)
  const stretch = stretches.reduce<(typeof stretches)[number] | null>((best, w) => (best === null || Math.abs(w.bearing - front.bearing) < Math.abs(best.bearing - front.bearing) ? w : best), null)
  if (stretch === null) return null
  const sides = Object.keys(SIDE_WAY) as FacadeSide[]
  const along = (side: FacadeSide): number => stretch.outward.x * SIDE_WAY[side].x + stretch.outward.y * SIDE_WAY[side].y
  return sides.reduce((best, side) => (along(side) > along(best) ? side : best), sides[0]!)
}

/** An elevation's title: by the way it faces and as the front, with its scale when it has one. */
export function elevationTitle(plan: FloorPlan, facade: Pick<Facade, 'side' | 'compass'>, words: DrawingWords, scale?: number): string {
  const front = frontSide(plan) === facade.side
  const title = facade.compass === null
    ? drawingText(words, front ? 'drawing.elevation.title.drawn.front' : 'drawing.elevation.title.drawn', { side: said(`drawing.facade.side.${facade.side}`) })
    : drawingText(words, front ? 'drawing.elevation.title.front' : 'drawing.elevation.title', { way: said(`drawing.elevation.way.${facade.compass.faces}`) })
  return scale === undefined ? title : drawingText(words, 'drawing.atScale', { title, scale: scaleWords(scale) })
}

/** A section's title: its letter, then its own title when it has one (SHT-34), with its scale when it has one. */
export function sectionTitle(label: string, words: DrawingWords, scale?: number, name?: string): string {
  const lettered = drawingText(words, 'drawing.section.name', { label })
  const title = name === undefined ? lettered : drawingText(words, 'drawing.section.named', { section: lettered, name })
  return scale === undefined ? title : drawingText(words, 'drawing.atScale', { title, scale: scaleWords(scale) })
}

/**
 * The scale bar at (`x`, `y`) in the band's pixels: about `BAR_PAPER_MM` on the paper, a round
 * length of metres, its pieces alternately ink and paper, 0 under its left and its length under
 * its right. `metresPerPixel` is the drawing's.
 */
export function scaleBarNodes(look: Look, x: number, y: number, metresPerPixel: number, scale: number, width: number, words: DrawingWords): { nodes: SvgNode[]; height: number; metres: number } {
  const metres = roundLength(Math.min((BAR_PAPER_MM * scale) / 1000, (width * BAR_SHARE) * metresPerPixel))
  const length = metres / metresPerPixel
  const piece = length / BAR_PIECES
  const n = lengthText
  const pieces = Array.from({ length: BAR_PIECES }, (_, i) =>
    el('rect', { x: n(x + i * piece), y: n(y), width: n(piece), height: BAR_PX, fill: i % 2 === 0 ? look.ink : look.colors.paper, stroke: look.ink, 'stroke-width': 1 }, [], `p${i}`))
  const baseline = y + BAR_PX + TEXT_PX.siteLabel + 3
  const text = (at: number, value: string, anchor: 'middle' | 'start', key: string): SvgNode =>
    el('text', { x: n(at), y: n(baseline), fill: look.colors.label, 'font-family': look.colors.font, 'font-size': TEXT_PX.siteLabel, 'text-anchor': anchor }, [value], key)
  const lengthWord = drawingText(words, 'sheet.scaleBar.metres', { length: num(String(metres)) })
  const nodes = [el('g', { 'data-part': 'scale-bar', 'data-metres': n(metres) }, [...pieces, text(x, '0', 'middle', 'zero'), text(x + length + 4, lengthWord, 'start', 'length')], 'scale-bar')]
  return { nodes, height: baseline - y, metres }
}

/** The band under a drawing at a paper scale: its title, then its scale bar, as a picture's key. */
export function scaleBand(look: Look, title: string, metresPerPixel: number, scale: number, width: number, words: DrawingWords): PictureKey {
  const titleY = BAND_MARGIN_PX + TEXT_PX.title
  const bar = scaleBarNodes(look, BAND_MARGIN_PX, titleY + 10, metresPerPixel, scale, width, words)
  return {
    height: Math.ceil(titleY + 10 + bar.height + BAND_MARGIN_PX),
    nodes: [
      el('text', { 'data-part': 'title', x: BAND_MARGIN_PX, y: lengthText(titleY), fill: look.colors.label, 'font-family': look.colors.font, 'font-size': TEXT_PX.title }, [title]),
      ...bar.nodes,
    ],
  }
}
