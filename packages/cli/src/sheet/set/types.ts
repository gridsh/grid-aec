/**
 * SHT-70 (C24, C35): the wall, floor and roof types sheet of the construction set. Each type the
 * plan's parts take is drawn as a strip true to scale (1:10, or 1" = 1'-0" in the US template),
 * its layers hatched and named with their thicknesses and its total: a wall's layers side by side
 * from its outside face in, a slab's and a roof's stacked from the top down. Beside each wall
 * type, the hatch the plans draw its walls with (the same list and the same order the plans
 * read, `planWallMaterials`), and under it its quantity from the take-off (`wallTypeRuns`,
 * `buildUpRuns`): what the types sheet says is what the plans and the take-off say.
 *
 * A wall type is drawn when a wall takes it; a build-up when a wall names it as its own, or a
 * floor's slab or roof does. A plan none of whose parts takes one has no types sheet. The types
 * are the person's: Grid ships none but its three examples, named as such (`EXAMPLE_BUILD_UPS`).
 *
 * The drawing helpers here (a layered piece hatched by its material, a column of named layers with
 * their leaders) are the details' too (`details.ts`). Pure: a loaded plan in, pages out.
 */
import {
  buildUpMaterial,
  buildUpTotal,
  hatchLines,
  materialHatch,
  MATERIAL_HATCHES,
  planBuildUps,
  planFloors,
  planWallMaterials,
  planWallTypes,
  wallTypeHatchMaterial,
  wallTypeOf,
  type MaterialHatch,
  type Vec2,
} from '@ongrid/floorplan/geometry'
import { say, type Language, type MessageKey } from '@ongrid/floorplan/messages'
import type { BuildUp, BuildUpLayer, FloorPlan, WallType } from '@ongrid/floorplan/types/floorplan'
import { showLength, statedDisplay, type Display } from '@ongrid/floorplan/types/units'
import { PAPER_PENS, penSetFor } from '@ongrid/viewer/src/picture/look'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { buildUpRuns } from '../../quantities/buildUps'
import { wallTypeRuns } from '../../quantities/finishes'
import { surveyPlan } from '../../quantities/survey'
import { envelopeTakeoff } from '../../quantities/takeoff'
import { areaText, lengthText } from '../../quantities/units'
import { lead, scaleText, textNode, TEXT_MM, wrap, type MeasureText } from '../drawingSheet'
import type { SetContext, SetFamily } from './context'
import { SET_INK, SET_LOOK, SET_PAPER } from './look'
import { areaOf, framedNodes, type SetPage } from './page'
import { PANELLED_WIDTH, withPanel, type SetPanel } from './panel'
import { packed } from './viewport'

/** The scales the types are drawn at, in turn while one does not fit the paper: ISO, then US. */
export const TYPE_SCALES = { iso: [10, 20], us: [12, 24] } as const
/** How tall a wall's strip is, and how wide a slab's or a roof's, in paper millimetres. */
const WALL_STRIP_MM = 30
const FLAT_STRIP_MM = 50
/** The swatch of a wall type's hatch on the plans, in paper millimetres. */
const SWATCH_MM = { width: 14, height: 6 } as const
/** The leader's run past a drawing to its label, and the gap before the label's text, in millimetres. */
const LEADER_MM = 4
const LABEL_GAP_MM = 1.2
/** How wide a cell is at the least, in millimetres. */
const CELL_LEAST_MM = 60
/** Insulation's hatch, as a section draws it: its angle and its spacing on paper. */
const INSULATION = { angle: 135, spacing: 1 } as const

const n = (value: number): string => String(Math.round(value * 1000) / 1000)

// ---------------------------------------------------------------------------------------------
// What a layer is drawn as

/** A piece of a layer as drawn: its outline in paper millimetres, what it is and what it is called. */
export interface LayerPiece {
  readonly ring: readonly Vec2[]
  readonly material: string
  readonly kind: NonNullable<BuildUpLayer['kind']>
  /** Its label, once for the layer: `12.5 mm Board`. */
  readonly label?: string
  /** What it is a layer of, for the picture's data. */
  readonly of: string
}

/** A membrane as drawn: a line in paper millimetres. */
export interface MembraneLine {
  readonly line: readonly [Vec2, Vec2]
  readonly label?: string
  readonly of: string
}

