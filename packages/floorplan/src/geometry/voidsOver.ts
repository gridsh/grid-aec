/**
 * VEW-124: the space over a room that rises through the voids stacked over it (an atrium, a
 * double-height hall), and the rooflights over the top of that space.
 *
 * A room lies under a void where a room marked `void` (LVL-4) on the next floor up overlaps it:
 * that floor has no slab there, so the room's space goes on up. A void over that void takes it a
 * floor higher, and so on, where each overlaps the one under it. A room that is itself a void
 * rises the same way from its own floor. The space stops under the first floor with no void over
 * it, at that floor's ceiling, or under the roof.
 *
 * The eye and 3D views read it to keep the floors over such a room, the ceilings to stay open
 * under it, and the stills to be lit from its rooflights. No drawing here.
 */
import type { MultiPolygon } from 'polygon-clipping'
import type { FloorPlan, Room } from '../types/floorplan'
import { floorElevations } from './elevations'
import { floorOf, planFloors, wholePlan } from './floors'
import { indexPlan, type PlanIndex } from './plan'
import { cutOutline, multiArea, ringOf } from './polygons'
import { tryRoomShape } from './room'
import { floorRoofShape, planeAt, rooflightPlace } from './roofs'
import { roomFloorOffset } from './steps'
import { tolerance } from './tolerances'
import type { Vec2 } from './vec2'

/** One void the space rises through, on its floor. */
export interface VoidThrough {
  readonly floor: string
  readonly room: string
}

/** The space over a room, open through the voids over it. */
export interface OpenOver {
  readonly room: string
  /** Whether the room is a void itself. */
  readonly isVoid: boolean
  /** The voids over the room, lowest first; empty for a void room with none over it. */
  readonly through: readonly VoidThrough[]
  /** The floors the space takes in, the room's own first, lowest first. */
  readonly floors: readonly string[]
  /** The highest of them, under whose ceiling or roof the space stops. */
  readonly top: string
  /** The height of the space's top, in metres from the ground floor's datum: its top floor's floor level and clear height. */
  readonly topLevel: number
  /** The height of the room's own floor, in metres from the same datum. */
  readonly floorLevel: number
  /** Where the room is open overhead, on the plan: its outline where the first voids over it lie. */
  readonly open: MultiPolygon
  /** Where the space stays open all the way to its top, on the plan. */
  readonly shaft: MultiPolygon
}

/** A rooflight over a room's open space, as the light it lets in. */
export interface RooflightOver {
  readonly id: string
  readonly floor: string
  /** Its middle on the plan, and the height of the roof's underside there, in metres from the datum. */
  readonly at: Vec2
  readonly level: number
  /** Its rectangle as the plan shows it, and its area there, in square metres. */
  readonly outline: readonly Vec2[]
  readonly area: number
}

function roomPieces(room: Room, index: PlanIndex): MultiPolygon | null {
  const shape = tryRoomShape(room, index)
  if (shape === null || shape.polygon.length < 3) return null
  return [[ringOf(shape.polygon), ...shape.holes.map(ringOf)]]
}

const levelOf = (level: number): number => (Number.isFinite(level) ? level : 0)

/**
 * The space over a room that rises through voids, or null when no void is over it and it is no
 * void itself. A floor's slice is read through the whole plan it was cut from.
 */
