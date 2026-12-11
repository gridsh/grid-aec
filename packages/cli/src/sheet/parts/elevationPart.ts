/**
 * SHT-80: an elevation part: one side of the building as seen from outside (`facadePicture`, in
 * the set's black and white look), drawn as a part (`contract.ts`) at any 1:N, upright on its
 * ground line, with the layers asked for and no other.
 *
 * Its frame is the facade itself, from the lowest ground under it to its top and from its left end
 * to its right, grown by what its layers draw outside it: the level marks beside it, the grid
 * bubbles over it, its chains, its tags and its caption. Its ground line runs the facade's width
 * and no further, so two elevations placed side by side on one ground line do not cross.
 */
import { facadeChains, facadeGroundAt, facadeGroundLine, planFacade, withPatterns, type Facade, type FacadeChain, type FacadeSide } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { METRES } from '@ongrid/floorplan/types/units'
import { FRAME_MARGIN } from '@ongrid/viewer/src/canvas2d/viewport'
import { facadeFraming, facadePicture } from '@ongrid/viewer/src/picture/facade'
import { displayOfPicture, lookOf } from '@ongrid/viewer/src/picture/planSvg'
import type { DrawnChain } from '@ongrid/viewer/src/picture/sectionDimensions'
import { el, type SvgChild, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { wordsOf } from '@ongrid/viewer/src/picture/words'
import { scheduleMarkLabels } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import { PIXEL_MM } from '../drawingSheet'
import { SET_LOOK } from '../set/look'
import { type ElevationPartRequest, type LayerName, type Part, type PartLevelSides, type SideAnchors, type SideChainAsked } from './contract'
import { inkBox, type Box } from './ink'
import { checkedLevelSides, checkedScale, framed, onceEach, partBox, partFiles, partPoint, standUnder, uprightTurn, type LayerOf } from './layered'
import { PartRefused } from './planPart'
import { captionAnchor, chainAnchors, drawingAnchors, gridAnchors, levelAnchors, seenIn, tagAnchors } from './sideAnchors'
import { chainsBySide, gridChain, sideChainNodes, type ChainEdges } from './sideChains'
import { apply, fine } from './transform'

/** Every layer of an elevation part, as drawn when left out. */
export interface ElevationLayersResolved {
  readonly ground: boolean
  readonly levels: PartLevelSides
  readonly grids: boolean
  readonly chains: readonly SideChainAsked[]
  readonly openingTags: boolean
  readonly openingMarks: boolean
  readonly materials: boolean
  readonly caption: boolean
}

export const ELEVATION_LAYER_DEFAULTS: ElevationLayersResolved = { ground: true, levels: 'none', grids: false, chains: [], openingTags: false, openingMarks: false, materials: true, caption: false }

/** The layers asked for, each left out taking its default. */
export function resolveElevationLayers(asked: ElevationPartRequest['layers']): ElevationLayersResolved {
  const given = asked ?? {}
  return {
    ground: given.ground ?? ELEVATION_LAYER_DEFAULTS.ground,
    levels: checkedLevelSides(given.levels),
    grids: given.grids ?? ELEVATION_LAYER_DEFAULTS.grids,
    chains: onceEach(given.chains),
    openingTags: given.openingTags ?? ELEVATION_LAYER_DEFAULTS.openingTags,
    openingMarks: given.openingMarks ?? ELEVATION_LAYER_DEFAULTS.openingMarks,
    materials: given.materials ?? ELEVATION_LAYER_DEFAULTS.materials,
    caption: given.caption ?? ELEVATION_LAYER_DEFAULTS.caption,
  }
}

/** The side asked, as the facade names it: n, e, s or w, or its whole word, in any case. */
export function elevationSide(given: unknown): FacadeSide {
  const word = typeof given === 'string' ? given.trim().toLowerCase() : ''
  const sides: Record<string, FacadeSide> = { n: 'north', e: 'east', s: 'south', w: 'west', north: 'north', east: 'east', south: 'south', west: 'west' }
  const side = sides[word]
  if (side === undefined) throw new PartRefused(say('en', 'part.side', { given: JSON.stringify(given) ?? 'nothing' }))
  return side
}

/** The layers drawn: the facade always, and those asked. */
function layersOn(layers: ElevationLayersResolved): Set<LayerName> {
  const on = new Set<LayerName>(['drawing'])
  if (layers.ground) on.add('ground')
  if (layers.levels !== 'none') on.add('levels')
  if (layers.grids) on.add('grids')
  if (layers.chains.length > 0) on.add('chains')
  if (layers.openingTags) on.add('openingTags')
  if (layers.openingMarks) on.add('openingMarks')
  if (layers.materials) on.add('materials')
  if (layers.caption) on.add('caption')
  return on
}

/** What the elevation's layers draw outside the facade. */
const OUTSIDE: ReadonlySet<LayerName> = new Set(['levels', 'grids', 'chains', 'openingTags', 'caption'])

/** The layer each element of the facade's picture is in, by what it is. */
export const facadeLayerOf: LayerOf = (node) => {
  const part = node.attrs['data-part']
  if (part === undefined) return null
  switch (String(part)) {
    case 'grid-mark':
      return 'grids'
    case 'facade-material':
    case 'facade-roof-course':
    case 'facade-roof-seam':
      return 'materials'
    case 'facade-levels':
    case 'facade-datums':
      return 'levels'
    case 'facade-ground':
      return 'ground'
    case 'facade-caption':
      return 'caption'
    case 'facade-opening-mark':
      return 'openingMarks'
    case 'facade-opening-tags':
      return 'openingTags'
    case 'part-chains':
      return 'chains'
    // A part draws the building: the person's height limit, the shadows and the facade's own chains are the page's or other parts'.
    case 'facade-height-limits':
    case 'facade-dimensions':
    case 'facade-empty':
      return 'drop'
  }
  return null
}

/** The facade's box: from its left end to its right, and from the lowest ground under it, or what stands below that, to its top. */
function facadeBox(facade: Facade): { u0: number; u1: number; bottom: number; top: number; ground: number } {
  const extent = facade.extent!
  const ground = Math.min(...facadeGroundLine(facade, extent.u0, extent.u1).map(([, z]) => z))
  const faces = facade.faces.flatMap((face) => face.outline.map(([, z]) => z))
  const below = (facade.below?.faces ?? []).flatMap((face) => face.rings.flatMap((ring) => ring.map(([, z]) => z)))
  return { u0: extent.u0, u1: extent.u1, bottom: Math.min(ground, ...faces, ...below), top: extent.top, ground }
}

/** The paper under the ground, from the ground line down to the foot of the box and no wider than the facade. */
function belowGround(facade: Facade, box: ReturnType<typeof facadeBox>, fill: string): SvgNode {
  const line = facadeGroundLine(facade, box.u0, box.u1)
  const d = `M${line.map(([u, z]) => `${fine(u)},${fine(-z)}`).join('L')}L${fine(box.u1)},${fine(-box.bottom)}L${fine(box.u0)},${fine(-box.bottom)}Z`
  return el('path', { 'data-part': 'facade-below-ground', d, fill })
}

/** A grid line started at the ground where it stands, not under it. */
function fromGround(node: SvgChild, facade: Facade): SvgChild {
  if (typeof node === 'string') return node
  if (node.attrs['data-part'] === 'grid-line') {
    const match = /^M([^,]+),([^L]+)L(.*)$/.exec(String(node.attrs['d'] ?? ''))
    if (match === null) return node
    const at = Number(match[1])
    return { ...node, attrs: { ...node.attrs, d: `M${match[1]},${fine(-facadeGroundAt(facade, at))}L${match[3]}` } }
  }
  return node.children.length === 0 ? node : { ...node, children: node.children.map((child) => fromGround(child, facade)) }
}

/** The chain of a kind running one way, of those the facade works out. */
function facadePick(chains: readonly FacadeChain[], facade: Facade, under: number): (kind: SideChainAsked['kind'], vertical: boolean) => DrawnChain[] {
  const of = (kind: FacadeChain['kind'], axis: FacadeChain['axis']): DrawnChain[] => chains.filter((chain) => chain.kind === kind && chain.axis === axis)
  return (kind, vertical) => {
    if (kind === 'overall') return vertical ? of('height', 'vertical') : of('width', 'horizontal')
    if (kind === 'openings') return vertical ? of('openings', 'vertical') : of('openings', 'horizontal')
    if (kind === 'heights') {
      if (!vertical) return []
      const levels = of('levels', 'vertical')
      return levels.length > 0 ? levels : of('height', 'vertical')
    }
    if (vertical) return []
    const grids = gridChain(facade.gridMarks, under)
    return grids === null ? [] : [grids]
  }
}

/** The pixels a group's ink takes past the facade's left and right ends. */
function marksPast(nodes: readonly SvgNode[], part: string, box: ReturnType<typeof facadeBox>, mpp: number): { left: number; right: number } {
  const group = nodes.find((node) => node.attrs['data-part'] === part)
  const ink = group === undefined ? null : inkBox([group])
  if (ink === null) return { left: 0, right: 0 }
  return { left: Math.max(0, (box.u0 - ink.minX) / mpp), right: Math.max(0, (ink.maxX - box.u1) / mpp) }
}

/**
 * An elevation part: one side at 1:N, upright, with its layers. `revision` is the plan file's
 * (CMD-41), written on the part.
 */
export function drawElevationPart(plan: FloorPlan, request: ElevationPartRequest, revision: string): Part {
  const scale = checkedScale(request.scale)
  const turn = uprightTurn('elevation', request.turn)
  const side = elevationSide(request.side)
  const layers = resolveElevationLayers(request.layers)
  const expanded = withPatterns(plan)
  const facade = planFacade(expanded, side)
  if (facade.extent === null) throw new PartRefused(say('en', 'part.side.empty', { side }))
  const box = facadeBox(facade)
  const mpp = (PIXEL_MM * scale) / 1000
  // The picture drawn at the part's metres a pixel: what it frames, with its margin, at that many pixels.
  const look = lookOf(SET_LOOK)
  const grow = 1 + 2 * FRAME_MARGIN
  const levelSides = layers.levels === 'none' ? 'auto' : layers.levels
  const around = facadeFraming(facade, undefined, undefined, levelSides)
  const width = Math.max(1, Math.round((around.width * grow) / mpp))
  const height = Math.max(1, Math.round((around.height * grow) / mpp))
  const tags = layers.openingTags ? scheduleMarkLabels(surveyPlan(plan)).openings : null
  const picture = facadePicture(plan, {
    side,
    width,
    height,
    look: SET_LOOK,
    paperScale: scale,
    shadows: false,
    groundRun: 0,
    levelSides,
    caption: layers.caption,
    openingMarks: layers.openingMarks,
    ...(tags === null ? {} : { openingTags: tags }),
  })
  const drawnMpp = picture.view.width / picture.width
  const shown = displayOfPicture(plan, {})
  const words = wordsOf(shown)
  const units = { ...(shown ?? METRES), decimal: words.decimal }
  // The paper under the ground no wider than the facade, and each grid line from the ground.
  let nodes: SvgNode[] = picture.nodes.map((node) => (node.attrs['data-part'] === 'facade-below-ground' ? belowGround(facade, box, String(node.attrs['fill'] ?? '#ffffff')) : (fromGround(node, facade) as SvgNode)))
  // The chains asked, past the level marks on their side and over the grid bubbles.
  if (layers.chains.length > 0) {
    const marks = layers.levels === 'none' ? { left: 0, right: 0 } : marksPast(nodes, 'facade-levels', box, drawnMpp)
    const bubbles = layers.grids ? inkBox(nodes.filter((node) => node.attrs['data-part'] === 'grid-mark')) : null
    const edges: ChainEdges = { left: box.u0, right: box.u1, bottom: box.ground, top: bubbles === null ? box.top : Math.max(box.top, -bubbles.minY) }
    const chains = facadeChains(facade, { openings: true })
    const drawn = sideChainNodes(chainsBySide(layers.chains, facadePick(chains, facade, box.ground)), edges, marks, drawnMpp, look, scale, units)
    nodes = [...nodes, ...drawn]
    const under = drawn.filter((node) => node.attrs['data-side'] === 's')
    const foot: Box | null = under.length === 0 ? null : inkBox(under)
    if (foot !== null) nodes = nodes.map((node) => (node.attrs['data-part'] === 'facade-caption' ? standUnder(node, foot.maxY, drawnMpp) : node))
  }
  const part = `elevation:${side}`
  const laid = { part, revision, scale, turn, nodes, box: { minX: box.u0, maxX: box.u1, minY: -box.top, maxY: -box.bottom }, layerOf: facadeLayerOf, on: layersOn(layers), outside: OUTSIDE }
  const done = framed(laid)
  const seen = seenIn(done.nodes, done.fromPicture)
  const marks = tags ?? scheduleMarkLabels(surveyPlan(plan)).openings
  const openings = [...new Map(facade.faces.flatMap((face) => face.openings).map((opening) => [opening.id, opening] as const)).values()]
  const anchors: SideAnchors = {
    ...drawingAnchors(done.toPart, { minX: box.u0, maxX: box.u1, minY: box.bottom, maxY: box.top }, done.size),
    ground: layers.ground ? { y: fine(apply(done.toPart, { x: box.u0, y: facadeGroundAt(facade, box.u0) }).y), from: partPoint(done.toPart, { x: box.u0, y: facadeGroundAt(facade, box.u0) }), to: partPoint(done.toPart, { x: box.u1, y: facadeGroundAt(facade, box.u1) }) } : null,
    openings: openings.map((opening) => ({ id: opening.id, type: opening.type, mark: marks.get(opening.id) ?? null, box: partBox(done.toPart, [{ x: opening.u0, y: opening.bottom }, { x: opening.u1, y: opening.top }]) })),
    ...(layers.levels === 'none' ? {} : { levels: levelAnchors(seen, 'facade-levels') }),
    ...(layers.grids ? { grids: gridAnchors(seen) } : {}),
    ...(layers.chains.length > 0 ? { chains: chainAnchors(seen, layers.chains) } : {}),
    ...(layers.openingTags ? { tags: tagAnchors(seen, 'facade-opening-tag') } : {}),
    ...(layers.caption ? captionOf(seen) : {}),
  }
  return partFiles(laid, done, { drawing: true, ...layers }, anchors, null)
}

const captionOf = (seen: Parameters<typeof captionAnchor>[0]): Pick<SideAnchors, 'caption'> => {
  const caption = captionAnchor(seen, 'facade-caption')
  return caption === undefined ? {} : { caption }
}
