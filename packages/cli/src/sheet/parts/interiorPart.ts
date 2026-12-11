/**
 * SHT-80: a room's wall as a part: one wall of one room seen square on from inside
 * (`interiorElevationPicture`, in the set's black and white look), drawn as a part (`contract.ts`)
 * at any 1:N, upright, with the layers asked for and no other.
 *
 * Its frame is the face itself, from its left end to its right and from the floor to its highest
 * point, grown by what its layers draw outside it: its chains and its caption.
 */
import { isInteriorRefusal, roomElevation, type InteriorChain, type InteriorElevation, type InteriorRefusal } from '@ongrid/floorplan/geometry/interiorElevation'
import { say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { METRES } from '@ongrid/floorplan/types/units'
import { interiorElevationPicture } from '@ongrid/viewer/src/picture/interiorElevation'
import { TEXT_PX } from '@ongrid/viewer/src/picture/look'
import { displayOfPicture, lookOf } from '@ongrid/viewer/src/picture/planSvg'
import type { DrawnChain } from '@ongrid/viewer/src/picture/sectionDimensions'
import type { SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { wordsOf } from '@ongrid/viewer/src/picture/words'
import { scheduleMarkLabels } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import { PIXEL_MM } from '../drawingSheet'
import { SET_LOOK } from '../set/look'
import type { InteriorPartRequest, LayerName, Part, SideAnchors, SideChainAsked } from './contract'
import { inkBox } from './ink'
import { checkedScale, framed, onceEach, partBox, partFiles, standUnder, uprightTurn, type LayerOf } from './layered'
import { PartRefused } from './planPart'
import { captionAnchor, chainAnchors, drawingAnchors, seenIn } from './sideAnchors'
import { chainsBySide, sideChainNodes } from './sideChains'

/** Every layer of a room's wall, as drawn when left out. */
export interface InteriorLayersResolved {
  readonly materials: boolean
  readonly furniture: boolean
  readonly chains: readonly SideChainAsked[]
  readonly caption: boolean
}

export const INTERIOR_LAYER_DEFAULTS: InteriorLayersResolved = { materials: true, furniture: true, chains: [], caption: false }

export function resolveInteriorLayers(asked: InteriorPartRequest['layers']): InteriorLayersResolved {
  const given = asked ?? {}
  return {
    materials: given.materials ?? INTERIOR_LAYER_DEFAULTS.materials,
    furniture: given.furniture ?? INTERIOR_LAYER_DEFAULTS.furniture,
    chains: onceEach(given.chains),
    caption: given.caption ?? INTERIOR_LAYER_DEFAULTS.caption,
  }
}

function layersOn(layers: InteriorLayersResolved): Set<LayerName> {
  const on = new Set<LayerName>(['drawing'])
  if (layers.materials) on.add('materials')
  if (layers.furniture) on.add('furniture')
  if (layers.chains.length > 0) on.add('chains')
  if (layers.caption) on.add('caption')
  return on
}

const OUTSIDE: ReadonlySet<LayerName> = new Set(['chains', 'caption'])

/** The layer each element of the wall's picture is in, by what it is. */
export const interiorLayerOf: LayerOf = (node) => {
  const part = node.attrs['data-part']
  if (part === undefined) return null
  switch (String(part)) {
    case 'interior-finishes':
    case 'interior-band-names':
    case 'interior-finish-name':
      return 'materials'
    case 'interior-items':
      return 'furniture'
    case 'interior-title':
      return 'caption'
    case 'part-chains':
      return 'chains'
    case 'interior-dimensions':
      return 'drop'
  }
  return null
}

/** The faces a room has, as a refusal lists them: each way it looks out with its walls. */
const facesText = (refusal: InteriorRefusal): string => refusal.faces.map((f) => (f.walls.length === 0 ? f.faces : `${f.faces} (${f.walls.join(', ')})`)).join(', ')

/** The wall asked, worked out; throws `PartRefused` with one line when the room has none such. */
function wallOf(plan: FloorPlan, room: string, wall: string): InteriorElevation {
  if (!plan.rooms.some((r) => r.id === room)) throw new PartRefused(say('en', 'part.room', { given: JSON.stringify(room) }))
  const found = roomElevation(plan, room, wall)
  if (!isInteriorRefusal(found)) return found
  if (found.refused === 'no-shape') throw new PartRefused(say('en', 'part.interior.shape', { room: JSON.stringify(room) }))
  if (found.refused === 'not-the-rooms') throw new PartRefused(say('en', 'part.interior.rooms', { wall: JSON.stringify(wall), room: JSON.stringify(room), faces: facesText(found) }))
  throw new PartRefused(say('en', 'part.interior.face', { room: JSON.stringify(room), wall, faces: facesText(found) }))
}

/** The chain of a kind running one way, of those the face works out. */
function interiorPick(chains: readonly InteriorChain[]): (kind: SideChainAsked['kind'], vertical: boolean) => DrawnChain[] {
  const of = (kind: InteriorChain['kind']): DrawnChain[] => chains.filter((chain) => chain.kind === kind)
  return (kind, vertical) => {
    if (kind === 'overall') return vertical ? of('height') : of('width')
    if (kind === 'openings') return vertical ? of('detail') : of('openings')
    if (kind === 'heights') return vertical ? (of('peak').length > 0 ? of('peak') : of('height')) : []
    return []
  }
}

/**
 * A room's wall as a part: at 1:N, upright, with its layers. `revision` is the plan file's
 * (CMD-41), written on the part.
 */
export function drawInteriorPart(plan: FloorPlan, request: InteriorPartRequest, revision: string): Part {
  const scale = checkedScale(request.scale)
  const turn = uprightTurn('interior', request.turn)
  const layers = resolveInteriorLayers(request.layers)
  const room = String(request.room ?? '')
  const e = wallOf(plan, room, String(request.wall ?? ''))
  const mpp = (PIXEL_MM * scale) / 1000
  // The picture at the part's metres a pixel: the face with the room the picture keeps round it.
  const kept = TEXT_PX.dimension * 4
  const width = Math.max(1, Math.round(e.width / mpp + kept))
  const height = Math.max(1, Math.round(e.height / mpp + kept))
  const picture = interiorElevationPicture(plan, e.room, request.wall, { width, height, look: SET_LOOK, dimensions: false })
  const drawnMpp = picture.view.width / picture.width
  const shown = displayOfPicture(plan, {})
  const words = wordsOf(shown)
  const units = { ...(shown ?? METRES), decimal: words.decimal }
  let nodes: SvgNode[] = [...picture.nodes]
  if (layers.chains.length > 0) {
    const drawn = sideChainNodes(chainsBySide(layers.chains, interiorPick(e.chains)), { left: 0, right: e.width, bottom: 0, top: e.height }, { left: 0, right: 0 }, drawnMpp, lookOf(SET_LOOK), scale, units)
    nodes = [...nodes, ...drawn]
    const foot = inkBox(drawn.filter((node) => node.attrs['data-side'] === 's'))
    if (foot !== null) nodes = nodes.map((node) => (node.attrs['data-part'] === 'interior-title' ? standUnder(node, foot.maxY, drawnMpp) : node))
  }
  const part = `interior:${e.room}:${e.faces}`
  const laid = { part, revision, scale, turn, nodes, box: { minX: 0, maxX: e.width, minY: -e.height, maxY: 0 }, layerOf: interiorLayerOf, on: layersOn(layers), outside: OUTSIDE }
  const done = framed(laid)
  const seen = seenIn(done.nodes, done.fromPicture)
  const caption = layers.caption ? captionAnchor(seen, 'interior-title') : undefined
  const marks = scheduleMarkLabels(surveyPlan(plan)).openings
  const anchors: SideAnchors = {
    ...drawingAnchors(done.toPart, { minX: 0, maxX: e.width, minY: 0, maxY: e.height }, done.size),
    ground: null,
    openings: e.openings.map((o) => ({ id: o.id, type: o.type, mark: marks.get(o.id) ?? null, box: partBox(done.toPart, [{ x: o.u0, y: o.bottom }, { x: o.u1, y: o.top }]) })),
    ...(layers.chains.length > 0 ? { chains: chainAnchors(seen, layers.chains) } : {}),
    ...(caption === undefined ? {} : { caption }),
  }
  return partFiles(laid, done, { drawing: true, ...layers }, anchors, null)
}
