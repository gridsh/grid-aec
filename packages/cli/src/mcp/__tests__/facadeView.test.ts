/**
 * LVL-8, as an agent meets it: `grid_view kind=facade` draws one side of the building in elevation,
 * and a plan's opening patterns are read as the plain openings they expand into by every reading
 * tool, kept as patterns by the tools that write the plan, and kept through rooms text.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const wall = (id: string, start: number[], end: number[], floor: string) => ({ id, start, end, thickness: 0.3, height: 2.7, floor })

/** Two floors, the first set 3 m back from the south; a row of windows on each floor's south wall. */
function house(extra: Record<string, unknown> = {}, brick = false): Record<string, unknown> {
  return {
    version: '1',
    units: 'm',
    floors: [
      { id: 'ground', name: 'Ground floor', level: 0 },
      { id: 'first', name: 'First floor', level: 1 },
    ],
    walls: [
      brick ? { ...wall('gs', [0, 0], [10, 0], 'ground'), wallType: 'brick' } : wall('gs', [0, 0], [10, 0], 'ground'),
      wall('ge', [10, 0], [10, 8], 'ground'),
      wall('gn', [10, 8], [0, 8], 'ground'),
      wall('gw', [0, 8], [0, 0], 'ground'),
      wall('fs', [0, 3], [6, 3], 'first'),
      wall('fe', [6, 3], [6, 8], 'first'),
      wall('fn', [6, 8], [0, 8], 'first'),
      wall('fw', [0, 8], [0, 3], 'first'),
    ],
    rooms: [
      { id: 'g', name: 'Living', use: 'living', boundary: ['gs', 'ge', 'gn', 'gw'], floor: 'ground' },
      { id: 'f', name: 'Bedroom', use: 'bedroom', boundary: ['fs', 'fe', 'fn', 'fw'], floor: 'first' },
    ],
    openings: [{ id: 'front', wall: 'gs', type: 'door', offset: 4.5, width: 1, height: 2.1, hinge: 'start', swing: 'left' }],
    patterns: [
      { id: 'north-row', wall: 'gn', opening: { type: 'window', width: 1.2, height: 1.4, sill: 0.9 }, count: 2, margins: { start: 5, end: 1 }, floors: ['first'] },
    ],
    ...extra,
  }
}

let b: Bench
beforeAll(() => {
  b = bench({
    'house.json': house(),
    'left-out.json': house({ types: { walls: [{ id: 'brick', name: 'Brick', material: 'Brick' }] }, site: { things: [{ id: 'hedge-1', kind: 'tree', at: [12, 3] }] } }, true),
    'edit.json': house(),
    'rooms.json': house(),
    'lost.json': house({ patterns: [{ id: 'lost', wall: 'gnn', opening: { type: 'window', width: 1, height: 1 }, count: 1 }] }),
  })
})
afterAll(() => b.close())

