/**
 * CMD-93: where a room's outline runs along a wall, and the stretches two rooms share.
 *
 * A room's outline names one wall for each of its sides. Where a side runs along two walls in one
 * line (the rooms text compiler draws a room's side as the wall it shares with a smaller room and
 * an outside wall beyond it), the side names one of them, and the other has no side of the room
 * on it although the room lies against its face. `roomSpan` reads the face too, so a merge finds
 * every stretch two rooms truly share, and a refusal names only the rooms that share one.
 *
 * `sideRooms`: the rooms on each face of a moved side's walls, so a plain side move names the rooms
 * on the room's own side that grow or shrink with it, and how to keep them (`only`, `jog.ts`).
 *
 * Pure: a survey in, spans out.
 */
import { dot, sub, tolerance, wallAxis, type Vec2, type Wall } from '@ongrid/floorplan/geometry'
import { english, joined, name, said as sentence } from '@ongrid/floorplan/messages'
import type { Survey, SurveyRoom } from '../quantities/survey'

/** Where a room's outline runs along a wall: its span from the wall's start, and +1 or -1 for the way the outline goes. */
export interface Span {
  readonly lo: number
  readonly hi: number
  readonly sign: number
}

/** The longer of two spans, the first when they tie. */
const longer = (best: Span | null, span: Span): Span => (best === null || span.hi - span.lo > best.hi - best.lo ? span : best)

/**
 * Where the room's outline lies on a straight wall's face, whichever wall its sides name: each side
 * square to the wall's normal, half the wall's thickness off its centre line, clipped to the wall's
 * own length. The longest such stretch, or null when the outline does not run along it.
 */
export function faceSpan(room: SurveyRoom, wall: Wall): Span | null {
  if (wall.arc !== undefined) return null
  const axis = wallAxis(wall)
  const slack = tolerance('gap')
  let best: Span | null = null
  for (const edge of room.edges) {
    if (edge.length <= slack) continue
    const d = sub(edge.to, edge.from)
    if (Math.abs(dot(d, axis.normal)) / edge.length > tolerance('squareCorner')) continue
    const mid = { x: (edge.from.x + edge.to.x) / 2, y: (edge.from.y + edge.to.y) / 2 }
    if (Math.abs(Math.abs(dot(sub(mid, axis.start), axis.normal)) - wall.thickness / 2) > slack) continue
    const a = dot(sub(edge.from, axis.start), axis.dir)
    const b = dot(sub(edge.to, axis.start), axis.dir)
    const lo = Math.max(Math.min(a, b), 0)
    const hi = Math.min(Math.max(a, b), axis.length)
    if (hi - lo > tolerance('cutPieceShortest')) best = longer(best, { lo, hi, sign: b >= a ? 1 : -1 })
  }
  return best
}

/** Where a room's outline runs along a wall: the sides that name it, else (CMD-93) its face. */
export function roomSpan(room: SurveyRoom, wall: Wall): Span | null {
  const axis = wallAxis(wall)
  let best: Span | null = null
  for (const edge of room.edges) {
    if (edge.wall?.id !== wall.id) continue
    const a = dot(sub(edge.from, axis.start), axis.dir)
    const b = dot(sub(edge.to, axis.start), axis.dir)
    best = longer(best, { lo: Math.min(a, b), hi: Math.max(a, b), sign: b >= a ? 1 : -1 })
  }
  return best ?? faceSpan(room, wall)
}

/** A stretch of wall two rooms share, one on each face: from `s0` to `s1` along it. */
export interface SharedStretch {
  readonly wall: Wall
  readonly s0: number
  readonly s1: number
}

/** Every stretch of straight wall the two rooms share, one room on each face (WRT-50, CMD-93). */
export function sharedStretches(survey: Survey, aId: string, bId: string): SharedStretch[] {
  const plan = survey.plan
  const A = survey.byId.get(aId)
  const B = survey.byId.get(bId)
  const aRoom = plan.rooms.find((r) => r.id === aId)
  const bRoom = plan.rooms.find((r) => r.id === bId)
  if (!A || !B || !aRoom || !bRoom || (aRoom.floor ?? 'ground') !== (bRoom.floor ?? 'ground')) return []
  const out: SharedStretch[] = []
  for (const id of new Set(aRoom.boundary.filter((w) => bRoom.boundary.includes(w)))) {
    const wall = plan.walls.find((w) => w.id === id)
    if (!wall || wall.arc !== undefined) continue
    const ea = roomSpan(A, wall)
    const eb = roomSpan(B, wall)
    // The two outlines run along the wall the opposite way: one room on each face.
    if (!ea || !eb || ea.sign === eb.sign) continue
    const s0 = Math.max(ea.lo, eb.lo)
    const s1 = Math.min(ea.hi, eb.hi)
    if (s1 - s0 > tolerance('cutPieceShortest')) out.push({ wall, s0, s1 })
  }
  return out
}

/** The rooms that share a stretch of wall with a room, by id, in plan order. */
export function roomsSharingWall(survey: Survey, roomId: string): string[] {
  return survey.plan.rooms.filter((r) => r.id !== roomId && survey.byId.has(r.id) && sharedStretches(survey, roomId, r.id).length > 0).map((r) => r.id)
}

/** The rooms on each face of a side's walls besides the room: on its own face (they move with it) and across. */
export function sideRooms(survey: Survey, roomId: string, wallIds: ReadonlySet<string>, out: Vec2): { same: SurveyRoom[]; across: SurveyRoom[] } {
  const same: SurveyRoom[] = []
  const across: SurveyRoom[] = []
  for (const room of survey.rooms) {
    if (room.facts.id === roomId) continue
    let faces = 0
    for (const edge of room.edges) {
      if (edge.wall === null || !wallIds.has(edge.wall.id) || edge.length === 0) continue
      // The floor is on the left of every edge, so its own way out is to the right.
      faces = dot({ x: (edge.to.y - edge.from.y) / edge.length, y: -(edge.to.x - edge.from.x) / edge.length }, out)
      if (Math.abs(faces) > 1 - tolerance('squareCorner')) break
    }
    if (faces > 1 - tolerance('squareCorner')) same.push(room)
    else if (faces < -1 + tolerance('squareCorner')) across.push(room)
  }
  return { same, across }
}

/** The line a plain move adds when it moved other rooms on the room's own side too. */
export function sameSideSaid(survey: Survey, roomId: string, same: readonly SurveyRoom[], by: number): string[] {
  if (same.length === 0) return []
  const room = name(survey.byId.get(roomId)!.facts.name)
  // Two rooms by name, more as the first and a count, so the answer does not grow with the building.
  const rooms = same.length > 2 ? sentence('edit.jog.others', { room: name(same[0]!.facts.name), count: same.length - 1 }) : joined(same.map((r) => name(r.facts.name)), 'join.comma', 'join.and')
  return [english(sentence(by >= 0 ? 'edit.jog.sameSide.out' : 'edit.jog.sameSide.in', { rooms, room }))]
}
