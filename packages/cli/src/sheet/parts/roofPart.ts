/**
 * SHT-80: the roof plan as a part: every roof seen from above with its ridges, hips and valleys
 * (`roofPlanNodes`, `roofPlanSheetNodes`, in the set's black and white look), drawn as a part
 * (`contract.ts`) at any 1:N, turned a quarter at a time as a plan part is, with the layers asked
 * for and no other.
 *
 * Its frame is the roofs, with the walls below and the downpipes when they are drawn, grown by
 * what its layers draw outside them: the gutters past the eaves and the eaves' dimensions. Its
 * transform is from plan metres, as a plan part's is, so it registers with the floors' parts.
 */
import { computeBounds, planOrientation, roofPlan } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { METRES } from '@ongrid/floorplan/types/units'
import { displayOfPicture } from '@ongrid/viewer/src/picture/planSvg'
import { roofPlanNodes, roofPlanSheetNodes } from '@ongrid/viewer/src/picture/roofPlan'
import { wordsOf } from '@ongrid/viewer/src/picture/words'
import { PIXEL_MM } from '../drawingSheet'
import { SET_LOOK } from '../set/look'
import type { LayerName, Part, RoofAnchors, RoofPartRequest } from './contract'
import { checkedScale, checkedTurn, framed, partBox, partFiles, partPoint, type LayerOf } from './layered'
import { PartRefused } from './planPart'
import { fine, type PartTurn } from './transform'

/** Every layer of the roof plan, as drawn when left out. */
export interface RoofLayersResolved {
  readonly walls: boolean
  readonly falls: boolean
  readonly drainage: boolean
  readonly dimensions: boolean
}

export const ROOF_LAYER_DEFAULTS: RoofLayersResolved = { walls: true, falls: true, drainage: true, dimensions: false }

export function resolveRoofLayers(asked: RoofPartRequest['layers']): RoofLayersResolved {
  const given = asked ?? {}
  return {
    walls: given.walls ?? ROOF_LAYER_DEFAULTS.walls,
    falls: given.falls ?? ROOF_LAYER_DEFAULTS.falls,
    drainage: given.drainage ?? ROOF_LAYER_DEFAULTS.drainage,
    dimensions: given.dimensions ?? ROOF_LAYER_DEFAULTS.dimensions,
  }
}

function layersOn(layers: RoofLayersResolved): Set<LayerName> {
  const on = new Set<LayerName>(['drawing'])
  if (layers.walls) on.add('walls')
  if (layers.falls) on.add('falls')
  if (layers.drainage) on.add('drainage')
  if (layers.dimensions) on.add('dimensions')
  return on
}

const OUTSIDE: ReadonlySet<LayerName> = new Set(['drainage', 'dimensions'])

/** The layer each element of the roof plan is in, by what it is. */
export const roofLayerOf: LayerOf = (node) => {
  const part = node.attrs['data-part']
  if (part === undefined) return null
  switch (String(part)) {
    case 'roof-walls-below':
      return 'walls'
    case 'roof-fall':
      return 'falls'
    case 'roof-gutter':
    case 'roof-downpipe':
      return 'drainage'
    case 'roof-dimension':
      return 'dimensions'
  }
  return null
}

/** Degrees clockwise from the paper's up that north points, on a part turned `turn`; null when the plan states no north. */
export function northOnPaper(stated: number | null, turn: PartTurn): number | null {
  if (stated === null) return null
  const north = fine((((-stated + turn) % 360) + 360) % 360)
  return north === 360 ? 0 : north
}

/**
 * The roof plan as a part: at 1:N, turned as asked, with its layers. `revision` is the plan file's
 * (CMD-41), written on the part.
 */
export function drawRoofPart(plan: FloorPlan, request: RoofPartRequest, revision: string): Part {
  const scale = checkedScale(request.scale)
  const turn = checkedTurn(request.turn)
  const layers = resolveRoofLayers(request.layers)
  const drawn = roofPlan(plan)
  if (drawn.bounds === null || !drawn.roofs.some((roof) => roof.shape !== null)) throw new PartRefused(say('en', 'part.roof.none'))
  const mpp = (PIXEL_MM * scale) / 1000
  const shown = displayOfPicture(plan, {})
  const words = wordsOf(shown)
  const units = { ...(shown ?? METRES), decimal: words.decimal }
  const nodes = [...roofPlanNodes(drawn, SET_LOOK, mpp, words, scale), ...roofPlanSheetNodes(drawn, SET_LOOK, mpp, units, scale)]
  const points = [
    drawn.bounds.min,
    drawn.bounds.max,
    ...(layers.walls ? drawn.roofs.flatMap((roof) => roof.walls.flatMap((piece) => piece.outline)) : []),
    ...(layers.drainage ? drawn.downpipes.map((pipe) => pipe.at) : []),
  ]
  const box = computeBounds(points)
  const laid = { part: 'roof:all', revision, scale, turn, nodes, box: { minX: box.min.x, maxX: box.max.x, minY: -box.max.y, maxY: -box.min.y }, layerOf: roofLayerOf, on: layersOn(layers), outside: OUTSIDE }
  const done = framed(laid)
  const anchors: RoofAnchors = {
    roofs: drawn.roofs.filter((roof) => roof.pieces.length > 0).map((roof) => ({ floor: roof.floor, box: partBox(done.toPart, roof.pieces.flatMap((piece) => piece.outline)) })),
    ...(layers.falls ? { falls: drawn.falls.map((fall) => ({ pitch: fine(fall.pitch), at: partPoint(done.toPart, fall.at) })) } : {}),
  }
  return partFiles(laid, done, { roofs: true, ...layers }, anchors, northOnPaper(planOrientation(plan).north, turn))
}
