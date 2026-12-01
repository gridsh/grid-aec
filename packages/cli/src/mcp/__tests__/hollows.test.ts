/**
 * CNT-69: a pool set into a pool hall's floor through `grid_add_item`, and what the reading tools
 * say of it: its room's net area less the pool, its slab open over it, and its water's area and
 * volume in `grid_takeoff`.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HALL = ['walls outside 0.3 inside 0.1 height 4', 'room h "Pool hall" sport 12 x 8 at 0,0']

let b: Bench
type Rec = Record<string, unknown>
const itemIn = (name: string, id: string): Rec => ((JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Rec)['items'] as Rec[]).find((i) => i['id'] === id)!
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(tool: string, args: Record<string, unknown>): Promise<string> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'hall.json', rooms: HALL.join('\n') })
  await ok('grid_add_item', { plan: 'hall.json', name: 'pool', id: 'pool', x: 6, y: 4, width: 8, depth: 3, hollow: 1.4, water: 1.3, out: 'pool.json' })
})
afterAll(() => b.close())

describe('a pool set into a room through the tools (CNT-69)', () => {
  it('places it with its hollow and finds it fits', async () => {
    expect(itemIn('pool.json', 'pool')).toMatchObject({ library: 'pool', size: [8, 3], hollow: { depth: 1.4, water: 1.3 } })
    const check = await ok('grid_check', { plan: 'pool.json' })
    expect(check.text).not.toContain('item/hollow')
  })

  it('takes it off the room\'s net area and says so', async () => {
    const before = (await ok('grid_areas', { plan: 'hall.json' })).data as { floors: { net: number }[] }
    const after = await ok('grid_areas', { plan: 'pool.json' })
    const data = after.data as { floors: { net: number; hollows?: number }[] }
    expect(before.floors[0]!.net - data.floors[0]!.net).toBeCloseTo(24, 2)
    expect(data.floors[0]!.hollows).toBeCloseTo(24, 2)
    expect(after.text).toContain('pool, tank or pit')
  })

  it('gives its water area, depth and volume in the take-off, and the slab open over it', async () => {
    const reply = await ok('grid_takeoff', { plan: 'pool.json' })
    const hollows = (reply.data as { hollows: Rec[] }).hollows
    expect(hollows).toHaveLength(1)
    expect(hollows[0]).toMatchObject({ id: 'pool', kind: 'pool', room: 'h', depth: 1.4, water: 1.3, coping: 0 })
    expect(hollows[0]!['area']).toBeCloseTo(24, 6)
    expect(hollows[0]!['volume']).toBeCloseTo(31.2, 6)
    expect(hollows[0]!['lining']).toBeCloseTo(24 + 22 * 1.4, 6)
    expect(reply.text).toContain('Pools, tanks and pits: "Pool": 24.00 m² of water 1.30 m deep, 31.20 m³')
    expect(reply.text).toContain('open over a pool, tank or pit (24.00 m²)')
    const room = (reply.data as { rooms: { id: string; floorArea: number }[] }).rooms.find((r) => r.id === 'h')!
    expect(room.floorArea).toBeCloseTo(96 - 24, 2)
  })

  it('refuses a pool with no hollow, and water or coping with none', async () => {
    expect(await refused('grid_add_item', { plan: 'hall.json', name: 'pool', x: 6, y: 4 })).toMatch(/give hollow, its depth/)
    expect(await refused('grid_add_item', { plan: 'hall.json', name: 'tank', x: 6, y: 4, water: 1 })).toMatch(/give hollow, its depth, too/)
  })

  it('sets a tank into the floor with a raised coping', async () => {
    await ok('grid_add_item', { plan: 'hall.json', name: 'tank', id: 'cistern', x: 2, y: 2, width: 1.5, depth: 1.5, hollow: 2, water: 1.5, coping: 0.3, out: 'tank.json' })
    expect(itemIn('tank.json', 'cistern')).toMatchObject({ library: 'tank', hollow: { depth: 2, water: 1.5, coping: 0.3 } })
  })
})
