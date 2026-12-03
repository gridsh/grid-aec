/**
 * VEW-118, as an agent meets it: `grid_view kind=roof` draws every roof from above and says what it
 * draws, in words and data; a plan with no roof to draw is refused, and so is an argument the roof
 * plan does not take. The plan file is never changed.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

type Raw = Record<string, unknown>

const wall = (id: string, start: number[], end: number[]): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 2.7 })

function hipped(): Raw {
  const walls = [wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 6]), wall('n', [8, 6], [0, 6]), wall('w', [0, 6], [0, 0])]
  return {
    name: 'Hipped cottage',
    floors: [{ id: 'ground', name: 'Ground', level: 0, roof: { shape: 'hip', pitch: 35, eaves: 2.7, overhang: 0.4, rooflights: [{ id: 'rl1', at: [4, 1.2], width: 0.8, length: 1 }] } }],
    walls,
    rooms: [{ id: 'r', name: 'Hall', boundary: ['s', 'e', 'n', 'w'], use: 'living' }],
    openings: [],
  }
}

let b: Bench
beforeAll(() => {
  b = bench({ 'hip.json': hipped(), 'empty.json': { walls: [], rooms: [], openings: [] } })
})
afterAll(() => b.close())

describe('grid_view kind=roof (VEW-118)', () => {
  it('draws the roof plan and says what it draws', async () => {
    const before = readFileSync(join(b.folder, 'hip.json'), 'utf8')
    const reply = await b.call('grid_view', { plan: 'hip.json', kind: 'roof' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.image).toBe(true)
    expect(reply.text).toContain('Roof plan, working')
    expect(reply.text).toContain('"Ground" (ground): hip at 35°')
    expect(reply.text).toContain('1 ridge, 4 hips, 4 eaves lines')
    expect(reply.text).toContain('(4 arrows)')
    expect(reply.text).toContain('1 rooflight')
    const roof = reply.data!['roof'] as { roofs: { floor: string; shape: string; rooflights: string[] }[]; lines: Record<string, number>; falls: unknown[] }
    expect(roof.roofs).toEqual([expect.objectContaining({ floor: 'ground', shape: 'hip', rooflights: ['rl1'] })])
    expect(roof.lines['hip']).toBe(4)
    expect(roof.falls).toHaveLength(4)
    expect(reply.data!['kind']).toBe('roof')
    expect(readFileSync(join(b.folder, 'hip.json'), 'utf8')).toBe(before)
  })

  it('refuses a plan with no roof to draw, and an argument it does not take', async () => {
    const empty = await b.call('grid_view', { plan: 'empty.json', kind: 'roof' })
    expect(empty.isError).toBe(true)
    const side = await b.call('grid_view', { plan: 'hip.json', kind: 'roof', side: 'north' })
    expect(side.isError).toBe(true)
    expect(side.text).toContain('kind=roof takes look')
  })
})
