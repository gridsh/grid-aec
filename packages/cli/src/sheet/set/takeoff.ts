/**
 * SHT-68: the take-off sheets of the construction set, from the same lines as `grid_takeoff
 * by=wall`: every wall segment by the tag the plans print for it, with its type, height, centre
 * line, gross area and the openings off it by their schedule marks, then each of its faces under
 * it, with what it faces, its length and its net area; floor by floor. Then the totals by kind of
 * wall and by named wall type, under the rule they are measured by. Every figure in the set's
 * display units; no id of the plan's.
 *
 * A table longer than a sheet goes on over the next.
 */
import { say, type MessageKey } from '@ongrid/floorplan/messages'
import { areaIn, shownAreaUnit, showLength, statedDisplay, type Display } from '@ongrid/floorplan/types/units'
import { surveyPlan } from '../../quantities/survey'
import { wallTakeoff, type SegmentFace, type WallSegmentTakeoff, type WallSegmentTotal } from '../../quantities/takeoff'
import { wrap, lead, textNode } from '../drawingSheet'
import type { SetContext, SetFamily } from './context'
import { areaOf, framedNodes, type SetPage } from './page'
import { TABLE_TEXT, tableAreas, type SetColumn, type SetRow } from './table'

/** The gap under the rule's words, over the totals' table, in millimetres. */
const RULE_GAP = 4

/** SHT-99: each segment's row, by its tag's text's `data-part`, and the count of segments the totals print, for `grid ci` to hold to them. */
export const TAKEOFF_ROW_TAG = 'takeoff-row-tag'
export const TAKEOFF_SEGMENTS_COUNT = 'takeoff-segments-count'

/**
 * SHT-99: a segment's own height, as its areas are worked: its gross over its centre line, the
 * mean of its top under the roof (a gable's), never a height it states past what the roof leaves it.
 */
export function segmentHeight(row: Pick<WallSegmentTakeoff, 'gross' | 'length' | 'height'>): number {
  return row.length > 0 ? row.gross / row.length : row.height
}

/** An area in the display's unit, as a figure without its unit, and the unit's word. */
function areaWords(display: Display): { figure: (squareMetres: number) => string; unit: string } {
  const unit = shownAreaUnit(display)
  const decimals = unit === 'ft2' ? 0 : 2
  const mark = (text: string): string => (display.decimal === 'comma' ? text.replace('.', ',') : text)
  return { figure: (a) => mark(areaIn(a, display).toFixed(decimals)), unit: unit === 'm2' ? 'm²' : unit === 'ft2' ? 'sq ft' : unit }
}

