import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../main'

/**
 * WRT-120: a plan's build-ups go through rooms text both ways: `grid describe --as rooms` writes
 * them, and that text written to another plan file gives them back. A text with no build-up line
 * written over the same file keeps the file's; one with build-up lines replaces them.
 */

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

async function grid(dir: string, ...args: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(args, {
    stdout: (data) => (out += typeof data === 'string' ? data : Buffer.from(data).toString('utf8')),
    stderr: (text) => (err += text),
    stdoutIsTerminal: false,
    cwd: dir,
  })
  return { status, out, err }
}

interface PlanFile {
  buildUps?: Array<{ id: string; name: string; layers: unknown[] }>
  walls: Array<{ id: string; buildUp?: string }>
  floors?: Array<{ id: string; slabBuildUp?: string; roofBuildUp?: string }>
}

const planOf = (dir: string, file: string): PlanFile => JSON.parse(readFileSync(join(dir, file), 'utf8')) as PlanFile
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

async function project(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'grid-build-ups-'))
  made.push(dir)
  expect((await grid(dir, 'init')).status).toBe(0)
  return dir
}

describe('build-ups through rooms text (WRT-120)', () => {
  it('are written from the text, read back, and written again into another file the same', async () => {
    const dir = await project()
    writeFileSync(join(dir, 'plan.rooms'), `${[...HOUSE, ...LINES].join('\n')}\n`)
    const wrote = await grid(dir, 'write', 'plan.rooms', '--plan', 'house.json')
    expect(wrote.err).toBe('')
    expect(wrote.status).toBe(0)
    const plan = planOf(dir, 'house.json')
    expect(plan.buildUps!.map((b) => b.id)).toEqual(['cavity', 'slab'])
    expect(plan.walls.find((w) => w.id === 's-wall')!.buildUp).toBe('cavity')
    expect(plan.floors![0]!.slabBuildUp).toBe('slab')
    const back = await grid(dir, 'describe', 'house.json', '--as', 'rooms')
    expect(back.status).toBe(0)
    expect(back.out).toContain('buildup cavity "Cavity wall" walls s-wall layers')
    writeFileSync(join(dir, 'back.rooms'), back.out)
    const copied = await grid(dir, 'write', 'back.rooms', '--plan', 'copy.json')
    expect(copied.err).toBe('')
    expect(copied.status).toBe(0)
    expect(buildUpsOf(planOf(dir, 'copy.json'))).toEqual(buildUpsOf(plan))
  })

  it('are kept when a text with no build-up line is written over the same file, and replaced by one that writes some', async () => {
    const dir = await project()
    writeFileSync(join(dir, 'plan.rooms'), `${[...HOUSE, ...LINES].join('\n')}\n`)
    expect((await grid(dir, 'write', 'plan.rooms', '--plan', 'house.json')).status).toBe(0)
    const first = buildUpsOf(planOf(dir, 'house.json'))
    writeFileSync(join(dir, 'plain.rooms'), `${HOUSE.join('\n')}\n`)
    const plain = await grid(dir, 'write', 'plain.rooms', '--plan', 'house.json')
    expect(plain.err).toBe('')
    expect(plain.status).toBe(0)
    expect(buildUpsOf(planOf(dir, 'house.json'))).toEqual(first)
    writeFileSync(join(dir, 'other.rooms'), `${[...HOUSE, 'buildup timber "Timber frame" walls s-wall layers board 0.3'].join('\n')}\n`)
    const other = await grid(dir, 'write', 'other.rooms', '--plan', 'house.json')
    expect(other.err).toBe('')
    expect(other.status).toBe(0)
    const now = planOf(dir, 'house.json')
    expect(now.buildUps!.map((b) => b.id)).toEqual(['timber'])
    expect(now.walls.find((w) => w.id === 's-wall')!.buildUp).toBe('timber')
    expect(now.floors![0]!.slabBuildUp).toBeUndefined()
  })
})
