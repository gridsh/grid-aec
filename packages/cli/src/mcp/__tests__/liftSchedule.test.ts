/**
 * LVL-55: the lifts' zoning table through grid_schedule of=lifts, and the check reading a shaft
 * that passes a floor as no room without a door.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { liftTower } from '@ongrid/floorplan/test-support/liftTower'
import { bench, type Bench, type Reply } from './replay/harness'

let b: Bench
type Rec = Record<string, unknown>
const EMPTY = { version: '1', units: 'm', floors: [{ id: 'ground', name: 'Ground', level: 0 }], walls: [], rooms: [], openings: [] }

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(() => {
  b = bench({ 'tower.json': liftTower(), 'empty.json': EMPTY })
})
afterAll(() => b.close())

describe('grid_schedule of=lifts (LVL-55)', () => {
  it('gives each car its stops, the floors it passes, its travel, the bank and the floors no passenger lift reaches', async () => {
    const reply = await ok('grid_schedule', { plan: 'tower.json', of: 'lifts' })
    expect(reply.text).toContain('Lift cars: 3, in 1 bank(s).')
    expect(reply.text).toMatch(/1\. "Lift A" \("g-car-a"\), bank 1, a passenger lift: stops at "Ground", "Level 5"; travel \d+\.\d+ m from "Ground" to "Level 5"\./)
    expect(reply.text).toContain('   Passes without stopping: "Level 1", "Level 2", "Level 3", "Level 4".')
    expect(reply.text).toContain('Bank 1 ("g-car-a", "g-car-b", "g-car-c"): stops at "Ground", "Level 3", "Level 4", "Level 5"; opens onto "g-lobby" (Ground)')
    expect(reply.text).toContain('   "Level 3": stops "g-car-c"; passes "g-car-a", "g-car-b"')
    expect(reply.text).toContain('   "Level 1": stops none; passes "g-car-a", "g-car-b", "g-car-c"')
    expect(reply.text).toContain('No passenger lift stops at: "Level 1", "Level 2".')
    const data = reply.data as { cars: Rec[]; banks: Rec[]; floors: Rec[]; notReached: string[] }
    expect(data.cars.map((c) => [c['id'], (c['stops'] as Rec[]).map((s) => s['floor'])])).toEqual([
      ['g-car-a', ['g', 'l5']],
      ['g-car-b', ['g', 'l5']],
      ['g-car-c', ['g', 'l3', 'l4', 'l5']],
    ])
    expect(data.notReached).toEqual(['l1', 'l2'])
  })

  it('writes the zoning table as CSV, one row per floor and one column per car', async () => {
    const reply = await ok('grid_schedule', { plan: 'tower.json', of: 'lifts', format: 'csv' })
    expect(reply.text).toMatch(/^floor,g-car-a,g-car-b,g-car-c,passenger lift stops\nGround,stop,stop,stop,yes\nLevel 1,passes,passes,passes,no\nLevel 2,passes,passes,passes,no\nLevel 3,passes,passes,stop,yes\n/)
  })

  it('gives one floor', async () => {
    const reply = await ok('grid_schedule', { plan: 'tower.json', of: 'lifts', floor: 'l2' })
    const data = reply.data as { floors: Rec[]; notReached: string[] }
    expect(data.floors.map((f) => f['floor'])).toEqual(['l2'])
    expect(data.notReached).toEqual(['l2'])
  })

  it('says a plan with no lift draws none', async () => {
    const reply = await ok('grid_schedule', { plan: 'empty.json', of: 'lifts' })
    expect(reply.text).toContain('The plan draws no lift: no room is used as a lift.')
  })

  it('leaves the floors a shaft passes out of the check', async () => {
    const reply = await ok('grid_check', { plan: 'tower.json', full: true })
    expect(reply.text).not.toMatch(/"Lift [ABC]" has no door/)
  })
})
