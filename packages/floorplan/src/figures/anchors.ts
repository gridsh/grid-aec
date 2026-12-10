/**
 * Where people would be (LIN-3): the anchors a plan offers its figures, read from what it knows.
 *
 * Seated at a desk, a table, a bench or a fixed seat, where the seat's top stands at a sitting
 * height; standing at a kitchen run, a counter, a basin or a lab bench, facing it; walking on the
 * line between two doors of a room; climbing a stair, on a tread; leaning at a guard; in a garden
 * or a room's open middle. Each anchor names its slot by what the plan knows there (the item, the
 * two doors, the stair and its flight, the guard, the room), so a figure's draws stay with it
 * when the plan changes elsewhere.
 */
import type { FloorPlan, Item, Room } from '../types/floorplan'
import { DEFAULT_FLOOR_ID } from '../types/floorplan'
import { planFloors } from '../geometry/floors'
import { floorElevations } from '../geometry/elevations'
import { indexPlan, roomWallIds } from '../geometry/plan'
import { isRaised, itemFootprint, itemSolid, roomShapes } from '../geometry/items'
import { seatingSets } from '../geometry/seatingSets'
import { roomFloorOffset } from '../geometry/steps'
import { poleOfInaccessibility, pointInPolygon } from '../geometry/innerPoint'
import { planStairs } from '../geometry/stairs'
import { planGuards } from '../geometry/guards'
import { openingMiddle } from '../geometry/floorFall'
import type { RoomShape } from '../geometry/room'
import type { Vec2 } from '../geometry/vec2'
import { area } from '../geometry/vec2'
import { cosDeg, sinDeg } from '../recipes/maths'
import { FIGURE_LIMITS } from './limits'

/** Items a person sits on, when their seat stands at a sitting height. */
export const SEATS: readonly string[] = ['chair', 'sofa', 'armchair', 'stool', 'bench', 'seat', 'pew']
/** Items a person sits at, on a seat at them, as Grid's seating sets read it. */
export const SIT_AT: readonly string[] = ['desk', 'table']
/** Items a person stands at, facing them. */
export const WORK: readonly string[] = ['kitchen-run', 'counter', 'sink', 'hob', 'range', 'prep-table', 'basin', 'vanity', 'double-basin', 'clinical-sink', 'lab-bench', 'fume-cupboard', 'exam-table', 'altar']
/** Rooms open to the public, where figures may stand in groups. */
export const PUBLIC_USES: readonly string[] = [
  'retail', 'waiting', 'reception', 'sport', 'worship', 'assembly', 'platform', 'concourse', 'ticketing', 'checkin', 'security', 'gate',
  'gallery', 'auditorium', 'foyer', 'library', 'cafe', 'bar', 'breakout', 'classroom', 'training',
]
/** Rooms no figure is drawn in: too private, too small, or not for people. */
export const EMPTY_USES: readonly string[] = ['toilet', 'bathroom', 'changing', 'shaft', 'lift', 'plant', 'storage', 'comms', 'phonebooth', 'cell']

/** A room as its figures see it. */
export interface Place {
  readonly room: Room
  readonly floor: string
  /** The level its floor stands at, metres from the ground floor's floor level. */
  readonly level: number
  readonly shape: RoomShape
  readonly use: string
  readonly public: boolean
  readonly outdoor: boolean
  /** No children are drawn in it: a laboratory or a clean room. */
  readonly adultsOnly: boolean
  readonly empty: boolean
  readonly items: readonly Item[]
}

export type AnchorKind = 'seat' | 'work' | 'route' | 'stair' | 'free' | 'guard'

/** Where one figure may stand, on the plan. */
export interface Anchor {
  readonly slot: string
  readonly kind: AnchorKind
  readonly room: string | null
  readonly floor: string
  /** Where its feet stand on the plan (a seated figure's, under its hips), and the way it faces. */
  readonly at: Vec2
  readonly facing: Vec2
  readonly level: number
  /** The seat's top, for a seated figure. */
  readonly seat?: number
  /** A stair's riser and going, for a figure climbing it; its pitch in degrees. */
  readonly rise?: number
  readonly going?: number
  readonly pitch?: number
  /** For a stair: every tread a figure may stand on, its middle and its level, from the bottom. */
  readonly treads?: readonly { readonly at: Vec2; readonly level: number }[]
  /** The item, the stair or the guard it stands at. */
  readonly at_?: string
}

const floorOfRoom = (room: Room): string => room.floor ?? DEFAULT_FLOOR_ID
const floorOfItem = (item: Item): string => item.floor ?? DEFAULT_FLOOR_ID
const unit = (v: Vec2): Vec2 => {
  const l = Math.sqrt(v.x * v.x + v.y * v.y)
  return l > 0 ? { x: v.x / l, y: v.y / l } : { x: 0, y: 1 }
}

