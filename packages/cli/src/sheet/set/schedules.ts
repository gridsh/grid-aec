/**
 * SHT-66: the schedules of the construction set, from the same rows as `grid_schedule`: the door
 * and window schedule (each opening by the mark the plans give it, its type, size, sill and the
 * rooms either side) and the room schedule (each room by its number on the plans, its name, use,
 * floor, net area and height, and SHT-72's floor, walls, ceiling and skirting finishes beside them
 * on a plan where a room states one, a dash where a room states none). Every figure in the set's
 * display units; no id of the plan's.
 * A schedule longer than a sheet goes on over the next.
 * SHT-74: on a plan with issues, a row that changed since the issue the clouds compare with is
 * marked with the revision's letter, in a first column of its own.
 */
import { planFloors } from '@ongrid/floorplan/geometry'
import { say, type Language, type MessageKey } from '@ongrid/floorplan/messages'
import { areaIn, shownAreaUnit, showLength, statedDisplay, type Display } from '@ongrid/floorplan/types/units'
import { labelOfUse } from '@ongrid/floorplan/messages'
import { ROOM_USES, type RoomUse } from '@ongrid/floorplan/types/floorplan'
import { openingSchedule, roomSchedule } from '../../quantities/schedule'
import { surveyPlan } from '../../quantities/survey'
import type { SetContext, SetFamily } from './context'
import { areaOf, framedNodes, type SetPage } from './page'
import { tableAreas, type SetColumn, type SetRow } from './table'

/** QAR-24: each row's mark in the door and window schedule, as its text's `data-part`, for `grid ci` to read. */
export const SCHEDULE_ROW_MARK = 'schedule-row-mark'
/** SHT-99: each row's number in the room schedule, as its text's `data-part`, for `grid ci` to count. */
export const ROOM_ROW_MARK = 'room-row-mark'
/** SHT-99: the count a schedule's total prints, as its text's `data-part`, for `grid ci` to hold to the rows: the rooms', the openings'. */
export const ROOMS_COUNT = 'rooms-count'
export const OPENINGS_COUNT = 'openings-count'

const capital = (text: string): string => (text === '' ? text : text[0]!.toUpperCase() + text.slice(1))

/** An area in the display's unit, as a figure without its unit, and the unit's word. SHT-75: the cover's areas print by it too. */
export function areaWords(display: Display): { figure: (squareMetres: number) => string; unit: string } {
  const unit = shownAreaUnit(display)
  const decimals = unit === 'ft2' ? 0 : unit === 'tsubo' ? 2 : 1
  const mark = (text: string): string => (display.decimal === 'comma' ? text.replace('.', ',') : text)
  return { figure: (a) => mark(areaIn(a, display).toFixed(decimals)), unit: unit === 'm2' ? 'm²' : unit === 'ft2' ? 'sq ft' : unit }
}

function useWord(use: string | null, language: Language): string {
  if (use === null) return ''
  return capital((ROOM_USES as readonly string[]).includes(use) ? labelOfUse(language, use as RoomUse) : use)
}

