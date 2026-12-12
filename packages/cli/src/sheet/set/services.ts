/**
 * SHT-73: the lighting and sockets sheets of the construction set: each floor that has a light, a
 * switch, a socket or a data point on it (C30's kinds, `LIGHT_KINDS` and `SERVICE_KINDS`), drawn at
 * the plans' scale with every item where the plan places it, and a legend beside the title block:
 * each of those kinds placed on the floor, its symbol as the plan draws it, its name and how many
 * there are. A note says the sheet gives positions only. Nothing is sized and no circuit is drawn.
 *
 * A floor with none of those kinds has no such sheet; a plan with none has none at all.
 */
import { buildFloorPlan, planFloors, planForFloor, withPatterns, type PlanDrawing, type Vec2 } from '@ongrid/floorplan/geometry'
import { say, type Language, type MessageKey } from '@ongrid/floorplan/messages'
import { floorOf } from '@ongrid/floorplan/geometry'
import { LIGHT_KINDS, SERVICE_KINDS, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { lead, textNode, TEXT_MM, wrap, type MeasureText } from '../drawingSheet'
import { scaleText } from '../drawingPapers'
import type { SetContext, SetFamily } from './context'
import { SET_INK, SET_LOOK, SET_PAPER } from './look'
import type { SetPage } from './page'
import { PANELLED_WIDTH, withPanel, type SetPanel } from './panel'
import { PLAN_TURNS } from './plans'

/** The kinds the sheet is for, in the legend's order: the lights, then the electrical points. */
export const SERVICES_SHEET_KINDS: readonly string[] = [...LIGHT_KINDS, ...SERVICE_KINDS]

/** One line of a floor's legend: a kind placed there, its name, how many, and its symbol in its own frame. */
export interface LegendEntry {
  readonly kind: string
  readonly words: string
  readonly count: number
  readonly symbol: PlanDrawing['items'][number]['block']
}

const HEADING = 3
const SWATCH = 5
const ROW = 6.5
const n = (value: number): string => String(Math.round(value * 1000) / 1000)

/** The floors with a light or an electrical point on them, in the plan's order. */
export function servicesFloors(plan: FloorPlan): string[] {
  const kinds = new Set(SERVICES_SHEET_KINDS)
  const placed = new Set((plan.items ?? []).filter((item) => kinds.has(item.kind)).map((item) => floorOf(item)))
  return planFloors(plan).map((floor) => floor.id).filter((id) => placed.has(id))
}

/** The legend of a floor: each kind of the sheet's placed on it, in the legend's order, counted as the floor's drawing draws them. */
export function servicesLegend(plan: FloorPlan, floor: string, language: Language): LegendEntry[] {
  const drawing = buildFloorPlan(planForFloor(withPatterns(plan), floor))
  return SERVICES_SHEET_KINDS.flatMap((kind): LegendEntry[] => {
    const items = drawing.items.filter((item) => item.kind === kind && item.phase !== 'demolished')
    if (items.length === 0) return []
    return [{ kind, words: say(language, `drawing.key.point.${kind}` as MessageKey), count: items.length, symbol: items[0]!.block }]
  })
}

/** A symbol in its own frame drawn into a square `size` millimetres a side at (x, y), its rings in paper and its lines over them. */
function swatch(symbol: LegendEntry['symbol'], x: number, y: number, size: number): SvgNode[] {
  const points = [...symbol.rings.flat(), ...symbol.lines.flat()]
  if (points.length === 0) return []
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }
  const across = Math.max(box.maxX - box.minX, box.maxY - box.minY)
  if (!(across > 0)) return []
  const k = size / across
  const ox = x + (size - (box.maxX - box.minX) * k) / 2
  const oy = y + (size - (box.maxY - box.minY) * k) / 2
  // The plan's y is up and the paper's down.
  const at = (p: Vec2): string => `${n(ox + (p.x - box.minX) * k)},${n(oy + (box.maxY - p.y) * k)}`
  const path = (ring: readonly Vec2[], closed: boolean): string => `M${ring.map(at).join('L')}${closed ? 'Z' : ''}`
  return [
    ...symbol.rings.map((ring) => el('path', { d: path(ring, true), fill: SET_PAPER, stroke: SET_INK, 'stroke-width': '0.18', 'stroke-linejoin': 'round' })),
    ...symbol.lines.map((line) => el('path', { d: path(line, false), fill: 'none', stroke: SET_INK, 'stroke-width': '0.18' })),
  ]
}

