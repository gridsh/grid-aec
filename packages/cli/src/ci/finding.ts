/**
 * QAR-22: what `grid ci` finds, one finding for each place the set contradicts itself or asks a
 * person to look. A finding that fails is a contradiction: two parts of the set that cannot both
 * be right (a room states 12.00 m² and measures 11.56 m²). One that warns is a choice of design
 * the set leaves open (a door type no door names). Neither says anything of a building code.
 *
 * Each finding says what it is about, what was found, and what would fit: the figure, the tag or
 * the room that would end the contradiction, so the one line reads on its own.
 */
import { say, sayValue, type MessageKey, type Value, type Values } from '@ongrid/floorplan/messages'

/**
 * QAR-23 (C48): a design finding the plan lists in `accepted` is `accepted`, with the reason the
 * plan gives: it is reported, and it neither fails nor warns.
 */
export type CiSeverity = 'fail' | 'warn' | 'accepted'

export interface CiFinding {
  /** The code, as the result contract lists it. */
  readonly code: string
  readonly severity: CiSeverity
  /** The ids of the parts it is about; empty for the plan as a whole, the brief or the sheet list. */
  readonly where: readonly string[]
  /** What it is about, in words: `Room "Bed 1"`. */
  readonly about: string
  /** What was found, in words, with its figures. */
  readonly found: string
  /** What would fit, with the figure that would end it: `2.28 m fits`, `move 0.03 m`. */
  readonly fits: string
  /** The fix, in words. */
  readonly fix: string
  /** The line `grid ci` prints for it. */
  readonly line: string
}

/** What a check gives to make a finding: its words as keys and values, said here in English. */
export interface FindingParts {
  readonly code: string
  readonly severity: CiSeverity
  readonly where: readonly string[]
  readonly about: Value
  readonly found: string
  readonly fits: string
  readonly fix: string
}

/** One of the set's words in English, the language `grid ci` answers in. */
export const words = (key: MessageKey, values: Values = {}): string => say('en', key, values)

/** A value said in English: a name in its quotes, a sentence with its figures. */
export const spoken = (value: Value): string => sayValue('en', value)

export function finding(parts: FindingParts): CiFinding {
  const about = spoken(parts.about)
  const line = words('ci.line', { severity: words(`ci.severity.${parts.severity}`), code: parts.code, label: about, found: parts.found, fits: parts.fits })
  return { code: parts.code, severity: parts.severity, where: parts.where, about, found: parts.found, fits: parts.fits, fix: parts.fix, line }
}

/** The line a finding's fix is given by: the code's own `line.<code>.fix`, said with its values. */
export function fixOf(code: string, values: Values = {}): string {
  return words(`line.${code}.fix` as MessageKey, values)
}
