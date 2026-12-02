/**
 * LVL-53: a room's sloping floor, from spot levels on it.
 *
 * A room MAY state `spotLevels`, two or more points of the plan each with its level in metres
 * above (+) or below (-) the room's own floor level, which is its storey's floor and its
 * `floorOffset` (LVL-7). The floor is the one even plane that fits them best (least squares,
 * CNT-49's `fitGradient`): spots along one line leave it level across that line. Spots that do not
 * lie on one plane are met as nearly as one plane can, and `offBy` says how far the furthest one is
 * off, so it is said (`room/spot-off-plane`), never hidden.
 *
 * The plane is read where the floor meets another: at a door or a doorless opening, the floor's
 * level is the plane's at the middle of the way through (`openingFloorLevel`), so a wet room whose
 * floor falls to a drain from a door at 0 has no step at that door. The ceiling is not moved: it
 * stays level at the room's floor level and its height, so the room's height runs from its least,
 * over the highest spot of the floor, to its most (`roomFloorRange`).
 *
 * Pure, and never throws.
 */

import type { FloorPlan, Opening, PlanIndex, Room } from './plan'
import { indexPlan } from './plan'
import type { Issue } from './validate'
import { fitGradient } from './groundSurface'
import { pointInPolygon } from './innerPoint'
import { tryRoomPolygon } from './room'
import { roomFloorOffset } from './steps'
import { tolerance } from './tolerances'
import { metresText } from './rounding'
import type { Vec2 } from './vec2'
import { wallFrameAt } from './wall'
import { english, name, num, said, type Said, type Value } from '../messages/say'
import { withSaid } from './issueWords'

/** The even plane of a room's floor through its spot levels, in metres off the room's own floor level. */
export interface FloorPlane {
  /** The plane's level at a point of the plan, off the room's own floor level. */
  readonly at: (p: Vec2) => number
  /** How much the floor rises per metre along x and along y. */
  readonly gradient: Vec2
  /** Its fall in percent, at its steepest. */
  readonly slope: number
  /** How far the plane is off the furthest spot, metres; 0 when every spot is met. */
  readonly offBy: number
  /** The spot it is furthest off (its number in `spotLevels`, from 1), or null when every one is met. */
  readonly worst: number | null
}

/** The room's spot levels as points, the ones with finite figures. */
function spotsOf(room: Room): { at: Vec2; level: number }[] {
  return (room.spotLevels ?? [])
    .filter((spot) => Number.isFinite(spot.at[0]) && Number.isFinite(spot.at[1]) && Number.isFinite(spot.level))
    .map((spot) => ({ at: { x: spot.at[0], y: spot.at[1] }, level: spot.level }))
}

/** Whether a room states a floor that slopes: two or more spot levels. */
export function statesFloorFall(room: Room): boolean {
  return spotsOf(room).length >= 2
}

/** Whether any room of the plan states spot levels on its floor. */
export function planHasFloorFalls(plan: Pick<FloorPlan, 'rooms'>): boolean {
  return plan.rooms.some(statesFloorFall)
}

/** The plane through a room's spot levels, or null when it states fewer than two. */
export function roomFloorPlane(room: Room): FloorPlane | null {
  const spots = spotsOf(room)
  if (spots.length < 2) return null
  const mean = { x: spots.reduce((a, p) => a + p.at.x, 0) / spots.length, y: spots.reduce((a, p) => a + p.at.y, 0) / spots.length }
  const level = spots.reduce((a, p) => a + p.level, 0) / spots.length
  const gradient = fitGradient(spots, mean, level)
  const at = (p: Vec2): number => level + gradient.x * (p.x - mean.x) + gradient.y * (p.y - mean.y)
  let offBy = 0
  let worst: number | null = null
  spots.forEach((spot, i) => {
    const off = Math.abs(at(spot.at) - spot.level)
    if (off > offBy) {
      offBy = off
      worst = i + 1
    }
  })
  return { at, gradient, slope: Math.hypot(gradient.x, gradient.y) * 100, offBy, worst: offBy > tolerance('noLength') ? worst : null }
}

/**
 * The room's floor level at a point of the plan, in metres off its storey's floor: its offset, and
 * on a sloping floor the plane's level there.
 */
