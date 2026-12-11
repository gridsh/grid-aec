/**
 * SHT-95: the ways down to the ground from a raised floor, and the open edges over a drop.
 *
 * Three findings, each Grid's own reading of the drawing, citing no document:
 *
 * - **a door with no steps** (`opening/door-no-steps`): a door or a doorway in an outside wall
 *   whose floor stands above the ground outside it by more than one step (`outsideStepMost`) and
 *   no more than `outsideDoorAboveGround` (higher, `opening/door-out-above-ground` names it), with
 *   nothing drawn in front of it to reach the ground. The ground is the one the door states it
 *   opens onto (`ontoGround`), else the ground at its place (the site's slope, its building's pad,
 *   the level the site states), else the datum, so a floor standing on a plinth over it stands
 *   that high. In front of it, within a stride (`stairStepLength`) of its outside face across its
 *   width: a deck, a terrace or an outdoor room at its floor (within one step), steps (a deck's
 *   own, the site's), a ramp, a stair. A door whose outside face is an outdoor room's is in front
 *   of that room: at its floor it is reached, and a room at another level is `opening/between-levels`'s.
 * - **an open edge** (`floor/edge-unguarded`): an edge of a floor, a gallery, a landing, a loft,
 *   a balcony, a terrace or a deck open to a drop of more than `edgeDropGuarded`, with no wall,
 *   railing or glass along it. An edge is open where a room's side is a dividing line with a void,
 *   or nothing, beyond it, or a deck's side stands against no wall; less every stretch a wall or a
 *   railing stands along, and the width a way down (steps, a ramp) takes off it. The drop is to
 *   what lies below just past the edge: the floor under a void, the roof of a room below, else the
 *   ground there. A stair's own opening is the stair's, and is not read here.
 * - **a deck reached only from inside** (`item/deck-no-way-down`): a deck (a placed deck, or a
 *   terrace on a floor on the ground) standing more than one step above the ground whose every
 *   side is walled or guarded, with no steps, ramp or stair at any side and no door or opening but
 *   the building's. A deck whose steps stand on any side, however far from the door, has a way down.
 *
 * Pure, and never throws: a part that cannot be read is left out.
 */

import type { FloorPlan, Opening, Room, Wall } from './plan'
import { indexPlan } from './plan'
import type { Item, SiteThing } from '../types/floorplan'
import { floorOf, planFloors, planForFloor } from './floors'
import { floorElevations, isFiniteWall, type BuildingElevations } from './elevations'
import { groundLevel, type GroundLevel } from './ground'
import { planWallSides, stretchAt, type WallSides } from './exposure'
import { brokenOnFloor } from './validate'
import { roomFloorOffset } from './steps'
import { tryRoomShape } from './room'
import { isOutdoor } from './outdoor'
import { isDeck } from './facadeBalconies'
import { deckCorners } from './deckTakeoff'
import { deckLayout } from './deck'
import { planStairs } from './stairs'
import { planRamps } from './parking'
import { bearingOf, compassPoint, planOrientation, type CompassPoint } from './orientation'
import { wallFrameAt, wallLength, wallPointAt, wallSegments } from './wall'
import { limit, tolerance } from './tolerances'
import type { Vec2 } from './vec2'
import { add, dot, length, scale, sub } from './vec2'
import { metresText } from './rounding'
import { english, name, num, said, type Said } from '../messages/say'
import { withSaid } from './issueWords'
import type { Issue } from './validate'

/** A door or doorway to the outside standing over the ground with nothing in front of it. */
export interface DoorNoSteps {
  readonly floor: string
  readonly opening: string
  readonly wall: string
  /** The room inside it. */
  readonly room: string
  /** Metres its floor stands above the ground outside it. */
  readonly height: number
  /** The way its outside face looks: the side the steps could go down to. */
  readonly faces: CompassPoint
  /** The middle of its width on its wall's axis, on the plan. */
  readonly at: Vec2
}

