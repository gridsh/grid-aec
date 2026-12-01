/**
 * Whether a plan's walls are still exactly as Grid's own writer worked them out (MSG-45).
 *
 * `grid write` keeps a fingerprint of the walls, rooms and openings it wrote (`written.revision`).
 * While the plan still has that fingerprint, nothing was drawn or changed since, so a corner fault
 * in it is Grid's own work, not a slip in a survey and not something to patch with raw walls.
 * Pure: it reads the plan and changes nothing.
 */
import { planRevision } from '../rooms/stamp'
import type { FloorPlan } from '../types/floorplan'

export function madeByWriter(plan: Pick<FloorPlan, 'walls' | 'rooms' | 'openings' | 'floors'> & { readonly written?: { readonly revision: string } | undefined }): boolean {
  const written = plan.written
  return written !== undefined && written.revision === planRevision(plan)
}
