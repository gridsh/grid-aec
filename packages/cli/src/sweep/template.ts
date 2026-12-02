/**
 * CMD-124: a sweep's template and its rows. A template is rooms text with placeholders written
 * `{{name}}`: a single brace is rooms text's raw JSON, and `{{` never begins valid JSON, so a raw
 * line is never read as a placeholder. Each row gives every placeholder a value and names its
 * variant (`variant`, else `v1`, `v2` ...). This file reads no file and no plan.
 */

/** A placeholder in a template: `{{width}}`, spaces inside the braces allowed. */
const PLACEHOLDER = /\{\{\s*([A-Za-z_][A-Za-z0-9_-]*)\s*\}\}/g

/** What a variant's name may hold, as it names its plan file. */
const VARIANT_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/** The row key that names a variant's file, and is no placeholder's value. */
export const VARIANT_KEY = 'variant'

/** The most rows one sweep writes. */
export const SWEEP_ROWS_MOST = 50

/** The longest value a row gives a placeholder, and the longest variant name. */
export const SWEEP_VALUE_MAX = 200
export const VARIANT_NAME_MAX = 64

/** A sweep refused before anything is written, in one line. */
export class SweepRefused extends Error {
  override readonly name = 'SweepRefused'
}

/** One row read: its variant's name and the text each placeholder is given. */
export interface SweepRow {
  readonly variant: string
  readonly values: Readonly<Record<string, string>>
}

/** The placeholders a template names, each once, in the order they first stand. */
export function placeholdersOf(template: string): string[] {
  return [...new Set([...template.matchAll(PLACEHOLDER)].map((match) => match[1]!))]
}

/** The template with each placeholder given its row's value. */
export function fillTemplate(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(PLACEHOLDER, (whole, name: string) => values[name] ?? whole)
}

/** Names from the call, quoted, at most five. */
function listed(names: readonly string[]): string {
  const shown = names.slice(0, 5).map((name) => JSON.stringify(name.slice(0, 40)))
  return names.length > 5 ? `${shown.join(', ')} and ${names.length - 5} more` : shown.join(', ')
}

/** A row's value as rooms text: a number as written in metres, text of one line as it is. */
function valueText(row: number, key: string, value: unknown): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new SweepRefused(`Row ${row} gives ${JSON.stringify(key)} a number that is not finite.`)
    return String(value)
  }
  if (typeof value !== 'string') throw new SweepRefused(`Row ${row} gives ${JSON.stringify(key)} neither a number nor text: give each value as a number or one line of text.`)
  if (/[\r\n\u0000-\u001F]/.test(value)) throw new SweepRefused(`Row ${row} gives ${JSON.stringify(key)} more than one line: a value fills a place in one line.`)
  if (value.includes('{{') || value.includes('}}')) throw new SweepRefused(`Row ${row} gives ${JSON.stringify(key)} a value with double braces, which mark a placeholder.`)
  if (value.length > SWEEP_VALUE_MAX) throw new SweepRefused(`Row ${row} gives ${JSON.stringify(key)} a value longer than ${SWEEP_VALUE_MAX} characters.`)
  return value
}

/**
 * The rows, checked against the template: every placeholder filled in every row, no value that
 * no placeholder takes, each variant named once by a plain name. Refused with `SweepRefused`.
 */
export function readSweepRows(template: string, rows: readonly unknown[]): SweepRow[] {
  const names = placeholdersOf(template)
  if (names.length === 0) throw new SweepRefused('The rooms text has no placeholder: write each value that changes as {{name}}, such as room living "Living" living {{width}} x 4.')
  if (names.includes(VARIANT_KEY)) throw new SweepRefused(`{{${VARIANT_KEY}}} is no placeholder: ${VARIANT_KEY} names each row's plan file. Call the placeholder something else.`)
  if (rows.length === 0 || rows.length > SWEEP_ROWS_MOST) throw new SweepRefused(`params takes 1 to ${SWEEP_ROWS_MOST} rows.`)
  const read = rows.map((given, k): SweepRow => {
    const n = k + 1
    if (typeof given !== 'object' || given === null || Array.isArray(given)) throw new SweepRefused(`Row ${n} of params is not an object of values by placeholder.`)
    const entries = Object.entries(given as Record<string, unknown>)
    const unused = entries.map(([key]) => key).filter((key) => key !== VARIANT_KEY && !names.includes(key))
    if (unused.length > 0) throw new SweepRefused(`Row ${n} gives ${listed(unused)}, which the rooms text has no placeholder for. Its placeholders: ${listed(names)}.`)
    const missing = names.filter((name) => !Object.hasOwn(given, name))
    if (missing.length > 0) throw new SweepRefused(`Row ${n} gives no value for ${listed(missing)}: every row fills every placeholder.`)
    const named = (given as Record<string, unknown>)[VARIANT_KEY]
    const variant = named === undefined ? `v${n}` : typeof named === 'number' ? String(named) : named
    if (typeof variant !== 'string' || variant.length > VARIANT_NAME_MAX || !VARIANT_NAME.test(variant)) {
      throw new SweepRefused(`Row ${n} names its variant with other than letters, digits, dots, dashes and underscores (at most ${VARIANT_NAME_MAX}, starting with a letter or digit).`)
    }
    const values = Object.fromEntries(names.map((name) => [name, valueText(n, name, (given as Record<string, unknown>)[name])]))
    return { variant, values }
  })
  const seen = new Set<string>()
  for (const row of read) {
    const key = row.variant.toLowerCase()
    if (seen.has(key)) throw new SweepRefused(`Two rows are the variant ${JSON.stringify(row.variant)}: name each row's variant once.`)
    seen.add(key)
  }
  return read
}