/** The pens a drawing at a scale is drawn with, in paper millimetres. */
export function pensAt(scale: number): (typeof PAPER_PENS)[keyof typeof PAPER_PENS] {
  return PAPER_PENS[penSetFor(scale)]
}

/**
 * The hatch each layer material is drawn with: the plans' own hatch for a material the plans
 * hatch (`planWallMaterials`, in the plans' order), then the next for every other material in the
 * order the plan's build-ups name them, so a material reads the same on every sheet.
 */
export function layerHatches(plan: FloorPlan): (material: string) => MaterialHatch | null {
  const order = [...planWallMaterials(plan)]
  for (const buildUp of plan.buildUps ?? []) for (const layer of buildUp.layers) if (!order.includes(layer.material)) order.push(layer.material)
  for (const type of planWallTypes(plan).values()) if (type.material !== undefined && !order.includes(type.material)) order.push(type.material)
  const hatches = SET_LOOK.detail?.hatches ?? MATERIAL_HATCHES
  return (material) => materialHatch(order, material, hatches)
}

/** The lines of a hatch over a ring on paper, spaced as the plans space it. */
function hatchPath(ring: readonly Vec2[], hatch: MaterialHatch): string {
  const spacing = (SET_LOOK.detail?.hatchSpacing ?? 1.5) * hatch.spacing
  return hatch.angles.flatMap((angle) => hatchLines(ring, spacing, (angle * Math.PI) / 180)).map(([a, b]) => `M${n(a.x)},${n(a.y)}L${n(b.x)},${n(b.y)}`).join('')
}

/**
 * A layer's thickness as a set writes it: millimetres (to a tenth) in a metric set, inches and
 * their fractions in one in feet and inches.
 */
export function layerThickness(metres: number, display: Display): string {
  if (display.length === 'ft-in') return showLength(metres, { ...display, precision: Math.max(display.precision ?? 0, 3) }, { kind: 'height' })
  const text = String(Math.round(metres * 10000) / 10)
  return `${display.decimal === 'comma' ? text.replace('.', ',') : text} mm`
}

/** The pieces' elements: each solid, screed or covering layer hatched by its material, insulation as a section draws it, a cavity open; every outline fine; each membrane a heavier line. */
export function piecesNodes(pieces: readonly LayerPiece[], membranes: readonly MembraneLine[], hatchOf: (material: string) => MaterialHatch | null, scale: number): SvgNode[] {
  const pens = pensAt(scale)
  const out: SvgNode[] = []
  for (const piece of pieces) {
    const d = `${piece.ring.map((p, i) => `${i === 0 ? 'M' : 'L'}${n(p.x)},${n(p.y)}`).join('')}Z`
    const hatch = piece.kind === 'cavity' ? null : piece.kind === 'insulation' ? { angles: [INSULATION.angle], spacing: INSULATION.spacing / (SET_LOOK.detail?.hatchSpacing ?? 1.5) } : hatchOf(piece.material)
    const lines = hatch === null ? '' : hatchPath(piece.ring, hatch)
    out.push(el('g', { 'data-part': 'layer', 'data-kind': piece.kind, 'data-material': piece.material, 'data-of': piece.of }, [
      el('path', { d, fill: SET_PAPER, stroke: 'none' }),
      ...(lines === '' ? [] : [el('path', { 'data-part': 'layer-hatch', d: lines, fill: 'none', stroke: SET_INK, 'stroke-width': n(pens.finest) })]),
      el('path', { d, fill: 'none', stroke: SET_INK, 'stroke-width': n(pens.fine), 'stroke-linejoin': 'miter' }),
    ]))
  }
  for (const membrane of membranes) {
    const [a, b] = membrane.line
    out.push(el('path', { 'data-part': 'membrane', 'data-of': membrane.of, d: `M${n(a.x)},${n(a.y)}L${n(b.x)},${n(b.y)}`, fill: 'none', stroke: SET_INK, 'stroke-width': n(pens.medium) }))
  }
  return out
}

/** A label and the point its leader starts from, on paper. */
export interface Labelled {
  readonly at: Vec2
  readonly text: string
}

/**
 * Labels in a column to the right of a drawing whose right edge is `right`, one row each from
 * `top`, each with a leader from a dot at its point: what the sheet calls each layer.
 */
