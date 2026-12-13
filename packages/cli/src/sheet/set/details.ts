/**
 * SHT-70 (C35): the details sheets of the construction set: where the plan's parts meet, drawn
 * from their build-ups' layers at 1:10 (1" = 1'-0" in the US template), or 1:20 when a detail
 * does not fit the paper. Grid draws the layers where they meet and names each; the fixings,
 * flashings, falls and sizes are the builder's and the engineer's, and the model draws them in a
 * viewport of its own (C51, `viewport.ts`) printed with the details.
 *
 * The junctions are the plan's own, each kind once a pair of build-ups:
 *
 * - a wall base: an outside wall with a build-up on the lowest floor, on that floor's slab;
 * - eaves: an outside wall with a build-up under a floor's roof that names a build-up, at the
 *   roof's pitch and with its overhang;
 * - a window head and a window sill: a window in an outside wall with a build-up, its frame where
 *   the window is set in the wall (VEW-119), else in the middle;
 * - a threshold: a door in an outside wall with a build-up, on its floor's slab.
 *
 * A slab with no build-up is drawn as one solid of the floor's own slab thickness (Grid's when
 * it states none), named so. Each detail is drawn with the outside on the left: x across the
 * wall from its outside face, y up from the floor's finished level (or the wall's top, for the
 * eaves). A plan with no outside wall made of a build-up has no details sheet.
 *
 * Pure: a loaded plan in, pages out.
 */
