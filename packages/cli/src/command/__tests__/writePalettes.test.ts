import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../main'

/**
 * WRT-121: a plan's own colours for a field go through rooms text both ways: `grid describe --as
 * rooms` writes them, and that text written to another plan file gives them back. A text with no
 * colours line written over the same file keeps the file's; one with colours lines replaces them.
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
  palettes?: Array<{ field: string; colours: Record<string, string> }>
}

const planOf = (dir: string, file: string): PlanFile => JSON.parse(readFileSync(join(dir, file), 'utf8')) as PlanFile

const HOUSE = [
  'plan "Colour house"',
  'walls outside 0.3 inside 0.1 height 2.6',
  'floor ground "Ground" slab 0.3',
  'room living "Living" living 5 x 4 at 0,0',
  'room bed "Bedroom" bedroom 3 x 4 east of living',
  'door d1 between living and bed, centred, 0.9 wide',
]
const LINES = ['colours use living "#c0392b", bedroom "#2e86c1"', 'colours "Fire zone" "Zone A" "#112233"']

async function project(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'grid-palettes-'))
  made.push(dir)
  expect((await grid(dir, 'init')).status).toBe(0)
  return dir
}

describe('a field\'s colours through rooms text (WRT-121)', () => {
  it('are written from the text, read back, and written again into another file the same', async () => {
    const dir = await project()
    writeFileSync(join(dir, 'plan.rooms'), `${[...HOUSE, ...LINES].join('\n')}\n`)
    const wrote = await grid(dir, 'write', 'plan.rooms', '--plan', 'house.json')
    expect(wrote.err).toBe('')
    expect(wrote.status).toBe(0)
    const plan = planOf(dir, 'house.json')
    expect(plan.palettes).toEqual([
      { field: 'use', colours: { living: '#c0392b', bedroom: '#2e86c1' } },
      { field: 'Fire zone', colours: { 'Zone A': '#112233' } },
    ])
    const back = await grid(dir, 'describe', 'house.json', '--as', 'rooms')
    expect(back.status).toBe(0)
    expect(back.out).toContain('colours use living "#c0392b"')
    writeFileSync(join(dir, 'back.rooms'), back.out)
    const copied = await grid(dir, 'write', 'back.rooms', '--plan', 'copy.json')
    expect(copied.err).toBe('')
    expect(copied.status).toBe(0)
    expect(planOf(dir, 'copy.json').palettes).toEqual(plan.palettes)
  })

  it('are kept when a text with no colours line is written over the same file, and replaced by one that writes some', async () => {
    const dir = await project()
    writeFileSync(join(dir, 'plan.rooms'), `${[...HOUSE, ...LINES].join('\n')}\n`)
    expect((await grid(dir, 'write', 'plan.rooms', '--plan', 'house.json')).status).toBe(0)
    const first = planOf(dir, 'house.json').palettes
    writeFileSync(join(dir, 'plain.rooms'), `${HOUSE.join('\n')}\n`)
    const plain = await grid(dir, 'write', 'plain.rooms', '--plan', 'house.json')
    expect(plain.err).toBe('')
    expect(plain.status).toBe(0)
    expect(planOf(dir, 'house.json').palettes).toEqual(first)
    writeFileSync(join(dir, 'other.rooms'), `${[...HOUSE, 'colours use living 000000'].join('\n')}\n`)
    const other = await grid(dir, 'write', 'other.rooms', '--plan', 'house.json')
    expect(other.err).toBe('')
    expect(other.status).toBe(0)
    expect(planOf(dir, 'house.json').palettes).toEqual([{ field: 'use', colours: { living: '#000000' } }])
  })
})