/** An edge open to a drop with no guard along it. */
export interface UnguardedEdge {
  readonly floor: string
  /** What it is the edge of: a room, or a placed deck. */
  readonly kind: 'room' | 'item'
  readonly id: string
  /** The dividing line it is, for a room's edge; null for a deck's side. */
  readonly wall: string | null
  readonly from: Vec2
  readonly to: Vec2
  readonly length: number
  /** Metres from its level down to what lies past it. */
  readonly drop: number
}

/** A deck reached only from inside. */
export interface DeckNoWayDown {
  readonly floor: string
  readonly kind: 'room' | 'item'
  readonly id: string
  /** Metres it stands above the ground. */
  readonly height: number
  readonly at: Vec2
}

export interface GroundReach {
  readonly doors: readonly DoorNoSteps[]
  readonly edges: readonly UnguardedEdge[]
  readonly decks: readonly DeckNoWayDown[]
}

const NOTHING: GroundReach = { doors: [], edges: [], decks: [] }

/** The doors, edges and decks above the ground that do not reach it or are not guarded. Never throws. */
export function groundReach(plan: FloorPlan): GroundReach {
  if (plan.rooms.length === 0 && (plan.items ?? []).length === 0) return NOTHING
  try {
    return workOut(plan)
  } catch {
    return NOTHING
  }
}

/** A way down drawn on the plan: its footprint, on a floor. */
interface WayDown {
  readonly floor: string | null
  readonly ring: readonly Vec2[]
}

/** Something to stand on at a level: a deck, a terrace, an outdoor room, paving at a level. */
interface Platform {
  readonly floor: string | null
  readonly ring: readonly Vec2[]
  readonly level: number
}

