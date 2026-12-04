import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../main'

/**
 * WRT-122: a plan's stages go through rooms text both ways: `grid describe --as rooms` writes
 * them, and that text written to another plan file gives them back. A text with no stage line
 * written over the same file keeps the file's; one with stage lines replaces them.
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
  stages?: Array<{ id: string; name: string }>
}

const planOf = (dir: string, file: string): PlanFile => JSON.parse(readFileSync(join(dir, file), 'utf8')) as PlanFile

const HOUSE = [
  'plan "Staged house"',
  'walls outside 0.3 inside 0.1 height 2.6',
  'room living "Living" living 5 x 4 at 0,0',
  'room bed "Bedroom" bedroom 3 x 4 east of living',
  'door d1 between living and bed, centred, 0.9 wide',
]
const LINES = ['stage strip "Strip out" start 2027-03-01 end 2027-03-12', 'stage build "Build" start 2027-03-15 builds d1']

async function project(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'grid-stages-'))
  made.push(dir)
  expect((await grid(dir, 'init')).status).toBe(0)
  return dir
}

describe('stages through rooms text (WRT-122)', () => {
  it('are written from the text, read back, and written again into another file the same', async () => {
    const dir = await project()
    writeFileSync(join(dir, 'plan.rooms'), `${[...HOUSE, ...LINES].join('\n')}\n`)
    const wrote = await grid(dir, 'write', 'plan.rooms', '--plan', 'house.json')
    expect(wrote.err).toBe('')
    expect(wrote.status).toBe(0)
    const plan = planOf(dir, 'house.json')
    expect(plan.stages).toEqual([
      { id: 'strip', name: 'Strip out', start: '2027-03-01', end: '2027-03-12' },
      { id: 'build', name: 'Build', start: '2027-03-15', builds: ['d1'] },
    ])
    const back = await grid(dir, 'describe', 'house.json', '--as', 'rooms')
    expect(back.status).toBe(0)
    expect(back.out).toContain('stage strip "Strip out" start 2027-03-01 end 2027-03-12')
    writeFileSync(join(dir, 'back.rooms'), back.out)
    const copied = await grid(dir, 'write', 'back.rooms', '--plan', 'copy.json')
    expect(copied.err).toBe('')
    expect(copied.status).toBe(0)
    expect(planOf(dir, 'copy.json').stages).toEqual(plan.stages)
  })

  it('are kept when a text with no stage line is written over the same file, and replaced by one that writes some', async () => {
    const dir = await project()
    writeFileSync(join(dir, 'plan.rooms'), `${[...HOUSE, ...LINES].join('\n')}\n`)
    expect((await grid(dir, 'write', 'plan.rooms', '--plan', 'house.json')).status).toBe(0)
    const first = planOf(dir, 'house.json').stages
    writeFileSync(join(dir, 'plain.rooms'), `${HOUSE.join('\n')}\n`)
    const plain = await grid(dir, 'write', 'plain.rooms', '--plan', 'house.json')
    expect(plain.err).toBe('')
    expect(plain.status).toBe(0)
    expect(planOf(dir, 'house.json').stages).toEqual(first)
    writeFileSync(join(dir, 'other.rooms'), `${[...HOUSE, 'stage all "All the work"'].join('\n')}\n`)
    const other = await grid(dir, 'write', 'other.rooms', '--plan', 'house.json')
    expect(other.err).toBe('')
    expect(other.status).toBe(0)
    expect(planOf(dir, 'house.json').stages).toEqual([{ id: 'all', name: 'All the work' }])
  })
})
