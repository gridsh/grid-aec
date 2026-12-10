/**
 * CNT-66: grid_measure what=beds, every side of every bed in every bay in one call, through the
 * tool server: against each bed's own clear floor from the library, then against the person's
 * figures from the brief, which win; one bay with room; the brief's lines for the two figures;
 * and the refusal of an argument it does not take.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { approvalWords } from '@ongrid/rules'
import { bench, type Bench, type Reply } from './replay/harness'
import type { BriefLine } from '../../brief/lines'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.1, height: 3, kind: 'exterior' })

/** Two rooms side by side: an ICU 8 × 6 with two clinical beds, and a recovery room 4 × 6 with one. */
function unit(): unknown {
  return {
    version: '1',
    units: 'm',
    walls: [wall('s1', [0, 0], [8, 0]), wall('s2', [8, 0], [12, 0]), wall('e', [12, 0], [12, 6]), wall('n2', [12, 6], [8, 6]), wall('n1', [8, 6], [0, 6]), wall('w', [0, 6], [0, 0]), wall('m', [8, 0], [8, 6])],
    rooms: [
      { id: 'icu', name: 'ICU', boundary: ['s1', 'm', 'n1', 'w'] },
      { id: 'rec', name: 'Recovery', boundary: ['s2', 'e', 'n2', 'm'] },
    ],
    openings: [],
    items: [
      { id: 'b1', library: 'clinical-bed', at: [2, 1.15] },
      { id: 'b2', library: 'hospital-bed', at: [4.5, 1.15] },
      { id: 'b3', library: 'clinical-bed', at: [10, 1.15] },
    ],
  }
}

let b: Bench
beforeAll(() => {
  b = bench({ 'unit.json': unit() })
})
afterAll(() => b.close())

async function beds(args: Record<string, unknown> = {}): Promise<Reply> {
  const reply = await b.call('grid_measure', { plan: 'unit.json', what: 'beds', ...args })
  expect(reply.isError, reply.text).toBe(false)
  expect(reply.text).not.toContain('General guidance')
  expect(approvalWords(reply.text)).toEqual([])
  return reply
}

type Side = { side: string; way: string; clear: number; bound: { kind: string; id: string | null }; figure: number | null; from: string | null; short: boolean }
type Bed = { id: string; bay: string; sides: Side[] }
const answer = (reply: Reply) => reply.data!['answer'] as { beds: Bed[]; short: { bed: string; side: string }[]; brief: string | null }
const sideOf = (reply: Reply, bed: string, side: string): Side => answer(reply).beds.find((x) => x.id === bed)!.sides.find((s) => s.side === side)!

describe('CNT-66: grid_measure what=beds', () => {
  it('gives every side of every bed in every bay, against the clear floor each bed keeps from the library', async () => {
    const reply = await beds()
    expect(answer(reply).beds.map((x) => [x.id, x.bay])).toEqual([['b1', 'icu'], ['b2', 'icu'], ['b3', 'rec']])
    expect(answer(reply).brief).toBeNull()
    expect(sideOf(reply, 'b1', 'left')).toMatchObject({ way: 'west', figure: 1.2, from: 'library', short: false })
    expect(sideOf(reply, 'b1', 'right')).toMatchObject({ bound: { kind: 'item', id: 'b2' }, short: false })
    expect(answer(reply).short).toEqual([])
    expect(reply.text).toContain('"ICU", floor "ground" (2):')
    expect(reply.text).toContain('"Recovery", floor "ground" (1):')
    expect(reply.text).toContain("at least its library entry's 1.20 m")
    expect(reply.text).toContain('Nothing here is a rule from any code or standard.')
  })

  it('sets the beds against the person\'s own figures once the brief gives them, for the rooms they are for', async () => {
    const brief = {
      figures: {
        bed_side_clear: { value: 2, rooms: ['ICU'], level: 'must', source: 'given', quote: '2.0 m each side of an ICU bed' },
        bed_foot_clear: { value: 2.3, level: 'must', source: 'given', quote: '2.3 m at the foot' },
      },
    }
    const written = await b.call('grid_write_brief', { plan: 'unit.json', brief })
    expect(written.isError, written.text).toBe(false)
    const lines = (written.data as { lines: BriefLine[] }).lines
    const side = lines.filter((l) => l.where === 'figures.bed_side_clear')
    expect(side.map((l) => l.state)).toEqual(['missed', 'missed', 'missed'])
    expect(side.map((l) => l.text).join('\n')).toContain('in "ICU", its left, bed side clear')
    expect(lines.filter((l) => l.where === 'figures.bed_foot_clear').map((l) => l.state)).toEqual(['met'])

    const reply = await beds()
    expect(answer(reply).brief).toBe('unit.brief.json')
    expect(sideOf(reply, 'b1', 'left')).toMatchObject({ figure: 2, from: 'person', short: true })
    expect(sideOf(reply, 'b1', 'foot')).toMatchObject({ figure: 2.3, from: 'person', short: false })
    // The side figure is for the ICU only: the recovery bed keeps its own.
    expect(sideOf(reply, 'b3', 'left')).toMatchObject({ figure: 1.2, from: 'library' })
    expect(sideOf(reply, 'b3', 'foot')).toMatchObject({ figure: 2.3, from: 'person' })
    expect(answer(reply).short).toEqual([{ bed: 'b1', side: 'left' }, { bed: 'b1', side: 'right' }, { bed: 'b2', side: 'left' }])
    expect(reply.text).toContain('short of your 2.00 m by 0.55 m')

    const one = await beds({ room: 'rec' })
    expect(answer(one).beds.map((x) => x.id)).toEqual(['b3'])
  })

  it('refuses an argument it does not take', async () => {
    const reply = await b.call('grid_measure', { plan: 'unit.json', what: 'beds', all: true })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('what=beds takes room, not all.')
  })
})
