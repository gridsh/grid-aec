/**
 * CMD-85 (C16): a base plan's rooms in its fit-out.
 *
 * The base's rooms, as they stand after its own work, are read into the fit-out as existing,
 * after the fit-out's own, unless the fit-out replaces them: by a room of its own with the same
 * id, or by a room of its own over the same floor (two rooms sharing floor, as the drawing's own
 * overlap check finds it, `roomOverlaps`). So a fit-out that restates every base room, under its
 * ids or under ids of its own, reads exactly as before, and one that states only the rooms it
 * changes keeps the others. A base room with an id the fit-out gives any part of its own is
 * replaced too. A base room that stands on a wall the fit-out demolishes is read as demolished:
 * it stands before the work only.
 *
 * Kept apart from `mergeBase` (`phases.ts`) because it measures the rooms, and the measuring
 * reads the phases. Pure: plans in, the merge out.
 */
import type { FloorPlan, Room } from './plan'
import { planInState, type BaseMerge } from './phases'
import { roomOverlaps } from './overlaps'

/** The parts of a fit-out with ids, of every kind a room's id may clash with. */
const ownIds = (plan: FloorPlan): Set<string> =>
  new Set([...plan.walls, ...plan.openings, ...plan.rooms, ...(plan.items ?? []), ...(plan.stairs ?? []), ...(plan.columns ?? [])].map((part) => part.id))

/**
 * The merge of `plan` (the fit-out as its file states it) on `base` (as read, patterns expanded)
 * with the base's rooms read in that the fit-out does not replace (see the header), and their ids
 * in `rooms`. The same merge when it reads in none.
 */
export function withBaseRooms(merge: BaseMerge, plan: FloorPlan, base: FloorPlan): BaseMerge {
  const shell = planInState(base, 'after')
  if (shell.rooms.length === 0) return merge
  const taken = ownIds(plan)
  const demolished = new Set(plan.walls.filter((wall) => wall.phase === 'demolished').map((wall) => wall.id))
  const candidates = shell.rooms
    .filter((room) => !taken.has(room.id))
    .map((room): Room => ({ ...room, phase: [...room.boundary, ...(room.holes ?? []).flat()].some((id) => demolished.has(id)) ? 'demolished' : 'existing' }))
  if (candidates.length === 0) return merge
  const mine = new Set(plan.rooms.map((room) => room.id))
  const trial: FloorPlan = { ...merge.plan, rooms: [...merge.plan.rooms, ...candidates] }
  const found = roomOverlaps(trial)
  const replaced = new Set<string>()
  // A pair the overlap check could not compare is read as replaced: a room is never counted twice.
  for (const pair of [...found.overlaps.map((o) => o.rooms), ...found.uncompared.map((u) => u.rooms)]) {
    const [a, b] = pair
    if (mine.has(a) && !mine.has(b)) replaced.add(b)
    if (mine.has(b) && !mine.has(a)) replaced.add(a)
  }
  const rooms = candidates.filter((room) => !replaced.has(room.id))
  if (rooms.length === 0) return merge
  return { ...merge, plan: { ...merge.plan, rooms: [...merge.plan.rooms, ...rooms] }, rooms: new Set(rooms.map((room) => room.id)) }
}
