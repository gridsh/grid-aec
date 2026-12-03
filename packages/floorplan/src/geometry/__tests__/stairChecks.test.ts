/**
 * LVL-48: a stair that states its risers is questioned when they are far from the stride Grid
 * chooses by, and a walking line through a wall with no opening, or across open air, is questioned
 * too. Each is a warning that keeps the stair.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Stair } from '../plan'
import { planStairs } from '../stairs'
import { brokenOnFloor, validatePlan } from '../validate'
import { limit } from '../tolerances'
import { twoFloorHouse } from '../../test-support/plans'

/** The two-floor house (the hall 4 × 4 at the origin) with one stair. */
const house = (stair: Partial<Stair>): FloorPlan => ({
  ...twoFloorHouse(),
  stairs: [{ id: 's1', from: 'ground', to: 'first', width: 0.9, run: [[0.6, 0.6], [0.6, 3.4]], ...stair } as Stair]
})
const found = (plan: FloorPlan) => validatePlan(plan).issues.filter((i) => i.entity === 'stair')
const codes = (plan: FloorPlan): string[] => found(plan).map((i) => i.code)

describe('stated risers far from the stride', () => {
  it('questions 10 risers over a 2.8 m run, and keeps the stair', () => {
    const plan = house({ risers: 10 })
    expect(codes(plan)).toEqual(['stair/steps-off-stride'])
    expect(found(plan)[0]).toMatchObject({ severity: 'warning' })
    expect(found(plan)[0]!.message).toContain('10 risers')
    expect(planStairs(plan, brokenOnFloor).stairs).toHaveLength(1)
  })

  it('questions 13 risers of 0.12 m over a long run', () => {
    const plan = house({ risers: 25, run: [[0.6, 0.6], [0.6, 3.4]] })
    expect(codes(plan)).toContain('stair/steps-off-stride')
  })

  it('leaves alone a stated count near the stride, a worked count, and a ladder', () => {
    expect(codes(house({ risers: 14 }))).toEqual([])
    expect(codes(house({}))).toEqual([])
    expect(codes(house({ risers: 10, kind: 'ladder' }))).toEqual([])
  })

  it('judges the stride by its own limit', () => {
    const [stair] = planStairs(house({ risers: 10 }), brokenOnFloor).stairs
    expect(Math.abs(2 * stair!.riserHeight + stair!.going - limit('stairStepLength'))).toBeGreaterThan(limit('stairStrideOff'))
  })
})

describe('a walking line through a wall', () => {
  it('names the wall a flight runs through where it has no opening', () => {
    const plan = house({ run: [[0.8, 3], [4.8, 3]] })
    expect(codes(plan)).toContain('stair/crosses-wall')
    expect(found(plan).find((i) => i.code === 'stair/crosses-wall')!.message).toContain('hk')
    expect(codes(plan)).not.toContain('stair/outside-rooms')
  })

  it('lets a flight through a door, and says nothing of a line that ends at a wall', () => {
    expect(codes(house({ run: [[0.8, 2], [4.8, 2]] }))).not.toContain('stair/crosses-wall')
    expect(codes(house({ run: [[0.8, 3], [3.9, 3]] }))).not.toContain('stair/crosses-wall')
  })
})

describe('a walking line in open air', () => {
  it('questions a flight that leaves the building through its doorway into nothing', () => {
    const plan = house({ run: [[2, 3], [2, -3]] })
    expect(codes(plan)).toContain('stair/outside-rooms')
    expect(codes(plan)).not.toContain('stair/crosses-wall')
  })

  it('does not call a doorway open air', () => {
    expect(codes(house({ run: [[0.8, 2], [4.8, 2]] }))).not.toContain('stair/outside-rooms')
  })
})