export function labelColumn(labels: readonly Labelled[], right: number, top: number, scale: number): { nodes: SvgNode[]; height: number; textX: number } {
  const pens = pensAt(scale)
  const row = lead(TEXT_MM.note)
  const textX = right + LEADER_MM + LABEL_GAP_MM
  // Top to bottom by where each leader starts, so the leaders cross as little as they can.
  const sorted = [...labels].sort((a, b) => a.at.y - b.at.y)
  const nodes = sorted.flatMap((label, i) => {
    const y = top + (i + 1) * row
    const mid = y - 0.35 * TEXT_MM.note
    return [
      el('circle', { 'data-part': 'leader-dot', cx: n(label.at.x), cy: n(label.at.y), r: n(Math.max(0.25, 2 * pens.finest)), fill: SET_INK, stroke: 'none' }),
      el('path', { 'data-part': 'leader', d: `M${n(label.at.x)},${n(label.at.y)}L${n(right + LEADER_MM * 0.5)},${n(mid)}L${n(right + LEADER_MM)},${n(mid)}`, fill: 'none', stroke: SET_INK, 'stroke-width': n(pens.finest) }),
      textNode(textX, y, TEXT_MM.note, label.text, { 'data-part': 'layer-label' }),
    ]
  })
  return { nodes, height: labels.length * row, textX }
}

// ---------------------------------------------------------------------------------------------
// The types the plan's parts take

export type TypeGroup = 'walls' | 'floors' | 'roofs'

/** One type as the sheet draws it. */
export interface TypeEntry {
  readonly group: TypeGroup
  /** Whether it is a named wall type (C24) or a build-up (C35). */
  readonly source: 'type' | 'buildUp'
  /** The wall type's or the build-up's id. */
  readonly id: string
  readonly name: string
  /** Its layers in order: a wall's from its outside face in, a slab's and a roof's from the top down. */
  readonly layers: readonly BuildUpLayer[]
  readonly total: number
  /** A wall's material the plans hatch it with, or null when they hatch it with none. */
  readonly hatched: string | null
  /** The wall types a build-up is the build-up of, by name. */
  readonly types: readonly string[]
  /** The floors whose slab or roof takes it, by name. */
  readonly floors: readonly string[]
}

/** The wall types the walls take, then the build-ups walls name as their own, the slabs' and the roofs', each once, in the plan's order. */
export function planTypeEntries(plan: FloorPlan): TypeEntry[] {
  const buildUps = planBuildUps(plan)
  const types = planWallTypes(plan)
  const walls = plan.walls.filter((wall) => wall.virtual !== true && wall.phase !== 'demolished')
  const taken = new Set(walls.flatMap((wall) => {
    const type = wallTypeOf(plan, wall)
    return type === null ? [] : [type.id]
  }))
  const out: TypeEntry[] = []
  const layersOf = (type: WallType): BuildUp['layers'] | null => {
    const buildUp = type.buildUp === undefined ? undefined : buildUps.get(type.buildUp)
    if (buildUp !== undefined) return buildUp.layers
    const thickness = type.thickness ?? walls.find((wall) => wallTypeOf(plan, wall)?.id === type.id)?.thickness
    return thickness === undefined || !(thickness > 0) ? null : [{ material: type.material ?? type.name, thickness }]
  }
  for (const type of types.values()) {
    if (!taken.has(type.id)) continue
    const layers = layersOf(type)
    if (layers === null) continue
    out.push({ group: 'walls', source: 'type', id: type.id, name: type.name, layers, total: layers.reduce((sum, l) => sum + l.thickness, 0), hatched: wallTypeHatchMaterial(plan, type), types: [], floors: [] })
  }
  const floors = planFloors(plan)
  const own = new Set(walls.flatMap((wall) => (wall.buildUp === undefined ? [] : [wall.buildUp])))
  const named = (field: 'slabBuildUp' | 'roofBuildUp', id: string): string[] => floors.filter((floor) => floor[field] === id).map((floor) => floor.name ?? floor.id)
  for (const buildUp of buildUps.values()) {
    const ofTypes = [...types.values()].filter((type) => type.buildUp === buildUp.id && taken.has(type.id)).map((type) => type.name)
    const entry = { source: 'buildUp' as const, id: buildUp.id, name: buildUp.name, layers: buildUp.layers, total: buildUpTotal(buildUp), types: ofTypes }
    if (own.has(buildUp.id)) out.push({ ...entry, group: 'walls', hatched: buildUpMaterial(buildUp), floors: [] })
    const slabs = named('slabBuildUp', buildUp.id)
    if (slabs.length > 0) out.push({ ...entry, group: 'floors', hatched: null, floors: slabs })
    const roofs = named('roofBuildUp', buildUp.id)
    if (roofs.length > 0) out.push({ ...entry, group: 'roofs', hatched: null, floors: roofs })
  }
  const order: Readonly<Record<TypeGroup, number>> = { walls: 0, floors: 1, roofs: 2 }
  return out.sort((a, b) => order[a.group] - order[b.group])
}

