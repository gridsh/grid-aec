/**
 * CMD-94: how many people the occupancy file beside a plan seats in each room, for the query
 * tools' `occupants` field (`grid_count sum=[area] per=occupants`). The names are counted here and
 * go no further: what leaves this file is a room id and a number.
 *
 * A plan with no occupancy file has no headcount (null), and nor has one whose file Grid cannot
 * read: `grid occupancy` says why. A seat whose room the plan does not have is counted nowhere.
 */
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { Project } from '../fs/projectFiles'
import { linkSeats, readOccupancy, type Occupancy } from './occupancy'

/** Each room's count of people, by room id, from an occupancy file already read. */
export function headcountsOf(plan: FloorPlan, occupancy: Occupancy): Map<string, number> {
  const counts = new Map<string, number>()
  for (const seat of linkSeats(plan, occupancy).linked) counts.set(seat.room, (counts.get(seat.room) ?? 0) + seat.occupants.length)
  return counts
}

/** Each room's count of people from the occupancy file beside `planFile`; null when there is none, or it cannot be read. */
export function readHeadcounts(project: Project, planFile: string, plan: FloorPlan): Map<string, number> | null {
  try {
    const read = readOccupancy(project, planFile)
    return read === null ? null : headcountsOf(plan, read.occupancy)
  } catch {
    return null
  }
}
