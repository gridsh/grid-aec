import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { optionRow } from '../compare'
import { surveyPlan } from '../survey'

/** CMD-126: options that differ only in where their dock doors stand are no longer the same row. */
const text = `plan "Dock"
walls outside 0.3 inside 0.1 height 6
room hall "Hall" storage 12 x 8 at 0,0
door side in hall west, 1 from south, 1 wide, opens out, hinged south
window w1 in hall east, 1 from south, 1.2 wide
window w2 in hall east, 4 from south, 1.2 wide
`

function dock(side: 'south' | 'north', extra: Partial<FloorPlan> = {}): FloorPlan {
  const result = compileRoomsText(`${text}door dock1 in hall ${side}, 3 from west, 3 wide, opens out, hinged west\ndoor dock2 in hall ${side}, 7 from west, 3 wide, opens out, hinged west\n`)
  expect(result.problems).toEqual([])
  const plan = parseFloorPlan(result.plan)
  return { ...plan, openings: plan.openings.map((o) => (o.id.startsWith('dock') ? { ...o, kind: 'roller' as const } : o)), ...extra }
}

const row = (plan: FloorPlan) => optionRow('A', surveyPlan(plan))

describe('grid_compare parts', () => {
  it('counts openings by kind and by side, so docks on another side differ', () => {
    const south = row(dock('south'))
    const north = row(dock('north'))
    expect(south.openings.byKind).toEqual({ roller: 2, door: 1, window: 2 })
    expect(south.openings.bySide['south']).toEqual({ roller: 2 })
    expect(north.openings.bySide['north']).toEqual({ roller: 2 })
    expect(north.openings.bySide['east']).toEqual({ window: 2 })
    expect(south.openings.bySide).not.toEqual(north.openings.bySide)
  })

  it('counts bays and columns', () => {
    const plan = dock('south')
    const floor = plan.floors?.[0]?.id
    const withParts = {
      ...plan,
      columns: [{ id: 'c1', shape: 'square', width: 0.3, depth: 0.3, at: [3, 3] }],
      bays: [{ id: 'b1', at: [1, 1], width: 2.5, length: 5, turn: 0 }, { id: 'b2', at: [4, 1], width: 2.5, length: 5, turn: 0 }],
    } as unknown as FloorPlan
    const counted = row(withParts)
    expect(floor === undefined || typeof floor === 'string').toBe(true)
    expect(counted.columns).toBe(1)
    expect(counted.bays).toBe(2)
    expect(row(plan)).toMatchObject({ columns: 0, bays: 0 })
  })

  it('leaves bedrooms out of a plan that is no home', () => {
    expect(row(dock('south')).bedrooms).toBeUndefined()
    const home = compileRoomsText('plan "Home"\nwalls outside 0.2 inside 0.1 height 2.7\nroom bed "Bedroom" bedroom 4 x 4 at 0,0\n')
    expect(row(parseFloorPlan(home.plan)).bedrooms).toBe(1)
  })
})
