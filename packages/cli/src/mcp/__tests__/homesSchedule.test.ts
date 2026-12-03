/**
 * CMD-129: grid_schedule of=homes counts every home once, by kind, layout, type and building:
 * townhouses whose bedrooms upstairs are in no flat, and a villa in no flat.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

const HOMES = [
  'plan "Two townhouses and a villa"',
  'walls outside 0.3 inside 0.1 height 2.7',
  'building row "Row"',
  'floor ground "Ground" level 0',
  'room a-living "A Living" living 5 x 6 at 0,0',
  'room b-living "B Living" living 5 x 6 east of a-living',
  'door a-door in a-living south, 1 from west, 0.9 wide',
  'door b-door in b-living south, 1 from west, 0.9 wide',
  'floor first "First" level 1',
  'room a-bed1 "A Bedroom 1" bedroom 5 x 3 at 0,0',
  'room a-bed2 "A Bedroom 2" bedroom 5 x 3 north of a-bed1',
  'room b-bed1 "B Bedroom 1" bedroom 5 x 3 east of a-bed1',
  'room b-bed2 "B Bedroom 2" bedroom 5 x 3 north of b-bed1',
  'door a-bd between a-bed1 and a-bed2, 1 from west, 0.8 wide',
  'door b-bd between b-bed1 and b-bed2, 1 from west, 0.8 wide',
  'building villa "Villa"',
  'floor v-ground "Villa ground"',
  'room v-living "Living" living 6 x 5 at 40,0',
  'room v-kitchen "Kitchen" kitchen 3 x 5 east of v-living',
  'room v-bed "Bedroom" bedroom 4 x 4 north of v-living',
  'door v-door in v-living south, 1 from west, 0.9 wide',
  'door v-k between v-living and v-kitchen, 1 from south, 0.8 wide',
  'door v-b between v-living and v-bed, 1 from west, 0.8 wide',
  'flat A "Townhouse A" rooms a-living',
  'flat B "Townhouse B" rooms b-living',
].join('\n')

describe('CMD-129 grid_schedule of=homes', () => {
  let b: Bench
  beforeAll(async () => {
    b = bench({})
    const wrote = await b.call('grid_write_rooms', { plan: 'homes.json', rooms: HOMES })
    expect(wrote.isError, wrote.text).toBe(false)
  })
  afterAll(() => b.close())

  it('counts the townhouses with their floors in no flat and the villa, by kind, layout and building', async () => {
    const reply = await b.call('grid_schedule', { plan: 'homes.json', of: 'homes' })
    expect(reply.isError, reply.text).toBe(false)
    const rows = reply.data!['rows'] as { number: number; flat: string | null; name: string | null; kind: string; bedrooms: number; building: string | null; added: string[] }[]
    expect(rows.map((r) => [r.number, r.flat, r.name, r.kind, r.bedrooms, r.building, r.added.length])).toEqual([
      [1, 'A', 'Townhouse A', 'townhouse', 2, 'row', 2],
      [2, 'B', 'Townhouse B', 'townhouse', 2, 'row', 2],
      [3, null, 'Villa', 'house', 1, 'villa', 0],
    ])
    const byKind = reply.data!['byKind'] as { kind: string; homes: number; share: number }[]
    expect(byKind.map((k) => [k.kind, k.homes])).toEqual([['townhouse', 2], ['house', 1]])
    expect(byKind[0]!.share).toBeCloseTo(2 / 3, 2)
    expect(reply.text).toContain('Homes: 3,')
    expect(reply.text).toContain('By kind: townhouse 2, house 1.')
    expect(reply.text).toContain('By layout: 1 bed 1 (33.3%), 2 bed 2 (66.7%).')
    expect(reply.text).toContain('2 × townhouse, 2 bed, in "Row":')
    expect(reply.text).toContain('1. "Townhouse A" (townhouse, 2 bed), in "Row", on "Ground", "First":')
    expect(reply.text).toContain('counted with it by where they stand: add them to the flat with grid_group_flat')
    const csv = await b.call('grid_schedule', { plan: 'homes.json', of: 'homes', format: 'csv' })
    expect(csv.text.split('\n')[0]).toContain('number,flat,name,kind,bedrooms')
  })
})