function workOut(plan: FloorPlan): GroundReach {
  const elevations = floorElevations(plan)
  const ground = groundLevel(plan, elevations)
  const step = limit('outsideStepMost')
  const stride = limit('stairStepLength')
  const floors = planFloors(plan)
  const groundFloors = new Set(ground.groundFloors.map((f) => f.id))
  const levelOf = (floor: string): number => elevations.floors.get(floor)?.floorLevel ?? 0
  const orientation = planOrientation(plan)
  const north = orientation.north ?? (orientation.yAxis === 'down' ? 180 : 0)

  // Each floor read once: its parts as drawn, its walls' sides and its rooms' shapes.
  const read = new Map<string, FloorRead>()
  const floorRead = (floor: string): FloorRead => {
    let known = read.get(floor)
    if (known === undefined) {
      known = readFloor(plan, floor)
      read.set(floor, known)
    }
    return known
  }

  const ways = waysDown(plan, floors.map((f) => f.id))
  const platforms = (floor: string): Platform[] => {
    const own = floorRead(floor)
    const out: Platform[] = []
    for (const room of own.rooms.values()) {
      if (!isOutdoor(room) || room.void === true) continue
      const ring = own.shapes.get(room.id)
      if (ring !== undefined) out.push({ floor, ring, level: levelOf(floor) + roomFloorOffset(room) })
    }
    for (const item of own.decks) out.push({ floor, ring: deckCorners(item), level: deckTop(item, own, ground, levelOf(floor)) })
    // The site's ground at a level: a deck, paving or a courtyard the person sets at a level.
    if (groundFloors.has(floor)) {
      for (const thing of plan.site?.things ?? []) {
        if (!(thing.kind === 'deck' || thing.kind === 'paving' || thing.kind === 'courtyard') || thing.level === undefined) continue
        const ring = thingRing(thing)
        if (ring.length >= 3) out.push({ floor: null, ring, level: thing.level })
      }
    }
    return out
  }

  const doors: DoorNoSteps[] = []
  const edges: UnguardedEdge[] = []
  const decks: DeckNoWayDown[] = []
  const dropAt = (floor: string, level: number, p: Vec2, open: boolean): number => level - surfaceBelow(floors.map((f) => f.id), floor, level, p, open, floorRead, levelOf, elevations, ground)

  for (const floor of floors) {
    // CNT-6 (C23): a floor that states what lies below it other than the ground has no ground of its own.
    if (floor.below !== undefined && floor.below !== 'ground') continue
    const own = floorRead(floor.id)
    const base = levelOf(floor.id)
    const onGround = groundFloors.has(floor.id)

    // 1. The doors to the outside.
    for (const opening of own.slice.openings) {
      if (opening.type === 'window' || own.broken.has(opening.id)) continue
      const wall = own.walls.get(opening.wall)
      if (wall === undefined || wall.virtual === true) continue
      const sides = own.sides.get(wall.id)
      if (sides === undefined) continue
      const along = opening.offset + opening.width / 2
      const stretch = stretchAt(sides, along)
      if (stretch === null || stretch.worked !== 'exterior') continue
      const inside = (ids: readonly string[]): Room[] => ids.flatMap((id) => {
        const room = own.rooms.get(id)
        return room === undefined || isOutdoor(room) || room.void === true ? [] : [room]
      })
      const left = inside(stretch.left)
      const right = inside(stretch.right)
      if ((left.length > 0) === (right.length > 0)) continue
      const room = (left.length > 0 ? left : right)[0]!
      const beyond = left.length > 0 ? stretch.right : stretch.left
      let frame
      try {
        frame = wallFrameAt(wall, Math.min(Math.max(0, along), wallLength(wall)))
      } catch {
        continue
      }
      const outward = left.length > 0 ? scale(frame.normal, -1) : frame.normal
      const floorAt = base + roomFloorOffset(room)
      // An outdoor room on its outside face is what it opens onto: at its floor it is reached; at another level, between-levels names it.
      if (beyond.some((id) => own.rooms.get(id) !== undefined)) continue
      const face = add(frame.point, scale(outward, wall.thickness / 2))
      const out = add(face, scale(outward, tolerance('lineInside')))
      const stated = opening.ontoGround
      const groundThere = stated !== undefined && Number.isFinite(stated) ? stated : ground.groundAt(floor.id, out)
      const height = floorAt - groundThere
      if (!(height > step + tolerance('sameFloorLevel')) || height > limit('outsideDoorAboveGround')) continue
      const zone = frontZone(face, frame.dir, outward, opening.width, stride)
      const atFloor = (p: Platform): boolean => Math.abs(p.level - floorAt) <= step && (p.floor === null || p.floor === floor.id) && overlaps(zone, p.ring)
      if (platforms(floor.id).some(atFloor)) continue
      if (ways.some((w) => (w.floor === null || w.floor === floor.id) && overlaps(zone, w.ring))) continue
      const bearing = bearingOf(outward, orientation, north)
      doors.push({ floor: floor.id, opening: opening.id, wall: wall.id, room: room.id, height, faces: compassPoint(bearing ?? 0), at: frame.point })
    }

    // 2. The open edges of rooms: dividing lines with a void or nothing beyond them.
    const guards = own.slice.walls.filter((w) => w.virtual !== true && w.thickness > 0 && floorOf(w) === floor.id && !own.broken.has(w.id) && isFiniteWall(w))
    const wayRings = ways.filter((w) => w.floor === null || w.floor === floor.id).map((w) => w.ring)
    for (const wall of own.walls.values()) {
      if (wall.virtual !== true) continue
      const sides = own.sides.get(wall.id)
      if (sides === undefined) continue
      for (const stretch of sides.stretches) {
        const near = openSide(stretch.left, stretch.right, 'left', own) ?? openSide(stretch.right, stretch.left, 'right', own)
        if (near === null || !(stretch.to - stretch.from > tolerance('noLength'))) continue
        const level = base + roomFloorOffset(near.room)
        const a = wallPointAt(wall, Math.max(0, stretch.from))
        const b = wallPointAt(wall, Math.min(wallLength(wall), stretch.to))
        let frame
        try {
          frame = wallFrameAt(wall, (stretch.from + stretch.to) / 2)
        } catch {
          continue
        }
        const away = near.side === 'left' ? scale(frame.normal, -1) : frame.normal
        for (const [s0, s1] of open(a, b, guards, wayRings)) {
          const from = along(a, b, s0)
          const to = along(a, b, s1)
          const middle = scale(add(from, to), 0.5)
          const drop = dropAt(floor.id, level, add(middle, scale(away, tolerance('lineInside') + wall.thickness / 2)), near.void)
          if (drop > limit('edgeDropGuarded')) edges.push({ floor: floor.id, kind: 'room', id: near.room.id, wall: wall.id, from, to, length: s1 - s0, drop })
        }
      }
    }

    // 2 and 3 for the placed decks: each side open where no wall or railing stands along it.
    for (const item of own.decks) {
      const corners = deckCorners(item)
      const top = deckTop(item, own, ground, base)
      const layout = deckLayout(item)
      const stepsRings = layout.steps !== null ? [stepsRing(item, layout)] : []
      let closed = true
      const SIDES = ['back', 'right', 'front', 'left'] as const
      for (let i = 0; i < 4; i++) {
        const a = corners[i]!
        const b = corners[(i + 1) % 4]!
        const side = SIDES[i]!
        const gaps = layout.steps !== null && layout.steps.side === side ? stepsRings : []
        const left = open(a, b, guards, [...wayRings, ...gaps], tolerance('deckAgainstWall'))
        if (open(a, b, guards, [], tolerance('deckAgainstWall')).length > 0) closed = false
        const outward = outwardOf(a, b, corners)
        for (const [s0, s1] of left) {
          const from = along(a, b, s0)
          const to = along(a, b, s1)
          const middle = scale(add(from, to), 0.5)
          const drop = top - ground.groundAt(floor.id, add(middle, scale(outward, tolerance('lineInside'))))
          if (drop > limit('edgeDropGuarded')) edges.push({ floor: floor.id, kind: 'item', id: item.id, wall: null, from, to, length: s1 - s0, drop })
        }
      }
      const middle = { x: item.at[0], y: item.at[1] }
      const height = top - ground.groundAt(floor.id, middle)
      if (!closed || layout.steps !== null || !(height > step + tolerance('sameFloorLevel'))) continue
      if (wayRings.some((ring) => near(corners, ring, stride))) continue
      if (doorsOut(corners, guards, own.slice.openings)) continue
      decks.push({ floor: floor.id, kind: 'item', id: item.id, height, at: middle })
    }

    // 3 for the terraces on a floor on the ground: closed on every side, with no way down.
    for (const room of own.rooms.values()) {
      if (!isDeck(room, onGround)) continue
      const ring = own.shapes.get(room.id)
      if (ring === undefined) continue
      const level = base + roomFloorOffset(room)
      const centre = scale(ring.reduce((sum, p) => add(sum, p), { x: 0, y: 0 }), 1 / ring.length)
      const height = level - ground.groundAt(floor.id, centre)
      if (!(height > step + tolerance('sameFloorLevel'))) continue
      if (!terraceClosed(room, own, guards)) continue
      if (wayRings.some((w) => near(ring, w, stride))) continue
      decks.push({ floor: floor.id, kind: 'room', id: room.id, height, at: centre })
    }
  }
  return { doors, edges, decks }
}

