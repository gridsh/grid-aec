/**
 * WRT-99: a garage given a use people live in says what it keeps: its vehicle doors, the step from
 * the garage slab beside it and the wall to it. Two 3 x 6 m bays side by side, the first with a
 * 4.9 m garage door and a person door, the second a step lower.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from '../../mcp/__tests__/replay/harness'

type Pair = [number, number]
const wall = (id: string, a: Pair, b: Pair, kind = 'interior') => ({ id, start: a, end: b, thickness: 0.1, height: 2.6, kind })

const house = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  version: '1',
  walls: [
    wall('s1', [0, 0], [5, 0], 'exterior'),
    wall('s2', [5, 0], [10, 0], 'exterior'),
    wall('e', [10, 0], [10, 6], 'exterior'),
    wall('n2', [10, 6], [5, 6], 'exterior'),
    wall('n1', [5, 6], [0, 6], 'exterior'),
    wall('w', [0, 6], [0, 0], 'exterior'),
    wall('mid', [5, 6], [5, 0]),
  ],
  rooms: [
    { id: 'bay-1', name: 'Garage', use: 'parking', boundary: ['s1', 'mid', 'n1', 'w'] },
    { id: 'bay-2', name: 'Carport', use: 'parking', boundary: ['s2', 'e', 'n2', 'mid'], floorOffset: -0.15 },
  ],
  openings: [
    { id: 'big', wall: 's1', type: 'door', kind: 'garage', offset: 0.05, width: 4.9, height: 2.1 },
    { id: 'side', wall: 'n1', type: 'door', offset: 1, width: 0.9, height: 2.1 },
  ],
  ...extra,
})

let b: Bench | undefined
afterAll(() => b?.close())
async function call(plan: Record<string, unknown>, args: Record<string, unknown>): Promise<Reply> {
  b?.close()
  b = bench({ 'p.json': plan })
  return b.call('grid_rename_room', { plan: 'p.json', ...args })
}

describe('a change of use from parking (WRT-99)', () => {
  it('names the vehicle door, the step and the wall to the remaining garage, and the living area', async () => {
    const reply = await call(house(), { room: 'bay-1', name: 'Home gym', use: 'other' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('"Home gym" was parking and keeps its vehicle doors: door "big", 4.90 m wide.')
    expect(reply.text).toContain('stands 0.15 m above the garage slab of "Carport", beside it along "mid"')
    expect(reply.text).toContain('is heated or cooled now: it is in the living area under air')
    expect(reply.data?.['converted']).toMatchObject({ fromParking: { vehicleDoors: ['big'], garages: [{ room: 'bay-2', walls: ['mid'], step: 0.15 }] } })
  })

  it('says nothing of doors or garages when there are none', async () => {
    const plan = house({ openings: [{ id: 'side', wall: 'n1', type: 'door', offset: 1, width: 0.9, height: 2.1 }], rooms: [{ id: 'bay-1', name: 'Garage', use: 'parking', boundary: ['s1', 'mid', 'n1', 'w'] }] })
    const reply = await call(plan, { room: 'bay-1', name: 'Home gym', use: 'other' })
    expect(reply.text).not.toContain('was parking')
  })

  it('says nothing when the room was not parking', async () => {
    const plan = house()
    ;(plan['rooms'] as Array<Record<string, unknown>>)[0]!['use'] = 'storage'
    const reply = await call(plan, { room: 'bay-1', use: 'other' })
    expect(reply.text).not.toContain('was parking')
  })
})
