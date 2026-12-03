/**
 * ARE-122: the person's own total, the whole plan's gross area (`figures.plan_gross_area`), against the
 * drawing: asked, drawn, how far short or over, and where the drawn floor goes beyond the rooms.
 *
 * The gross area is `grid_areas`'s (`planAreas`), by the measure the figure names: gross internal
 * or gross external (ARE-9's `MEASURES`), else the one usual for the plan's place, else gross
 * internal, said as assumed. The drawn area is split floor by floor into
 *
 *     rooms (net less circulation) + circulation + walls + floor no room claims + the rest
 *
 * where the walls are every wall for gross external and the inner walls for gross internal, and
 * the rest (columns, rooms named outside, rooms that overlap) is said only when there is some.
 * A total names no rooms, so a line short of it says to grow what is drawn or ask the person,
 * never to add rooms the brief does not list.
 *
 * Pure: a plan's survey and a figure in, one line out.
 */
import { MEASURES, tolerance, type GrossMeasure } from '@ongrid/floorplan/geometry'
import { countryOf } from '@ongrid/floorplan/types/places'
import { say } from '@ongrid/floorplan/messages'
import { planAreas, type PlanAreas } from '../quantities/areas'
import { smallMetres } from '../quantities/units'
import type { Survey } from '../quantities/survey'
import type { FigureWish } from './brief'
import type { BriefLine } from './lines'

/** Where the drawn gross area goes, m²: the parts add up to it. */
export interface GrossSplit {
  readonly rooms: number
  readonly circulation: number
  readonly walls: number
  readonly unclaimed: number
  readonly rest: number
}

const n2 = (value: number): string => smallMetres(value)

/** The gross measure the figure is for, and what was assumed when it names none. */
function grossMeasure(wish: FigureWish, reader: PlanAreas['reader']): { measure: GrossMeasure; assumed: string | null } {
  if (wish.measure !== null) return { measure: wish.measure === 'gross_internal' ? 'grossInternal' : 'grossExternal', assumed: null }
  const usual = reader.chosen === 'country' && reader.gross.length === 1 ? reader.gross[0]! : null
  if (usual !== null) {
    const place = reader.country === null ? null : countryOf(reader.country)
    return { measure: usual, assumed: say('en', 'brief.gross.assumed.usual', { measure: MEASURES[usual].name.toLowerCase(), place: place?.name ?? reader.country ?? '' }) }
  }
  return { measure: 'grossInternal', assumed: say('en', 'brief.gross.assumed.none') }
}

/** Where the plan's gross area by `measure` goes, floor by floor; null when a floor has no walls to split it by. */
export function grossSplit(areas: PlanAreas, measure: GrossMeasure): GrossSplit | null {
  const drawn = measure === 'grossInternal' ? areas.grossInternal : areas.grossExternal
  if (drawn === null) return null
  let rooms = 0
  let circulation = 0
  let walls = 0
  let unclaimed = 0
  for (const floor of areas.floors) {
    if (floor.massing === true || floor.walls === null || floor.grossExternal === null || floor.grossInternal === null) return null
    rooms += floor.net - floor.circulation
    circulation += floor.circulation
    unclaimed += floor.unclaimed
    // Gross internal leaves out the outer walls: gross external less gross internal, less the rooms named outside.
    walls += measure === 'grossExternal' ? floor.walls : floor.walls - (floor.grossExternal - floor.grossInternal - floor.outsideRooms)
  }
  const rest = drawn - rooms - circulation - walls - unclaimed
  return { rooms, circulation, walls, unclaimed, rest: Math.abs(rest) < tolerance('areaReported') ? 0 : rest }
}

/** The line for a gross area figure: asked, drawn, the difference and where the drawn floor goes. */
export function planGrossAreaLine(survey: Survey, empty: boolean, wish: FigureWish): BriefLine {
  const within = wish.tolerance ?? tolerance('briefAbout') * 100
  const asked = String(wish.value)
  const word = wish.source === 'assumed' ? 'assumed' : 'asked'
  // CMD-122: the document the wish came from in the prefix, and why the drawing differs after the text, as every other line has them.
  const document = wish.document ?? null
  const drawnOtherwise = wish.drawnOtherwise ?? null
  const prefix = (state: BriefLine['state']): string => `${state} (${wish.level}${wish.source === 'assumed' ? ', assumed' : ''}${document === null ? '' : `, ${say('en', 'brief.document', { document: JSON.stringify(document) })}`}):`
  const otherwise = drawnOtherwise === null ? '' : ` ${say('en', 'brief.drawnOtherwise', { why: drawnOtherwise })}`
  const line = (state: BriefLine['state'], drawn: string | null, text: string): BriefLine => ({
    state, wish: wish.figure, level: wish.level, source: wish.source, quote: wish.quote, document, drawnOtherwise, asked: `about ${asked}`, drawn, unit: 'm²', parts: [],
    text: `${prefix(state)} ${text}${otherwise}`, where: `figures.${wish.figure}`,
  })
  if (empty) {
    const measure = wish.measure === 'gross_external' ? MEASURES.grossExternal.name : MEASURES.grossInternal.name
    return line('open', null, say('en', 'brief.gross.empty', { measure: measure.toLowerCase(), word, asked }))
  }
  const areas = planAreas(survey)
  const { measure, assumed } = grossMeasure(wish, areas.reader)
  const name = MEASURES[measure].name.toLowerCase()
  const tail = assumed === null ? '' : ` ${assumed}`
  const drawn = measure === 'grossInternal' ? areas.grossInternal : areas.grossExternal
  if (drawn === null) return line('open', null, `${say('en', 'brief.gross.open', { measure: name, word, asked, why: areas.grossWhy ?? '' })}${tail}`)
  const gap = wish.value - drawn
  const holds = Math.abs(gap) <= wish.value * (within / 100) + tolerance('areaEqual')
  const difference = Math.abs(gap) < tolerance('areaReported')
    ? say('en', 'brief.gross.even')
    : say('en', gap > 0 ? 'brief.gross.short' : 'brief.gross.over', { area: n2(Math.abs(gap)) })
  const parts = [say('en', 'brief.gross', { measure: name, word, asked, within: String(within), drawn: n2(drawn), difference })]
  const split = grossSplit(areas, measure)
  if (split === null) parts.push(say('en', 'brief.gross.noSplit'))
  else {
    const rest = split.rest === 0 ? '' : say('en', 'brief.gross.rest', { area: n2(split.rest) })
    parts.push(say('en', 'brief.gross.split', { rooms: n2(split.rooms), walls: n2(split.walls), circulation: n2(split.circulation), unclaimed: n2(split.unclaimed), rest }))
  }
  if (!holds) parts.push(say('en', gap > 0 ? 'brief.gross.short.hint' : 'brief.gross.over.hint'))
  return line(holds ? 'met' : 'missed', n2(drawn), `${parts.join(' ')}${tail}`)
}
