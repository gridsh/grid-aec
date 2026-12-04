/**
 * WRT-121: a plan's own colours for a field (C38, VEW-139: the plan's `palettes`, which
 * `grid_set_colours` writes) written in rooms text and read back, one line a field:
 *
 *   colours <field> <value> <colour>, <value> <colour>, ...
 *
 * The field is one word or in quotes, as `grid_fields` names it. Each value is its words, in
 * quotes to keep spaces and capitals, then its colour as a hex code. `#` starts a comment in rooms
 * text, so a colour is written in quotes (`"#c0392b"`) or without its `#` (`c0392b`). The values
 * are parted by commas, as a build-up's layers are (`buildUps.ts`). Words outside quotes are kept
 * as written, since a palette matches a field's values as their words are written.
 *
 * A line that cannot be read, a value written twice in one line, or a palette the schema refuses
 * is refused; a field written on two lines (in any letter case) too, as the plan keeps one palette
 * a field. A text that writes no colours line leaves a plan file's palettes as they are when
 * written over it, as `grid write` keeps every part the text does not write.
 *
 * Pure: words in, the plan's `palettes` out; a plan in, its lines out.
 */
import { factKey, PALETTES_MOST, PaletteSchema, type FloorPlan } from '../types/floorplan'
import { english, said, type Said } from '../messages/say'
import { layerPieces } from './buildUps'
import { quotedWordsOf, RoomsStop } from './words'

type Palette = NonNullable<FloorPlan['palettes']>[number]

/** The first word of the lines this file reads. */
export const PALETTE_LINE_WORDS: readonly string[] = ['colours']

/** A colours line's form, as its refusals show it. */
export const PALETTE_LINE_FORM = 'colours <field> <value> <colour>, <value> <colour>, ...'

const stop = (code: string, at: number, sentence: Said): never => {
  throw new RoomsStop(code, english(sentence), at > 0 ? at : null)
}

/** A colour word as a palette keeps it: a hex code with its `#`, or null when the word is none. */
function colourOf(word: string): string | null {
  const hex = word.startsWith('#') ? word : `#${word}`
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex : null
}

/** One colours line read, `colours` first. Refused with its form, or with the schema's reason. */
export function paletteOfLine(line: string, at = 0): Palette {
  const pieces = layerPieces(line).map((piece) => quotedWordsOf(piece, at, true))
  const head = pieces[0] ?? []
  if (head.length < 3 || head[0]!.quoted || head[0]!.text.toLowerCase() !== 'colours' || pieces.some((piece) => piece.length === 0)) {
    return stop('rooms/syntax', at, said('rooms.palette.usage', { line: at, form: PALETTE_LINE_FORM }))
  }
  const field = head[1]!.text
  const colours: Record<string, string> = {}
  const keys = new Set<string>()
  for (const words of [head.slice(2), ...pieces.slice(1)]) {
    const last = words.at(-1)!
    const colour = words.length < 2 ? null : colourOf(last.text)
    const value = words.slice(0, -1).map((w) => w.text).join(' ')
    if (colour === null) return stop('rooms/syntax', at, said('rooms.palette.value', { line: at, words: words.map((w) => w.text).join(' ') }))
    if (keys.has(factKey(value))) return stop('rooms/syntax', at, said('rooms.palette.valueTwice', { line: at, field, value }))
    keys.add(factKey(value))
    colours[value] = colour
  }
  const read = PaletteSchema.safeParse({ field, colours })
  if (!read.success) {
    const issue = read.error.issues[0]!
    return stop('rooms/syntax', at, said('rooms.palette.schema', { line: at, field, why: issue.message }))
  }
  return read.data
}

// ---------------------------------------------------------------------------------------------
// Read back

/** A word as a colours line writes it: always in quotes, so its capitals and spaces stay. */
const quoted = (text: string): string => (text.includes('"') ? `'${text}'` : `"${text}"`)

/** The plan's palettes as rooms text writes them: a line each, in order; nothing when it has none. */
export function paletteLines(plan: Pick<FloorPlan, 'palettes'>): string[] {
  return (plan.palettes ?? []).map((p) => `colours ${quoted(p.field)} ${Object.entries(p.colours).map(([value, colour]) => `${quoted(value)} ${quoted(colour)}`).join(', ')}`)
}

/** The plan without its palettes: what a text that writes no colours line holds of it. */
export function withoutPalettes<T extends Pick<FloorPlan, 'palettes'>>(plan: T): T {
  return Object.fromEntries(Object.entries(plan).filter(([key]) => key !== 'palettes')) as T
}

/** Whether a plan keeps any palette. */
export const hasPalettes = (plan: Pick<FloorPlan, 'palettes'>): boolean => (plan.palettes ?? []).length > 0

// ---------------------------------------------------------------------------------------------
// The palettes of one text

/** The colours lines of one rooms text, set on the plan once it is written (`finish`). */
export class PaletteLines {
  private readonly entries: Array<{ readonly palette: Palette; readonly line: number }> = []

  /** A colours line, as written (its words with their quotes). */
  read(text: string, at: number): void {
    const palette = paletteOfLine(text, at)
    const first = this.entries.find((e) => factKey(e.palette.field) === factKey(palette.field))
    if (first !== undefined) stop('rooms/duplicate-id', at, said('rooms.palette.twice', { line: at, field: palette.field, first: first.line }))
    if (this.entries.length >= PALETTES_MOST) stop('rooms/syntax', at, said('rooms.palette.most', { line: at, most: PALETTES_MOST }))
    this.entries.push({ palette, line: at })
  }

  /** The plan's `palettes`, when the text writes any. */
  finish(plan: { palettes?: Palette[] }): void {
    if (this.entries.length > 0) plan.palettes = this.entries.map((e) => e.palette)
  }
}