/** An item's frame: across its width, and out of its front. */
export function itemFrame(item: Item): { readonly across: Vec2; readonly front: Vec2 } {
  const t = item.turn ?? 0
  return { across: { x: cosDeg(t), y: sinDeg(t) }, front: { x: -sinDeg(t), y: cosDeg(t) } }
}

/**
 * The top of an item's seat, metres above its floor, where it is a seat at a sitting height:
 * the top of its largest block that stands between the lowest and the highest seat. Null where
 * it has none, as a bar stool has not.
 */
export function seatHeight(item: Item): number | null {
  if (!SEATS.includes(item.kind)) return null
  let best: { top: number; area: number } | null = null
  for (const block of itemSolid(item)) {
    if (block.top < FIGURE_LIMITS.seatLow - 1e-9 || block.top > FIGURE_LIMITS.seatHigh + 1e-9) continue
    const a = Math.abs(area(block.outline))
    if (best === null || a > best.area + 1e-12 || (Math.abs(a - best.area) <= 1e-12 && block.top < best.top)) best = { top: block.top, area: a }
  }
  return best === null ? null : best.top
}

/** The plan's rooms as places for figures, on every floor, in plan order. */
export function planPlaces(plan: FloorPlan): Place[] {
  const levels = floorLevels(plan)
  const shapes = roomShapes(indexPlan(plan))
  const items = plan.items ?? []
  const out: Place[] = []
  for (const { room, shape } of shapes) {
    const floor = floorOfRoom(room)
    const use = room.use ?? 'other'
    const inside = items.filter((it) => floorOfItem(it) === floor && pointInPolygon({ x: it.at[0], y: it.at[1] }, shape.polygon, shape.holes))
    out.push({
      room,
      floor,
      level: (levels.get(floor) ?? 0) + roomFloorOffset(room),
      shape,
      use,
      public: PUBLIC_USES.includes(use),
      outdoor: room.outdoor !== undefined,
      adultsOnly: use === 'lab' || use === 'cleanroom' || use === 'operating',
      empty: EMPTY_USES.includes(use),
      items: inside,
    })
  }
  return out
}

/** Each floor's floor level, metres from the ground floor's. */
export function floorLevels(plan: FloorPlan): Map<string, number> {
  const storeys = floorElevations(plan).floors
  return new Map(planFloors(plan).map((f) => [f.id, storeys.get(f.id)?.floorLevel ?? 0]))
}

/** Whether the plan's building is a tower: more floors above the ground than `towerFloors`. */
export function isTower(plan: FloorPlan): boolean {
  return [...floorLevels(plan).values()].filter((level) => level > 1).length > FIGURE_LIMITS.towerFloors
}

/** The floor at the ground: the lowest at or above the ground floor's level, else the highest. */
export function groundFloor(plan: FloorPlan): string {
  const levels = [...floorLevels(plan).entries()]
  const at = levels.find(([, level]) => level >= -0.5)
  return at?.[0] ?? levels[levels.length - 1]?.[0] ?? DEFAULT_FLOOR_ID
}

