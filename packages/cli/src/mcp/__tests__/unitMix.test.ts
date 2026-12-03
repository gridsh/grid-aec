/**
 * ARE-125: grid_schedule of=mix through the tool server, in the building's own words, and a
 * warehouse's flats and comparison with no bedrooms said.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

const STORAGE = (building: string): string => [
  'plan "Self storage"',
  `building ${building}`,
  'walls outside 0.3 inside 0.1 height 2.7',
  'unit small flat "Locker S" "S{n}"',
  '  room box "S{n}" storage 2 x 2',
  'end',
  'unit large flat "Locker L" "L{n}"',
  '  room box "L{n}" storage 4 x 2',
  'end',
  'floor ground "Ground floor" level 0',
  'repeat small 3 east as A at 0,0',
  'repeat large 1 east as B north of A1',
  'floor first "First floor" level 1',
  'repeat small 2 east as C at 0,0',
].join('\n')

const HOTEL = [
  'plan "Hotel"',
  'building hotel',
  'walls outside 0.3 inside 0.1 height 2.7',
  'room k1 "101" bedroom 4 x 5 type "King"',
  'room k2 "102" bedroom 4 x 5 east of k1 type "King"',
  'room t1 "103" bedroom 3 x 5 east of k2 type "Twin"',
  'room hall "Corridor" corridor 11 x 1.5 south of k1',
].join('\n')

describe('ARE-125 grid_schedule of=mix', () => {
  let b: Bench
  beforeAll(async () => {
    b = bench({})
    for (const [file, rooms] of [['storage.json', STORAGE('warehouse')], ['storage-b.json', STORAGE('warehouse')], ['hotel.json', HOTEL], ['office.json', STORAGE('office')]] as const) {
      const wrote = await b.call('grid_write_rooms', { plan: file, rooms })
      expect(wrote.isError, wrote.text).toBe(false)
    }
  })
  afterAll(() => b.close())

  it('gives a warehouse\'s storage units by type in units, with each floor\'s count and no bedrooms', async () => {
    const reply = await b.call('grid_schedule', { plan: 'storage.json', of: 'mix' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.data).toMatchObject({ source: 'flats', word: 'units' })
    expect(reply.text).toContain('Mix by type, from the plan\'s list of units:')
    expect(reply.text).toMatch(/ {2}"Locker S": 5 units, 83\.3% of the units, 20\.00 m², 4\.00 m² each on average; by floor: "Ground floor" 3, "First floor" 2/)
    expect(reply.text).toMatch(/ {2}"Locker L": 1 unit, 16\.7% of the units, 8\.00 m², 8\.00 m² each on average; by floor: "Ground floor" 1/)
    expect(reply.text).toMatch(/All units: 6 units, 28\.00 m²/)
    expect(reply.text).toContain('They are called units')
    expect(reply.text).not.toContain('bedroom')
    const csv = await b.call('grid_schedule', { plan: 'storage.json', of: 'mix', format: 'csv' })
    expect(csv.text.split('\n')[0]).toBe('row,type,name,units,share %,area m2,area sq ft,average m2,mirrored,Ground floor units,Ground floor m2,First floor units,First floor m2')
  })

  it('counts a hotel\'s rooms by their type as keys, and an office\'s units as suites', async () => {
    const hotel = await b.call('grid_schedule', { plan: 'hotel.json', of: 'mix' })
    expect(hotel.data).toMatchObject({ source: 'rooms', word: 'keys' })
    expect(hotel.text).toContain('Mix by type, from the rooms\' types:')
    expect(hotel.text).toMatch(/"King": 2 keys, 66\.7% of the keys, 40\.00 m²/)
    expect(hotel.text).toMatch(/All keys: 3 keys/)
    const office = await b.call('grid_schedule', { plan: 'office.json', of: 'mix' })
    expect(office.text).toMatch(/"Locker S": 5 suites/)
  })

  it('says how to get a mix on a plan with neither', async () => {
    const wrote = await b.call('grid_write_rooms', { plan: 'shed.json', rooms: ['plan "Shed"', 'walls outside 0.3 inside 0.1 height 2.7', 'room a "Store" storage 5 x 5'].join('\n') })
    expect(wrote.isError, wrote.text).toBe(false)
    const reply = await b.call('grid_schedule', { plan: 'shed.json', of: 'mix' })
    expect(reply.isError).toBe(false)
    expect(reply.text).toContain('The plan lists no units and no room states its type, so there is no mix.')
  })

  it('says no bedrooms in a warehouse\'s flat schedule and comparison, and points to the mix', async () => {
    const flats = await b.call('grid_schedule', { plan: 'storage.json', of: 'flats' })
    expect(flats.text).not.toMatch(/bedroom/)
    expect(flats.text).toContain('grid_schedule of=mix gives its units by type in its own words')
    const compared = await b.call('grid_compare', { plans: ['storage.json', 'storage-b.json'] })
    expect(compared.isError, compared.text).toBe(false)
    const options = compared.text.split('\n').filter((line) => /: net .* \d+ rooms[,.;]/.test(line))
    expect(options.length).toBe(2)
    for (const line of options) expect(line).not.toContain('bedrooms')
    expect((compared.data!['options'] as { homes: boolean }[]).map((o) => o.homes)).toEqual([false, false])
  })
})
