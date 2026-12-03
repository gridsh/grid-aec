/**
 * ARE-131, as an agent meets it: "does a 14 x 28 ft pool fit on this 60 x 110 ft lot?" in one
 * call. The house's outside faces run from 3,7.6 to 15,22.6 on an 18.29 × 33.53 m lot from 0,0
 * with the street to the south; the plot's set-back is 1.5 m from every edge.
 */
import { readFileSync } from 'fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'room living "Living" living 11.4 x 14.4 at 3.3,7.9',
  'door front in living south, centred, 0.9 wide, opens in',
  'plot 18.29 x 33.53 at 0,0',
  'street south',
  'setback all 1.5',
]

let b: Bench
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

interface FitData { fits: boolean; how: string; centre: [number, number]; turn: number | null; points: [number, number][]; edges: { edge: number; distance: number; setback: number | null; short: number | null }[]; buildings: { distance: number; asked: number | null; short: number | null; over: boolean }[]; setbacksFrom: string; measuredFrom: string; over: string[] }

beforeAll(async () => {
  b = bench({ 'bare.json': { version: '1', walls: [], openings: [], rooms: [] } })
  await ok('grid_write_rooms', { plan: 'lot.json', rooms: HOUSE.join('\n') })
})
afterAll(() => b.close())

describe('grid_fit_on_site (ARE-131)', () => {
  it('fits a 14 x 28 ft pool behind the house, with every distance against the person\'s figures, and leaves the plan as it was', async () => {
    const before = readFileSync(`${b.folder}/lot.json`, 'utf8')
    const reply = await ok('grid_fit_on_site', { plan: 'lot.json', what: 'pool', width: '14ft', length: '28ft', from_house: '10ft' })
    const data = reply.data as unknown as FitData
    expect(data.fits).toBe(true)
    expect(data.how).toBe('searched')
    expect(data.centre[1]).toBeGreaterThan(22.6)
    expect(data.edges).toHaveLength(4)
    for (const e of data.edges) {
      expect(e.setback).toBe(1.5)
      expect(e.short).toBeNull()
    }
    expect(data.buildings[0]!.distance).toBeGreaterThanOrEqual(3.048 - 0.005)
    expect(data.setbacksFrom).toBe('plot')
    expect(data.points).toHaveLength(4)
    expect(reply.text).toContain('It fits. Of ')
    expect(reply.text).toContain('as far from the street as your figures let it')
    expect(reply.text).toMatch(/your set-back 1\.50 m, met/)
    expect(reply.text).toContain('The set-backs are the plot\'s, as set for the building')
    expect(reply.text).toContain('never says a thing is allowed')
    expect(readFileSync(`${b.folder}/lot.json`, 'utf8')).toBe(before)
  })

  it('takes the person\'s own set-backs for it, a deck and a screen cage, and says what falls short', async () => {
    const reply = await ok('grid_fit_on_site', { plan: 'lot.json', width: 4.27, length: 8.53, deck: 1.22, cage: 0.3, setbacks: ['all 3'], at: '9,29', turn: 0 })
    const data = reply.data as unknown as FitData
    expect(data.how).toBe('given')
    expect(data.measuredFrom).toBe('cage')
    expect(data.setbacksFrom).toBe('own')
    expect(data.fits).toBe(false)
    const north = data.edges.find((e) => e.edge === 3)!
    expect(north.setback).toBe(3)
    // The cage is 4.27 + 2 × 1.22 + 2 × 0.3 = 7.31 m across, its length along the drawing's east.
    expect(north.distance).toBeCloseTo(33.53 - 29 - 7.31 / 2, 3)
    expect(north.short).toBeCloseTo(3 - north.distance, 3)
    expect(reply.text).toContain('It does not fit where it is asked to stand')
    expect(reply.text).toMatch(/your set-back 3\.00 m, short by/)
    expect(reply.text).toContain('a deck 1.22 m wide all round')
  })

  it('measures a pool already drawn by hand against the set-backs, where it stands', async () => {
    await ok('grid_change_site', { plan: 'lot.json', action: 'add', kind: 'pool', id: 'p1', points: ['5,32.5', '13.5,32.5', '13.5,28', '5,28'], out: 'drawn.json' })
    const reply = await ok('grid_fit_on_site', { plan: 'drawn.json', thing: 'p1' })
    const data = reply.data as unknown as FitData
    expect(data.how).toBe('drawn')
    expect(data.fits).toBe(false)
    expect(data.edges.find((e) => e.edge === 3)!.short).toBeCloseTo(0.47, 3)
    expect(reply.text).toContain('As drawn, it does not meet your figures')
  })

  it('refuses a plot with no boundary, and a size with a thing', async () => {
    const bare = await b.call('grid_fit_on_site', { plan: 'bare.json', width: 4, length: 8 })
    expect(bare.isError).toBe(true)
    expect(bare.text).toContain('the site states no boundary')
    const both = await b.call('grid_fit_on_site', { plan: 'lot.json', thing: 'p1', width: 4 })
    expect(both.isError).toBe(true)
    expect(both.text).toContain('give it alone, not with width')
  })
})
