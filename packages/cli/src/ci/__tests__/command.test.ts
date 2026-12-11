import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { flat } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { ciPlan } from '../../api'
import { runGrid } from '../../command/main'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS, serverTool } from '../../mcp/serveTools'
import { CI_TOOL_NAME } from '../../mcp/ciTool'

/**
 * QAR-22: `grid ci`, `grid_ci` and `ciPlan` give one answer: the command run in this process
 * through `runGrid`, the tool as the server runs it, the library on the same plan in memory.
 */

const house = readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')
const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

/** The flat, its bedroom stating 12 m², which its walls do not enclose. */
function stated(): FloorPlan {
  const plan = flat()
  plan.rooms.find((r) => r.id === 'bedroom')!.properties = { 'area stated': 12 }
  return plan
}

const brief = { version: '1', rooms: [{ name: 'Study', level: 'must', source: 'given', quote: 'a study' }] }
const firm = { version: '1', sheets: { list: ['cover', 'plans', 'details'] } }

function project(files: Record<string, string | object>): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-ci-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`)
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

async function served(dir: string, plan: string): Promise<{ text: string; data: Record<string, unknown> }> {
  const tool = GRID_TOOLS.find((t) => t.name === CI_TOOL_NAME)!
  const answer = await serverTool(tool, { project: openProject(dir, dir, 'project') }).call({ plan, whole: true, detail: true })
  expect(answer.isError).toBeUndefined()
  return { text: answer.text, data: answer.data! }
}

/** The answer's lines from its findings to its last, without the label a report starts with. */
const findingLines = (text: string): string[] => text.split('\n').filter((line) => /^(fail|warn) |^ci: /.test(line))

describe('grid ci on the sample house', () => {
  it('passes, exit 0, with ci: pass as its last line', async () => {
    const dir = project({ 'house.json': house })
    const run = await grid(dir, 'ci', 'house.json')
    expect(run.status).toBe(0)
    expect(run.out.trimEnd().split('\n').at(-1)).toBe('ci: pass')
    const library = ciPlan(house)
    expect(library.ok && library.pass).toBe(true)
  })
})

describe('grid ci, grid_ci and ciPlan agree', () => {
  it('on a set that fails: the same findings, the same lines, exit 3', async () => {
    const plan = stated()
    const dir = project({ 'plan.json': plan, 'plan.brief.json': brief, 'firm-standards.json': firm })
    const run = await grid(dir, 'ci', 'plan.json', '--detail')
    expect(run.status).toBe(3)
    const tool = await served(dir, 'plan.json')
    const library = ciPlan(plan, { brief, project: { firmStandards: firm } })
    if (!library.ok) throw new Error('ciPlan refused')
    // QAR-24: grid ci and grid_ci build the construction set and check its sheets as well; ciPlan
    // does not, and gives the rest. The flat's sheets only warn, so the three that fail are the same.
    const ofPlan = (lines: string[]): string[] => lines.filter((line) => !/^\w+ sheet\//.test(line))
    expect(library.text.split('\n')).toEqual(ofPlan(findingLines(run.out)))
    expect(findingLines(tool.text)).toEqual(findingLines(run.out))
    expect(library.findings.map((f) => f['code'])).toEqual(['set/area-mismatch', 'brief/room-missing', 'set/sheet-missing'])
    expect(library.text.split('\n').at(-1)).toBe('ci: fail (3)')
    const found = tool.data['findings'] as readonly Record<string, unknown>[]
    expect(found.filter((f) => !String(f['code']).startsWith('sheet/'))).toEqual(library.findings)
    expect(found.filter((f) => String(f['code']).startsWith('sheet/')).every((f) => f['severity'] === 'warn')).toBe(true)
    expect([tool.data['pass'], tool.data['fails'], tool.data['warns']]).toEqual([false, 3, found.length - 3])
    const json = await grid(dir, 'ci', 'plan.json', '--json')
    expect(json.status).toBe(3)
    const data = JSON.parse(json.out) as Record<string, unknown>
    expect(data['findings']).toEqual(found)
  })

  it('on a set that only warns: exit 0, and 3 with --fail-on warn', async () => {
    const dir = project({ 'plan.json': flat(), 'plan.brief.json': { ...brief, rooms: [{ ...brief.rooms[0], level: 'should' }] } })
    const run = await grid(dir, 'ci', 'plan.json')
    expect(run.status).toBe(0)
    expect(findingLines(run.out).at(-1)).toBe('ci: pass')
    expect(findingLines(run.out)[0]).toMatch(/^warn brief\/room-missing /)
    expect((await grid(dir, 'ci', 'plan.json', '--fail-on', 'warn')).status).toBe(3)
  })
})

describe('grid ci --plans-only, as the git hook runs it', () => {
  it('checks each plan named, passes over a file that is no plan, and ends with one line for them all', async () => {
    const dir = project({ 'a.json': flat(), 'b.json': stated(), 'package.json': { name: 'x' } })
    const run = await grid(dir, 'ci', '--plans-only', 'a.json', 'b.json', 'package.json')
    expect(run.status).toBe(3)
    const lines = run.out.trimEnd().split('\n')
    expect(lines).toContain('"a.json":')
    expect(lines).toContain('"b.json":')
    expect(lines.at(-1)).toBe('ci: fail (1)')
    expect(run.out).toContain('"package.json"')
  })

  it('passes when every plan passes, and when no file named is a plan', async () => {
    const dir = project({ 'a.json': flat(), 'package.json': { name: 'x' } })
    expect(await grid(dir, 'ci', '--plans-only', 'a.json')).toMatchObject({ status: 0 })
    const none = await grid(dir, 'ci', '--plans-only', 'package.json')
    expect(none.status).toBe(0)
    expect(none.out.trimEnd().split('\n').at(-1)).toBe('ci: pass')
    const nothing = await grid(dir, 'ci', '--plans-only')
    expect(nothing.status).toBe(0)
  })

  it('refuses two plans without it', async () => {
    const dir = project({ 'a.json': flat(), 'b.json': flat() })
    expect((await grid(dir, 'ci', 'a.json', 'b.json')).status).toBe(2)
  })
})
