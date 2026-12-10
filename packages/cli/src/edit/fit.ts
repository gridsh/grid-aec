/**
 * WRT-18: a change is written only when it leaves the drawing with no problem it did not have.
 * `newProblems` is that check, of any severity, the one `writeChange` makes before it writes;
 * `largestFit` finds the largest move up to the one asked for that passes it, so a side that
 * cannot move as far as asked is refused with the move that fits (`sideMoveThatFits`).
 *
 * Pure: plans and patches in, problems and figures out.
 */
import { dot, RAMP_PLACE_CODES, sub, tolerance, validatePlan, type FloorPlan } from '@ongrid/floorplan/geometry'
import { english, name, num, said as sentence } from '@ongrid/floorplan/messages'
import { insideAcross, moveRoomSide, type Patch } from './edits'
import { onlyThisRoom } from './jog'
import { designWarning, EditRefused, leastRoomSide, warned } from './refused'
import { roomSide } from './sideNames'
import type { Vec2 } from '@ongrid/floorplan/geometry'
import type { Survey } from '../quantities/survey'

/**
 * The narrowest a room is left across the side that moves: the least inside size
 * `grid_move_room_side` takes, by or to, and the least length `grid_add_room` takes. WRT-123: a
 * room narrower than `leastRoomSide()` is the person's choice, made and warned
 * (`edit/room-narrow`); only a move that leaves no floor across, under a centimetre, is refused.
 */
export const NARROWEST_ACROSS = 0.01

export type DrawingIssue = ReturnType<typeof validatePlan>['issues'][number]

/** What a change checks a patch with before it is written: the problems it would add. */
export type ProblemsOf = (patch: Patch) => DrawingIssue[]

/**
 * What a change may add without being refused, because it reports the design asked for rather
 * than a fault in the drawing. WRT-123: an error the check finds is a part it leaves out of the
 * drawing, which cannot exist as asked, so it is never let through; a design finding warns. Let
 * through: a floor that sits back from or over the one below, as an extension does; a wall whose stated kind the rooms round it read otherwise, kept as stated; a
 * fixture's fit, which `grid_place_item` answers; a stair's short going (LVL-35) or stated steps
 * off the stride (LVL-48), a question
 * the stair's tools answer with, never a refusal; (ARE-118) a bay's place against the walls,
 * columns, doorways and rooms round it, which `grid check` says; a door flows of different kinds share
 * (CMD-99), which `grid_draw_flow` answers with; (CMD-125) a ramp's place against what stands round it,
 * which `grid check` says; and a ramp's change of grade or a profile that does
 * not fit its run (LVL-45), which the answer gives with the length it needs.
 */
const RAMP_MAY_ADD = new Set(['plan/ramp-grade-change', 'plan/ramp-profile-length-differs', 'plan/ramp-profile-rise-differs'])
const BAY_PLACE = new Set(['plan/bay-in-wall', 'plan/bay-on-column', 'plan/bay-blocks-doorway', 'plan/bay-in-room', 'plan/bay-outside-rooms'])
const MAY_ADD = (issue: DrawingIssue): boolean => issue.severity !== 'error' && (issue.code.startsWith('item/') || BAY_PLACE.has(issue.code) || RAMP_PLACE_CODES.has(issue.code) || issue.code === 'floor/out-of-line' || issue.code === 'floor/set-back' || issue.code === 'floor/split-level' || issue.code === 'wall/kind-differs' || RAMP_MAY_ADD.has(issue.code) || issue.code === 'stair/going-short' || issue.code === 'stair/steps-off-stride' || issue.code === 'plan/flows-share-door')

/**
 * The drawing's problems after a change that it did not have before, of any severity, matched
 * by code and part and counted, so a problem that only changes its figures is not new. A
 * warning left on a part whose error the change clears is not new either: the change fixed more
 * than it left.
 */
export function newProblems(before: FloorPlan, after: FloorPlan): DrawingIssue[] {
  const key = (issue: DrawingIssue): string => `${issue.code}|${issue.id}`
  const was = validatePlan(before).issues
  const now = validatePlan(after).issues
  const erred = (issues: readonly DrawingIssue[]): Set<string> => new Set(issues.filter((issue) => issue.severity === 'error').map((issue) => issue.id))
  const cleared = new Set([...erred(was)].filter((id) => !erred(now).has(id)))
  const had = new Map<string, number>()
  for (const issue of was) had.set(key(issue), (had.get(key(issue)) ?? 0) + 1)
  return now.filter((issue) => {
    const left = had.get(key(issue)) ?? 0
    if (left > 0) had.set(key(issue), left - 1)
    return left === 0 && !MAY_ADD(issue) && !(issue.severity !== 'error' && cleared.has(issue.id))
  })
}

/** A refusal's list of new problems: at most three, in their own words, and how many more. */
export function problemsText(problems: readonly DrawingIssue[]): string {
  const shown = problems.slice(0, 3).map((issue) => `${JSON.stringify(issue.id)}: ${issue.message}`).join(' ')
  return `${shown}${problems.length > 3 ? ` (and ${problems.length - 3} more)` : ''}`
}

/** The finest step a move that fits is given in: a centimetre. */
const STEP = 0.01

/**
 * The largest move the same way as `asked`, and no larger, that `fits`, to the centimetre, or
 * null when none of a centimetre or more does. Found by halving between nothing and the move
 * asked for, and checked once more at the figure it gives, so a figure it gives always fits.
 */
