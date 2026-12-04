/**
 * CMD-88: a wall taken down and rebuilt in its place, in one call: the rooms on it stay existing
 * and in every check, the comparison before and after the work says it was rebuilt, and the
 * take-off lists it as taken down and rebuilt.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { phaseClashes } from '@ongrid/floorplan/geometry'
import { runEdit } from '../../command/edit'
import { bench, type Bench } from './replay/harness'

type Part = { id: string; phase?: string; replaces?: string; start?: number[]; end?: number[]; wall?: string; boundary?: string[]; thickness?: number }
type PlanFile = { walls: Part[]; rooms: Part[]; openings: Part[] }

const wall = (id: string, start: number[], end: number[], thickness = 0.2, kind = 'exterior') => ({ id, start, end, thickness, height: 2.7, kind })

/** Three rooms in a row against a rear wall with a window in it; no phase stated. */
const TERRACE = {
  version: '1',
  walls: [
    wall('ws', [0, 0], [10, 0]), wall('we', [10, 0], [10, 6]), wall('wn', [10, 6], [0, 6]), wall('ww', [0, 6], [0, 0]),
    wall('wx', [4, 0], [4, 6], 0.1, 'interior'), wall('wy', [7, 0], [7, 6], 0.1, 'interior'),
  ],
  rooms: [
    { id: 'a', name: 'Living room', use: 'living', boundary: ['ws', 'wx', 'wn', 'ww'] },
    { id: 'b', name: 'Kitchen', use: 'kitchen', boundary: ['ws', 'wy', 'wn', 'wx'] },
    { id: 'c', name: 'Bedroom', use: 'bedroom', boundary: ['ws', 'we', 'wn', 'wy'] },
  ],
  openings: [
    { id: 'd-front', wall: 'ws', type: 'door', offset: 1, width: 1, height: 2.1 },
    { id: 'win-rear', wall: 'wn', type: 'window', offset: 1, width: 1.2, sill: 0.9, height: 1.2 },
  ],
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

describe('grid_rebuild_wall (CMD-88)', () => {
  it('rebuilds the wall new at its new thickness, its old self kept, the rooms and the window on it existing', async () => {
    b.write('r.json', TERRACE)
    const reply = await ok('grid_rebuild_wall', { plan: 'r.json', wall: 'wn', thickness: 0.3 })
    expect(reply.text).toContain('Wall "wn" is taken down and rebuilt in its place, 0.30 m thick (it was 0.20 m)')
    expect(reply.text).toContain('The rooms on it stay existing, with their ids, before and after the work: "a", "b" and "c".')
    const file = onDisk('r.json')
    expect(file.walls.find((w) => w.id === 'wn')).toMatchObject({ phase: 'new', thickness: 0.3, start: [10, 6], end: [0, 6] })
    expect(file.walls.find((w) => w.id === 'wn-before')).toMatchObject({ phase: 'demolished', thickness: 0.2, start: [10, 6], end: [0, 6] })
    // WRT-122: the new wall names its old self.
    expect(file.walls.find((w) => w.id === 'wn')?.replaces).toBe('wn-before')
    expect(file.rooms.map((r) => [r.id, r.phase, r.boundary])).toEqual([
      ['a', undefined, ['ws', 'wx', 'wn', 'ww']],
      ['b', undefined, ['ws', 'wy', 'wn', 'wx']],
      ['c', undefined, ['ws', 'we', 'wn', 'wy']],
    ])
    expect(file.openings.find((o) => o.id === 'win-rear')).toMatchObject({ wall: 'wn', phase: 'existing' })
    const plan = parseFloorPlan(file)
    expect(phaseClashes(plan)).toEqual([])
  })

  it('reads back as rooms text with the pair on its own line, its floor rooms first (WRT-122)', async () => {
    const reply = await ok('grid_describe', { plan: 'r.json', as: 'rooms' })
    expect(reply.text).toContain('replace wn-before with wn')
    // The rooms are written as rooms; only the old wall and the window kept in it are given raw, as before.
    expect(reply.text).toContain('room a "Living room" living')
    expect(reply.text).not.toMatch(/^raw room /m)
  })

  it('keeps every room in the check and the areas', async () => {
    const check = await ok('grid_check', { plan: 'r.json' })
    expect(check.text).not.toMatch(/phase-wall/)
    const areas = await ok('grid_areas', { plan: 'r.json' })
    for (const name of ['Living room', 'Kitchen', 'Bedroom']) expect(areas.text).toContain(name)
  })

  it('compares the plan before and after its work as one wall taken down and rebuilt', async () => {
    const diff = await ok('grid_diff', { plan: 'r.json', since: 'phase' })
    expect(diff.text).toContain('Wall "wn" is taken down and rebuilt in its place, from 0.20 to 0.30 m thick.')
    expect(diff.text).toContain('Issues: none.')
    expect(diff.text).not.toMatch(/renamed/i)
    const data = diff.data as { renamed: { count: number }; rooms: { room: string; status: string }[] }
    expect(data.renamed.count).toBe(0)
  })

  it('takes it off as a wall taken down and a wall rebuilt, with no floor made good', async () => {
    const takeoff = await ok('grid_takeoff', { plan: 'r.json', for: 'change' })
    const lines = (takeoff.data as { lines: { key: string; what: string; quantity: number }[] }).lines
    const down = lines.find((l) => l.key === 'demolish:wall:exterior:0.2:rebuilt')
    const up = lines.find((l) => l.key === 'new:wall:exterior:0.3:rebuilt')
    expect(down?.what).toBe('Walls taken down to be rebuilt, exterior 0.20 m thick')
    expect(up?.what).toBe('Walls rebuilt in place, exterior 0.30 m thick')
    // 10 m by 2.7 m, less the window kept in it (1.2 by 1.2 m).
    expect(down?.quantity).toBeCloseTo(27 - 1.44, 6)
    expect(up?.quantity).toBeCloseTo(27 - 1.44, 6)
    expect(lines.map((l) => l.key)).not.toContain('make_good:floor')
  })

  it('leaves the rooms on it existing through a later edit', async () => {
    await ok('grid_rename_room', { plan: 'r.json', room: 'a', name: 'Lounge' })
    const file = onDisk('r.json')
    expect(file.rooms.map((r) => [r.id, r.phase])).toEqual([['a', undefined], ['b', undefined], ['c', undefined]])
  })

  it('keeps the face toward a room named in keep', async () => {
    b.write('k.json', TERRACE)
    const reply = await ok('grid_rebuild_wall', { plan: 'k.json', wall: 'wn', thickness: 0.3, keep: 'b' })
    expect(reply.text).toContain('Its face toward "b" stays where it is')
    expect(onDisk('k.json').walls.find((w) => w.id === 'wn')).toMatchObject({ start: [10, 6.05], end: [0, 6.05], thickness: 0.3 })
    expect(phaseClashes(parseFloorPlan(onDisk('k.json')))).toEqual([])
  })

  it('refuses a wall already new, a room not on it and a dividing line, writing nothing', async () => {
    const again = await b.call('grid_rebuild_wall', { plan: 'r.json', wall: 'wn', thickness: 0.35 })
    expect(again.isError).toBe(true)
    expect(again.text).toContain('Wall "wn" is new already')
    b.write('n.json', TERRACE)
    const keep = await b.call('grid_rebuild_wall', { plan: 'n.json', wall: 'wx', keep: 'c' })
    expect(keep.text).toContain('Room "c" is not on either face of wall "wx"')
    expect(onDisk('n.json')).toEqual(TERRACE)
  })

  it('reads a wall thickened between a before and an after as rebuilt, its rooms and window existing', async () => {
    b.write('before.json', TERRACE)
    b.write('after.json', { ...TERRACE, walls: TERRACE.walls.map((w) => (w.id === 'wn' ? { ...w, thickness: 0.3 } : w)) })
    await ok('grid_phase_from', { before: 'before.json', after: 'after.json', out: 'works.json' })
    const file = onDisk('works.json')
    expect(file.rooms.map((r) => [r.id, r.phase])).toEqual([['a', 'existing'], ['b', 'existing'], ['c', 'existing']])
    expect(file.openings.find((o) => o.id === 'win-rear')?.phase).toBe('existing')
    expect(file.walls.filter((w) => w.id.startsWith('wn')).map((w) => [w.id, w.phase, w.thickness])).toEqual([['wn', 'new', 0.3], ['wn-before', 'demolished', 0.2]])
    expect(phaseClashes(parseFloorPlan(file))).toEqual([])
  })

  it('is the verb rebuild of grid edit', async () => {
    b.write('v.json', TERRACE)
    let out = ''
    await runEdit(['rebuild', 'v.json', '--wall', 'ws', '--thickness', '0.25', '--project', b.folder], b.folder, (text) => { out += text })
    expect(out).toContain('Wall "ws" is taken down and rebuilt')
    expect(onDisk('v.json').walls.find((w) => w.id === 'ws-before')?.phase).toBe('demolished')
  })
})
