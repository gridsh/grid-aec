/**
 * CMD-132: for a plan built in France grid_areas gives the habitable area, the co-owned lot area
 * and the floor area per flat, per level and in all, each by its own measure, with what each
 * leaves out and the records its figures come from.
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

interface Row { habitable: number; carrez: number; floorArea: number | null }
interface LeftOut { floor: string; room: string | null; why: string; area: number }
interface Record_ { name: string; document: string; clause: string; status: string; read: boolean; verifiedBy: unknown[]; figures: Record<string, { value: number; unit: string }>; leftOut: LeftOut[] }
interface French {
  country: string
  measures: { habitable: Record_; carrez: Record_; floor: Record_ }
  homes: { id: string | null; name: string | null; habitable: number; carrez: number; smallLot: boolean }[]
  floors: (Row & { floor: string })[]
  total: Row
  collective: boolean
  commonServed: boolean
}
interface Areas { frenchAreas?: French; floors: { floor: string; grossInternal: number | null }[] }

const sum = (values: readonly number[]): number => values.reduce((a, c) => a + c, 0)
const of = (list: readonly LeftOut[], why: string, room?: string): number => sum(list.filter((o) => o.why === why && (room === undefined || o.room === room)).map((o) => o.area))

describe('grid_areas in France (CMD-132)', () => {
  it('gives each flat its habitable and lot area, each by its own measure, and lists what each leaves out', async () => {
    const reply = await open({ 'fr.json': building('FR') }).call('grid_areas', { plan: 'fr.json', whole: true })
    expect(reply.isError, reply.text).not.toBe(true)
    const data = reply.data as unknown as Areas
    const french = data.frenchAreas!
    expect(french.country).toBe('FR')
    for (const m of ['habitable', 'carrez', 'floor'] as const) {
      expect(french.measures[m]).toMatchObject({ status: 'ai-found', read: false, verifiedBy: [] })
      expect(french.measures[m].figures['lowestHeight']).toEqual({ value: 1.8, unit: 'm' })
    }
    const { habitable, carrez } = french.measures
    // The stated stair: its flights on the living room it rises from, its opening in the bedroom over it.
    const flights = of(habitable.leftOut, 'stair', 'living-b')
    const opening = of(habitable.leftOut, 'stair', 'bed-b')
    expect(flights).toBeGreaterThan(0)
    expect(opening).toBeGreaterThan(0)
    // The lowered strip: 6 × 1 m under 1.8 m.
    expect(of(habitable.leftOut, 'lowHeadroom', 'bed-a')).toBeCloseTo(6, 6)
    const [a, bFlat] = french.homes
    // Flat A: the cellar is below the ground floor and a cellar; the balcony is outdoor space.
    expect(a).toMatchObject({ id: 'A', name: 'Flat A', smallLot: false })
    expect(a!.habitable).toBeCloseTo(24 + 24 - 6, 6)
    expect(a!.carrez).toBeCloseTo(24 + 24 - 6, 6)
    expect(of(habitable.leftOut, 'belowGround', 'cellar-a')).toBeCloseTo(24, 6)
    expect(of(carrez.leftOut, 'cellar', 'cellar-a')).toBeCloseTo(24, 6)
    expect(of(habitable.leftOut, 'outdoor', 'balcony-a')).toBeCloseTo(9, 6)
    // Flat B: the garage is out of both; the plant room is out of the habitable area, in the lot's.
    expect(bFlat!.habitable).toBeCloseTo(16 + 24 - flights - opening, 6)
    expect(bFlat!.carrez).toBeCloseTo(16 + 7.6 + 24 - flights - opening, 6)
    expect(of(habitable.leftOut, 'plant', 'plant-b')).toBeCloseTo(7.6, 6)
    expect(of(carrez.leftOut, 'plant')).toBe(0)
    expect(of(carrez.leftOut, 'parking', 'garage')).toBeCloseTo(24, 6)
    // The common stair is in no flat, on every floor.
    expect(of(habitable.leftOut, 'commonParts')).toBeCloseTo(3 * 8, 6)

    // Per level and in all: the habitable and lot areas add up the flats'.
    expect(sum(french.floors.map((f) => f.habitable))).toBeCloseTo(french.total.habitable, 6)
    expect(french.total.habitable).toBeCloseTo(a!.habitable + bFlat!.habitable, 6)
    expect(french.total.carrez).toBeCloseTo(a!.carrez + bFlat!.carrez, 6)
    expect(french.floors.find((f) => f.floor === 'basement')).toMatchObject({ habitable: 0, carrez: 0 })

    // The floor area: the gross internal area less the openings, parking, plant, cellars and low
    // floor, then less the common share, two flats being reached through the common stair.
    expect(french).toMatchObject({ collective: true, commonServed: true })
    const floorOut = french.measures.floor.leftOut
    expect(of(floorOut, 'stair', 'stair-1')).toBeCloseTo(8, 6)
    expect(of(floorOut, 'stair', 'stair-2')).toBeCloseTo(8, 6)
    expect(of(floorOut, 'stair', 'bed-b')).toBeCloseTo(opening, 6)
    expect(of(floorOut, 'parking', 'garage')).toBeCloseTo(24, 6)
    expect(of(floorOut, 'cellar', 'cellar-a')).toBeCloseTo(24, 6)
    expect(of(floorOut, 'plant', 'plant-b')).toBeCloseTo(7.6, 6)
    expect(of(floorOut, 'lowHeadroom', 'bed-a')).toBeCloseTo(6, 6)
    const share = french.measures.floor.figures['commonShare']!.value
    for (const f of french.floors) {
      const gross = data.floors.find((g) => g.floor === f.floor)!.grossInternal!
      const off = sum(floorOut.filter((o) => o.floor === f.floor && o.why !== 'commonShare').map((o) => o.area))
      expect(f.floorArea, f.floor).not.toBeNull()
      expect(f.floorArea!).toBeCloseTo((gross - off) * (1 - share), 6)
    }
    expect(french.total.floorArea).toBeCloseTo(sum(french.floors.map((f) => f.floorArea!)), 6)

    // The words: each measure by its own name, its record named, what it leaves out, no verdict.
    expect(reply.text).toContain('each by its own measure and never one for another')
    expect(reply.text).toMatch(/"Flat A": surface habitable 42\.00 m², surface Carrez 42\.00 m²\./)
    expect(reply.text).toContain("surface habitable (Code de la construction et de l'habitation, R156-1)")
    expect(reply.text).toContain('Left out of surface Carrez: ')
    expect(reply.text).toContain('found by an AI and checked by no person')
    expect(reply.text).not.toMatch(/complies|approved/i)
  })

  it('takes the plan\'s rooms as one home when it lists no flats, with no common share', async () => {
    const raw = building('FR', { stated: false })
    const house = { ...raw }
    delete house['flats']
    const reply = await open({ 'house.json': house }).call('grid_areas', { plan: 'house.json', floor: 'ground', whole: true })
    expect(reply.isError, reply.text).not.toBe(true)
    const french = (reply.data as unknown as Areas).frenchAreas!
    expect(french).toMatchObject({ collective: false, commonServed: false })
    expect(french.homes).toHaveLength(1)
    expect(french.homes[0]).toMatchObject({ id: null, name: null })
    // The living rooms count; the stair and the plant room are out of the habitable area.
    expect(french.homes[0]!.habitable).toBeCloseTo(24 + 16, 6)
    expect(french.homes[0]!.carrez).toBeCloseTo(24 + 16 + 7.6, 6)
    expect(french.measures.floor.leftOut.some((o) => o.why === 'commonShare' || o.why === 'plant')).toBe(false)
    expect(reply.text).toContain("The plan's rooms, as one home: ")
  })

  it('gives none elsewhere, and the country on the call wins', async () => {
    for (const country of ['GB', 'DE', null]) {
      const reply = await open({ 'p.json': building(country) }).call('grid_areas', { plan: 'p.json' })
      expect((reply.data as unknown as Areas).frenchAreas, String(country)).toBeUndefined()
    }
    const asked = await open({ 'gb.json': building('GB') }).call('grid_areas', { plan: 'gb.json', country: 'fr' })
    expect((asked.data as unknown as Areas).frenchAreas?.country).toBe('FR')
  })
})
