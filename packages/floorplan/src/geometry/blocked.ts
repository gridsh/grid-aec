/**
 * CMD-87: a door, window or doorless opening that was blocked up, filled in to its wall, as a
 * survey of an old building finds it. The plan says so with a fact of the person's own (C9):
 * `blocked: true`, and `infill: "recessed"` when the filling is set back in the reveal (else it is
 * flush with the wall). The existing-against-proposed opening table reads the same fact.
 *
 * A blocked opening is drawn as an outline over the wall, is no glass and no way through, and is
 * no door or window to supply. Reopening it, in a plan with phases, is the blocked one demolished
 * and an open one new in its place: the change take-off reads that as its infill removed.
 *
 * This file is the one reading of those facts. Pure.
 */
import type { Opening } from '../types/floorplan'

/** How a blocked opening is filled: flush with the wall's face, or set back in its reveal. */
export type BlockedInfill = 'flush' | 'recessed'

/** Whether the opening is blocked up: it carries the fact `blocked: true`. */
export function openingBlockedUp(opening: { readonly properties?: Opening['properties'] } | undefined): boolean {
  return opening?.properties?.['blocked'] === true
}

/** How a blocked opening is filled (the fact `infill: "recessed"`, else flush); null for one that is open. */
export function blockedInfill(opening: { readonly properties?: Opening['properties'] } | undefined): BlockedInfill | null {
  if (!openingBlockedUp(opening)) return null
  const infill = opening?.properties?.['infill']
  return typeof infill === 'string' && infill.trim().toLowerCase() === 'recessed' ? 'recessed' : 'flush'
}