/** A floor as this file reads it. */
interface FloorRead {
  readonly slice: FloorPlan
  readonly broken: ReadonlySet<string>
  readonly walls: ReadonlyMap<string, Wall>
  readonly rooms: ReadonlyMap<string, Room>
  readonly shapes: ReadonlyMap<string, readonly Vec2[]>
  readonly sides: ReadonlyMap<string, WallSides>
  readonly decks: readonly Item[]
}

function readFloor(plan: FloorPlan, floor: string): FloorRead {
  const slice = planForFloor(plan, floor)
  const broken = brokenOnFloor(slice)
  const index = indexPlan(slice)
  const walls = new Map(slice.walls.filter((w) => !broken.has(w.id) && floorOf(w) === floor && isFiniteWall(w)).map((w) => [w.id, w] as const))
  const rooms = new Map(slice.rooms.filter((r) => !broken.has(r.id) && floorOf(r) === floor).map((r) => [r.id, r] as const))
  const shapes = new Map<string, readonly Vec2[]>()
  for (const room of rooms.values()) {
    const shape = tryRoomShape(room, index)
    if (shape !== null && shape.polygon.length >= 3) shapes.set(room.id, shape.polygon)
  }
  const decks = (slice.items ?? []).filter((item) => item.kind === 'deck' && !broken.has(item.id) && floorOf(item) === floor && item.height > 0)
  return { slice, broken, walls, rooms, shapes, sides: planWallSides(index), decks }
}

