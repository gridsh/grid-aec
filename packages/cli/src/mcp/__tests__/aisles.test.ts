/**
 * CMD-115: grid_measure what=aisles through the tool server: every aisle between two rows of racks
 * with its kind and narrowest point, each row's ends, the person's figures; a stray argument refused.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.1, height: 3, kind: 'exterior' })
const rack = (id: string, x: number, y: number, turn: number) => ({ id, kind: 'rack', at: [x, y], size: [0.6, 1.2], height: 2, turn })

const PLAN = {
  version: '1',
  units: 'm',
  walls: [wall('s', [0, 0], [10, 0]), wall('e', [10, 0], [10, 8]), wall('n', [0, 8], [10, 8]), wall('w', [0, 8], [0, 0])],
  rooms: [{ id: 'hall', name: 'Data hall', boundary: ['s', 'e', 'n', 'w'] }],
  openings: [],
  items: [
    ...[0, 1, 2, 3].map((i) => rack(`a${i + 1}`, 2.3 + 0.6 * i, 1.6, 0)),
    ...[0, 1, 2, 3].map((i) => rack(`b${i + 1}`, 2.3 + 0.6 * i, 3.8, 180)),
  ],
}

let b: Bench
beforeAll(() => {
  b = bench({ 'hall.json': PLAN })
})
afterAll(() => b.close())

describe('grid_measure what=aisles (CMD-115)', () => {
  it('gives the cold aisle between the two rows and each row\'s ends, against the person\'s figures', async () => {
    const reply = await b.call('grid_measure', { plan: 'hall.json', what: 'aisles', width: 1.2, clearance: 1 })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('Aisle 1, between row 1 and row 2: the fronts face it (a cold aisle')
    expect(reply.text).toContain('1.00 m at its narrowest, short of your 1.20 m by 0.20 m')
    const answer = (reply.data as { answer: { aisles: { kind: string; narrowest: number; short: boolean }[]; rows: { ends: { clear: number }[] }[] } }).answer
    expect(answer.aisles).toHaveLength(1)
    expect(answer.aisles[0]).toMatchObject({ kind: 'fronts', narrowest: 1, short: true })
    expect(answer.rows).toHaveLength(2)
    expect(answer.rows[0]!.ends[0]!.clear).toBeCloseTo(1.95, 6)
  })

  it('refuses an argument aisles does not take', async () => {
    const reply = await b.call('grid_measure', { plan: 'hall.json', what: 'aisles', depth: 2 })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('what=aisles takes room, floor, width, clearance')
  })
})
