/**
 * SHT-40: the work on an elevation or a section of a plan with phases (CNT-10), drawn in one state
 * of the building: before the work, its parts to be demolished dashed with no fill; after it, its
 * new parts toned. A key under the picture names the state and each phase it shows.
 *
 * Everything here works on a picture already laid out: the faces, openings and cut parts carry the
 * ids of the walls and openings they are (`data-wall`, `data-id`), so the phases restyle them by id
 * and nothing is worked out again. `facade.ts` and `section.ts` each call one function at the end
 * of their picture. A plan with no phases is given back as it is, with no key.
 *
 * Colours: a section's cut walls are filled as the plan fills each phase (the look's `phases`), so
 * a section reads as its plan does, and its new faces beyond the cut are edged heavier; an elevation's faces are paper, so its new work is toned
 * (`PHASE_COLOURS.new` on screen, a light grey on paper) and edged at the outline's weight. What is
 * to be demolished is dashed with the look's own dash, in the look's demolished colour.
 *
 * Pure: no DOM, no React.
 */
import type { Phase } from '@ongrid/floorplan/types/floorplan'
import { partPhases, planHasPhases, type FloorPlan, type PlanSection, type PlanState } from '@ongrid/floorplan/geometry'
import type { MessageKey } from '@ongrid/floorplan/messages'
import { pathOf } from '../canvas2d/viewport'
import type { PictureKey } from './faults'
import { lengthText, lineMetres, type Look } from './look'
import { PHASE_COLOURS } from './phaseColour'
import { el, type Attrs, type SvgChild, type SvgNode } from './svgNode'
import { drawingText, type DrawingWords } from './words'
import { stackBands, writingBand, type KeyEntry } from './writing'

/** An elevation's new work on paper: a light grey, so the black edges still read over it. */
const NEW_ON_PAPER = '#d4d4d4'

/** The state a side drawing is drawn in, and the phase of each wall and opening by id. */
export interface PhaseSide {
  readonly state: PlanState
  readonly phases: ReadonlyMap<string, Phase>
}

/** The plan's phases for a drawing in `state`; null for a plan with no phases, which is drawn as it always was. */
export function phaseSideOf(plan: FloorPlan, state: PlanState = 'after'): PhaseSide | null {
  return planHasPhases(plan) ? { state, phases: partPhases(plan) } : null
}

/** What the drawing marks in its state: the demolished before the work, the new after it. */
const markedIn = (state: PlanState): Phase => (state === 'before' ? 'demolished' : 'new')

/** How the work is painted on this look and zoom. */
interface Paint {
  readonly dash: string
  readonly dashWidth: string
  readonly demolished: string
  readonly tone: string
  readonly heavy: string
  readonly paper: string
}

function paintOf(look: Look, metresPerPixel: number, paperScale: number | undefined): Paint {
  const lines = lineMetres(look, metresPerPixel, paperScale)
  return {
    dash: lines.dash('demolished').map(lengthText).join(' '),
    dashWidth: lengthText(lines.width('demolished')),
    demolished: look.phases.demolished,
    tone: look.lines.unit === 'mm' ? NEW_ON_PAPER : PHASE_COLOURS.new,
    heavy: lengthText(lines.width('elevationOutline')),
    paper: look.colors.paper,
  }
}

const restyle = (node: SvgNode, attrs: Attrs): SvgNode => ({ ...node, attrs: { ...node.attrs, ...attrs } })

/** A part to be demolished: dashed, with no fill but the paper's, so what it covers reads as going. */
function dashed(node: SvgNode, paint: Paint): SvgNode {
  const own: Attrs = node.attrs['stroke'] === undefined || node.attrs['stroke'] === 'none' ? {} : { stroke: paint.demolished, 'stroke-dasharray': paint.dash }
  const fill: Attrs = node.attrs['fill'] === undefined || node.attrs['fill'] === 'none' ? {} : { fill: paint.paper }
  return { ...node, attrs: { ...node.attrs, ...own, ...fill, 'data-phase': 'demolished' }, children: node.children.map((child) => (typeof child === 'string' || child.tag === 'text' ? child : dashed(child, paint))) }
}

