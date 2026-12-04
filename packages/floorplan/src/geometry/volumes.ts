/**
 * ARE-114: the volume of each room and each floor, the air inside them, measured as the headroom
 * bands are (`roomHeadroom`, LVL-6).
 *
 * - A room's floor is its outline less its holes and the rooms drawn inside it (`roomNesting`,
 *   ARE-5), so each square metre is under one room only.
 * - Its ceiling is its own height when it states one, else its storey's clear height, over the
 *   storey's floor level; under the roof over it (`roofOverRoom`, so a roof over part of a floor
 *   cuts only the rooms under it), never higher than the roof's underside, plane by plane, and never
 *   higher than its top (`volumeUnder` integrates each plane exactly).
 * - Its floor stands at its offset (`roomFloorOffset`, LVL-7): the air runs from there, so a raised
 *   floor, a stage or a platform drawn as a room, holds less, and the solid under it (its floor
 *   times its rise) is reported beside it; a sunk floor holds more.
 * - Each lowered zone of its ceiling (LVL-4) takes off the air between the ceiling and the zone.
 * - LVL-57: a sloping ceiling (C36) is one more plane over it, in place of the flat ceiling, under
 *   the room's stated height when it states one (`ceilingSlope.ts`); where it reaches the floor
 *   the room holds no air.
 *
 * Outdoor space, a void (no floor) and a zone (its room holds it) are in no figure, as in the
 * areas. Nothing standing in a room is taken off. Pure: a plan in, plain data out; never throws on a
 * plan the schema read.
 */
import type { MultiPolygon } from 'polygon-clipping'
import type { FloorPlan, Room } from './plan'
import { indexPlan } from './plan'
import { floorOf, planFloors, planForFloor } from './floors'
import { DEFAULT_STOREY_HEIGHT, floorElevations } from './elevations'
import { boundingPlanes, roofOverRoom, volumeUnder, type RoofPlane } from './roofs'
import { roomNesting, tryRoomShape } from './room'
import { roomFloorOffset } from './steps'
import { isOutdoor } from './outdoor'
import { cutOutline, multiArea, ringOf } from './polygons'
import { tolerance } from './tolerances'
import { levelPlane, planeCorners, raisedBy, roomCeilingPlane, slopeAtLeast } from './ceilingSlope'

/** One room's volume, in cubic metres, and what it was worked from. */
export interface RoomVolume {
  readonly room: string
  readonly name: string
  readonly floor: string
  /** Its floor, less its holes and the rooms inside it, in square metres. */
  readonly area: number
  /** The least and the most clear height over its floor, in metres. Equal under a flat ceiling. */
  readonly lowest: number
  readonly highest: number
  /** The air inside it. */
  readonly volume: number
  /** How far its floor stands above its storey's floor level; 0 on its storey's floor or below. */
  readonly raised: number
  /** The solid under a raised floor: its floor times `raised`. 0 when it is not raised. */
  readonly solid: number
  /** The air its ceiling's lowered zones take off. */
  readonly lowered: number
  /** Whether a roof the plan states bounds its ceiling. */
  readonly underRoof: boolean
  /** The room it is drawn inside, or null. */
  readonly inside: string | null
}

/** One floor's volume: its rooms' together. */
export interface FloorVolume {
  readonly floor: string
  readonly name: string
  readonly rooms: readonly RoomVolume[]
  readonly area: number
  readonly volume: number
  /** The solids under its raised floors, taken off. */
  readonly solids: number
}

/** A room left out of every figure, and why. */
export interface VolumeLeftOut {
  readonly room: string
  readonly name: string
  readonly floor: string
  readonly why: 'outdoor' | 'void' | 'zone' | 'shape'
}

export interface PlanVolumes {
  /** Every floor with a room measured, in the plan's order. */
  readonly floors: readonly FloorVolume[]
  readonly area: number
  readonly volume: number
  readonly solids: number
  readonly left: readonly VolumeLeftOut[]
}

const nameOf = (room: Room): string => (room.name.trim() === '' ? room.id : room.name)

/** Why a room is in no volume, or null when it is measured. */
function leftOutWhy(room: Room): VolumeLeftOut['why'] | null {
  if (isOutdoor(room)) return 'outdoor'
  if (room.void === true) return 'void'
  if (room.partOf !== undefined) return 'zone'
  return null
}

