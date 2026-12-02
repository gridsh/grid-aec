/**
 * CMD-121: a floor drawn alone whose stair rooms lead to floors not drawn is left by those stairs,
 * not said to have no door to the outside; and a vessel is a kind of building.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../plan'
import { checkPlanSanity } from '../rules'
import { BuildingTypeSchema, readBuilding } from '../../types/floorplan'
import { door, exterior, room, wall } from '../../test-support/plans'

const deck = (withStair: boolean): FloorPlan => ({
  version: '1',
  units: 'm',
  walls: [
    exterior('s', [0, 0], [8, 0]),
    exterior('e', [8, 0], [8, 3]),
    exterior('n', [8, 3], [0, 3]),
    exterior('w', [0, 3], [0, 0]),
    wall('m', [4, 0], [4, 3])
  ],
  rooms: [
    room('cabin', 'Cabin', ['s', 'm', 'n', 'w']),
    { ...room('stairs', 'Stairs', ['s', 'e', 'n', 'm']), ...(withStair ? { use: 'stair' as const } : {}) }
  ],
  openings: [door('d', 'm', 2)]
})

describe('a floor drawn alone left by its stairs', () => {
  it('is not said to have no door to the outside', () => {
    const report = checkPlanSanity(deck(true))
    expect(report.findings.map((f) => f.code)).toEqual([])
    expect(report.notChecked.map((n) => [n.reason, n.message])).toEqual([
      ['way_out_not_drawn', 'The way out of "Ground floor" was not checked: it goes on by its stairs to floors that are not drawn']
    ])
  })

  it('is still said to have none when it has no stair room', () => {
    expect(checkPlanSanity(deck(false)).findings.map((f) => f.code)).toContain('no_exit')
  })
})

describe('vessel', () => {
  it('is a kind of building, and ship is read as it', () => {
    expect(BuildingTypeSchema.parse('vessel')).toBe('vessel')
    expect(readBuilding('Ship')).toBe('vessel')
  })
})
