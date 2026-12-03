/**
 * ARE-131: the dimensions a test fit on the site plan carries: from the thing fitted to each edge
 * of the boundary and to each building, each a line with a tick at each end and its length written
 * at its middle on a box of paper. The core measures them (`siteFit`); this only draws them.
 *
 * Pure: no DOM, no React.
 */
import type { Vec2 } from '@ongrid/floorplan/geometry'
import { showLength, type Display } from '@ongrid/floorplan/types/units'
import { estimateTextWidth } from '../canvas2d/labelPlacement'
import type { Look } from './look'
import { TEXT_PX, lengthText } from './look'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** One dimension: its two ends, in plan metres. */
export interface SiteDimension {
  readonly from: Vec2
  readonly to: Vec2
}

/** A tick's half length and the paper round the figure, in pixels. */
const TICK_PX = 4
const PAD_PX = 2

const n = (value: number): string => lengthText(value)

/** The dimensions' nodes, in plan screen terms; `stroke` is the line's width in metres. */
export function siteDimensionNodes(dimensions: readonly SiteDimension[], look: Look, mpp: number, units: Display, stroke: number): SvgNode[] {
  return dimensions.flatMap((d, i): SvgNode[] => {
    const length = Math.hypot(d.to.x - d.from.x, d.to.y - d.from.y)
    if (!(length > 0)) return []
    const across = { x: (-(d.to.y - d.from.y) / length) * TICK_PX * mpp, y: ((d.to.x - d.from.x) / length) * TICK_PX * mpp }
    const tick = (p: Vec2): string => `M${n(p.x - across.x)},${n(-(p.y - across.y))}L${n(p.x + across.x)},${n(-(p.y + across.y))}`
    const words = showLength(length, units)
    const size = TEXT_PX.siteLabel
    const wide = estimateTextWidth(words, size) + 2 * PAD_PX
    const middle = { x: (d.from.x + d.to.x) / 2, y: (d.from.y + d.to.y) / 2 }
    const style = { stroke: look.colors.dimension, 'stroke-width': n(stroke), fill: 'none' }
    return [el('g', { 'data-part': 'site-fit-dimension', 'data-metres': n(length) }, [
      el('path', { d: `M${n(d.from.x)},${n(-d.from.y)}L${n(d.to.x)},${n(-d.to.y)}${tick(d.from)}${tick(d.to)}`, ...style }, [], 'line'),
      el('g', { transform: `translate(${n(middle.x)} ${n(-middle.y)}) scale(${n(mpp)})` }, [
        el('rect', { x: n(-wide / 2), y: n(-size / 2 - PAD_PX), width: n(wide), height: n(size + 2 * PAD_PX), fill: look.colors.paper, stroke: 'none' }, [], 'box'),
        el('text', { y: n(size / 2 - 2), 'font-family': look.colors.font, 'font-size': size, 'text-anchor': 'middle', fill: look.colors.dimension }, [words], 'figure'),
      ], 'words'),
    ], `fit-dimension:${i}`)]
  })
}
