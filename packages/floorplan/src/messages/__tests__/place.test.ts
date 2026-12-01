import { describe, expect, it } from 'vitest'
import { planFloors } from '../../geometry/floors'
import type { FloorPlan } from '../../types/floorplan'
import { METRIC_SIZES, US_SIZES, placeFloorName, placeOf } from '../place'

/**
 * MSG-44: the plan's place, and the sizes, words and currency Grid fills in from it: the United
 * States' (by its country, or a plan in feet that names none) or Grid's metric default.
 */
describe("the plan's place (MSG-44)", () => {
  it('is the country the plan names, by its name or its code', () => {
    expect(placeOf({ site: { country: 'United States' } })).toMatchObject({ convention: 'us', from: 'country', country: 'US', currency: 'USD' })
    expect(placeOf({ site: { country: 'DE' } })).toMatchObject({ convention: 'metric', from: 'country', country: 'DE', currency: 'EUR' })
    expect(placeOf({ site: { country: 'Mexico' } }).currency).toBe('MXN')
    expect(placeOf({ site: { country: 'Japan' } }).currency).toBe('JPY')
  })

  it('reads a plan in feet that names no country as the United States', () => {
    expect(placeOf({ display: { length: 'ft-in' } })).toMatchObject({ convention: 'us', from: 'feet', country: null, currency: 'USD' })
    expect(placeOf({ display: { length: 'm', area: 'ft2' } }).convention).toBe('us')
  })

  it('keeps the country over the feet: a plan in Canada in feet keeps metric sizes and its own currency', () => {
    expect(placeOf({ display: { length: 'ft-in' }, site: { country: 'CA' } })).toMatchObject({ convention: 'metric', currency: 'CAD' })
  })

  it('is Grid\'s metric default, with no currency, for a plan that states neither', () => {
    expect(placeOf({})).toMatchObject({ convention: 'metric', from: 'none', country: null, currency: null, sizes: METRIC_SIZES })
    expect(placeOf({ site: { country: 'not a place' } }).from).toBe('none')
  })

  it('sizes a door, a window and the walls in the United States in whole inches', () => {
    const inches = (metres: number): number => Math.round((metres / 0.0254) * 1000) / 1000
    expect(inches(US_SIZES.door.width)).toBe(36)
    expect(inches(US_SIZES.door.height)).toBe(80)
    expect(inches(US_SIZES.innerDoor.width)).toBe(32)
    expect([US_SIZES.window.width, US_SIZES.window.height, US_SIZES.window.sill].map(inches)).toEqual([48, 48, 36])
    expect([US_SIZES.walls.outside, US_SIZES.walls.inside].map(inches)).toEqual([6.5, 4.5])
    expect(METRIC_SIZES).toEqual({ door: { width: 0.9, height: 2.1 }, innerDoor: { width: 0.8 }, window: { width: 1.2, height: 1.2, sill: 0.9 }, walls: { outside: 0.3, inside: 0.1 } })
  })

  it('words the skirting and the floors by the place', () => {
    const us = placeOf({ site: { country: 'US' } })
    const uk = placeOf({ site: { country: 'GB' } })
    expect(us.words).toEqual({ groundFloor: 'First floor', skirting: 'baseboard' })
    expect(uk.words).toEqual({ groundFloor: 'Ground floor', skirting: 'skirting' })
    expect([0, 1, 2].map((level) => placeFloorName(us, level))).toEqual(['First floor', 'Floor 2', 'Floor 3'])
    expect([0, 1, 2].map((level) => placeFloorName(uk, level))).toEqual(['Ground floor', 'Floor 1', 'Floor 2'])
  })

  it("names a plan's unlisted floor by its place in English, and in the plan's language otherwise", () => {
    const plan = (extra: Partial<FloorPlan>): FloorPlan => ({ version: '1', units: 'm', walls: [], rooms: [], openings: [], ...extra }) as FloorPlan
    expect(planFloors(plan({ display: { length: 'ft-in' } }))[0]?.name).toBe('First floor')
    expect(planFloors(plan({ site: { country: 'US' } } as Partial<FloorPlan>))[0]?.name).toBe('First floor')
    expect(planFloors(plan({}))[0]?.name).toBe('Ground floor')
    expect(planFloors(plan({ display: { length: 'ft-in', language: 'de' } }))[0]?.name).toBe('Erdgeschoss')
  })
})
