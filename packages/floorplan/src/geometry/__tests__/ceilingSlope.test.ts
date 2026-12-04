/**
 * LVL-57 (C36): a sloping ceiling, by two or three marks of its height, read by the volumes, the
 * headroom, the section and the 3D interior.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { deepFreeze } from '../kept'
import { planVolumes, type RoomVolume } from '../volumes'
import { roomHeadroom } from '../roofs'
import { ceilingSlopePlane, roomCeilingPlane } from '../ceilingSlope'
import { planSection } from '../section'
import { buildScene } from '../scene3d'
import { sceneInterior } from '../interior'
import { roomCeiling } from '../envelope'
import { indexPlan } from '../plan'

type Point = [number, number]
const wall = (id: string, start: Point, end: Point) => ({ id, start, end, thickness: 0.2, height: 3, kind: 'exterior' })

/** A hall 10 x 6 m on its walls' centre lines (9.8 x 5.8 m inside, y from 0.1 to 5.9), on a floor 3 m high. */
function hall(room: Record<string, unknown> = {}, floor: Record<string, unknown> = {}): FloorPlan {
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [wall('s', [0, 0], [10, 0]), wall('e', [10, 0], [10, 6]), wall('n', [10, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'hall', name: 'Hall', use: 'living', boundary: ['s', 'e', 'n', 'w'], ...room }],
    openings: [],
    floors: [{ id: 'ground', name: 'Ground', level: 0, height: 3, ...floor }],
  })
}

/** Rising 0.2 m a metre north: 2 m on the south walls' line, 3.2 m on the north's. */
const RISING = { slope: [{ at: [0, 0], height: 2 }, { at: [0, 6], height: 3.2 }] }
const only = (plan: FloorPlan): RoomVolume => planVolumes(plan).floors.flatMap((f) => f.rooms).find((r) => r.room === 'hall')!

describe('a sloping ceiling, stated (LVL-57)', () => {
  it('is a plane through two marks, level square to the line between them', () => {
    const plane = ceilingSlopePlane([{ at: [1, 1], height: 2 }, { at: [4, 5], height: 3 }])!
    const at = (x: number, y: number): number => plane.z0 + plane.gx * x + plane.gy * y
    expect(at(1, 1)).toBeCloseTo(2, 9)
    expect(at(4, 5)).toBeCloseTo(3, 9)
    // Square to the line from (1, 1) to (4, 5), the ceiling stays level.
    expect(at(1 + 4, 1 - 3)).toBeCloseTo(2, 9)
  })

  it('is the plane through three marks', () => {
    const plane = ceilingSlopePlane([{ at: [0, 0], height: 2 }, { at: [10, 0], height: 3 }, { at: [0, 6], height: 2.6 }])!
    expect(plane.gx).toBeCloseTo(0.1, 9)
    expect(plane.gy).toBeCloseTo(0.1, 9)
    expect(plane.z0).toBeCloseTo(2, 9)
  })

  it('refuses marks that give no slope', () => {
    expect(() => hall({ ceiling: { slope: [{ at: [0, 0], height: 2 }, { at: [0, 0], height: 3 }] } })).toThrow(/first two marks at one point/)
    expect(() => hall({ ceiling: { slope: [{ at: [0, 0], height: 2 }, { at: [5, 0], height: 3 }, { at: [10, 0], height: 2 }] } })).toThrow(/three marks in one line/)
    expect(() => hall({ ceiling: { slope: [{ at: [0, 0], height: 2 }] } })).toThrow()
    expect(() => hall({ ceiling: { slope: [{ at: [0, 0], height: 0 }, { at: [0, 6], height: 2 }] } })).toThrow()
  })

  it('reads a plan with none as before', () => {
    expect(roomCeilingPlane(hall().rooms[0]!)).toBeNull()
    expect(only(hall()).volume).toBeCloseTo(9.8 * 5.8 * 3, 6)
  })
})

