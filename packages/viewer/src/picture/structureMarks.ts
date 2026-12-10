/**
 * SHT-73: the structure on a plan, as an architect draws it for the engineer (C25 reopened):
 * the foundations' outline dashed, each load-bearing wall's cut hatched apart from the
 * partitions, each beam overhead as two dashed lines its width apart, and on each slab panel an
 * arrow along the way it spans, a head at each end. The columns and the structural grid are the
 * scene's own, as before.
 *
 * Drawn over the walls and columns and under the openings, so a doorway breaks a hatch as it
 * breaks the wall. The geometry is `drawing.structure` (`geometry/structure.ts`); nothing here
 * works any out. No figure and no word is written: a size, a load or a calculation is the
 * engineer's, never the drawing's.
 *
 * Pure: no DOM.
 */
import type { PlanDrawing, Vec2 } from '@ongrid/floorplan/geometry'
import { hatchLines } from '@ongrid/floorplan/geometry'
import { pathOf } from '../canvas2d/viewport'
import { lengthText } from './look'
import type { Paints } from './scene'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** A load-bearing wall's hatch, how far apart its lines are on screen when the look gives no hatch spacing. */
export const LOAD_BEARING_HATCH_PX = 6

/** The hatch's angle, in degrees counter-clockwise from the plan's x. */
const HATCH_ANGLE = 45

const line = (points: readonly Vec2[]): string => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${lengthText(p.x)},${lengthText(-p.y)}`).join('')

/**
 * The structure's elements for one floor's drawing, or none when it draws no structure. `spacing`
 * is the hatch's spacing in plan metres (0 for the look's none, then `LOAD_BEARING_HATCH_PX`).
 */
export function structureMarkNodes(drawing: PlanDrawing, paint: Paints, metresPerPixel: number, spacing: number): SvgNode[] {
  const structure = drawing.structure
  if (structure === undefined) return []
  const out: SvgNode[] = []
  for (const foundation of structure.foundations) {
    out.push(el('path', { 'data-part': 'foundation', 'data-id': foundation.id, d: pathOf(foundation.outline), ...paint.above }, [], `foundation:${foundation.id}`))
  }
  const gap = spacing > 0 ? spacing : LOAD_BEARING_HATCH_PX * metresPerPixel
  const bearing = new Set(structure.loadBearing)
  for (const wall of drawing.walls) {
    if (!bearing.has(wall.id) || wall.phase === 'demolished' || wall.virtual || wall.railing || wall.low) continue
    const lines = wall.slices.flatMap((slice) => hatchLines(slice, gap, (HATCH_ANGLE * Math.PI) / 180))
    if (lines.length === 0) continue
    const d = lines.map(([a, b]) => line([a, b])).join('')
    out.push(el('path', { 'data-part': 'load-bearing', 'data-wall': wall.id, d, ...paint.wallHatch }, [], `load-bearing:${wall.id}`))
  }
  for (const beam of structure.beams) {
    out.push(
      el(
        'g',
        { 'data-part': 'beam', 'data-id': beam.id, 'data-grid': beam.grid ?? undefined },
        beam.sides.map((side, i) => el('path', { 'data-part': 'beam-side', d: line(side), ...paint.above }, [], String(i))),
        `beam:${beam.id}`
      )
    )
  }
  for (const [index, span] of structure.spans.entries()) {
    out.push(
      el(
        'g',
        { 'data-part': 'slab-span', 'data-id': span.id, 'data-room': span.room ?? undefined },
        [
          el('path', { 'data-part': 'span-line', d: line([span.arrow.from, span.arrow.to]), ...paint.stair }, [], 'line'),
          ...span.heads.map((head, i) => el('path', { 'data-part': 'span-head', d: pathOf(head), ...paint.stairArrow }, [], `head${i}`)),
        ],
        `span:${span.id}:${index}`
      )
    )
  }
  return out.length === 0 ? [] : [el('g', { 'data-part': 'structure', 'pointer-events': 'none', 'aria-hidden': 'true' }, out, 'structure')]
}