function schedules(context: SetContext): SetPage[] {
  const { loaded, language, measure, settings } = context
  const plan = loaded.plan
  const display = statedDisplay({ ...(plan.display ?? {}), language })
  const length = (metres: number, kind: 'length' | 'height' = 'length'): string => showLength(metres, display, { kind })
  const several = planFloors(plan).length > 1
  const survey = surveyPlan(plan)
  // SHT-99: on a plan that lists flats, each row of a room, door or window names its flat; the rooms in none are the common parts.
  const flatNames = new Map((plan.flats ?? []).map((f) => [f.id, f.name ?? f.id] as const))
  const flatWord = (flat: string | null | undefined): string => (flat == null ? s('sheet.set.flat.common') : flatNames.get(flat) ?? flat)
  const s = (key: MessageKey, values?: Parameters<typeof say>[2]): string => say(language, key, values)
  const pages: SetPage[] = []
  // SHT-74: the rows changed since the issue compared with, marked with the revision's letter.
  const clouds = context.revisions?.clouds ?? null
  const marked = (changed: readonly string[] | undefined, columns: readonly SetColumn[], rows: readonly SetRow[], marks: readonly (string | null)[]): { columns: readonly SetColumn[]; rows: readonly SetRow[] } => {
    if (clouds === null || changed === undefined || !marks.some((mark) => mark !== null && changed.includes(mark))) return { columns, rows }
    return {
      columns: [{ heading: s('sheet.set.index.revision'), share: 0.8 }, ...columns],
      rows: rows.map((row, i) => ({ ...row, cells: [marks[i] !== null && marks[i] !== undefined && changed.includes(marks[i]!) ? clouds.letter : '', ...row.cells] })),
    }
  }
  const tabled = (title: string, given: readonly SetColumn[], plain: readonly SetRow[], marks: readonly (string | null)[], changed: readonly string[] | undefined): void => {
    const { columns, rows } = marked(changed, given, plain, marks)
    const probe = context.block(title, null)
    const area = areaOf(context.paper, probe)
    for (const content of tableAreas(measure, title, s('sheet.set.continued', { title }), columns, rows, area)) {
      pages.push({ family: 'schedules', title, scale: null, paper: context.paper, number: '', nodes: framedNodes(context.paper, context.block(title, null), content) })
    }
  }

  if (settings.schedules.includes('doors-windows')) {
    const openings = openingSchedule(survey)
    const flatted = openings.rows.some((r) => r.flat !== undefined)
    if (openings.rows.length > 0) {
      const columns: SetColumn[] = [
        { heading: s('sheet.set.col.mark'), share: 1, part: SCHEDULE_ROW_MARK },
        { heading: s('sheet.set.col.type'), share: 2.4 },
        { heading: s('sheet.set.col.width'), share: 1.3, align: 'end' },
        { heading: s('sheet.set.col.height'), share: 1.3, align: 'end' },
        { heading: s('sheet.set.col.sill'), share: 1.3, align: 'end' },
        { heading: s('sheet.set.col.from'), share: 2.4 },
        { heading: s('sheet.set.col.to'), share: 2.4 },
        ...(several ? [{ heading: s('sheet.set.col.floor'), share: 2 }] : []),
        ...(flatted ? [{ heading: s('sheet.set.col.flat'), share: 2 }] : []),
      ]
      const rows: SetRow[] = openings.rows.map((r) => ({
        cells: [
          r.mark,
          capital(s((r.type === 'opening' || r.kind === null ? `sheet.type.${r.type}` : `sheet.kind.${r.type}.${r.kind}`) as MessageKey)),
          length(r.width),
          length(r.height, 'height'),
          r.type === 'window' ? length(r.sill, 'height') : s('sheet.set.notKnown'),
          r.between[0],
          r.between[1],
          ...(several ? [r.floorName] : []),
          ...(flatted ? [flatWord(r.flat)] : []),
        ],
      }))
      // SHT-99: the total counts the rows it closes, by their type.
      const c = { door: 0, window: 0, opening: 0 }
      const counted = (kind: 'door' | 'window' | 'opening', count: number): string => s(count === 1 ? `sheet.set.count.${kind}.one` : `sheet.set.count.${kind}`, { count })
      for (const r of openings.rows) c[r.type] += 1
      rows.push({ total: true, cells: [s('sheet.set.total'), s('sheet.set.total.openings', { doors: counted('door', c.door), windows: counted('window', c.window), openings: counted('opening', c.opening) })], parts: [undefined, OPENINGS_COUNT] })
      tabled(s('sheet.set.schedule.openings'), columns, rows, [...openings.rows.map((r) => r.mark), null], clouds?.changes.schedules.openings)
    }
  }

  if (settings.schedules.includes('rooms')) {
    const rooms = roomSchedule(survey)
    if (rooms.rows.length > 0) {
      const area = areaWords(display)
      // SHT-72: the room's own finishes, by the person's names, on a plan where a room states one.
      const finishes = rooms.rows.some((r) => r.finishes !== undefined)
      // SHT-99: a room's own height: none for outdoor space, from its lowest to its highest under a slope.
      const heightCell = (r: (typeof rooms.rows)[number]): string => {
        if (r.notCounted?.why === 'outdoor' || r.notCounted?.why === 'outside') return ''
        if (r.height === null) return s('sheet.set.notKnown')
        if (r.heights === undefined) return length(r.height, 'height')
        const [lowest, highest] = [length(r.heights.lowest, 'height'), length(r.heights.highest, 'height')]
        // The unit once, after the highest: 2.52 to 6.81 m.
        return lowest === highest ? highest : s('sheet.set.heightRange', { lowest: showLength(r.heights.lowest, display, { kind: 'height', unit: false }), highest })
      }
      const named = (finish: string | false | null | undefined): string => (finish === false ? s('sheet.set.finish.none') : finish == null ? s('sheet.set.finish.notStated') : finish)
      const flats = rooms.rows.some((r) => r.flat !== undefined)
      const columns: SetColumn[] = [
        { heading: s('sheet.set.col.number'), share: 1, part: ROOM_ROW_MARK },
        { heading: s('sheet.set.col.name'), share: 3.5 },
        { heading: s('sheet.set.col.use'), share: 2.5 },
        ...(several ? [{ heading: s('sheet.set.col.floor'), share: 2.2 }] : []),
        ...(flats ? [{ heading: s('sheet.set.col.flat'), share: 2.2 }] : []),
        { heading: s('sheet.set.col.area', { unit: area.unit }), share: 1.6, align: 'end' as const },
        { heading: s('sheet.set.col.height'), share: 1.6, align: 'end' as const },
        ...(finishes ? (['floorFinish', 'wallFinish', 'ceilingFinish', 'skirting'] as const).map((column) => ({ heading: s(`sheet.set.col.${column}`), share: 2.4 })) : []),
      ]
      const rows: SetRow[] = rooms.rows.map((r) => ({
        cells: [
          r.mark,
          r.name,
          useWord(r.use, language),
          ...(several ? [r.floorName] : []),
          ...(flats ? [flatWord(r.flat)] : []),
          r.area === null ? s('sheet.set.notKnown') : area.figure(r.area),
          heightCell(r),
          ...(finishes ? [named(r.finishes?.floor), named(r.finishes?.walls), named(r.finishes?.ceiling), named(r.finishes?.skirting)] : []),
        ],
      }))
      // SHT-99: the total counts the rows it closes; where some are in no total area (outdoor space, a void, a stair counted on the floor below), it says how many the area counts.
      const counted = rooms.rows.filter((r) => r.notCounted === undefined).length
      const all = s(rooms.rows.length === 1 ? 'sheet.set.total.rooms.one' : 'sheet.set.total.rooms', { count: rooms.rows.length })
      const count = counted === rooms.rows.length ? all : s('sheet.set.total.roomsCounted', { rooms: all, counted })
      rows.push({ total: true, cells: [s('sheet.set.total'), count, '', ...(several ? [''] : []), ...(flats ? [''] : []), area.figure(rooms.total.area), '', ...(finishes ? ['', '', '', ''] : [])], parts: [undefined, ROOMS_COUNT] })
      tabled(s('sheet.set.schedule.rooms'), columns, rows, [...rooms.rows.map((r) => r.mark), null], clouds?.changes.schedules.rooms)
    }
  }
  return pages
}

export const schedulesFamily: SetFamily = { pages: schedules }
