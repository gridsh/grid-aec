/**
 * SHT-39: how each door and window opens, drawn on a facade over its parts: dashed hinge
 * triangles on casements and leaves, a dashed zigzag on a folding door, arrows on sliding panels
 * and a pocket door, an upward arrow on a roller or garage door. The core works out every line
 * (`FacadeOpening.marks`); this only draws them.
 */
import type { FacadeOpening } from '@ongrid/floorplan/geometry'
import { lengthText } from './look'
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
