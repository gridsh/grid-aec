/**
 * CMD-78: grid_schedule of=openings with compare: the openings existing against proposed, against
 * the plan's own state before its work, a marker, or the survey kept as its own plan file.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { refurbishmentRaw } from '@ongrid/floorplan/test-support/phases'
import { bench, type Bench, type Reply } from './replay/harness'

const WALLS = [
  { id: 's', start: [0, 0], end: [6, 0], thickness: 0.3, height: 3, kind: 'exterior' },
  { id: 'e', start: [6, 0], end: [6, 4], thickness: 0.3, height: 3, kind: 'exterior' },
  { id: 'n', start: [6, 4], end: [0, 4], thickness: 0.3, height: 3, kind: 'exterior' },
  { id: 'w', start: [0, 4], end: [0, 0], thickness: 0.3, height: 3, kind: 'exterior' },
]
const SURVEY = {
  version: '1',
  north: 0,
  walls: WALLS,
  rooms: [{ id: 'hall', name: 'Hall', boundary: ['s', 'e', 'n', 'w'] }],
  openings: [
    { id: 'door', wall: 's', type: 'door', offset: 2, width: 1, height: 2 },
    { id: 'west-window', wall: 'n', type: 'window', offset: 4, width: 1, height: 1.5, sill: 0.9 },
    { id: 'east-window', wall: 'n', type: 'window', offset: 1, width: 1, height: 1.5, sill: 0.9, properties: { blocked: true } },
  ],
}
const PROPOSAL = {
  ...SURVEY,
  openings: [
    { id: 'D1', wall: 's', type: 'door', offset: 1.9, width: 1.2, height: 2 },
    { id: 'W1', wall: 'n', type: 'window', offset: 4, width: 1, height: 1.5, sill: 0.9, properties: { blocked: true } },
    { id: 'W2', wall: 'n', type: 'window', offset: 1, width: 1, height: 1.5, sill: 0.9 },
    { id: 'W3', wall: 'e', type: 'window', offset: 1.5, width: 1, height: 1, sill: 1 },
  ],
}

let b: Bench
beforeAll(() => {
  b = bench({ 'refurb.json': refurbishmentRaw(), 'survey.json': SURVEY, 'proposal.json': PROPOSAL, 'marked.json': SURVEY })
})
afterAll(() => b.close())

async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_schedule', args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

type Row = { id: string; status: string; existing: { id: string } | null; change: number; face: string }

describe('grid_schedule of=openings compare (CMD-78)', () => {
  it('sets a plan against its own state before its work', async () => {
    const reply = await ok({ plan: 'refurb.json', of: 'openings', compare: 'phase' })
    expect(reply.text).toContain('Openings, existing (the plan before its work) against proposed ("refurb.json")')
    expect(reply.text).toMatch(/D1 door "d-bath", "Ground floor", inside, Bathroom ↔ Living room: 0\.70 m wide × 2\.10 m high → 0\.90 m wide × 2\.10 m high; hole 1\.47 m² → 1\.89 m² \(\+0\.42 m²\), widened/)
    expect(reply.text).toContain('By face:')
    expect(reply.text).toContain('By status:')
    const rows = reply.data!['rows'] as Row[]
    expect(rows.find((r) => r.id === 'win-south-old')?.status).toBe('blocked')
    expect(rows.find((r) => r.id === 'd-kitchen')?.status).toBe('removed')
    expect(reply.text).toMatch(/E-W\d window "win-south-old", "Ground floor", south face, Living room ↔ outside: 1\.20 m wide × 1\.20 m high, sill 0\.90 m → none; hole 1\.44 m² → 0\.00 m² \(−1\.44 m²\), blocked/)
    expect(reply.data!['compare']).toEqual({ kind: 'phase' })
  })

  it('sets the plan against the survey kept as its own file, paired by place', async () => {
    const reply = await ok({ plan: 'proposal.json', of: 'openings', compare: 'survey.json' })
    const rows = reply.data!['rows'] as Row[]
    expect(rows.map((r) => [r.id, r.existing?.id ?? null, r.status])).toEqual([
      ['D1', 'door', 'widened'],
      ['W1', 'west-window', 'blocked'],
      ['W2', 'east-window', 'reopened'],
      ['W3', null, 'new'],
    ])
    expect(reply.text).toContain('against proposed ("proposal.json")')
    expect(reply.text).toContain('file "survey.json"')
    expect(reply.text).toContain('In all: 4 openings, hole 3.50 m² → 4.90 m² (+1.40 m²).')
    expect(reply.data!['total']).toMatchObject({ before: 3.5, after: 4.9, change: 1.4 })
  })

  it('sets the plan against a marker', async () => {
    expect((await b.call('grid_mark_start', { plan: 'marked.json', name: 'survey' })).isError).toBe(false)
    b.write('marked.json', PROPOSAL)
    const reply = await ok({ plan: 'marked.json', of: 'openings', compare: 'survey' })
    expect(reply.text).toContain('marker "survey"')
    expect((reply.data!['rows'] as Row[]).map((r) => r.status)).toEqual(['widened', 'blocked', 'reopened', 'new'])
  })

  it('gives the rows and totals as CSV', async () => {
    const reply = await ok({ plan: 'proposal.json', of: 'openings', compare: 'survey.json', format: 'csv' })
    expect(reply.text.split('\n')[0]).toContain('area m2 before,area m2 after,area m2 change,status')
    expect(reply.text).toMatch(/\nopening,4,W3,W3,window,.*,east,.*,new\n/)
  })

  it('answers in Spanish when asked', async () => {
    const reply = await ok({ plan: 'proposal.json', of: 'openings', compare: 'survey.json', language: 'es' })
    expect(reply.text).toContain('frente a proyectados')
    expect(reply.text).toContain('reabierto')
  })

  it('refuses compare with another of, with state, and by phase on a plan with no phase', async () => {
    const other = await b.call('grid_schedule', { plan: 'proposal.json', of: 'rooms', compare: 'survey.json' })
    expect(other.isError).toBe(true)
    expect(other.text).toContain('of=openings only')
    const state = await b.call('grid_schedule', { plan: 'refurb.json', of: 'openings', compare: 'phase', state: 'after' })
    expect(state.isError).toBe(true)
    expect(state.text).toContain('leave state out')
    const none = await b.call('grid_schedule', { plan: 'survey.json', of: 'openings', compare: 'phase' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('states no phase')
    const missing = await b.call('grid_schedule', { plan: 'survey.json', of: 'openings', compare: 'nowhere.json' })
    expect(missing.isError).toBe(true)
  })
})
