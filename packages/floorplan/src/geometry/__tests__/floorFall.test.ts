/**
 * LVL-53: spot levels on a room's floor. A wet room whose floor falls 40 mm from its door to a
 * drain has no step at the door, where the same 40 mm as a floor offset drew one; a plane is
 * taken through the spots, its level ceiling stays put, and spots off one plane or outside the
 * room are said.
 */
import { describe, expect, it } from 'vitest'
import { buildFloorPlan } from '../floorplan'
import { indexPlan } from '../plan'
import { validatePlan } from '../validate'
import { floorGraph } from '../rules/graph'
import { openingFloorLevel, roomFloorLevelAt, roomFloorPlane, roomFloorRange, statesFloorFall } from '../floorFall'
import { parseFloorPlan, safeParseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { planInMetres } from '../../types/units'
import { edit, genkanFlat } from '../../test-support/plans'

type Spot = { at: [number, number]; level: number }

/** The genkan flat with the genkan's floor stated by spot levels and no offset. */
function falling(spots: Spot[], offset = 0): FloorPlan {
  return parseFloorPlan(
    edit(genkanFlat(offset), (copy) => {
      ;(copy.rooms[0] as { spotLevels?: Spot[] }).spotLevels = spots
    })
  )
}

// The genkan runs x 0.05 to 1.45 inside its walls; its opening into the hall is on x = 1.5, y 1 to 1.9.
const toDrain: Spot[] = [
  { at: [1.45, 1.45], level: 0 },
  { at: [0.5, 1], level: -0.04 },
  { at: [0.5, 2], level: -0.04 }
]

const codes = (plan: FloorPlan): string[] => validatePlan(plan).issues.filter((i) => i.code.startsWith('room/spot')).map((i) => i.code)

describe('LVL-53 the plan file', () => {
  it('reads a room\'s spot levels, and adds no key to a room that states none', () => {
    const plan = falling(toDrain)
    expect(plan.rooms[0]!.spotLevels).toHaveLength(3)
    expect(plan.rooms[1]).not.toHaveProperty('spotLevels')
    expect(statesFloorFall(plan.rooms[0]!)).toBe(true)
    expect(statesFloorFall(plan.rooms[1]!)).toBe(false)
  })

  it('refuses a single spot level: a plane needs two or more', () => {
    const raw = edit(genkanFlat(0), (copy) => {
      ;(copy.rooms[0] as { spotLevels?: Spot[] }).spotLevels = [{ at: [1, 1], level: 0 }]
    })
    expect(safeParseFloorPlan(raw)).toBeNull()
  })

  it('scales the spots of a plan written in millimetres', () => {
    const raw = { ...edit(genkanFlat(0), (copy) => {
      ;(copy.rooms[0] as { spotLevels?: Spot[] }).spotLevels = [{ at: [500, 1000], level: -40 }, { at: [1450, 1450], level: 0 }]
    }), units: 'mm' }
    const { raw: metres } = planInMetres(raw as unknown as Record<string, unknown>)
    const spots = (metres as unknown as { rooms: { spotLevels?: Spot[] }[] }).rooms[0]!.spotLevels
    expect(spots).toEqual([{ at: [0.5, 1], level: -0.04 }, { at: [1.45, 1.45], level: 0 }])
  })
})

describe('LVL-53 a 40 mm fall to a drain', () => {
  it('draws no step at the door, where the same fall as a floor offset drew one', () => {
    expect(buildFloorPlan(genkanFlat(-0.04)).steps).toHaveLength(1)
    expect(buildFloorPlan(falling(toDrain)).steps).toEqual([])
  })

  it('is no change of level across the door for the way graph either, however far it falls', () => {
    expect(floorGraph(parseFloorPlan(genkanFlat(-0.5))).betweenLevels).toHaveLength(1)
    const deep = toDrain.map((spot) => ({ ...spot, level: spot.level === 0 ? 0 : -0.5 }))
    expect(floorGraph(falling(deep)).betweenLevels).toEqual([])
  })

  it('takes the plane through the spots, falling 40 mm toward the drain', () => {
    const genkan = falling(toDrain).rooms[0]!
    const plane = roomFloorPlane(genkan)!
    expect(plane.offBy).toBeLessThan(1e-9)
    expect(plane.worst).toBeNull()
    expect(roomFloorLevelAt(genkan, { x: 0.5, y: 1.5 })).toBeCloseTo(-0.04, 9)
    expect(roomFloorLevelAt(genkan, { x: 1.45, y: 2.5 })).toBeCloseTo(0, 9)
    // Along x only: level across the room, 0.04 m over 0.95 m.
    expect(plane.gradient.y).toBeCloseTo(0, 9)
    expect(plane.slope).toBeCloseTo((0.04 / 0.95) * 100, 6)
  })

  it('reads the floor at the door from the plane', () => {
    const plan = falling(toDrain)
    const door = plan.openings.find((o) => o.id === 'g')!
    // On the wall's centre line, 0.05 m past the spot at the genkan's face.
    expect(openingFloorLevel(plan, plan.rooms[0]!, door)).toBeCloseTo((0.04 / 0.95) * 0.05, 9)
  })

  it('gives the range over the room, and adds the room\'s offset to every level', () => {
    const plan = falling(toDrain, 0.1)
    const range = roomFloorRange(plan.rooms[0]!, indexPlan(plan))!
    const perMetre = 0.04 / 0.95
    expect(range.high).toBeCloseTo(0.1, 9)
    // Its outline runs x 0.1 (the outside wall's face) to 1.45.
    expect(range.low).toBeCloseTo(0.1 - perMetre * 1.35, 9)
    expect(range.fall).toBeCloseTo(perMetre * 1.35, 9)
  })

  it('draws the step where the falling floor meets its neighbour 40 mm apart', () => {
    const steps = buildFloorPlan(falling([{ at: [1.45, 1.45], level: -0.04 }, { at: [0.5, 1.45], level: -0.08 }])).steps
    expect(steps).toHaveLength(1)
    expect(steps[0]).toMatchObject({ openingId: 'g', upper: 'hall', lower: 'genkan' })
    // Read at the wall's centre line, 0.05 m up the slope from the genkan's face.
    expect(steps[0]!.rise).toBeCloseTo(0.04 - (0.04 / 0.95) * 0.05, 9)
  })

  it('says nothing about spots on one plane inside the room', () => {
    expect(codes(falling(toDrain))).toEqual([])
  })
})

describe('LVL-53 the checks', () => {
  it('says when four spots lie on no one plane, by how far the furthest is off', () => {
    const plan = falling([...toDrain, { at: [0.5, 2.8], level: 0.02 }])
    const found = validatePlan(plan).issues.filter((i) => i.code === 'room/spot-off-plane')
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ entity: 'room', id: 'genkan', severity: 'warning' })
  })

  it('says when a spot stands outside the room, and not one on its edge', () => {
    expect(codes(falling([{ at: [1.45, 1.45], level: 0 }, { at: [3, 1.5], level: -0.04 }]))).toEqual(['room/spot-outside'])
  })
})
