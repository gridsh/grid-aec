/**
 * SHT-79: a plan part: one floor of the plan drawn as a part (`contract.ts`), at any 1:N from 1 to
 * 1000, framed by the floor's own drawing or by every floor's at once, turned a quarter at a time,
 * with the layers asked for and no other.
 *
 * The floor is the picture the construction set draws (`planPicture`, in the set's black and white
 * look), with its text at the drafting table's heights at the scale: a picture pixel is
 * `PIXEL_MM` on the paper, as on a sheet. Each of its elements is put in its layer, and those of
 * no layer asked (the site, the north arrow, the notes, the marks of other drawings) are left out.
 * The frame is the box round the ink left: so a plan part holds its drawing and nothing round
 * it, and the plot never sets it. Text stays upright when the part is turned; a chain's figures
 * turn with their chain and read from the foot or the right of the paper.
 */
import { buildFloorPlan, computeBounds, planFloors, planForFloor, resolveFloor, sectionFrame, withPatterns, type Bounds, type DrawingMarks, type PlanDrawing } from '@ongrid/floorplan/geometry'
import { penFor } from '@ongrid/floorplan/geometry/drafting'
import { say } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { FRAME_MARGIN } from '@ongrid/viewer/src/canvas2d/viewport'
import { pictureFrame, planPicture, type PictureOptions } from '@ongrid/viewer/src/picture'
import { TEXT_PX } from '@ongrid/viewer/src/picture/look'
import { el, toSvg, type SvgChild, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { scheduleMarkLabels } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import { PIXEL_MM } from '../drawingSheet'
import { SET_LOOK, monochrome } from '../set/look'
import { sheetSectionLines } from '../sideDrawings'
import { planAnchors } from './anchors'
import { chainDimensions, type ChainDimension } from './chains'
import { LAYER_CLASS, PART_FRAMES, PART_LEVELS, PART_SCALE_LEAST, PART_SCALE_MOST, type LayerName, type Part, type PartAnchors, type PlanLayers, type PlanPartRequest } from './contract'
import { inkBox } from './ink'
import { fine, matrixText, partSize, planToPart, PART_TURNS, screenToPart, type Matrix, type PartTurn } from './transform'

/** A part asked for in a way Grid cannot draw: the message is one line and says what would do. */
export class PartRefused extends Error {
  override readonly name = 'PartRefused'
}

/** Every layer of a plan part, as drawn when left out. */
export interface ResolvedLayers {
  readonly names: boolean
  readonly areas: boolean
  readonly levels: 'none' | 'floor' | 'room'
  readonly openingTags: boolean
  readonly wallTags: boolean
  readonly roomNumbers: boolean
  readonly grids: boolean
  readonly chains: readonly { readonly kind: 'overall' | 'grids' | 'openings'; readonly side: 'n' | 'e' | 's' | 'w' }[]
  readonly sections: false | Readonly<Record<string, string>>
  readonly furniture: boolean
  readonly furnitureNumbers: boolean
}

export const PLAN_LAYER_DEFAULTS: ResolvedLayers = {
  names: true,
  areas: false,
  levels: 'none',
  openingTags: false,
  wallTags: false,
  roomNumbers: false,
  grids: false,
  chains: [],
  sections: false,
  furniture: true,
  furnitureNumbers: false,
}

/** The layers asked for, each left out taking its default. */
export function resolveLayers(asked: PlanLayers | undefined): ResolvedLayers {
  const given = asked ?? {}
  const sections = given.sections === undefined || given.sections === false ? false : given.sections === true ? {} : given.sections
  return {
    names: given.names ?? PLAN_LAYER_DEFAULTS.names,
    areas: given.areas ?? PLAN_LAYER_DEFAULTS.areas,
    levels: given.levels ?? PLAN_LAYER_DEFAULTS.levels,
    openingTags: given.openingTags ?? PLAN_LAYER_DEFAULTS.openingTags,
    wallTags: given.wallTags ?? PLAN_LAYER_DEFAULTS.wallTags,
    roomNumbers: given.roomNumbers ?? PLAN_LAYER_DEFAULTS.roomNumbers,
    grids: given.grids ?? PLAN_LAYER_DEFAULTS.grids,
    // The same chain asked twice is drawn once.
    chains: (given.chains ?? []).filter((chain, i, all) => all.findIndex((other) => other.kind === chain.kind && other.side === chain.side) === i),
    sections,
    furniture: given.furniture ?? PLAN_LAYER_DEFAULTS.furniture,
    furnitureNumbers: given.furnitureNumbers ?? PLAN_LAYER_DEFAULTS.furnitureNumbers,
  }
}

/** The layers drawn: walls, openings and swings always, the structure on a structure plan (SHT-81), and those asked. */
function layersOn(layers: ResolvedLayers, structure: boolean): ReadonlySet<LayerName> {
  const on: LayerName[] = structure ? ['walls', 'openings', 'swings', 'structure'] : ['walls', 'openings', 'swings']
  if (layers.names) on.push('names')
  if (layers.areas) on.push('areas')
  if (layers.levels !== 'none') on.push('levels')
  if (layers.openingTags) on.push('openingTags')
  if (layers.wallTags) on.push('wallTags')
  if (layers.roomNumbers) on.push('roomNumbers')
  if (layers.grids) on.push('grids')
  if (layers.chains.length > 0) on.push('chains')
  if (layers.sections !== false) on.push('sections')
  if (layers.furniture) on.push('furniture')
  if (layers.furniture && layers.furnitureNumbers) on.push('furnitureNumbers')
  return new Set(on)
}

/** The parts of a door's or a window's symbol: what is in them is the opening's, a swing its own layer. */
const OPENING_GROUPS: ReadonlySet<string> = new Set(['door-symbol', 'window-symbol', 'opening-detail', 'door-undecided'])

/** The layer each element of the floor's picture is in, by what it is; `drop` for what no plan part draws. A structure plan (SHT-81) draws the structure. */
function layerOfPart(node: SvgNode, structure: boolean): LayerName | 'drop' | null {
  const part = node.attrs['data-part']
  if (part === undefined) return null
  if (structure && part === 'structure') return 'structure'
  switch (String(part)) {
    case 'opening':
    case 'blocked-opening':
    case 'jamb':
    case 'door-leaf':
    case 'door-panel':
    case 'door-arrow':
    case 'window-face':
    case 'window-glass':
    case 'sill':
      return 'openings'
    case 'door-arc':
      return 'swings'
    case 'label':
    case 'size':
      return 'names'
    case 'area':
      return 'areas'
    case 'level-mark':
      return 'levels'
    case 'schedule-mark':
      return node.attrs['data-of'] === 'room' ? 'roomNumbers' : 'openingTags'
    case 'wall-tags':
      return 'wallTags'
    case 'grid':
      return 'grids'
    case 'dimension':
      return 'chains'
    case 'section-mark':
      return 'sections'
    case 'fixture':
    case 'demolished-fixture':
      return 'furniture'
    case 'furniture-number':
      return 'furnitureNumbers'
    // A plan part draws the building: the site, its context and the marks of the set's other
    // drawings are other parts' or the page's.
    case 'site':
    case 'context':
    case 'north-arrow':
    case 'north-arrow-turned':
    case 'elevation-mark':
    case 'interior-mark':
    case 'door-level-mark':
    case 'spot-level':
    case 'access':
    case 'setout-mark':
    case 'structure':
    case 'flat':
    case 'above':
    case 'assumed':
    case 'picked':
    case 'trace-image':
    case 'shadow':
      return 'drop'
  }
  const name = String(part)
  if (/^(note|sketch|fault|warning|undrawn|access|setout|step-level|stair-word)/.test(name)) return 'drop'
  return null
}

/**
 * One element and what is under it, each put in its layer by the class it carries; what names no
 * layer of its own is in `within`'s, the walls' at the top.
 */
function classed(node: SvgChild, on: ReadonlySet<LayerName>, structure: boolean, within: LayerName = 'walls'): { node: SvgChild | null; layers: Set<LayerName> } {
  if (typeof node === 'string') return { node, layers: new Set() }
  const own = layerOfPart(node, structure)
  // What no plan part draws, and a layer not asked for: the picture may draw it whatever it is asked, as a plan's grids.
  if (own === 'drop' || (own !== null && !on.has(own))) return { node: null, layers: new Set() }
  if (own !== null) return { node: { ...node, attrs: { ...node.attrs, class: LAYER_CLASS[own] } }, layers: new Set([own]) }
  const inner: LayerName = OPENING_GROUPS.has(String(node.attrs['data-part'] ?? '')) ? 'openings' : within
  const shapes = node.children.filter((child) => typeof child !== 'string')
  if (shapes.length === 0) return { node: { ...node, attrs: { ...node.attrs, class: LAYER_CLASS[inner] } }, layers: new Set([inner]) }
  const kids = node.children.map((child) => classed(child, on, structure, inner))
  const layers = new Set<LayerName>()
  for (const kid of kids) for (const layer of kid.layers) layers.add(layer)
  const children = kids.flatMap((kid) => (kid.node === null ? [] : [kid.node]))
  if (children.filter((child) => typeof child !== 'string').length === 0) return { node: null, layers }
  if (layers.size === 1) {
    // One layer under it: the class goes on this element, once.
    const [only] = [...layers]
    const plain = children.map((child) => (typeof child === 'string' ? child : withoutClass(child)))
    return { node: { ...node, attrs: { ...node.attrs, class: LAYER_CLASS[only!] }, children: plain }, layers }
  }
  return { node: { ...node, children }, layers }
}

function withoutClass(node: SvgNode): SvgNode {
  if (node.attrs['class'] === undefined) return node
  const attrs = { ...node.attrs }
  delete (attrs as Record<string, unknown>)['class']
  return { ...node, attrs }
}

/** Degrees a text is turned in its own frame by its `rotate(a)`, or 0. */
function ownAngle(node: SvgNode): number {
  const match = /rotate\(\s*(-?[\d.e+-]+)/.exec(String(node.attrs['transform'] ?? ''))
  return match === null ? 0 : Number(match[1])
}

/**
 * Each text as it reads on a part turned `turn` degrees clockwise: a chain's figure turned with
 * its chain, then half round if it would read from the top or the left of the paper; any other
 * text kept as it was on the drawing, so a room's name stays upright. Turned about its anchor.
 */
export function readable(node: SvgChild, turn: PartTurn): SvgChild {
  if (typeof node === 'string' || turn === 0) return node
  if (node.tag === 'text') {
    let back = -turn
    if (node.attrs['data-part'] === 'dimension-text') {
      const own = ownAngle(node)
      let reads = own + turn
      while (reads >= 90) reads -= 180
      while (reads < -90) reads += 180
      back = reads - own - turn
    }
    if (back === 0) return node
    const x = Number(node.attrs['x'] ?? 0)
    const y = Number(node.attrs['y'] ?? 0)
    const before = node.attrs['transform']
    const turnBack = `rotate(${back} ${Number.isFinite(x) ? x : 0} ${Number.isFinite(y) ? y : 0})`
    return { ...node, attrs: { ...node.attrs, transform: before === undefined ? turnBack : `${String(before)} ${turnBack}` } }
  }
  if (node.children.length === 0) return node
  return { ...node, children: node.children.map((child) => readable(child, turn)) }
}

/** How far a section head's sheet stands under its name, and its text's size, in picture pixels. */
const SHEET_BELOW_PX = 12

/** SHT-79: the sheet a section is drawn on, written under its name at both heads. */
function withSheets(nodes: readonly SvgNode[], sheets: Readonly<Record<string, string>>): SvgNode[] {
  return nodes.map((node) => {
    if (node.attrs['data-part'] !== 'section-mark') return node
    const sheet = sheets[String(node.attrs['data-label'] ?? '')]
    if (sheet === undefined || sheet.trim() === '') return node
    const children = node.children.map((child) => {
      if (typeof child === 'string' || child.attrs['data-part'] !== 'section-mark-head') return child
      const name = child.children.find((c): c is SvgNode => typeof c !== 'string' && c.tag === 'text')
      if (name === undefined) return child
      const { 'font-weight': _bold, ...style } = name.attrs
      void _bold
      const text = el('text', { ...style, 'data-part': 'section-mark-sheet', y: fine(Number(name.attrs['y'] ?? 0) + SHEET_BELOW_PX), 'font-size': TEXT_PX.dimension }, [sheet.trim()])
      return { ...child, children: [...child.children, text] }
    })
    return { ...node, attrs: { ...node.attrs, 'data-sheet': sheet.trim() }, children }
  })
}

/** The radius of a furniture number's circle, in millimetres on the paper. */
const NUMBER_RADIUS_MM = 2

/** The number of each kind of fixture and furniture: in the order the plan first places one, across every floor. */
export function furnitureNumbers(plan: FloorPlan): Map<string, number> {
  const numbers = new Map<string, number>()
  for (const item of plan.items ?? []) if (!numbers.has(item.kind)) numbers.set(item.kind, numbers.size + 1)
  return numbers
}

/** A circle with its kind's number in it at the middle of each fixture and piece of furniture. */
function numberNodes(drawing: PlanDrawing, numbers: ReadonlyMap<string, number>, scale: number, mpp: number): SvgNode[] {
  const r = (NUMBER_RADIUS_MM * scale) / 1000
  const pen = (penFor('dimension', scale) * scale) / 1000
  return drawing.items.flatMap((item) => {
    const number = numbers.get(item.kind)
    if (number === undefined) return []
    return [el('g', { 'data-part': 'furniture-number', 'data-id': item.id, 'data-kind': item.kind, 'data-number': number, transform: `translate(${fine(item.at.x)} ${fine(-item.at.y)})` }, [
      el('circle', { cx: 0, cy: 0, r: fine(r), fill: '#ffffff', stroke: '#000000', 'stroke-width': fine(pen) }),
      el('text', { x: 0, y: fine(0.36 * TEXT_PX.dimension * mpp), 'text-anchor': 'middle', 'font-size': fine(TEXT_PX.dimension * mpp), fill: '#000000', 'font-family': SET_LOOK.colors.font }, [String(number)]),
    ])]
  })
}

/** What the floor's picture is drawn with, and the dimensions it was given, by id. */
interface Drawn {
  readonly nodes: SvgNode[]
  readonly drawing: PlanDrawing
  readonly chains: readonly ChainDimension[]
  readonly mpp: number
  /** The box round the ink, in the picture's own frame (plan metres, y down); null when it is empty. */
  readonly ink: { minX: number; minY: number; maxX: number; maxY: number } | null
}

/** The elements with every one that is `part` taken out, wherever it is. */
function withoutPart(nodes: readonly SvgChild[], part: string): SvgChild[] {
  return nodes.flatMap((node): SvgChild[] => {
    if (typeof node === 'string') return [node]
    if (node.attrs['data-part'] === part) return []
    return [node.children.length === 0 ? node : { ...node, children: withoutPart(node.children, part) }]
  })
}

/**
 * SHT-81: a structure plan's own plan, made from the plan (`structurePlan`). It is passed in, not
 * imported, so the plan, elevation and section parts load without the set's sheets, which load
 * the checks that draw those parts.
 */
export type StructureOf = (plan: FloorPlan) => FloorPlan

/** The plan as the part draws it: without its fixtures and furniture when they are off, as on a structure plan. */
function drawnPlan(plan: FloorPlan, layers: ResolvedLayers, structure: StructureOf | null): FloorPlan {
  if (structure !== null) return structure(plan)
  if (layers.furniture || plan.items === undefined) return plan
  const { items: _items, ...rest } = plan
  void _items
  return rest as FloorPlan
}

/** Paper millimetres kept round what the picture frames before its ink is measured, so no label is placed against the view's edge. */
const ROOM_MM = 30

/** One floor's picture, laid out at the scale with the layers asked, its elements in their layers. */
function drawFloor(source: FloorPlan, floor: string, scale: number, turn: PartTurn, layers: ResolvedLayers, sheets: Readonly<Record<string, string>>, structure: StructureOf | null): Drawn {
  const plan = drawnPlan(source, layers, structure)
  const drawing = buildFloorPlan(planForFloor(withPatterns(plan), floor))
  const mpp = (PIXEL_MM * scale) / 1000
  const chains = chainDimensions(drawing, layers.chains)
  const schedule = layers.openingTags || layers.roomNumbers ? scheduleMarkLabels(surveyPlan(plan)) : null
  const marks: PictureOptions['marks'] = {
    levels: layers.levels !== 'none',
    schedule: schedule === null ? null : { rooms: layers.roomNumbers ? schedule.rooms : new Map(), openings: layers.openingTags ? schedule.openings : new Map() },
    sections: layers.sections === false ? [] : sheetSectionLines(source),
    doorLevels: false,
    elevations: false,
  }
  // `floor`: the level of the floor's largest room only, written once.
  const largest = [...drawing.rooms].sort((a, b) => b.area - a.area || a.id.localeCompare(b.id))[0]?.id
  const marksKept = (placed: DrawingMarks): DrawingMarks => ({ ...placed, spots: [], levels: layers.levels === 'floor' ? placed.levels.filter((mark) => mark.room === largest) : placed.levels })
  const base: PictureOptions = {
    floor,
    look: SET_LOOK,
    paperScale: scale,
    roomSizes: false,
    // A room's area is written under its name: with the names off, the names are taken out after.
    labels: { labelled: layers.names || layers.areas ? 'rooms' : 'none' },
    show: { title: false, key: false, notes: false, sketch: false, areas: layers.areas, swings: true, warnings: false, above: false, colourBy: null, footprints: false, wallTags: layers.wallTags },
    dimensionsOf: () => chains.map((chain) => chain.dimension),
    marks,
    marksKept,
  }
  // The view: what the picture frames with room round it, at exactly `mpp` metres a pixel.
  const around = pictureFrame(plan, base)
  const pad = (ROOM_MM * scale) / 1000
  const width = Math.max(1, Math.ceil((around.width + 2 * pad) / mpp))
  const height = Math.max(1, Math.ceil((around.height + 2 * pad) / mpp))
  const cx = (around.min.x + around.max.x) / 2
  const cy = (around.min.y + around.max.y) / 2
  // `planPicture` adds `FRAME_MARGIN` round the frame it is given: a frame that much smaller gives this view.
  const grow = 1 + 2 * FRAME_MARGIN
  const half = { x: (width * mpp) / grow / 2, y: (height * mpp) / grow / 2 }
  const frame = computeBounds([{ x: cx - half.x, y: cy - half.y }, { x: cx + half.x, y: cy + half.y }])
  const picture = planPicture(plan, { ...base, frame, width, height })
  const drawnMpp = picture.view.width / picture.width
  const named = layers.names ? picture.nodes : (withoutPart(picture.nodes, 'label') as SvgNode[])
  const marked = layers.sections === false ? named : withSheets(named, sheets)
  const numbered = layers.furniture && layers.furnitureNumbers ? [...marked, ...numberNodes(drawing, furnitureNumbers(source), scale, drawnMpp)] : marked
  const on = layersOn(layers, structure !== null)
  // Its text as it reads on the paper, so the ink is measured as it is printed.
  const nodes = monochrome(numbered.flatMap((node) => {
    const kept = classed(node, on, structure !== null).node
    return kept === null || typeof kept === 'string' ? [] : [readable(kept, turn) as SvgNode]
  }))
  return { nodes, drawing, chains, mpp: drawnMpp, ink: inkBox(nodes) }
}

/** The frame a box of the picture's own frame (y down) is, in plan metres (y up). */
const planBounds = (box: { minX: number; minY: number; maxX: number; maxY: number }): Bounds => computeBounds([{ x: box.minX, y: -box.maxY }, { x: box.maxX, y: -box.minY }])

/** Checks the request; throws `PartRefused` with one line. */
function checked(plan: FloorPlan, request: PlanPartRequest): { floor: string; scale: number; frame: 'building' | 'floors'; turn: PartTurn } {
  const { scale } = request
  if (!Number.isInteger(scale) || scale < PART_SCALE_LEAST || scale > PART_SCALE_MOST) throw new PartRefused(say('en', 'part.scale', { least: PART_SCALE_LEAST, most: PART_SCALE_MOST, given: String(scale) }))
  const turn = request.turn ?? 0
  if (!(PART_TURNS as readonly number[]).includes(turn)) throw new PartRefused(say('en', 'part.turn', { given: String(turn) }))
  const frame = request.frame ?? 'floors'
  if (!(PART_FRAMES as readonly string[]).includes(frame)) throw new PartRefused(say('en', 'part.frame', { given: String(frame) }))
  const levels = request.layers?.levels
  if (levels !== undefined && !(PART_LEVELS as readonly string[]).includes(levels)) throw new PartRefused(say('en', 'part.levels', { given: String(levels) }))
  const floors = planFloors(plan)
  if (request.floor !== undefined && !floors.some((f) => f.id === request.floor)) throw new PartRefused(say('en', 'part.floor', { given: request.floor, floors: floors.map((f) => f.id).join(', ') }))
  return { floor: resolveFloor(plan, request.floor), scale, frame, turn: turn as PartTurn }
}

/** The layers drawn, as the anchors list them. */
function layersAnswered(layers: ResolvedLayers): Record<string, unknown> {
  return { walls: true, openings: true, swings: true, ...layers, sections: layers.sections === false ? false : Object.keys(layers.sections).length === 0 ? true : layers.sections }
}

/** A floor drawn as a part: its files, the floor drawn and the map from its picture to the part. */
export interface FloorPart extends Part {
  readonly drawing: PlanDrawing
  readonly fromPicture: Matrix
}

/**
 * A plan part: one floor at 1:N, framed, turned and layered as asked. `revision` is the plan file's
 * (CMD-41), written on the part so a page can tell the plan it was drawn from.
 */
export function drawPlanPart(plan: FloorPlan, request: PlanPartRequest, revision: string): Part {
  const { svg, anchors } = drawFloorPart(plan, request, revision, null)
  return { svg, anchors }
}

/**
 * A floor's part: its plan, or with `structure` its structure plan (SHT-81) drawn from what it makes,
 * without its furniture and with its structure, its anchors a plan's.
 */
export function drawFloorPart(plan: FloorPlan, request: PlanPartRequest, revision: string, structure: StructureOf | null): FloorPart {
  const { floor, scale, frame: framing, turn } = checked(plan, request)
  const layers = resolveLayers(request.layers)
  const sheets = layers.sections === false ? {} : layers.sections
  const drawn = drawFloor(plan, floor, scale, turn, layers, sheets, structure)
  if (drawn.ink === null) throw new PartRefused(say('en', 'part.empty', { floor }))
  // `floors`: the box round every floor's ink, drawn with the same layers, so the floors register.
  const boxes = framing === 'building'
    ? [drawn.ink]
    : planFloors(plan).flatMap((other) => {
        if (other.id === floor) return [drawn.ink!]
        const ink = drawFloor(plan, other.id, scale, turn, layers, sheets, structure).ink
        return ink === null ? [] : [ink]
      })
  const box = { minX: Math.min(...boxes.map((b) => b.minX)), minY: Math.min(...boxes.map((b) => b.minY)), maxX: Math.max(...boxes.map((b) => b.maxX)), maxY: Math.max(...boxes.map((b) => b.maxY)) }
  const frame = planBounds(box)
  const size = partSize(frame, scale, turn)
  const toPart = planToPart(frame, scale, turn)
  const fromPicture = screenToPart(toPart)
  const { nodes } = drawn
  const part = `${structure !== null ? 'structure' : 'plan'}:${floor}`
  const north = drawn.drawing.north === null ? null : fine(((((-drawn.drawing.north.turn * 180) / Math.PI + turn) % 360) + 360) % 360)
  const group = el('g', { 'data-grid-part': part, 'data-grid-plan': revision, 'data-grid-scale': scale, transform: matrixText(fromPicture) }, nodes)
  const root = el('svg', { xmlns: 'http://www.w3.org/2000/svg', width: `${size.width}mm`, height: `${size.height}mm`, viewBox: `0 0 ${size.width} ${size.height}` }, [group])
  const anchors: PartAnchors = {
    part,
    plan: revision,
    scale,
    turn,
    size,
    frame: { minX: fine(frame.min.x), minY: fine(frame.min.y), maxX: fine(frame.max.x), maxY: fine(frame.max.y) },
    transform: toPart,
    north: north === 360 ? 0 : north,
    layers: layersAnswered(layers),
    anchors: planAnchors(plan, drawn.drawing, nodes, fromPicture, toPart, { layers, chains: drawn.chains, sections: layers.sections === false ? [] : sheetSectionLines(plan).map((cut) => ({ name: cut.label, look: sectionFrame(cut.line).look })) }),
  }
  return { svg: `${toSvg(root)}\n`, anchors, drawing: drawn.drawing, fromPicture }
}
