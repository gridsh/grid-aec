/**
 * SHT-79: drawing parts: Grid's drawings as parts of a page that someone else composes
 * (`contract.ts`, `docs/drawing-parts.md`). `drawPart` draws one; `anchorsFileOf` names the
 * file its anchors are written to beside its SVG.
 */
import { say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { revisionOfText } from '../../edit/revision'
import type { Part, PartRequest } from './contract'
import { drawPlanPart, PartRefused } from './planPart'

export * from './contract'
export { PART_TURNS, partSize, planToPart, type Matrix, type PartTurn } from './transform'
export { PartRefused, PLAN_LAYER_DEFAULTS, resolveLayers, type ResolvedLayers } from './planPart'

/** What a part is drawn from besides the plan: the plan file's text, whose revision the part carries. */
export interface PartSource {
  /** The plan file's text as read. When left out, the plan as Grid writes it (two-space JSON). */
  readonly text?: string
}

/**
 * Draws one part of the plan: its SVG, in millimetres from 0,0 with nothing round the drawing,
 * and its anchors. Throws `PartRefused`, with one line, for a request it cannot draw.
 *
 * ```ts
 * const { svg, anchors } = drawPart(plan, { kind: 'plan', floor: 'ground', scale: 50, turn: 90, layers: { grids: true } })
 * ```
 */
export function drawPart(plan: FloorPlan, request: PartRequest, source: PartSource = {}): Part {
  const revision = revisionOfText(source.text ?? `${JSON.stringify(plan, null, 2)}\n`)
  const kind = (request as { readonly kind?: unknown }).kind
  if (kind === 'plan') return drawPlanPart(plan, request, revision)
  throw new PartRefused(say('en', 'part.kind', { given: JSON.stringify(kind) ?? 'nothing' }))
}

/** The anchors' file beside a part's SVG: `ground.svg` has `ground.part.json`. */
export function anchorsFileOf(svgFile: string): string {
  return `${svgFile.replace(/\.svg$/i, '')}.part.json`
}
