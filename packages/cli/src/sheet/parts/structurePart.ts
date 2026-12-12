/**
 * SHT-81: a floor's structure plan as a part, as the structure sheet draws it for the engineer: the
 * floor's plan without its furniture and fittings, its rooms named without their areas, with the
 * walls that carry load hatched, the columns, the beams overhead dashed, the way each slab spans
 * and the foundations dashed (`structure.ts` of the set). Framed, turned and dimensioned as a plan
 * part is (`planPart.ts`); its anchors are a plan's, and where the structure falls.
 */
import { planHasStructure } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { Part, PlanAnchors, PlanPartRequest, StructureAnchors, StructurePartRequest } from './contract'
import { partBox, partPoint } from './layered'
import { structurePlan } from '../set/structure'
import { drawFloorPart, PartRefused } from './planPart'

/** The layers of a structure plan, as drawn when left out. */
export interface StructureLayersResolved {
  readonly names: boolean
  readonly grids: boolean
  readonly chains: NonNullable<NonNullable<StructurePartRequest['layers']>['chains']>
}

export const STRUCTURE_LAYER_DEFAULTS: StructureLayersResolved = { names: true, grids: true, chains: [] }

export function resolveStructureLayers(asked: StructurePartRequest['layers']): StructureLayersResolved {
  return { names: asked?.names ?? STRUCTURE_LAYER_DEFAULTS.names, grids: asked?.grids ?? STRUCTURE_LAYER_DEFAULTS.grids, chains: asked?.chains ?? STRUCTURE_LAYER_DEFAULTS.chains }
}

/** A floor's structure plan at 1:N. `revision` is the plan file's (CMD-41), written on the part. */
export function drawStructurePart(plan: FloorPlan, request: StructurePartRequest, revision: string): Part {
  if (!planHasStructure(plan)) throw new PartRefused(say('en', 'part.structure.none'))
  const layers = resolveStructureLayers(request.layers)
  const asked: PlanPartRequest = {
    kind: 'plan',
    scale: request.scale,
    ...(request.floor === undefined ? {} : { floor: request.floor }),
    ...(request.frame === undefined ? {} : { frame: request.frame }),
    ...(request.turn === undefined ? {} : { turn: request.turn }),
    layers: { names: layers.names, grids: layers.grids, chains: layers.chains, furniture: false },
  }
  const done = drawFloorPart(plan, asked, revision, structurePlan)
  const toPart = done.anchors.transform
  const structure = done.drawing.structure
  const anchors: StructureAnchors = {
    ...(done.anchors.anchors as PlanAnchors),
    structure: {
      loadBearing: [...(structure?.loadBearing ?? [])],
      columns: (done.drawing.columns ?? []).map((column) => ({ id: column.id, box: partBox(toPart, column.outline) })),
      beams: (structure?.beams ?? []).map((beam) => ({ id: beam.id, from: partPoint(toPart, beam.path[0]!), to: partPoint(toPart, beam.path.at(-1)!) })),
      spans: (structure?.spans ?? []).map((span) => ({ id: span.id, from: partPoint(toPart, span.arrow.from), to: partPoint(toPart, span.arrow.to) })),
      foundations: (structure?.foundations ?? []).map((foundation) => ({ id: foundation.id, box: partBox(toPart, foundation.outline) })),
    },
  }
  return { svg: done.svg, anchors: { ...done.anchors, layers: { walls: true, openings: true, swings: true, structure: true, ...layers }, anchors } }
}
