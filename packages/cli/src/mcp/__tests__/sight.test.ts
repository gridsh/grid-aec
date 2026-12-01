/**
 * ARE-121: grid_measure what=sight through the tool server. A ward of 12 × 10 m with a staff
 * base marked as a zone, a free-standing screen, and an isolation room behind a wall with a door;
 * five beds. From the base two beds are seen whole, one in part (round the screen's end), one not
 * at all (behind the screen) and one not at all (behind the closed door) until the door is glazed.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GENERAL_GUIDANCE_LABEL } from '@ongrid/rules'
import { bench, type Bench, type Reply } from './replay/harness'

function ward(glazedDoor = false): unknown {
  const wall = (id: string, start: number[], end: number[], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.2, height: 2.7, kind: 'exterior', ...extra })
  const inner = (id: string, start: number[], end: number[], extra: Record<string, unknown> = {}) => wall(id, start, end, { thickness: 0.1, kind: 'interior', ...extra })
  const line = (id: string, start: number[], end: number[]) => inner(id, start, end, { virtual: true })
  const bed = (id: string, x: number, y: number) => ({ id, kind: 'bed', at: [x, y], size: [1, 2], height: 0.6 })
  return {
    version: '1',
    units: 'm',
    walls: [
      wall('s1', [0, 0], [12, 0]), wall('s2', [12, 0], [16, 0]), wall('e', [16, 0], [16, 10]), wall('n2', [16, 10], [12, 10]), wall('n1', [12, 10], [0, 10]), wall('w', [0, 10], [0, 0]),
      inner('mid', [12, 0], [12, 10]),
      inner('screen', [8, 5], [8, 9.5]),
      line('z1', [1, 4], [3, 4]), line('z2', [3, 4], [3, 6]), line('z3', [3, 6], [1, 6]), line('z4', [1, 6], [1, 4]),
    ],
    rooms: [
      { id: 'ward', name: 'Ward', boundary: ['s1', 'mid', 'n1', 'w'] },
      { id: 'iso', name: 'Isolation', boundary: ['s2', 'e', 'n2', 'mid'] },
      { id: 'base', name: 'Staff base', boundary: ['z1', 'z2', 'z3', 'z4'], partOf: 'ward' },
    ],
    openings: [{ id: 'd-iso', wall: 'mid', type: 'door', offset: 4.5, width: 1, sill: 0, height: 2.1, ...(glazedDoor ? { doorType: 'vision' } : {}) }],
    items: [bed('bed-1', 5, 2), bed('bed-2', 10, 2), bed('bed-3', 10, 7.5), bed('bed-4', 10, 4.5), bed('bed-5', 14, 5)],
    ...(glazedDoor ? { types: { doors: [{ id: 'vision', name: 'Vision door', glazed: true }] } } : {}),
  }
}

let b: Bench
beforeAll(() => {
  b = bench({ 'ward.json': ward(), 'glazed.json': ward(true) })
})
afterAll(() => b.close())

async function ok(args: Record<string, unknown>, plan = 'ward.json'): Promise<Reply> {
  const reply = await b.call('grid_measure', { plan, what: 'sight', ...args })
  expect(reply.isError, reply.text).toBe(false)
  expect(reply.text.split('\n')[0]).toBe(GENERAL_GUIDANCE_LABEL)
  return reply
}

interface Row { id: string; kind: string; status: string; share: number; best: { share: number; at: number[] }; full: { share: number; at: number[] | null }; blockedBy: { id: string; kind: string; hides: number }[] }
interface SightData { from: { kind: string; id: string | null; points: number; step: number }; counts: { targets: number; full: number; part: number; none: number }; targets: Row[] }
const answerOf = (reply: Reply): SightData => (reply.data as { answer: SightData }).answer

describe('grid_measure what=sight (ARE-121)', () => {
  it('counts the beds the staff base sees whole, in part and not at all, names what hides each, and draws it', async () => {
    const reply = await ok({ from: 'base', targets: ['bed'] })
    const answer = answerOf(reply)
    expect(answer.from).toMatchObject({ kind: 'zone', id: 'base', step: 0.5 })
    expect(answer.counts).toEqual({ targets: 5, full: 2, part: 1, none: 2 })
    const row = (id: string): Row => answer.targets.find((t) => t.id === id)!
    expect(row('bed-1')).toMatchObject({ kind: 'item', status: 'full', share: 1, blockedBy: [] })
    expect(row('bed-1').full.share).toBe(1)
    expect(row('bed-4').status).toBe('part')
    expect(row('bed-4').best.share).toBeGreaterThan(0)
    expect(row('bed-4').best.share).toBeLessThan(1)
    expect(row('bed-4').blockedBy[0]).toMatchObject({ id: 'screen', kind: 'wall' })
    expect(row('bed-3')).toMatchObject({ status: 'none', share: 0 })
    expect(row('bed-3').blockedBy.map((x) => x.id)).toEqual(['screen'])
    expect(row('bed-5').blockedBy.map((x) => x.id)).toContain('d-iso')
    expect(reply.text).toContain('Seen from zone "Staff base" on "Ground floor"')
    expect(reply.text).toContain(': 2 of 5 seen whole from one point, 1 seen in part, 2 not seen.')
    expect(reply.text).toContain('bed "bed-3": not seen; hidden by wall "screen".')
    expect(reply.image).toBe(true)
  })

  it('sees through a door whose type is glazed', async () => {
    const answer = answerOf(await ok({ from: 'base', targets: ['bed-5'] }, 'glazed.json'))
    expect(answer.targets[0]).toMatchObject({ id: 'bed-5', status: 'part' })
    expect(answer.targets[0]!.share).toBeGreaterThan(0)
  })

  it('looks from a point, and at every other room and zone of the floor when no target is named', async () => {
    const answer = answerOf(await ok({ x: 2, y: 5 }))
    expect(answer.from).toMatchObject({ kind: 'point', points: 1, step: 0 })
    expect(answer.targets.map((t) => t.id).sort()).toEqual(['base', 'iso', 'ward'])
    expect(answer.targets.find((t) => t.id === 'base')!.status).toBe('full')
    expect(answer.targets.find((t) => t.id === 'iso')!.status).toBe('none')
  })

  it('refuses no place to look from, two places, a wall to look from or at, and an unknown target', async () => {
    const none = await b.call('grid_measure', { plan: 'ward.json', what: 'sight' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('needs the place it looks from')
    const two = await b.call('grid_measure', { plan: 'ward.json', what: 'sight', from: 'base', x: 2, y: 5 })
    expect(two.text).toContain('looks from one place')
    const wallFrom = await b.call('grid_measure', { plan: 'ward.json', what: 'sight', from: 'mid' })
    expect(wallFrom.text).toContain('not from a wall')
    const wallAt = await b.call('grid_measure', { plan: 'ward.json', what: 'sight', from: 'base', targets: ['mid'] })
    expect(wallAt.text).toContain('targets holds a wall')
    const unknown = await b.call('grid_measure', { plan: 'ward.json', what: 'sight', from: 'base', targets: ['bed-9'] })
    expect(unknown.isError).toBe(true)
    const stray = await b.call('grid_measure', { plan: 'ward.json', what: 'room', room: 'ward', targets: ['bed'] })
    expect(stray.text).toContain('not targets')
  })
})
