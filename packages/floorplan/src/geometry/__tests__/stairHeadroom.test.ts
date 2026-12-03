/**
 * LVL-49: the headroom over every flight of a stair is read along its nosings; a flight with less
 * than a person needs under a slab that is not open for it, or under another stair, is questioned
 * and the clash is named. A warning that keeps the stair.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Stair } from '../plan'
import { planStairs } from '../stairs'
import { brokenOnFloor, validatePlan } from '../validate'
import { stairHeadroom, stairHeadroomIssues } from '../stairHeadroom'
import { limit } from '../tolerances'
import { twoFloorHouse } from '../../test-support/plans'

const three = (stairs: Stair[]): FloorPlan => ({
  ...twoFloorHouse(),
  floors: [
    { id: 'ground', name: 'Ground floor', level: 0 },
    { id: 'first', name: 'First floor', level: 1 },
    { id: 'second', name: 'Loft', level: 2 }
  ],
  stairs
})
const main: Stair = { id: 'main', from: 'ground', to: 'first', width: 0.9, run: [[0.6, 0.6], [0.6, 3.4]] }
const found = (plan: FloorPlan) => validatePlan(plan).issues.filter((i) => i.code === 'stair/headroom-short')

describe('headroom over a stair flight', () => {
  it('has a line of nosings and nothing above an ordinary stair', () => {
    const plan = three([main])
    const [flight] = stairHeadroom(plan, planStairs(plan, brokenOnFloor).stairs)
    expect(flight!.line.length).toBeGreaterThan(5)
    expect(flight!.lowest).toBeNull()
    expect(found(plan)).toEqual([])
  })

  it('names the stair a loft stair starts over, on the main stair\'s top treads', () => {
    const loft: Stair = { id: 'loft', from: 'first', to: 'second', width: 0.9, run: [[0.6, 2.6], [0.6, 5.4]] }
    const plan = three([main, loft])
    const issues = found(plan)
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ entity: 'stair', id: 'main', severity: 'warning' })
    expect(issues[0]!.message).toContain('under stair "loft"')
    expect(planStairs(plan, brokenOnFloor).stairs).toHaveLength(2)
  })

  it('names the floor whose slab a stair climbs through without opening it', () => {
    const plan = three([{ id: 'tall', from: 'ground', to: 'second', width: 0.9, run: [[0.6, 0.6], [0.6, 3.4]] }])
    const issues = found(plan)
    expect(issues.length).toBe(1)
    expect(issues[0]!.message).toContain('under the slab of "first"')
  })

  it('is quiet for a stair apart from the other, a ladder, and a lower figure from the caller', () => {
    const apart: Stair = { id: 'loft', from: 'first', to: 'second', width: 0.9, run: [[3, 2.6], [3, 5.4]] }
    expect(found(three([main, apart]))).toEqual([])
    const plan = three([{ id: 'tall', from: 'ground', to: 'second', width: 0.9, run: [[0.6, 0.6], [0.6, 3.4]], kind: 'ladder' }])
    expect(found(plan)).toEqual([])
    const tall = three([{ id: 'tall', from: 'ground', to: 'second', width: 0.9, run: [[0.6, 0.6], [0.6, 3.4]] }])
    const laid = planStairs(tall, brokenOnFloor).stairs
    expect(stairHeadroomIssues(tall, laid, 0.001)).toEqual([])
    expect(stairHeadroomIssues(tall, laid).length).toBe(1)
    expect(limit('stairHeadroomLeast')).toBe(2)
  })
})
