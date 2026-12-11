import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { layoutBench as bench, type Bench } from './replay/harness'

/**
 * WRT-110: `grid_write_rooms mode=append|patch` adds to a plan's rooms text, or changes a line of
 * it, without the whole text sent again; `grid_describe as=rooms floor=|room=` reads a floor or a
 * room of it, as plain text with the floors as data.
 */

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'floor ground "Ground floor" level 0',
  'room living "Living" living 4 x 4 at 0,0',
  'room kitchen "Kitchen" kitchen 3 x 4 east of living',
  'door d1 between living and kitchen, centred, 0.8 wide',
  'door front in living south, centred, 0.9 wide',
  'floor first "First floor" level 1',
  'room bed "Bedroom" bedroom 4 x 4 at 0,0',
  'room bath "Bathroom" bathroom 3 x 4 east of bed',
  'door d2 between bed and bath, centred, 0.8 wide',
].join('\n')

type Plan = { rooms: { id: string; floor?: string }[]; openings: { id: string; width: number }[] }

describe('adding to and changing a plan rooms text a line at a time', () => {
  let b: Bench
  const plan = (): Plan => JSON.parse(readFileSync(join(b.folder, 'house.json'), 'utf8')) as Plan
  beforeAll(async () => {
    b = bench({})
    const wrote = await b.call('grid_write_rooms', { plan: 'house.json', rooms: HOUSE })
    expect(wrote.isError, wrote.text).toBe(false)
  })
  afterAll(() => b.close())

  it('adds a room and its door with append, keeping every other room', async () => {
    const done = await b.call('grid_write_rooms', { plan: 'house.json', mode: 'append', rooms: 'room foyer "Foyer" corridor 2 x 4 east of kitchen\ndoor d3 between foyer and kitchen, centred, 0.9 wide' })
    expect(done.isError, done.text).toBe(false)
    expect(done.text.split('\n')[0]).toBe("Merged into the plan's rooms text by append: 0 changed, 2 added, 0 as they were; every other line kept as it stands.")
    expect(done.data!['patch']).toMatchObject({ mode: 'append', added: [{ key: 'room foyer', floor: 'ground' }, { key: 'opening d3', floor: 'ground' }], replaced: [], same: 0 })
    expect(plan().rooms.map((r) => r.id).sort()).toEqual(['bath', 'bed', 'foyer', 'kitchen', 'living'])
  })

  it('changes one door from its one line with patch, and refuses it with append', async () => {
    const twice = await b.call('grid_write_rooms', { plan: 'house.json', mode: 'append', rooms: 'door d2 between bed and bath, centred, 0.9 wide' })
    expect(twice.isError).toBe(true)
    expect(twice.text).toContain('append only adds')
    const done = await b.call('grid_write_rooms', { plan: 'house.json', mode: 'patch', rooms: 'door d2 between bed and bath, centred, 0.9 wide' })
    expect(done.isError, done.text).toBe(false)
    expect(done.data!['patch']).toMatchObject({ replaced: [{ key: 'opening d2', floor: 'first' }], added: [] })
    expect(plan().openings.find((o) => o.id === 'd2')!.width).toBe(0.9)
    expect(plan().rooms).toHaveLength(5)
  })

  it('says where the lines given stand when the text merged is refused, and writes nothing', async () => {
    const before = readFileSync(join(b.folder, 'house.json'), 'utf8')
    const done = await b.call('grid_write_rooms', { plan: 'house.json', mode: 'patch', rooms: 'floor first\ndoor d4 between bed and nowhere, centred, 0.8 wide' })
    expect(done.isError).toBe(true)
    expect(done.text).toMatch(/The lines given stand at lines \d+ and \d+ of the plan's rooms text merged/)
    expect(readFileSync(join(b.folder, 'house.json'), 'utf8')).toBe(before)
  })

  it('reads one floor and one room back as plain text, which patch takes back unchanged', async () => {
    const whole = await b.call('grid_describe', { plan: 'house.json', as: 'rooms' })
    expect(whole.data).toMatchObject({ as: 'rooms', floors: [{ floor: null }, { floor: 'ground', rooms: 3 }, { floor: 'first', rooms: 2 }] })
    // A text this short is in the data too; a long one only as the answer's text.
    expect(whole.data!['text']).toBe(whole.text)
    const first = await b.call('grid_describe', { plan: 'house.json', as: 'rooms', floor: 'first' })
    expect(first.isError, first.text).toBe(false)
    expect(first.text).toContain('floor first "First floor" level 1')
    expect(first.text).not.toContain('room living')
    const kitchen = await b.call('grid_describe', { plan: 'house.json', as: 'rooms', room: 'kitchen' })
    expect(kitchen.text).toContain('room kitchen "Kitchen" kitchen 3 x 4')
    expect(kitchen.text).toContain('door d1')
    expect(kitchen.text).not.toContain('room bed ')
    const back = await b.call('grid_write_rooms', { plan: 'house.json', mode: 'patch', rooms: kitchen.text })
    expect(back.isError, back.text).toBe(false)
    expect(back.data!['patch']).toMatchObject({ replaced: [], added: [] })
    const missing = await b.call('grid_describe', { plan: 'house.json', as: 'rooms', room: 'den' })
    expect(missing.isError).toBe(true)
    expect(missing.text).toContain("no room 'den'")
  })

  it('takes mode with rooms text only', async () => {
    const done = await b.call('grid_write_rooms', { plan: 'house.json', mode: 'patch', layout: 'tidy' })
    expect(done.isError).toBe(true)
    expect(done.text).toContain('mode goes with rooms or roomsFile')
  })
})
