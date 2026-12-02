/**
 * CMD-111: a room whose only way in passes through a stair or lift room.
 *
 * A route that walks through a stair or lift room on one floor (it comes in by a door and leaves
 * by another, and does not change floor there) is checked against the floor's ways with that room
 * taken out. When no other way joins the two ends of that stretch, the stair or lift room is the
 * only way through, and the route says so: a trolley route or a way out that ends beyond it
 * depends on a room that is a stair or a lift. Pure: a survey and a route in, rooms out.
 */
import { OUTSIDE, wayGraph, type Route } from './measure'
import type { Survey } from './survey'

export interface OnlyThroughStair {
  /** The stair or lift room every way passes through. */
  readonly room: string
  readonly use: 'stair' | 'lift'
  /** The room the stretch starts at and the room (or `outside`) it ends at, on the room's floor. */
  readonly from: string
  readonly to: string
}

/** The stair and lift rooms a route walks through on one floor that no other way on the floor avoids. */
export function onlyThroughStairs(survey: Survey, route: Route): readonly OnlyThroughStair[] {
  const found: OnlyThroughStair[] = []
  const { rooms, floors } = route
  for (let i = 1; i + 1 < rooms.length; i++) {
    const id = rooms[i]!
    const use = survey.byId.get(id)?.facts.use
    if (use !== 'stair' && use !== 'lift') continue
    const floor = floors[i]
    // Where the way changes floor the stair room is the way between floors, not a room in the way.
    if (floor === undefined || floors[i - 1] !== floor || floors[i + 1] !== floor) continue
    let a = i - 1
    while (a > 0 && floors[a - 1] === floor) a--
    let b = i + 1
    while (b + 1 < rooms.length && floors[b + 1] === floor) b++
    const start = rooms[a]!
    const end = rooms[b]!
    const goal = b === rooms.length - 1 && route.to === 'outside' ? OUTSIDE : end
    const { next } = wayGraph(survey, floor)
    const seen = new Set<string>([start, id])
    const queue = [start]
    let reached = false
    while (queue.length > 0 && !reached) {
      for (const way of next.get(queue.shift()!) ?? []) {
        if (way.room === goal) { reached = true; break }
        if (seen.has(way.room)) continue
        seen.add(way.room)
        queue.push(way.room)
      }
    }
    if (!reached) found.push({ room: id, use, from: start, to: goal === OUTSIDE ? 'outside' : end })
  }
  return found
}
