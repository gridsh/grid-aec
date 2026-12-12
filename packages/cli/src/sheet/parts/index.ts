/**
 * SHT-79: drawing parts: Grid's drawings as parts of a page that someone else composes
 * (`contract.ts`, `docs/drawing-parts.md`). `drawPart` draws one; `anchorsFileOf` names the
 * file its anchors are written to beside its SVG. SHT-80: of every kind: a floor's plan, an
 * elevation, a section, the roof plan, the site plan and a room's wall. SHT-81: a wall, floor or
 * roof type, a junction's detail, a door or window type, a floor's structure plan and the
 * setting-out drawing.
 */
import { say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { revisionOfText } from '../../edit/revision'
import type { DetailPartRequest, ElevationPartRequest, InteriorPartRequest, OpeningTypePartRequest, Part, PartRequest, PlanPartRequest, RoofPartRequest, SectionPartRequest, SettingOutPartRequest, SitePartRequest, StructurePartRequest, TypePartRequest } from './contract'
import { drawDetailPart } from './detailPart'
import { drawElevationPart } from './elevationPart'
import { drawInteriorPart } from './interiorPart'
import { drawOpeningTypePart } from './openingTypePart'
import { drawPlanPart, PartRefused } from './planPart'
import { drawRoofPart } from './roofPart'
import { drawSectionPart } from './sectionPart'
import { drawSettingOutPart } from './settingOutPart'
import { drawSitePart } from './sitePart'
import { drawStructurePart } from './structurePart'
import { drawTypePart } from './typePart'

export * from './contract'
export { PART_TURNS, partSize, planToPart, type Matrix, type PartTurn } from './transform'
export { PartRefused, PLAN_LAYER_DEFAULTS, resolveLayers, type ResolvedLayers } from './planPart'
export { ELEVATION_LAYER_DEFAULTS, elevationSide, resolveElevationLayers, type ElevationLayersResolved } from './elevationPart'
export { SECTION_LAYER_DEFAULTS, resolveSectionLayers, type SectionLayersResolved } from './sectionPart'
export { INTERIOR_LAYER_DEFAULTS, resolveInteriorLayers, type InteriorLayersResolved } from './interiorPart'
export { ROOF_LAYER_DEFAULTS, resolveRoofLayers, type RoofLayersResolved } from './roofPart'
export { SITE_LAYER_DEFAULTS, resolveSiteLayers, type SiteLayersResolved } from './sitePart'
export { LAYERED_LAYER_DEFAULTS, resolveLayeredLayers, typeEntryOf, type LayeredLayersResolved } from './typePart'
export { junctionNames, junctionOf } from './detailPart'
export { OPENING_TYPE_LAYER_DEFAULTS, openingTypeOf, openingTypes, resolveOpeningTypeLayers, type MarkedType, type OpeningTypeLayersResolved } from './openingTypePart'
export { STRUCTURE_LAYER_DEFAULTS, resolveStructureLayers, type StructureLayersResolved } from './structurePart'
export { SETTING_OUT_LAYER_DEFAULTS, resolveSettingOutLayers, type SettingOutLayersResolved } from './settingOutPart'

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
 * const south = drawPart(plan, { kind: 'elevation', side: 's', scale: 50, layers: { levels: 'both' } })
 * const window = drawPart(plan, { kind: 'opening-type', type: 'WT1', scale: 20 })
 * ```
 */
export function drawPart(plan: FloorPlan, request: PartRequest, source: PartSource = {}): Part {
  const revision = revisionOfText(source.text ?? `${JSON.stringify(plan, null, 2)}\n`)
  const kind = (request as { readonly kind?: unknown }).kind
  if (kind === 'plan') return drawPlanPart(plan, request as PlanPartRequest, revision)
  if (kind === 'elevation') return drawElevationPart(plan, request as ElevationPartRequest, revision)
  if (kind === 'section') return drawSectionPart(plan, request as SectionPartRequest, revision)
  if (kind === 'roof') return drawRoofPart(plan, request as RoofPartRequest, revision)
  if (kind === 'site') return drawSitePart(plan, request as SitePartRequest, revision)
  if (kind === 'interior') return drawInteriorPart(plan, request as InteriorPartRequest, revision)
  if (kind === 'type') return drawTypePart(plan, request as TypePartRequest, revision)
  if (kind === 'detail') return drawDetailPart(plan, request as DetailPartRequest, revision)
  if (kind === 'opening-type') return drawOpeningTypePart(plan, request as OpeningTypePartRequest, revision)
  if (kind === 'structure') return drawStructurePart(plan, request as StructurePartRequest, revision)
  if (kind === 'setting-out') return drawSettingOutPart(plan, request as SettingOutPartRequest, revision)
  throw new PartRefused(say('en', 'part.kind', { given: JSON.stringify(kind) ?? 'nothing' }))
}

/** The anchors' file beside a part's SVG: `ground.svg` has `ground.part.json`. */
export function anchorsFileOf(svgFile: string): string {
  return `${svgFile.replace(/\.svg$/i, '')}.part.json`
}
