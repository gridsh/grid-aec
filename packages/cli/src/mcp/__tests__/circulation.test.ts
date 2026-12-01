/**
 * ARE-127: grid_measure what=loop, what=deadends and what=carry through the tool server: a ward
 * floor of four corridors round a core, a ward off the south corridor and a door out at each end
 * of the south corridor.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const PLAN = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'room s "South corridor" corridor polygon 0,0 8.2,0 8.2,2.4 0,2.4',
  'room n "North corridor" corridor polygon 0,6.6 8.2,6.6 8.2,8.6 0,8.6',
  'room w "West corridor" corridor polygon 0,2.5 2,2.5 2,6.5 0,6.5',
  'room e "East corridor" corridor polygon 6.2,2.5 8.2,2.5 8.2,6.5 6.2,6.5',
  'room core "Staff base" staff polygon 2.1,2.5 6.1,2.5 6.1,6.5 2.1,6.5',
  'room ward "Ward" ward polygon 0,-5.1 8.2,-5.1 8.2,-0.1 0,-0.1',
  'door d-sw between s and w, 0.5 from west, 1.0 wide',
  'door d-wn between w and n, 0.5 from west, 1.0 wide',
  'door d-ne between n and e, 0.5 from east, 1.0 wide',
  'door d-es between e and s, 0.5 from east, 1.0 wide',
  'door d-core between s and core, centred, 0.9 wide',
  'door d-ward between s and ward, centred, 1.3 wide',
  'door out-w in s west, centred, 1.2 wide',
  'door out-e in s east, centred, 1.2 wide',
]

let b: Bench
async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_measure', { plan: 'ward.json', ...args })
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(async () => {
  b = bench({})
  const written = await b.call('grid_write_rooms', { plan: 'ward.json', rooms: PLAN.join('\n') })
  expect(written.isError, written.text).toBe(false)
})
afterAll(() => b.close())

describe('laps, dead ends and a body carried (ARE-127)', () => {
  it('gives the lap round the staff base from the north corridor', async () => {
    const reply = await ok({ what: 'loop', room: 'n' })
    const laps = (reply.data as { answer: { laps: { rooms: string[]; length: number }[] } }).answer.laps
    expect(laps).toHaveLength(1)
    expect(new Set(laps[0]!.rooms)).toEqual(new Set(['n', 'e', 's', 'w']))
    expect(reply.text).toContain('once round')
    expect(reply.text).toContain('Grid applies no rule')
  })

  it('gives each room its dead end, the ward\'s two ways parting in the south corridor', async () => {
    const reply = await ok({ what: 'deadends' })
    const rooms = (reply.data as { answer: { rooms: { room: string; deadEnd: number; partIn: string | null }[] } }).answer.rooms
    const ward = rooms.find((r) => r.room === 'ward')!
    expect(ward.partIn).toBe('s')
    expect(ward.deadEnd).toBeGreaterThan(4)
    // Round the ring the north corridor has two ways out with no doorway in common, though its two
    // nearest ways both go by the east corridor.
    expect(rooms.find((r) => r.room === 'n')).toMatchObject({ deadEnd: 0, partIn: 'n' })
    expect(rooms[0]!.room).toBe('ward')
    expect(reply.text).toContain('The longest dead end is')
  })

  it('carries a 2.3 m by 1.0 m bed out of the ward, and refuses a body with no length', async () => {
    const reply = await ok({ what: 'carry', room: 'ward', to: 'outside', length: 2.3, width: 1.0 })
    expect((reply.data as { answer: { way: { passes: boolean } } }).answer.way.passes).toBe(true)
    expect(reply.text).toContain('It gets through every doorway on the way.')
    const refused = await b.call('grid_measure', { plan: 'ward.json', what: 'carry', room: 'ward', to: 'outside', width: 1.0 })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('needs length and width')
    const stray = await b.call('grid_measure', { plan: 'ward.json', what: 'loop', length: 2 })
    expect(stray.isError).toBe(true)
  })
})