import {
  buildUpTotal,
  limit,
  planFloors,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { say, type Language, type MessageKey } from '@ongrid/floorplan/messages'
import type { BuildUp, BuildUpLayer, FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { statedDisplay, type Display } from '@ongrid/floorplan/types/units'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { lead, scaleText, textNode, TEXT_MM, wrap, type MeasureText } from '../drawingSheet'
import type { SetContext, SetFamily } from './context'
import { SET_INK } from './look'
import { areaOf, framedNodes, type SetPage } from './page'
import { PANELLED_WIDTH, withPanel, type SetPanel } from './panel'
import { SHEET_UNIT_PART } from './sheetUnit'
import { labelColumn, layerHatches, layerLabel, layerThickness, pensAt, piecesNodes, unitLines, type Labelled, type LayerPiece, type MembraneLine } from './types'
import { packed, withScaleBar } from './viewport'

/** The scales the details are drawn at, in turn while one does not fit the paper: ISO, then US. */
export const DETAIL_SCALES = { iso: [10, 20], us: [12, 24] } as const
/** How far a detail shows a wall above a base or a head, below a sill or eaves, and a slab or roof in from the wall, in metres. */
const WALL_SHOWN = 0.5
const IN_SHOWN = 0.6
/** How wide a cell is at the least, in millimetres. */
const CELL_LEAST_MM = 70

import { planJunctions, type DetailJunction, type DetailKind } from './found'

export { DETAIL_KINDS, planJunctions, type DetailJunction, type DetailKind } from './found'


// ---------------------------------------------------------------------------------------------
// A junction's layers, in metres: x across the wall from its outside face, y up

interface MetrePiece { readonly ring: readonly Vec2[]; readonly layer: BuildUpLayer; readonly of: string }
interface MetreLine { readonly line: readonly [Vec2, Vec2]; readonly layer: BuildUpLayer; readonly of: string }

/** What a detail draws, in metres. */
export interface DetailGeometry {
  readonly pieces: readonly MetrePiece[]
  readonly membranes: readonly MetreLine[]
  /** A door's or window's frame, cut. */
  readonly frames: readonly (readonly Vec2[])[]
  /** Lines seen beyond the cut (a door's jamb), dashed. */
  readonly beyond: readonly (readonly [Vec2, Vec2])[]
  /** A window's outside sill. */
  readonly sills: readonly (readonly [Vec2, Vec2])[]
}

/**
 * A wall's layers side by side from its outside face (x = 0) in, each from the line `bottom` to
 * the line `top` (a height at each x), named once.
 */
function wallLayers(buildUp: BuildUp, bottom: (x: number) => number, top: (x: number) => number, of: string): { pieces: MetrePiece[]; membranes: MetreLine[] } {
  const pieces: MetrePiece[] = []
  const membranes: MetreLine[] = []
  let at = 0
  for (const layer of buildUp.layers) {
    const to = at + layer.thickness
    if (layer.thickness > 0) pieces.push({ ring: [{ x: at, y: bottom(at) }, { x: to, y: bottom(to) }, { x: to, y: top(to) }, { x: at, y: top(at) }], layer, of })
    else membranes.push({ line: [{ x: at, y: bottom(at) }, { x: at, y: top(at) }], layer, of })
    at = to
  }
  return { pieces, membranes }
}

/**
 * A slab's or a roof's layers stacked from the top down between `from` and `to` along x, under
 * the line `top` (its top face): each layer `slope` of a rise per metre, square to its face.
 */
function flatLayers(layers: readonly BuildUpLayer[], from: number, to: number, top: number, slope: number, of: string): { pieces: MetrePiece[]; membranes: MetreLine[] } {
  const pieces: MetrePiece[] = []
  const membranes: MetreLine[] = []
  // A thickness square to a sloped face is this much taller on the vertical.
  const tall = Math.sqrt(1 + slope * slope)
  const at = (x: number, depth: number): Vec2 => ({ x, y: top + slope * x - depth * tall })
  let depth = 0
  for (const layer of layers) {
    const next = depth + layer.thickness
    if (layer.thickness > 0) pieces.push({ ring: [at(from, next), at(to, next), at(to, depth), at(from, depth)], layer, of })
    else membranes.push({ line: [at(from, depth), at(to, depth)], layer, of })
    depth = next
  }
  return { pieces, membranes }
}

/** The slab under a base or a threshold: its build-up's layers, else one solid of its thickness. */
function slabLayers(junction: DetailJunction, language: Language, display: Display): readonly BuildUpLayer[] {
  if (junction.meets !== null) return junction.meets.layers
  return [{ material: say(language, 'sheet.set.detail.slabUnstated', { thickness: layerThickness(junction.slab, display) }), thickness: junction.slab }]
}

/** What a junction draws, in metres. */
export function detailGeometry(junction: DetailJunction, language: Language, display: Display): DetailGeometry {
  const total = buildUpTotal(junction.wall)
  const flat = (y: number) => (): number => y
  const none = { frames: [] as Vec2[][], beyond: [] as [Vec2, Vec2][], sills: [] as [Vec2, Vec2][] }
  switch (junction.kind) {
    case 'wall-base':
    case 'threshold': {
      const layers = slabLayers(junction, language, display)
      const depth = layers.reduce((sum, l) => sum + l.thickness, 0)
      const wall = wallLayers(junction.wall, flat(-depth), flat(junction.kind === 'wall-base' ? WALL_SHOWN : 0), 'wall')
      const slab = flatLayers(layers, total, total + IN_SHOWN, 0, 0, 'slab')
      if (junction.kind === 'wall-base') return { pieces: [...wall.pieces, ...slab.pieces], membranes: [...wall.membranes, ...slab.membranes], ...none }
      // The door: its frame on the slab, cut; its jamb seen beyond, dashed, as high as the wall shown.
      const frame = junction.frame ?? { from: 0, depth: total }
      const sill = limit('frameFace') / 2
      const frames = [[{ x: frame.from, y: 0 }, { x: frame.from + frame.depth, y: 0 }, { x: frame.from + frame.depth, y: sill }, { x: frame.from, y: sill }]]
      const beyond: [Vec2, Vec2][] = [[{ x: 0, y: 0 }, { x: 0, y: WALL_SHOWN }], [{ x: total, y: 0 }, { x: total, y: WALL_SHOWN }]]
      return { pieces: [...wall.pieces, ...slab.pieces], membranes: [...wall.membranes, ...slab.membranes], frames, beyond, sills: [] }
    }
    case 'eaves': {
      const slope = Math.tan(((junction.pitch ?? 0) * Math.PI) / 180)
      const roof = junction.meets!
      const depth = buildUpTotal(roof)
      // The roof's underside rises from the wall's outside face at its top (y = 0); its top face is
      // the roof's depth over it, square to the slope.
      const underside = (x: number): number => slope * x
      const top = depth * Math.sqrt(1 + slope * slope)
      const wall = wallLayers(junction.wall, flat(-WALL_SHOWN), underside, 'wall')
      const over = flatLayers(roof.layers, -(junction.overhang ?? 0), total + IN_SHOWN, top, slope, 'roof')
      return { pieces: [...wall.pieces, ...over.pieces], membranes: [...wall.membranes, ...over.membranes], ...none }
    }
    case 'window-head':
    case 'window-sill': {
      const frame = junction.frame ?? { from: 0, depth: total }
      const face = limit('frameFace')
      if (junction.kind === 'window-head') {
        const wall = wallLayers(junction.wall, flat(0), flat(WALL_SHOWN), 'wall')
        const frames = [[{ x: frame.from, y: -face }, { x: frame.from + frame.depth, y: -face }, { x: frame.from + frame.depth, y: 0 }, { x: frame.from, y: 0 }]]
        return { pieces: wall.pieces, membranes: wall.membranes, frames, beyond: [], sills: [] }
      }
      const wall = wallLayers(junction.wall, flat(-WALL_SHOWN), flat(0), 'wall')
      const frames = [[{ x: frame.from, y: 0 }, { x: frame.from + frame.depth, y: 0 }, { x: frame.from + frame.depth, y: face }, { x: frame.from, y: face }]]
      const sills: [Vec2, Vec2][] = [[{ x: -limit('sillProjection'), y: 0 }, { x: frame.from, y: 0 }]]
      return { pieces: wall.pieces, membranes: wall.membranes, frames, beyond: [], sills }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Drawing

interface Cell {
  readonly width: number
  readonly height: number
  readonly nodes: (x: number, y: number) => SvgNode[]
}

const n = (value: number): string => String(Math.round(value * 1000) / 1000)

function titleOf(junction: DetailJunction, language: Language): string {
  const wall = junction.wall.name
  const other = junction.meets?.name ?? say(language, 'sheet.set.detail.slab')
  const key: Readonly<Record<DetailKind, MessageKey>> = {
    'wall-base': 'sheet.set.detail.wallBase',
    eaves: 'sheet.set.detail.eaves',
    'window-head': 'sheet.set.detail.windowHead',
    'window-sill': 'sheet.set.detail.windowSill',
    threshold: 'sheet.set.detail.threshold',
  }
  return say(language, key[junction.kind], { wall, other })
}

/** A layer of a detail as drawn: its piece or membrane on paper, where its name's leader starts and where its words stand. */
export interface DetailLayerDrawn {
  readonly layer: LayerPiece | MembraneLine
  /** The build-up's layer it draws, with its thickness. */
  readonly built: BuildUpLayer
  readonly leader: Vec2
  readonly text: Vec2
}

/** A detail drawn on paper: its drawing, its labels' column, and where each layer and frame falls. */
export interface DetailDrawn {
  readonly detail: SvgNode
  readonly labels: SvgNode[]
  readonly layers: readonly DetailLayerDrawn[]
  readonly frames: readonly { readonly ring: readonly Vec2[]; readonly leader: Vec2; readonly text: Vec2 }[]
  /** The detail's own metres (x across the wall from its outside face, y up) to paper. */
  readonly paper: (p: Vec2) => Vec2
}

/** A detail laid out at a scale: its size on paper, its labels' words, and how to draw it with its top left at (x, top). */
export interface DetailLayout {
  readonly width: number
  readonly height: number
  readonly labels: readonly string[]
  readonly draw: (x: number, top: number) => DetailDrawn
}

/**
 * SHT-81: a junction's detail laid out at 1:N: its layers hatched, its frame, what is seen beyond
 * it and its sill, and each layer named in a column to its right, a leader to it. The details sheet
 * draws it in its cell and the detail's part alone (`parts/detailPart.ts`), so the two never differ.
 */
export function detailLayout(junction: DetailJunction, plan: FloorPlan, scale: number, language: Language, display: Display): DetailLayout {
  const shape = detailGeometry(junction, language, display)
  const hatchOf = layerHatches(plan)
  const points = [...shape.pieces.flatMap((p) => p.ring), ...shape.membranes.flatMap((m) => m.line), ...shape.frames.flat(), ...shape.beyond.flat(), ...shape.sills.flat()]
  const minX = Math.min(...points.map((p) => p.x))
  const maxX = Math.max(...points.map((p) => p.x))
  const minY = Math.min(...points.map((p) => p.y))
  const maxY = Math.max(...points.map((p) => p.y))
  const k = 1000 / scale
  const drawWidth = (maxX - minX) * k
  const drawHeight = (maxY - minY) * k
  // SHT-99: a layer with no thickness by its material alone, never a figure of 0 mm.
  const labelOf = (layer: BuildUpLayer): string => layerLabel(layer, display)
  // Each layer named once, the wall's then what it meets, then the frame.
  const named = [...shape.pieces, ...shape.membranes]
  const labels = [...named.map((p) => labelOf(p.layer)), ...(shape.frames.length > 0 ? [say(language, junction.kind === 'threshold' ? 'sheet.set.detail.doorFrame' : 'sheet.set.detail.windowFrame')] : [])]
  const draw = (x: number, top: number): DetailDrawn => {
    const paper = (p: Vec2): Vec2 => ({ x: x + (p.x - minX) * k, y: top + (maxY - p.y) * k })
    const pieces: LayerPiece[] = shape.pieces.map((p) => ({ ring: p.ring.map(paper), material: p.layer.material, kind: p.layer.kind ?? 'solid', label: labelOf(p.layer), of: p.of }))
    const membranes: MembraneLine[] = shape.membranes.map((m) => ({ line: [paper(m.line[0]), paper(m.line[1])], label: labelOf(m.layer), of: m.of }))
    const pens = pensAt(scale)
    const line = (a: Vec2, b: Vec2): string => `M${n(a.x)},${n(a.y)}L${n(b.x)},${n(b.y)}`
    const ring = (r: readonly Vec2[]): string => `${r.map((p, i) => `${i === 0 ? 'M' : 'L'}${n(p.x)},${n(p.y)}`).join('')}Z`
    const detail = el('g', { 'data-part': 'detail', 'data-kind': junction.kind, 'data-wall': junction.wall.id, ...(junction.meets === null ? {} : { 'data-meets': junction.meets.id }), 'data-scale': scale }, [
      ...piecesNodes(pieces, membranes, hatchOf, scale),
      ...shape.frames.map((r) => el('path', { 'data-part': 'detail-frame', d: ring(r.map(paper)), fill: 'none', stroke: SET_INK, 'stroke-width': n(pens.medium) })),
      ...shape.beyond.map(([a, b]) => el('path', { 'data-part': 'detail-beyond', d: line(paper(a), paper(b)), fill: 'none', stroke: SET_INK, 'stroke-width': n(pens.finest), 'stroke-dasharray': `${n(6 * pens.finest)} ${n(3 * pens.finest)}` })),
      ...shape.sills.map(([a, b]) => el('path', { 'data-part': 'detail-sill', d: line(paper(a), paper(b)), fill: 'none', stroke: SET_INK, 'stroke-width': n(pens.cut) })),
    ])
    const middle = (r: readonly Vec2[]): Vec2 => ({ x: r.reduce((s, p) => s + p.x, 0) / r.length, y: r.reduce((s, p) => s + p.y, 0) / r.length })
    const labelled: Labelled[] = [
      ...pieces.map((p) => ({ at: middle(p.ring), text: p.label! })),
      ...membranes.map((m) => ({ at: { x: (m.line[0].x + m.line[1].x) / 2, y: (m.line[0].y + m.line[1].y) / 2 }, text: m.label! })),
      ...(shape.frames.length > 0 ? [{ at: middle(shape.frames[0]!.map(paper)), text: labels.at(-1)! }] : []),
    ]
    const column = labelColumn(labelled, x + drawWidth, top, scale)
    const built = [...shape.pieces, ...shape.membranes].map((p) => p.layer)
    const layers = [...pieces, ...membranes].map((layer, i) => ({ layer, built: built[i]!, leader: labelled[i]!.at, text: column.places[i]! }))
    const frames = shape.frames.length === 0 ? [] : [{ ring: shape.frames[0]!.map(paper), leader: labelled.at(-1)!.at, text: column.places.at(-1)! }]
    return { detail, labels: column.nodes, layers, frames, paper }
  }
  return { width: drawWidth, height: drawHeight, labels, draw }
}

function detailCell(junction: DetailJunction, plan: FloorPlan, scale: number, language: Language, measure: MeasureText, display: Display, floorName: (id: string) => string): Cell {
  const layout = detailLayout(junction, plan, scale, language, display)
  const { labels } = layout
  const drawWidth = layout.width
  const drawHeight = layout.height
  const labelWidth = Math.max(0, ...labels.map((text) => measure(text, TEXT_MM.note)))
  const width = Math.max(CELL_LEAST_MM, drawWidth + 6 + labelWidth)
  const title = wrap(measure, titleOf(junction, language), TEXT_MM.caption, width, true)
  const where = wrap(measure, say(language, 'sheet.set.detail.where', { floors: junction.floors.map(floorName).join(', '), count: junction.walls.length }), TEXT_MM.note, width)
  const head = title.length * lead(TEXT_MM.caption) + 2
  const rows = labels.length * lead(TEXT_MM.note)
  const bodyHeight = Math.max(drawHeight, rows + 1)
  const height = head + bodyHeight + 2 + where.length * lead(TEXT_MM.note)
  return {
    width,
    height,
    nodes: (x, y) => {
      const out: SvgNode[] = title.map((line, i) => textNode(x, y + (i + 1) * lead(TEXT_MM.caption) - 0.3 * TEXT_MM.caption, TEXT_MM.caption, line, { 'font-weight': 600, 'data-part': 'detail-title' }))
      const top = y + head
      const drawn = layout.draw(x, top)
      out.push(drawn.detail, ...drawn.labels)
      where.forEach((text, i) => out.push(textNode(x, top + bodyHeight + 2 + (i + 1) * lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, text, { 'data-part': 'detail-where' })))
      return out
    },
  }
}

/** The note beside the title block, wrapped to its width. */
function notePanel(context: SetContext, scale: number, display: Display): SetPanel {
  const words = say(context.language, 'sheet.set.details.note', { scale: scaleText(scale) })
  const lines = (width: number): string[] => wrap(context.measure, words, TEXT_MM.note, width)
  const unit = (width: number): string[] => unitLines(display, context.language, context.measure, width)
  return {
    height: (width) => (lines(width).length + unit(width).length) * lead(TEXT_MM.note) + 1,
    nodes: (x, y, width) => [
      ...lines(width).map((line, i) => textNode(x, y + (i + 1) * lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, line, { 'data-part': 'details-note' })),
      ...unit(width).map((line, i) => textNode(x, y + (lines(width).length + i + 1) * lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, line, { 'data-part': SHEET_UNIT_PART })),
    ],
  }
}

function detailsPages(context: SetContext): SetPage[] {
  const { loaded, language, measure, paper, settings } = context
  const plan = loaded.plan
  const junctions = planJunctions(plan)
  if (junctions.length === 0) return []
  const display = statedDisplay({ ...(plan.display ?? {}), language })
  const floors = planFloors(plan)
  const floorName = (id: string): string => floors.find((floor) => floor.id === id)?.name ?? id
  const title = say(language, 'sheet.set.details.title')
  const scales = DETAIL_SCALES[settings.template]
  for (const scale of scales) {
    const block = withPanel(PANELLED_WIDTH, (width) => context.block(title, scaleText(scale), width), notePanel(context, scale, display))
    const { area, bar } = withScaleBar(areaOf(paper, block), scale, plan, language)
    const laid = packed(junctions.map((junction) => detailCell(junction, plan, scale, language, measure, display, floorName)), area)
    if (laid.tooLarge.length > 0 && scale !== scales.at(-1)) continue
    return laid.pages.map((placed) => ({
      family: 'details',
      title,
      scale: scaleText(scale),
      ratio: scale,
      paper,
      number: '',
      nodes: framedNodes(paper, block, [...placed.flatMap((one) => one.item.nodes(area.x + one.x, area.y + one.y)), ...bar]),
    }))
  }
  return []
}

export const detailsFamily: SetFamily = { pages: detailsPages }
