/**
 * LVL-41: a lift's car, stated on any room of its shaft, read once for the shaft.
 */
import { describe, expect, it } from 'vitest'
import { floorJoins } from '../floorJoins'
import { liftShaftOf, planLifts } from '../liftCars'
import { edit, stairRoomHouse } from '../../test-support/plans'
import { FloorPlanSchema, type LiftCar } from '../../types/floorplan'
import type { FloorPlan } from '../plan'

const lifts = (plan: FloorPlan) => planLifts(plan, floorJoins(plan).joins)
const withCar = (plan: FloorPlan, room: string, liftCar: LiftCar): FloorPlan =>
  edit(plan, (copy) => {
    copy.rooms = copy.rooms.map((r) => (r.id === room ? { ...r, liftCar } : r))
  })

describe('the plan\'s lifts and their cars (LVL-41)', () => {
  it('finds one shaft over three floors, lowest first, with no car when none is stated', () => {
    const found = lifts(stairRoomHouse({ use: 'lift' }))
    expect(found).toEqual([
      {
        rooms: [
          { floor: 'ground', room: 'ground-stair' },
          { floor: 'first', room: 'first-stair' },
          { floor: 'second', room: 'second-stair' },
        ],
        car: null,
        differs: false,
      },
    ])
  })

  it('reads the car from whichever room of the shaft states it', () => {
    const plan = withCar(stairRoomHouse({ use: 'lift' }), 'first-stair', { width: 1, depth: 1.25, door: 0.8 })
    const found = lifts(plan)
    expect(found).toHaveLength(1)
    expect(found[0]!.car).toEqual({ width: 1, depth: 1.25, door: 0.8 })
    expect(found[0]!.differs).toBe(false)
    expect(liftShaftOf(found, { floor: 'second', room: 'second-stair' })).toBe(found[0])
    expect(liftShaftOf(found, { floor: 'second', room: 'second-main' })).toBeUndefined()
  })

  it('takes the least of each figure when two rooms state different cars, and says they differ', () => {
    let plan = withCar(stairRoomHouse({ use: 'lift' }), 'ground-stair', { width: 1.1, depth: 1.2, door: 0.9 })
    plan = withCar(plan, 'second-stair', { width: 1, depth: 1.4, landingDoor: 0.8 })
    const [shaft] = lifts(plan)
    expect(shaft!.car).toEqual({ width: 1, depth: 1.2, door: 0.9, landingDoor: 0.8 })
    expect(shaft!.differs).toBe(true)
  })

  it('makes a lift room joined to no other a shaft of its own, and leaves stair rooms out', () => {
    const plan = edit(stairRoomHouse({ use: 'lift' }), (copy) => {
      copy.rooms = copy.rooms.map((r) => (r.id === 'first-stair' ? { ...r, use: 'stair' as const } : r))
    })
    expect(lifts(plan).map((s) => s.rooms.map((r) => r.room))).toEqual([['ground-stair'], ['second-stair']])
  })

  it('refuses a car door wider than the car in the schema', () => {
    const plan = withCar(stairRoomHouse({ use: 'lift' }), 'ground-stair', { width: 0.9, depth: 1.25, door: 1 })
    const read = FloorPlanSchema.safeParse(plan)
    expect(read.success).toBe(false)
    expect(JSON.stringify(read.error?.issues)).toContain('has a car door wider than the car')
    expect(FloorPlanSchema.safeParse(withCar(stairRoomHouse({ use: 'lift' }), 'ground-stair', { width: 1, depth: 1.25, door: 0.8 })).success).toBe(true)
  })
})
