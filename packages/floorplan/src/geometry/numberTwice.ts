/**
 * CMD-94: two rooms that state one number (`number`, CNT-9). A room number names one room on a
 * door sign, a schedule and a drawing, so a number stated twice is worth a look: each room after
 * the first that states it is noted, naming the first. Numbers are matched as written, whatever
 * their capitals and the spaces round them. A zone's number is its room's, so a zone is left out.
 * Run on the whole plan only: a floor slice holds one floor's rooms.
 */
import type { FloorPlan } from './plan'
import { isFloorSlice } from './floors'
import type { Issue } from './validate'
import { english, name, said } from '../messages/say'
import { withSaid } from './issueWords'

/** The note on each room that states a number an earlier room states. */
export function roomNumberIssues(plan: FloorPlan): Issue[] {
  if (isFloorSlice(plan)) return []
  const first = new Map<string, string>()
  const issues: Issue[] = []
  for (const room of plan.rooms) {
    if (room.partOf !== undefined || room.number === undefined || room.number.trim() === '') continue
    const key = room.number.normalize('NFC').trim().toLowerCase()
    const earlier = first.get(key)
    if (earlier === undefined) {
      first.set(key, room.id)
      continue
    }
    const sentence = said('issue.room/number-twice', { room: name(room.id), number: name(room.number.trim()), other: name(earlier) })
    issues.push(withSaid({ entity: 'room', id: room.id, code: 'room/number-twice', message: english(sentence), severity: 'warning' }, sentence))
  }
  return issues
}
