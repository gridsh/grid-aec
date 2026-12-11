/**
 * SHT-44: what a section cuts round the building and under it, as a picture. The core works it
 * out (`sectionContext`); this paints it, in two layers:
 *
 * - under the cut, over the earth: each neighbour the line crosses, a mass in paper with a light tint and the
 *   light line of what lies beyond, its name at its top, so it reads as context and never as the
 *   building; under it its stated footing, dashed as what is hidden is, with its level;
 * - over the cut: the underpinning under a wall, a part of its own in the walls' tone under its
 *   own outline, so it never reads as the wall carried on; and up the middle of each party wall
 *   cut, the line it is shared on, in the plan's boundary line. SHT-76: in a paper look that
 *   drafts its cut, the underpinning is paper hatched as concrete, never a tone.
 *
 * Pure: no DOM, no React.
 */
import type { PlanSection, Vec2 } from '@ongrid/floorplan/geometry'
import { levelText } from '@ongrid/floorplan/geometry'
import { pathOf } from '../canvas2d/viewport'
import { TEXT_PX, lengthText, type LineMetres, type Look } from './look'
import type { SvgNode } from './svgNode'
import { el } from './svgNode'
import { drawingText, type DrawingWords } from './words'
import { CUT_HATCHES, hatchedPiece, type CutDrafting } from './sectionCut'
import type { Display } from '@ongrid/floorplan/types/units'

/** How opaque a neighbour's tint is: lighter than an assumed part's, so the building's cut leads. */
const NEIGHBOUR_TINT = 0.12

const n = (value: number): string => lengthText(value)
const lineOf = (a: Vec2, b: Vec2): string => `M${a.x.toFixed(4)},${(-a.y).toFixed(4)}L${b.x.toFixed(4)},${(-b.y).toFixed(4)}`

function words(at: Vec2, text: string, mpp: number, attrs: Record<string, string | number>, dy: number): SvgNode {
  return el('g', { transform: `translate(${n(at.x)} ${n(-at.y)}) scale(${n(mpp)})` }, [el('text', { y: n(dy), ...attrs }, [text])])
}

/** The two layers of a section's context: `under` goes before the cut, `over` after it. */
export function sectionContextNodes(section: PlanSection, look: Look, lines: LineMetres, mpp: number, tongue: DrawingWords, units: Display, drafting: CutDrafting | null = null): { readonly under: SvgNode[]; readonly over: SvgNode[] } {
  const context = section.context
  if (context === undefined) return { under: [], over: [] }
  const ink = look.lines.unit === 'mm' ? look.ink : look.colors.dimension
  const text = { 'text-anchor': 'middle', fill: look.colors.labelSoft, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension }
  const under: SvgNode[] = []
  if (context.neighbours.length > 0) {
    const hidden = lines.dash('above').map(n).join(' ')
    under.push(
      el(
        'g',
        { 'data-part': 'section-neighbour-group' },
        context.neighbours.map((neighbour, i) =>
          el('g', { 'data-part': 'section-neighbour', 'data-id': neighbour.id }, [
            // Paper first, so the earth's hatch stops at a basement next door, then the tint.
            el('path', { 'data-part': 'section-neighbour-paper', d: pathOf(neighbour.ring), fill: look.colors.paper, stroke: 'none' }),
            el('path', { 'data-part': 'section-neighbour-mass', d: pathOf(neighbour.ring), fill: look.colors.dimension, 'fill-opacity': NEIGHBOUR_TINT, stroke: ink, 'stroke-width': n(lines.width('elevationBack')), 'stroke-linejoin': 'round' }),
            ...(neighbour.footing === null
              ? []
              : [
                  el('path', { 'data-part': 'section-footing', d: pathOf(neighbour.footing.ring), fill: 'none', stroke: ink, 'stroke-width': n(lines.width('elevationBack')), 'stroke-dasharray': hidden }),
                  words({ x: (neighbour.from + neighbour.to) / 2, y: neighbour.footing.level }, drawingText(tongue, 'drawing.section.footing', { level: levelText(neighbour.footing.level, units) }), mpp, text, -3),
                ]),
            words({ x: (neighbour.from + neighbour.to) / 2, y: neighbour.top }, neighbour.name, mpp, text, TEXT_PX.dimension + 3),
          ], `neighbour:${i}`)
        )
      )
    )
  }
  const over: SvgNode[] = []
  if (context.underpinning.length > 0) {
    const outline = look.wallOutline ?? look.ink
    const drawn = (part: (typeof context.underpinning)[number]): SvgNode => {
      const own = el('path', { 'data-part': 'section-underpinning', 'data-id': part.wall, d: pathOf(part.ring), fill: drafting === null ? look.colors.wall : 'none', stroke: outline, 'stroke-width': n(lines.width('wallOutline')), 'stroke-linejoin': 'miter' })
      return drafting === null ? own : el('g', { 'data-part': 'section-underpinning-drafted', 'data-id': part.wall }, [hatchedPiece({}, [part.ring], CUT_HATCHES.concrete, drafting, look), own])
    }
    over.push(el('g', { 'data-part': 'section-underpinning-group' }, context.underpinning.map(drawn)))
  }
  if (context.shared.length > 0) {
    const boundary = lines.dash('boundary').map(n).join(' ')
    const paper = look.colors.paper
    over.push(el('g', { 'data-part': 'section-shared-group' }, context.shared.map((s) => el('path', { 'data-part': 'section-shared', 'data-id': s.wall, d: lineOf({ x: s.x, y: s.bottom }, { x: s.x, y: s.top }), fill: 'none', stroke: paper, 'stroke-width': n(lines.width('mark')), 'stroke-dasharray': boundary }))))
  }
  return { under, over }
}
