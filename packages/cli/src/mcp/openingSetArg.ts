/**
 * VEW-119: `grid_change_opening`'s `set`, read from its text: `inside`, `middle` or `outside`, a
 * depth in metres from the wall's outside face (`0.35`), or `none` to take the set out.
 */
import { english, said } from '@ongrid/floorplan/messages'
import { OPENING_SET_PLACES, type Opening } from '@ongrid/floorplan/types/floorplan'
import { ToolRefusal } from './toolkit'

/** The set the text gives, or null for `none`; refused with what it takes. */
export function openingSetArg(text: string): NonNullable<Opening['set']> | null {
  const word = text.trim().toLowerCase()
  if (word === 'none') return null
  const place = OPENING_SET_PLACES.find((p) => p === word)
  if (place !== undefined) return place
  const depth = /^\d+(\.\d+)?$/.test(word) ? Number(word) : Number.NaN
  if (Number.isFinite(depth) && depth >= 0) return depth
  throw new ToolRefusal(english(said('edit.opening.setRefused', { given: text })))
}
