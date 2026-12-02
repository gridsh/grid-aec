/**
 * WRT-113: a shopfront on a rooms text door line: one glazed screen holding one swinging leaf.
 *
 *   door <id> in <room> <side>, <place>, <w> wide, height <h>, shopfront, part <lw> [x <lh>]
 *       [at <m> from <north|south|east|west>] [transom <m>] [riser <m>], opens ..., hinged ...
 *
 * `part` is the leaf, `at <m> from <side>` how far its edge stands from the screen's edge on that
 * side (centred when left out), `transom <m>` the height of the bar over the leaf, the leaf's
 * height (the same as `part <lw> x <lh>`), and `riser <m>` the stall riser under the fixed glazing
 * either side. The plan holds them on the door (C20): `kind: shopfront`, `opens` with `at` along the
 * opening from its edge nearer the wall's start, and `riser`.
 *
 * Pure: words in, figures or a refusal out. The compiler calls it from `openingWords`.
 */
import type { OpeningKind } from '../types/floorplan'
import { english, num, said } from '../messages/say'
import { f2 } from './words'
import { tolerance } from '../geometry/tolerances'

/** What the shopfront's own words on a line say. */
export interface ShopfrontWords {
  /** `at <m> from <side>`: the leaf's edge from the screen's edge on that side. */
  partAt: { readonly dist: number; readonly comp: string } | null
  riser: number | null
  transom: number | null
}

export const noShopfrontWords = (): ShopfrontWords => ({ partAt: null, riser: null, transom: null })

const SIDES = ['north', 'south', 'east', 'west']

/**
 * Reads a shopfront word at `t[i]` into `words`: `riser <m>`, `transom <m>` or `at <m> from
 * <side>` (after `part`). The index after it, or null when no shopfront word starts there.
 */
export function readShopfrontWord(t: readonly string[], i: number, words: ShopfrontWords, length: (word: string) => number): number | null {
  const w = t[i]
  if ((w === 'riser' || w === 'transom') && i + 1 < t.length) {
    words[w] = length(t[i + 1]!)
    return i + 2
  }
  if (w === 'at' && i + 3 < t.length && t[i + 2] === 'from' && SIDES.includes(t[i + 3]!)) {
    words.partAt = { dist: length(t[i + 1]!), comp: t[i + 3]! }
    return i + 4
  }
  return null
}

/**
 * Why a door line's shopfront words cannot be written, or null: the words on a door of another
 * kind, a shopfront with no leaf, a transom given twice, a leaf or riser as high as the screen, a
 * leaf outside it.
 */
export function shopfrontRefused(
  line: number,
  id: string,
  kind: OpeningKind | null,
  words: ShopfrontWords,
  part: { readonly width: number; readonly height?: number } | null,
  width: number,
  height: number,
): string | null {
  const written = words.partAt !== null || words.riser !== null || words.transom !== null
  if (kind !== 'shopfront') return written ? english(said('rooms.shopfront.only', { line, id })) : null
  if (part === null) return english(said('rooms.shopfront.part', { line, id }))
  if (words.transom !== null && part.height !== undefined && Math.abs(part.height - words.transom) > tolerance('lengthEqual')) return english(said('rooms.shopfront.transomTwice', { line, id }))
  const leafHigh = words.transom ?? part.height ?? null
  for (const [what, value] of [['transom', leafHigh], ['riser', words.riser]] as const) {
    if (value !== null && !(value > 0 && value < height)) return english(said('rooms.shopfront.tooHigh', { line, id, what, value: num(f2(value)), height: num(f2(height)) }))
  }
  if (part.width >= width) return english(said('rooms.shopfront.leafWide', { line, id, leaf: num(f2(part.width)), width: num(f2(width)) }))
  if (words.partAt !== null && (words.partAt.dist < 0 || words.partAt.dist + part.width > width + tolerance('lengthEqual'))) {
    return english(said('rooms.shopfront.leafOutside', { line, id, at: num(f2(words.partAt.dist)), leaf: num(f2(part.width)), width: num(f2(width)) }))
  }
  return null
}

/**
 * The leaf's place along the opening from its edge nearer the wall's start (the plan's `at`),
 * from `at <m> from <side>`: `endward` is whether that side is the wall's end side.
 */
export function leafAtFromWords(partAt: ShopfrontWords['partAt'], endward: boolean, width: number, leaf: number): number | null {
  if (partAt === null) return null
  return endward ? width - partAt.dist - leaf : partAt.dist
}

/** The words a read-back writes for a shopfront's leaf place and riser, measured from the side `from` names (`endward` as above). */
export function shopfrontLine(at: number | undefined, riser: number | undefined, from: string, endward: boolean, width: number, leaf: number, metres: (v: number) => string): string {
  let line = ''
  if (at !== undefined) line += ` at ${metres(endward ? width - at - leaf : at)} from ${from}`
  if (riser !== undefined) line += `, riser ${metres(riser)}`
  return line
}
