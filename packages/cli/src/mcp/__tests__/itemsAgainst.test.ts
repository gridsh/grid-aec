/**
 * WRT-124: an item put against a wall or in a corner through the tools lies on the wall's inside
 * face, keeps its gap, and says the room it needs when the clear floor in front of it is cut short.
 * Two rooms, each with its inside faces from 0,0: a 3 x 3 m one and a 1.6 x 1.2 m one east of it.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const FLAT = ['walls outside 0.3 inside 0.1 height 2.6', 'room big "Big" toilet 3 x 3 at 0,0', 'room small "Small" toilet 1.6 x 1.2 east of big']

let b: Bench
type Rec = Record<string, unknown>
const itemIn = (name: string, id: string): Rec => ((JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Rec)['items'] as Rec[]).find((i) => i['id'] === id)!
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'flat.json', rooms: FLAT.join('\n') })
})
afterAll(() => b.close())

describe('grid_add_item against a wall and in a corner (WRT-124)', () => {
  it('puts a 0.38 x 0.70 WC against the north side with its back at y = 3.00 and its middle at y = 2.65, and it fits', async () => {
    const reply = await ok('grid_add_item', { plan: 'flat.json', name: 'wc', id: 'wc1', width: 0.38, depth: 0.7, room: 'big', against: 'north', out: 'north.json' })
    const wc = itemIn('north.json', 'wc1')
    expect((wc['at'] as number[])[1]).toBeCloseTo(2.65, 9)
    expect((wc['at'] as number[])[0]).toBeCloseTo(1.5, 9)
    expect(reply.data).toMatchObject({ item: 'wc1', fits: true })
    expect(JSON.stringify(reply.data)).not.toContain('item/into-wall')
  })

  it('leaves the gap given between the wall and the back: 3.00 - 0.02 - 0.35 = 2.63', async () => {
    await ok('grid_add_item', { plan: 'flat.json', name: 'wc', id: 'wc1', width: 0.38, depth: 0.7, room: 'big', against: 'north', gap: 0.02, out: 'gap.json' })
    expect((itemIn('gap.json', 'wc1')['at'] as number[])[1]).toBeCloseTo(2.63, 9)
  })

  it('stands it in the north-east corner of the small room, placed and warned with the room needed: 1.20 - 0.70 = 0.50 m clear of 0.60, 0.10 m short', async () => {
    const reply = await ok('grid_add_item', { plan: 'flat.json', name: 'wc', id: 'wc1', width: 0.38, depth: 0.7, room: 'small', corner: 'north-east', out: 'corner.json' })
    const wc = itemIn('corner.json', 'wc1')
    // Its back on the north face, y = 1.20: the middle 0.35 m below it.
    expect((wc['at'] as number[])[1]).toBeCloseTo(1.2 - 0.35, 9)
    expect(wc['turn']).toBe(180)
    expect(reply.text).toContain('in the north-east corner of room "small"')
    expect(reply.text).toMatch(/Worth a look: It keeps 0\.6 m clear floor in front of it, and only 0\.5 m of that is clear, short by 0\.1 m/)
    expect(reply.text).toContain('It needs 1.3 m from its back to the far edge of that floor')
    const data = reply.data as { fits: boolean; worthALook: { code: string; id: string; message: string }[] }
    expect(data.fits).toBe(false)
    expect(data.worthALook.some((w) => w.code === 'item/clearance-blocked' && w.id === 'wc1' && w.message.includes('short by 0.1 m'))).toBe(true)
  })

  it('refuses a corner the item\'s side is not one of, with nothing written', async () => {
    const reply = await b.call('grid_add_item', { plan: 'flat.json', name: 'wc', width: 0.38, depth: 0.7, room: 'big', corner: 'north-east', against: 'south' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('where the north and east sides meet')
  })
})

describe('grid_move_item against a wall (WRT-124)', () => {
  it('moves a WC to the west end of the south side of the big room, its back on the south face', async () => {
    await ok('grid_add_item', { plan: 'flat.json', name: 'wc', id: 'wc1', width: 0.38, depth: 0.7, room: 'big', against: 'north', out: 'moveme.json' })
    const reply = await ok('grid_move_item', { plan: 'moveme.json', id: 'wc1', room: 'big', against: 'south', end: 'west', out: 'moved.json' })
    const wc = itemIn('moved.json', 'wc1')
    expect((wc['at'] as number[])[0]).toBeCloseTo(0.19, 9)
    expect((wc['at'] as number[])[1]).toBeCloseTo(0.35, 9)
    expect(reply.text).toContain('against the south side of room "big", in its west corner')
  })
})
