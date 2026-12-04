/**
 * CMD-139 (C40): a new wall that names the wall it replaces. A wall
 * replaced away from its place is compared as one wall and taken off under its own keys; a
 * `replaces` that cannot hold is in the check.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from './replay/harness'

type Part = { id: string; phase?: string; replaces?: string }
type PlanFile = { walls: Part[] }

const wall = (id: string, start: number[], end: number[], thickness = 0.2, extra: Record<string, unknown> = {}) => ({ id, start, end, thickness, height: 2.7, kind: 'exterior', ...extra })

/** One room, and a garden wall beside it taken down and built again 2 m further out. */
const GARDEN = {
  version: '1',
  walls: [
    wall('ws', [0, 0], [4, 0], 0.2, { phase: 'existing' }), wall('we', [4, 0], [4, 4], 0.2, { phase: 'existing' }),
    wall('wn', [4, 4], [0, 4], 0.2, { phase: 'existing' }), wall('ww', [0, 4], [0, 0], 0.2, { phase: 'existing' }),
    wall('g-old', [6, 0], [6, 4], 0.2, { phase: 'demolished', height: 1.5 }),
    wall('g', [8, 0], [8, 4], 0.25, { phase: 'new', height: 1.5, replaces: 'g-old' }),
  ],
  rooms: [{ id: 'a', name: 'Studio', use: 'living', boundary: ['ws', 'we', 'wn', 'ww'], phase: 'existing' }],
  openings: [{ id: 'd', wall: 'ws', type: 'door', offset: 1, width: 1, height: 2.1, phase: 'existing' }],
}

let b: Bench
beforeAll(() => {
  b = bench({})
})
afterAll(() => b.close())

const onDisk = (file: string): PlanFile => JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as PlanFile
async function ok(name: string, args: Record<string, unknown>) {
  const reply = await b.call(name, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

describe('a wall that names the wall it replaces (CMD-139)', () => {
  it('is no issue in the check when it names the demolished wall it rebuilds', async () => {
    b.write('r.json', { version: '1', walls: [wall('w', [0, 0], [5, 0], 0.3, { phase: 'new', replaces: 'w-before' }), wall('w-before', [0, 0], [5, 0], 0.2, { phase: 'demolished' })], rooms: [], openings: [] })
    const check = await ok('grid_check', { plan: 'r.json' })
    expect(check.text).not.toMatch(/wall\/replaces/)
    expect(onDisk('r.json').walls.map((w) => w.replaces)).toEqual(['w-before', undefined])
  })

  it('compares a wall replaced away from its place as one wall', async () => {
    b.write('g.json', GARDEN)
    const diff = await ok('grid_diff', { plan: 'g.json', since: 'phase' })
    expect(diff.text).toContain('Wall "g-old" is taken down and wall "g" replaces it, from 0.20 to 0.25 m thick.')
  })

  it('takes it off under its own keys, the floor where it stood made good', async () => {
    const takeoff = await ok('grid_takeoff', { plan: 'g.json', for: 'change' })
    const lines = (takeoff.data as { lines: { key: string; what: string; quantity: number }[] }).lines
    const down = lines.find((l) => l.key === 'demolish:wall:exterior:0.2:replaced')
    const up = lines.find((l) => l.key === 'new:wall:exterior:0.25:replacing')
    expect(down?.what).toBe('Walls taken down to be replaced, exterior 0.20 m thick')
    expect(up?.what).toBe('Walls built to replace others, exterior 0.25 m thick')
    expect(down?.quantity).toBeCloseTo(4 * 1.5, 6)
    expect(up?.quantity).toBeCloseTo(4 * 1.5, 6)
    expect(lines.find((l) => l.key === 'make_good:floor')?.quantity).toBeCloseTo(4 * 0.2, 6)
  })

  it('says a replaces that names no wall in the check', async () => {
    b.write('bad.json', { ...GARDEN, walls: GARDEN.walls.map((w) => (w.id === 'g' ? { ...w, replaces: 'g-gone' } : w)) })
    const check = await b.call('grid_check', { plan: 'bad.json', full: true })
    expect(check.text).toContain('wall/replaces')
  })
})
