/**
 * CMD-127: how a count of mats in a room's name or the brief is read. A room written to its walls'
 * centre lines, or by a module, is counted at the size it was written at (to the middle of its
 * walls), not at its net floor; and the plan's stated mat, when it states one, is the mat counted
 * by. The answer says which reading it used. Pure: it reads words and a plan's display, nothing else.
 */
import { say } from '@ongrid/floorplan/messages'
import { matArea, type Mat } from '@ongrid/floorplan/types/units'

/** What a mat count is read on: the net floor, or the size the room was written at (to the walls' middles). */
export type MatBasis = 'net' | 'centre'

/** Grid's own default mat when the plan states none: 0.9 × 1.8 m, citing no document. */
export const DEFAULT_MAT = { width: 0.9, length: 1.8 } as const

const CENTRE_WORDS = /\b(?:cent(?:re|er)\s*-?\s*lines?|(?:to|at|on|by)\s+(?:the\s+)?cent(?:re|er)s?|cent(?:re|er)\s+(?:to|of)|modules?|modular)\b/i

/** The basis words written say a room was written on: centre lines or a module read as centre, else net. */
export function matBasisOf(...words: ReadonlyArray<string | null | undefined>): MatBasis {
  return words.some((w) => w != null && CENTRE_WORDS.test(w)) ? 'centre' : 'net'
}

/** The mat a count is read with: its square metres, and how it is said. */
export interface MatReading {
  readonly area: number
  /** Whether it is the plan's own stated mat. */
  readonly stated: boolean
  readonly said: string
}

const two = (n: number): string => n.toFixed(2)

export function matReading(stated: Mat | undefined): MatReading {
  if (stated === undefined) return { area: DEFAULT_MAT.width * DEFAULT_MAT.length, stated: false, said: say('en', 'brief.mat.default', { width: two(DEFAULT_MAT.width), length: two(DEFAULT_MAT.length) }) }
  const area = matArea(stated)
  return { area, stated: true, said: say('en', 'brief.mat.stated', { area: two(area) }) }
}
