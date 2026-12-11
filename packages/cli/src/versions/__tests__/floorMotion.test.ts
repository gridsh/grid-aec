import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { runGrid } from '../../command/main'
import { markStart } from './inFolder'

/**
 * CMD-116: a tower written again at another twist is one floor line in `grid diff`, its rooms
 * left out of the room list, and `grid diff` takes the plan with `--plan`.
 */

const tower = (turn: number): string => {
  const done = compileRoomsText(`plan "Tower"
walls outside 0.3 inside 0.1 height 2.8
floor f00 "Typical floor" level 0 elevation 0 slab 0.2
room east "East flat" living 12 x 16 at 0,0
room west "West flat" living 12 x 16 east of east
door d1 between east and west, centred, 0.9 wide
window w1 in east south, centred, 1.8 wide
repeat floors 9 from f00 with openings turn ${turn} rise 3
`)
  expect(done.problems).toEqual([])
  return `${JSON.stringify(done.plan, null, 2)}\n`
}

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-floor-motion-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
  return dir
}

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

describe('grid diff of a tower written again at another twist', () => {
  it('says the turned floors in one line and lists none of their rooms', async () => {
    const dir = project({ 'tower.json': tower(3) })
    expect((await markStart(dir, { plan: 'tower.json' })).isError).toBe(false)
    writeFileSync(join(dir, 'tower.json'), tower(4))
    const run = await grid(dir, 'diff', '--plan', 'tower.json', '--since', 'start', '--detail')
    expect(run.err).toBe('')
    expect(run.status).toBe(0)
    expect(run.out).toContain('Floors "f01" to "f09" turned 1° to 9° counter-clockwise, 1° more each floor up, areas unchanged')
    expect(run.out).not.toContain('192.00 m² → 192.00 m²')
    expect(run.out).not.toMatch(/^Rooms:/m)
    expect(run.out).toMatch(/Changes \(1\):/)
  })

  it('gives the floors, their turns and their rooms as data', async () => {
    const dir = project({ 'tower.json': tower(3) })
    expect((await markStart(dir, { plan: 'tower.json' })).isError).toBe(false)
    writeFileSync(join(dir, 'tower.json'), tower(4))
    const run = await grid(dir, 'diff', '--plan', 'tower.json', '--json')
    const data = JSON.parse(run.out) as { floorMotions: { floor: string; degrees: number }[]; rooms: { status: string; withFloor: string | null }[] }
    expect(data.floorMotions.map((m) => m.floor)).toEqual(['f01', 'f02', 'f03', 'f04', 'f05', 'f06', 'f07', 'f08', 'f09'])
    expect(data.floorMotions.map((m) => Math.round(m.degrees))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(data.rooms.filter((r) => r.withFloor !== null)).toHaveLength(18)
    expect(data.rooms.filter((r) => r.withFloor !== null).every((r) => r.status === 'moved')).toBe(true)
  })

  it('refuses the plan named twice', async () => {
    const dir = project({ 'tower.json': tower(3) })
    const run = await grid(dir, 'diff', 'tower.json', '--plan', 'tower.json')
    expect(run.status).not.toBe(0)
    expect(run.err).toContain('diff takes one plan')
  })
})
