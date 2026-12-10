/**
 * SHT-66: the cover of the construction set: the project, the drawing index (every sheet that
 * follows, by its number, title, scale and revision, in the set's order), and the symbols and
 * abbreviations the set uses, each only when a sheet uses it. Made last, once every other sheet
 * is drawn and numbered; an index too long for one cover goes on over the next.
 */
import { buildFloorPlan, planFloors, planForFloor, withPatterns } from '@ongrid/floorplan/geometry'
import { say, type MessageKey } from '@ongrid/floorplan/messages'
import { el, type SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { lead, LINE, textNode, wrap } from '../drawingSheet'
import { sheetSectionLines } from '../sideDrawings'
import type { SetContext, SetFamily } from './context'
import { SET_INK, SET_PAPER } from './look'
import { areaOf, framedNodes, type SetArea, type SetPage } from './page'
import { tableAreas, TABLE_TEXT, type SetColumn, type SetRow } from './table'

const PROJECT_SIZE = 7
const HEADING = 4.5
const GLYPH = 10
const GAP = 10
const n = (value: number): string => String(Math.round(value * 1000) / 1000)

type SetSymbol = 'section' | 'interior' | 'north' | 'door' | 'window' | 'room' | 'scaleBar'

/** A symbol as the set draws it, in a `GLYPH`-millimetre box from (`x`, `y`). */
function glyph(symbol: SetSymbol, x: number, y: number): SvgNode[] {
  const cx = x + GLYPH / 2
  const cy = y + GLYPH / 2
  const stroke = { stroke: SET_INK, 'stroke-width': n(LINE.rule) }
  const mark = (text: string): SvgNode => textNode(cx, cy + 0.9, TABLE_TEXT, text, { 'text-anchor': 'middle', 'font-weight': 600 })
  switch (symbol) {
    case 'section':
      return [
        el('circle', { cx: n(cx - 1), cy: n(cy), r: 3, fill: SET_PAPER, ...stroke }),
        el('path', { d: `M${n(cx + 2)},${n(cy - 2)}L${n(cx + 4.5)},${n(cy)}L${n(cx + 2)},${n(cy + 2)}Z`, fill: SET_INK }),
        textNode(cx - 1, cy + 0.9, TABLE_TEXT, 'A', { 'text-anchor': 'middle', 'font-weight': 600 }),
      ]
    case 'interior':
      // SHT-72: a disc with an arrow at each wall drawn, each with its view's number.
      return [
        ...[[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => el('path', { d: `M${n(cx + dx! * 3.4)},${n(cy + dy! * 3.4)}L${n(cx + dx! * 1.2 - dy! * 1.2)},${n(cy + dy! * 1.2 + dx! * 1.2)}L${n(cx + dx! * 1.2 + dy! * 1.2)},${n(cy + dy! * 1.2 - dx! * 1.2)}Z`, fill: SET_INK })),
        el('circle', { cx: n(cx), cy: n(cy), r: 1.5, fill: SET_PAPER, ...stroke }),
        textNode(cx, cy - 3.9, TABLE_TEXT * 0.7, '1', { 'text-anchor': 'middle', 'font-weight': 600 }),
      ]
    case 'north':
      return [
        el('circle', { cx: n(cx), cy: n(cy + 1), r: 3.4, fill: 'none', ...stroke }),
        el('path', { d: `M${n(cx)},${n(cy - 1.9)}L${n(cx + 1.5)},${n(cy + 2.8)}L${n(cx)},${n(cy + 1.9)}L${n(cx - 1.5)},${n(cy + 2.8)}Z`, fill: SET_INK }),
        textNode(cx, cy - 3, TABLE_TEXT * 0.8, 'N', { 'text-anchor': 'middle', 'font-weight': 600 }),
      ]
    case 'door': return [mark('D1')]
    case 'window': return [mark('W1')]
    case 'room': return [mark('1')]
    case 'scaleBar':
      return Array.from({ length: 4 }, (_, i) => el('rect', { x: n(x + i * 2.5), y: n(cy - 0.8), width: 2.5, height: 1.6, fill: i % 2 === 0 ? SET_INK : SET_PAPER, ...stroke }))
  }
}

/** The symbols the set's sheets use, in the order the key lists them. */
function symbolsUsed(context: SetContext, others: readonly SetPage[]): SetSymbol[] {
  const { plan } = context.loaded
  const floors = planFloors(plan)
  const north = context.settings.north && floors.length > 0 && buildFloorPlan(planForFloor(withPatterns(plan), floors[0]!.id)).north !== null
  const doors = plan.openings.some((o) => o.type === 'door')
  const windows = plan.openings.some((o) => o.type === 'window')
  return [
    ...(sheetSectionLines(plan).length > 0 ? ['section' as const] : []),
    ...(others.some((page) => page.family === 'interior-elevations') ? ['interior' as const] : []),
    ...(north ? ['north' as const] : []),
    ...(doors ? ['door' as const] : []),
    ...(windows ? ['window' as const] : []),
    ...(plan.rooms.length > 0 ? ['room' as const] : []),
    'scaleBar' as const,
  ]
}

/** The key's two lists, symbols then abbreviations, laid in a column of `width` millimetres from (`x`, `y`). */
function keyNodes(context: SetContext, others: readonly SetPage[], x: number, y: number, width: number): SvgNode[] {
  const s = (key: MessageKey): string => say(context.language, key)
  const { plan } = context.loaded
  const out: SvgNode[] = [textNode(x, y + HEADING, HEADING, s('sheet.set.symbols'), { 'font-weight': 600 })]
  let top = y + lead(HEADING) + 2
  for (const symbol of symbolsUsed(context, others)) {
    out.push(...glyph(symbol, x, top))
    const lines = wrap(context.measure, s(`sheet.set.symbol.${symbol}` as MessageKey), TABLE_TEXT, width - GLYPH - 3)
    lines.forEach((line, i) => out.push(textNode(x + GLYPH + 3, top + GLYPH / 2 + 0.9 + i * lead(TABLE_TEXT), TABLE_TEXT, line)))
    top += Math.max(GLYPH, lines.length * lead(TABLE_TEXT) + 4)
  }
  top += 4
  const abbreviations: MessageKey[] = [
    ...(plan.openings.some((o) => o.type === 'door') ? ['sheet.set.abbr.door' as const] : []),
    ...(plan.openings.some((o) => o.type === 'window') ? ['sheet.set.abbr.window' as const] : []),
    ...(plan.openings.some((o) => o.type !== 'door' && o.type !== 'window') ? ['sheet.set.abbr.opening' as const] : []),
    ...(others.some((page) => page.scale === null) ? ['sheet.set.abbr.notToScale' as const] : []),
    'sheet.set.abbr.revision',
  ]
  out.push(textNode(x, top + HEADING, HEADING, s('sheet.set.abbreviations'), { 'font-weight': 600 }))
  top += lead(HEADING) + 2
  for (const key of abbreviations) {
    for (const line of wrap(context.measure, s(key), TABLE_TEXT, width)) {
      out.push(textNode(x, top + TABLE_TEXT, TABLE_TEXT, line))
      top += lead(TABLE_TEXT)
    }
  }
  return out
}

function cover(context: SetContext, others: readonly SetPage[]): SetPage[] {
  const s = (key: MessageKey): string => say(context.language, key)
  const title = s('sheet.set.cover')
  const block = context.block(title, null)
  const area = areaOf(context.paper, block)
  const projectLines = wrap(context.measure, context.project, PROJECT_SIZE, area.width * 0.62, true)
  const head = projectLines.map((line, i) => textNode(area.x, area.y + (i + 1) * lead(PROJECT_SIZE) - 0.3 * PROJECT_SIZE, PROJECT_SIZE, line, { 'font-weight': 600, 'data-part': 'cover-project' }))
  const below = area.y + projectLines.length * lead(PROJECT_SIZE) + GAP
  const indexWidth = area.width * 0.62
  const indexArea: SetArea = { x: area.x, y: below, width: indexWidth, height: area.y + area.height - below }
  const columns: SetColumn[] = [
    { heading: s('sheet.set.index.number'), share: 1.2 },
    { heading: s('sheet.set.index.title'), share: 4 },
    { heading: s('sheet.set.index.scale'), share: 1.8 },
    { heading: s('sheet.set.index.revision'), share: 0.8 },
  ]
  const revision = context.words?.revision ?? ''
  // SHT-74: each sheet's own letter, when the plan has issues.
  const rows: SetRow[] = others.map((page) => ({ cells: [page.number, page.title, page.scale ?? s('sheet.set.index.noScale'), page.revision ?? revision] }))
  const index = s('sheet.set.index')
  const areas = tableAreas(context.measure, index, say(context.language, 'sheet.set.continued', { title: index }), columns, rows, indexArea)
  const keyX = area.x + indexWidth + GAP
  return areas.map((content, i) => ({
    family: 'cover', title, scale: null, paper: context.paper, number: '',
    nodes: framedNodes(context.paper, block, [
      ...(i === 0 ? head : []),
      el('g', { 'data-part': 'drawing-index' }, content),
      ...(i === 0 ? [el('g', { 'data-part': 'set-key' }, keyNodes(context, others, keyX, below, area.x + area.width - keyX))] : []),
    ]),
  }))
}

export const coverFamily: SetFamily = { pages: cover }
