/**
 * QAR-24: the tags the sheets draw against the schedules that list them. A door's, window's or
 * opening's tag drawn on any sheet is a row of the door and window schedule the set prints (else,
 * in a set that prints none, of the schedule Grid works out); a wall's tag is a line of the wall
 * take-off. Both ways, as the sheets print them:
 *
 * - `sheet/tag-unscheduled`: a tag drawn on a sheet that no row of its schedule holds. It fails,
 *   naming the tag, the sheets it is drawn on and the tags the schedule lists.
 * - `sheet/tag-undrawn`: a tag the schedule lists for a floor the set draws a plan of, on no
 *   sheet. It fails, naming the tag and the floor. A set with no floor plans draws no tags, and is
 *   not held to it.
 */
import { wallTags, wallTagsOn } from '@ongrid/floorplan/geometry/wallTags'
import { joined, name, said, type Value } from '@ongrid/floorplan/messages'
import { openingSchedule } from '../../quantities/schedule'
import { SCHEDULE_ROW_MARK } from '../../sheet/set/schedules'
import type { CiCheck, CiContext, CiSheet } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { builtSheets, textsSaid } from './sheetCommon'

/** How many sheets a line names before it counts the rest. */
const LISTED = 3

type Schedule = 'openings' | 'walls'

interface Drawn {
  readonly schedule: Schedule
  /** The part it is the tag of, by id. */
  readonly id: string
  readonly sheets: CiSheet[]
}

/** The sheets a tag is drawn on, by their numbers. */
function sheetsSaid(sheets: readonly CiSheet[]): Value {
  const numbers = [...new Set(sheets.map((sheet) => sheet.number))]
  if (numbers.length <= LISTED) return said(numbers.length === 1 ? 'ci.tag.sheet' : 'ci.tag.sheets', { sheets: joined(numbers, 'join.comma', 'join.and') })
  return said('ci.tag.sheetsMore', { sheets: joined(numbers.slice(0, LISTED), 'join.comma', 'join.comma'), count: numbers.length - LISTED })
}

/** The tags the sheets draw: each by its words, with the schedule it belongs to and the sheets it is on. */
function drawnTags(sheets: readonly CiSheet[]): Map<string, Drawn> {
  const drawn = new Map<string, Drawn>()
  for (const sheet of sheets) {
    for (const text of sheet.printed.texts) {
      const tag = text.tag
      if (tag === undefined || tag.of === 'room') continue
      const schedule: Schedule = tag.of === 'wall' ? 'walls' : 'openings'
      const key = `${schedule}:${text.text}`
      const kept = drawn.get(key)
      if (kept === undefined) drawn.set(key, { schedule, id: tag.id, sheets: [sheet] })
      else if (!kept.sheets.includes(sheet)) kept.sheets.push(sheet)
    }
  }
  return drawn
}

function tagFindings(context: CiContext, sheets: readonly CiSheet[]): CiFinding[] {
  const built = context.set.construction
  if (built === undefined || 'problem' in built) return []
  const plan = built.plan
  const rows = openingSchedule(context.survey).rows
  // The door and window schedule as the set prints it: its rows' marks.
  const printed = sheets.flatMap((sheet) => sheet.printed.texts.filter((text) => text.parts[0] === SCHEDULE_ROW_MARK).map((text) => text.text))
  const openings = printed.length > 0 ? printed : rows.map((row) => row.mark)
  const planFloors = new Set(sheets.filter((sheet) => sheet.family === 'plans' && sheet.floor !== undefined).map((sheet) => sheet.floor!))
  // The wall take-off: every wall's tag, of every floor.
  const walls = [...planFloors].flatMap((floor) => wallTagsOn(plan, floor))
  const listed: Record<Schedule, ReadonlySet<string>> = { openings: new Set(openings), walls: new Set(wallTags(plan).map((tag) => tag.tag)) }
  const scheduleSaid = (schedule: Schedule): Value => said(schedule === 'openings' ? 'ci.tag.openings' : 'ci.tag.walls')
  const drawn = drawnTags(sheets)
  const out: CiFinding[] = []
  for (const [key, tag] of drawn) {
    const text = key.slice(tag.schedule.length + 1)
    if (listed[tag.schedule].has(text)) continue
    out.push(finding({
      code: 'sheet/tag-unscheduled',
      severity: 'fail',
      where: tag.id === '' ? [] : [tag.id],
      about: said('ci.thing.tag', { tag: name(text) }),
      found: words('ci.found.tagUnscheduled', { sheets: sheetsSaid(tag.sheets), schedule: scheduleSaid(tag.schedule) }),
      fits: listed[tag.schedule].size === 0 ? words('ci.fits.tagNone', { schedule: scheduleSaid(tag.schedule) }) : words('ci.fits.tagListed', { schedule: scheduleSaid(tag.schedule), tags: textsSaid([...listed[tag.schedule]]) }),
      fix: fixOf('sheet/tag-unscheduled'),
    }))
  }
  // A tag listed for a floor the set draws a plan of, drawn on no sheet.
  if (planFloors.size > 0) {
    const floorOfMark = new Map(rows.map((row) => [row.mark, row] as const))
    for (const mark of new Set(openings)) {
      const row = floorOfMark.get(mark)
      if (row === undefined || !planFloors.has(row.floor) || drawn.has(`openings:${mark}`)) continue
      out.push(finding({
        code: 'sheet/tag-undrawn',
        severity: 'fail',
        where: [row.id],
        about: said('ci.thing.tag', { tag: name(mark) }),
        found: words('ci.found.tagUndrawn', { schedule: scheduleSaid('openings'), part: context.opening(row.id), floor: context.floor(row.floor) }),
        fits: words('ci.fits.tagUndrawn', { floor: context.floor(row.floor) }),
        fix: fixOf('sheet/tag-undrawn'),
      }))
    }
    for (const tag of walls) {
      if (drawn.has(`walls:${tag.tag}`)) continue
      out.push(finding({
        code: 'sheet/tag-undrawn',
        severity: 'fail',
        where: [tag.wall],
        about: said('ci.thing.tag', { tag: name(tag.tag) }),
        found: words('ci.found.tagUndrawn', { schedule: scheduleSaid('walls'), part: said('thing.wall', { id: name(tag.wall) }), floor: context.floor(tag.floor) }),
        fits: words('ci.fits.tagUndrawn', { floor: context.floor(tag.floor) }),
        fix: fixOf('sheet/tag-undrawn'),
      }))
    }
  }
  return out
}

export const sheetTagsCheck: CiCheck = {
  name: words('ci.check.sheetTags'),
  sheets: true,
  run(context) {
    const sheets = builtSheets(context)
    return sheets === null ? [] : tagFindings(context, sheets)
  },
}
