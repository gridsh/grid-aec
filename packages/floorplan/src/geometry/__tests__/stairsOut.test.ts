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

describe('CMD-137: a floor among others, and the name of a vessel\'s floor', () => {
  const upper = (id: string, floor: string) => ({
    ...room(id, 'Hall', ['s', 'm', 'n', 'w']),
    floor
  })

  it('names a vessel\'s one floor a deck, not the ground floor', () => {
    const report = checkPlanSanity({ ...deck(true), building: 'vessel' })
    expect(report.notChecked.map((n) => n.message)).toEqual(['The way out of "Deck" was not checked: it goes on by its stairs to floors that are not drawn'])
  })

  it('keeps the plan\'s own floor name', () => {
    const plan: FloorPlan = { ...deck(true), building: 'vessel', floors: [{ id: 'ground', name: 'Lower deck', level: 0 }] }
    expect(checkPlanSanity(plan).notChecked.map((n) => n.message)).toEqual(['The way out of "Lower deck" was not checked: it goes on by its stairs to floors that are not drawn'])
  })

  it('reads a floor whose neighbours are not drawn the same way', () => {
    const plan: FloorPlan = {
      ...deck(true),
      floors: [
        { id: 'ground', name: 'Ground floor', level: 0 },
        { id: 'f1', name: 'First floor', level: 1 },
        { id: 'f2', name: 'Second floor', level: 2 }
      ]
    }
    expect(checkPlanSanity(plan).findings.map((f) => f.code)).toEqual([])
  })

  it('still says a stair joins nothing when the floor above is drawn', () => {
    const plan: FloorPlan = {
      ...deck(true),
      floors: [
        { id: 'ground', name: 'Ground floor', level: 0 },
        { id: 'f1', name: 'First floor', level: 1 }
      ],
      rooms: [...deck(true).rooms, upper('hall1', 'f1')]
    }
    expect(checkPlanSanity(plan).findings.map((f) => f.code)).toContain('no_stair')
  })
})
