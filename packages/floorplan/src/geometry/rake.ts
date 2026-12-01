/**
 * A raked floor, in rows (LVL-43): a lecture hall, a small cinema, tiered seating. The room
 * states its `rake` (`RakeSchema`): the wall the rows run along (`front`), how many rows, how deep
 * each is and how much each stands above the one in front.
 *
 * The rows run parallel to the front wall, the first nearest it: its face on the room's side is
 * depth 0, the first row starts `start` metres in (none unstated) and each row is `rowDepth` deep.
 * The first row stands on the room's floor, each row behind it one `rise` higher, and the floor
 * behind the last row stays at the last row's level. A curved front wall is read by its chord.
 * Levels here are above the room's own floor; its `floorOffset` (LVL-7) is added by the reader.
 *
 * The room stays one room: measured, named and checked as one. The section, the 3D model and the
 * seat count read the rows from here; nothing else works them out.
 *
 * Pure: a plan in, plain data out.
 */

import type { Issue } from './validate'
import type { PlanIndex, Room, Wall } from './plan'
import { indexPlan } from './plan'
import type { FloorPlan } from './plan'
import { tryRoomShape } from './room'
import { pointInPolygon } from './innerPoint'
import { cutOutline, multiArea, piecesAsRings, ringOf } from './polygons'
import { tolerance } from './tolerances'
import { add, dot, length, normalize, perp, scale, sub, type Vec2 } from './vec2'
import { wallFrameAt, wallLength } from './wall'
import { metresText } from './rounding'
import { withSaid } from './issueWords'
import type { Said, Value } from '../messages/say'
import { english, name, num, said } from '../messages/say'
import { roomFloorOffset } from './steps'

/** One piece of a row's floor on the plan: its outline counter-clockwise, its holes clockwise. */
export interface RakePiece {
  readonly outline: readonly Vec2[]
  readonly holes: readonly (readonly Vec2[])[]
}

/** One row of a raked floor. */
export interface RakeRow {
  /** Its number, 1 for the row nearest the front. */
  readonly row: number
  /** Where it starts and ends, in metres from the front wall's face, into the room. */
  readonly from: number
  readonly to: number
  /** How far it stands above the room's floor, in metres. */
  readonly level: number
  /** Its floor on the plan: the band of depth cut to the room. None for a row past the room. */
  readonly pieces: readonly RakePiece[]
  /** The area of its floor, in m². */
  readonly area: number
  /** How wide it is along the front, in metres: its area over its depth. */
  readonly width: number
}

/** A room's rake, worked out. */
export interface RoomRake {
  readonly room: string
  readonly front: string
  /** A point on the front wall's face on the room's side, where depth is 0. */
  readonly origin: Vec2
  /** The way along the front, and the way into the room, unit vectors. */
  readonly along: Vec2
  readonly into: Vec2
  /** How deep the room is from the front wall's face, in metres. */
  readonly depth: number
  /** The rows, front first. */
  readonly rows: readonly RakeRow[]
  /** The floor behind the last row, at its level, or null where the rows reach the back. */
  readonly back: RakeRow | null
  /** How far the rake reaches into the room: its start and its rows. */
  readonly reach: number
}

/** Why a room's rake could not be worked out. */
export type RakeFault = 'front' | 'shape'

