/**
 * ARE-79: grid_measure what=work, the measures of the work as measures. COD-9: grid_areas quotes
 * no figures by the country a plan states (it was Spain's useful and built areas and a US home's
 * area under air): the country is a plain fact and switches no reading.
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

const wall = (id: string, start: [number, number], end: [number, number], phase: 'existing' | 'new', kind: 'exterior' | 'interior' = 'exterior') =>
  ({ id, start, end, thickness: kind === 'exterior' ? 0.3 : 0.1, height: 2.5, kind, phase })

/** A house of two rooms, 8 x 4 m on its walls' centre lines, with a new room 3 m deep on its north side. */
const extension = {
  version: '1',
  units: 'm',
  north: 0,
  walls: [
    wall('s', [0, 0], [8, 0], 'existing'),
    wall('e', [8, 0], [8, 4], 'existing'),
    wall('n', [8, 4], [0, 4], 'existing'),
    wall('w', [0, 4], [0, 0], 'existing'),
    wall('p', [4, 0], [4, 4], 'existing', 'interior'),
    wall('w2', [0, 7], [0, 4], 'new'),
    wall('n2', [8, 7], [0, 7], 'new'),
    wall('e2', [8, 4], [8, 7], 'new'),
  ],
  rooms: [
    { id: 'a', name: 'Living', use: 'living', boundary: ['s', 'p', 'n', 'w'], phase: 'existing' },
    { id: 'b', name: 'Kitchen', use: 'kitchen', boundary: ['s', 'e', 'n', 'p'], phase: 'existing' },
    { id: 'c', name: 'Garden room', use: 'living', boundary: ['n', 'e2', 'n2', 'w2'], phase: 'new' },
  ],
  openings: [],
  site: { boundary: [[-5, -5], [15, -5], [15, 25], [-5, 25]], country: 'GB' },
}

describe('grid_measure what=work (ARE-79)', () => {
  it('gives the depth, heights, floor, volume, plot left and boundary distances as measures', async () => {
    const reply = await open({ 'ext.json': extension }).call('grid_measure', { plan: 'ext.json', what: 'work' })
    expect(reply.isError, reply.text).not.toBe(true)
    const text = reply.text
    expect(text).toContain('They are measures: Grid applies no rule to them and does not say whether the work needs permission.')
    expect(text).toContain('It reaches 3.00 m past the building\'s old outline on its north side, 8.30 m across.')
    expect(text).toContain('On the ground it adds 24.90 m² of footprint: 35.69 m² before the work, 60.59 m² after it.')
    expect(text).toContain('The tops of the new walls stand 2.50 m above the ground (3 walls).')
    expect(text).toContain('The new rooms hold 52.0 m³ inside their walls, ceilings and roof: "Garden room" 52.0 m³.')
    expect(text).toContain('The plot left unbuilt: 564.31 m² before the work, 539.41 m² after it, 89.9% of the 600.00 m² plot.')
    expect(text).toContain('the north boundary: 17.85 m to the new parts; the building 20.85 m before the work, 17.85 m after it.')
    expect(text).not.toMatch(/permitted|allowed|complies/i)
    const answer = (reply.data as { answer: Record<string, unknown> }).answer
    expect(answer['newRooms']).toEqual(['c'])
    expect((answer['depths'] as { faces: string; depth: number }[]).map((d) => [d.faces, d.depth])).toEqual([['north', 3]])
    expect(answer['volume']).toBeCloseTo(7.7 * 2.7 * 2.5, 3)
    expect((answer['area'] as { grossExternal: { change: number } }).grossExternal.change).toBeCloseTo(24.9, 3)
  })

  it('says so on a plan whose parts carry no phases, and takes no other argument', async () => {
    const unphased = <T extends { phase?: string }>(part: T): T => {
      const own = { ...part }
      delete own.phase
      return own
    }
    const plain = { ...extension, walls: extension.walls.slice(0, 5).map(unphased), rooms: extension.rooms.slice(0, 2).map(unphased) }
    const bench = open({ 'plain.json': plain })
    const reply = await bench.call('grid_measure', { plan: 'plain.json', what: 'work' })
    expect(reply.text).toContain('The plan marks no part existing, demolished or new, so there is no work to measure')
    const refused = await bench.call('grid_measure', { plan: 'plain.json', what: 'work', room: 'a' })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('what=work takes no other argument, not room.')
  })
})

/** Two flats either side of a shared stair hall, on one floor. */
function flats(country: string): Record<string, unknown> {
  const raw = compileRoomsText([
    'walls outside 0.3 inside 0.2 height 2.7',
    'room f1 "Flat 1" living 6 x 5 at 0,0',
    'room hall "Stair hall" corridor 2 x 5 east of f1',
    'room f2 "Flat 2" living 4 x 5 east of hall',
  ].join('\n')).plan as Record<string, unknown>
  return { ...raw, site: { country }, flats: [{ id: 'A', name: 'Flat 1', rooms: ['f1'] }, { id: 'B', name: 'Flat 2', rooms: ['f2'] }] }
}

describe('grid_areas for a plan that states a country (COD-9)', () => {
  it('gives the same answer for Spain, the US and Great Britain as for a plan that states none, and no quoted figures', async () => {
    const bench = open({ 'es.json': flats('ES'), 'us.json': flats('US'), 'gb.json': flats('GB'), 'none.json': (() => { const f = flats('GB'); delete (f as { site?: unknown }).site; return f })() })
    const plain = await bench.call('grid_areas', { plan: 'none.json' })
    expect(plain.isError, plain.text).not.toBe(true)
    for (const name of ['es.json', 'us.json', 'gb.json']) {
      const reply = await bench.call('grid_areas', { plan: name })
      expect(reply.isError, reply.text).not.toBe(true)
      expect((reply.data as Record<string, unknown>)['local'], name).toBeUndefined()
      expect(reply.text, name).toBe(plain.text)
    }
    expect(plain.text).not.toMatch(/usually quoted|Useful area|Living area under air/)
  })

  it('gives a basement and a ground floor their areas as measured, with no figure quoted by a country', async () => {
    const raw = compileRoomsText([
      'walls outside 0.3 inside 0.1 height 2.7',
      'floor basement "Basement" level -1',
      'room den "Den" living 6 x 5 at 0,0',
      'floor ground "Ground floor" level 0',
      'room living "Living" living 6 x 5 at 0,0',
    ].join('\n')).plan as Record<string, unknown>
    const reply = await open({ 'us.json': { ...raw, site: { country: 'US' } } }).call('grid_areas', { plan: 'us.json' })
    expect(reply.isError, reply.text).not.toBe(true)
    expect((reply.data as Record<string, unknown>)['local']).toBeUndefined()
    expect(reply.text).not.toContain('Living area under air above the ground')
    expect(reply.text).toContain('Net: ')
  })

  it('in Spanish too: no quoted figure, the measures in Spanish', async () => {
    const reply = await open({ 'es.json': { ...flats('ES'), display: { language: 'es' } } }).call('grid_areas', { plan: 'es.json' })
    expect(reply.isError, reply.text).not.toBe(true)
    expect(reply.text).toContain('Superficie útil: 60,00 m².')
    expect(reply.text).not.toContain('Superficie construida con zonas comunes')
  })
})
