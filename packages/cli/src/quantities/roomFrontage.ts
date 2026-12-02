/**
 * ARE-111: how much of each room's outline lies against each neighbour, and how much faces the
 * outside, for the room schedule.
 *
 * A side of a room's outline (its holes' too) lies against another room when that room has a side
 * running the opposite way, no further away than the wall between them is thick (a virtual wall
 * has none: the sides meet). The length is how far the two overlap along the line. What no room
 * covers faces the outside: nothing drawn beyond the wall, so a street, a yard or a mall that is
 * no room of the plan all read as outside. A zone is part of its room: it has no frontage and is
 * no neighbour. Measured along the outline, never along the wall's centre line.
 *
 * Pure: the survey in, lengths in metres out.
 */
import { tolerance, type Vec2 } from '@ongrid/floorplan/geometry'
import { ALONG_WALL_SINE } from '../describe/facts'
import { ON_FACE_M, type RoomEdge, type Survey, type SurveyRoom } from './survey'

/** One neighbour of a room and the length of outline shared with it, in metres. */
export interface RoomFrontage {
  /** The neighbouring room's id, or null for the outside. */
  readonly to: string | null
  readonly length: number
}

export const FRONTAGE_RULE =
  'Frontage is the length of a room\'s outline, along its wall faces, that lies against another room, or that faces the outside when no room of the plan lies beyond the wall. It is measured, not weighted, and says nothing of doors or glass.'

const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y
const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x

/** Where `other` lies against `edge` on the far side of its wall, as an interval along `edge`, or null. */
export function against(edge: RoomEdge, other: RoomEdge): readonly [number, number] | null {
  if (edge.length < tolerance('noLength') || other.length < tolerance('noLength')) return null
  const u = { x: (edge.to.x - edge.from.x) / edge.length, y: (edge.to.y - edge.from.y) / edge.length }
  const v = { x: (other.to.x - other.from.x) / other.length, y: (other.to.y - other.from.y) / other.length }
  // Running the opposite way, in line with it.
  if (Math.abs(cross(u, v)) > ALONG_WALL_SINE || dot(u, v) >= 0) return null
  // The floor is on the left of a side: the far side of its wall is on the right.
  const across = (p: Vec2): number => -cross(u, { x: p.x - edge.from.x, y: p.y - edge.from.y })
  const thick = (e: RoomEdge): number => (e.wall === null || e.wall.virtual === true ? 0 : e.wall.thickness)
  const gap = Math.max(thick(edge), thick(other))
  for (const p of [other.from, other.to]) if (across(p) < -ON_FACE_M || across(p) > gap + ON_FACE_M) return null
  const a = dot({ x: other.from.x - edge.from.x, y: other.from.y - edge.from.y }, u)
  const b = dot({ x: other.to.x - edge.from.x, y: other.to.y - edge.from.y }, u)
  const from = Math.max(0, Math.min(a, b))
  const to = Math.min(edge.length, Math.max(a, b))
  return to - from > ON_FACE_M ? [from, to] : null
}

/** The length the intervals cover together. */
function covered(intervals: readonly (readonly [number, number])[]): number {
  let total = 0
  let end = -Infinity
  for (const [from, to] of [...intervals].sort((a, b) => a[0] - b[0])) {
    if (to <= end) continue
    total += to - Math.max(from, end)
    end = to
  }
  return total
}

/** One room's frontage: each neighbour's shared length, and the outside, longest first. */
export function roomFrontage(survey: Survey, room: SurveyRoom): readonly RoomFrontage[] {
  const others = survey.rooms.filter((o) => o.facts.floor === room.facts.floor && o.facts.id !== room.facts.id && o.facts.zoneOf === undefined)
  const shared = new Map<string, number>()
  let outside = 0
  for (const edge of room.edges) {
    const all: (readonly [number, number])[] = []
    for (const other of others) {
      const parts = other.edges.map((e) => against(edge, e)).filter((p): p is readonly [number, number] => p !== null)
      if (parts.length === 0) continue
      shared.set(other.facts.id, (shared.get(other.facts.id) ?? 0) + covered(parts))
      all.push(...parts)
    }
    outside += Math.max(0, edge.length - covered(all))
  }
  const rows: RoomFrontage[] = [...shared].map(([to, length]) => ({ to, length }))
  if (outside > ON_FACE_M) rows.push({ to: null, length: outside })
  return rows.sort((a, b) => b.length - a.length || (a.to ?? '').localeCompare(b.to ?? ''))
}
