/**
 * ARE-98: grid_measure what=route with many starts and many targets: one table in one call.
 *
 * The hotel floor: twelve bedrooms on one corridor, each with its own bathroom inside it, and a way
 * out at each end of the corridor.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

const hotel = JSON.parse(readFileSync(join(__dirname, '../../../../floorplan/fixtures/rooms/hotel.plan.json'), 'utf8')) as { rooms: { id: string; use: string }[] }
const bedrooms = hotel.rooms.filter((r) => r.use === 'bedroom').map((r) => r.id)

interface Row { from: string; to: string; length: number; narrowest: { via: string; width: number } | null; via: { via: string; type: string }[]; points: { x: number; y: number }[]; withinYours: boolean | null }
interface Table { table: true; rows: Row[]; walked: number; nearest: boolean; csv?: string; yours?: { atMost: number; over: string[] }; picture?: { floor: string; drawn: number } }

describe('a table of routes through grid_measure (ARE-98)', () => {
  let b: Bench
  afterEach(() => b?.close())

  it('every room of a use to the nearest way out, each row the single route', async () => {
    b = bench({ 'hotel.json': hotel })
    const reply = await b.call('grid_measure', { plan: 'hotel.json', what: 'route', from_use: 'bedroom', to: 'outside' })
    expect(reply.isError, reply.text).toBe(false)
    const answer = reply.data!['answer'] as Table
    expect(answer.table).toBe(true)
    expect(answer.rows).toHaveLength(12)
    expect(reply.text).toContain('12 routes (12 walked)')
    expect(reply.text).toContain('the nearest way out')
    const one = answer.rows[0]!
    const single = await b.call('grid_measure', { plan: 'hotel.json', what: 'route', room: one.from, to: 'outside' })
    const route = single.data!['answer'] as { length: number; exit: string; points: { x: number; y: number }[] }
    expect(one.length).toBeCloseTo(route.length, 9)
    expect(one.via.at(-1)!.via).toBe(route.exit)
    expect(one.points).toEqual(route.points)
  })

  it('many starts to a use, the nearest one each, with the person\'s own figure', async () => {
    b = bench({ 'hotel.json': hotel })
    const reply = await b.call('grid_measure', { plan: 'hotel.json', what: 'route', from_rooms: bedrooms.slice(0, 4), to_use: 'corridor', nearest: true, at_most: 3 })
    expect(reply.isError, reply.text).toBe(false)
    const answer = reply.data!['answer'] as Table
    expect(answer.rows).toHaveLength(4)
    expect(answer.rows.every((r) => r.to === 'corridor')).toBe(true)
    expect(answer.yours!.atMost).toBe(3)
    expect(reply.text).toContain('Your figure, at most 3')
  })

  it('as CSV, one row per route', async () => {
    b = bench({ 'hotel.json': hotel })
    const reply = await b.call('grid_measure', { plan: 'hotel.json', what: 'route', from_use: 'bedroom', to: 'outside', format: 'csv' })
    expect(reply.isError, reply.text).toBe(false)
    const lines = reply.text.trim().split('\n')
    expect(lines[0]).toBe('from id,from,to id,to,length m,narrowest,narrowest m,via,floors,your figure')
    // The header and a row per bedroom.
    expect(lines).toHaveLength(13)
    expect((reply.data!['answer'] as Table).csv).toBe(reply.text)
  })

  it('drawn with each route as an arrow and its length', async () => {
    b = bench({ 'hotel.json': hotel })
    const reply = await b.call('grid_measure', { plan: 'hotel.json', what: 'route', from_rooms: bedrooms.slice(0, 3), to: 'outside', picture: true })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.image).toBe(true)
    expect((reply.data!['answer'] as Table).picture).toEqual({ floor: 'l3', drawn: 3, notDrawn: [] })
    expect(reply.text).toContain('The picture draws 3 of the routes')
    // The plan is not written.
    expect(JSON.parse(readFileSync(join(b.folder, 'hotel.json'), 'utf8')).sketch).toBeUndefined()
  })

  it('refuses the table\'s arguments elsewhere, and arguments that do not go together', async () => {
    b = bench({ 'hotel.json': hotel })
    const cases: [Record<string, unknown>, string][] = [
      [{ what: 'room', room: bedrooms[0], nearest: true }, 'takes no table of routes'],
      [{ what: 'route', to_use: 'corridor' }, 'needs its starts'],
      [{ what: 'route', from_use: 'bedroom' }, 'needs its targets'],
      [{ what: 'route', from_use: 'bedroom', from_rooms: [bedrooms[0]], to: 'outside' }, 'starts one way'],
      [{ what: 'route', from_use: 'bedroom', to: 'outside', to_use: 'corridor' }, 'targets one way'],
      [{ what: 'route', from_use: 'bedroom', to: 'outside', start: 'door' }, 'are for one route'],
      [{ what: 'route', from_use: 'kitchen', to: 'outside' }, 'No room of use'],
      [{ what: 'route', from_rooms: ['nowhere'], to: 'outside' }, 'not a room of this plan'],
    ]
    for (const [args, words] of cases) {
      const reply = await b.call('grid_measure', { plan: 'hotel.json', ...args })
      expect(reply.isError, JSON.stringify(args)).toBe(true)
      expect(reply.text, JSON.stringify(args)).toContain(words)
    }
  })

  it('answers a single route as before when no table argument is given', async () => {
    b = bench({ 'hotel.json': hotel })
    const reply = await b.call('grid_measure', { plan: 'hotel.json', what: 'route', room: bedrooms[0], to: 'outside' })
    expect(reply.isError, reply.text).toBe(false)
    expect((reply.data!['answer'] as { table?: boolean }).table).toBeUndefined()
    expect(reply.text).toContain('Nearest way out')
  })
})