/** The parts of an opening in new work that are its own, toned: a door's leaf, a window's frame, sill and head. */
const TONED_OPENING_PARTS = new Set(['facade-window-frame', 'facade-window-sill', 'facade-window-head'])

function tonedOpening(node: SvgNode, paint: Paint): SvgNode {
  const part = node.attrs['data-part']
  const door = part === 'facade-opening' && node.attrs['data-type'] === 'door'
  const own = door || (typeof part === 'string' && TONED_OPENING_PARTS.has(part)) ? { fill: paint.tone } : {}
  return { ...node, attrs: { ...node.attrs, ...own }, children: node.children.map((child) => (typeof child === 'string' ? child : tonedOpening(child, paint))) }
}

/** A face's own outline: the path in its group with no part of its own. */
const isFacePath = (child: SvgChild): child is SvgNode => typeof child !== 'string' && child.tag === 'path' && child.attrs['data-part'] === undefined

/** SHT-40: an elevation's nodes with the work of its state marked, and the phases it shows. */
function phasedFacadeNodes(nodes: readonly SvgNode[], side: PhaseSide, paint: Paint, shown: Set<Phase>): SvgNode[] {
  const marked = markedIn(side.state)
  const phaseOf = (id: unknown): Phase | undefined => (typeof id === 'string' ? side.phases.get(id) : undefined)
  const walk = (node: SvgNode): SvgNode => {
    if (node.attrs['data-part'] === 'facade-face') {
      const phase = phaseOf(node.attrs['data-wall'])
      if (phase !== undefined) shown.add(phase)
      if (phase === marked && marked === 'demolished') return dashed(node, paint)
      if (phase === marked) {
        return { ...node, attrs: { ...node.attrs, 'data-phase': 'new' }, children: node.children.map((child) => (isFacePath(child) ? restyle(child, { fill: paint.tone, 'stroke-width': paint.heavy }) : typeof child === 'string' ? child : walk(child))) }
      }
    }
    const opening = node.attrs['data-part'] === 'facade-opening' || node.attrs['data-part'] === 'facade-window' ? phaseOf(node.attrs['data-id']) : undefined
    if (opening !== undefined) shown.add(opening)
    if (opening === marked) return marked === 'demolished' ? dashed(node, paint) : restyle(tonedOpening(node, paint), { 'data-phase': 'new' })
    return node.children.length === 0 ? node : { ...node, children: node.children.map((child) => (typeof child === 'string' ? child : walk(child))) }
  }
  return nodes.map(walk)
}

/**
 * SHT-40: a section's nodes with the work of its state marked: the cut walls of each phase over the
 * joined cut, filled as the plan fills them, and the faces beyond of the marked phase restyled.
 */
function phasedSectionNodes(nodes: readonly SvgNode[], section: PlanSection, side: PhaseSide, look: Look, paint: Paint, shown: Set<Phase>): SvgNode[] {
  const marked = markedIn(side.state)
  const glass = new Set(section.glass)
  const cut = [...section.parts.filter((part) => part.kind === 'wall'), ...section.glass]
  const over: SvgNode[] = []
  for (const part of cut) {
    const phase = side.phases.get(part.id)
    if (phase === undefined) continue
    shown.add(phase)
    const d = part.rings.map((ring) => pathOf(ring)).join('')
    if (phase === 'demolished') {
      over.push(el('path', { 'data-part': 'section-phase', 'data-phase': phase, 'data-id': part.id, d, fill: paint.paper, stroke: paint.demolished, 'stroke-width': paint.dashWidth, 'stroke-dasharray': paint.dash }))
      continue
    }
    // A glazed wall keeps its glass in a frame; only a solid cut wall takes its phase's fill.
    const fill = glass.has(part) ? null : phase === 'new' ? look.phases.new : look.phases.existing
    if (fill !== null) over.push(el('path', { 'data-part': 'section-phase', 'data-phase': phase, 'data-id': part.id, d, fill }))
  }
  const beyond = (node: SvgNode): SvgNode => {
    if (node.attrs['data-part'] !== 'section-beyond') return node.children.length === 0 ? node : { ...node, children: node.children.map((child) => (typeof child === 'string' ? child : beyond(child))) }
    const phase = typeof node.attrs['data-id'] === 'string' && node.attrs['data-kind'] === 'wall' ? side.phases.get(node.attrs['data-id']) : undefined
    if (phase !== undefined) shown.add(phase)
    if (phase !== marked) return node
    // New work beyond the cut is drawn heavier; its fill stays the paper, as the key's new fill is the cut's.
    return marked === 'demolished' ? dashed(node, paint) : restyle(node, { 'stroke-width': paint.heavy, 'data-phase': 'new' })
  }
  const out = nodes.map(beyond)
  if (over.length === 0) return out
  const at = out.findIndex((node) => node.attrs['data-part'] === 'section-cut-group')
  const group = el('g', { 'data-part': 'section-phases' }, over)
  return at < 0 ? [...out, group] : [...out.slice(0, at + 1), group, ...out.slice(at + 1)]
}

