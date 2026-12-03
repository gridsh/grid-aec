/**
 * LVL-50: rooms used as a shaft (a riser or a duct) are held to the one below, floor to floor: a
 * dog-leg is said, how far and which way; a run that starts or ends on a floor is not.
 */
import { describe, expect, it } from 'vitest'
import { labPlan } from '../../test-support/lab'
import { edit, stairRoomHouse } from '../../test-support/plans'
import { parseFloorPlan, readUse } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { checkPlanSanity } from '../rules/check'

const said = (plan: FloorPlan) => checkPlanSanity(plan).findings.filter((f) => f.code === 'shaft_out_of_line')

describe('a shaft that does not continue straight from floor to floor', () => {
  it('says a side of the shaft that stands 0.6 m off the one below, as a lift is', () => {
    const raw = JSON.parse(JSON.stringify(labPlan('H/scenarios/h06b-lift-shaft-shifted.json'))) as FloorPlan
    const plan = parseFloorPlan({ ...raw, rooms: raw.rooms.map((r) => (r.name === 'Lift shaft' ? { ...r, use: 'shaft' } : r)) })
    const found = said(plan)
    expect(found.map((f) => [f.code, f.floor, f.ruleId])).toEqual([
      ['shaft_out_of_line', 'second', 'stairs-line-up'],
      ['shaft_out_of_line', 'third', 'stairs-line-up']
    ])
    expect(found[0]!.shift?.sides).toEqual([{ side: 'west', by: 0.6 }])
    expect(found[0]!.message).toMatch(/^The shaft "Lift shaft" on "Second floor" has its west side 0\.60 m east of that of "Lift shaft" on "First floor" below it/)
  })

  it('says a shaft that lies over none below by where it has gone', () => {
    const found = said(stairRoomHouse({ use: 'shaft', shifted: true }))
    expect(found.map((f) => [f.floor, f.rooms])).toEqual([
      ['first', ['first-stair', 'ground-stair']],
      ['second', ['second-stair', 'first-stair']]
    ])
    expect(found[0]!.shift?.east).toBeCloseTo(-3.95, 2)
    expect(found[0]!.message).toMatch(/^The shaft "Stair" on "First floor" is 3\.95 m west of "Stair" on "Ground floor" below it: it stands from \(/)
  })

  it('says nothing of shafts that line up, and nothing of a run that starts on a floor', () => {
    expect(said(stairRoomHouse({ use: 'shaft' }))).toEqual([])
    const starts = edit(stairRoomHouse({ use: 'shaft', shifted: true }), (copy) => {
      for (const room of copy.rooms) if (room.id !== 'first-stair') delete (room as { use?: string }).use
    })
    expect(said(starts)).toEqual([])
  })

  it('says nothing where the plan marks the moved shaft as meant', () => {
    const meant = edit(stairRoomHouse({ use: 'shaft', shifted: true }), (copy) => {
      for (const room of copy.rooms) if (room.id !== 'ground-stair') (room as { overhang?: string }).overhang = 'meant'
    })
    expect(said(meant)).toEqual([])
  })

  it('reads riser, duct and chase as the use', () => {
    for (const word of ['Riser', 'duct', 'chase', 'shaft']) expect(readUse(word)).toBe('shaft')
  })
})
