/**
 * CNT-70: lights put in rooms through grid_add_item: one in every room in one call, hung from each
 * room's ceiling at its middle, a wall light against a side, a single ceiling light hung and never
 * left on the floor, and the GLB of the result lit.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room bath "Bathroom" bathroom 2.4 x 2 at 0,0',
  'room bed "Bedroom" bedroom 3.5 x 4 east of bath',
  'room deck "Deck" - 2.4 x 2 north of bath outdoor terrace unroofed',
  'door d1 between bath and bed, centred, 0.8 wide',
]

let b: Bench
type Rec = Record<string, unknown>
const items = (name: string): Rec[] => ((JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Rec)['items'] as Rec[] | undefined) ?? []
async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_add_item', { plan: 'house.json', ...args })
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_add_item', { plan: 'house.json', ...args })
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(async () => {
  b = bench({})
  const reply = await b.call('grid_write_rooms', { plan: 'house.json', rooms: HOUSE.join('\n') })
  expect(reply.isError, reply.text).toBe(false)
})
afterAll(() => b.close())

describe('lights in every room (grid_add_item every_room)', () => {
  it('hangs a ceiling light in every room but the outdoor space, at its middle, from its ceiling', async () => {
    const reply = await ok({ name: 'ceiling-light', every_room: true, out: 'lit.json' })
    const lit = items('lit.json')
    expect(lit.map((i) => i['id'])).toEqual(['ceiling-light-bath', 'ceiling-light-bed'])
    // The bathroom's inside runs from 0,0 to 2.4,2: its middle; 2.6 m high less the light's 0.1 m.
    expect(lit[0]).toEqual({ id: 'ceiling-light-bath', library: 'ceiling-light', at: [1.2, 1], elevation: 2.5 })
    expect(reply.text).toMatch(/Put 2 × ceiling light .* in 2 rooms, each at its room's middle, hung from its ceiling/)
    expect(reply.text).toContain('deck: an outdoor space')
    expect(reply.data).toMatchObject({ placed: ['ceiling-light-bath', 'ceiling-light-bed'], notPlaced: ['deck: an outdoor space'] })
    const check = await b.call('grid_check', { plan: 'lit.json' })
    expect(check.text).not.toMatch(/ceiling-light-ba(th|d).*(too tall|runs into)/)
  })

  it('leaves out a room that holds that light already, and reads a lamp as a ceiling light', async () => {
    await ok({ name: 'pendant-light', room: 'bed', out: 'one.json' })
    expect(items('one.json')).toEqual([{ id: 'pendant-light-bed', library: 'pendant-light', at: [4.25, 2], elevation: 1.9 }])
    await ok({ plan: 'one.json', name: 'pendant-light', every_room: true, out: 'two.json' })
    expect(items('two.json').map((i) => i['id'])).toEqual(['pendant-light-bed', 'pendant-light-bath'])
    const lamp = await ok({ name: 'lamp', rooms: ['bath'], out: 'lamp.json' })
    expect(items('lamp.json')).toEqual([expect.objectContaining({ id: 'ceiling-light-bath', library: 'ceiling-light', elevation: 2.5 })])
    expect(lamp.text).toContain('ceiling light')
  })

  it('puts a wall light against the side named in each room, at its library height', async () => {
    await ok({ name: 'wall-light', every_room: true, against: 'north', out: 'walls.json' })
    const lit = items('walls.json')
    expect(lit.map((i) => i['id'])).toEqual(['wall-light-bath', 'wall-light-bed'])
    expect(lit[0]).toMatchObject({ library: 'wall-light', turn: 180 })
    expect(lit[0]!['elevation']).toBeUndefined()
    expect(await refused({ name: 'wall-light', every_room: true })).toMatch(/A wall light goes against a side of each room: give against/)
  })

  it('hangs a single ceiling light at a point from its room\'s ceiling, unless given its elevation', async () => {
    await ok({ name: 'ceiling-light', x: 1, y: 1, out: 'point.json' })
    expect(items('point.json')).toEqual([{ id: 'ceiling-light', library: 'ceiling-light', at: [1, 1], elevation: 2.5 }])
    await ok({ name: 'ceiling-light', x: 1, y: 1, elevation: 2.2, out: 'low.json' })
    expect(items('low.json')[0]!['elevation']).toBe(2.2)
  })

  it('refuses a thing that is no light, and a room list beside every_room, with nothing written', async () => {
    expect(await refused({ name: 'bath', every_room: true })).toMatch(/is a bath, not a light/)
    expect(await refused({ name: 'pendant-light', every_room: true, rooms: ['bath'] })).toMatch(/every_room lights every room/)
    expect(await refused({ name: 'pendant-light', every_room: true, x: 1, y: 1 })).toMatch(/takes no x, y/)
    expect(items('house.json')).toEqual([])
  })

  it('exports the lit house to a GLB with a point light on each light\'s node', async () => {
    await ok({ name: 'ceiling-light', every_room: true, out: 'glb.json' })
    const reply = await b.call('grid_export', { plan: 'glb.json', format: 'glb', out: 'lit.glb' })
    expect(reply.isError, reply.text).toBe(false)
    const bytes = readFileSync(join(b.folder, 'lit.glb'))
    const length = bytes.readUInt32LE(12)
    const doc = JSON.parse(bytes.subarray(20, 20 + length).toString('utf8').trimEnd()) as { extensions?: { KHR_lights_punctual: { lights: { type: string }[] } }; nodes: { name?: string; extensions?: unknown }[] }
    expect(doc.extensions!.KHR_lights_punctual.lights.map((l) => l.type)).toEqual(['point', 'point'])
    expect(doc.nodes.filter((n) => n.extensions !== undefined).map((n) => n.name)).toEqual(['item_ceiling-light-bath', 'item_ceiling-light-bed'])
  })
})
