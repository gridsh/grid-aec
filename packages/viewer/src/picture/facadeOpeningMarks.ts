/**
 * SHT-39: how each door and window opens, drawn on a facade over its parts: dashed hinge
 * triangles on casements and leaves, a dashed zigzag on a folding door, arrows on sliding panels
 * and a pocket door, an upward arrow on a roller or garage door. The core works out every line
 * (`FacadeOpening.marks`); this only draws them.
 *
 * SHT-80: and, asked for, each door's and window's tag under it, as the schedules list it: a
 * door's in a box, a window's in a six-sided frame, on paper, so the two read apart.
 */
import type { FacadeOpening } from '@ongrid/floorplan/geometry'
import { estimateTextWidth } from '../canvas2d/labelPlacement'
import { TEXT_PX, lengthText, type Look } from './look'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** The marks of one opening as SVG, in the facade's picture (`z` runs down the page). */
export function openingMarkNodes(opening: FacadeOpening, ink: string, strokeWidth: string, dash: readonly number[]): SvgNode[] {
  return (opening.marks ?? []).map((mark) => {
    const dashed = mark.kind === 'hinge' || mark.kind === 'fold'
    return el('path', {
      'data-part': 'facade-opening-mark',
      'data-id': opening.id,
      'data-kind': mark.kind,
      d: mark.paths.map((path) => `M${path.map(([u, z]) => `${lengthText(u)},${lengthText(-z)}`).join('L')}`).join(''),
      fill: 'none',
      stroke: ink,
      'stroke-width': strokeWidth,
      ...(dashed && dash.length > 0 ? { 'stroke-dasharray': dash.map(lengthText).join(' ') } : {})
    })
  })
}

/** SHT-80: how far under the opening's foot its tag's frame stands, and the frame's room round the words, in pixels. */
const TAG_GAP_PX = 3
const TAG_PAD_PX = 3

/**
 * SHT-80: one opening's tag under its foot, centred on it, in pixels so it reads the same at any
 * scale; nothing when it has no tag. `mpp` is metres a pixel, `pen` the frame's width in metres.
 */
export function openingTagNodes(opening: Pick<FacadeOpening, 'id' | 'type' | 'u0' | 'u1' | 'bottom'>, tag: string | undefined, mpp: number, look: Look, pen: string): SvgNode[] {
  if (tag === undefined || tag.trim() === '') return []
  const size = TEXT_PX.dimension
  const half = estimateTextWidth(tag, size) / 2 + TAG_PAD_PX
  const top = TAG_GAP_PX
  const bottom = top + size + 2 * TAG_PAD_PX
  const middle = (top + bottom) / 2
  const point = (rise: number): number => (bottom - top) / 2 + rise
  const frameAttrs = { fill: look.colors.paper, stroke: look.ink, 'stroke-width': lengthText(Number(pen) / mpp) }
  const corners: readonly (readonly [number, number])[] = [[-half, top], [half, top], [point(half), middle], [half, bottom], [-half, bottom], [-point(half), middle]]
  const frame = opening.type === 'door'
    ? el('rect', { 'data-part': 'facade-opening-tag-frame', x: lengthText(-half), y: lengthText(top), width: lengthText(2 * half), height: lengthText(bottom - top), ...frameAttrs })
    : el('polygon', { 'data-part': 'facade-opening-tag-frame', points: corners.map(([x, y]) => `${lengthText(x)},${lengthText(y)}`).join(' '), ...frameAttrs })
  return [el('g', { 'data-part': 'facade-opening-tag', 'data-id': opening.id, 'data-tag': tag, transform: `translate(${lengthText((opening.u0 + opening.u1) / 2)} ${lengthText(-opening.bottom)}) scale(${lengthText(mpp)})` }, [
    frame,
    el('text', { x: 0, y: lengthText(middle + size * 0.36), 'text-anchor': 'middle', fill: look.colors.dimensionText, 'font-family': look.colors.font, 'font-size': size }, [tag])
  ])]
}
