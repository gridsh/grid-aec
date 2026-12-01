/**
 * SHT-41: the title block's own fields and the date in the place's form.
 *
 * The fields are the person's words from the sheet words (`types/sheet.ts`): the client, the
 * architect, the drawing's number, its revision index and day, and the phase of the work. They
 * are printed as written, each under its label in the sheet's language, and only those given. A
 * title block draws the rows `titleFieldRows` gives between the drawing's title and its scale,
 * date and status; it words none of them itself.
 *
 * A date on a title block is written the way the place the plan states (`site.country`) writes
 * one: `01.12.2026` in Germany, `12/01/2026` in the United States, `2026-12-01` in Sweden. A plan
 * that states no place keeps the form every sheet writes, in the language's month names. The
 * forms are Grid's own list, by the place's two-letter code; any place not on it writes the day
 * first, with slashes.
 *
 * Pure: words in, words out.
 */
import { say, type Language } from '@ongrid/floorplan/messages'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { countryOf } from '@ongrid/floorplan/types/places'
import type { SheetWords } from '@ongrid/floorplan/types/sheet'

/** One cell of the title block: which field, its label in the sheet's language and its value. */
export interface TitleField {
  readonly field: 'client' | 'architect' | 'number' | 'revision' | 'phase'
  readonly label: string
  readonly value: string
}

/** The rows of cells, top first: client and architect, then number, revision and phase. Empty rows are left out. */
export type TitleRows = readonly (readonly TitleField[])[]

/** The order of a date's parts and what stands between them. */
type DateForm = { readonly order: 'dmy' | 'mdy' | 'ymd'; readonly between: string; readonly after?: string }

const DAY_FIRST_SLASH: DateForm = { order: 'dmy', between: '/' }

/** The places that do not write the day first with slashes, by their two-letter codes. */
const FORMS: readonly (readonly [DateForm, readonly string[]])[] = [
  [{ order: 'dmy', between: '.' }, [
    'DE', 'AT', 'CH', 'LI', 'LU', 'PL', 'CZ', 'SK', 'SI', 'HR', 'RS', 'BA', 'ME', 'MK', 'BG', 'RO', 'RU', 'UA', 'BY', 'KZ',
    'NO', 'DK', 'FI', 'IS', 'EE', 'LV', 'TR', 'AZ', 'AM', 'GE', 'KG', 'TJ', 'TM', 'UZ', 'MD', 'AL', 'FO',
  ]],
  [{ order: 'dmy', between: '-' }, ['NL']],
  [{ order: 'mdy', between: '/' }, ['US', 'AS', 'GU', 'MP', 'PR', 'UM', 'VI', 'FM', 'MH', 'PW', 'PH']],
  [{ order: 'ymd', between: '-' }, ['SE', 'LT', 'CA']],
  [{ order: 'ymd', between: '/' }, ['CN', 'JP', 'TW', 'ZA']],
  [{ order: 'ymd', between: '. ', after: '.' }, ['KR', 'HU']],
]

const FORM_OF: ReadonlyMap<string, DateForm> = new Map(FORMS.flatMap(([form, codes]) => codes.map((code) => [code, form] as const)))

/** The date form of the place a plan states, or null when it states none Grid knows. */
export function placeDateForm(plan: Pick<FloorPlan, 'site'>): DateForm | null {
  const stated = plan.site?.country
  const code = stated === undefined ? undefined : countryOf(stated)?.code
  return code === undefined ? null : FORM_OF.get(code) ?? DAY_FIRST_SLASH
}

/**
 * A day (read by its UTC fields, as `sheetDay` gives it) in the form of the place the plan
 * states, or null when the plan states no place: the caller then writes it as every sheet does.
 */
export function placeDate(date: Date, plan: Pick<FloorPlan, 'site'>): string | null {
  const form = placeDateForm(plan)
  if (form === null) return null
  const day = String(date.getUTCDate()).padStart(2, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const year = String(date.getUTCFullYear())
  const parts = form.order === 'dmy' ? [day, month, year] : form.order === 'mdy' ? [month, day, year] : [year, month, day]
  return parts.join(form.between) + (form.after ?? '')
}

/** A day written `YYYY-MM-DD`, as the sheet words hold a revision's, as a `Date` at midnight UTC. */
function dayOf(text: string): Date {
  return new Date(`${text}T00:00:00Z`)
}

/**
 * The title block's own rows from the sheet words, labelled in `language`. `writeDate` writes a
 * revision's day as the block writes its date. `page`, on a drawing of several pages, is this
 * page and how many: the number then says which page it is.
 */
export function titleFieldRows(
  words: SheetWords | null | undefined,
  language: Language,
  writeDate: (date: Date) => string,
  page?: { readonly index: number; readonly count: number },
): TitleRows {
  if (words === null || words === undefined) return []
  const label = (field: TitleField['field']): string => say(language, `sheet.block.${field}`)
  const cell = (field: TitleField['field'], value: string | undefined): TitleField[] => (value === undefined ? [] : [{ field, label: label(field), value }])
  const number = words.number === undefined || page === undefined || page.count < 2
    ? words.number
    : say(language, 'sheet.block.numberPage', { number: words.number, page: page.index, pages: page.count })
  const revision = words.revision === undefined || words.revisionDate === undefined
    ? words.revision
    : say(language, 'sheet.block.revisionDated', { revision: words.revision, date: writeDate(dayOf(words.revisionDate)) })
  const rows = [
    [...cell('client', words.client), ...cell('architect', words.architect)],
    [...cell('number', number), ...cell('revision', revision), ...cell('phase', words.phase)],
  ]
  return rows.filter((row) => row.length > 0)
}