/**
 * The top of a deck's boards. A deck stands on the ground it is placed over, its height the top
 * of its boards above it (CNT-77): in the open or in an outdoor room, the ground at its middle; in
 * a room of the building, its room's floor.
 */
function deckTop(item: Item, own: FloorRead, ground: GroundLevel, base: number): number {
  const at = { x: item.at[0], y: item.at[1] }
  const room = [...own.rooms.values()].find((r) => {
    const ring = own.shapes.get(r.id)
    return ring !== undefined && !isOutdoor(r) && r.void !== true && inside(at, ring)
  })
  return room === undefined ? ground.groundAt(floorOf(item), at) + item.height : base + roomFloorOffset(room) + item.height
}

/** The room to stand in on `near`'s face (`side`) when `far`'s face is a void or nothing. */
function openSide(near: readonly string[], far: readonly string[], side: 'left' | 'right', own: FloorRead): { room: Room; side: 'left' | 'right'; void: boolean } | null {
  const standing = near.map((id) => own.rooms.get(id)).find((r): r is Room => r !== undefined && r.void !== true && r.partOf === undefined)
  if (standing === undefined) return null
  const farRooms = far.map((id) => own.rooms.get(id)).filter((r): r is Room => r !== undefined && r.partOf === undefined)
  if (farRooms.length > 0 && !farRooms.every((r) => r.void === true)) return null
  return { room: standing, side, void: farRooms.length > 0 }
}

/**
 * The surface under a point just past an edge, standing at `level` on `floor`: going down the
 * floors below, a void lets the drop through to the floor under it; a room below with nothing
 * open over it is roofed at its storey's top; else the ground there.
 */
function surfaceBelow(
  order: readonly string[],
  floor: string,
  level: number,
  p: Vec2,
  open: boolean,
  floorRead: (floor: string) => FloorRead,
  levelOf: (floor: string) => number,
  elevations: BuildingElevations,
  ground: GroundLevel,
): number {
  const there = ground.groundAt(floor, p)
  const below = order.filter((id) => id !== floor && levelOf(id) < level - tolerance('sameFloorLevel')).sort((a, b) => levelOf(b) - levelOf(a))
  let through = open
  for (const id of below) {
    const own = floorRead(id)
    const room = [...own.rooms.values()].find((r) => {
      const ring = own.shapes.get(r.id)
      return ring !== undefined && r.partOf === undefined && inside(p, ring)
    })
    if (room === undefined) {
      through = false
      continue
    }
    if (room.void === true) {
      through = true
      continue
    }
    const floorAt = levelOf(id) + roomFloorOffset(room)
    if (through || isOutdoor(room)) return Math.max(floorAt, there)
    return Math.max(levelOf(id) + (elevations.floors.get(id)?.clearHeight ?? 0), there)
  }
  return there
}

