/**
 * SHT-91: one tag, one meaning, on Grid's own construction set. A tag the sheets draw names the
 * part its group says it is the tag of: a wall's tag the wall (`data-wall`), a door's, window's or
 * opening's its opening (`data-id`).
 *
 * - `sheet/tag-reused`: one tag text drawn for two different parts across the sheets, such as
 *   `W05` by one wall on a plan and by another on the next. It fails, once for each tag, naming
 *   two of the parts and the sheets it is drawn on.
 * - `sheet/tag-stem-clash`: a wall tag whose letters before its number are the letters of a door,
 *   window or opening mark the set prints or draws (`W17a` beside the window `W17`), or of a door,
 *   window or wall type id or build-up id of the plan read as a mark. It warns, once for each sheet,
 *   naming a wall tag and the mark it shares its letters with (a wall tag that reads as a mark with a
 *   segment's letter, `W17a` beside `W17`, when there is one, one beside its mark on the sheet
 *   first), and how many more wall tags of the sheet clash.
 *
 * Room numbers are no tags here. Pure: the sheets as printed in, findings out.
 */
import { markStem } from '@ongrid/floorplan/geometry/wallTags'
import { joined, name, said, type Value } from '@ongrid/floorplan/messages'
import { openingSchedule } from '../../quantities/schedule'
import { SCHEDULE_ROW_MARK } from '../../sheet/set/schedules'
import type { CiCheck, CiContext, CiSheet } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { builtSheets, sheetLabel, sheetWhere } from './sheetCommon'

/** How many sheets a line names before it counts the rest. */
const LISTED = 3

/** A wall tag's letters, its number and its segment's letter: `W`, `17`, `a` of `W17a`. */
const WALL_TAG = /^([A-Za-z]{1,3})(\d{1,4})([a-z]{0,2})$/

/** A part a tag stands for, as a line names it. */
function partSaid(context: CiContext, of: string, id: string): Value {
  return of === 'wall' ? said('thing.wall', { id: name(id) }) : context.opening(id)
}

/** The sheets a tag is drawn on, by their numbers. */
function sheetsSaid(sheets: readonly CiSheet[]): Value {
  const numbers = [...new Set(sheets.map((sheet) => sheet.number))]
  if (numbers.length <= LISTED) return said(numbers.length === 1 ? 'ci.tag.sheet' : 'ci.tag.sheets', { sheets: joined(numbers, 'join.comma', 'join.and') })
  return said('ci.tag.sheetsMore', { sheets: joined(numbers.slice(0, LISTED), 'join.comma', 'join.comma'), count: numbers.length - LISTED })
}

/** `sheet/tag-reused`: each tag text the sheets draw for more than one part. */
function reusedFindings(context: CiContext, sheets: readonly CiSheet[]): CiFinding[] {
  const drawn = new Map<string, Map<string, { of: string; id: string; sheets: CiSheet[] }>>()
  for (const sheet of sheets) {
    for (const text of sheet.printed.texts) {
      const tag = text.tag
      if (tag === undefined || tag.of === 'room' || tag.id === '') continue
      const parts = drawn.get(text.text) ?? new Map<string, { of: string; id: string; sheets: CiSheet[] }>()
      const key = `${tag.of === 'wall' ? 'wall' : 'opening'}:${tag.id}`
      const part = parts.get(key) ?? { of: tag.of === 'wall' ? 'wall' : 'opening', id: tag.id, sheets: [] }
      if (!part.sheets.includes(sheet)) part.sheets.push(sheet)
      parts.set(key, part)
      drawn.set(text.text, parts)
    }
  }
  const out: CiFinding[] = []
  for (const [text, parts] of drawn) {
    if (parts.size < 2) continue
    const [first, second] = [...parts.values()]
    out.push(finding({
      code: 'sheet/tag-reused',
      severity: 'fail',
      where: [...parts.values()].map((part) => part.id),
      about: said('ci.thing.tag', { tag: name(text) }),
      found: words(parts.size === 2 ? 'ci.found.tagReused' : 'ci.found.tagReusedMore', {
        first: partSaid(context, first!.of, first!.id),
        firstSheets: sheetsSaid(first!.sheets),
        second: partSaid(context, second!.of, second!.id),
        secondSheets: sheetsSaid(second!.sheets),
        count: parts.size - 2,
      }),
      fits: words('ci.fits.tagReused'),
      fix: fixOf('sheet/tag-reused'),
    }))
  }
  return out
}