export function roomFloorLevelAt(room: Room, p: Vec2): number {
  const plane = roomFloorPlane(room)
  return roomFloorOffset(room) + (plane === null ? 0 : plane.at(p))
}

/** The middle of an opening on its wall's centre line, or null when its wall is not in the plan. */
export function openingMiddle(index: PlanIndex, opening: Opening): Vec2 | null {
  const wall = index.wallsById.get(opening.wall)
  if (wall === undefined) return null
  try {
    return wallFrameAt(wall, opening.offset + opening.width / 2).point
  } catch {
    return null
  }
}

/** The room's floor level at the middle of a door or opening, off its storey's floor; its offset when that cannot be found. */
export function openingFloorLevel(plan: FloorPlan, room: Room, opening: Opening, index: PlanIndex = indexPlan(plan)): number {
  if (!statesFloorFall(room)) return roomFloorOffset(room)
  const at = openingMiddle(index, opening)
  return at === null ? roomFloorOffset(room) : roomFloorLevelAt(room, at)
}

/** A sloping floor's lowest and highest level over the room, off its storey's floor, and the height under its level ceiling. */
export interface FloorRange {
  readonly low: number
  readonly high: number
  /** How far it falls from its highest to its lowest, metres. */
  readonly fall: number
  /** The fall in percent at its steepest. */
  readonly slope: number
}

/**
 * The lowest and highest level of a room's sloping floor over its outline (a plane's extremes are
 * at the outline's corners), or null when it states no spot levels or its outline cannot be found.
 */
export function roomFloorRange(room: Room, index: PlanIndex): FloorRange | null {
  const plane = roomFloorPlane(room)
  if (plane === null) return null
  const outline = tryRoomPolygon(room, index)
  if (outline === null || outline.length < 3) return null
  const offset = roomFloorOffset(room)
  const levels = outline.map((p) => offset + plane.at(p))
  const low = Math.min(...levels)
  const high = Math.max(...levels)
  return { low, high, fall: high - low, slope: plane.slope }
}

/** How far a point lies from a polygon's edges. */
function distanceToEdges(p: Vec2, polygon: readonly Vec2[]): number {
  let best = Infinity
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!
    const b = polygon[(i + 1) % polygon.length]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const span = dx * dx + dy * dy
    const t = span === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / span))
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)))
  }
  return best
}

const issue = (id: string, code: string, sentence: Said): Issue =>
  withSaid({ entity: 'room', id, code, message: english(sentence), severity: 'warning' }, sentence)

/** A length in millimetres, as a figure. */
const mm = (value: number): Value => num(String(Math.round(value * 1000)))

/**
 * The checks on rooms' spot levels: spots that lie on no one plane (`room/spot-off-plane`, more
 * than `sameFloorLevel` off it) and a spot outside the room's outline (`room/spot-outside`; one on
 * the outline, at a door's edge, is inside). A room in `broken` is left out.
 */
export function floorFallIssues(plan: FloorPlan, index: PlanIndex, broken: ReadonlySet<string>): Issue[] {
  const issues: Issue[] = []
  for (const room of plan.rooms) {
    if (broken.has(room.id) || room.spotLevels === undefined) continue
    const plane = roomFloorPlane(room)
    if (plane !== null && plane.worst !== null && plane.offBy > tolerance('sameFloorLevel')) {
      issues.push(issue(room.id, 'room/spot-off-plane', said('issue.room/spot-off-plane', { room: name(room.id), spot: num(String(plane.worst)), off: mm(plane.offBy) })))
    }
    const outline = tryRoomPolygon(room, index)
    if (outline === null || outline.length < 3) continue
    room.spotLevels.forEach((spot, i) => {
      const p = { x: spot.at[0], y: spot.at[1] }
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return
      if (pointInPolygon(p, outline) || distanceToEdges(p, outline) <= tolerance('noLength')) return
      issues.push(issue(room.id, 'room/spot-outside', said('issue.room/spot-outside', { room: name(room.id), spot: num(String(i + 1)), x: num(metresText(p.x)), y: num(metresText(p.y)) })))
    })
  }
  return issues
}
