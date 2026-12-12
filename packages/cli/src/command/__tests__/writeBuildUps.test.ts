import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * WRT-120: a plan's build-ups go through rooms text both ways: `grid_describe as=rooms` writes
 * them, and that text written to another plan file gives them back. A text with no build-up line
 * written over the same file keeps the file's; one with build-up lines replaces them.
 */

const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

interface PlanFile {
  buildUps?: Array<{ id: string; name: string; layers: unknown[] }>
  walls: Array<{ id: string; buildUp?: string }>
  floors?: Array<{ id: string; slabBuildUp?: string; roofBuildUp?: string }>
}

const planOf = (b: Bench, file: string): PlanFile => JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as PlanFile
const buildUpsOf = (plan: PlanFile): unknown => ({
  buildUps: plan.buildUps,
  walls: plan.walls.filter((w) => w.buildUp !== undefined).map((w) => [w.id, w.buildUp]),
  floors: (plan.floors ?? []).map((f) => [f.id, f.slabBuildUp, f.roofBuildUp]),
})

const HOUSE = [
  'plan "Build-up house"',
  'walls outside 0.3 inside 0.1 height 2.6',
  'floor ground "Ground" slab 0.3',
  'room living "Living" living 5 x 4 at 0,0',
  'room bed "Bedroom" bedroom 3 x 4 east of living',
  'wall living south id s-wall',
  'door d1 between living and bed, centred, 0.9 wide',
]
const LINES = ['buildup cavity "Cavity wall" walls s-wall layers "Facing brick" 0.1, cavity 0.05 cavity, "Mineral wool" 0.05 insulation, block 0.1', 'buildup slab "Ground slab" slabs ground layers screed 0.05 screed, concrete 0.25']

function project(): Bench {
  const b = bench({})
  made.push(b)
  return b
}

describe('build-up layers through grid_write_rooms (FIX-11)', () => {
  const THREE = 'buildup ext-wall "External wall" walls s-wall layers "Timber cladding" 0.02, "Battens" 0.025, "Studs" 0.14 solid'
  const FOUR = 'buildup slab "Ground slab" slabs ground layers "Screed" 0.05 screed, "Concrete" 0.25, "Insulation" 0.1 insulation, "Hardcore" 0.15'

  it('puts the layers of two build-ups in the plan, in order, and gives the same lines back', async () => {
    const b = project()
    const wrote = await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${[...HOUSE, THREE, FOUR].join('\n')}\n` })
    expect(wrote.isError, wrote.text).toBe(false)
    const plan = planOf(b, 'house.json')
    const layers = (id: string): unknown => plan.buildUps!.find((x) => x.id === id)!.layers
    expect(layers('ext-wall')).toEqual([{ material: 'Timber cladding', thickness: 0.02 }, { material: 'Battens', thickness: 0.025 }, { material: 'Studs', thickness: 0.14, kind: 'solid' }])
    expect(layers('slab')).toEqual([{ material: 'Screed', thickness: 0.05, kind: 'screed' }, { material: 'Concrete', thickness: 0.25 }, { material: 'Insulation', thickness: 0.1, kind: 'insulation' }, { material: 'Hardcore', thickness: 0.15 }])
    expect(plan.walls.find((w) => w.id === 's-wall')!.buildUp).toBe('ext-wall')
    const back = await b.call('grid_describe', { plan: 'house.json', as: 'rooms' })
    expect(back.text).toContain(THREE)
    expect(back.text).toContain(FOUR)
  })
})

describe('build-ups through rooms text (WRT-120)', () => {
  it('are written from the text, read back, and written again into another file the same', async () => {
    const b = project()
    const wrote = await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${[...HOUSE, ...LINES].join('\n')}\n` })
    expect(wrote.isError, wrote.text).toBe(false)
    const plan = planOf(b, 'house.json')
    expect(plan.buildUps!.map((x) => x.id)).toEqual(['cavity', 'slab'])
    expect(plan.walls.find((w) => w.id === 's-wall')!.buildUp).toBe('cavity')
    expect(plan.floors![0]!.slabBuildUp).toBe('slab')
    const back = await b.call('grid_describe', { plan: 'house.json', as: 'rooms' })
    expect(back.isError).toBe(false)
    expect(back.text).toContain('buildup cavity "Cavity wall" walls s-wall layers')
    const copied = await b.call('grid_write_rooms', { plan: 'copy.json', rooms: back.text })
    expect(copied.isError, copied.text).toBe(false)
    expect(buildUpsOf(planOf(b, 'copy.json'))).toEqual(buildUpsOf(plan))
  })

  it('are kept when a text with no build-up line is written over the same file, and replaced by one that writes some', async () => {
    const b = project()
    expect((await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${[...HOUSE, ...LINES].join('\n')}\n` })).isError).toBe(false)
    const first = buildUpsOf(planOf(b, 'house.json'))
    const plain = await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${HOUSE.join('\n')}\n` })
    expect(plain.isError, plain.text).toBe(false)
    expect(buildUpsOf(planOf(b, 'house.json'))).toEqual(first)
    const other = await b.call('grid_write_rooms', { plan: 'house.json', rooms: `${[...HOUSE, 'buildup timber "Timber frame" walls s-wall layers board 0.3'].join('\n')}\n` })
    expect(other.isError, other.text).toBe(false)
    const now = planOf(b, 'house.json')
    expect(now.buildUps!.map((x) => x.id)).toEqual(['timber'])
    expect(now.walls.find((w) => w.id === 's-wall')!.buildUp).toBe('timber')
    expect(now.floors![0]!.slabBuildUp).toBeUndefined()
  })
})
