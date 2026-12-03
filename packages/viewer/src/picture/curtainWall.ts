/**
 * SHT-30: a glazed wall's face on a facade, drawn as a curtain wall: its upright members
 * (mullions) and cross members (transoms) at the spacing the core worked out for the face
 * (`FacadeFace.curtain`); the face itself is filled with the glass tone by `facade.ts`.
 * Pure: no DOM, no React.
 */
import { curtainGrid, type FacadeFace } from '@ongrid/floorplan/geometry'
import { lengthText } from './look'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** The members of a face drawn as a curtain wall, or nothing for any other face. */
export function curtainWallNodes(face: FacadeFace, ink: string, strokeWidth: string): SvgNode[] {
  if (face.curtain === undefined || face.kind !== 'wall') return []
  const grid = curtainGrid(face, face.curtain)
  const line = (part: string, x1: number, y1: number, x2: number, y2: number): SvgNode =>
    el('line', { 'data-part': part, x1: lengthText(x1), y1: lengthText(-y1), x2: lengthText(x2), y2: lengthText(-y2), stroke: ink, 'stroke-width': strokeWidth })
  return [
    ...grid.mullions.map((m) => line('facade-mullion', m.at, m.from, m.at, m.to)),
    ...grid.transoms.map((t) => line('facade-transom', t.from, t.at, t.to, t.at))
  ]
}