/** The ways down the plan draws: the site's steps and ramps, decks' steps, stairs and ramps between floors, stair rooms. */
function waysDown(plan: FloorPlan, floors: readonly string[]): WayDown[] {
  const out: WayDown[] = []
  for (const thing of plan.site?.things ?? []) {
    if (thing.kind === 'steps' || (thing.kind === 'path' && thing.levels !== undefined)) {
      const ring = thingRing(thing)
      if (ring.length >= 3) out.push({ floor: null, ring })
    }
  }
  for (const item of plan.items ?? []) {
    if (item.kind !== 'deck' || item.deck?.steps === undefined || !(item.height > 0)) continue
    out.push({ floor: floorOf(item), ring: stepsRing(item, deckLayout(item)) })
  }
  try {
    for (const stair of planStairs(plan, brokenOnFloor).stairs) {
      const ring = lineRing(stair.line, stair.width)
      if (ring.length >= 3) for (const floor of [stair.lower.floor, stair.upper.floor]) out.push({ floor, ring })
    }
  } catch {
    // A stair that cannot be laid out is no way down.
  }
  try {
    for (const ramp of planRamps(plan).ramps) {
      const ring = lineRing(ramp.line, ramp.width)
      if (ring.length >= 3) for (const floor of [ramp.lower.floor, ramp.upper.floor]) out.push({ floor, ring })
    }
  } catch {
    // A ramp that cannot be laid out is no way down.
  }
  for (const floor of floors) {
    const slice = planForFloor(plan, floor)
    const index = indexPlan(slice)
    for (const room of slice.rooms) {
      if (floorOf(room) !== floor || room.use !== 'stair') continue
      const shape = tryRoomShape(room, index)
      if (shape !== null && shape.polygon.length >= 3) out.push({ floor, ring: shape.polygon })
    }
  }
  return out
}

/** A deck's steps on the plan: the box their treads take past their side, at least a stride deep. */
function stepsRing(item: Item, layout: ReturnType<typeof deckLayout>): Vec2[] {
  const steps = layout.steps
  if (steps === null) return []
  const { width, depth } = layout
  const half = steps.width / 2
  const reach = Math.max(steps.reach, limit('deckGoing'))
  const box =
    steps.side === 'front' ? [-half, depth / 2, half, depth / 2 + reach]
    : steps.side === 'back' ? [-half, -depth / 2 - reach, half, -depth / 2]
    : steps.side === 'left' ? [-width / 2 - reach, -half, -width / 2, half]
    : [width / 2, -half, width / 2 + reach, half]
  const turn = ((item.turn ?? 0) * Math.PI) / 180
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  const [u0, v0, u1, v1] = box as [number, number, number, number]
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => ({ x: item.at[0] + cos * u! - sin * v!, y: item.at[1] + sin * u! + cos * v! }))
}

/** A site thing's footprint: its area, or its walking line with its width. */
function thingRing(thing: SiteThing): Vec2[] {
  const points = (thing.points ?? []).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => ({ x: p[0], y: p[1] }))
  if (thing.width !== undefined && points.length >= 2) return lineRing(points, thing.width)
  return points
}

/** The box round a line's ends, `width` wide: a stair's or a ramp's footprint, read straight from end to end. */
function lineRing(line: readonly Vec2[], width: number): Vec2[] {
  const a = line[0]
  const b = line[line.length - 1]
  if (a === undefined || b === undefined) return []
  const run = sub(b, a)
  const len = length(run)
  if (!(len > tolerance('noLength')) || !(width > 0)) return []
  const dir = scale(run, 1 / len)
  const side = scale({ x: -dir.y, y: dir.x }, width / 2)
  return [sub(a, side), sub(b, side), add(b, side), add(a, side)]
}

/** The floor in front of a door: across its width, from its outside face out a stride. */
function frontZone(face: Vec2, dir: Vec2, outward: Vec2, width: number, stride: number): Vec2[] {
  const half = scale(dir, width / 2)
  const far = scale(outward, stride)
  return [sub(face, half), add(face, half), add(add(face, half), far), add(sub(face, half), far)]
}

const along = (a: Vec2, b: Vec2, s: number): Vec2 => {
  const len = length(sub(b, a))
  return len === 0 ? a : add(a, scale(sub(b, a), s / len))
}

/** Which way is out from the side `a`-`b` of a deck: away from its middle. */
function outwardOf(a: Vec2, b: Vec2, ring: readonly Vec2[]): Vec2 {
  const len = length(sub(b, a))
  const n = len === 0 ? { x: 0, y: 0 } : { x: -(b.y - a.y) / len, y: (b.x - a.x) / len }
  const middle = scale(ring.reduce((sum, p) => add(sum, p), { x: 0, y: 0 }), 1 / ring.length)
  return dot(sub(middle, a), n) > 0 ? scale(n, -1) : n
}

