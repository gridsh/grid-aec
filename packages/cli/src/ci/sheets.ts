/**
 * QAR-22: the sheet list a firm declares in its `firm-standards.json`, which `grid ci` holds the
 * set to: each sheet by its number, what it shows and, for a floor plan, which floor.
 *
 *     { "sheets": [{ "number": "A-101", "title": "Ground floor plan", "shows": "plans", "floor": "ground" }] }
 *
 * What a sheet shows is one of the set's families, named as the construction set orders them. A
 * firm's file with no `sheets` declares no list, and the set is held to none.
 */
import { joined, name, num } from '@ongrid/floorplan/messages'
import { words } from './finding'

/** The families of sheets a set holds, in the order the set puts them. */
export const SHEET_FAMILIES = [
  'cover',
  'site',
  'setting-out',
  'plans',
  'roof',
  'elevations',
  'sections',
  'interior-elevations',
  'wall-types',
  'details',
  'structure',
  'schedules',
  'take-off',
] as const
export type SheetFamily = (typeof SHEET_FAMILIES)[number]

/** One sheet the firm's list declares. */
export interface DeclaredSheet {
  readonly number: string
  readonly title: string | null
  readonly shows: SheetFamily
  /** For a floor plan: the floor it draws, by id or name; null for any. */
  readonly floor: string | null
}

/** The most sheets one list may declare, and the longest number, title or floor a sheet may give. */
export const SHEETS_MAX = 500
const TEXT_MAX = 200

/** How each sheet of the list is written, for a line that says how. */
export const SHEET_EXAMPLE = '{"number": "A-101", "title": "Ground floor", "shows": "plans", "floor": "ground"}'

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= TEXT_MAX

/**
 * The sheet list in a firm's file, parsed: `sheets` null when it declares none, and `problem`
 * saying why a list that is there could not be read.
 */
export function declaredSheets(raw: unknown): { readonly sheets: readonly DeclaredSheet[] | null; readonly problem: string | null } {
  if (!isObject(raw) || raw['sheets'] === undefined) return { sheets: null, problem: null }
  const list = raw['sheets']
  if (!Array.isArray(list) || list.length > SHEETS_MAX) return { sheets: null, problem: words('ci.sheets.notList') }
  const sheets: DeclaredSheet[] = []
  for (const [i, sheet] of list.entries()) {
    const shows = isObject(sheet) ? sheet['shows'] : undefined
    const family = SHEET_FAMILIES.find((f) => f === shows)
    const title = isObject(sheet) ? sheet['title'] : undefined
    const floor = isObject(sheet) ? sheet['floor'] : undefined
    if (!isObject(sheet) || !text(sheet['number']) || family === undefined || (title !== undefined && !text(title)) || (floor !== undefined && !text(floor))) {
      return { sheets: null, problem: words('ci.sheets.badSheet', { n: num(String(i + 1)), families: joined(SHEET_FAMILIES.map((f) => name(f)), 'join.comma') }) }
    }
    sheets.push({ number: sheet['number'] as string, title: title === undefined ? null : (title as string), shows: family, floor: floor === undefined ? null : (floor as string) })
  }
  return { sheets, problem: null }
}

/** The firm's file's text, parsed, as `declaredSheets` reads it; a file that is not JSON says so. */
export function declaredSheetsOfText(text: string): { readonly sheets: readonly DeclaredSheet[] | null; readonly problem: string | null } {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { sheets: null, problem: words('ci.sheets.notJson') }
  }
  return declaredSheets(raw)
}
