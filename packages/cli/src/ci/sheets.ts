/**
 * QAR-22: the sheet list a firm keeps in its `firm-standards.json`, which `grid ci` holds the set
 * to: `sheets.list`, the construction set's families in the firm's order (SHT-66,
 * `docs/firm-standards.md`).
 *
 *     { "sheets": { "list": ["cover", "plans", "elevations", "sections", "schedules"] } }
 *
 * It is read with the construction set's own reader (`parseFirmSheets`), so `grid ci` and
 * `grid sheet` read one list. A file with no `sheets`, or `sheets` with no `list`, declares none:
 * the set prints every family Grid draws, and is held to no list.
 */
import { FirmRefused, parseFirmSheets } from '../firm/standards'
import { SET_FAMILY_NAMES, type SetFamilyName } from '../sheet/set/names'
import { words } from './finding'

/** How the list is written, for a line that says how. */
export const SHEET_EXAMPLE = '"sheets": {"list": ["cover", "plans", "elevations", "sections", "schedules"]}'

const isFamily = (name: string): name is SetFamilyName => (SET_FAMILY_NAMES as readonly string[]).includes(name)

/**
 * The families a firm's file lists, parsed: `families` null when it lists none, and `problem`
 * saying why a `sheets` that is there could not be read.
 */
export function declaredSheets(raw: unknown): { readonly families: readonly SetFamilyName[] | null; readonly problem: string | null } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { families: null, problem: null }
  const sheets = (raw as Record<string, unknown>)['sheets']
  if (sheets === undefined) return { families: null, problem: null }
  try {
    const list = parseFirmSheets(sheets).list
    return { families: list === undefined ? null : list.filter(isFamily), problem: null }
  } catch (error) {
    if (error instanceof FirmRefused) return { families: null, problem: error.message }
    throw error
  }
}

/** The firm's file's text, parsed, as `declaredSheets` reads it; a file that is not JSON says so. */
export function declaredSheetsOfText(text: string): { readonly families: readonly SetFamilyName[] | null; readonly problem: string | null } {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { families: null, problem: words('ci.sheets.notJson') }
  }
  return declaredSheets(raw)
}
