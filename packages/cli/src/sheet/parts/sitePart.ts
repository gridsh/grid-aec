/**
 * SHT-80: the site plan as a part: the plot, the buildings on it and the streets past it, with the
 * neighbours round it (`sitePlanNodes`, `sitePlanSheetNodes`, in the set's black and white look,
 * as the construction set draws them), drawn as a part (`contract.ts`) at any 1:N, turned a
 * quarter at a time as a plan part is, with the layers asked for and no other.
 *
 * It is the one kind framed by the plot: its frame is the plot and the buildings, with the
 * neighbours when they are drawn, grown by what its layers draw outside them (names, the plot's
 * sides and ties, spot levels and the ways in). Its transform is from plan metres.
 */
import { computeBounds, sitePlan, sitePlanSheet, type Vec2 } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { METRES } from '@ongrid/floorplan/types/units'
import { displayOfPicture } from '@ongrid/viewer/src/picture/planSvg'
import { sitePlanNodes, sitePlanSheetNodes, siteSheetKeepOff } from '@ongrid/viewer/src/picture/sitePlan'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { wordsOf } from '@ongrid/viewer/src/picture/words'
import { PIXEL_MM } from '../drawingSheet'
import { SET_LOOK } from '../set/look'
import type { LayerName, Part, SiteAnchors, SitePartRequest } from './contract'
import { checkedScale, checkedTurn, framed, partBox, partFiles, type LayerOf } from './layered'
import { PartRefused } from './planPart'
import { northOnPaper } from './roofPart'

/** Every layer of the site plan, as drawn when left out. */
export interface SiteLayersResolved {
  readonly neighbours: boolean
  readonly setbacks: boolean
  readonly names: boolean
  readonly dimensions: boolean
  readonly spotLevels: boolean
}

export const SITE_LAYER_DEFAULTS: SiteLayersResolved = { neighbours: true, setbacks: true, names: true, dimensions: false, spotLevels: false }

export function resolveSiteLayers(asked: SitePartRequest['layers']): SiteLayersResolved {
  const given = asked ?? {}
  return {
    neighbours: given.neighbours ?? SITE_LAYER_DEFAULTS.neighbours,
    setbacks: given.setbacks ?? SITE_LAYER_DEFAULTS.setbacks,
    names: given.names ?? SITE_LAYER_DEFAULTS.names,
    dimensions: given.dimensions ?? SITE_LAYER_DEFAULTS.dimensions,
    spotLevels: given.spotLevels ?? SITE_LAYER_DEFAULTS.spotLevels,
  }
}

function layersOn(layers: SiteLayersResolved): Set<LayerName> {
  const on = new Set<LayerName>(['drawing'])
  if (layers.neighbours) on.add('neighbours')
  if (layers.setbacks) on.add('setbacks')
  if (layers.names) on.add('names')
  if (layers.dimensions) on.add('dimensions')
  if (layers.spotLevels) on.add('spotLevels')
  return on
}

const OUTSIDE: ReadonlySet<LayerName> = new Set(['names', 'dimensions', 'spotLevels', 'setbacks'])

/** The names written on the site plan: the buildings', the streets' and the neighbours'. */
const NAME_PARTS: ReadonlySet<string> = new Set(['site-building-name', 'site-street-name', 'context-name'])

/** The layer each element of the site plan is in, by what it is. */
export const siteLayerOf: LayerOf = (node) => {
  const part = node.attrs['data-part']
  if (part === undefined) return null
  const name = String(part)
  if (NAME_PARTS.has(name)) return 'names'
  switch (name) {
    case 'site-context':
      return 'neighbours'
    case 'site-setback':
      return 'setbacks'
    case 'site-side':
    case 'site-tie':
      return 'dimensions'
    case 'site-level':
    case 'site-access':
      return 'spotLevels'
  }
  return null
}

/** The elements with the names taken out wherever they stand, a neighbour's among them. */
function withoutNames(nodes: readonly SvgChild[]): SvgChild[] {
  return nodes.flatMap((node): SvgChild[] => {
    if (typeof node === 'string') return [node]
    if (NAME_PARTS.has(String(node.attrs['data-part'] ?? ''))) return []
    return [node.children.length === 0 ? node : { ...node, children: withoutNames(node.children) }]
  })
}

/**
 * The site plan as a part: at 1:N, turned as asked, with its layers. `revision` is the plan file's
 * (CMD-41), written on the part.
 */
export function drawSitePart(plan: FloorPlan, request: SitePartRequest, revision: string): Part {
  const scale = checkedScale(request.scale)
  const turn = checkedTurn(request.turn)
  const layers = resolveSiteLayers(request.layers)
  const drawn = sitePlan(plan)
  if ((drawn.site === null && drawn.context.length === 0) || drawn.bounds === null) throw new PartRefused(say('en', 'part.site.none'))
  const sheet = sitePlanSheet(plan)
  const mpp = (PIXEL_MM * scale) / 1000
  const shown = displayOfPicture(plan, {})
  const words = wordsOf(shown)
  const units = { ...(shown ?? METRES), decimal: words.decimal }
  const all = [
    ...sitePlanNodes(drawn, SET_LOOK, mpp, words, units, { paperScale: scale, sheet: { neighbours: 'grey', buildings: 'outline', keepOff: siteSheetKeepOff(sheet, mpp) } }),
    ...sitePlanSheetNodes(sheet, SET_LOOK, mpp, words, units, scale),
  ]
  const nodes = (layers.names ? all : withoutNames(all)) as SvgNode[]
  const plot: readonly Vec2[] = drawn.site?.boundary ?? []
  const points: Vec2[] = [
    ...plot,
    ...drawn.buildings.flatMap((building) => building.pieces.flatMap((piece) => piece.outline)),
    ...(layers.neighbours ? drawn.context.flatMap((shape) => shape.points) : []),
  ]
  const box = points.length === 0 ? drawn.bounds : computeBounds(points)
  const laid = { part: 'site:plot', revision, scale, turn, nodes, box: { minX: box.min.x, maxX: box.max.x, minY: -box.max.y, maxY: -box.min.y }, layerOf: siteLayerOf, on: layersOn(layers), outside: OUTSIDE }
  const done = framed(laid)
  const anchors: SiteAnchors = {
    plot: plot.length === 0 ? null : partBox(done.toPart, plot),
    buildings: drawn.buildings.filter((building) => building.pieces.length > 0).map((building) => ({ id: building.id, box: partBox(done.toPart, building.pieces.flatMap((piece) => piece.outline)) })),
  }
  const stated = drawn.north === null ? null : (drawn.north.turn * 180) / Math.PI
  return partFiles(laid, done, { plot: true, buildings: true, ...layers }, anchors, northOnPaper(stated, turn))
}