/** The room's rake, or the reason it has none; null for a room that states no rake. */
export function roomRakeOrFault(room: Room, index: PlanIndex): RoomRake | RakeFault | null {
  const rake = room.rake
  if (rake === undefined) return null
  const wall = index.wallsById.get(rake.front)
  if (wall === undefined || !room.boundary.includes(rake.front)) return 'front'
  const shape = tryRoomShape(room, index)
  if (shape === null || shape.polygon.length < 3) return 'shape'
  const frame = frontFrame(wall, shape.polygon, shape.holes)
  if (frame === null) return 'front'
  const { origin, along, into } = frame

  const depths = shape.polygon.map((p) => dot(sub(p, origin), into))
  const depth = Math.max(0, ...depths)
  const spans = shape.polygon.map((p) => dot(sub(p, origin), along))
  const reachAlong = Math.max(...spans.map(Math.abs)) + 1
  const whole = [ringOf(shape.polygon), ...shape.holes.map(ringOf)]

  const band = (row: number, from: number, to: number, level: number): RakeRow => {
    const corners = [
      add(origin, add(scale(along, -reachAlong), scale(into, from))),
      add(origin, add(scale(along, reachAlong), scale(into, from))),
      add(origin, add(scale(along, reachAlong), scale(into, to))),
      add(origin, add(scale(along, -reachAlong), scale(into, to))),
    ]
    const cut = to - from > tolerance('lengthEqual') ? cutOutline('intersection', [whole], [[ringOf(corners)]]) ?? [] : []
    const area = multiArea(cut)
    const pieces = area > tolerance('noArea') ? piecesAsRings(cut) : []
    return { row, from, to, level, pieces, area, width: to - from > 0 ? area / (to - from) : 0 }
  }

  const start = rake.start ?? 0
  const rows: RakeRow[] = []
  for (let k = 0; k < rake.rows; k++) {
    rows.push(band(k + 1, start + k * rake.rowDepth, start + (k + 1) * rake.rowDepth, k * rake.rise))
  }
  const reach = start + rake.rows * rake.rowDepth
  const top = (rake.rows - 1) * rake.rise
  const back = depth - reach > tolerance('wallContact') ? band(rake.rows + 1, reach, depth, top) : null
  return { room: room.id, front: rake.front, origin, along, into, depth, rows, back, reach }
}

/** The room's rake, or null when it states none or it cannot be worked out. */
export function roomRake(room: Room, index: PlanIndex): RoomRake | null {
  const found = roomRakeOrFault(room, index)
  return found === null || typeof found === 'string' ? null : found
}

/**
 * The front wall's face on the room's side: a point on it, the way along it and the way into the
 * room, found by trying a point just inside each side of the wall at stations along it. Null when
 * neither side of the wall is in the room.
 */
function frontFrame(wall: Wall, polygon: readonly Vec2[], holes: readonly (readonly Vec2[])[]): { origin: Vec2; along: Vec2; into: Vec2 } | null {
  let total: number
  try {
    total = wallLength(wall)
  } catch {
    return null
  }
  const start = wallFrameAt(wall, 0).point
  const end = wallFrameAt(wall, total).point
  if (!(length(sub(end, start)) > tolerance('lengthEqual'))) return null
  const along = normalize(sub(end, start))
  const half = wall.virtual === true ? 0 : wall.thickness / 2
  const probe = half + tolerance('wallContact')
  for (const sign of [1, -1]) {
    const into = scale(perp(along), sign)
    for (const t of [0.5, 0.25, 0.75, 0.1, 0.9]) {
      const at = add(add(start, scale(sub(end, start), t)), scale(into, probe))
      if (pointInPolygon(at, polygon, holes)) return { origin: add(start, scale(into, half)), along, into }
    }
  }
  return null
}

/** The floor's level at a point of a raked room, above the room's own floor: 0 in front of the rows. */
export function rakeLevelAt(rake: RoomRake, point: Vec2): number {
  const depth = dot(sub(point, rake.origin), rake.into)
  if (rake.back !== null && depth >= rake.back.from) return rake.back.level
  let level = 0
  for (const row of rake.rows) if (depth >= row.from) level = row.level
  return level
}

/** The row a point of a raked room is on, by its number, or null in front of the rows or behind them. */
export function rakeRowAt(rake: RoomRake, point: Vec2): number | null {
  const depth = dot(sub(point, rake.origin), rake.into)
  const row = rake.rows.find((r) => depth >= r.from && depth < r.to)
  return row === undefined ? null : row.row
}

/** LVL-43: the edge where one row of a raked floor rises above the one in front, on the plan. */
export interface RakeEdge {
  readonly room: string
  /** The row that starts at the edge, the higher one. */
  readonly row: number
  readonly from: Vec2
  readonly to: Vec2
  /** How much higher the row is than the one in front, in metres. */
  readonly rise: number
}

/**
 * The edges of a rake's rows on the plan: the front edge of each row above the first, where the
 * floor steps up, as the pieces of the row's floor that lie on it. The first row stands on the
 * room's floor and has none; the floor behind the last row is at its level and has none.
 */
