/**
 * SHT-42: the brief's "clear_height" figure is measured to the lowest soffit over each room: a
 * downstand beam's underside, a services zone's, a lowered ceiling's or the ceiling, not the walls'
 * height.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import type { BriefLine } from '../lines'

let b: Bench | null = null
afterEach(() => {
  b?.close()
  b = null
})

const TEXT = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room deck "Parking deck" parking 15 x 10',
  'door d-in in deck south, centred, 0.9 wide',
  '',
].join('\n')

function planWith(beam: Record<string, unknown> | null, servicesZone?: number): unknown {
  const compiled = compileRoomsText(TEXT)
  expect(compiled.problems).toEqual([])
  const plan = JSON.parse(JSON.stringify(compiled.plan)) as Record<string, unknown> & { floors?: Array<Record<string, unknown>> }
  if (beam !== null) plan.grids = [{ id: 'g', origin: [0, 0], x: { spacing: [7.5, 7.5], beam }, y: { spacing: [10] } }]
  if (servicesZone !== undefined) plan.rooms = (plan.rooms as Array<Record<string, unknown>>).map((r) => ({ ...r, servicesZone }))
  return plan
}

async function clearLines(plan: unknown, value: number): Promise<BriefLine[]> {
  b = bench({ 'deck.json': plan })
  const reply = await b.call('grid_write_brief', { plan: 'deck.json', brief: { figures: { clear_height: { value, level: 'must', source: 'given', quote: '2.1 m clear under the beams' } } } })
  expect(reply.isError, reply.text).toBe(false)
  return (reply.data as { lines: BriefLine[] }).lines.filter((l) => l.wish === 'clear_height')
}

describe('SHT-42: the clear-height line', () => {
  it('is met under 0.5 m beams in a 2.6 m storey, asked 2.1 m', async () => {
    const lines = await clearLines(planWith({ depth: 0.5 }), 2.1)
    expect(lines.map((l) => l.state)).toEqual(['met'])
    expect(lines[0]!.text).toContain('lowest soffit')
  })

  it('misses under 0.6 m beams, naming the beam it is measured to', async () => {
    const lines = await clearLines(planWith({ depth: 0.6 }), 2.1)
    const missed = lines.filter((l) => l.state === 'missed')
    expect(missed).toHaveLength(1)
    expect(missed[0]).toMatchObject({ drawn: '2.00', parts: [{ kind: 'room', id: 'deck' }] })
    expect(missed[0]!.text).toMatch(/clear height .*2\.1.*drawn 2\.00 m to the underside of beam "g:\d@ground"/)
  })

  it('misses under a services zone deeper than the beams', async () => {
    const lines = await clearLines(planWith({ depth: 0.4 }, 0.7), 2.1)
    const missed = lines.filter((l) => l.state === 'missed')
    expect(missed).toHaveLength(1)
    expect(missed[0]!.drawn).toBe('1.90')
    expect(missed[0]!.text).toContain('the services zone of "deck"')
  })

  it('is measured to the ceiling where nothing hangs under it', async () => {
    const lines = await clearLines(planWith(null), 2.7)
    expect(lines.filter((l) => l.state === 'missed').map((l) => l.text)).toEqual([expect.stringMatching(/drawn 2\.60 m to its ceiling/)])
  })
})