/** The key's entries for the phases a drawing shows, in the order the work reads: existing, then demolished or new. */
function keyOf(side: PhaseSide, shown: ReadonlySet<Phase>, existing: string, paint: Paint, words: DrawingWords): KeyEntry[] {
  const say = (key: MessageKey): string => drawingText(words, key)
  const marked = markedIn(side.state)
  return [
    ...(shown.has('existing') ? [{ swatch: 'fill' as const, color: existing, words: say('drawing.key.existing') }] : []),
    ...(shown.has(marked) ? [marked === 'demolished' ? { swatch: 'dash' as const, color: paint.demolished, words: say('drawing.key.demolished') } : { swatch: 'fill' as const, color: paint.tone, words: say('drawing.key.newWork') }] : []),
  ]
}

/** What an elevation or a section draws, to mark its work: its nodes, the band under it, and how wide it is. */
export interface PhaseSideDrawing {
  readonly nodes: readonly SvgNode[]
  readonly key: PictureKey | null
  readonly look: Look
  readonly metresPerPixel: number
  readonly paperScale?: number | undefined
  readonly width: number
  readonly words: DrawingWords
}

/** SHT-40: an elevation with the work of its state marked, and its key under any band it has. Unchanged with no phases. */
export function withFacadePhases<D extends PhaseSideDrawing>(drawing: D, side: PhaseSide | null): Pick<D, 'nodes' | 'key'> {
  if (side === null) return drawing
  const paint = paintOf(drawing.look, drawing.metresPerPixel, drawing.paperScale)
  const shown = new Set<Phase>()
  const nodes = phasedFacadeNodes(drawing.nodes, side, paint, shown)
  const band = writingBand(drawingText(drawing.words, `drawing.phase.${side.state}`), keyOf(side, shown, drawing.look.colors.room, paint, drawing.words), drawing.width, drawing.look.colors, drawing.words)
  return { nodes, key: stackBands(drawing.key, band) }
}

/** SHT-40: a section with the work of its state marked, and its key under its own band. Unchanged with no phases. */
export function withSectionPhases<D extends PhaseSideDrawing>(drawing: D, section: PlanSection, side: PhaseSide | null): Pick<D, 'nodes' | 'key'> {
  if (side === null) return drawing
  const paint = paintOf(drawing.look, drawing.metresPerPixel, drawing.paperScale)
  const shown = new Set<Phase>()
  const nodes = phasedSectionNodes(drawing.nodes, section, side, drawing.look, paint, shown)
  const existing = drawing.look.phases.existing ?? drawing.look.colors.wall
  // A section's new cut walls are filled as the plan fills them; its key shows that fill.
  const sectionPaint = { ...paint, tone: drawing.look.phases.new ?? drawing.look.colors.wall }
  const band = writingBand(drawingText(drawing.words, `drawing.phase.${side.state}`), keyOf(side, shown, existing, sectionPaint, drawing.words), drawing.width, drawing.look.colors, drawing.words)
  return { nodes, key: stackBands(drawing.key, band) }
}
