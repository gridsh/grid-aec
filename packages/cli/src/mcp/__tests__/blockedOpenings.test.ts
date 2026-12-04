/**
 * CMD-87: a blocked-up window recorded on a survey (the fact `blocked: true`) and reopened by the
 * proposal. Reopening it on a plan with phases is work: its blocked self is kept, to be
 * demolished, the open one is new in its place, and the change take-off says the infill is taken
 * out and a new window goes in, never that a window is demolished. The window schedule by type,
 * what a supplier reads, leaves a blocked one out.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planChange } from '../../quantities/change'
import { bench, type Bench, type Reply } from './replay/harness'

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, kind: 'exterior', phase: 'existing' })
const blocked = { properties: { blocked: true } }

/** One room surveyed: its front door, an open window and two blocked-up windows on the south. */
const survey = () => ({
  version: '1',
  walls: [wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 4]), wall('n', [8, 4], [0, 4]), wall('w', [0, 4], [0, 0])],
  rooms: [{ id: 'shop', name: 'Shop', use: 'retail', boundary: ['s', 'e', 'n', 'w'], phase: 'existing' }],
  openings: [
    { id: 'door', wall: 'n', type: 'door', offset: 3.5, width: 1, height: 2.1, phase: 'existing' },
    { id: 'w1', wall: 's', type: 'window', offset: 0.5, width: 1.2, height: 1.5, sill: 0.9, phase: 'existing' },
    { id: 'w2', wall: 's', type: 'window', offset: 3, width: 1.2, height: 1.5, sill: 0.9, phase: 'existing', ...blocked },
    { id: 'w3', wall: 's', type: 'window', offset: 5.5, width: 1.2, height: 1.5, sill: 0.9, phase: 'existing', ...blocked },
  ],
})

let b: Bench
beforeAll(() => {
  b = bench({ 'survey.json': survey() })
})
afterAll(() => b.close())

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
const onDisk = (file: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(b.folder, file), 'utf8')))
const keys = (plan: FloorPlan): string[] => planChange(plan).lines.map((l) => l.key)

describe('blocked-up openings reopened as work (CMD-87)', () => {
  it('holds a plan that only records them blocked to no work', () => {
    expect(planChange(parseFloorPlan(survey())).lines).toEqual([])
  })

  it('leaves blocked windows out of the window schedule by type', async () => {
    const reply = await ok('grid_schedule', { plan: 'survey.json', of: 'windows' })
    expect(reply.data!['count']).toBe(1)
    const rows = reply.data!['rows'] as { marks: string[]; items: { id: string }[] }[]
    expect(rows.flatMap((r) => r.items.map((i) => i.id))).toEqual(['w1'])
  })

  it('reopens one by taking its fact out: its blocked self demolished, an open window new', async () => {
    b.write('reopen.json', survey())
    const reply = await ok('grid_set_facts', { plan: 'reopen.json', parts: ['w2'], unset: ['blocked'] })
    expect(reply.text).toContain('w2-before')
    const plan = onDisk('reopen.json')
    const old = plan.openings.find((o) => o.id === 'w2-before')!
    expect(old).toMatchObject({ phase: 'demolished', offset: 3, width: 1.2, properties: { blocked: true } })
    const now = plan.openings.find((o) => o.id === 'w2')!
    expect(now.phase).toBe('new')
    expect(now.properties?.['blocked']).toBeUndefined()

    const lines = planChange(plan).lines
    const infill = lines.find((l) => l.key === 'demolish:infill:exterior:0.3')!
    expect(infill).toMatchObject({ list: 'demolish', unit: 'm2' })
    expect(infill.quantity).toBeCloseTo(1.2 * 1.5, 6)
    expect(lines.find((l) => l.key === 'new:window:1.2x1.5')?.quantity).toBe(1)
    // No window is demolished, no hole is cut and no infill is put back: the hole was there.
    expect(keys(plan).filter((k) => k.startsWith('demolish:window') || k.startsWith('demolish:cut') || k.startsWith('make_good:infill') || k.startsWith('new:lintel'))).toEqual([])
  })

  it('blocks one up as work: the open window demolished and filled in, no new window', async () => {
    b.write('block.json', survey())
    await ok('grid_set_facts', { plan: 'block.json', parts: ['w1'], set: { blocked: true } })
    const plan = onDisk('block.json')
    expect(plan.openings.find((o) => o.id === 'w1-before')).toMatchObject({ phase: 'demolished' })
    expect(plan.openings.find((o) => o.id === 'w1')).toMatchObject({ phase: 'new', properties: { blocked: true } })
    const lines = planChange(plan).lines
    expect(lines.find((l) => l.key === 'demolish:window:1.2x1.5')?.quantity).toBe(1)
    expect(lines.find((l) => l.key === 'make_good:infill:exterior:0.3')?.quantity).toBeCloseTo(1.2 * 1.5, 6)
    expect(keys(plan).filter((k) => k.startsWith('new:'))).toEqual([])
  })

  it('takes a blocked opening in a wall to be demolished as part of the wall', () => {
    const raw = survey()
    const plan = parseFloorPlan({ ...raw, walls: raw.walls.map((w) => (w.id === 's' ? { ...w, phase: 'demolished' } : w)), openings: raw.openings.map((o) => (o.wall === 's' ? { ...o, phase: 'demolished' } : o)) })
    const lines = planChange(plan).lines
    // The wall's area less the open window only; the blocked windows come down with it.
    expect(lines.find((l) => l.key === 'demolish:wall:exterior:0.3')?.quantity).toBeCloseTo(8 * 2.7 - 1.2 * 1.5, 6)
    expect(lines.find((l) => l.key === 'demolish:window:1.2x1.5')?.quantity).toBe(1)
    expect(keys(plan).filter((k) => k.includes('infill'))).toEqual([])
  })
})
