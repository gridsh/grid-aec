/**
 * SHT-60: a guard as a section or a facade draws it, from the rectangle the core gives
 * (`sectionGuards`, `facadeGuards`), by its kind:
 *
 * - `solid`: a low wall: filled, as a cut wall where it is cut, as paper where it is seen;
 * - `glass`: a pane in a frame: paper inside its outline, a line along its long way;
 * - `rail`: a top rail on posts: the top line and a post at each end; where it is cut, one post.
 *
 * Nothing is worked out here but where a rectangle's sides are. Heights run up the page, so `y`
 * is written negated, as both pictures write it.
 */
import type { GuardKind } from '@ongrid/floorplan/types/floorplan'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'

/** A guard's rectangle in the picture's own coordinates: `x0` to `x1` across, `bottom` to `top` up. */
export interface GuardRect {
  readonly id: string
  readonly kind: GuardKind
  readonly stated: boolean
  readonly cut: boolean
  readonly x0: number
  readonly x1: number
  readonly bottom: number
  readonly top: number
}

export interface GuardPen {
  /** The line colour. */
  readonly ink: string
  readonly paper: string
  /** What a cut solid guard is filled with: the cut walls' fill. */
  readonly cutFill: string
  /** The line width, as written. */
  readonly width: string
  /** Writes a length in metres. */
  readonly text: (metres: number) => string
}

/** The nodes of each guard, `part` naming them (`section-guard`, `facade-guard`). */
export function guardNodes(part: string, guards: readonly GuardRect[], pen: GuardPen): SvgNode[] {
  const t = pen.text
  const line = (x1: number, y1: number, x2: number, y2: number): string => `M${t(x1)},${t(-y1)}L${t(x2)},${t(-y2)}`
  return guards.map((g, i) => {
    const box = `M${t(g.x0)},${t(-g.bottom)}L${t(g.x1)},${t(-g.bottom)}L${t(g.x1)},${t(-g.top)}L${t(g.x0)},${t(-g.top)}Z`
    const middle = (g.x0 + g.x1) / 2
    const shapes: SvgNode[] =
      g.kind === 'solid'
        ? [el('path', { 'data-part': `${part}-body`, d: box, fill: g.cut ? pen.cutFill : pen.paper, stroke: pen.ink, 'stroke-width': pen.width, 'stroke-linejoin': 'miter' })]
        : g.kind === 'glass'
          ? [
              el('path', { 'data-part': `${part}-frame`, d: box, fill: pen.paper, stroke: pen.ink, 'stroke-width': pen.width, 'stroke-linejoin': 'miter' }),
              el('path', { 'data-part': `${part}-glass`, d: g.cut ? line(middle, g.bottom, middle, g.top) : line(g.x0, (g.bottom + g.top) / 2, g.x1, (g.bottom + g.top) / 2), fill: 'none', stroke: pen.ink, 'stroke-width': pen.width })
            ]
          : [
              el('path', {
                'data-part': `${part}-rail`,
                d: g.cut ? line(middle, g.bottom, middle, g.top) + line(g.x0, g.top, g.x1, g.top) : line(g.x0, g.top, g.x1, g.top) + line(g.x0, g.bottom, g.x0, g.top) + line(g.x1, g.bottom, g.x1, g.top),
                fill: 'none',
                stroke: pen.ink,
                'stroke-width': pen.width,
                'stroke-linecap': 'square'
              })
            ]
    return el('g', { 'data-part': part, 'data-id': g.id, 'data-kind': g.kind, 'data-stated': String(g.stated), 'data-cut': String(g.cut) }, shapes, `${part}-${i}`)
  })
}
