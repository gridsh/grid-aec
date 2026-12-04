/**
 * CMD-96: the furniture placed in a plan takes its floor from the free floor beside the fixtures,
 * by default, and the rules of the measures that keep clear of what stands name what they kept
 * clear of, counted by kind, never saying the plan holds no furniture when it does.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

/** A lounge 10 × 6 m with a door in from the west, and a shower room 3 m wide east of it, a door between. */
function plan(items?: unknown[]): unknown {
  const wall = (id: string, start: number[], end: number[], kind = 'exterior') => ({ id, start, end, thickness: 0.2, height: 2.7, kind })
  return {
    version: '1',
    units: 'm',
    walls: [
      wall('s1', [0, 0], [10, 0]),
      wall('s2', [10, 0], [13, 0]),
      wall('e', [13, 0], [13, 6]),
      wall('n2', [13, 6], [10, 6]),
      wall('n1', [10, 6], [0, 6]),
      wall('w', [0, 6], [0, 0]),
      wall('mid', [10, 0], [10, 6], 'interior'),
    ],
    rooms: [
      { id: 'lounge', name: 'Lounge', boundary: ['s1', 'mid', 'n1', 'w'], use: 'living' },
      { id: 'showers', name: 'Showers', boundary: ['s2', 'e', 'n2', 'mid'], use: 'bathroom' },
    ],
    openings: [
      { id: 'front', wall: 'w', type: 'door', offset: 0.5, width: 1.4, height: 2.1 },
      { id: 'd', wall: 'mid', type: 'door', offset: 4.3, width: 1.4, height: 2.1 },
    ],
    ...(items === undefined ? {} : { items }),
  }
}

const SHOWER = { id: 'sh', kind: 'shower', at: [12, 1], size: [0.9, 0.9], height: 2 }
const SOFAS = [0, 1, 2, 3].map((i) => ({ id: `sofa${i}`, kind: 'sofa', at: [2 + i * 2, 2.5], size: [1.8, 0.9], height: 0.8 }))
const CHAIRS = [{ id: 'c1', kind: 'chair', at: [3, 4], size: [0.5, 0.5], height: 0.9 }, { id: 'c2', kind: 'chair', at: [5, 4], size: [0.5, 0.5], height: 0.9 }]
const RUG = { id: 'rug', kind: 'rug', at: [7, 4], size: [2, 1.5], height: 0.01 }
/** Three sofas on end across the lounge, leaving 0.4 m at the north wall: no 1.2 m way past them. */
const BARRIER = [0.9, 2.7, 4.5].map((y, i) => ({ id: `b${i}`, kind: 'sofa', at: [5, y], size: [1.8, 0.9], height: 0.8, turn: 90 }))

let b: Bench
beforeAll(() => {
  b = bench({
    'empty.json': plan(),
    'fitted.json': plan([SHOWER]),
    'lounge.json': plan([SHOWER, ...SOFAS, ...CHAIRS, RUG]),
    'barrier.json': plan([SHOWER, ...BARRIER]),
  })
})
afterAll(() => b.close())

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

interface RoomFigures { id: string; net: number; free?: number; fixtures?: number; furniture?: number }
const roomsOf = (reply: Reply): RoomFigures[] => (reply.data!['floors'] as { rooms: RoomFigures[] }[])[0]!.rooms

describe('free floor with the furniture taken off (grid_areas)', () => {
  it('takes the sofas and chairs off the lounge, not the rug, and gives the furniture apart', async () => {
    const reply = await ok('grid_areas', { plan: 'lounge.json' })
    const lounge = roomsOf(reply).find((r) => r.id === 'lounge')!
    const furniture = 4 * 1.8 * 0.9 + 2 * 0.5 * 0.5
    expect(lounge.fixtures).toBe(0)
    expect(lounge.furniture).toBeCloseTo(furniture, 6)
    expect(lounge.free).toBeCloseTo(lounge.net - furniture, 6)
    expect(reply.text).toMatch(/"Lounge" \(living\): .*free floor 49\.86 m² \(furniture stands on 6\.98 m²\)/)
    // The shower room's fixtures read as before.
    expect(reply.text).toMatch(/"Showers" \(bathroom\): .*free floor 15\.43 m² \(fixtures stand on 0\.81 m²\)/)
  })

  it('adds up in all, names what was taken off by kind, and gives the free floor with the furniture left in', async () => {
    const reply = await ok('grid_areas', { plan: 'lounge.json' })
    const data = reply.data! as { net: number; free: number; fixtures: number; furniture: number; takenOff: Record<string, number> }
    expect(data.free + data.fixtures + data.furniture).toBeCloseTo(data.net, 6)
    expect(data.takenOff).toEqual({ shower: 1, sofa: 4, chair: 2 })
    expect(reply.text).toContain('Free floor: 65.29 m², the net less the 7.79 m² taken by 1 shower, 2 chairs, 4 sofas.')
    expect(reply.text).toContain('The furniture alone stands on 6.98 m²; with it left in, the free floor is 72.27 m².')
    expect(reply.text).toContain("Free floor is a room's net area less the floor its fixtures and furniture stand on")
    expect(reply.text).not.toContain('which the plan does not hold')
  })

  it('reads a plan with fixtures only as before, with no furniture figure', async () => {
    const reply = await ok('grid_areas', { plan: 'fitted.json' })
    expect(reply.data).not.toHaveProperty('furniture')
    expect(roomsOf(reply).find((r) => r.id === 'lounge')).not.toHaveProperty('free')
    expect(reply.text).toContain('Free floor: 72.27 m², the net less the 0.81 m² taken by 1 shower.')
    expect(reply.text).not.toContain('The furniture alone')
  })
})

describe('the way for a body past the furniture (grid_measure)', () => {
  it('keeps clear of the furniture, and says so by kind, never that the plan holds none', async () => {
    const reply = await ok('grid_measure', { plan: 'lounge.json', what: 'route', room: 'showers', to: 'outside', width: 1.2 })
    expect(reply.text).toContain('clear of the fixtures, furniture and columns the plan holds (1 shower, 2 chairs, 4 sofas)')
    expect(reply.text).toContain('Each room on the way, clear of its fixtures and furniture:')
    expect(reply.text).toContain('the way for a body keeps clear of what stands')
    expect(reply.text).not.toMatch(/furniture[^.;]*not in the plan|holds no furniture/)
    expect(reply.data!['rule']).toContain('measured in the empty room')
  })

  it('finds no 1.2 m way past sofas set across the lounge, where the empty lounge has one', async () => {
    const through = async (file: string): Promise<unknown> => ((await ok('grid_measure', { plan: file, what: 'route', room: 'showers', to: 'outside', width: 1.2 })).data!['answer'] as { through: unknown }).through
    expect(await through('empty.json')).toBe(true)
    expect(await through('barrier.json')).toBe(false)
  })

  it('says the plan holds no furniture only when it holds none', async () => {
    const fitted = await ok('grid_measure', { plan: 'fitted.json', what: 'use', room: 'showers' })
    expect(fitted.text).toContain('(1 shower); the plan holds no furniture')
    const lounge = await ok('grid_measure', { plan: 'lounge.json', what: 'use', room: 'lounge' })
    expect(lounge.text).toContain('(1 shower, 2 chairs, 4 sofas); a rug lies underfoot')
    expect(lounge.text).not.toContain('holds no furniture')
  })
})
