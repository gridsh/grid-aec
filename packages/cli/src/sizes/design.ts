/**
 * CMD-90: one design held in several sizes. The design is a file of its own beside the plans,
 * `<name>.sizes.json`: one rooms text with a name for each figure that changes with the size
 * (`$width`), the sizes with their figures and the plan file each is written to, the wall, door
 * and window types every size shares (C24's `types`, as a plan holds them), which parts take
 * which type, and the revision of each size's plan as the design last wrote it.
 *
 * The sizes are ordinary plans: no plan names its design and the plan's schema holds nothing new.
 * The design's types are written into each size when it is written; the design's list is the one
 * a change is made to (`write.ts`).
 *
 * This file reads, checks and writes the design, and puts a size's figures into the text.
 */
import path from 'node:path'
import { PartTypesSchema, type PartTypes } from '@ongrid/floorplan/types/floorplan'
import { quoted, type Project } from '../fs/projectFiles'

/** The end of a design's file name. */
export const SIZES_SUFFIX = '.sizes.json'

/** The most sizes one design holds. */
export const SIZES_MAX = 12

/** The most figures one size gives. */
export const FIGURES_MAX = 40

/** The longest figure given as text (a name in a room line). */
export const FIGURE_TEXT_MAX = 80

/** The largest design file read. */
export const SIZES_FILE_MAX_BYTES = 1024 * 1024

/** A size's or a figure's name: a letter or digit, then letters, digits, dashes and underscores. */
const SIZE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/
const FIGURE_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/

/** `$name` in the text: a figure of the size, or a unit's setting. */
const FIGURE_IN_TEXT = /\$([A-Za-z_][A-Za-z0-9_]*)/g

/** One size: its name, its figures and the plan it is written to. */
export interface Size {
  readonly name: string
  readonly values: Readonly<Record<string, number | string>>
  /** The plan file, inside the project, as the design names it. */
  readonly file: string
}

/** The design as its file holds it. */
export interface SizesDesign {
  readonly version: 1
  readonly rooms: string
  readonly sizes: readonly Size[]
  readonly types?: PartTypes
  /** A wall's or opening's id to the id of the type the design gives it in every size. */
  readonly parts?: Readonly<Record<string, string>>
  /** Each size's plan revision as the design last wrote it, by size name. */
  readonly written?: Readonly<Record<string, string>>
}