// ---------------------------------------------------------------------------------------------
// Drawing a type

/** A type's strip as pieces on paper, its top left at (0, 0): a wall's layers side by side, a slab's or a roof's stacked. */
export function stripPieces(entry: Pick<TypeEntry, 'group' | 'layers' | 'id'>, scale: number, display: Display): { pieces: LayerPiece[]; membranes: MembraneLine[]; width: number; height: number } {
  const k = 1000 / scale
  const total = entry.layers.reduce((sum, l) => sum + l.thickness, 0) * k
  const wall = entry.group === 'walls'
  const width = wall ? total : FLAT_STRIP_MM
  const height = wall ? WALL_STRIP_MM : total
  const pieces: LayerPiece[] = []
  const membranes: MembraneLine[] = []
  let at = 0
  for (const layer of entry.layers) {
    const t = layer.thickness * k
    const label = `${layerThickness(layer.thickness, display)} ${layer.material}`
    if (layer.thickness > 0) {
      const ring: Vec2[] = wall
        ? [{ x: at, y: 0 }, { x: at + t, y: 0 }, { x: at + t, y: height }, { x: at, y: height }]
        : [{ x: 0, y: at }, { x: width, y: at }, { x: width, y: at + t }, { x: 0, y: at + t }]
      pieces.push({ ring, material: layer.material, kind: layer.kind ?? 'solid', label, of: entry.id })
    } else {
      membranes.push({ line: wall ? [{ x: at, y: 0 }, { x: at, y: height }] : [{ x: 0, y: at }, { x: width, y: at }], label, of: entry.id })
    }
    at += t
  }
  return { pieces, membranes, width, height }
}

/** What a cell of the sheet draws, its size and its elements with its top left at (x, y). */
interface Cell {
  readonly width: number
  readonly height: number
  readonly nodes: (x: number, y: number) => SvgNode[]
}

const moved = (ring: readonly Vec2[], x: number, y: number): Vec2[] => ring.map((p) => ({ x: p.x + x, y: p.y + y }))

/** Where a piece's leader starts: its middle, or, on a wall's strip, its middle at the label's row. */
function middleOf(ring: readonly Vec2[]): Vec2 {
  const xs = ring.map((p) => p.x)
  const ys = ring.map((p) => p.y)
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
}