export function largestFit(asked: number, fits: (by: number) => boolean): number | null {
  const sign = Math.sign(asked)
  let lo = 0
  let hi = Math.abs(asked)
  while (hi - lo > STEP / 2) {
    const mid = (lo + hi) / 2
    if (fits(sign * mid)) lo = mid
    else hi = mid
  }
  for (let best = Math.floor(lo / STEP + tolerance('noLength')) * STEP; best >= STEP - tolerance('noLength'); best -= STEP) {
    const by = sign * Math.round(best * 100) / 100
    if (fits(by)) return by
    if (best < lo - 3 * STEP) break
  }
  return null
}

/**
 * Moves one side of a room by `by` (WRT-3), or refuses the move when it would leave the drawing
 * with a new problem or cannot be made, saying why and the largest move the same way that fits:
 * in metres to move it, and the room's inside size it leaves.
 */
export function sideMoveThatFits(survey: Survey, roomId: string, side: string, by: number, problemsOf: ProblemsOf, only = false): Patch {
  // CMD-50: the side as rooms text names it; a name the room has no side for is refused here, listing its sides.
  const out = roomSide(survey, roomId, side).out
  // CMD-93: only the room's part of the wall, cut once for every distance tried.
  const mover = only ? onlyThisRoom(survey, roomId, side) : (distance: number): Patch => moveRoomSide(survey, roomId, side, distance)
  const move = (distance: number): { patch: Patch; problems: DrawingIssue[] } | { refused: string; code: EditRefused['code'] } => {
    try {
      const patch = mover(distance)
      return { patch, problems: problemsOf(patch) }
    } catch (error) {
      if (error instanceof EditRefused) return { refused: error.message, code: error.code }
      throw error
    }
  }
  const [least, most, rooms] = roomsAcross(survey, roomId, out)
  const leavesRoom = (distance: number): boolean => distance >= least - tolerance('noLength') && distance <= most + tolerance('noLength')
  const asked = move(by)
  if ('patch' in asked && asked.problems.length === 0 && leavesRoom(by)) {
    // WRT-123: a room the move leaves narrow is made so, and warned.
    const narrow = rooms.map((room) => ({ ...room, after: room.across + room.grows * by })).filter((room) => room.after < leastRoomSide() - tolerance('noLength') && room.after < room.across - tolerance('noLength'))
    return warned(asked.patch, narrow.map((room) => designWarning('edit/room-narrow', room.id, 'edit.warn.movedNarrow', { room: name(survey.byId.get(room.id)!.facts.name), across: num(room.after.toFixed(2)), least: num(leastRoomSide().toFixed(2)) })))
  }
  const why = 'refused' in asked ? asked.refused : asked.problems.length === 0 ? english(sentence('edit.refused.moveNoInside', { by: num(by.toFixed(2)), least: num(NARROWEST_ACROSS.toFixed(2)) })) : english(sentence('edit.fit.newProblems', { by: num(by.toFixed(2)), problems: problemsText(asked.problems) }))
  const best = largestFit(by, (distance) => {
    if (!leavesRoom(distance)) return false
    const tried = move(distance)
    return 'patch' in tried && tried.problems.length === 0
  })
  const now = insideAcross(survey, roomId, out)
  const offer = english(best === null ? sentence('edit.fit.noMove') : sentence('edit.fit.largestMove', { by: num(best.toFixed(2)), inside: num((now + best).toFixed(2)) }))
  throw new EditRefused(`${why} ${offer}`, 'refused' in asked ? asked.code : asked.problems.length === 0 ? 'edit/no-inside' : 'edit/refused')
}

/**
 * The moves the rooms on the moved wall allow, least and most: each keeps at least `NARROWEST_ACROSS` inside across the
 * side that moves (WRT-123: one narrower than `leastRoomSide()` is warned, not refused), and the
 * rooms themselves, each with its inside across now and whether it grows (1) or shrinks (-1) with
 * the move. A room on the same side of the wall as the room named grows with the move, one on the
 * other side shrinks.
 */
function roomsAcross(survey: Survey, roomId: string, out: Vec2): [number, number, { id: string; across: number; grows: 1 | -1 }[]] {
  const facing = (edge: { from: { x: number; y: number }; to: { x: number; y: number }; length: number }): number => {
    const d = sub(edge.to, edge.from)
    return dot({ x: d.y / edge.length, y: -d.x / edge.length }, out)
  }
  const square = (cosine: number, to: 1 | -1): boolean => Math.abs(cosine - to) < 1e-3
  const walls = new Set(survey.byId.get(roomId)!.edges.filter((edge) => edge.wall !== null && square(facing(edge), 1)).map((edge) => edge.wall!.id))
  let least = -Infinity
  let most = Infinity
  const rooms: { id: string; across: number; grows: 1 | -1 }[] = []
  const keeps = NARROWEST_ACROSS
  for (const room of survey.rooms) {
    if (room.polygon.length < 3) continue
    const across = insideAcross(survey, room.facts.id, out)
    for (const edge of room.edges) {
      if (edge.wall === null || !walls.has(edge.wall.id)) continue
      const f = facing(edge)
      if (square(f, 1)) {
        least = Math.max(least, keeps - across)
        rooms.push({ id: room.facts.id, across, grows: 1 })
      } else if (square(f, -1)) {
        most = Math.min(most, across - keeps)
        rooms.push({ id: room.facts.id, across, grows: -1 })
      }
    }
  }
  return [least, most, rooms.filter((room, i) => rooms.findIndex((other) => other.id === room.id) === i)]
}