/**
 * The stretches of the edge from `a` to `b`, as distances from `a`, that no wall or railing stands
 * along (a wall whose body, its axis and half its thickness each side and `near` more, holds the
 * edge there and runs its way), less what a way down takes off it.
 */
function open(a: Vec2, b: Vec2, walls: readonly Wall[], gaps: readonly (readonly Vec2[])[], near: number = tolerance('lineInside')): [number, number][] {
  const edge = sub(b, a)
  const len = length(edge)
  if (!(len > tolerance('noLength'))) return []
  const dir = scale(edge, 1 / len)
  const normal = { x: -dir.y, y: dir.x }
  const covered: [number, number][] = []
  for (const wall of walls) {
    for (const seg of wallSegments(wall)) {
      if (Math.abs(dot(seg.dir, dir)) < 1 - tolerance('facadeFacing')) continue
      const reach = wall.thickness / 2 + near
      const off = (p: Vec2): number => Math.abs(dot(sub(p, seg.start), { x: -seg.dir.y, y: seg.dir.x }))
      if (off(a) > reach || off(b) > reach) continue
      const s0 = dot(sub(seg.start, a), dir)
      const s1 = dot(sub(add(seg.start, scale(seg.dir, seg.length)), a), dir)
      const lo = Math.max(0, Math.min(s0, s1) - tolerance('lineInside'))
      const hi = Math.min(len, Math.max(s0, s1) + tolerance('lineInside'))
      if (hi > lo) covered.push([lo, hi])
    }
  }
  // A way down at the edge takes the width it reaches along it.
  const stride = limit('stairStepLength')
  for (const ring of gaps) {
    if (ring.length < 3) continue
    const offs = ring.map((p) => dot(sub(p, a), normal))
    if (Math.min(...offs) > stride || Math.max(...offs) < -stride) continue
    const at = ring.map((p) => dot(sub(p, a), dir))
    const lo = Math.max(0, Math.min(...at))
    const hi = Math.min(len, Math.max(...at))
    if (hi > lo) covered.push([lo, hi])
  }
  covered.sort((p, q) => p[0] - q[0])
  const out: [number, number][] = []
  let at = 0
  const least = tolerance('lineInside')
  for (const [lo, hi] of covered) {
    if (lo > at + least) out.push([at, lo])
    at = Math.max(at, hi)
  }
  if (len - at > least) out.push([at, len])
  return out
}

/** Whether a terrace is closed: every side a wall or a railing, and no opening through one but into the building. */
function terraceClosed(room: Room, own: FloorRead, guards: readonly Wall[]): boolean {
  for (const id of room.boundary) {
    const wall = own.walls.get(id)
    if (wall === undefined) continue
    const sides = own.sides.get(id)
    if (wall.virtual === true) {
      // A dividing line to another room is a way off; one to nothing must have a wall or a railing along it.
      const stretches = sides?.stretches ?? []
      for (const stretch of stretches) {
        const ids = [...stretch.left, ...stretch.right].filter((r) => r !== room.id)
        if (ids.some((r) => own.rooms.get(r) !== undefined && own.rooms.get(r)!.void !== true)) return false
        if (!stretch.left.includes(room.id) && !stretch.right.includes(room.id)) continue
        const a = wallPointAt(wall, Math.max(0, stretch.from))
        const b = wallPointAt(wall, Math.min(wallLength(wall), stretch.to))
        if (open(a, b, guards, []).length > 0) return false
      }
      continue
    }
    // A door or an opening in a wall that has no room of the building on its other face leads off it.
    const doors = own.slice.openings.filter((o) => o.wall === id && o.type !== 'window')
    for (const door of doors) {
      const stretch = sides === undefined ? null : stretchAt(sides, door.offset + door.width / 2)
      const other = stretch === null ? [] : [...stretch.left, ...stretch.right].filter((r) => r !== room.id)
      const building = other.some((r) => {
        const there = own.rooms.get(r)
        return there !== undefined && !isOutdoor(there) && there.void !== true
      })
      if (!building) return false
    }
  }
  return true
}

