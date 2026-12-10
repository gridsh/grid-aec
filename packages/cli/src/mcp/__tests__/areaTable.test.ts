/**
 * COD-9: a plan that states Germany, Austria or Switzerland gets no area table from grid_areas
 * (it was ARE-116's: gross, construction, net room floor and its parts by use, with the names of
 * a document): the country is a plain fact and switches no reading, and grid_areas takes no
 * country.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { bench, type Bench } from './replay/harness'

let b: Bench | undefined
afterAll(() => b?.close())
const open = (files: Record<string, unknown>): Bench => {
  b?.close()
  b = bench(files)
  return b
}

/** Two floors of three rooms in a row, 6, 2 and 2 m wide and 5 m deep inside, the stair over the stair. */
function house(country: string | null): Record<string, unknown> {
  const raw = compileRoomsText([
    'walls outside 0.3 inside 0.1 height 2.7',
    'floor ground "Ground floor" level 0',
    'room living "Living" living 6 x 5 at 0,0',
    'room stair "Stair" stair 2 x 5 east of living',
    'room plant "Plant" plant 2 x 5 east of stair',
    'floor first "First floor" level 1',
    'room bed "Bedroom" bedroom 6 x 5 at 0,0',
    'room stair-up "Stair" stair 2 x 5 east of bed',
    'room hall "Landing" corridor 2 x 5 east of stair-up',
  ].join('\n')).plan as Record<string, unknown>
  return country === null ? raw : { ...raw, site: { country } }
}


describe('grid_areas for a plan that states Germany, Austria or Switzerland (COD-9)', () => {
  it('gives no table, and the same answer as for a plan that states no country', async () => {
    const bench = open({ 'de.json': house('DE'), 'at.json': house('AT'), 'ch.json': house('CH'), 'none.json': house(null) })
    const plain = await bench.call('grid_areas', { plan: 'none.json' })
    expect(plain.isError, plain.text).not.toBe(true)
    for (const name of ['de.json', 'at.json', 'ch.json']) {
      const reply = await bench.call('grid_areas', { plan: name })
      expect(reply.isError, reply.text).not.toBe(true)
      expect((reply.data as Record<string, unknown>)['areaTable'], name).toBeUndefined()
      expect(reply.text, name).toBe(plain.text)
    }
  })

  it('gives both gross areas by default, the inside face first, and one when asked', async () => {
    const both = await open({ 'de.json': house('DE') }).call('grid_areas', { plan: 'de.json' })
    expect((both.data as { gross: { measures: string[] } }).gross.measures).toEqual(['grossInternal', 'grossExternal'])
    const one = await b!.call('grid_areas', { plan: 'de.json', gross: 'internal' })
    expect((one.data as { gross: { measures: string[] } }).gross.measures).toEqual(['grossInternal'])
  })

  it('refuses a country on the call', async () => {
    const reply = await open({ 'gb.json': house('GB') }).call('grid_areas', { plan: 'gb.json', country: 'ch' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('not "country"')
  })
})
