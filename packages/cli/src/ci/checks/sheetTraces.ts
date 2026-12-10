/**
 * QAR-24: no software trace on a sheet (`sheet/software-trace`). A sheet is the firm's drawing: it
 * prints the plan's names and the firm's words, and nothing of the software that drew it. It
 * fails when a text prints:
 *
 * - an id of the plan: one in quotes or brackets, or one no sentence would hold standing as a
 *   word (`d1`, `w_3`, `hk`: with a figure or an underscore, or of one or two letters). An id that
 *   is also a mark Grid prints (`D1`) or a word the person wrote (a room named `WC`) is no trace;
 * - Grid's name, past the words the person wrote (a firm called "Grid Studio" keeps its name);
 * - a tool's name (`grid_view`) or the package's (`@ongrid/cli`);
 * - the label Grid's answers carry, in any language it has words for.
 */
import { FILE_LANGUAGES, joined, name, said, say, type Value } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { CiCheck, CiSheet } from '../context'
import { finding, fixOf, words, type CiFinding } from '../finding'
import { builtSheets, sheetLabel, sheetWhere } from './sheetCommon'
import { SCHEDULE_ROW_MARK } from '../../sheet/set/schedules'

/** How many traces a line names before it counts the rest. */
const LISTED = 3

/** The lists of a plan whose parts have ids, at any depth, but for its types: a type's id is the name the person gave it. */
function idsOf(plan: FloorPlan): Set<string> {
  const out = new Set<string>()
  const walk = (value: unknown, key: string): void => {
    if (key === 'types') return
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== null && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') out.add((item as { id: string }).id)
        walk(item, '')
      }
      return
    }
    if (value !== null && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, k)
  }
  walk(plan, '')
  return out
}

/** An id a text names, if any. */
function idIn(text: string, ids: ReadonlySet<string>, own: ReadonlySet<string>): string | null {
  const parts = new Set(text.split(/[\s,:;.()]+/))
  for (const id of ids) {
    if (id.trim() === '' || own.has(id)) continue
    if (text.includes(`"${id}"`) || text.includes(`[${id}]`)) return id
    if (/\p{L}/u.test(id) && (/[\d_]/.test(id) || id.length <= 2) && parts.has(id)) return id
  }
  return null
}

/** A text past the words the person wrote: what Grid added to them. */
function pastWords(text: string, given: readonly string[]): string {
  let rest = text
  for (const word of given) if (word.length > 0 && rest.includes(word)) rest = rest.split(word).join(' ')
  return rest
}

const TOOL = /\bgrid_[a-z_]+|@ongrid\b/

function traces(sheet: CiSheet, ids: ReadonlySet<string>, given: readonly string[], labels: readonly string[]): CiFinding[] {
  const printed = sheet.printed.texts
  // The marks Grid prints for the schedules' rows and the walls are the sheet's own words.
  const marks = new Set(printed.filter((text) => text.tag !== undefined || text.parts[0] === SCHEDULE_ROW_MARK).map((text) => text.text))
  const own = new Set([...given, ...marks])
  const found: Value[] = []
  for (const text of printed) {
    const rest = pastWords(text.text, given)
    const label = labels.find((l) => text.text.includes(l))
    const id = text.tag === undefined ? idIn(rest, ids, own) : null
    const tool = TOOL.exec(rest)?.[0]
    if (label !== undefined) found.push(said('ci.trace.label', { text: name(text.text) }))
    else if (tool !== undefined) found.push(said('ci.trace.tool', { tool: name(tool), text: name(text.text) }))
    else if (/\bGrid\b/.test(rest)) found.push(said('ci.trace.grid', { text: name(text.text) }))
    else if (id !== null) found.push(said('ci.trace.id', { id: name(id), text: name(text.text) }))
  }
  if (found.length === 0) return []
  const listed = found.length <= LISTED ? joined(found, 'join.comma', 'join.and') : said('ci.trace.more', { traces: joined(found.slice(0, LISTED), 'join.comma', 'join.comma'), count: found.length - LISTED })
  return [
    finding({
      code: 'sheet/software-trace',
      severity: 'fail',
      where: [sheetWhere(sheet)],
      about: sheetLabel(sheet),
      found: words('ci.found.trace', { traces: listed }),
      fits: words('ci.fits.trace'),
      fix: fixOf('sheet/software-trace'),
    }),
  ]
}

export const sheetTracesCheck: CiCheck = {
  name: words('ci.check.sheetTraces'),
  sheets: true,
  run(context) {
    const sheets = builtSheets(context)
    const built = context.set.construction
    if (sheets === null || built === undefined || 'problem' in built) return []
    const ids = idsOf(context.plan)
    const labels = [...new Set(FILE_LANGUAGES.map((language) => say(language, 'label')))]
    // The longest first, so a name holding a shorter one is taken whole.
    const given = [...new Set(built.given)].sort((a, b) => b.length - a.length)
    return sheets.flatMap((sheet) => traces(sheet, ids, given, labels))
  },
}
