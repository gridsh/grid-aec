/**
 * SHT-45: the stacking diagram: every floor a band at its level and floor-to-floor height, its
 * parts by kind of building, zone or use, its keys or units, and the lift banks beside it.
 */
import { describe, expect, it } from 'vitest'
import { stackTower } from '../../test-support/stackTower'
import { parseFloorPlan } from '../../types/floorplan'
import { stackDiagram } from '../stackDiagram'

describe('SHT-45 the stacking diagram', () => {
  const tower = stackTower()

  it('draws every floor as a band at its level, as tall as its floor-to-floor, the lowest first', () => {
    const stack = stackDiagram(tower)
    expect(stack.columns).toHaveLength(1)
    const bands = stack.columns[0]!.bands
    expect(bands.map((b) => b.floor)).toEqual(['b1', 'gf', 'h1', 'h2', 'h3', 'f1', 'f2'])
    const ground = bands.find((b) => b.floor === 'gf')!
    expect(ground.bottom).toBeCloseTo(0, 6)
    // 3 m clear on a 0.25 m slab: the next floor stands 3.25 m up.
    expect(ground.top).toBeCloseTo(3.25, 6)
    expect(bands[0]!.bottom).toBeLessThan(0)
    // The top floor is as tall as its clear height.
    const top = bands.at(-1)!
    expect(top.top - top.bottom).toBeCloseTo(3, 6)
    expect(stack.bottom).toBe(bands[0]!.bottom)
    expect(stack.top).toBe(top.top)
    for (const band of bands) expect(band.area).toBeGreaterThan(0)
  })

  it('colours by the kind of building each floor is, one part a band', () => {
    const stack = stackDiagram(tower, 'kind')
    const bands = stack.columns[0]!.bands
    expect(bands.map((b) => b.parts.map((p) => p.key))).toEqual([['parking'], ['shop'], ['hotel'], ['hotel'], ['hotel'], ['flats'], ['flats']])
    expect(stack.keys).toEqual(expect.arrayContaining(['parking', 'shop', 'hotel', 'flats']))
    // The largest in all first: three hotel floors.
    expect(stack.keys[0]).toBe('hotel')
  })

  it('colours by use, each part its rooms\' net area, the largest first', () => {
    const stack = stackDiagram(tower, 'use')
    const ground = stack.columns[0]!.bands.find((b) => b.floor === 'gf')!
    expect(ground.parts[0]).toEqual({ key: 'retail', area: expect.closeTo(122.4, 3) })
    expect(ground.parts.map((p) => p.key)).toEqual(['retail', 'corridor', 'lift'])
  })

  it('colours by zone: a room\'s zone fact, else its floor\'s, else not said', () => {
    const stack = stackDiagram(tower, 'zone')
    const bands = stack.columns[0]!.bands
    const flats = bands.find((b) => b.floor === 'f1')!
    expect(flats.parts.map((p) => p.key)).toEqual(['Residential', ''])
    // The ground floor states its zone ("Zone", any capitals): every room on it takes it.
    expect(bands.find((b) => b.floor === 'gf')!.parts.map((p) => p.key)).toEqual(['Retail'])
    expect(bands.find((b) => b.floor === 'h1')!.parts.map((p) => p.key)).toEqual([''])
    expect(stack.keys.at(-1)).toBe('')
  })

  it('counts keys on a hotel floor and units on the others', () => {
    const stack = stackDiagram(tower)
    const bands = new Map(stack.columns[0]!.bands.map((b) => [b.floor, b] as const))
    expect(bands.get('h1')!.count).toEqual({ what: 'keys', n: 4 })
    expect(bands.get('f2')!.count).toEqual({ what: 'units', n: 2 })
    expect(bands.get('gf')!.count).toBeNull()
    expect(stack.totals.keys).toBe(12)
    expect(stack.totals.units).toBe(4)
  })

  it('groups the lift shafts into banks by the floors they serve', () => {
    const stack = stackDiagram(tower)
    expect(stack.banks).toHaveLength(2)
    const [all, hotel] = stack.banks
    expect(all!.lifts).toBe(2)
    expect(all!.floors).toEqual(['b1', 'gf', 'h1', 'h2', 'h3', 'f1', 'f2'])
    expect(all!.bottom).toBe(stack.bottom)
    expect(all!.top).toBe(stack.top)
    expect(hotel!.lifts).toBe(1)
    expect(hotel!.floors).toEqual(['gf', 'h1', 'h2', 'h3'])
  })

  it('draws a stack for each building the plan lists, side by side', () => {
    const plan = parseFloorPlan({ ...tower, buildings: [{ id: 'podium', name: 'Podium', floors: ['b1', 'gf'] }, { id: 'tower', name: 'Tower', floors: ['h1', 'h2', 'h3', 'f1', 'f2'] }] })
    const stack = stackDiagram(plan)
    expect(stack.columns.map((c) => c.name)).toEqual(['Podium', 'Tower'])
    expect(stack.columns[1]!.bands[0]!.floor).toBe('h1')
    // Each shaft is drawn in each building's column, for that building's own floors.
    expect(stack.banks.map((bank) => [bank.building, bank.lifts, bank.floors.length])).toEqual(
      expect.arrayContaining([['podium', 2, 2], ['podium', 1, 1], ['tower', 2, 5], ['tower', 1, 3]])
    )
    expect(stack.banks).toHaveLength(4)
  })

  it('draws a floor of massing, an outline with no walls, with its kind and no use', () => {
    const plan = parseFloorPlan({ version: '1', walls: [], openings: [], rooms: [], floors: [{ id: 'm1', name: 'Massing', level: 0, building: 'office', outline: [[0, 0], [30, 0], [30, 20], [0, 20]] }] })
    const byKind = stackDiagram(plan, 'kind').columns[0]!.bands[0]!
    expect(byKind.massing).toBe(true)
    expect(byKind.area).toBeCloseTo(600, 0)
    expect(byKind.parts).toEqual([{ key: 'office', area: expect.closeTo(600, 0) }])
    expect(stackDiagram(plan, 'use').columns[0]!.bands[0]!.parts).toEqual([])
  })

  it('gives no column for a plan with nothing drawn', () => {
    const stack = stackDiagram(parseFloorPlan({ version: '1', walls: [], openings: [], rooms: [] }))
    expect(stack.columns).toEqual([])
    expect(stack.totals.area).toBeNull()
  })
})
