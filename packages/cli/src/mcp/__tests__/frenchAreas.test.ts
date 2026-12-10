/**
 * COD-9: a plan that states France as its country gets no country's area measures: the country
 * is a plain fact and switches no reading (it was CMD-132's habitable, lot and floor areas), and
 * the figures argument that fed them is gone.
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

/**
 * Two flats either side of a common stair, over a basement: flat A a cellar, a living room, a
 * bedroom whose ceiling is lowered to 1.5 m over a 6 × 1 m strip, and a balcony; flat B a garage,
 * a living room with its own stair up, a plant room and a bedroom.
 */
function building(country: string | null, options: { stated?: boolean } = {}): Record<string, unknown> {
  const raw = compileRoomsText([
    'walls outside 0.3 inside 0.1 height 2.7',
    'floor basement "Basement" level -1',
    'room cellar-a "Cellar A" storage 6 x 4 at 0,0',
    'room stair-0 "Stair" stair 2 x 4 at 6.1,0',
    'room garage "Garage" parking 6 x 4 at 8.2,0',
    'floor ground "Ground floor" level 0',
    'room living-a "Living A" living 6 x 4 at 0,0',
    'room stair-1 "Stair" stair 2 x 4 at 6.1,0',
    'room living-b "Living B" living 4 x 4 at 8.2,0',
    'room plant-b "Plant B" plant 1.9 x 4 at 12.3,0',
    'floor first "First floor" level 1',
    'room bed-a "Bedroom A" bedroom 6 x 4 at 0,0',
    'room balcony-a "Balcony A" - 6 x 1.5 north of bed-a outdoor balcony',
    'room stair-2 "Stair" stair 2 x 4 at 6.1,0',
    'room bed-b "Bedroom B" bedroom 6 x 4 at 8.2,0',
    ...(options.stated === false ? [] : ['stair sb from ground to first in living-b, 1 wide, straight, runs north']),
    'flat A "Flat A" rooms cellar-a living-a bed-a balcony-a',
    'flat B "Flat B" rooms garage living-b plant-b bed-b',
  ].join('\n')).plan as Record<string, unknown>
  const rooms = (raw['rooms'] as Record<string, unknown>[]).map((room) =>
    room['id'] === 'bed-a' ? { ...room, ceiling: { lowered: [{ points: [[0, 3], [6, 3], [6, 4], [0, 4]], height: 1.5 }] } } : room)
  return { ...raw, rooms, ...(country === null ? {} : { site: { country } }) }
}

interface Areas { frenchAreas?: unknown; floors: { floor: string; grossInternal: number | null }[] }

describe('grid_areas for a plan that states France (COD-9)', () => {
  it('gives the same areas as for a plan that states no country, and no country\'s measures', async () => {
    const fr = await open({ 'fr.json': building('FR') }).call('grid_areas', { plan: 'fr.json', whole: true })
    expect(fr.isError, fr.text).not.toBe(true)
    const none = await open({ 'none.json': building(null) }).call('grid_areas', { plan: 'none.json', whole: true })
    const french = fr.data as unknown as Areas
    const plain = none.data as unknown as Areas
    expect(french.frenchAreas).toBeUndefined()
    expect(fr.text).not.toMatch(/habitable|Carrez|french_figures/)
    expect(french.floors).toEqual(plain.floors)
  })

  it('refuses french_figures and country: grid_areas takes neither', async () => {
    const o = open({ 'fr.json': building('FR') })
    for (const args of [{ french_figures: { lowest_height: 2, source: 'invented' } }, { country: 'fr' }]) {
      const reply = await o.call('grid_areas', { plan: 'fr.json', ...args })
      expect(reply.isError).toBe(true)
      expect(reply.text).toContain(`not "${Object.keys(args)[0]}"`)
    }
  })
})
