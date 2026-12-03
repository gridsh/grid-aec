/**
 * WRT-116: where a door or window sits in its wall's depth (VEW-119's `set`), on a rooms text
 * opening line:
 *
 *   door|window <id> ..., <w> wide, set inside|middle|outside
 *   door|window <id> ..., <w> wide, set [in] <m>
 *
 * `inside`, `middle` and `outside` put the frame at that face of the wall or in its middle; a
 * length is how far in from the outside face the frame stands. The plan holds it as the opening's
 * `set` (C2, reopened by VEW-119). The read-back writes it with the same words.
 *
 * Pure: words in, the set or a refusal out. The compiler calls it from `openingWords`.
 */
import { OPENING_SET_PLACES, type Opening } from '../types/floorplan'
import { english, num, said } from '../messages/say'
import { metres, RoomsStop } from './words'

export type OpeningSetWord = NonNullable<Opening['set']>

/**
 * Reads `set ...` at `t[i]`: the set and the index after it, or null when no set word starts
 * there. A word after `set` that is no place and no length is refused with the ways to write it.
 */
export function readSetWord(t: readonly string[], i: number, at: number, id: string, length: (word: string) => number): { set: OpeningSetWord; next: number } | null {
  if (t[i] !== 'set') return null
  const k = t[i + 1] === 'in' ? i + 2 : i + 1
  const word = t[k]
  if (word === undefined) throw new RoomsStop('rooms/syntax', english(said('rooms.openingSet.form', { line: at, id })), at)
  if ((OPENING_SET_PLACES as readonly string[]).includes(word)) return { set: word as OpeningSetWord, next: k + 1 }
  let depth: number
  try {
    depth = length(word)
  } catch {
    throw new RoomsStop('rooms/syntax', english(said('rooms.openingSet.form', { line: at, id })), at)
  }
  if (!(depth >= 0)) throw new RoomsStop('rooms/syntax', english(said('rooms.openingSet.negative', { line: at, id, depth: num(metres(depth)) })), at)
  return { set: depth, next: k + 1 }
}

/** The words that write an opening's set back on its line (`, set inside`, `, set 0.35`), or none. */
export function setWords(set: Opening['set']): string {
  if (set === undefined) return ''
  return `, set ${typeof set === 'number' ? metres(set) : set}`
}