async function ok(tool: string, args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call(tool, args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

const file = (name: string): Record<string, unknown> => JSON.parse(readFileSync(join(b.folder, name), 'utf8')) as Record<string, unknown>

describe('grid_view kind=facade', () => {
  it('draws one side in elevation, with the walls, openings and floors it shows', async () => {
    const reply = await ok('grid_view', { plan: 'house.json', kind: 'facade', side: 'north' })
    expect(reply.image).toBe(true)
    const facade = reply.data!['facade'] as { side: string; walls: string[]; openings: string[]; levels: { floor: string; level: number }[]; ground: { stated: boolean } }
    expect(reply.data!['kind']).toBe('facade')
    expect(facade.side).toBe('north')
    expect(facade.walls).toEqual(['gn', 'fn'])
    expect(facade.openings).toEqual(['north-row-ground-1', 'north-row-ground-2', 'north-row-first-1', 'north-row-first-2'])
    expect(facade.levels.map((l) => [l.floor, l.level])).toEqual([['ground', 0], ['first', 2.95]])
    expect(facade.ground.stated).toBe(false)
    expect(reply.text).toContain('Facade of the north side of the drawing')
    expect(reply.text).toContain('The site states no ground level')
  })

  it('lists what the plan states and the elevation does not draw, in its words and its data', async () => {
    const reply = await ok('grid_view', { plan: 'left-out.json', kind: 'facade', side: 'south' })
    // SHT-35: the brick wall is drawn in its material, so it is not listed.
    expect(reply.text).not.toContain('the elevation draws no material')
    expect(reply.text).toContain('the fences, trees, paths and the rest of the ground are not drawn')
    const facade = reply.data!['facade'] as { leftOut: { kind: string; ids: string[] }[] }
    expect(facade.leftOut.map((l) => l.kind)).toEqual(['site'])
    expect((await ok('grid_view', { plan: 'house.json', kind: 'facade', side: 'north' })).text).not.toContain('not drawn')
  })

  it('takes the technical look, and needs a side', async () => {
    expect((await ok('grid_view', { plan: 'house.json', kind: 'facade', side: 'south', look: 'technical' })).text).toContain('technical')
    const none = await b.call('grid_view', { plan: 'house.json', kind: 'facade' })
    expect(none.isError).toBe(true)
    expect(none.text).toContain('kind=facade needs side')
  })

  it('refuses a side with another kind, and another kind\'s arguments with a facade', async () => {
    const plan = await b.call('grid_view', { plan: 'house.json', kind: 'plan', side: 'north' })
    expect(plan.isError).toBe(true)
    expect(plan.text).toContain('not side')
    const floor = await b.call('grid_view', { plan: 'house.json', kind: 'facade', side: 'north', floor: 'first' })
    expect(floor.isError).toBe(true)
    expect(floor.text).toContain('kind=facade takes side, look, colour, dimensions, marks, not floor')
  })

  // SHT-33: an elevation carries its levels, height and width; the doors' and windows' on request.
  it('dimensions the elevation, in its picture, its words and its data', async () => {
    type Chain = { kind: string; axis: string; figures: { value: number; ends: { kind: string; id: string }[] }[] }
    const chainsOf = (reply: Reply): string[] => ((reply.data!['facade'] as { dimensions: Chain[] }).dimensions).map((c) => `${c.axis} ${c.kind}`)
    const plain = await ok('grid_view', { plan: 'house.json', kind: 'facade', side: 'south' })
    expect(chainsOf(plain)).toEqual(['vertical levels', 'vertical height', 'horizontal width'])
    const levels = (plain.data!['facade'] as { dimensions: Chain[] }).dimensions[0]!
    expect(levels.figures.map((f) => f.ends[1]!.kind)).toEqual(['floor', 'roof'])
    expect(plain.text).toContain('Dimension chains, in metres, up the left side from the bottom and under the ground line from the left:')
    expect(plain.text).toContain('  vertical height: 5.90 m (ground, roof first)')
    const openings = await ok('grid_view', { plan: 'house.json', kind: 'facade', side: 'north', marks: ['openings'] })
    expect(chainsOf(openings)).toEqual(['vertical openings', 'vertical levels', 'vertical height', 'horizontal openings', 'horizontal width'])
    const off = await ok('grid_view', { plan: 'house.json', kind: 'facade', side: 'south', dimensions: false })
    expect(chainsOf(off)).toEqual([])
    expect(off.text).not.toContain('Dimension chains')
    const plan = await b.call('grid_view', { plan: 'house.json', kind: 'facade', side: 'south', marks: ['levels'] })
    expect(plan.isError).toBe(true)
    expect(plan.text).toContain('kind=facade takes marks=["openings"] only')
    const both = await b.call('grid_view', { plan: 'house.json', kind: 'facade', side: 'south', marks: ['openings'], dimensions: false })
    expect(both.isError).toBe(true)
    expect(both.text).toContain('give one of them')
  })
})

describe('opening patterns through the tools', () => {
  it('are read as plain openings: the schedule lists the windows a pattern places', async () => {
    const reply = await ok('grid_schedule', { plan: 'house.json', of: 'openings' })
    for (const id of ['north-row-ground-1', 'north-row-first-2']) expect(reply.text).toContain(id)
  })

  it('say what kept a pattern\'s openings from being placed, in grid_check', async () => {
    const reply = await ok('grid_check', { plan: 'lost.json' })
    expect(reply.text).toContain('pattern/unknown-wall')
    expect(reply.text).toContain('Opening pattern "lost"')
  })

  it('stay patterns when a tool changes the plan: no window a pattern places is written out', async () => {
    await ok('grid_change_opening', { plan: 'edit.json', opening: 'front', width: 1.1 })
    const after = file('edit.json')
    expect(after['patterns']).toEqual(house()['patterns'])
    expect((after['openings'] as { id: string }[]).map((o) => o.id)).toEqual(['front'])
  })

  it('stay patterns through rooms text: read back on the room\'s side, written again on the wall worked out (WRT-109)', async () => {
    const back = await ok('grid_describe', { plan: 'rooms.json', as: 'rooms' })
    expect(back.text).not.toContain('north-row-')
    expect(back.text).toMatch(/^pattern north-row in g north, 2 windows 1\.2 x 1\.4/m)
    const wrote = await ok('grid_write_rooms', { plan: 'rooms.json', rooms: back.text })
    expect(wrote.text).not.toContain("Kept the plan's opening pattern")
    const after = file('rooms.json')
    const patterns = after['patterns'] as { id: string; wall: string; floors?: string[] }[]
    expect(patterns.map((p) => [p.id, p.wall, p.floors])).toEqual([['north-row', 'gn', ['first']]])
    expect((after['openings'] as { id: string }[]).map((o) => o.id)).toEqual(['front'])
    // Written again, the pattern still finds its wall, and places the same windows.
    const view = await ok('grid_view', { plan: 'rooms.json', kind: 'facade', side: 'north' })
    expect((view.data!['facade'] as { openings: string[] }).openings).toHaveLength(4)
    const check = await ok('grid_check', { plan: 'rooms.json' })
    expect(check.text).not.toContain('pattern/')
  })

  it('follow their room\'s side when the walls written are named anew (WRT-109)', async () => {
    const back = await ok('grid_describe', { plan: 'rooms.json', as: 'rooms' })
    expect(back.text).toMatch(/\bid gn\b/)
    const wrote = await ok('grid_write_rooms', { plan: 'rooms.json', rooms: back.text.replace(/\bid gn\b/, 'id gn-new') })
    expect(wrote.text).not.toContain('With the walls written now')
    expect((file('rooms.json')['patterns'] as { wall: string }[]).map((p) => p.wall)).toEqual(['gn-new'])
  })
})