/** Whether a door or an opening stands in a railing along one of a deck's sides: a gate off it. */
function doorsOut(corners: readonly Vec2[], guards: readonly Wall[], openings: readonly Opening[]): boolean {
  const gates = guards.filter((wall) => (wall.railing === true || wall.guard !== undefined) && openings.some((o) => o.wall === wall.id && o.type !== 'window'))
  for (let i = 0; i < 4; i++) {
    const a = corners[i]!
    const b = corners[(i + 1) % 4]!
    const len = length(sub(b, a))
    for (const wall of gates) {
      const left = open(a, b, [wall], [], tolerance('deckAgainstWall')).reduce((sum, [s0, s1]) => sum + s1 - s0, 0)
      if (left < len - tolerance('lineInside')) return true
    }
  }
  return false
}

/** Whether two shapes on the plan share any floor: a corner of one in the other, or sides crossing. */
function overlaps(a: readonly Vec2[], b: readonly Vec2[]): boolean {
  if (a.length < 3 || b.length < 3) return false
  if (a.some((p) => inside(p, b)) || b.some((p) => inside(p, a))) return true
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      if (cross(a[i]!, a[(i + 1) % a.length]!, b[j]!, b[(j + 1) % b.length]!)) return true
    }
  }
  return false
}

/** Whether two shapes come within `gap` of each other. */
function near(a: readonly Vec2[], b: readonly Vec2[], gap: number): boolean {
  if (overlaps(a, b)) return true
  let least = Infinity
  for (const p of a) for (let j = 0; j < b.length; j++) least = Math.min(least, toSegment(p, b[j]!, b[(j + 1) % b.length]!))
  for (const p of b) for (let i = 0; i < a.length; i++) least = Math.min(least, toSegment(p, a[i]!, a[(i + 1) % a.length]!))
  return least <= gap
}

function toSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = sub(b, a)
  const len2 = dot(ab, ab)
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, dot(sub(p, a), ab) / len2))
  return length(sub(p, add(a, scale(ab, t))))
}

function inside(p: Vec2, ring: readonly Vec2[]): boolean {
  let odd = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!
    const b = ring[j]!
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd
  }
  return odd
}

function cross(p1: Vec2, p2: Vec2, p3: Vec2, p4: Vec2): boolean {
  const d = (a: Vec2, b: Vec2, c: Vec2): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  const d1 = d(p3, p4, p1)
  const d2 = d(p3, p4, p2)
  const d3 = d(p1, p2, p3)
  const d4 = d(p1, p2, p4)
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
}

/** A point on the plan, as a finding says it. */
const pointAt = (p: Vec2): Said => said('issue.part.point', { x: num(metresText(p.x)), y: num(metresText(p.y)) })

/** The three findings as the drawing's check gives them, each with its sentence (`issue.<code>`). */
export function groundReachIssues(plan: FloorPlan): Issue[] {
  const found = groundReach(plan)
  const issues: Issue[] = []
  for (const door of found.doors) {
    const sentence = said('issue.opening/door-no-steps', { opening: name(door.opening), height: num(metresText(door.height)), way: said(`describe.way.${door.faces}`) })
    issues.push(withSaid({ entity: 'opening', id: door.opening, code: 'opening/door-no-steps', message: english(sentence), severity: 'warning' }, sentence))
  }
  for (const edge of found.edges) {
    const sentence = said(`issue.floor/edge-unguarded.${edge.kind}`, { id: name(edge.id), from: pointAt(edge.from), to: pointAt(edge.to), length: num(metresText(edge.length)), drop: num(metresText(edge.drop)) })
    issues.push(withSaid({ entity: edge.kind, id: edge.id, code: 'floor/edge-unguarded', message: english(sentence), severity: 'warning' }, sentence))
  }
  for (const deck of found.decks) {
    const sentence = said(`issue.item/deck-no-way-down.${deck.kind}`, { id: name(deck.id), height: num(metresText(deck.height)) })
    issues.push(withSaid({ entity: deck.kind, id: deck.id, code: 'item/deck-no-way-down', message: english(sentence), severity: 'warning' }, sentence))
  }
  return issues
}