/** The legend beside the title block: its heading, a row a kind, then the note. */
export function legendPanel(entries: readonly LegendEntry[], measure: MeasureText, language: Language): SetPanel {
  const note = say(language, 'sheet.set.services.note')
  const noteLines = (width: number): string[] => wrap(measure, note, TEXT_MM.note, width)
  return {
    height: (width) => lead(HEADING) + entries.length * ROW + 1 + noteLines(width).length * lead(TEXT_MM.note),
    nodes: (x, y, width) => {
      const rowsTop = y + lead(HEADING) + 1
      const notesTop = rowsTop + entries.length * ROW
      return [
        textNode(x, y + HEADING, HEADING, say(language, 'sheet.set.services.legend'), { 'font-weight': 600, 'data-part': 'legend-heading' }),
        ...entries.map((entry, i) => {
          const top = rowsTop + i * ROW
          const words = say(language, 'sheet.set.services.count', { kind: entry.words, count: entry.count })
          return el('g', { 'data-part': 'legend-entry', 'data-kind': entry.kind, 'data-count': entry.count }, [
            ...swatch(entry.symbol, x, top, SWATCH),
            textNode(x + SWATCH + 3, top + SWATCH / 2 + 0.35 * TEXT_MM.value, TEXT_MM.value, words),
          ])
        }),
        ...noteLines(width).map((line, i) => textNode(x, notesTop + (i + 1) * lead(TEXT_MM.note) - 0.3 * TEXT_MM.note, TEXT_MM.note, line, { 'data-part': 'services-note' })),
      ]
    },
  }
}

async function services(context: SetContext): Promise<SetPage[]> {
  const { loaded, settings, measure, language, date } = context
  const floors = servicesFloors(loaded.plan)
  if (floors.length === 0) return []
  const { drawingSheets } = await import('../drawingSheet')
  const named = planFloors(loaded.plan)
  const title = (floor: string): string => say(language, 'sheet.set.services.title', { floor: named.find((one) => one.id === floor)?.name ?? floor })
  const legends = new Map(floors.map((floor) => [floor, legendPanel(servicesLegend(loaded.plan, floor, language), measure, language)]))
  const scale = settings.scales.plan ?? context.planScale ?? undefined
  const set = drawingSheets(loaded, {
    paper: context.paper.name,
    split: true,
    roomSizes: false,
    ...(scale === undefined ? {} : { scale }),
    // SHT-88: turned a quarter, as the plans are, when it fits the paper at their scale only so.
    turns: PLAN_TURNS,
  }, {
    project: context.project,
    date,
    language,
    measure,
    plain: true,
    north: settings.north,
    orientation: 'landscape',
    blockWidth: PANELLED_WIDTH,
    block: (_words, width, floor, at) => {
      const own = (w: number) => context.block(title(floor), scaleText(at), w)
      const legend = legends.get(floor)
      return legend === undefined ? own(width) : withPanel(width, own, legend)
    },
    picture: { look: SET_LOOK, showDimensions: false },
  })
  return set.sheets.filter((sheet) => legends.has(sheet.floor)).map((sheet) => ({
    family: 'services',
    title: title(sheet.floor),
    scale: scaleText(sheet.scale),
    ratio: sheet.scale,
    paper: sheet.paper,
    nodes: sheet.nodes,
    number: '',
    floor: sheet.floor,
    ...(sheet.part === null ? {} : { part: sheet.part }),
  }))
}

export const servicesFamily: SetFamily = { pages: services }
