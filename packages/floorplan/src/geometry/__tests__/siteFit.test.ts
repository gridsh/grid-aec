/**
 * ARE-131: a pool or an outbuilding test-fitted on the plot. A 60 × 110 ft lot (18.29 × 33.53 m)
 * from 0,0 with the street to the south, and a house whose outside faces run from 3,7.6 to
 * 15,22.6, so the back garden is 10.93 m deep.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms/compile'
import { safeParseFloorPlan } from '../../types/floorplan'
import { siteFit } from '../siteFit'

const HOUSE = ['walls outside 0.3 inside 0.1 height 2.7', 'room living "Living" living 11.4 x 14.4 at 3.3,7.9', 'door front in living south, centred, 0.9 wide, opens in', 'plot 18.29 x 33.53 at 0,0', 'street south']
const planOf = (...lines: string[]) => {
  const result = compileRoomsText([...HOUSE, ...lines].join('\n'))
  expect(result.problems).toEqual([])
  return safeParseFloorPlan(result.plan)!
}
const POOL = { width: 4.27, length: 8.53 }
const edge = (fit: ReturnType<typeof siteFit>, n: number) => fit.place!.edges.find((e) => e.edge.edge === n)!

describe('a pool test-fitted on the plot', () => {
  it('fits behind the house, as far from the street as the set-backs let it, at least each set-back from its edge', () => {
    const fit = siteFit(planOf('setback all 1.5'), { ...POOL, fromHouse: 3 })
    expect(fit.how).toBe('searched')
    expect(fit.fits).toBe(true)
    expect(fit.streets).toBe(true)
    const place = fit.place!
    expect(place.centre.y).toBeGreaterThan(22.6)
    // At the back: as near the rear set-back as the places tried come.
    expect(edge(fit, 3).distance).toBeGreaterThanOrEqual(1.5 - 0.005)
    expect(edge(fit, 3).distance).toBeLessThan(1.5 + 0.25)
    for (const e of place.edges) expect(e.short).toBeNull()
    expect(place.buildings).toHaveLength(1)
    expect(place.buildings[0]!.distance).toBeGreaterThanOrEqual(3 - 0.005)
    expect(place.spare).toBeGreaterThanOrEqual(-0.005)
    expect(place.measured).toBe('edge')
  })

  it('is measured from its screen cage when it has a deck and a cage, each layer its own size', () => {
    const fit = siteFit(planOf('setback all 1.5'), { ...POOL, deck: 1.22, cage: 0.3, fromHouse: 1 })
    const place = fit.place!
    expect(place.layers.map((l) => l.name)).toEqual(['edge', 'deck', 'cage'])
    expect(place.layers[1]!.width).toBeCloseTo(4.27 + 2.44, 6)
    expect(place.layers[2]!.length).toBeCloseTo(8.53 + 2.44 + 0.6, 6)
    expect(place.measured).toBe('cage')
    expect(fit.fits).toBe(true)
    // Measured from the water's edge instead, it stands farther from every edge.
    const water = siteFit(planOf('setback all 1.5'), { ...POOL, deck: 1.22, cage: 0.3, fromHouse: 1, measureFrom: 'edge', at: place.centre, turn: place.turn! })
    expect(edge(water, 3).distance).toBeCloseTo(edge(fit, 3).distance + 1.52, 6)
  })

  it('placed by hand inside a set-back, is short of it by the figure', () => {
    // Its back edge 0.5 m from the rear boundary, against a 1.5 m set-back.
    const fit = siteFit(planOf('setback all 1.5'), { ...POOL, at: { x: 9, y: 33.53 - 0.5 - 2.135 }, turn: 0 })
    expect(fit.how).toBe('given')
    expect(fit.fits).toBe(false)
    expect(edge(fit, 3).distance).toBeCloseTo(0.5, 6)
    expect(edge(fit, 3).short).toBeCloseTo(1, 6)
    expect(edge(fit, 3).setback).toBe(1.5)
  })

  it('reaching past the boundary is said by how far, and never fits', () => {
    const fit = siteFit(planOf(), { ...POOL, at: { x: 9, y: 33.53 }, turn: 0 })
    expect(fit.fits).toBe(false)
    expect(edge(fit, 3).past).toBeCloseTo(2.135, 6)
  })

  it('on a plot too small for it with the figures, gives no fit and the place it comes nearest', () => {
    const fit = siteFit(planOf('setback all 1.5'), { ...POOL, fromHouse: 8 })
    expect(fit.fits).toBe(false)
    expect(fit.place).not.toBeNull()
    expect(fit.place!.spare).toBeLessThan(0)
    expect(fit.tried).toBeGreaterThan(100)
  })

  it('standing over the house is never a fit', () => {
    const fit = siteFit(planOf(), { ...POOL, at: { x: 9, y: 15 }, turn: 0 })
    expect(fit.fits).toBe(false)
    expect(fit.place!.buildings[0]!.over).toBe(true)
  })

  it('measures a pool the site already holds where it stands, and stands no other thing over it', () => {
    const plan = planOf('setback all 1.5', 'site pool p1 5,26 13.53,26 13.53,30.27 5,30.27')
    const drawn = plan.site!.things!.find((t) => t.id === 'p1')!
    const fit = siteFit(plan, { outline: drawn.points!.map(([x, y]) => ({ x, y })), own: 'p1' })
    expect(fit.how).toBe('drawn')
    expect(fit.fits).toBe(true)
    expect(edge(fit, 3).distance).toBeCloseTo(33.53 - 30.27, 6)
    expect(fit.place!.buildings[0]!.distance).toBeCloseTo(26 - 22.6, 6)
    // A new pool is not put over the one drawn.
    const second = siteFit(plan, { ...POOL, at: { x: 9, y: 28 }, turn: 0 })
    expect(second.place!.over).toEqual(['p1'])
    expect(second.fits).toBe(false)
  })

  it('says why nothing is measured with no boundary', () => {
    const plan = safeParseFloorPlan(compileRoomsText(HOUSE.slice(0, 3).join('\n')).plan)!
    const fit = siteFit(plan, POOL)
    expect(fit.problem).toBe('no-boundary')
    expect(fit.place).toBeNull()
  })
})
