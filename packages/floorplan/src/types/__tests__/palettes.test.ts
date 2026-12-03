import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../floorplan'

/** VEW-139 (C38): the plan's own colours for a field. */

const palette = { field: 'availability', colours: { available: '#2e9e4f', Sold: '#D93A3A' } }

describe("a plan's palettes", () => {
  it('reads a palette as the file holds it', () => {
    expect(parseFloorPlan({ walls: [], palettes: [palette] }).palettes).toEqual([palette])
  })

  it('reads a plan with none as before', () => {
    expect(parseFloorPlan({ walls: [] }).palettes).toBeUndefined()
  })

  it('reads a list it cannot read as unstated, never refusing the plan', () => {
    for (const palettes of [
      [{ field: 'availability', colours: { sold: 'red' } }],
      [{ field: 'availability', colours: {} }],
      [palette, { ...palette, field: 'Availability' }],
      'availability',
    ]) {
      expect(parseFloorPlan({ walls: [], palettes }).palettes).toBeUndefined()
    }
  })
})
