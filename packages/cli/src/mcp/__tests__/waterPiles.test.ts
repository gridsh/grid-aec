/**
 * ARE-130: a building in water, and a deck that stands on piles over it, through the tools. The
 * house is 9 x 10 m to its outside faces, from 0,0 to 9,10.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOUSE = ['walls outside 0.3 inside 0.1 height 2.7', 'room living "Living" living 8.4 x 9.4 at 0.3,0.3', 'door front in living south, centred, 0.9 wide, opens in']

let b: Bench
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'house.json', rooms: HOUSE.join('\n') })
})
afterAll(() => b.close())

describe('water and piles (ARE-130)', () => {
  it('notes a house in a lake, and a deck over water until it says it stands on piles', async () => {
    await ok('grid_change_site', { plan: 'house.json', action: 'add', kind: 'water', id: 'lake', points: ['2,2', '6,2', '6,6', '2,6'], level: -0.3, out: 'lake.json' })
    await ok('grid_change_site', { plan: 'lake.json', action: 'add', kind: 'water', id: 'cove', points: ['10,2', '14,2', '14,6', '10,6'], level: -0.3, out: 'both.json' })
    await ok('grid_change_site', { plan: 'both.json', action: 'add', kind: 'deck', id: 'jetty-deck', points: ['9.5,3', '12,3', '12,5', '9.5,5'], out: 'bare.json' })
    const check = await ok('grid_check', { plan: 'bare.json', full: true })
    expect(check.text).toContain('The building stands in the site\'s water: 16.00 m² of the footprint inside the shoreline of "lake"')
    expect(check.text).toContain('reaches over the site\'s water: 4.00 m² of it inside the shoreline of "cove"')

    const piled = await ok('grid_change_site', { plan: 'bare.json', action: 'resize', id: 'jetty-deck', piles: true, out: 'piled.json' })
    expect(piled.text).toContain('on piles')
    const after = await ok('grid_check', { plan: 'piled.json', full: true })
    expect(after.text).not.toContain('reaches over the site\'s water')
    expect(after.text).toContain('stands in the site\'s water')

    const measured = await ok('grid_measure', { plan: 'piled.json', what: 'site' })
    expect(measured.text).toContain('stands on piles over the water')
    expect((measured.data?.['answer'] as Record<string, unknown>)['waterPlacing']).toEqual([
      { what: 'building', water: 'lake', area: 16 },
      { what: 'thing', water: 'cove', id: 'jetty-deck', kind: 'deck', piles: true, area: 4 },
    ])
  })

  it('refuses piles on a tree', async () => {
    const reply = await b.call('grid_change_site', { plan: 'house.json', action: 'add', kind: 'tree', at: '12,2', piles: true })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('piles')
  })
})
