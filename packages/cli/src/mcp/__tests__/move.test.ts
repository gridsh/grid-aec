/**
 * CMD-65: buildings, flats and rooms moved by an offset or with a side on a line, by grid_move and
 * grid edit move, answered like every change: what moved, the check after it, the revision.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

type Part = Record<string, unknown>
type Plan = Record<string, unknown>

/**
 * Two flats either side of one party wall; a shed apart with a door, a fixture, a column in its
 * corner, a note and a wall placed by its inside face; and a round room of one curved wall.
 */
function flatsAndShed(): Plan {
  const wall = (id: string, start: [number, number], end: [number, number], kind = 'exterior', thickness = 0.2, extra: Record<string, unknown> = {}) => ({ id, start, end, thickness, height: 2.7, kind, ...extra })
  return {
    version: '1',
    units: 'm',
    walls: [
      wall('s1', [0, 0], [5, 0]), wall('mid', [5, 0], [5, 4], 'interior'), wall('n1', [5, 4], [0, 4]), wall('w', [0, 4], [0, 0]),
      wall('s2', [5, 0], [9, 0]), wall('e', [9, 0], [9, 4]), wall('n2', [9, 4], [5, 4]),
      wall('x1', [20, 0], [24, 0], 'exterior', 0.3), wall('x2', [24, 0], [24, 4], 'exterior', 0.3), wall('x3', [24, 4], [20, 4], 'exterior', 0.3, { face: 'left' }),
      wall('round', [43, 5], [43, 5], 'exterior', 0.2, { arc: { centre: [40, 5], sweep: 360 } }), wall('x4', [20, 4], [20, 0], 'exterior', 0.3),
    ],
    rooms: [
      { id: 'a', name: 'Flat A', use: 'living', boundary: ['s1', 'mid', 'n1', 'w'] },
      { id: 'b', name: 'Flat B', use: 'living', boundary: ['s2', 'e', 'n2', 'mid'] },
      { id: 'shed', name: 'Shed', use: 'storage', boundary: ['x1', 'x2', 'x3', 'x4'] },
      { id: 'drum', name: 'Drum', use: 'living', boundary: ['round'] },
    ],
    openings: [
      { id: 'da', wall: 's1', type: 'door', offset: 0.5, width: 0.9, sill: 0, height: 2.1 },
      { id: 'dx', wall: 'x1', type: 'door', offset: 1, width: 0.9, sill: 0, height: 2.1 },
    ],
    items: [
      { id: 'wc', kind: 'toilet', at: [21, 2], size: [0.4, 0.65], height: 0.8, turn: 90 },
      { id: 'wc-a', kind: 'toilet', at: [1, 2], size: [0.4, 0.65], height: 0.8 },
    ],
    columns: [{ id: 'c1', shape: 'square', width: 0.3, at: [20.05, 3.95] }],
    annotations: [{ id: 'n-shed', kind: 'note', text: 'Garden store', at: [22, 3] }],
    flats: [{ id: 'f1', name: 'One', rooms: ['a'] }, { id: 'f2', name: 'Two', rooms: ['b'] }],
  }
}

