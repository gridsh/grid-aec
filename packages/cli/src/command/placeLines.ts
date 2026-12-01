/**
 * MSG-44: rooms text written for a place with sizes of its own (a plan in the United States, or in
 * feet with no country) takes that place's walls, doors and windows where the text sets none.
 *
 * The compiler's own defaults are Grid's metric ones, and it is not changed here: the lines that
 * set the place's sizes (`walls outside 6.5in inside 4.5in`, `doors height 6ft8in`, `windows sill
 * 3ft height 4ft`) are put before the text's first line, each only when the text has no line of
 * its kind. The text is written with them and kept with them, so the read-back states the sizes
 * and the person can change them there. Every problem, warning and guess names the person's own
 * lines: a line number past the added lines is counted back by them.
 *
 * Pure: text and a place in, text and lines out.
 */
import { english, joined, placeOf, said, type Place, type PlaceFields } from '@ongrid/floorplan/messages'
import { countryInText } from '@ongrid/floorplan/types/places'
import type { RoomsProblem, RoomsResult } from '@ongrid/floorplan/rooms'

/** The text with the place's lines before it, and those lines; null when the place adds none. */
export interface PlacedText {
  readonly text: string
  readonly lines: readonly string[]
  readonly place: Place
}

/** A length as rooms text reads it in feet and inches, to a hundredth of an inch: `6ft8in`, `4.5in`, `3ft`. */
export function feetWord(metres: number): string {
  const inches = Math.round(((metres * 10_000) / 254) * 100) / 100
  const feet = Math.floor(inches / 12)
  const rest = Math.round((inches - feet * 12) * 100) / 100
  if (feet === 0) return `${rest}in`
  return rest === 0 ? `${feet}ft` : `${feet}ft${rest}in`
}

const LINE_OF = (word: string): RegExp => new RegExp(`^\\s*${word}\\b`, 'm')

/** The lines the place adds to this text, in the order written; none for Grid's metric default. */
export function placeLinesFor(text: string, place: Place): string[] {
  if (place.convention === 'metric') return []
  const { walls, door, window } = place.sizes
  const lines: string[] = []
  if (!LINE_OF('walls').test(text)) lines.push(`walls outside ${feetWord(walls.outside)} inside ${feetWord(walls.inside)}`)
  if (!LINE_OF('doors').test(text)) lines.push(`doors height ${feetWord(door.height)}`)
  if (!LINE_OF('windows').test(text)) lines.push(`windows sill ${feetWord(window.sill)} height ${feetWord(window.height)}`)
  return lines
}

/** The text with its place's lines before it, or null when the place adds none (see the file's head). */
export function placedText(text: string, fields: PlaceFields): PlacedText | null {
  const place = placeOf(fields)
  const lines = placeLinesFor(text, place)
  return lines.length === 0 ? null : { text: `${lines.join('\n')}\n${text}`, lines, place }
}

/** A line number of the placed text as the person's text numbers it; an added line has none. */
const back = (line: number, added: number): number | null => (line > added ? line - added : null)

/** Every "line 12", "lines 3 and 5" and "lines 3-5" in a sentence, counted back by the added lines. */
export function linesCountedBack(sentence: string, added: number): string {
  return sentence.replace(/\b([Ll]ines?\s+)(\d+(?:(?:\s*,\s*|\s+and\s+|\s+or\s+|\s*-\s*|\s+to\s+)\d+)*)/g, (_whole, word: string, numbers: string) =>
    `${word}${numbers.replace(/\d+/g, (n) => String(back(Number(n), added) ?? Number(n)))}`,
  )
}

function problemBack(problem: RoomsProblem, added: number): RoomsProblem {
  return {
    ...problem,
    line: problem.line === null ? null : back(problem.line, added),
    message: linesCountedBack(problem.message, added),
    ...(problem.fixes === undefined ? {} : { fixes: problem.fixes.map((fix) => ({ ...fix, line: back(fix.line, added) ?? fix.line })) }),
  }
}

/** What the compiler said of the placed text, with every line number the person's own. */
export function resultCountedBack(result: RoomsResult, added: number): RoomsResult {
  return {
    ...result,
    problems: result.problems.map((p) => problemBack(p, added)),
    warnings: result.warnings.map((p) => problemBack(p, added)),
    guesses: result.guesses.map((g) => linesCountedBack(g, added)),
    ...(result.roomRows === undefined ? {} : { roomRows: result.roomRows.map((row) => ({ ...row, line: back(row.line, added) ?? row.line })) }),
  }
}

/** The answer's line naming the sizes the place set and the lines that set them, in English as the write's answer is. */
export function placeSizesLine(place: Place, lines: readonly string[]): string {
  const where = place.country === null ? said('write.place.fromFeet') : said('write.place.fromCountry', { country: countryInText(place.country) })
  return english(said('write.place.sizes', { place: where, lines: joined(lines.map((line) => `'${line}'`), 'join.comma', 'join.and') }))
}
