/**
 * SHT-47: the structural grid in a section or an elevation. Each grid line the drawing meets
 * (`gridMarks` of the core's section or facade) stands as a chain line the whole height of the
 * drawing, with its name in a circle above the top of the building, as the plan names it. The
 * chains go under what the drawing draws, so the building's faces hide them where they stand.
 *
 * Pure: no DOM. Lengths in metres with y up, as the drawings are; the bubbles in pixels.
 */
import type { GridMark } from '@ongrid/floorplan/geometry'
import { GRID_BUBBLE_PX, TEXT_PX, lengthText, lineMetres, type Look } from './look'
import { el, type SvgNode } from './svgNode'

/** The gap between the top of the drawing and the bubbles, in pixels. */
const GAP_PX = 6

/** How much room the bubbles need above the top of what is drawn, in pixels: none when there are no marks, a second row when there are several. */
export const gridHeadroomPx = (marks: readonly GridMark[] | undefined): number => (marks === undefined || marks.length === 0 ? 0 : (marks.length > 1 ? 4 : 2) * GRID_BUBBLE_PX + 2 * GAP_PX)

/**
 * The nodes of the marks: each chain from `bottom` up to its bubble over `top`, in the drawing's
 * metres (y up), at `metresPerPixel`. A bubble that would overlap the one before is stood one
 * step higher, so every name stays readable.
 */
export function gridMarkNodes(marks: readonly GridMark[] | undefined, bottom: number, top: number, metresPerPixel: number, look: Look, paperScale?: number): SvgNode[] {
  if (marks === undefined || marks.length === 0) return []
  const lines = lineMetres(look, metresPerPixel, paperScale)
  const r = GRID_BUBBLE_PX * metresPerPixel
  const step = 2 * r + metresPerPixel * 2
  const dash = lines.dash('chain').map(lengthText).join(' ')
  const nodes: SvgNode[] = []
  let last = -Infinity
  let row = 0
  marks.forEach((mark, i) => {
    row = mark.at - last < 2 * r + metresPerPixel * 2 ? row + 1 : 0
    last = mark.at
    const y = top + metresPerPixel * GAP_PX + r + (row % 2) * step
    nodes.push(
      el('g', { 'data-part': 'grid-mark', 'data-grid': mark.grid, 'data-line': mark.name, 'pointer-events': 'none', 'aria-hidden': 'true' }, [
        el('path', { 'data-part': 'grid-line', d: `M${lengthText(mark.at)},${lengthText(-bottom)}L${lengthText(mark.at)},${lengthText(-(y - r))}`, fill: 'none', stroke: look.colors.dimension, 'stroke-width': lengthText(lines.width('grid')), ...(dash === '' ? {} : { 'stroke-dasharray': dash }) }),
        el('circle', { 'data-part': 'grid-bubble', cx: lengthText(mark.at), cy: lengthText(-y), r: lengthText(r), fill: look.colors.paper, stroke: look.colors.dimension, 'stroke-width': lengthText(lines.width('grid')) }),
        el('g', { transform: `translate(${lengthText(mark.at)} ${lengthText(-y)}) scale(${lengthText(metresPerPixel)})` }, [
          el('text', { 'data-part': 'grid-name', dy: '0.35em', 'text-anchor': 'middle', fill: look.colors.dimensionText, 'font-family': look.colors.font, 'font-size': TEXT_PX.gridName }, [mark.name])
        ])
      ], `gridmark-${i}`)
    )
  })
  return nodes
}

/** The share of an elevation's width its frame leaves above the building for each row of bubbles (its frame is in metres, not pixels). */
const ROW_SHARE = 0.04

/** The room above an elevation `span` metres wide for its bubbles, in metres. */
export const gridHeadroomMetres = (marks: readonly GridMark[] | undefined, span: number): number => (marks === undefined || marks.length === 0 ? 0 : span * ROW_SHARE * (marks.length > 1 ? 2 : 1))
