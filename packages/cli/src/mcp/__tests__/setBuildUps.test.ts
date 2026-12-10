/**
 * CMD-141 (C35): `grid_set_buildups` writes the plan's build-ups and gives them to walls, wall
 * types, slabs and roofs, refusing names the plan does not hold and layers that do not add up to
 * the part's thickness. The two-bed flat, its outside walls 0.3 m, one floor with a 0.25 m slab.
 * The build-ups are invented: no figure is any standard's.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench, type Reply } from './replay/harness'

const TWO_BED = JSON.parse(readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/two-bed-flat.json'), 'utf8')) as FloorPlan

const CAVITY = [
  { material: 'Brick', thickness: 0.1 },
  { material: 'Air', thickness: 0.05, kind: 'cavity' },
  { material: 'Mineral wool', thickness: 0.1, kind: 'insulation' },
  { material: 'Block', thickness: 0.05 },
]
const SLAB = [{ material: 'Screed', thickness: 0.05, kind: 'screed' }, { material: 'Polythene', thickness: 0, kind: 'membrane' }, { material: 'Concrete', thickness: 0.2 }]
const ROOF = [{ material: 'Board', thickness: 0.15, kind: 'insulation' }, { material: 'Deck', thickness: 0.1 }]

const floored: FloorPlan = { ...TWO_BED, floors: [{ id: 'ground', name: 'Ground', level: 0, slab: 0.25 }] as FloorPlan['floors'] }
const typed = {
  ...TWO_BED,
  types: { walls: [{ id: 'partition', name: 'Partition', thickness: 0.1 }] },
  walls: TWO_BED.walls.map((w) => (w.kind === 'interior' ? { ...w, wallType: 'partition' } : w)),
}

let b: Bench
beforeAll(() => {
  b = bench({ 'flat.json': floored, 'plain.json': TWO_BED, 'typed.json': typed })
})
afterAll(() => b.close())

const filed = (file: string): FloorPlan => JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as FloorPlan

async function ok(args: Record<string, unknown>): Promise<Reply> {
  const reply = await b.call('grid_set_buildups', args)
  expect(reply.isError, reply.text).toBe(false)
  return reply
}

async function refused(args: Record<string, unknown>, file: string): Promise<string> {
  const before = readFileSync(join(b.folder, file), 'utf8')
  const reply = await b.call('grid_set_buildups', args)
  expect(reply.isError, reply.text).toBe(true)
  expect(readFileSync(join(b.folder, file), 'utf8')).toBe(before)
  return reply.text
}

const outside = TWO_BED.walls.filter((w) => w.kind === 'exterior').map((w) => w.id)

describe('grid_set_buildups', () => {
  it('adds a build-up and gives it to the outside walls, which the check then finds as thick as their layers', async () => {
    const reply = await ok({ plan: 'flat.json', build_up: 'cavity', name: 'Cavity wall', layers: CAVITY, walls: outside, out: 'walled.json' })
    expect(reply.text).toContain('Added build-up "cavity" ("Cavity wall"): 4 layers, 0.300 m in all: Brick 0.100 m')
    expect(reply.text).toContain('Gave walls "ext-south"')
    const plan = filed('walled.json')
    expect(plan.buildUps).toEqual([{ id: 'cavity', name: 'Cavity wall', layers: CAVITY }])
    expect(plan.walls.filter((w) => w.buildUp === 'cavity').map((w) => w.id)).toEqual(outside)
    const check = await b.call('grid_check', { plan: 'walled.json', full: true })
    expect(check.text).not.toContain('plan/build-up-')
  })

  it('refuses layers that do not add up to the wall that takes them, and writes nothing', async () => {
    const text = await refused({ plan: 'flat.json', build_up: 'thin', name: 'Thin wall', layers: CAVITY.slice(0, 3), walls: ['ext-south'] }, 'flat.json')
    expect(text).toContain('ext-south')
    expect(text).toContain('grid_change_wall')
  })

  it('refuses a build-up the plan does not hold, naming the one most likely meant', async () => {
    await ok({ plan: 'flat.json', build_up: 'cavity', name: 'Cavity wall', layers: CAVITY })
    const text = await refused({ plan: 'flat.json', build_up: 'cavitty', walls: ['ext-south'] }, 'flat.json')
    expect(text).toContain('did you mean "cavity"?')
  })

  it('refuses a part the plan does not have, and a layer with no thickness that is not a membrane', async () => {
    expect(await refused({ plan: 'flat.json', build_up: 'cavity', walls: ['ext-sauth'] }, 'flat.json')).toContain('did you mean "ext-south"?')
    expect(await refused({ plan: 'flat.json', build_up: 'cavity', slabs: ['first'] }, 'flat.json')).toContain('The plan has no floor "first"')
    const text = await refused({ plan: 'flat.json', build_up: 'bad', name: 'Bad', layers: [{ material: 'Brick', thickness: 0 }] }, 'flat.json')
    expect(text).toContain('Layer 1 of "bad"')
  })

  it('gives a slab and a roof their build-ups, and says a roof is checked against nothing', async () => {
    await ok({ plan: 'flat.json', build_up: 'slab', name: 'Screeded slab', layers: SLAB, slabs: ['ground'] })
    const roof = await ok({ plan: 'flat.json', build_up: 'roof', name: 'Warm roof', layers: ROOF, roofs: ['ground'] })
    expect(roof.text).toContain('A roof states no thickness of its own')
    const floor = filed('flat.json').floors![0]!
    expect(floor.slabBuildUp).toBe('slab')
    expect(floor.roofBuildUp).toBe('roof')
    const thin = await refused({ plan: 'flat.json', build_up: 'slab', layers: SLAB.slice(0, 2) }, 'flat.json')
    expect(thin).toContain('grid_set')
  })

  it('refuses to remove a build-up still in use, and removes it once taken off', async () => {
    await ok({ plan: 'flat.json', build_up: 'cavity', walls: ['ext-north'] })
    expect(await refused({ plan: 'flat.json', remove: ['cavity'] }, 'flat.json')).toContain('still used by wall "ext-north"')
    const off = await ok({ plan: 'flat.json', build_up: 'cavity', walls: ['ext-north'], unassign: true })
    expect(off.text).toContain('Took build-up "cavity" off wall "ext-north"')
    expect(filed('flat.json').walls.find((w) => w.id === 'ext-north')!.buildUp).toBeUndefined()
    await ok({ plan: 'flat.json', remove: ['cavity'] })
    expect(filed('flat.json').buildUps!.map((u) => u.id)).not.toContain('cavity')
  })

  it('gives a wall type a build-up, which its walls then read', async () => {
    const reply = await ok({ plan: 'typed.json', build_up: 'stud', name: 'Stud wall', layers: [{ material: 'Board', thickness: 0.0125 }, { material: 'Studs', thickness: 0.075, kind: 'cavity' }, { material: 'Board', thickness: 0.0125 }], wall_types: ['partition'] })
    expect(reply.text).toContain('Gave wall type "partition" build-up "stud"')
    expect(reply.text).toMatch(/\d+ walls of the type read it/)
    const types = filed('typed.json').types as { walls: { id: string; buildUp?: string }[] }
    expect(types.walls[0]!.buildUp).toBe('stud')
  })

  it('gives a plan that states no floors its slab build-up on the floor Grid reads', async () => {
    await ok({ plan: 'plain.json', build_up: 'slab', name: 'Screeded slab', layers: SLAB, slabs: ['ground'], out: 'slabbed.json' })
    const floors = filed('slabbed.json').floors!
    expect(floors.map((f) => [f.id, f.slabBuildUp])).toEqual([['ground', 'slab']])
  })

  // SHT-70: Grid's three examples, added by name in the same call that gives one to a slab, and kept, not added twice.
  it('adds the three examples, a 115 mm stud wall, a 350 mm cavity wall and a 250 mm slab, and gives the slab to the floor in the same call', async () => {
    const reply = await ok({ plan: 'flat.json', examples: true, out: 'examples.json' })
    expect(reply.text).toContain('Added the example build-up "example-timber-stud-wall" ("Example: timber stud wall"): 0.115 m in all')
    expect(reply.text).toContain('"example-masonry-cavity-wall" ("Example: masonry cavity wall"): 0.350 m in all')
    const ids = (file: string): string[] => filed(file).buildUps!.map((u) => u.id).filter((id) => id.startsWith('example-'))
    expect(ids('examples.json')).toEqual(['example-timber-stud-wall', 'example-masonry-cavity-wall', 'example-concrete-slab'])
    const again = await ok({ plan: 'examples.json', examples: true, build_up: 'example-concrete-slab', slabs: ['ground'] })
    expect(again.text).not.toContain('Added the example')
    const plan = filed('examples.json')
    expect(ids('examples.json')).toHaveLength(3)
    expect(again.text).toContain('already: kept as they are')
    expect(plan.floors![0]!.slabBuildUp).toBe('example-concrete-slab')
  })
})