function typeCell(entry: TypeEntry, plan: FloorPlan, scale: number, language: Language, measure: MeasureText, display: Display, hatchOf: (material: string) => MaterialHatch | null, quantity: string | null): Cell {
  const s = (key: MessageKey, values?: Parameters<typeof say>[2]): string => say(language, key, values)
  const strip = stripPieces(entry, scale, display)
  const labels = [...strip.pieces, ...strip.membranes].filter((p) => p.label !== undefined)
  const labelWidth = Math.max(0, ...labels.map((p) => measure(p.label!, TEXT_MM.note)))
  const width = Math.max(CELL_LEAST_MM, strip.width + LEADER_MM + LABEL_GAP_MM + labelWidth)
  const titleLines = wrap(measure, entry.name, TEXT_MM.caption, width, true)
  const kindLine = s(`sheet.set.types.${entry.group}.one` as MessageKey)
  const head = lead(TEXT_MM.note) + titleLines.length * lead(TEXT_MM.caption) + 2
  const rows = labels.length * lead(TEXT_MM.note)
  const wall = entry.group === 'walls'
  const drawingHeight = Math.max(strip.height, rows + 1)
  const plansMaterial = wall ? entry.hatched : null
  const plansHatch = plansMaterial === null ? null : materialHatch(planWallMaterials(plan), plansMaterial, SET_LOOK.detail?.hatches ?? MATERIAL_HATCHES)
  const lines: string[] = [s('sheet.set.types.total', { thickness: layerThickness(entry.total, display) })]
  if (entry.types.length > 0) lines.push(s('sheet.set.types.ofTypes', { types: entry.types.join(', ') }))
  if (entry.group === 'floors') lines.push(s('sheet.set.types.slabOf', { floors: entry.floors.join(', ') }))
  if (entry.group === 'roofs') lines.push(s('sheet.set.types.roofOf', { floors: entry.floors.join(', ') }))
  if (quantity !== null) lines.push(quantity)
  const wrapped = lines.flatMap((line) => wrap(measure, line, TEXT_MM.note, width))
  const swatchHeight = wall ? SWATCH_MM.height + 2 : 0
  const height = head + drawingHeight + 2 + wrapped.length * lead(TEXT_MM.note) + swatchHeight + (wall ? lead(TEXT_MM.note) : 0)
  return {
    width,
    height,
    nodes: (x, y) => {
      const out: SvgNode[] = [textNode(x, y + TEXT_MM.note, TEXT_MM.note, kindLine, { 'data-part': 'type-kind' })]
      titleLines.forEach((line, i) => out.push(textNode(x, y + lead(TEXT_MM.note) + (i + 1) * lead(TEXT_MM.caption) - 0.3 * TEXT_MM.caption, TEXT_MM.caption, line, { 'font-weight': 600, 'data-part': 'type-title' })))
      const top = y + head
      const pieces = strip.pieces.map((p) => ({ ...p, ring: moved(p.ring, x, top) }))
      const membranes = strip.membranes.map((m) => ({ ...m, line: [moved([m.line[0]], x, top)[0]!, moved([m.line[1]], x, top)[0]!] as const }))
      out.push(...piecesNodes(pieces, membranes, hatchOf, scale))
      const pens = pensAt(scale)
      out.push(el('rect', { 'data-part': 'type-strip', 'data-type': entry.id, 'data-group': entry.group, x: n(x), y: n(top), width: n(strip.width), height: n(strip.height), fill: 'none', stroke: SET_INK, 'stroke-width': n(pens.cut) }))
      // Each layer named in a column, its leader from the layer: on a wall's strip at the label's row, so the leaders run level.
      // In the layers' order: a membrane before the layer that starts where it lies.
      const startOf = (p: LayerPiece | MembraneLine): number => ('ring' in p ? Math.min(...p.ring.map((q) => (wall ? q.x : q.y))) : wall ? p.line[0].x : p.line[0].y)
      const ordered = [...pieces, ...membranes].filter((p) => p.label !== undefined).map((p, i) => ({ p, i, start: startOf(p), membrane: 'line' in p }))
        .sort((a, b) => a.start - b.start || Number(b.membrane) - Number(a.membrane) || a.i - b.i).map((one) => one.p)
      const labelled: Labelled[] = ordered.map((p, i) => {
        const row = top + (i + 1) * lead(TEXT_MM.note) - 0.35 * TEXT_MM.note
        if ('ring' in p) {
          const middle = middleOf(p.ring)
          return { at: wall ? { x: middle.x, y: row } : { x: x + strip.width - LEADER_MM * 0.5 - (i % 3), y: middle.y }, text: p.label! }
        }
        const [a, b] = p.line
        return { at: wall ? { x: a.x, y: row } : { x: x + strip.width - LEADER_MM * 0.5, y: (a.y + b.y) / 2 }, text: p.label! }
      })
      out.push(...labelColumn(labelled, x + strip.width, top, scale).nodes)
      let line = top + drawingHeight + 2
      for (const text of wrapped) {
        line += lead(TEXT_MM.note)
        out.push(textNode(x, line - 0.3 * TEXT_MM.note, TEXT_MM.note, text, { 'data-part': 'type-note' }))
      }
      if (wall) {
        const sy = line + 2
        const ring: Vec2[] = [{ x, y: sy }, { x: x + SWATCH_MM.width, y: sy }, { x: x + SWATCH_MM.width, y: sy + SWATCH_MM.height }, { x, y: sy + SWATCH_MM.height }]
        const d = `${ring.map((p, i) => `${i === 0 ? 'M' : 'L'}${n(p.x)},${n(p.y)}`).join('')}Z`
        const hatch = plansHatch === null ? '' : hatchPath(ring, plansHatch)
        out.push(el('g', {
          'data-part': 'type-hatch',
          'data-type': entry.id,
          ...(plansMaterial === null ? {} : { 'data-material': plansMaterial }),
          ...(plansHatch === null ? {} : { 'data-angles': plansHatch.angles.join(' '), 'data-spacing': n(plansHatch.spacing) }),
        }, [
          el('path', { d, fill: SET_PAPER, stroke: 'none' }),
          ...(hatch === '' ? [] : [el('path', { d: hatch, fill: 'none', stroke: SET_INK, 'stroke-width': n(pens.finest) })]),
          el('path', { d, fill: 'none', stroke: SET_INK, 'stroke-width': n(pens.medium) }),
        ]))
        const words = plansMaterial === null ? s('sheet.set.types.noHatch') : s('sheet.set.types.hatch', { material: plansMaterial })
        out.push(textNode(x + SWATCH_MM.width + 2, sy + SWATCH_MM.height / 2 + 0.35 * TEXT_MM.note, TEXT_MM.note, words, { 'data-part': 'type-hatch-words' }))
      }
      return out
    },
  }
}