export function openOver(stated: FloorPlan, roomId: string): OpenOver | null {
  const plan = wholePlan(stated).whole
  const room = plan.rooms.find((r) => r.id === roomId)
  if (room === undefined) return null
  const index = indexPlan(plan)
  const own = roomPieces(room, index)
  if (own === null) return null
  const isVoid = room.void === true
  const floors = planFloors(plan)
  const levelOfFloor = new Map(floors.map((f) => [f.id, levelOf(f.level)] as const))
  const sliver = tolerance('sliverArea')

  const through: VoidThrough[] = []
  const reached = [floorOf(room)]
  let shaft: MultiPolygon = own
  let open: MultiPolygon | null = null
  let floor = floorOf(room)
  for (let step = 0; step < floors.length; step++) {
    const here = levelOfFloor.get(floor) ?? 0
    const above = floors.map((f) => levelOfFloor.get(f.id)!).filter((l) => l > here)
    if (above.length === 0) break
    const next = Math.min(...above)
    const nextFloors = new Set(floors.filter((f) => levelOfFloor.get(f.id) === next).map((f) => f.id))
    const voids = plan.rooms.flatMap((r) => {
      if (r.void !== true || !nextFloors.has(floorOf(r))) return []
      const pieces = roomPieces(r, index)
      const common = pieces === null ? null : cutOutline('intersection', shaft, [pieces])
      return common !== null && multiArea(common) > sliver ? [{ room: r, common }] : []
    })
    if (voids.length === 0) break
    const joined = voids.length === 1 ? voids[0]!.common : cutOutline('union', voids[0]!.common, voids.slice(1).map((v) => v.common))
    if (joined === null) break
    if (open === null) open = joined
    shaft = joined
    for (const v of voids) through.push({ floor: floorOf(v.room), room: v.room.id })
    floor = floorOf(voids[0]!.room)
    for (const id of new Set(voids.map((v) => floorOf(v.room)))) reached.push(id)
  }
  if (through.length === 0 && !isVoid) return null

  const elevations = floorElevations(plan)
  const topStorey = elevations.floors.get(floor)
  const ownStorey = elevations.floors.get(floorOf(room))
  return {
    room: room.id,
    isVoid,
    through,
    floors: reached,
    top: floor,
    topLevel: (topStorey?.floorLevel ?? 0) + (topStorey?.clearHeight ?? 0),
    floorLevel: (ownStorey?.floorLevel ?? 0) + roomFloorOffset(room),
    open: open ?? [],
    shaft,
  }
}

/**
 * Where a room's ceiling is open: the pieces of it under the voids over it, and under the
 * rooflights over it. None when nothing is.
 */
export function openOverhead(stated: FloorPlan, roomId: string): MultiPolygon {
  const plan = wholePlan(stated).whole
  // Most plans have neither a void nor a rooflight: nothing to follow, and no index is built.
  if (!plan.rooms.some((r) => r.void === true) && !(plan.floors ?? []).some((f) => (f.roof?.rooflights ?? []).length > 0)) return []
  const room = plan.rooms.find((r) => r.id === roomId)
  if (room === undefined || room.void === true) return []
  const open = openOver(plan, roomId)?.open ?? []
  const lights = rooflightsOver(plan, roomId).map((r): MultiPolygon => [[ringOf([...r.outline])]])
  if (lights.length === 0) return open
  return cutOutline('union', open, lights) ?? open
}

/** Whether a room sees up past its own storey: through voids over it, or out through rooflights over it. */
export function seesOverhead(stated: FloorPlan, roomId: string): boolean {
  return openOver(stated, roomId) !== null || rooflightsOver(stated, roomId).length > 0
}

/**
 * The rooflights over the top of a room's open space (or over the room itself, when no void is
 * over it), on its top floor's roof, each where it lets light in. None when the roof states none.
 */
export function rooflightsOver(stated: FloorPlan, roomId: string): RooflightOver[] {
  const plan = wholePlan(stated).whole
  const room = plan.rooms.find((r) => r.id === roomId)
  if (room === undefined) return []
  const space = openOver(plan, roomId)
  const top = space?.top ?? floorOf(room)
  const area = space?.shaft ?? roomPieces(room, indexPlan(plan))
  if (area === null) return []
  let shape: ReturnType<typeof floorRoofShape> = null
  try {
    shape = floorRoofShape(plan, top)
  } catch {
    // A roof that cannot be worked out lets no light in here.
  }
  if (shape === null) return []
  const storey = floorElevations(plan).floors.get(top)
  const base = storey?.floorLevel ?? 0
  const out: RooflightOver[] = []
  for (const rooflight of shape.roof.rooflights ?? []) {
    const place = rooflightPlace(shape, rooflight)
    if ('problem' in place) continue
    const outline: MultiPolygon = [[ringOf([...place.outline])]]
    const common = cutOutline('intersection', area, [outline])
    if (common === null || !(multiArea(common) > tolerance('sliverArea'))) continue
    const at = { x: rooflight.at[0], y: rooflight.at[1] }
    out.push({ id: rooflight.id, floor: top, at, level: base + planeAt(place.plane, at), outline: [...place.outline], area: multiArea(outline) })
  }
  return out
}
