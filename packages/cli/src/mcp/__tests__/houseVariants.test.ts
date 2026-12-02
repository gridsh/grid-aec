import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

/** WRT-110: the variants of one house type, counted as one product with its variants in the flat schedule. */

const VILLAS = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'unit villa flat "Villa" "Villa {n}"',
  '  room living "Living" living 5 x 4',
  '  room kitchen "Kitchen" kitchen 3 x 4 east of living',
  '  door front in living south, centred, 0.9 wide',
  '  door dk between living and kitchen, centred, 0.8 wide',
  'variant 2bed',
  '  room bed1 "Bedroom 1" bedroom 5 x 3.5 north of living',
  '  room bed2 "Bedroom 2" bedroom 3 x 3.5 north of kitchen',
  '  door d1 between living and bed1, centred, 0.8 wide',
  '  door d2 between kitchen and bed2, centred, 0.8 wide',
  'variant 3bed',
  '  room bed1 "Bedroom 1" bedroom 3 x 3.5 north of living',
  '  room bed2 "Bedroom 2" bedroom 2.45 x 3.5 east of bed1',
  '  room bed3 "Bedroom 3" bedroom 2.45 x 3.5 east of bed2',
  '  door d1 between living and bed1, centred, 0.8 wide',
  '  door d2 between living and bed2, centred, 0.8 wide',
  '  door d3 between kitchen and bed3, centred, 0.8 wide',
  'end',
  'place villa.2bed as V1 at 0,0',
  'place villa.3bed as V2 east of V1 gap 2',
  'place villa.3bed as V3 east of V2 gap 2',
].join('\n')

describe('a house type with variants through the tool server', () => {
  let b: Bench
  beforeAll(() => {
    b = bench({})
  })
  afterAll(() => b.close())

  it('counts the product with its variants, and each variant as a type of it', async () => {
    const wrote = await b.call('grid_write_rooms', { plan: 'villas.json', rooms: VILLAS })
    expect(wrote.isError, wrote.text).toBe(false)
    const schedule = await b.call('grid_schedule', { plan: 'villas.json', of: 'flats' })
    expect(schedule.isError, schedule.text).toBe(false)
    expect(schedule.data!['products']).toEqual([
      expect.objectContaining({ product: 'villa', name: 'Villa', flats: 3, variants: [expect.objectContaining({ type: 'villa.2bed', variant: '2bed', flats: 1 }), expect.objectContaining({ type: 'villa.3bed', variant: '3bed', flats: 2 })] }),
    ])
    expect(schedule.text).toContain('"Villa", variant 3bed: 2 flats')
    expect(schedule.text).toContain('"Villa": 3 flats in 2 variants (2bed 1, 3bed 2)')
  })

  it('reads the variants back as written, and writes them again losing nothing', async () => {
    const back = await b.call('grid_describe', { plan: 'villas.json', as: 'rooms' })
    expect(back.text).toContain('variant 3bed')
    const again = await b.call('grid_write_rooms', { plan: 'villas.json', rooms: back.text })
    expect(again.isError, again.text).toBe(false)
    expect(again.data!['verdict']).toContain('is the same building as the plan before')
  })
})
