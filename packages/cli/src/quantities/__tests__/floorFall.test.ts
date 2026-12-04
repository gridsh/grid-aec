/**
 * LVL-53: the access measure reads a sloping floor's level at each door. A genkan whose floor falls
 * 40 mm from the hall's level to the front door, where the ground outside is 40 mm down, has no
 * step on the way in; the same 40 mm as a floor offset counts one at the hall.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { genkanFlat } from '@ongrid/floorplan/test-support/plans'
import { accessAnswer } from '../access'
import { surveyPlan } from '../survey'

const L = (v: number): string => `${v.toFixed(2)} m`
const measure = (plan: unknown) => accessAnswer(surveyPlan(parseFloorPlan(plan)), { yours: [], code: () => null }, L, null)

describe('LVL-53 a sloping floor on the way in', () => {
  it('counts the fall stated as a floor offset as a step at the inner door', () => {
    const found = measure({ ...genkanFlat(-0.04), site: { ground: -0.04 }, accessible: { rooms: ['hall'] } })
    expect(found.data.ways[0]!.steps.map((s) => [s.kind, s.at])).toEqual([['level', 'g']])
  })

  it('counts no step for the same fall stated by spot levels', () => {
    const genkan = { ...genkanFlat(0).rooms[0]!, spotLevels: [{ at: [1.45, 1.5], level: 0 }, { at: [0.05, 1.5], level: -0.04 }] }
    const plan = genkanFlat(0)
    const found = measure({ ...plan, rooms: [genkan, plan.rooms[1]!], site: { ground: -0.04 }, accessible: { rooms: ['hall'] } })
    expect(found.data.ways[0]!.found).toBe(true)
    expect(found.data.ways[0]!.steps).toEqual([])
  })
})