describe("a sloping ceiling's volume and headroom (LVL-57)", () => {
  it('holds the air under the slope, past its storey\'s height where the slope says so', () => {
    const plan = deepFreeze(hall({ ceiling: RISING }))
    const room = only(plan)
    // 9.8 m along x times the integral of 2 + 0.2·y from 0.1 to 5.9.
    expect(room.volume).toBeCloseTo(9.8 * (2 * 5.8 + 0.1 * (5.9 ** 2 - 0.1 ** 2)), 6)
    expect(room.lowest).toBeCloseTo(2.02, 9)
    expect(room.highest).toBeCloseTo(3.18, 9)
    const headroom = roomHeadroom(plan, 'hall', undefined, [2.5])!
    expect(headroom.lowest).toBeCloseTo(2.02, 9)
    expect(headroom.highest).toBeCloseTo(3.18, 9)
    // At least 2.5 m from y = 2.5 to 5.9.
    expect(headroom.bands[0]!.area).toBeCloseTo(9.8 * 3.4, 6)
  })

  it('stops at the room\'s stated height, flat over the rest', () => {
    const room = only(hall({ height: 2.8, ceiling: RISING }))
    // The slope reaches 2.8 m at y = 4.
    expect(room.volume).toBeCloseTo(9.8 * (2 * 3.9 + 0.1 * (16 - 0.01) + 2.8 * 1.9), 6)
    expect(room.highest).toBeCloseTo(2.8, 9)
    expect(roomHeadroom(hall({ height: 2.8, ceiling: RISING }), 'hall', undefined, [2.9])!.bands[0]!.area).toBe(0)
  })

  it('stops at a flat roof lower than the slope', () => {
    const plan = hall({ ceiling: RISING }, { roof: { shape: 'flat', eaves: 2.6 } })
    expect(only(plan).volume).toBeCloseTo(9.8 * (2 * 2.9 + 0.1 * (9 - 0.01) + 2.6 * 2.9), 4)
    expect(roomHeadroom(plan, 'hall')!.highest).toBeCloseTo(2.6, 6)
  })

  it('meets a gable roof where the roof comes lower, and is highest where the two cross', () => {
    // The roof's north slope, 2.5 + 2/3·(6 - y), meets the ceiling's 2 + 0.2·y at y = 4.5 / (13 / 15).
    const plan = hall({ ceiling: RISING }, { roof: { shape: 'gable', eaves: 2.5, ridge: 4.5 } })
    const y = 4.5 / (13 / 15)
    const headroom = roomHeadroom(plan, 'hall')!
    expect(headroom.highest).toBeCloseTo(2 + 0.2 * y, 6)
    expect(headroom.lowest).toBeCloseTo(2.02, 6)
    expect(only(plan).highest).toBeCloseTo(2 + 0.2 * y, 6)
    const room = planSection(plan, { from: { x: 4, y: -2 }, to: { x: 4, y: 8 }, toward: 'right' }).rooms.find((r) => r.room === 'hall')!
    expect(room.height).toBeCloseTo(2 + 0.2 * y, 3)
    expect(Math.max(...room.ceiling![0]!.map((p) => p.level))).toBeCloseTo(2 + 0.2 * y, 3)
  })

  it('holds no air where the slope reaches the floor', () => {
    // 0.5 m a metre north, 0 at y = 0.8.
    const room = only(hall({ ceiling: { slope: [{ at: [0, 1], height: 0.1 }, { at: [0, 6], height: 2.6 }] } }))
    expect(room.volume).toBeCloseTo(9.8 * 0.25 * 5.1 ** 2, 6)
    expect(room.lowest).toBeCloseTo(0, 9)
  })

  it('keeps a lowered zone under it', () => {
    const plan = hall({ ceiling: { ...RISING, lowered: [{ points: [[0, 4], [10, 4], [10, 6], [0, 6]], height: 2.4 }] } })
    const room = only(plan)
    // The zone, y from 4 to 5.9, takes off the air between the slope and 2.4 m.
    const slopeOver = 9.8 * (2 * 1.9 + 0.1 * (5.9 ** 2 - 16))
    expect(room.lowered).toBeCloseTo(slopeOver - 9.8 * 1.9 * 2.4, 6)
    expect(roomHeadroom(plan, 'hall', undefined, [2.5])!.bands[0]!.area).toBeCloseTo(9.8 * 1.5, 6)
  })
})

describe('a sloping ceiling on a section and in 3D (LVL-57)', () => {
  it('gives the section its line, its highest and its headroom along the cut', () => {
    const section = planSection(hall({ ceiling: RISING }), { from: { x: 4, y: -2 }, to: { x: 4, y: 8 }, toward: 'right' })
    const room = section.rooms.find((r) => r.room === 'hall')!
    expect(room.height).toBeCloseTo(3.18, 3)
    const line = room.ceiling![0]!
    expect(line).toHaveLength(2)
    expect(Math.min(...line.map((p) => p.level))).toBeCloseTo(2.02, 3)
    expect(Math.max(...line.map((p) => p.level))).toBeCloseTo(3.18, 3)
    expect(Math.abs(line[1]!.at - line[0]!.at)).toBeCloseTo(5.8, 3)
    // The line runs between the room's own ends on the cut.
    expect(Math.min(line[0]!.at, line[1]!.at)).toBeCloseTo(Math.min(room.from, room.to), 3)
    expect(room.headroom!.length).toBeGreaterThan(0)
  })

  it('draws the ceiling tilted in 3D, and the linings stop at it', () => {
    const plan = hall({ height: 2.8, ceiling: RISING, finishes: { walls: 'Paint' } })
    const interior = sceneInterior(plan, buildScene(plan), 3)
    const tilted = interior.ceilings.filter((c) => c.plane !== undefined)
    const flat = interior.ceilings.filter((c) => c.plane === undefined)
    expect(tilted).toHaveLength(1)
    expect(tilted[0]!.plane!.gy).toBeCloseTo(0.2, 9)
    expect(flat).toHaveLength(1)
    expect(flat[0]!.z).toBeCloseTo(2.8, 9)
    const west = interior.linings.find((l) => l.wall === 'w')!
    expect(west.topAlong!.length).toBe(3)
    expect(west.top).toBeCloseTo(2.8, 9)
  })

  it('cuts the ceiling into a tilted piece and a flat one', () => {
    const plan = hall({ height: 2.8, ceiling: RISING })
    const pieces = roomCeiling(plan.rooms[0]!, indexPlan(plan), 3)!
    const tilted = pieces.find((p) => p.plane !== undefined)!
    const flat = pieces.find((p) => p.plane === undefined)!
    expect(tilted.area).toBeCloseTo(9.8 * 3.9, 6)
    expect(flat.area).toBeCloseTo(9.8 * 1.9, 6)
    expect(flat.height).toBe(2.8)
  })
})
