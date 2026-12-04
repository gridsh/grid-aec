/** ARE-130: the building and the site's things against the site's water. */
import { describe, expect, it } from 'vitest'
import type { MultiPolygon } from 'polygon-clipping'
import type { FloorPlan } from '../../types/floorplan'
import { waterPlacing } from '../waterPlacing'

const plan = (site: Record<string, unknown>): Pick<FloorPlan, 'site'> => ({ site }) as unknown as Pick<FloorPlan, 'site'>
const lake = { id: 'lake', level: 0, points: [[0, 0], [10, 0], [10, 10], [0, 10]] }
const house: MultiPolygon = [[[[8, 8], [14, 8], [14, 14], [8, 14], [8, 8]]]]

describe('where the building and the site things stand against the water (ARE-130)', () => {
  it('gives the footprint inside the shoreline, and nothing with no water or a clear building', () => {
    expect(waterPlacing(plan({ water: [lake] }), house)).toEqual([expect.objectContaining({ what: 'building', water: 'lake', area: 4 })])
    expect(waterPlacing(plan({}), house)).toEqual([])
    expect(waterPlacing(plan({ water: [lake] }), [[[[20, 20], [24, 20], [24, 24], [20, 24], [20, 20]]]])).toEqual([])
    expect(waterPlacing(plan({ water: [lake] }), null)).toEqual([])
  })

  it('gives a deck over the water with its piles, and leaves out a kind that is not ground', () => {
    const deck = { id: 'd', kind: 'deck', points: [[8, 2], [12, 2], [12, 4], [8, 4]] }
    const found = waterPlacing(plan({ water: [lake], things: [deck, { ...deck, id: 'p', piles: true }, { id: 't', kind: 'tree', at: [5, 5], canopy: 4 }] }), null)
    expect(found.map((p) => [p.id, p.area, p.piles])).toEqual([['d', 4, false], ['p', 4, true]])
  })
})