/** A design, or a part of a call that changes one, that cannot be used as it is. */
export class SizesRefused extends Error {
  override readonly name = 'SizesRefused'
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** True when the file's name says it is a design. */
export function isDesignFile(file: string): boolean {
  return file.toLowerCase().endsWith(SIZES_SUFFIX)
}

/** The plan a size is written to when the design names none: `<name>-<size>.json` beside the design. */
export function sizeFileOf(designFile: string, size: string): string {
  const folder = path.posix.dirname(designFile.replaceAll('\\', '/'))
  const stem = path.posix.basename(designFile.replaceAll('\\', '/')).slice(0, -SIZES_SUFFIX.length)
  const file = `${stem}-${size}.json`
  return folder === '.' ? file : `${folder}/${file}`
}

/** The names of the settings the text's units take (`unit cabin width=4 depth=3`). */
export function unitSettings(text: string): Set<string> {
  const out = new Set<string>()
  for (const line of text.split(/\r?\n/)) {
    const words = line.replace(/#.*/, '').trim().split(/\s+/)
    if (words[0] !== 'unit') continue
    for (const word of words.slice(2)) {
      const eq = word.indexOf('=')
      if (eq > 0) out.add(word.slice(0, eq))
    }
  }
  return out
}

/** The figures the text names with `$`, in the order first named, without a unit's settings. */
export function figuresOf(text: string): string[] {
  const settings = unitSettings(text)
  const out: string[] = []
  for (const match of text.matchAll(FIGURE_IN_TEXT)) {
    const figure = match[1]!
    if (!settings.has(figure) && !out.includes(figure)) out.push(figure)
  }
  return out
}

/** A figure as rooms text reads it: a number as it is written, text as given. */
function figureText(value: number | string): string {
  return typeof value === 'number' ? String(Number(value.toFixed(6))) : value
}

/** The text with the size's figures put in; a unit's own `$setting` is left for the unit. */
export function textForSize(text: string, size: Size): string {
  return text.replace(FIGURE_IN_TEXT, (whole, figure: string) => (Object.hasOwn(size.values, figure) ? figureText(size.values[figure]!) : whole))
}

/** Refuses figures that the sizes and the text do not agree on: one missing, one never used, a name shared with a unit's setting. */
export function checkFigures(text: string, sizes: readonly Size[]): void {
  const settings = unitSettings(text)
  const named = figuresOf(text)
  for (const size of sizes) {
    const shared = Object.keys(size.values).filter((figure) => settings.has(figure))
    if (shared.length > 0) throw new SizesRefused(`Size ${quoted(size.name)} gives ${shared.map((f) => `$${f}`).join(', ')}, which the text's units take as their own settings: give the size's figure another name. Nothing was written.`)
    const missing = named.filter((figure) => !Object.hasOwn(size.values, figure))
    if (missing.length > 0) throw new SizesRefused(`Size ${quoted(size.name)} gives no ${missing.map((f) => `$${f}`).join(', ')}, which the text uses. Nothing was written.`)
    const unused = Object.keys(size.values).filter((figure) => !named.includes(figure))
    if (unused.length > 0) throw new SizesRefused(`Size ${quoted(size.name)} gives ${unused.map((f) => `$${f}`).join(', ')}, which the text never uses${named.length === 0 ? '' : ` (it uses ${named.map((f) => `$${f}`).join(', ')})`}. Nothing was written.`)
  }
}

/** One size as a call or the file gives it, checked. */
function readSize(raw: unknown, at: string, designFile: string): Size {
  if (!isRecord(raw)) throw new SizesRefused(`${at} is not an object with a name and its values.`)
  const unknown = Object.keys(raw).filter((key) => !['name', 'values', 'file'].includes(key))
  if (unknown.length > 0) throw new SizesRefused(`${at} takes name, values and file, not ${unknown.slice(0, 3).map(quoted).join(', ')}.`)
  const name = raw['name']
  if (typeof name !== 'string' || !SIZE_NAME.test(name)) throw new SizesRefused(`${at}'s name must be a word of letters, digits, dashes and underscores, up to 40 long: ${quoted(String(name))} is not.`)
  const values = raw['values'] ?? {}
  if (!isRecord(values)) throw new SizesRefused(`Size ${quoted(name)}'s values are figure names to numbers, such as { "width": 6 }.`)
  const figures = Object.entries(values)
  if (figures.length > FIGURES_MAX) throw new SizesRefused(`Size ${quoted(name)} gives ${figures.length} figures; a size gives at most ${FIGURES_MAX}.`)
  for (const [figure, value] of figures) {
    if (!FIGURE_NAME.test(figure)) throw new SizesRefused(`Size ${quoted(name)}: ${quoted(figure)} is not a figure name (a letter, then letters, digits and underscores).`)
    const fits = (typeof value === 'number' && Number.isFinite(value)) || (typeof value === 'string' && value.length > 0 && value.length <= FIGURE_TEXT_MAX && !/[\r\n$#]/.test(value))
    if (!fits) throw new SizesRefused(`Size ${quoted(name)}: $${figure} must be a number, or text of one line up to ${FIGURE_TEXT_MAX} characters with no # or $.`)
  }
  const file = raw['file'] ?? sizeFileOf(designFile, name)
  if (typeof file !== 'string' || !file.toLowerCase().endsWith('.json') || isDesignFile(file)) throw new SizesRefused(`Size ${quoted(name)}'s file must be a plan file ending in .json (not ${SIZES_SUFFIX}).`)
  return { name, values: values as Record<string, number | string>, file }
}

/** The sizes as a call or the file gives them, checked: names and files each used once. */
export function readSizes(raw: unknown, designFile: string): Size[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new SizesRefused('sizes is a list of sizes, each { "name": "small", "values": { "width": 4 } }.')
  if (raw.length > SIZES_MAX) throw new SizesRefused(`A design holds at most ${SIZES_MAX} sizes; ${raw.length} were given.`)
  const sizes = raw.map((entry, i) => readSize(entry, `Size ${i + 1}`, designFile))
  for (const [i, size] of sizes.entries()) {
    if (sizes.findIndex((s) => s.name === size.name) !== i) throw new SizesRefused(`Two sizes are named ${quoted(size.name)}: give each its own name.`)
    if (sizes.findIndex((s) => s.file.toLowerCase() === size.file.toLowerCase()) !== i) throw new SizesRefused(`Two sizes are written to ${quoted(size.file)}: give each its own file.`)
  }
  return sizes
}

/** The shared types, checked as the plan file's `types` are. */
export function readTypes(raw: unknown): PartTypes {
  const read = PartTypesSchema.safeParse(raw)
  if (!read.success) {
    const first = read.error.issues[0]
    throw new SizesRefused(`types does not fit the plan file's types at ${first?.path.join('.') || 'its top'}: ${first?.message ?? 'invalid'}.`)
  }
  return read.data
}

/** The parts' types: each a part's id to a type's id, checked against the types given. */
export function readParts(raw: unknown, types: PartTypes | undefined): Record<string, string> {
  if (!isRecord(raw)) throw new SizesRefused('parts is an object of part ids to type ids, such as { "w1": "W-120" }.')
  const known = new Set([...(types?.walls ?? []), ...(types?.doors ?? []), ...(types?.windows ?? [])].map((t) => t.id))
  const out: Record<string, string> = {}
  for (const [part, type] of Object.entries(raw)) {
    if (typeof type !== 'string' || type.length === 0) throw new SizesRefused(`parts: ${quoted(part)} must name a type's id.`)
    if (!known.has(type)) throw new SizesRefused(`parts: ${quoted(part)} names type ${quoted(type)}, which the design's types do not hold${known.size === 0 ? '' : ` (they hold ${[...known].slice(0, 8).map(quoted).join(', ')})`}.`)
    out[part] = type
  }
  return out
}

/** The design file read and checked; null when there is none yet. */
export function readDesign(project: Project, designFile: string): SizesDesign | null {
  if (!project.exists(designFile)) return null
  let raw: unknown
  try {
    raw = JSON.parse(project.readText(designFile, SIZES_FILE_MAX_BYTES).text)
  } catch {
    throw new SizesRefused(`${quoted(designFile)} is not a design Grid can read: it is not JSON.`)
  }
  if (!isRecord(raw) || raw['version'] !== 1 || typeof raw['rooms'] !== 'string') throw new SizesRefused(`${quoted(designFile)} is not a design Grid can read: it needs version 1, rooms and sizes.`)
  const sizes = readSizes(raw['sizes'], designFile)
  const types = raw['types'] === undefined ? undefined : readTypes(raw['types'])
  const parts = raw['parts'] === undefined ? undefined : readParts(raw['parts'], types)
  const written = isRecord(raw['written']) ? Object.fromEntries(Object.entries(raw['written']).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) : undefined
  return { version: 1, rooms: raw['rooms'], sizes, ...(types === undefined ? {} : { types }), ...(parts === undefined || Object.keys(parts).length === 0 ? {} : { parts }), ...(written === undefined ? {} : { written }) }
}

/** Writes the design file. */
export function writeDesign(project: Project, designFile: string, design: SizesDesign): string {
  return project.relative(project.writeFile(designFile, `${JSON.stringify(design, null, 2)}\n`))
}

type TypeList = 'walls' | 'doors' | 'windows'
const TYPE_LISTS: readonly TypeList[] = ['walls', 'doors', 'windows']

/**
 * The design's types with a change merged in: a type given by an id the design holds has the
 * values given set over its own, so a change names only what changes; a new id is added, with
 * its name. `defaults` given are set over the design's. The result is checked whole.
 */
export function mergeTypes(kept: PartTypes | undefined, change: unknown): { readonly types: PartTypes; readonly said: readonly string[] } {
  if (!isRecord(change)) throw new SizesRefused('types is an object as the plan file holds it: { "windows": [{ "id": "W1", "width": 1.2 }] }.')
  const stray = Object.keys(change).filter((key) => ![...TYPE_LISTS, 'defaults'].includes(key))
  if (stray.length > 0) throw new SizesRefused(`types takes walls, doors, windows and defaults, not ${stray.slice(0, 3).map(quoted).join(', ')}.`)
  const next: Record<string, unknown> = JSON.parse(JSON.stringify(kept ?? {})) as Record<string, unknown>
  const said: string[] = []
  for (const list of TYPE_LISTS) {
    const given = change[list]
    if (given === undefined) continue
    if (!Array.isArray(given)) throw new SizesRefused(`types.${list} is a list of types, each with its id.`)
    for (const type of given) {
      if (!isRecord(type) || typeof type['id'] !== 'string' || type['id'] === '') throw new SizesRefused(`Each of types.${list} needs its id.`)
      const id = type['id']
      const types = Array.isArray(next[list]) ? (next[list] as Record<string, unknown>[]) : []
      const at = types.findIndex((t) => t['id'] === id)
      if (at < 0) {
        types.push({ ...type })
        said.push(`added ${list.slice(0, -1)} type ${quoted(id)}`)
      } else {
        const was = types[at]!
        const changed = Object.entries(type).filter(([field, value]) => field !== 'id' && JSON.stringify(was[field]) !== JSON.stringify(value))
        types[at] = { ...was, ...type }
        if (changed.length > 0) said.push(`${list.slice(0, -1)} type ${quoted(id)}: ${changed.map(([field, value]) => `${field} ${JSON.stringify(was[field] ?? null)} → ${JSON.stringify(value)}`).join(', ')}`)
      }
      next[list] = types
    }
  }
  const defaults = change['defaults']
  if (defaults !== undefined) {
    if (!isRecord(defaults)) throw new SizesRefused('types.defaults is an object: { "window": "W1", "walls": { "exterior": "EXT" } }.')
    const kept = (next['defaults'] as Record<string, unknown> | undefined) ?? {}
    const walls = defaults['walls']
    next['defaults'] = { ...kept, ...defaults, ...(isRecord(walls) ? { walls: { ...((kept['walls'] as Record<string, unknown> | undefined) ?? {}), ...walls } } : {}) }
    said.push('defaults set')
  }
  return { types: readTypes(next), said }
}