/** `sheet/tag-stem-clash`: each sheet's wall tags in the letters of a mark. */
function stemFindings(context: CiContext, sheets: readonly CiSheet[]): CiFinding[] {
  const built = context.set.construction
  if (built === undefined || 'problem' in built) return []
  const plan = built.plan
  // The marks: the schedule's rows as the set prints them, the openings' tags it draws, the schedule Grid works out, and the plan's type ids.
  const marks = [
    ...sheets.flatMap((sheet) => sheet.printed.texts.filter((text) => text.parts[0] === SCHEDULE_ROW_MARK || (text.tag !== undefined && text.tag.of !== 'wall' && text.tag.of !== 'room')).map((text) => text.text)),
    ...openingSchedule(context.survey).rows.map((row) => row.mark),
    ...[...(plan.types?.walls ?? []), ...(plan.types?.doors ?? []), ...(plan.types?.windows ?? []), ...(plan.buildUps ?? [])].map((type) => type.id),
  ]
  const byStem = new Map<string, string[]>()
  for (const mark of new Set(marks)) {
    const stem = markStem(mark)
    if (stem !== null) byStem.set(stem, [...(byStem.get(stem) ?? []), mark])
  }
  const out: CiFinding[] = []
  for (const sheet of sheets) {
    const clashing: { tag: string; wall: string; stem: string; number: string }[] = []
    const seen = new Set<string>()
    for (const text of sheet.printed.texts) {
      if (text.tag?.of !== 'wall' || seen.has(text.text)) continue
      seen.add(text.text)
      const read = WALL_TAG.exec(text.text)
      if (read === null) continue
      const stem = read[1]!.toUpperCase()
      if (byStem.has(stem)) clashing.push({ tag: text.text, wall: text.tag.id, stem, number: read[2]! })
    }
    if (clashing.length === 0) continue
    // The pair to name: a wall tag that reads as a mark with its segment's letter (W17a, beside W17), else the first of each.
    // Of those, one beside its mark on the sheet first.
    const here = new Set(sheet.printed.texts.filter((text) => text.tag !== undefined && text.tag.of !== 'wall' && text.tag.of !== 'room').map((text) => text.text))
    const readsAs = (c: (typeof clashing)[number]): string | undefined => byStem.get(c.stem)!.find((mark) => mark === c.tag.replace(/[a-z]+$/, ''))
    const named = clashing.find((c) => here.has(readsAs(c) ?? '')) ?? clashing.find((c) => readsAs(c) !== undefined) ?? clashing[0]!
    const mark = readsAs(named) ?? byStem.get(named.stem)![0]!
    out.push(finding({
      code: 'sheet/tag-stem-clash',
      severity: 'warn',
      where: [sheetWhere(sheet), named.wall],
      about: sheetLabel(sheet),
      found: words(clashing.length === 1 ? 'ci.found.tagStemClash' : 'ci.found.tagStemClashMore', { tag: name(named.tag), mark: name(mark), stem: name(named.stem), count: clashing.length - 1 }),
      fits: words('ci.fits.tagStemClash'),
      fix: fixOf('sheet/tag-stem-clash'),
    }))
  }
  return out
}

export const sheetTagMeaningCheck: CiCheck = {
  name: words('ci.check.sheetTagMeaning'),
  sheets: true,
  run(context) {
    const sheets = builtSheets(context)
    return sheets === null ? [] : [...reusedFindings(context, sheets), ...stemFindings(context, sheets)]
  },
}
