/**
 * CMD-123: grid_measure what=sides gives a room's wall sides, their solid stretches and what lies
 * behind each, and where its beds' heads stand. A bedroom between a bathroom (north) and a hall
 * (west, with the door), a window in its east wall, and a bed whose head is on the bathroom wall.
 */
import { afterAll, describe, expect, it } from 'vitest'
import { bench } from './replay/harness'

const wall = (id: string, start: [number, number], end: [number, number], kind: 'exterior' | 'interior') => ({ id, start, end, thickness: 0.2, height: 2.7, kind })

const flat = {
  version: '1',
  units: 'm',
  walls: [
    wall('s', [0, 0], [7, 0], 'exterior'),
    wall('e', [7, 0], [7, 6], 'exterior'),
    wall('n', [7, 6], [0, 6], 'exterior'),
    wall('w', [0, 6], [0, 0], 'exterior'),
    wall('mid-a', [3, 0], [3, 4], 'interior'),
    wall('mid-b', [3, 4], [3, 6], 'interior'),
    wall('y4', [3, 4], [7, 4], 'interior'),
  ],
  rooms: [
    { id: 'hall', name: 'Hall', boundary: ['s', 'mid-a', 'mid-b', 'n', 'w'], use: 'corridor' },
    { id: 'bed', name: 'Bedroom', boundary: ['s', 'e', 'y4', 'mid-a'], use: 'bedroom' },
    { id: 'bath', name: 'Bathroom', boundary: ['y4', 'e', 'n', 'mid-b'], use: 'bathroom' },
  ],
  openings: [
    { id: 'bed-door', wall: 'mid-a', type: 'door', offset: 2.5, width: 0.9, height: 2.1, sill: 0 },
    { id: 'bed-win', wall: 'e', type: 'window', offset: 1, width: 1.2, height: 1.2, sill: 0.9 },
  ],
  items: [{ id: 'bed-1', kind: 'bed', at: [4, 2.9], size: [1.6, 2], turn: 180, height: 0.5 }],
}

interface Side { way: string; walls: string[]; solid: { from: number; to: number }[]; behind: { room: string | null }[] }

describe('grid_measure what=sides (CMD-123)', () => {
  const b = bench({ 'plan.json': flat })
  afterAll(() => b.close())

  it('gives each side, its solid stretches and what lies behind, and the bed\'s head', async () => {
    const reply = await b.call('grid_measure', { plan: 'plan.json', what: 'sides', room: 'bed' })
    expect(reply.isError, reply.text).toBe(false)
    const answer = (reply.data as { answer: { sides: Side[]; beds: { id: string; head: { solid: boolean; behind: { room: string | null }[] } }[] } }).answer
    expect(answer.sides).toHaveLength(4)
    const north = answer.sides.find((s) => s.way === 'north')!
    expect(north.behind.map((x) => x.room)).toEqual(['bath'])
    expect(answer.beds[0]!.head.solid).toBe(true)
    expect(answer.beds[0]!.head.behind.map((x) => x.room)).toEqual(['bath'])
    expect(reply.text).toContain('"Bathroom" (bathroom)')
    expect(reply.text).toContain('judges no layout')
  })

  it('needs a room, and takes no other argument', async () => {
    const none = await b.call('grid_measure', { plan: 'plan.json', what: 'sides' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('room')
    const stray = await b.call('grid_measure', { plan: 'plan.json', what: 'sides', room: 'bed', width: 1 })
    expect(stray.isError).toBe(true)
    expect(stray.text).toContain('what=sides takes room')
  })
})