let b: Bench
const file = (name: string): Plan => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Plan
const list = (plan: Plan, key: string): Part[] => (plan[key] as Part[] | undefined) ?? []
const byId = (plan: Plan, key: string, id: string): Part => list(plan, key).find((p) => p['id'] === id)!
async function call(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_move', args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}
async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_move', args)
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

beforeAll(() => {
  b = bench({ 'flats.json': flatsAndShed() })
})
afterAll(() => b.close())

describe('grid_move: rooms and flats', () => {
  it('moves a room with its walls, its door, the fixture, column and note in it, and nothing else', async () => {
    const before = file('flats.json')
    const reply = await call({ plan: 'flats.json', ids: ['shed'], dx: 1.5, dy: '-50cm', out: 'shed.json' })
    expect(reply.text).toContain('Moved room shed 1.5 m east and 0.5 m south: 1 room, 4 walls, 1 opening, 1 item, 1 column and 1 note, each keeping its id. Nothing else in the plan moved.')
    // The check after it, as every change gives.
    expect(reply.text).toMatch(/To look at: (\d+) → \1, of them problems in the drawing 0 → 0\./)
    expect(reply.data?.['moved']).toEqual([1.5, -0.5])
    const after = file('shed.json')
    expect(byId(after, 'walls', 'x1')).toMatchObject({ start: [21.5, -0.5], end: [25.5, -0.5], thickness: 0.3 })
    expect(byId(after, 'walls', 'x4')).toMatchObject({ start: [21.5, 3.5], end: [21.5, -0.5] })
    // A wall placed by its face keeps its face, moved as far.
    expect(byId(after, 'walls', 'x3')).toMatchObject({ start: [25.5, 3.5], end: [21.5, 3.5], face: 'left' })
    expect(byId(after, 'openings', 'dx')).toEqual(byId(before, 'openings', 'dx'))
    expect(byId(after, 'items', 'wc')).toMatchObject({ at: [22.5, 1.5], turn: 90 })
    expect(byId(after, 'columns', 'c1')).toMatchObject({ at: [21.55, 3.45] })
    expect(byId(after, 'annotations', 'n-shed')).toMatchObject({ at: [23.5, 2.5], text: 'Garden store' })
    // Everything else is as the file had it.
    for (const id of ['s1', 'mid', 'n1', 'w', 's2', 'e', 'n2']) expect(byId(after, 'walls', id)).toEqual(byId(before, 'walls', id))
    expect(byId(after, 'items', 'wc-a')).toEqual(byId(before, 'items', 'wc-a'))
    expect(after['rooms']).toEqual(before['rooms'])
    expect(file('flats.json')).toEqual(before)
  })

  it('moves a curved wall with its centre', async () => {
    await call({ plan: 'flats.json', ids: ['drum'], dx: 2, out: 'drum.json' })
    expect(byId(file('drum.json'), 'walls', 'round')).toMatchObject({ start: [45, 5], end: [45, 5], arc: { centre: [42, 5], sweep: 360 } })
  })

  it('refuses a flat whose wall is a side of a room left in place, and moves the two flats together', async () => {
    const text = await refused({ plan: 'flats.json', ids: ['f1'], dx: 1, out: 'f1.json' })
    expect(text).toContain('Wall mid is also a side of room b, which would be left where it is and torn open. Move that room too (add its id), or move the whole building.')
    const reply = await call({ plan: 'flats.json', ids: ['f1', 'f2'], dy: 3, out: 'both.json' })
    expect(reply.text).toContain('Moved flats f1 and f2 3 m north: 2 rooms, 7 walls, 1 opening and 1 item')
    const after = file('both.json')
    expect(byId(after, 'walls', 'mid')).toMatchObject({ start: [5, 3], end: [5, 7] })
    expect(byId(after, 'items', 'wc-a')).toMatchObject({ at: [1, 5] })
    expect(byId(after, 'walls', 'x1')).toMatchObject({ start: [20, 0] })
  })

  it('puts a side of the walls\' outside faces on a line', async () => {
    // The shed's west faces are at x = 19.85 (a 0.3 m wall on x = 20): put them on x = 30.
    const reply = await call({ plan: 'flats.json', ids: ['shed'], west: 30, south: '2m', out: 'line.json' })
    expect(reply.data?.['moved']).toEqual([10.15, 2.15])
    expect(byId(file('line.json'), 'walls', 'x4')).toMatchObject({ start: [30.15, 6.15], end: [30.15, 2.15] })
  })

  it('refuses what it cannot do, and writes nothing', async () => {
    expect(await refused({ plan: 'flats.json', ids: ['nowhere'], dx: 1 })).toContain('The plan has no building, flat or room nowhere. Give the ids of what to move: its flats: f1 and f2; or rooms by id.')
    expect(await refused({ plan: 'flats.json', ids: ['shed'] })).toContain('Give how far to move')
    expect(await refused({ plan: 'flats.json', ids: ['shed'], dx: 1, west: 3 })).toContain('Give one of dx, west and east')
    expect(await refused({ plan: 'flats.json', ids: ['shed'], dx: 0, dy: 0 })).toContain('That moves nothing')
    expect(file('flats.json')).toEqual(flatsAndShed())
  })
})

// Three houses of two floors each, 30 m apart, each its own building with a stair between its floors.
const house = (id: string, x: number): string[] => [
  `building ${id} "House ${id.toUpperCase()}"`,
  `floor ${id}g "${id} ground" level 0 height 2.7`,
  `room liv "Living" living 8 x 6 at ${x},0`,
  'room st "Stair" stair 2.4 x 6 east of liv',
  'door d1 in liv south, centred, 0.9 wide',
  'door d2 between liv and st, centred, 0.9 wide',
  `floor ${id}1 "${id} first" level 1 height 2.7`,
  `room bed "Bed" bedroom 8 x 6 at ${x},0`,
  'room st "Stair" stair 2.4 x 6 east of bed',
  'door d3 between bed and st, centred, 0.9 wide',
  'end',
]
const stair = (id: string): string => `stair ${id}-s from ${id}g to ${id}1 in ${id === 'a' ? 'st' : `${id}g-st`}, 1 wide, straight, runs north`
const SITE = ['walls outside 0.3 inside 0.1 height 2.7', ...house('a', 0), ...house('b', 30), ...house('c', 60), stair('a'), stair('b'), stair('c')].join('\n')

describe('grid_move: buildings', () => {
  beforeAll(async () => {
    const reply = await b.call('grid_write_rooms', { plan: 'site.json', rooms: SITE })
    expect(reply.isError, reply.text).toBe(false)
  })

  it('moves two buildings back by an offset with every floor, stair and opening, the third as it was', async () => {
    const before = file('site.json')
    const reply = await call({ plan: 'site.json', ids: ['b', 'c'], dy: -12.25, out: 'back.json' })
    expect(reply.text).toMatch(/Moved buildings b and c 12\.25 m south: 8 rooms, \d+ walls, 6 openings and 2 stairs, each keeping its id\./)
    expect(reply.data?.['buildings']).toEqual(['b', 'c'])
    const after = file('back.json')
    const floorsOf = (ids: string[]) => (p: Part): boolean => ids.includes(p['floor'] as string)
    for (const w of list(before, 'walls')) {
      const moved = byId(after, 'walls', w['id'] as string)
      if (floorsOf(['ag', 'a1'])(w)) expect(moved).toEqual(w)
      else expect(moved['start']).toEqual([(w['start'] as number[])[0], Math.round(((w['start'] as number[])[1]! - 12.25) * 1e6) / 1e6])
    }
    expect(after['openings']).toEqual(before['openings'])
    expect(after['rooms']).toEqual(before['rooms'])
    const run = (plan: Plan, id: string): number[][] => byId(plan, 'stairs', id)['run'] as number[][]
    expect(run(after, 'a-s')).toEqual(run(before, 'a-s'))
    expect(run(after, 'b-s').map((p) => p[1])).toEqual(run(before, 'b-s').map((p) => Math.round((p[1]! - 12.25) * 1e6) / 1e6))
  })

  it('is refused, with nothing written, when the moved building would stand over another', async () => {
    const reply = await b.call('grid_move', { plan: 'site.json', ids: ['b'], dx: -25, out: 'over.json' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('That change would break the drawing, so nothing was written')
    expect(() => file('over.json')).toThrow()
  })

  it('puts the west faces of buildings on a line', async () => {
    const reply = await call({ plan: 'site.json', ids: ['a', 'b'], west: 100, out: 'cli.json' })
    expect(reply.text).toContain('Moved buildings a and b')
    const xs = list(file('cli.json'), 'walls').filter((w) => ['ag', 'a1'].includes(w['floor'] as string)).flatMap((w) => [(w['start'] as number[])[0]!, (w['end'] as number[])[0]!])
    // Its west faces, half an outside wall (0.3 m) west of the centre lines, are on x = 100.
    expect(Math.min(...xs)).toBeCloseTo(100.15, 6)
  })
})