function takeoffPages(context: SetContext): SetPage[] {
  const { loaded, language, measure } = context
  const plan = loaded.plan
  const display = statedDisplay({ ...(plan.display ?? {}), language })
  const length = (metres: number, kind: 'length' | 'height' = 'length'): string => showLength(metres, display, { kind })
  const area = areaWords(display)
  const s = (key: MessageKey, values?: Parameters<typeof say>[2]): string => say(language, key, values)
  const survey = surveyPlan(plan)
  const takeoff = wallTakeoff(survey)
  if (takeoff.segments.length === 0) return []
  const title = s('sheet.set.takeoff')
  const pages: SetPage[] = []
  // Each sheet titled in the title block and the drawing index: the segments' sheets, then the totals'.
  const page = (content: ReturnType<typeof tableAreas>[number], named = title): void => {
    pages.push({ family: 'take-off', title: named, scale: null, paper: context.paper, number: '', nodes: framedNodes(context.paper, context.block(named, null), content) })
  }
  const room = (id: string): string => survey.byId.get(id)?.facts.name || s('sheet.set.notKnown')
  const faceWords = (face: SegmentFace): string => (face.rooms.length > 0 ? face.rooms.map(room).join(', ') : s(face.outside ? 'sheet.set.takeoff.outside' : 'sheet.set.takeoff.noRoom'))
  const kindWord = (kind: string): string => s(`sheet.set.takeoff.kind.${kind}` as MessageKey)

  // Each segment, its faces under it; floor by floor, each floor's name over its walls.
  const several = new Set(takeoff.segments.map((row) => row.floor)).size > 1
  const columns: SetColumn[] = [
    { heading: s('sheet.set.takeoff.col.tag'), share: 1.1, part: TAKEOFF_ROW_TAG },
    { heading: s('sheet.set.col.type'), share: 2.6 },
    { heading: s('sheet.set.col.height'), share: 1.2, align: 'end' },
    { heading: s('sheet.set.takeoff.col.centre'), share: 1.3, align: 'end' },
    { heading: s('sheet.set.takeoff.col.gross', { unit: area.unit }), share: 1.3, align: 'end' },
    { heading: s('sheet.set.takeoff.col.openings', { unit: area.unit }), share: 2.4 },
    { heading: s('sheet.set.takeoff.col.face'), share: 2.6 },
    { heading: s('sheet.set.takeoff.col.length'), share: 1.3, align: 'end' },
    { heading: s('sheet.set.takeoff.col.net', { unit: area.unit }), share: 1.3, align: 'end' },
  ]
  const rows: SetRow[] = []
  takeoff.segments.forEach((row, i) => {
    if (several && takeoff.segments[i - 1]?.floor !== row.floor) rows.push({ total: true, cells: [row.floorName] })
    const openings = row.openings.map((o) => s('sheet.set.takeoff.opening', { mark: o.mark, area: area.figure(o.area) })).join(', ')
    const [first, second] = row.faces
    rows.push({ cells: [row.tag ?? s('sheet.set.notKnown'), row.typeName ?? kindWord(row.kind), length(segmentHeight(row), 'height'), length(row.length), area.figure(row.gross), openings, faceWords(first), length(first.length), area.figure(first.net)] })
    rows.push({ cells: ['', '', '', '', '', '', faceWords(second), length(second.length), area.figure(second.net)] })
  })
  const area0 = areaOf(context.paper, context.block(title, null))
  for (const content of tableAreas(measure, title, s('sheet.set.continued', { title }), columns, rows, area0)) page(content)

  // The totals by kind and by named type, under the rule they are measured by.
  const totalsTitle = s('sheet.set.takeoff.totals')
  const totalColumns: SetColumn[] = [
    { heading: s('sheet.set.takeoff.col.what'), share: 3.2 },
    { heading: s('sheet.set.takeoff.col.walls'), share: 1.1, align: 'end' },
    { heading: s('sheet.set.takeoff.col.segments'), share: 1.3, align: 'end' },
    { heading: s('sheet.set.takeoff.col.centre'), share: 1.5, align: 'end' },
    { heading: s('sheet.set.takeoff.col.netLength'), share: 1.5, align: 'end' },
    { heading: s('sheet.set.takeoff.col.gross', { unit: area.unit }), share: 1.5, align: 'end' },
    { heading: s('sheet.set.takeoff.col.net', { unit: area.unit }), share: 1.5, align: 'end' },
    { heading: s('sheet.set.takeoff.col.faceGross', { unit: area.unit }), share: 1.7, align: 'end' },
    { heading: s('sheet.set.takeoff.col.faceNet', { unit: area.unit }), share: 1.7, align: 'end' },
  ]
  const totalCells = (what: string, sum: WallSegmentTotal): string[] => [what, String(sum.count), String(sum.segments), length(sum.length), length(sum.netLength), area.figure(sum.gross), area.figure(sum.net), area.figure(sum.faceGross), area.figure(sum.faceNet)]
  const all = takeoff.byKind.reduce<WallSegmentTotal>((sum, k) => ({
    count: sum.count + k.count,
    segments: sum.segments + k.segments,
    length: sum.length + k.length,
    netLength: sum.netLength + k.netLength,
    gross: sum.gross + k.gross,
    net: sum.net + k.net,
    faceGross: sum.faceGross + k.faceGross,
    faceNet: sum.faceNet + k.faceNet,
  }), { count: 0, segments: 0, length: 0, netLength: 0, gross: 0, net: 0, faceGross: 0, faceNet: 0 })
  const totalRows: SetRow[] = [
    ...takeoff.byKind.map((k) => ({ cells: totalCells(kindWord(k.kind), k) })),
    { total: true, cells: totalCells(s('sheet.set.total'), all), parts: [undefined, undefined, TAKEOFF_SEGMENTS_COUNT] },
    ...takeoff.byType.map((t) => ({ cells: totalCells(s('sheet.set.takeoff.type', { name: t.name }), t) })),
  ]
  const ruleLines = wrap(measure, s('sheet.set.takeoff.rule'), TABLE_TEXT, area0.width)
  const ruleHeight = ruleLines.length * lead(TABLE_TEXT) + RULE_GAP
  const under = { ...area0, y: area0.y + ruleHeight, height: area0.height - ruleHeight }
  tableAreas(measure, totalsTitle, s('sheet.set.continued', { title: totalsTitle }), totalColumns, totalRows, under).forEach((content, i) => {
    page(i > 0 ? content : [
      ...ruleLines.map((line, k) => textNode(area0.x, area0.y + (k + 1) * lead(TABLE_TEXT) - 0.3 * TABLE_TEXT, TABLE_TEXT, line, { 'data-part': 'takeoff-rule' })),
      ...content,
    ], totalsTitle)
  })
  return pages
}

export const takeoffFamily: SetFamily = { pages: takeoffPages }
