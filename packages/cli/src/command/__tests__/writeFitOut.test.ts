import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../main'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * WRT-75: `grid_write_rooms` writes a fit-out on a base plan from rooms text: the file names its
 * base and holds only the fit-out's own walls, rooms and openings; `grid_describe as=rooms` reads
 * it back on its base, and that text writes again over it as any read-back does.
 */

const SHELL = ['walls outside 0.3 inside 0.2', 'room unit "Unit" office 11.7 x 7.7 at 0.15,0.15', 'door entrance in unit south, 1 from west, 1.2 wide'].join('\n')
const FIT_OUT = [
  'base shell.json',
  'walls outside 0.2 inside 0.1',
  'room front "Reception" office 5.8 x 7.7 at 0.15,0.15',
  'room back "Treatment" office 5.8 x 7.7 east of front',
  'door d1 between front and back, centred, 0.9 wide',
].join('\n')

const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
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

/** A project with the shell written as shell.json. */
async function project(): Promise<Bench> {
  const b = bench({})
  made.push(b)
  const shell = await b.call('grid_write_rooms', { plan: 'shell.json', rooms: SHELL })
  expect(shell.isError, shell.text).toBe(false)
  return b
}

const write = (b: Bench, rooms: string, extra: Record<string, unknown> = {}) => b.call('grid_write_rooms', { plan: 'plan.json', rooms, ...extra })

describe('grid_write_rooms on a base plan (WRT-75)', () => {
  it('writes a fit-out that names its base and holds only its own parts', async () => {
    const b = await project()
    const ran = await write(b, FIT_OUT)
    expect(ran.isError, ran.text).toBe(false)
    expect(ran.text).toContain('Fitted out in the base plan "shell.json"')
    expect(ran.text).toContain('The rooms rest on 4 of its walls')
    const plan = JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as { base: string; walls: { id: string }[]; openings: { id: string }[] }
    expect(plan.base).toBe('shell.json')
    expect(plan.walls.map((w) => w.id)).toEqual(['w-front-back'])
    expect(plan.openings.map((o) => o.id)).toEqual(['d1'])
    // The shell is as it was.
    const shell = JSON.parse(readFileSync(join(b.folder, 'shell.json'), 'utf8')) as { walls: unknown[] }
    expect(shell.walls).toHaveLength(4)
    const check = await grid(b.folder, 'check', '--detail')
    expect(check.out).toContain('fitted out in "shell.json"')
    expect(check.out).toContain('No findings.')
    expect(check.out).toContain('To look at (1): 1 not checked.')
  })

  it('reads the fit-out back on its base, and writes that text again over it', async () => {
    const b = await project()
    expect((await write(b, FIT_OUT)).isError).toBe(false)
    const before = readFileSync(join(b.folder, 'plan.json'), 'utf8')
    const read = await b.call('grid_describe', { plan: 'plan.json', as: 'rooms' })
    expect(read.isError).toBe(false)
    expect(read.text).toContain('\nbase shell.json\n')
    expect(read.text).not.toContain('raw ')
    const again = await write(b, read.text)
    expect(again.isError, again.text).toBe(false)
    const after = JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as Record<string, unknown>
    const was = JSON.parse(before) as Record<string, unknown>
    for (const key of ['base', 'walls', 'rooms', 'openings']) expect(after[key], key).toEqual(was[key])
  })

  it('refuses another base, or none, over a fit-out unless asked to replace it', async () => {
    const b = await project()
    expect((await write(b, FIT_OUT)).isError).toBe(false)
    writeFileSync(join(b.folder, 'other.json'), readFileSync(join(b.folder, 'shell.json')))
    const other = await write(b, FIT_OUT.replace('base shell.json', 'base other.json'), { replace: true })
    expect(other.isError, other.text).toBe(false)
    expect((JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as { base: string }).base).toBe('other.json')
    const refused = await write(b, FIT_OUT)
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('is a fit-out on the base plan "other.json", and this rooms text names "shell.json"')
    const none = await write(b, SHELL)
    expect(none.isError).toBe(true)
    expect(none.text).toContain('names no base')
  })

  it('refuses a base outside the project, one that is not there, and the plan as its own base', async () => {
    const b = await project()
    const out = await write(b, FIT_OUT.replace('base shell.json', 'base ../shell.json'))
    expect(out.isError).toBe(true)
    expect(out.text).toContain('The rooms text was not written, and the plan is as it was')
    const missing = await write(b, FIT_OUT.replace('base shell.json', 'base nowhere.json'))
    expect(missing.isError).toBe(true)
    expect(missing.text).toContain('There is no file')
    const self = await b.call('grid_write_rooms', { plan: 'shell.json', rooms: FIT_OUT })
    expect(self.isError).toBe(true)
    expect(self.text).toContain('is the plan it would write')
  })
})
