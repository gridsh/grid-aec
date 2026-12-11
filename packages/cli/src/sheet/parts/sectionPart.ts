/**
 * SHT-80: a section part: one of the plan's section cuts, by its name (`sectionPicture`, in the
 * set's black and white look), drawn as a part (`contract.ts`) at any 1:N, upright, with the layers
 * asked for and no other.
 *
 * Its frame is the section's own bounds (the cut, what is seen beyond it and the ground the line
 * crosses), grown by what its layers draw outside them: the level marks, the grid bubbles, its
 * chains, its tags, its build-up notes and its caption. Its earth and ground line stop at the
 * bounds, so a part holds nothing past its drawing.
 */
import { planSection, sectionBuildUp, sectionChains, sectionGroundLine, withPatterns, type PlanSection, type SectionChain } from '@ongrid/floorplan/geometry'
import { say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { METRES, showLength, type Display } from '@ongrid/floorplan/types/units'
import { openingTagNodes } from '@ongrid/viewer/src/picture/facadeOpeningMarks'
import { TEXT_PX, lengthText, lineMetres } from '@ongrid/viewer/src/picture/look'
import { displayOfPicture, lookOf } from '@ongrid/viewer/src/picture/planSvg'
import { sectionFraming, sectionLineWords, sectionPicture } from '@ongrid/viewer/src/picture/section'
import type { DrawnChain } from '@ongrid/viewer/src/picture/sectionDimensions'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { scheduleMarkLabels } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import { PIXEL_MM } from '../drawingSheet'
import { SET_LOOK } from '../set/look'
import { sheetSectionLines } from '../sideDrawings'
import type { LayerName, Part, PartLevelSides, SectionPartRequest, SideAnchors, SideChainAsked } from './contract'
import { inkBox } from './ink'
import { checkedLevelSides, checkedScale, framed, onceEach, partBox, partFiles, partPoint, uprightTurn, type LayerOf } from './layered'
import { PartRefused } from './planPart'
import { captionAnchor, chainAnchors, drawingAnchors, gridAnchors, levelAnchors, seenIn, tagAnchors } from './sideAnchors'
import { chainsBySide, gridChain, sideChainNodes, type ChainEdges } from './sideChains'
import { apply, fine } from './transform'

/** Every layer of a section part, as drawn when left out. */
export interface SectionLayersResolved {
  readonly ground: boolean
  readonly levels: PartLevelSides
  readonly grids: boolean
  readonly chains: readonly SideChainAsked[]
  readonly openingTags: boolean
  readonly materials: boolean
  readonly caption: boolean
  readonly headroom: boolean
  readonly buildUps: boolean
}

export const SECTION_LAYER_DEFAULTS: SectionLayersResolved = { ground: true, levels: 'none', grids: false, chains: [], openingTags: false, materials: true, caption: false, headroom: false, buildUps: false }

/** The layers asked for, each left out taking its default. */
export function resolveSectionLayers(asked: SectionPartRequest['layers']): SectionLayersResolved {
  const given = asked ?? {}
  return {
    ground: given.ground ?? SECTION_LAYER_DEFAULTS.ground,
    levels: checkedLevelSides(given.levels),
    grids: given.grids ?? SECTION_LAYER_DEFAULTS.grids,
    chains: onceEach(given.chains),
    openingTags: given.openingTags ?? SECTION_LAYER_DEFAULTS.openingTags,
    materials: given.materials ?? SECTION_LAYER_DEFAULTS.materials,
    caption: given.caption ?? SECTION_LAYER_DEFAULTS.caption,
    headroom: given.headroom ?? SECTION_LAYER_DEFAULTS.headroom,
    buildUps: given.buildUps ?? SECTION_LAYER_DEFAULTS.buildUps,
  }
}

function layersOn(layers: SectionLayersResolved): Set<LayerName> {
  const on = new Set<LayerName>(['drawing'])
  if (layers.ground) on.add('ground')
  if (layers.levels !== 'none') on.add('levels')
  if (layers.grids) on.add('grids')
  if (layers.chains.length > 0) on.add('chains')
  if (layers.openingTags) on.add('openingTags')
  if (layers.materials) on.add('materials')
  if (layers.caption) on.add('caption')
  if (layers.headroom) on.add('headroom')
  if (layers.buildUps) on.add('buildUps')
  return on
}

const OUTSIDE: ReadonlySet<LayerName> = new Set(['levels', 'grids', 'chains', 'openingTags', 'caption', 'buildUps'])

/** The layer each element of the section's picture is in, by what it is. */
export const sectionLayerOf: LayerOf = (node) => {
  const part = node.attrs['data-part']
  if (part === undefined) return null
  switch (String(part)) {
    case 'grid-mark':
      return 'grids'
    case 'section-cut-part':
    case 'section-earth-hatch':
      return 'materials'
    case 'section-levels':
      return 'levels'
    case 'section-ground':
      return 'ground'
    case 'section-headroom-group':
      return 'headroom'
    case 'part-chains':
      return 'chains'
    case 'part-section-tags':
      return 'openingTags'
    case 'part-section-caption':
      return 'caption'
    case 'part-build-ups':
      return 'buildUps'
    case 'section-height-limits':
    case 'section-dimensions':
      return 'drop'
  }
  return null
}

/** The section asked, by the name its marks carry on the plans, in any case. */
function sectionNamed(plan: FloorPlan, given: unknown): { label: string; line: ReturnType<typeof sheetSectionLines>[number]['line'] } {
  const cuts = sheetSectionLines(plan)
  if (cuts.length === 0) throw new PartRefused(say('en', 'part.section.none'))
  const name = typeof given === 'string' ? given.trim() : ''
  const cut = cuts.find((c) => c.label === name) ?? cuts.find((c) => c.label.toLowerCase() === name.toLowerCase())
  if (cut === undefined) throw new PartRefused(say('en', 'part.section', { given: JSON.stringify(given) ?? 'nothing', sections: cuts.map((c) => c.label).join(', ') }))
  return cut
}

/** The chain of a kind running one way, of those the section works out. */
function sectionPick(chains: readonly SectionChain[], section: PlanSection): (kind: SideChainAsked['kind'], vertical: boolean) => DrawnChain[] {
  const of = (kind: SectionChain['kind']): DrawnChain[] => chains.filter((chain) => chain.kind === kind)
  return (kind, vertical) => {
    if (kind === 'overall') return vertical ? of('overall') : of('length')
    if (kind === 'openings') return vertical ? of('detail') : of('walls')
    if (kind === 'heights') return vertical ? (of('levels').length > 0 ? of('levels') : of('overall')) : []
    if (vertical) return []
    const grids = gridChain(section.gridMarks, section.bounds.min.y)
    return grids === null ? [] : [grids]
  }
}

/** A layer's thickness as a build-up note writes it: millimetres, or the plan's feet and inches. */
const thicknessText = (metres: number, units: Display): string => (units.length === 'ft-in' ? showLength(metres, units) : `${Math.round(metres * 1000)} mm`)

/** How far apart the lines of a note stand, and the gap between notes and from the building, in pixels. */
const NOTE_LINE_PX = TEXT_PX.dimension + 3
const NOTE_GAP_PX = 10

interface NoteDrawn {
  readonly id: string
  readonly name: string
  readonly lines: readonly string[]
  /** Where its first line stands and the point its leader marks, in the section's metres (y up). */
  readonly at: { readonly x: number; readonly y: number }
  readonly leader: { readonly x: number; readonly y: number }
}

/**
 * Each stated build-up the line cuts, named with its layers beside the building on its right,
 * past the level marks there, top down in the order its parts stand, a leader to the middle of the
 * first part made of it.
 */
function buildUpNotes(plan: FloorPlan, section: PlanSection, right: number, mpp: number, units: Display): NoteDrawn[] {
  const stated = new Map((plan.buildUps ?? []).map((b) => [b.id, b] as const))
  const parts = new Map<string, { minX: number; minY: number; maxX: number; maxY: number }>()
  for (const layer of sectionBuildUp(plan, section).layers) {
    if (layer.buildUp === undefined || !stated.has(layer.buildUp)) continue
    const key = `${layer.buildUp}\u0000${layer.part}\u0000${layer.id}`
    const box = parts.get(key)
    const xs = layer.ring.map((p) => p.x)
    const ys = layer.ring.map((p) => p.y)
    parts.set(key, { minX: Math.min(box?.minX ?? Infinity, ...xs), maxX: Math.max(box?.maxX ?? -Infinity, ...xs), minY: Math.min(box?.minY ?? Infinity, ...ys), maxY: Math.max(box?.maxY ?? -Infinity, ...ys) })
  }
  // The first part of each build-up, highest first.
  const firsts = new Map<string, { minX: number; minY: number; maxX: number; maxY: number }>()
  for (const [key, box] of parts) {
    const id = key.split('\u0000')[0]!
    const seen = firsts.get(id)
    if (seen === undefined || box.maxY > seen.maxY || (box.maxY === seen.maxY && box.minX < seen.minX)) firsts.set(id, box)
  }
  const order = [...firsts].sort((a, b) => b[1].maxY - a[1].maxY || a[0].localeCompare(b[0]))
  const x = right + NOTE_GAP_PX * mpp
  let y = section.bounds.max.y - TEXT_PX.dimension * mpp
  return order.map(([id, box]) => {
    const buildUp = stated.get(id)!
    const lines = [buildUp.name, ...buildUp.layers.map((layer) => `${thicknessText(layer.thickness, units)} ${layer.material}`)]
    const note = { id, name: buildUp.name, lines, at: { x, y }, leader: { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 } }
    y -= (lines.length * NOTE_LINE_PX + NOTE_GAP_PX) * mpp
    return note
  })
}

/** The notes as SVG, in the picture's frame (y down): each its words in pixels and a leader in the dimension pen. */
function noteNodes(notes: readonly NoteDrawn[], mpp: number, pen: number): SvgNode {
  const look = lookOf(SET_LOOK)
  return el('g', { 'data-part': 'part-build-ups' }, notes.map((note) =>
    el('g', { 'data-part': 'part-build-up', 'data-id': note.id }, [
      el('path', { 'data-part': 'part-build-up-leader', d: `M${fine(note.at.x - 2 * mpp)},${fine(-(note.at.y + (TEXT_PX.dimension * mpp) / 3))}L${fine(note.leader.x)},${fine(-note.leader.y)}`, fill: 'none', stroke: look.ink, 'stroke-width': lengthText(pen) }),
      el('circle', { 'data-part': 'part-build-up-point', cx: fine(note.leader.x), cy: fine(-note.leader.y), r: lengthText(1.5 * mpp), fill: look.ink }),
      el('g', { transform: `translate(${fine(note.at.x)} ${fine(-note.at.y)}) scale(${lengthText(mpp)})` }, note.lines.map((line, i) =>
        el('text', { x: 0, y: fine(i * NOTE_LINE_PX), fill: look.colors.dimensionText, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension, ...(i === 0 ? { 'font-weight': 'bold' } : {}) }, [line]))),
    ])))
}

/** The pixels the level marks take past the building's ends. */
function marksPast(nodes: readonly SvgNode[], from: number, to: number, mpp: number): { left: number; right: number } {
  const group = nodes.find((node) => node.attrs['data-part'] === 'section-levels')
  const ink = group === undefined ? null : inkBox([group])
  if (ink === null) return { left: 0, right: 0 }
  return { left: Math.max(0, (from - ink.minX) / mpp), right: Math.max(0, (ink.maxX - to) / mpp) }
}

/**
 * A section part: one cut at 1:N, upright, with its layers. `revision` is the plan file's
 * (CMD-41), written on the part.
 */
export function drawSectionPart(plan: FloorPlan, request: SectionPartRequest, revision: string): Part {
  const scale = checkedScale(request.scale)
  const turn = uprightTurn('section', request.turn)
  const layers = resolveSectionLayers(request.layers)
  const cut = sectionNamed(plan, request.section)
  const expanded = withPatterns(plan)
  const section = planSection(expanded, cut.line)
  const bounds = section.bounds
  const building = section.building ?? { from: bounds.min.x, to: bounds.max.x }
  const mpp = (PIXEL_MM * scale) / 1000
  const levelSides = layers.levels === 'none' ? 'auto' : layers.levels
  const around = sectionFraming(expanded, section, mpp, { dimensions: false, levelSides })
  const width = Math.max(1, Math.round(around.width / mpp))
  const height = Math.max(1, Math.round(around.height / mpp))
  const picture = sectionPicture(expanded, cut.line, { width, height, look: SET_LOOK, paperScale: scale, label: cut.label, dimensions: false, levelSides, headroom: layers.headroom, buildUps: layers.materials, span: { from: bounds.min.x, to: bounds.max.x } })
  const drawnMpp = picture.view.width / picture.width
  const shown = displayOfPicture(plan, {})
  const units: Display = { ...(shown ?? METRES), decimal: shown?.decimal ?? 'point' }
  const look = lookOf(SET_LOOK)
  const pen = lineMetres(look, drawnMpp, scale).width('elevationLevel')
  let nodes: SvgNode[] = [...picture.nodes]
  const marks = layers.levels === 'none' ? { left: 0, right: 0 } : marksPast(nodes, building.from, building.to, drawnMpp)
  // Each door and window the line cuts, tagged over its head.
  const schedule = scheduleMarkLabels(surveyPlan(plan)).openings
  if (layers.openingTags) {
    const lift = (TEXT_PX.dimension + 15) * drawnMpp
    const once = [...new Map(section.openings.map((o) => [o.id, o] as const)).values()]
    nodes.push(el('g', { 'data-part': 'part-section-tags' }, once.flatMap((o) => openingTagNodes({ id: o.id, type: o.type, u0: o.from, u1: o.to, bottom: o.head + lift }, schedule.get(o.id), drawnMpp, look, lengthText(pen)))))
  }
  // The chains asked, past the level marks on their side and over the grid bubbles.
  if (layers.chains.length > 0) {
    const bubbles = layers.grids ? inkBox(nodes.filter((node) => node.attrs['data-part'] === 'grid-mark')) : null
    const edges: ChainEdges = { left: building.from, right: building.to, bottom: bounds.min.y, top: bubbles === null ? bounds.max.y : Math.max(bounds.max.y, -bubbles.minY) }
    nodes.push(...sideChainNodes(chainsBySide(layers.chains, sectionPick(sectionChains(section), section)), edges, marks, drawnMpp, look, scale, units))
  }
  // The build-up notes, right of the building past its level marks and any chains there.
  const east = inkBox(nodes.filter((node) => node.attrs['data-part'] === 'part-chains' && node.attrs['data-side'] === 'e'))
  const notes = layers.buildUps ? buildUpNotes(expanded, section, Math.max(bounds.max.x, building.to + marks.right * drawnMpp, east?.maxX ?? -Infinity), drawnMpp, units) : []
  if (notes.length > 0) nodes.push(noteNodes(notes, drawnMpp, pen))
  // The caption: where the line runs, under the drawing and its chains.
  if (layers.caption) {
    const under = inkBox(nodes.filter((node) => node.attrs['data-part'] === 'part-chains' && node.attrs['data-side'] === 's'))
    const y = Math.max(-bounds.min.y, under?.maxY ?? -Infinity) + 18 * drawnMpp
    nodes.push(el('g', { 'data-part': 'part-section-caption', transform: `translate(${fine(bounds.min.x)} ${fine(y)}) scale(${lengthText(drawnMpp)})` }, [
      el('text', { x: 0, y: 0, fill: look.colors.labelSoft, 'font-family': look.colors.font, 'font-size': TEXT_PX.dimension }, [sectionLineWords(plan, section)]),
    ]))
  }
  nodes = nodes.filter((node) => node.attrs['data-part'] !== 'section-dimensions')
  const part = `section:${cut.label}`
  const laid = { part, revision, scale, turn, nodes, box: { minX: bounds.min.x, maxX: bounds.max.x, minY: -bounds.max.y, maxY: -bounds.min.y }, layerOf: sectionLayerOf, on: layersOn(layers), outside: OUTSIDE }
  const done = framed(laid)
  const seen = seenIn(done.nodes, done.fromPicture)
  const y = (level: number): number => fine(apply(done.toPart, { x: 0, y: level }).y)
  const x = (at: number): number => fine(apply(done.toPart, { x: at, y: 0 }).x)
  const ground = sectionGroundLine(section.ground, bounds.min.x, bounds.max.x)
  const roofs: NonNullable<SideAnchors['roofs']>[number][] = section.roofs.flatMap((r) => {
    const sloped = r.pitch !== undefined && r.pitch > 0 && r.eaves !== undefined && r.ridge !== undefined
    const lines: { line: 'top' | 'eaves' | 'ridge'; level: number }[] = sloped ? [{ line: 'eaves', level: r.eaves! }, { line: 'ridge', level: r.ridge! }] : [{ line: 'top', level: r.level }]
    return lines.map((l) => ({ floor: r.floor, line: l.line, level: l.level, y: y(l.level), from: x(r.from), to: x(r.to) }))
  })
  const caption = layers.caption ? captionAnchor(seen, 'part-section-caption') : undefined
  const anchors: SideAnchors = {
    ...drawingAnchors(done.toPart, { minX: bounds.min.x, maxX: bounds.max.x, minY: bounds.min.y, maxY: bounds.max.y }, done.size),
    ground: layers.ground && ground.length > 0 ? { y: y(section.ground.level), from: partPoint(done.toPart, { x: ground[0]![0], y: ground[0]![1] }), to: partPoint(done.toPart, { x: ground[ground.length - 1]![0], y: ground[ground.length - 1]![1] }) } : null,
    openings: [...new Map(section.openings.map((o) => [o.id, o] as const)).values()].map((o) => ({ id: o.id, type: o.type, mark: schedule.get(o.id) ?? null, box: partBox(done.toPart, [{ x: o.from, y: o.sill }, { x: o.to, y: o.head }]) })),
    ...(layers.levels === 'none' ? {} : { levels: levelAnchors(seen, 'section-levels') }),
    ...(layers.grids ? { grids: gridAnchors(seen) } : {}),
    ...(layers.chains.length > 0 ? { chains: chainAnchors(seen, layers.chains) } : {}),
    ...(layers.openingTags ? { tags: tagAnchors(seen, 'facade-opening-tag') } : {}),
    floors: section.levels.map((l) => ({ floor: l.floor, name: l.name, level: l.level, y: y(l.level), from: x(l.from ?? building.from), to: x(l.to ?? building.to) })),
    roofs,
    ...(notes.length > 0 ? { buildUps: notes.map((note) => ({ id: note.id, name: note.name, lines: note.lines, at: partPoint(done.toPart, note.at), leader: partPoint(done.toPart, note.leader) })) } : {}),
    ...(caption === undefined ? {} : { caption }),
  }
  return partFiles(laid, done, { drawing: true, ...layers }, anchors, null)
}
