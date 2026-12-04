/**
 * CNT-77: a cabin's front deck through `grid_add_item` and `grid_measure what=deck`: placed with
 * its steps, written as an item with its own figures, and counted as drawn: its boards, joists,
 * posts, edges and steps.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const CABIN = ['walls outside 0.3 inside 0.1 height 2.7', 'room c "Cabin" living 8 x 5 at 0,0']

let b: Bench
type Rec = Record<string, unknown>
const fileOf = (name: string): Rec => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Rec
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'cabin.json', rooms: CABIN.join('\n') })
})
afterAll(() => b.close())

describe('a deck in front of a cabin (CNT-77)', () => {
  it('says there is none to count before one is placed', async () => {
    const reply = await ok('grid_measure', { plan: 'cabin.json', what: 'deck' })
    expect(reply.text).toContain('No deck in the plan')
    expect(((reply.data as Rec)['answer'] as Rec)['decks']).toEqual([])
  })

  it('is placed with its steps and its own joists, and counted', async () => {
    const plan = fileOf('cabin.json') as { walls: { start: [number, number]; end: [number, number]; thickness: number }[] }
    const south = plan.walls.find((w) => w.start[1] === w.end[1] && w.start[1] === Math.min(...plan.walls.map((x) => x.start[1])))!
    const face = south.start[1] - south.thickness / 2
    await ok('grid_add_item', { plan: 'cabin.json', name: 'deck', id: 'd1', x: 4, y: face - 1, turn: 180, height: 0.6, joists: 0.5, steps: 'front', steps_width: 1.2, out: 'deck.json' })
    const item = (fileOf('deck.json')['items'] as Rec[])[0]!
    expect(item).toMatchObject({ library: 'deck', height: 0.6, deck: { joists: 0.5, steps: { side: 'front', width: 1.2 } } })

    const reply = await ok('grid_measure', { plan: 'deck.json', what: 'deck' })
    const [deck] = ((reply.data as Rec)['answer'] as { decks: Rec[] }).decks
    expect(deck).toMatchObject({ id: 'd1', width: 4, depth: 2, height: 0.6, joists: { count: 9, spacing: 0.5, stated: true }, posts: { count: 12, stated: false } })
    expect(deck!['area']).toBeCloseTo(8)
    expect(deck!['fascia']).toBeCloseTo(8)
    expect(deck!['railing']).toBeCloseTo(6.8)
    expect(deck!['steps']).toMatchObject({ side: 'front', width: 1.2, risers: 4, treads: 3 })
    expect(reply.text).toContain('8.00 m² of deck')
    expect(reply.text).toContain('its back 4.00 m, against the building')
    expect(reply.text).toContain('its front 4.00 m, open')
    expect(reply.text).toContain('Open edges: 8.00 m, for a fascia; 6.80 m for a railing, less the steps.')
    expect(reply.text).toContain('Steps: down from its front, 1.20 m wide: 4 risers of 0.15 m, 3 treads 0.28 m deep, reaching 0.84 m out.')
    expect(reply.text).toContain('Grid\'s own size, as the deck states none')
    expect(reply.text).toContain('no rule')
  })

  it('refuses a steps width with no side', async () => {
    const reply = await b.call('grid_add_item', { plan: 'cabin.json', name: 'deck', x: 4, y: -3, steps_width: 1 })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('give steps')
  })
})
