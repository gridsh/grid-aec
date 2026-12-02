/**
 * WRT-113: what a first layout (BRF-6's `layOut`, WRT-112's `layOutInOutline`) reads off its
 * rooms before it places them, kept apart from the packing:
 *
 * - the main space: with no corridor in the brief and three rooms or more, the room whose area
 *   is at least that of all the others together (a shop's sales floor, a studio's main room). The
 *   other rooms stand along it and open off it, so no hall is added;
 * - the names of the rooms Grid adds (the hall, a spare room) in the plan's language: the message
 *   files' word, else that language's word for a corridor, else English;
 * - the least side of a room that must hold a turning circle: a room whose name says it is
 *   accessible, when the brief gives it no circle of its own, takes Grid's own `useTurningCircle`.
 *
 * Pure: names and areas in, figures out.
 */
import { limit, tolerance } from '../geometry/tolerances'
import { DEFAULT_LANGUAGE, type Language } from '../messages/languages'
import { english, ownWording, said, say } from '../messages/say'
import { labelOfUse } from '../messages/uses'
import type { LayoutRoom } from './layout'

/** The area a room asks for, m²: its inside size's, else its area. */
export const askedOf = (room: LayoutRoom): number => (room.inside !== null ? room.inside[0] * room.inside[1] : room.area!)

/**
 * The room the others open off, by its place in `rooms`, or null: no corridor asked, three rooms
 * or more, and one room's area at least the others' together (the first such on a tie).
 */
export function mainSpace(rooms: readonly LayoutRoom[], hall: LayoutRoom | null): number | null {
  if (hall !== null || rooms.length < 3) return null
  const areas = rooms.map(askedOf)
  const total = areas.reduce((s, a) => s + a, 0)
  let largest = 0
  areas.forEach((a, i) => {
    if (a > areas[largest]! + tolerance('areaEqual')) largest = i
  })
  if (rooms[largest]!.use === 'corridor') return null
  return areas[largest]! >= total - areas[largest]! - tolerance('areaEqual') ? largest : null
}

const english_ = (language: Language | null | undefined): boolean => language === null || language === undefined || language === DEFAULT_LANGUAGE

/** The name of the hall a layout adds, in the language: its own word for it, else its word for a corridor. */
export function hallNameIn(language: Language | null | undefined): string {
  if (english_(language)) return english(said('rooms.outlineLayout.hallName'))
  const own = ownWording(language!, 'rooms.outlineLayout.hallName')
  if (own !== undefined) return own.text
  const word = labelOfUse(language!, 'corridor')
  return word.charAt(0).toLocaleUpperCase(language!) + word.slice(1)
}

/** The name of the `n`th spare room a layout adds, in the language when it has its own word, else in English. */
export function spareNameIn(language: Language | null | undefined, n: number): string {
  if (english_(language) || ownWording(language!, 'rooms.outlineLayout.spareName') === undefined) return english(said('rooms.outlineLayout.spareName', { n }))
  return say(language!, 'rooms.outlineLayout.spareName', { n })
}

/**
 * Words that, in a room's name, say the room is to be accessible to a wheelchair user, in the
 * languages Grid ships, folded (no accents, lower case). Grid's own list, not a code's.
 */
const ACCESSIBLE_WORDS: readonly string[] = ['accessible', 'accesible', 'adaptado', 'adaptada', 'pmr', 'wheelchair', 'disabled', 'barrierefrei', 'rollstuhlgerecht', 'handicape', 'handicapes', '无障碍', '残疾人']

const fold = (text: string): string => text.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase()

/** Whether a room's name says it is to be accessible: one of its words is one of `ACCESSIBLE_WORDS`. */
export function namedAccessible(name: string): boolean {
  const folded = fold(name)
  if (ACCESSIBLE_WORDS.some((word) => /\p{Script=Han}/u.test(word) && folded.includes(word))) return true
  return folded.split(/[^\p{L}\p{N}]+/u).some((word) => ACCESSIBLE_WORDS.includes(word))
}

/**
 * A room's least side, m, or null: the circle its wish or the brief's figure gives it, else, for a
 * room whose name says it is accessible, Grid's own turning circle (`useTurningCircle`).
 */
export function narrowestOf(name: string, stated: number | null): number | null {
  if (stated !== null && stated > 0) return stated
  return namedAccessible(name) ? limit('useTurningCircle') : null
}

/**
 * Lengths along a row widened so each is at least its least, the others giving way in proportion
 * to what they have past their own least; as they were when the row has not the length for it.
 */
export function widened(lengths: readonly number[], least: readonly number[]): number[] {
  const need = lengths.reduce((s, l, k) => s + Math.max(0, least[k]! - l), 0)
  if (need <= tolerance('lengthEqual')) return [...lengths]
  const give = lengths.reduce((s, l, k) => s + (l > least[k]! ? l - least[k]! : 0), 0)
  if (give < need - tolerance('lengthEqual')) return [...lengths]
  return lengths.map((l, k) => (l < least[k]! ? least[k]! : l - (need * (l - least[k]!)) / give))
}