/** Every anchor a room offers, in a stable order: its seats, its work places, its routes, its middle. A stair's room offers none: a figure stands on a stair only on its treads. */
export function placeAnchors(plan: FloorPlan, place: Place): Anchor[] {
  const out: Anchor[] = []
  if (place.use === 'stair') return out
  const room = place.room.id
  const base = { room, floor: place.floor, level: place.level }
  const inRoom = (p: Vec2): boolean => pointInPolygon(p, place.shape.polygon, place.shape.holes)
  // A table or a desk with a seat at it, by Grid's own reach for a seating set, is sat at; with none, stood at.
  const sat = new Set(seatingSets((plan.items ?? []).filter((it) => !isRaised(it)).map((item) => ({ item, footprint: itemFootprint(item) }))).hostOf.values())
  for (const item of [...place.items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const { front } = itemFrame(item)
    const at = { x: item.at[0], y: item.at[1] }
    const seat = seatHeight(item)
    if (seat !== null) {
      // Under the hips: a little forward of the seat's middle, facing out of its front.
      const forward = Math.min(0.06, item.size[1] * 0.1)
      out.push({ ...base, slot: `item/${item.id}#seat`, kind: 'seat', at: { x: at.x + front.x * forward, y: at.y + front.y * forward }, facing: front, seat: seat + (item.elevation ?? 0), at_: item.id })
      continue
    }
    if (WORK.includes(item.kind) || (SIT_AT.includes(item.kind) && !sat.has(item.id))) {
      const off = item.size[1] / 2 + FIGURE_LIMITS.standOff
      const stand = { x: at.x + front.x * off, y: at.y + front.y * off }
      if (inRoom(stand)) out.push({ ...base, slot: `item/${item.id}#front`, kind: 'work', at: stand, facing: { x: -front.x, y: -front.y }, at_: item.id })
    }
  }
  // On the line between two doors of the room, at its middle.
  const index = indexPlan(plan)
  const walls = new Set(roomWallIds(place.room))
  const doors = (plan.openings ?? [])
    .filter((o) => o.type === 'door' && walls.has(o.wall))
    .map((o) => ({ id: o.id, at: openingMiddle(index, o) }))
    .filter((d): d is { id: string; at: Vec2 } => d.at !== null)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  for (let i = 0; i < doors.length; i++) {
    for (let j = i + 1; j < doors.length; j++) {
      const a = doors[i]!
      const b = doors[j]!
      const mid = { x: (a.at.x + b.at.x) / 2, y: (a.at.y + b.at.y) / 2 }
      const run = { x: b.at.x - a.at.x, y: b.at.y - a.at.y }
      if (Math.sqrt(run.x * run.x + run.y * run.y) < 1.2 || !inRoom(mid)) continue
      out.push({ ...base, slot: `door/${a.id}~${b.id}#route`, kind: 'route', at: mid, facing: unit(run) })
    }
  }
  const pole = poleOfInaccessibility(place.shape.polygon, 0.01, place.shape.holes)
  if (pole.distance >= 0.35) out.push({ ...base, slot: `room/${room}#middle`, kind: 'free', at: pole.point, facing: { x: 0, y: -1 } })
  return out
}

/** A tread of every flight of every stair with three risers or more, the figure climbing it. */
export function stairAnchors(plan: FloorPlan, places: readonly Place[]): Anchor[] {
  if ((plan.stairs ?? []).length === 0) return []
  const out: Anchor[] = []
  const { stairs } = planStairs(plan, () => new Set())
  for (const stair of stairs) {
    stair.flights.forEach((flight, n) => {
      if (flight.risers < 3 || flight.curve !== undefined) return
      const run = { x: flight.to.x - flight.from.x, y: flight.to.y - flight.from.y }
      const dir = unit(run)
      const treads = Array.from({ length: flight.risers - 1 }, (_, k) => ({
        at: { x: flight.from.x + dir.x * flight.going * (k + 0.5), y: flight.from.y + dir.y * flight.going * (k + 0.5) },
        level: stair.lower.level + (flight.risersBelow + k + 1) * stair.riserHeight,
      }))
      const k = Math.floor((flight.risers - 1) / 2)
      const at = treads[k]!.at
      const room = places.find((p) => p.floor === stair.lower.floor && pointInPolygon(at, p.shape.polygon, p.shape.holes))
      out.push({
        slot: `stair/${stair.id}#flight-${n + 1}`,
        kind: 'stair',
        room: room?.room.id ?? stair.lower.room,
        floor: stair.lower.floor,
        at,
        facing: dir,
        level: stair.lower.level + (flight.risersBelow + k + 1) * stair.riserHeight,
        rise: stair.riserHeight,
        going: flight.going,
        pitch: stair.pitch,
        treads,
        at_: stair.id,
      })
    })
  }
  return out
}

/** A figure leaning at the middle of every guard a metre long or more, facing out over it. */
export function guardAnchors(plan: FloorPlan, places: readonly Place[]): Anchor[] {
  const out: Anchor[] = []
  for (const guard of planGuards(plan)) {
    const run = { x: guard.to.x - guard.from.x, y: guard.to.y - guard.from.y }
    const len = Math.sqrt(run.x * run.x + run.y * run.y)
    if (len < 1 || guard.id.includes(':')) continue
    const dir = { x: run.x / len, y: run.y / len }
    const mid = { x: (guard.from.x + guard.to.x) / 2, y: (guard.from.y + guard.to.y) / 2 }
    const off = guard.thickness / 2 + 0.22
    for (const side of [1, -1]) {
      const n = { x: -dir.y * side, y: dir.x * side }
      const at = { x: mid.x + n.x * off, y: mid.y + n.y * off }
      const room = places.find((p) => p.floor === guard.floor && pointInPolygon(at, p.shape.polygon, p.shape.holes))
      if (!room) continue
      out.push({
        slot: `guard/${guard.id}#leaning`,
        kind: 'guard',
        room: room.room.id,
        floor: guard.floor,
        at,
        facing: { x: -n.x, y: -n.y },
        level: guard.level,
        at_: guard.id,
      })
      break
    }
  }
  return out
}
