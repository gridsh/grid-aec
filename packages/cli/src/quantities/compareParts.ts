/**
 * CMD-126: what `grid_compare` says of each option beside its areas: the openings by kind and by
 * the side of the building they are on, the parking bays and the columns, and whether bedrooms are
 * worth counting at all (a warehouse has none to compare).
 */
import { planBayCounts, planFacing, planFlats, soundColumns, type FloorPlan } from '@ongrid/floorplan/geometry'

/** The word for an opening between two rooms or onto nothing the outside face of a wall looks at. */
export const INSIDE_SIDE = 'inside'

export interface OpeningCounts {
  readonly total: number
  /** By kind: the opening's own kind (roller, garage, single...), else its type (door, window, opening). */
  readonly byKind: Readonly<Record<string, number>>
  /** By the way its wall faces outside (a compass point), or `inside`; each side by kind. */
  readonly bySide: Readonly<Record<string, Readonly<Record<string, number>>>>
}

const add = (counts: Record<string, number>, key: string): void => {
  counts[key] = (counts[key] ?? 0) + 1
}

export function openingCounts(plan: FloorPlan): OpeningCounts {
  const faces = new Map(planFacing(plan).openings.map((o) => [o.opening, o.faces as string] as const))
  const byKind: Record<string, number> = {}
  const bySide: Record<string, Record<string, number>> = {}
  for (const opening of plan.openings) {
    const kind = opening.kind ?? opening.type
    const side = faces.get(opening.id) ?? INSIDE_SIDE
    add(byKind, kind)
    add((bySide[side] ??= {}), kind)
  }
  return { total: plan.openings.length, byKind, bySide }
}

export const bayCount = (plan: FloorPlan): number => planBayCounts(plan).reduce((sum, floor) => sum + floor.count, 0)

export const columnCount = (plan: FloorPlan): number => soundColumns(plan).length

/** Bedrooms are stated for a plan that is a home: a room used as a bedroom, or a flat. */
export function homeHasBedrooms(plan: FloorPlan, bedrooms: number): boolean {
  return bedrooms > 0 || planFlats(plan).length > 0
}

/** "roller 2, window 4" for a table of counts, largest first. */
export function kindCounts(counts: Readonly<Record<string, number>>): string {
  return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([key, n]) => `${key} ${n}`).join(', ')
}