/** Each type's quantity, as the take-off gives it: a wall type's walls, length and face; a wall build-up's face. */
function quantities(plan: FloorPlan, display: Display, language: Language): (entry: TypeEntry) => string | null {
  const survey = surveyPlan(plan)
  const byType = new Map(wallTypeRuns(survey).map((run) => [run.type, run] as const))
  const byBuildUp = new Map(buildUpRuns(survey, envelopeTakeoff(survey)).map((run) => [run.buildUp, run] as const))
  return (entry) => {
    if (entry.group !== 'walls') return null
    if (entry.source === 'type') {
      const run = byType.get(entry.id)
      return run === undefined ? null : say(language, 'sheet.set.types.quantity', { count: run.count, length: lengthText(run.gross, display), area: areaText(run.face, display) })
    }
    const own = byBuildUp.get(entry.id)
    if (own === undefined || own.slabFloors.length + own.roofFloors.length > 0) return null
    return say(language, 'sheet.set.types.quantity.buildUp', { count: own.walls.length, area: areaText(own.area, display) })
  }
}

/** The note beside the title block, wrapped to its width. */
function notePanel(context: SetContext, scale: number): SetPanel {
  const words = say(context.language, 'sheet.set.types.note', { scale: scaleText(scale) })
  const lines = (width: number): string[] => wrap(context.measure, words, TEXT_MM.note, width)
  return {
    height: (width) => lines(width).length * lead(TEXT_MM.note) + 1,
    nodes: (x, y, width) => lines(width).map((line, i) => textNode(x, y + (i + 1) * lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, line, { 'data-part': 'types-note' })),
  }
}

function typesPages(context: SetContext): SetPage[] {
  const { loaded, language, measure, paper, settings } = context
  const plan = loaded.plan
  const entries = planTypeEntries(plan)
  if (entries.length === 0) return []
  const display = statedDisplay({ ...(plan.display ?? {}), language })
  const hatchOf = layerHatches(plan)
  const quantityOf = quantities(plan, display, language)
  const title = say(language, 'sheet.set.types.title')
  for (const scale of TYPE_SCALES[settings.template]) {
    const panel = notePanel(context, scale)
    const block = withPanel(PANELLED_WIDTH, (width) => context.block(title, scaleText(scale), width), panel)
    const area = areaOf(paper, block)
    const cells = entries.map((entry) => typeCell(entry, plan, scale, language, measure, display, hatchOf, quantityOf(entry)))
    const laid = packed(cells, area)
    if (laid.tooLarge.length > 0 && scale !== TYPE_SCALES[settings.template].at(-1)) continue
    return laid.pages.map((placed) => ({
      family: 'wall-types',
      title,
      scale: scaleText(scale),
      ratio: scale,
      paper,
      number: '',
      nodes: framedNodes(paper, block, placed.flatMap((one) => one.item.nodes(area.x + one.x, area.y + one.y))),
    }))
  }
  return []
}

export const typesFamily: SetFamily = { pages: typesPages }
