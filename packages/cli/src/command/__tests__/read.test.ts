import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { openProject } from '../../fs/projectFiles'
import { bench } from '../../mcp/__tests__/replay/harness'
import { GRID_TOOLS, serverTool } from '../../mcp/serveTools'
import { runGrid } from '../main'
import { READ_COMMANDS } from '../read'

/**
 * CMD-48: the reading tools that stay commands (`areas`, `schedule`, `takeoff`, `ci`), run in this
 * process through `runGrid`: the same answer as the tool server's, a table where there is one, and
 * `--fail-on` for CI.
 */

const flat = resolve(__dirname, '../../../../floorplan/fixtures/edits/flat-v00.json')
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-read-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'plan.json'), readFileSync(flat))
  writeFileSync(join(dir, 'other.json'), readFileSync(flat))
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

/** What the tool server answers to the same call, as `structuredContent`. */
async function served(dir: string, name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const tool = GRID_TOOLS.find((t) => t.name === name)!
  const answer = await serverTool(tool, { project: openProject(dir, dir, 'project') }).call({ ...args, whole: true })
  expect(answer.isError).toBeUndefined()
  return answer.data!
}

const SAME: readonly [string[], string, Record<string, unknown>][] = [
  [['areas'], 'grid_areas', {}],
  [['schedule', '--of', 'doors'], 'grid_schedule', { of: 'doors' }],
  [['takeoff', 'plan.json'], 'grid_takeoff', { plan: 'plan.json' }],
  [['schedule', '--narrower-than', '0.8'], 'grid_schedule', { narrower_than: 0.8 }],
]

describe('the reading commands', () => {
  it('has a command for each reading tool named', () => {
    expect(Object.keys(READ_COMMANDS)).toEqual(['areas', 'schedule', 'takeoff', 'part', 'figures', 'ci'])
  })

  it.each(SAME)('grid %j --json prints exactly the tool server\'s structured answer', async (args, tool, call) => {
    const dir = project()
    const ran = await grid(dir, ...args, '--json')
    expect(ran.err).toBe('')
    expect(ran.status).toBe(0)
    expect(JSON.parse(ran.out)).toEqual(await served(dir, tool, call))
  })

  it('prints the tool\'s text without --json', async () => {
    const ran = await grid(project(), 'schedule', '--narrower-than', '0.8', '--detail')
    expect(ran.status).toBe(0)
    expect(ran.out).not.toContain('General guidance')
    expect(ran.out).toContain('door-bath')
  })

  it('writes the tool\'s own CSV for areas, the same as --format csv', async () => {
    const dir = project()
    const asCsv = await grid(dir, 'areas', '--csv')
    expect(asCsv.status).toBe(0)
    expect(asCsv.out.trimEnd().split('\n').join('\n')).not.toContain('General guidance')
    expect(asCsv.out).toContain(',')
    expect((await grid(dir, 'areas', '--format', 'csv')).out).toBe(asCsv.out)
  })

  it('refuses --csv where the answer is no table, and --csv with --json', async () => {
    const checked = await grid(project(), 'ci', '--csv')
    expect(checked.status).toBe(2)
    expect(checked.err).toMatch(/^grid: ci has no option "--csv"\./)
    const both = await grid(project(), 'schedule', '--csv', '--json')
    expect(both.status).toBe(2)
    expect(both.err).toBe('grid: --json and --csv were both given: give one.\n')
  })

  it('exits 3 after printing the answer when --fail-on holds, and 0 when it does not', async () => {
    const dir = project()
    const narrow = await grid(dir, 'schedule', '--narrower-than', '0.8', '--fail-on', 'found', '--detail')
    expect(narrow.status).toBe(3)
    expect(narrow.out).toContain('door-bath')
    expect((await grid(dir, 'schedule', '--narrower-than', '0.6', '--fail-on', 'found')).status).toBe(0)
    expect((await grid(dir, 'schedule', '--narrower-than', '0.6', '--fail-on', 'none')).status).toBe(3)
    expect((await grid(dir, 'areas', '--fail-on', 'unproven')).status).toBe(0)
  })

  it('refuses a --fail-on condition the command does not take, or one that means nothing for the call, before running', async () => {
    const unknown = await grid(project(), 'areas', '--fail-on', 'found')
    expect(unknown.status).toBe(2)
    expect(unknown.err).toBe('grid: --fail-on takes unproven.\n')
    expect((await grid(project(), 'takeoff', '--fail-on', 'assumed')).status).toBe(2)
  })

  it('names the tool\'s arguments as options in a refusal, and refuses a plan it cannot read with exit 1', async () => {
    const dir = project()
    const missing = await grid(dir, 'areas', 'nothing.json')
    expect(missing.status).toBe(1)
    const stray = await grid(dir, 'schedule', '--of', 'openings', '--narrower-than', '0.8')
    expect(stray.status).toBe(1)
    expect(stray.err).toBe('grid: --of openings takes no --narrower-than.\n')
  })

  it('shows each command\'s options from its tool, and lists the commands in the overview', async () => {
    const help = await grid(project(), 'schedule', '--help')
    expect(help.status).toBe(0)
    expect(help.out).toMatch(/^Usage: grid schedule /)
    expect(help.out).toContain('--narrower-than <value>')
    expect(help.out).toContain('--fail-on <value>')
    const overview = await grid(project(), '--help')
    for (const name of Object.keys(READ_COMMANDS)) expect(overview.out).toContain(`\n  ${name} `)
  })
})

describe('what the narrow measure answers', () => {
  it('names the door narrower than the figure given, with its width', async () => {
    const b = bench({ 'plan.json': JSON.parse(readFileSync(flat, 'utf8')) })
    try {
      const reply = await b.call('grid_measure', { plan: 'plan.json', what: 'narrow', under: 0.8 })
      expect(reply.isError, reply.text).toBe(false)
      expect(reply.text).not.toContain('General guidance')
      expect(reply.text).toContain('Narrower than 0.80 m: door "door-bath" 0.70 m')
    } finally {
      b.close()
    }
  })
})

describe('grid check --fail-on', () => {
  it('exits 3 on a plan with a problem to act on, and 0 on one with none', async () => {
    const dir = project()
    expect((await grid(dir, 'check', '--fail-on', 'problems')).status).toBe(0)
    const plan = JSON.parse(readFileSync(flat, 'utf8')) as { openings: { id: string }[] }
    plan.openings = plan.openings.filter((o) => o.id !== 'door-entrance')
    writeFileSync(join(dir, 'plan.json'), JSON.stringify(plan))
    const ran = await grid(dir, 'check', '--fail-on', 'problems')
    expect(ran.status).toBe(3)
    expect(ran.out).not.toContain('General guidance')
    expect((await grid(dir, 'check', '--fail-on', 'notes')).status).toBe(3)
    const wrong = await grid(dir, 'check', '--fail-on', 'any')
    expect(wrong.status).toBe(2)
    expect(wrong.err).toBe('grid: --fail-on takes problems or notes.\n')
  })
})
