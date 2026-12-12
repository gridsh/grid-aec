/**
 * SHT-81: one door or window type as a part, as the door and window schedules group them
 * (`openingTypeSchedule`): the door or window drawn from outside, alone, at any 1:N, with its
 * frame, sashes and glass, its opening marks, and its width under it and its sill height and
 * height up its right side. Its anchors give its type mark, its count and its openings' marks, as
 * the schedules list them.
 *
 * It is drawn from the first opening of the type in the schedules: that opening set in a wall of
 * its own, of its wall's thickness and type, and drawn as an elevation draws it (`facadePicture`,
 * in the set's black and white look), seen from the face its wall looks out of, or for a door
 * between two rooms from the face it does not open toward. Only the door or window is kept: the
 * wall round it, its head and its sill are the elevation's. Its transform is from the type's own
 * metres: x across from its left edge, y up from its floor.
 */
import { indexPlan, planFacade, wallSides, withPatterns, type Dimension } from '@ongrid/floorplan/geometry'
import { DEFAULT_LANGUAGE, readLanguage, say } from '@ongrid/floorplan/messages'
import type { FloorPlan, Opening, Wall } from '@ongrid/floorplan/types/floorplan'
import { METRES } from '@ongrid/floorplan/types/units'
import { FRAME_MARGIN } from '@ongrid/viewer/src/canvas2d/viewport'
import { facadeFraming, facadePicture } from '@ongrid/viewer/src/picture/facade'
import { displayOfPicture, lookOf } from '@ongrid/viewer/src/picture/planSvg'
import type { DrawnChain } from '@ongrid/viewer/src/picture/sectionDimensions'
import { el, type SvgChild, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { wordsOf } from '@ongrid/viewer/src/picture/words'
import { markLetters, openingTypeSchedule, type OpeningTypeRow } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import { PIXEL_MM } from '../drawingSheet'
import { SET_LOOK } from '../set/look'
import type { ChainSide, LayerName, OpeningTypeAnchors, OpeningTypePartRequest, Part, SideChainKind } from './contract'
import { checkedScale, framed, partFiles, uprightTurn, type LayerOf } from './layered'
import { PartRefused } from './planPart'
import { chainAnchors, drawingAnchors, seenIn } from './sideAnchors'
import { sideChainNodes } from './sideChains'
import { fine } from './transform'

/** The layers of a door or window type, as drawn when left out. */
export interface OpeningTypeLayersResolved {
  readonly openingMarks: boolean
  readonly chains: boolean
}

export const OPENING_TYPE_LAYER_DEFAULTS: OpeningTypeLayersResolved = { openingMarks: true, chains: true }

export function resolveOpeningTypeLayers(asked: OpeningTypePartRequest['layers']): OpeningTypeLayersResolved {
  return { openingMarks: asked?.openingMarks ?? OPENING_TYPE_LAYER_DEFAULTS.openingMarks, chains: asked?.chains ?? OPENING_TYPE_LAYER_DEFAULTS.chains }
}

/** A door or window type of the schedules, with its type mark. */
export interface MarkedType {
  readonly mark: string
  readonly row: OpeningTypeRow
}

/** The door types, then the window types, as the schedules number them, each with its type mark: its kind's letter, T and its number (`DT1`, `WT2`). */
export function openingTypes(plan: FloorPlan): MarkedType[] {
  const survey = surveyPlan(plan)
  const letters = markLetters(plan)
  const language = readLanguage(plan.display?.language) ?? DEFAULT_LANGUAGE
  return (['door', 'window'] as const).flatMap((of) =>
    openingTypeSchedule(survey, of).rows.filter((row) => row.phase !== 'demolished').map((row) => ({ mark: say(language, 'part.openingType.mark', { letter: letters[of], number: row.number }), row })),
  )
}

/** The type asked for: by its type mark, its key in the schedule or the id of a type the plan names; throws `PartRefused`. */
export function openingTypeOf(plan: FloorPlan, asked: string): MarkedType {
  const types = openingTypes(plan)
  if (types.length === 0) throw new PartRefused(say('en', 'part.openingType.none'))
  const given = asked.trim()
  const found = types.find((one) => one.mark === given) ?? types.find((one) => one.row.key === given) ?? types.find((one) => one.row.typeId !== null && one.row.typeId === given)
  if (found === undefined) throw new PartRefused(say('en', 'part.openingType', { given: JSON.stringify(asked), types: types.map((one) => one.mark).join(', ') }))
  return found
}

/** Which face of its wall the opening is seen from: the one with no room on it, else the one a door does not open toward, else the right. */
function seenFrom(plan: FloorPlan, opening: Opening, wall: Wall): 'left' | 'right' {
  const sides = wallSides(indexPlan(plan), wall.id)
  const middle = opening.offset + opening.width / 2
  const stretch = sides?.stretches.find((one) => one.from <= middle && middle <= one.to)
  if (stretch !== undefined) {
    if (stretch.left.length === 0 && stretch.right.length > 0) return 'left'
    if (stretch.right.length === 0 && stretch.left.length > 0) return 'right'
  }
  return opening.swing === 'right' ? 'left' : 'right'
}

const HOST = 'host'
const SEEN = 'seen'

/**
 * The opening set in a wall of its own, the wall's outside on the south: a room behind it, so the
 * south elevation draws it as seen from the face asked. Its left edge stands at its own width from
 * the wall's start; the wall rises its height over its head.
 */
function hostPlan(plan: FloorPlan, opening: Opening, wall: Wall, from: 'left' | 'right'): { plan: FloorPlan; u0: number } {
  const flip = from === 'left'
  const width = opening.width
  const length = 3 * width
  const depth = width + opening.height
  const height = opening.sill + 2 * opening.height
  const floor = 'f'
  const own = { thickness: wall.thickness, height, kind: 'exterior' as const, floor, ...(wall.wallType === undefined ? {} : { wallType: wall.wallType }), ...(wall.buildUp === undefined ? {} : { buildUp: wall.buildUp }) }
  const corners: [number, number][] = [[0, 0], [length, 0], [length, depth], [0, depth]]
  const walls = corners.map((start, i) => ({ id: i === 0 ? HOST : `${HOST}-${i}`, start, end: corners[(i + 1) % 4]!, ...own }))
  const { wall: _wall, offset: _offset, floor: _floor, anchor: _anchor, phase: _phase, toRoof: _toRoof, ontoGround: _ontoGround, ...kept } = opening
  void [_wall, _offset, _floor, _anchor, _phase, _toRoof, _ontoGround]
  const turned = {
    ...kept,
    ...(flip && kept.hinge !== undefined ? { hinge: kept.hinge === 'start' ? ('end' as const) : ('start' as const) } : {}),
    ...(flip && kept.swing !== undefined ? { swing: kept.swing === 'left' ? ('right' as const) : ('left' as const) } : {}),
  }
  const host = {
    version: plan.version,
    units: plan.units,
    ...(plan.display === undefined ? {} : { display: plan.display }),
    ...(plan.types === undefined ? {} : { types: plan.types }),
    ...(plan.buildUps === undefined ? {} : { buildUps: plan.buildUps }),
    ...(plan.library === undefined ? {} : { library: plan.library }),
    floors: [{ id: floor, name: floor, level: 0 }],
    walls,
    rooms: [{ id: 'room', name: 'room', boundary: walls.map((one) => one.id), floor }],
    openings: [{ ...turned, id: SEEN, wall: HOST, offset: width }],
  } as unknown as FloorPlan
  return { plan: host, u0: width }
}

/** The elements of the door or window alone, wherever the picture has them: its frame, sashes and glass, and its opening marks; not its head or sill. */
function openingAlone(nodes: readonly SvgChild[]): SvgNode[] {
  return nodes.flatMap((node): SvgNode[] => {
    if (typeof node === 'string') return []
    const part = node.attrs['data-part']
    if (node.attrs['data-id'] === SEEN && (part === 'facade-opening' || part === 'facade-opening-mark')) return [node]
    if (node.attrs['data-id'] === SEEN && part === 'facade-window') {
      return [{ ...node, children: node.children.filter((child) => typeof child === 'string' || (child.attrs['data-part'] !== 'facade-window-head' && child.attrs['data-part'] !== 'facade-window-sill')) }]
    }
    return openingAlone(node.children)
  })
}

const typeLayerOf: LayerOf = (node) => {
  const part = node.attrs['data-part']
  if (part === 'facade-opening-mark') return 'openingMarks'
  if (part === 'part-chains' || part === 'opening-type-floor') return 'chains'
  return null
}

/** A chain of dimensions between heights or across, up the type's left edge or under it. */
function chainOf(axis: 'vertical' | 'horizontal', at: readonly number[], across: number): DrawnChain {
  const point = (v: number) => (axis === 'vertical' ? { x: across, y: v } : { x: v, y: across })
  const dimensions: Dimension[] = at.slice(1).map((v, i) => {
    const from = point(at[i]!)
    const to = point(v)
    return { id: `opening-type-${axis}-${i}`, kind: axis === 'vertical' ? 'opening' : 'overall', from, to, value: v - at[i]!, normal: axis === 'vertical' ? { x: -1, y: 0 } : { x: 0, y: -1 }, offset: 0, labelAt: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, measuredTo: ['face', 'face'], side: axis === 'vertical' ? 'left' : 'bottom' }
  })
  return { kind: axis === 'vertical' ? 'heights' : 'width', axis, dimensions }
}

/** A door or window type at 1:N. `revision` is the plan file's (CMD-41), written on the part. */
export function drawOpeningTypePart(plan: FloorPlan, request: OpeningTypePartRequest, revision: string): Part {
  const scale = checkedScale(request.scale)
  const turn = uprightTurn('opening-type', request.turn)
  const layers = resolveOpeningTypeLayers(request.layers)
  const { mark, row } = openingTypeOf(plan, typeof request.type === 'string' ? request.type : '')
  const expanded = withPatterns(plan)
  const first = row.items[0]!
  const opening = expanded.openings.find((one) => one.id === first.id)!
  const wall = expanded.walls.find((one) => one.id === opening.wall)!
  const host = hostPlan(plan, opening, wall, seenFrom(expanded, opening, wall))
  const facade = planFacade(host.plan, 'south')
  const seen = facade.faces.flatMap((face) => face.openings).find((one) => one.id === SEEN)!
  const mpp = (PIXEL_MM * scale) / 1000
  const around = facadeFraming(facade, undefined, undefined, 'auto')
  const grow = 1 + 2 * FRAME_MARGIN
  const picture = facadePicture(host.plan, {
    side: 'south',
    width: Math.max(1, Math.round((around.width * grow) / mpp)),
    height: Math.max(1, Math.round((around.height * grow) / mpp)),
    look: SET_LOOK,
    paperScale: scale,
    shadows: false,
    groundRun: 0,
    openingMarks: layers.openingMarks,
  })
  const drawnMpp = picture.view.width / picture.width
  // The type's own metres: x from its left edge, its floor at nought.
  const width = seen.u1 - seen.u0
  const sill = seen.bottom
  const top = seen.top
  let nodes: SvgNode[] = [el('g', { transform: `translate(${fine(-seen.u0)} 0)` }, openingAlone(picture.nodes))]
  if (layers.chains) {
    const shown = displayOfPicture(plan, {})
    const units = { ...(shown ?? METRES), decimal: wordsOf(shown).decimal }
    const heights = sill > 0 ? [0, sill, top] : [sill, top]
    const bySide = new Map<ChainSide, { kind: SideChainKind; chains: DrawnChain[] }[]>([
      ['s', [{ kind: 'overall', chains: [chainOf('horizontal', [0, width], 0)] }]],
      ['e', [{ kind: 'heights', chains: [chainOf('vertical', heights, 0)] }]],
    ])
    nodes = [...nodes, ...sideChainNodes(bySide, { left: 0, right: width, bottom: 0, top }, { left: 0, right: 0 }, drawnMpp, lookOf(SET_LOOK), scale, units)]
    // The floor the sill is measured from, a fine line under the type.
    if (sill > 0) nodes.push(el('path', { 'data-part': 'opening-type-floor', d: `M0,0L${fine(width)},0`, fill: 'none', stroke: '#000000', 'stroke-width': fine(drawnMpp) }))
  }
  const on = new Set<LayerName>(['drawing', ...(layers.openingMarks ? (['openingMarks'] as const) : []), ...(layers.chains ? (['chains'] as const) : [])])
  const laid = { part: `opening-type:${mark}`, revision, scale, turn, nodes, box: { minX: 0, maxX: width, minY: -top, maxY: -sill }, layerOf: typeLayerOf, on, outside: new Set<LayerName>(['chains', 'openingMarks']) }
  const done = framed(laid)
  const placed = drawingAnchors(done.toPart, { minX: 0, maxX: width, minY: sill, maxY: top }, done.size)
  const chains = layers.chains ? chainAnchors(seenIn(done.nodes, done.fromPicture), [{ kind: 'overall', side: 's' }, { kind: 'heights', side: 'e' }]) : null
  const anchors: OpeningTypeAnchors = {
    mark,
    key: row.key,
    number: row.number,
    typeId: row.typeId,
    name: row.name,
    type: row.type,
    kind: row.kind,
    width: fine(row.width),
    height: fine(row.height),
    sills: row.sills.map((one) => fine(one)),
    count: row.count,
    marks: [...row.marks],
    drawnFrom: { id: first.id, mark: first.mark, sill: fine(first.sill) },
    ...placed,
    ...(chains === null ? {} : { chains: chains.map((chain) => ({ kind: chain.kind === 'overall' ? ('width' as const) : ('heights' as const), side: chain.side, figures: chain.figures })) }),
  }
  return partFiles(laid, done, { drawing: true, ...layers }, anchors, null)
}