export function rakeEdges(rake: RoomRake): RakeEdge[] {
  const edges: RakeEdge[] = []
  const on = tolerance('wallContact')
  for (let k = 1; k < rake.rows.length; k++) {
    const row = rake.rows[k]!
    const rise = row.level - rake.rows[k - 1]!.level
    if (!(rise > tolerance('sameFloorLevel'))) continue
    const depthOf = (p: Vec2): number => dot(sub(p, rake.origin), rake.into)
    for (const piece of row.pieces) {
      const ring = piece.outline
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!
        const b = ring[(i + 1) % ring.length]!
        if (Math.abs(depthOf(a) - row.from) > on || Math.abs(depthOf(b) - row.from) > on) continue
        if (!(length(sub(b, a)) > tolerance('noLength'))) continue
        edges.push({ room: rake.room, row: row.row, from: a, to: b, rise })
      }
    }
  }
  return edges
}

/** Every raked room's row edges on the plan, room by room in the plan's order. */
export function planRakeEdges(plan: FloorPlan, index: PlanIndex = indexPlan(plan), broken: ReadonlySet<string> = new Set()): RakeEdge[] {
  if (!plan.rooms.some((room) => room.rake !== undefined)) return []
  return [...planRakes(plan, index, broken).values()].flatMap(rakeEdges)
}

/** Every raked room's rake, worked out, by room id. A room in `broken` is left out. */
export function planRakes(plan: FloorPlan, index: PlanIndex = indexPlan(plan), broken: ReadonlySet<string> = new Set()): Map<string, RoomRake> {
  const rakes = new Map<string, RoomRake>()
  for (const room of plan.rooms) {
    if (room.rake === undefined || broken.has(room.id)) continue
    const rake = roomRake(room, index)
    if (rake !== null) rakes.set(room.id, rake)
  }
  return rakes
}

/**
 * The level a point of a room's floor stands at, above its storey's floor level: the room's own
 * offset (LVL-7), and on a raked floor the rise of the row the point is on.
 */
export function roomFloorAt(room: Room, point: Vec2, rakes: ReadonlyMap<string, RoomRake>): number {
  const rake = rakes.get(room.id)
  return roomFloorOffset(room) + (rake === undefined ? 0 : rakeLevelAt(rake, point))
}

/** One block of a raked floor: a row's floor piece, solid from `bottom` to `top`, in metres. */
export interface RakeBlock {
  /** On the plan, counter-clockwise. */
  readonly outline: readonly Vec2[]
  readonly bottom: number
  readonly top: number
}

/**
 * The rake's rows as blocks standing on the room's floor (at `floor`, its level above the storey's),
 * each as high as its row, the floor behind the last row too; the first row, on the floor, none.
 * A row's holes (a room with a hole in it) are left to the room's slab under it.
 */
export function rakeBlocks(rake: RoomRake, floor: number): RakeBlock[] {
  const blocks: RakeBlock[] = []
  for (const row of [...rake.rows, ...(rake.back === null ? [] : [rake.back])]) {
    if (!(row.level > tolerance('sameFloorLevel'))) continue
    for (const piece of row.pieces) blocks.push({ outline: piece.outline, bottom: floor, top: floor + row.level })
  }
  return blocks
}

const issue = (id: string, code: string, sentence: Said): Issue =>
  withSaid({ entity: 'room' as const, id, code, message: english(sentence), severity: 'warning' as const }, sentence)

const m = (value: number): Value => num(metresText(value))

/**
 * A rake's own faults: a front that is not a wall of the room (`room/rake-front`), and rows that
 * reach deeper into the room than the room is from that wall (`room/rake-deep`).
 */
export function rakeIssues(plan: FloorPlan, index: PlanIndex, broken: ReadonlySet<string>): Issue[] {
  const issues: Issue[] = []
  for (const room of plan.rooms) {
    if (room.rake === undefined || broken.has(room.id)) continue
    const found = roomRakeOrFault(room, index)
    if (found === 'front') {
      issues.push(issue(room.id, 'room/rake-front', said('issue.room/rake-front', { room: name(room.id), wall: name(room.rake.front) })))
      continue
    }
    if (found === null || found === 'shape') continue
    if (found.reach > found.depth + tolerance('wallContact')) {
      issues.push(issue(room.id, 'room/rake-deep', said('issue.room/rake-deep', {
        room: name(room.id),
        rows: num(String(room.rake.rows)),
        reach: m(found.reach),
        depth: m(found.depth),
        wall: name(room.rake.front),
      })))
    }
  }
  return issues
}
