/**
 * WRT-110: the variants of one house type, written in one unit.
 *
 *   unit villa flat "Villa" "Villa {n}"
 *     room living "Living" living 5 x 4        every variant's
 *     room kitchen "Kitchen" kitchen 3 x 4 east of living
 *   variant 2bed
 *     room bed1 "Bedroom 1" bedroom 3 x 3.5 north of living
 *   variant 3bed
 *     room bed1 "Bedroom 1" bedroom 3 x 3.5 north of living
 *     room bed2 "Bedroom 2" bedroom 3 x 3.5 east of bed1
 *   end
 *   place villa.3bed as V1 at 0,0
 *
 * A `variant <name>` line inside a unit starts that variant's own lines; the lines before the first
 * are every variant's. Each variant is a unit of its own, `<unit>.<variant>`, placed as any unit is,
 * and a flat type of its own of that id that names the product it is a variant of (the unit's name)
 * and its variant (C18's `product` and `variant`), so the mix counts the product with its variants.
 * A variant is of a flat type only: the unit's line says `flat "<type name>"`. A variant written
 * twice, one with no line of its own, and a name that is no plain word are refused.
 *
 * Pure: a unit's lines in, each variant's lines out, or a refusal naming the line.
 */
import { english, said } from '../messages/say'
import { PLAIN_ID } from '../types/planText'
import { RoomsStop } from './words'

/** The first word of a variant line. */
export const VARIANT_LINE_WORD = 'variant'

/** The unit a variant is placed as: its unit's name and its own, with a dot between. */
export function variantUnitName(unit: string, variant: string): string {
  return `${unit}.${variant}`
}

/** A unit's line, with the variant it is in; null for every variant's. */
export interface VariantLine {
  readonly line: number
  readonly variant: string | null
}

/** A variant line's name, refused when it is none or no plain word. */
export function variantOfWords(words: readonly string[], at: number, unit: string): string {
  const name = words[1]
  if (name === undefined || words.length > 2 || !PLAIN_ID.test(name) || name.includes('.')) {
    throw new RoomsStop('rooms/syntax', english(said('rooms.variant.name', { line: at, unit, word: words.slice(1).join(' ') })), at)
  }
  return name
}

/**
 * The variants of a unit, in the order written, each with its lines (every variant's and its own,
 * in the order written); null when the unit has none. Refused when the unit is no flat type, a
 * variant is written twice, or one has no line of its own.
 */
export function unitVariants<T extends VariantLine>(body: readonly T[], unit: string, at: number, flatType: boolean, starts: ReadonlyMap<string, number>): Map<string, T[]> | null {
  if (starts.size === 0) return null
  if (!flatType) throw new RoomsStop('rooms/syntax', english(said('rooms.variant.notFlat', { line: at, unit })), at)
  const out = new Map<string, T[]>()
  for (const [variant, line] of starts) {
    if (!body.some((b) => b.variant === variant)) throw new RoomsStop('rooms/syntax', english(said('rooms.variant.empty', { line, unit, variant })), line)
    out.set(variant, body.filter((b) => b.variant === null || b.variant === variant))
  }
  return out
}

/** A variant written a second time in one unit, refused naming both lines. */
export function variantTwice(variant: string, first: number, at: number, unit: string): never {
  throw new RoomsStop('rooms/syntax', english(said('rooms.variant.twice', { line: at, unit, variant, first })), at)
}