/** The volume of every room and floor of the plan. */
export function planVolumes(plan: FloorPlan): PlanVolumes {
  const elevations = floorElevations(plan)
  const floors: FloorVolume[] = []
  const left: VolumeLeftOut[] = []
  for (const floor of planFloors(plan)) {
    const onFloor = plan.rooms.filter((room) => floorOf(room) === floor.id)
    if (onFloor.length === 0) continue
    const index = indexPlan(planForFloor(plan, floor.id))
    const nesting = roomNesting(index)
    const storey = elevations.floors.get(floor.id)?.clearHeight ?? DEFAULT_STOREY_HEIGHT
    const rooms: RoomVolume[] = []
    for (const room of onFloor) {
      const why = leftOutWhy(room)
      if (why !== null) {
        left.push({ room: room.id, name: nameOf(room), floor: floor.id, why })
        continue
      }
      const shape = tryRoomShape(room, index)
      if (shape === null || shape.polygon.length < 3) {
        left.push({ room: room.id, name: nameOf(room), floor: floor.id, why: 'shape' })
        continue
      }
      const pieces: MultiPolygon = nesting.hosts.get(room.id)?.region ?? [[ringOf(shape.polygon), ...shape.holes.map(ringOf)]]
      const host = nesting.inner.get(room.id)?.host ?? null
      rooms.push(roomVolume(plan, room, pieces, storey, host, index))
    }
    if (rooms.length === 0) continue
    floors.push({
      floor: floor.id,
      name: floor.name,
      rooms,
      area: rooms.reduce((sum, r) => sum + r.area, 0),
      volume: rooms.reduce((sum, r) => sum + r.volume, 0),
      solids: rooms.reduce((sum, r) => sum + r.solid, 0),
    })
  }
  return {
    floors,
    area: floors.reduce((sum, f) => sum + f.area, 0),
    volume: floors.reduce((sum, f) => sum + f.volume, 0),
    solids: floors.reduce((sum, f) => sum + f.solids, 0),
    left,
  }
}

/** The air over `pieces` from the room's floor up to the lowest of `planes`, in cubic metres. */
function airUnder(planes: readonly RoofPlane[], pieces: MultiPolygon, offset: number): number {
  return Math.max(0, volumeUnder(planes, pieces) - offset * multiArea(pieces))
}

function roomVolume(plan: FloorPlan, room: Room, pieces: MultiPolygon, storey: number, host: string | null, index: ReturnType<typeof indexPlan>): RoomVolume {
  const offset = roomFloorOffset(room)
  const area = multiArea(pieces)
  const stated = room.height !== undefined && Number.isFinite(room.height) && room.height > 0 ? room.height : null
  const roof = roofOverRoom(plan, room, index)
  // Every height in the storey's frame, above its floor level, as the roof's planes are.
  const ceiling = stated !== null ? stated + offset : roof !== null ? roof.top : storey
  // LVL-57: a sloping ceiling stands in for the flat one, under the room's stated height alone.
  const slope = roomCeilingPlane(room)
  const roofPlanes = roof === null ? [] : boundingPlanes(roof)
  const planes: RoofPlane[] =
    slope === null ? [...roofPlanes, levelPlane(ceiling)] : [...roofPlanes, raisedBy(slope, offset), ...(stated === null ? [] : [levelPlane(stated + offset)])]
  // Where the slope meets the floor there is no air.
  const aired: MultiPolygon = slope === null ? pieces : slopeAtLeast(slope, 0, pieces)
  const whole = area <= tolerance('areaReported') || aired.length === 0 ? 0 : airUnder(planes, aired, offset)
  // A lowered zone takes off the air above it; where zones overlap, the first one drawn keeps the floor.
  let lowered = 0
  let taken: MultiPolygon[] = []
  for (const zone of room.ceiling?.lowered ?? []) {
    let under = aired.length === 0 ? [] : (cutOutline('intersection', aired, [[[ringOf(zone.points.map(([x, y]) => ({ x, y })))]]]) ?? [])
    if (under.length > 0 && taken.length > 0) under = cutOutline('difference', under, taken) ?? []
    if (under.length === 0 || multiArea(under) <= tolerance('areaReported')) continue
    lowered += Math.max(0, airUnder(planes, under, offset) - airUnder([...planes, levelPlane(zone.height + offset)], under, offset))
    taken = [...taken, under]
  }
  const found = planeCorners(planes, aired)
  const heights = (found.length === 0 ? [slope === null ? ceiling : offset] : found).map((z) => z - offset)
  const zoneHeights = (room.ceiling?.lowered ?? []).map((zone) => zone.height)
  const raised = offset > tolerance('sameFloorLevel') ? offset : 0
  return {
    room: room.id,
    name: nameOf(room),
    floor: floorOf(room),
    area,
    lowest: Math.max(0, Math.min(...heights, ...zoneHeights)),
    highest: Math.max(0, ...heights),
    volume: Math.max(0, whole - lowered),
    raised,
    solid: area * raised,
    lowered,
    underRoof: roof !== null,
    inside: host,
  }
}
