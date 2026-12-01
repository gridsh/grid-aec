/**
 * SHT-44: a neighbour's basement and footing depths and a party wall's underpinning written
 * through the tools, and a section across them saying what it cut. A terrace house of a hall and a
 * kitchen, 8 m deep; its west side is shared with No. 12 next door.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const HOUSE = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'room hall "Hall" corridor 2 x 8 at 0.3,0.3',
  'room kitchen "Kitchen" kitchen 4 x 8 east of hall',
  'door front in hall south, centred, 0.9 wide, opens in',
]

let b: Bench
type Raw = { walls: { id: string; kind?: string; underpinning?: number }[]; context?: Record<string, unknown>[] }
const file = (name: string): Raw => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Raw
async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(tool: string, args: Record<string, unknown>): Promise<string> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(async () => {
  b = bench({})
  await ok('grid_write_rooms', { plan: 'house.json', rooms: HOUSE.join('\n') })
})
afterAll(() => b.close())

describe('below the ground next door', () => {
  it('underpins a party wall, and refuses underpinning with clear', async () => {
    const reply = await ok('grid_set_party_wall', { plan: 'house.json', room: 'hall', side: 'west', underpinning: 3, out: 'party.json' })
    const wall = file('party.json').walls.find((w) => w.kind === 'separating')!
    expect(wall.underpinning).toBe(3)
    expect(reply.text).toContain(`"${wall.id}": underpinned 3.00 m below the foot; a section draws it as a part of its own.`)
    expect(await refused('grid_set_party_wall', { plan: 'party.json', walls: [wall.id], clear: true, underpinning: 1 })).toContain('give underpinning without clear')
  })

  it('gives a neighbour its base and footing, and refuses a footing no deeper than its base', async () => {
    const added = await ok('grid_change_neighbour', { plan: 'party.json', action: 'add', id: 'no-12', name: 'No. 12', at: '-6,0', width: 6, depth: 8.6, height: 9, base: 2.5, footing: 3.2, out: 'next.json' })
    expect(file('next.json').context).toEqual([expect.objectContaining({ id: 'no-12', base: 2.5, footing: 3.2 })])
    expect(added.text).toContain('its base 2.50 m below the ground, its footing 3.20 m below the ground')
    expect(await refused('grid_change_neighbour', { plan: 'next.json', action: 'resize', id: 'no-12', footing: 2 })).toContain('must be deeper than the base')
    await ok('grid_change_neighbour', { plan: 'next.json', action: 'resize', id: 'no-12', footing: 4 })
    expect(file('next.json').context![0]).toMatchObject({ footing: 4 })
  })

  it('cuts the neighbour in a section and says what it cut', async () => {
    const reply = await ok('grid_view', { plan: 'next.json', kind: 'section', cut: { from: [-8, 4], to: [8, 4] } })
    expect(reply.text).toContain('Round the building and under it, as the plan states:')
    expect(reply.text).toContain('"No. 12" is cut where the line crosses it, from −2.500 up to +9.000.')
    expect(reply.text).toContain('The footing of "No. 12" is 4.00 m below the ground')
    const context = (reply.data!['section'] as { context: { neighbours: { id: string; footing: number | null }[]; underpinning: unknown[]; shared: unknown[] } }).context
    expect(context.neighbours).toEqual([expect.objectContaining({ id: 'no-12', footing: -4 })])
    expect(context.underpinning).toHaveLength(1)
    expect(context.shared).toHaveLength(1)
  })

  it('says an elevation of a side wholly party wall is shared', async () => {
    const reply = await ok('grid_view', { plan: 'next.json', kind: 'facade', side: 'west' })
    expect(reply.text).toContain('Every wall on this side is a party wall')
  })
})
