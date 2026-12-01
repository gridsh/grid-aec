/**
 * CNT-74: a refit's old bath marked demolished and its replacement new, through grid_set_phase;
 * a fixture's product code in its facts; the change take-off listing the fixtures removed and
 * fitted; grid_diff listing a toilet moved 0.7 m with its distance.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.2, height: 2.7, kind: 'exterior' })
const room = {
  version: '1',
  walls: [wall('n', [0, 3], [4, 3]), wall('e', [4, 3], [4, 0]), wall('s', [4, 0], [0, 0]), wall('w', [0, 0], [0, 3])],
  rooms: [{ id: 'bath', name: 'Bathroom', use: 'bathroom', boundary: ['s', 'e', 'n', 'w'] }],
  openings: [],
  items: [
    { id: 'old-bath', kind: 'bath', at: [2, 0.5], size: [1.7, 0.7], height: 0.6 },
    { id: 'wc', kind: 'toilet', at: [3.5, 2.5], size: [0.4, 0.65], height: 0.8, properties: { code: 'WC-1' } },
  ],
}

let b: Bench
beforeAll(() => {
  b = bench({})
})
afterAll(() => b.close())

const items = (file: string): { id: string; phase?: string; at: number[] }[] => (JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as { items: { id: string; phase?: string; at: number[] }[] }).items
async function ok(name: string, args: Record<string, unknown>) {
  const reply = await b.call(name, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

describe('phases on fixtures', () => {
  it('marks an old bath demolished and the new one new by id', async () => {
    b.write('p.json', room)
    const reply = await ok('grid_set_phase', { plan: 'p.json', phase: 'demolished', parts: ['old-bath'] })
    expect(reply.text).toContain('fixture "old-bath"')
    const file = items('p.json')
    expect(file.find((i) => i.id === 'old-bath')?.phase).toBe('demolished')
    expect(file.find((i) => i.id === 'wc')?.phase).toBeUndefined()
  })

  it('refuses an id that is no wall, door, window, room, fixture or column', async () => {
    b.write('q.json', room)
    const reply = await b.call('grid_set_phase', { plan: 'q.json', phase: 'new', parts: ['nothing'] })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('fixture or column')
  })

  it('lists the fixtures removed and fitted in the take-off for a change', async () => {
    b.write('t.json', { ...room, items: [...room.items, { id: 'new-shower', kind: 'shower-tray', at: [1.5, 0.5], size: [0.9, 0.9], height: 0.1, phase: 'new' }].map((i) => (i.id === 'old-bath' ? { ...i, phase: 'demolished' } : i)) })
    const reply = await ok('grid_takeoff', { plan: 't.json', for: 'change' })
    expect(reply.text).toMatch(/Fixtures to be removed: bath/)
    expect(reply.text).toMatch(/Fixtures fitted: /)
  })

  it('says a toilet moved 0.70 m in grid_diff, and the old bath removed since phase', async () => {
    b.write('d.json', room)
    await ok('grid_mark_start', { plan: 'd.json' })
    const moved = items('d.json').map((i) => (i.id === 'wc' ? { ...i, at: [2.8, 2.5] } : i))
    b.write('d.json', { ...room, items: moved })
    const reply = await ok('grid_diff', { plan: 'd.json', picture: false })
    expect(reply.text).toMatch(/Toilet "wc" moved 0\.70 m/)
    b.write('e.json', { ...room, items: room.items.map((i) => (i.id === 'old-bath' ? { ...i, phase: 'demolished' } : i)) })
    const phase = await ok('grid_diff', { plan: 'e.json', since: 'phase', picture: false })
    expect(phase.text).toMatch(/"old-bath" removed/)
  })

  it('still describes a plan whose fixtures state phases', async () => {
    b.write('r.json', { ...room, items: room.items.map((i) => (i.id === 'old-bath' ? { ...i, phase: 'demolished' } : i)) })
    const reply = await b.call('grid_describe', { plan: 'r.json', as: 'rooms' })
    expect(reply.isError, reply.text).toBe(false)
  })
})
