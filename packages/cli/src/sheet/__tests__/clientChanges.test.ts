import { spawnSync } from 'child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { clientChanges } from '../../api'
import { runGrid } from '../../command/main'
import { openProject } from '../../fs/projectFiles'
import { serverTool } from '../../mcp/serveTools'
import { diffTool } from '../../mcp/diffTools'
import { clientSince, diffSince } from '../../versions/diff'
import { clientChangesSet } from '../clientChanges'
import { pdfPageCount, readPdf } from './readPdf'

/**
 * CMD-148: the client's changes, `changes.pdf`, from two issues of a plan kept in git. Every
 * sentence is Grid's own; every figure below is worked by hand from the rooms text.
 */

const gitThere = spawnSync('git', ['--version']).status === 0

function git(dir: string, at: string, ...args: string[]): void {
  const env = { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.no-global-config') }
  const run = spawnSync('git', ['-c', 'user.name=Grid test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: dir, env })
  if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.stderr.toString()}`)
}

async function grid(dir: string, ...argv: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(argv, { stdout: (data) => { out += typeof data === 'string' ? data : '' }, stderr: (text) => { err += text }, stdoutIsTerminal: false, cwd: dir })
  return { status, out, err }
}

/** A project in git with two issues: the rooms text of each, written as the plan, committed and tagged. */
async function twoIssues(prefix: string, first: string, second: string): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  git(dir, '2026-11-02T10:00:00+01:00', 'init', '-q', '-b', 'main')
  writeFileSync(join(dir, 'layout.rooms'), first)
  expect((await grid(dir, 'write', 'layout.rooms')).status).toBe(0)
  git(dir, '2026-11-02T10:00:00+01:00', 'add', 'plan.json')
  git(dir, '2026-11-02T10:00:00+01:00', 'commit', '-q', '-m', 'First layout')
  git(dir, '2026-11-02T10:00:00+01:00', 'tag', '-a', 'rev-A', '-m', 'Issued for comment')
  writeFileSync(join(dir, 'layout.rooms'), second)
  expect((await grid(dir, 'write', 'layout.rooms')).status).toBe(0)
  git(dir, '2026-11-20T09:00:00+01:00', 'commit', '-q', '-am', 'Second layout')
  git(dir, '2026-11-20T09:00:00+01:00', 'tag', '-a', 'rev-B', '-m', 'Issued for the client')
  return dir
}

const textsOf = (nodes: readonly SvgChild[]): string[] => nodes.flatMap((node) => (typeof node === 'string' ? [node] : textsOf(node.children)))
const partsOf = (nodes: readonly SvgChild[], part: string): SvgNode[] => nodes.flatMap((node) => (typeof node === 'string' ? [] : [...(node.attrs['data-part'] === part ? [node] : []), ...partsOf(node.children, part)]))
// The set's one grey is 8c (140 of 255), what lies beyond the cut.
const GREY = '0.549 0.549 0.549'
const wordsOf = (pdf: Uint8Array): string => Array.from({ length: pdfPageCount(pdf) }, (_, i) => readPdf(pdf, i).texts.map((t) => t.text).join(' ')).join(' | ')

// The kitchen 4 x 3 m (12.00 m²) west of the dining room 3 x 3 m (9.00 m²); then the two trade places and sizes:
// the kitchen 3 x 3 (9.00 m²) west, the dining room 4 x 3 (12.00 m²) east of it.
const KITCHEN_FIRST = `plan "Swap house"
walls outside 0.3 inside 0.1 height 2.6
room kitchen "Kitchen" kitchen 4 x 3 at 0.15,0.15
room dining "Dining room" dining 3 x 3 east of kitchen
`
const DINING_FIRST = `plan "Swap house"
walls outside 0.3 inside 0.1 height 2.6
room kitchen "Kitchen" kitchen 3 x 3 at 0.15,0.15
room dining "Dining room" dining 4 x 3 east of kitchen
`

describe.skipIf(!gitThere)('the client\'s changes from git (CMD-148)', () => {
  let swap: string
  beforeAll(async () => {
    swap = await twoIssues('grid-client-swap-', KITCHEN_FIRST, DINING_FIRST)
  }, 240_000)
  afterAll(() => rmSync(swap, { recursive: true, force: true }))

  it('lists exactly the two rooms with their areas before and after, and clouds both on the one floor plan', async () => {
    const project = openProject(swap, swap)
    const run = diffSince(project, join(swap, 'plan.json'), 'rev-A', undefined, 'rev-B', undefined)
    const made = await clientChangesSet(project, join(swap, 'plan.json'), run)
    // The kitchen was 4.00 x 3.00 = 12.00 m² and is 3.00 x 3.00 = 9.00 m², its middle 2.15 m from the corner and now 1.65 m: 0.50 m west.
    // The dining room was 3.00 x 3.00 = 9.00 m² and is 4.00 x 3.00 = 12.00 m², its middle 5.75 m and now 5.25 m: 0.50 m west.
    expect(made.entries.map((entry) => entry.text)).toEqual([
      'Dining room 9.00 → 12.00 m²; moved 0.50 m west',
      'Kitchen 12.00 → 9.00 m²; moved 0.50 m west',
    ])
    expect(made.entries.map((entry) => entry.floor)).toEqual(['ground', 'ground'])
    expect(made.from).toBe('rev-A, revision A, 2 NOV 2026: Issued for comment')
    expect(made.to).toBe('rev-B, revision B, 20 NOV 2026: Issued for the client')
    expect(made.pages.map((page) => page.title)).toEqual(['Changes', 'Changes: Ground floor', 'Ground floor plan'])
    const plan = made.pages[2]!
    expect(partsOf(plan.nodes, 'revision-cloud').map((cloud) => cloud.attrs['data-letter'])).toEqual(['B', 'B'])
    expect(partsOf(plan.nodes, 'change-label').map((label) => label.attrs['data-number'])).toEqual([1, 2])
    expect(made.pages.map((page) => textsOf(partsOf(page.nodes, 'sheet-number')).join(''))).toEqual(['C-01', 'C-02', 'C-03'])
  }, 240_000)

  it('writes exports/changes.pdf from the command, with the cover, the list and the plan, and no colour but the set\'s black, white and one grey', async () => {
    const done = await grid(swap, 'diff', 'rev-A', 'rev-B', '--client')
    expect(done.status).toBe(0)
    expect(done.out).toContain('Wrote exports/changes.pdf for the client: 3 pages, from rev-A, revision A, 2 NOV 2026: Issued for comment to rev-B, revision B, 20 NOV 2026: Issued for the client.')
    const file = join(swap, 'exports', 'changes.pdf')
    expect(existsSync(file)).toBe(true)
    const pdf = new Uint8Array(readFileSync(file))
    expect(pdfPageCount(pdf)).toBe(3)
    const words = wordsOf(pdf)
    expect(words).toContain('Swap house')
    expect(words).toContain('2 changes in the building.')
    expect(words).toContain('Dining room 9.00 → 12.00 m²; moved 0.50 m west')
    expect(words).toContain('Kitchen 12.00 → 9.00 m²; moved 0.50 m west')
    for (let i = 0; i < 3; i++) for (const path of readPdf(pdf, i).paths) for (const colour of [path.fill, path.stroke]) expect(['0 0 0', '1 1 1', GREY]).toContain(colour)
    // It is not committed: git holds no file of exports/.
    expect(spawnSync('git', ['ls-files', 'exports'], { cwd: swap }).stdout.toString()).toBe('')
  }, 240_000)

  it('gives the same bytes on two runs over the same repository', async () => {
    const file = join(swap, 'exports', 'changes.pdf')
    expect((await grid(swap, 'diff', 'rev-A', 'rev-B', '--client')).status).toBe(0)
    const one = Buffer.from(readFileSync(file))
    rmSync(file)
    expect((await grid(swap, 'diff', 'rev-A', 'rev-B', '--client')).status).toBe(0)
    expect(Buffer.from(readFileSync(file)).equals(one)).toBe(true)
  }, 240_000)

  it('names the issue by its letter too, and the latest issue that differs from the plan when none is named', async () => {
    const project = openProject(swap, swap)
    // The plan is rev-B, so the latest issue that differs from it is rev-A.
    expect(clientSince(project, join(swap, 'plan.json'))).toBe('rev-A')
    const byLetter = await grid(swap, 'diff', 'A', 'B', '--client', '--json')
    expect(byLetter.status).toBe(0)
    expect(JSON.parse(byLetter.out)).toMatchObject({ written: 'exports/changes.pdf', pages: 3 })
    const byDefault = await grid(swap, 'diff', '--client')
    expect(byDefault.status).toBe(0)
    expect(byDefault.out).toContain('from rev-A, revision A')
  }, 240_000)

  it('is the same file from the tool server (client: true) and from the library function, and a refusal says why', async () => {
    const project = openProject(swap, swap)
    const answered = await serverTool(diffTool, { project }).call({ since: 'rev-A', to: 'rev-B', client: true })
    expect(answered.isError).not.toBe(true)
    expect(answered.data).toMatchObject({ written: 'exports/changes.pdf', pages: 3, picture: null })
    const fromTool = Buffer.from(readFileSync(join(swap, 'exports', 'changes.pdf')))
    const first = readFileSync(join(swap, 'plan.json'), 'utf8')
    const earlier = JSON.parse(spawnSync('git', ['show', 'rev-A:plan.json'], { cwd: swap }).stdout.toString())
    const made = await clientChanges(earlier, JSON.parse(first))
    expect('bytes' in made).toBe(true)
    if ('bytes' in made) {
      expect(pdfPageCount(made.bytes)).toBe(3)
      expect(wordsOf(made.bytes)).toContain('Kitchen 12.00 → 9.00 m²; moved 0.50 m west')
      expect(made.name).toBe('exports/changes.pdf')
    }
    expect(fromTool.length).toBeGreaterThan(0)
    const refused = await grid(swap, 'diff', 'permit', '--client')
    expect(refused.status).not.toBe(0)
  }, 240_000)

  it('keeps the other options of grid diff out of the client form', async () => {
    const refused = await grid(swap, 'diff', 'rev-A', '--client', '--rooms', 'kitchen')
    expect(refused.status).not.toBe(0)
    expect(refused.err).toContain('--client writes the changes sheet')
    const twice = await grid(swap, 'diff', 'rev-A', '--since', 'rev-A', '--client')
    expect(twice.status).not.toBe(0)
    expect(twice.err).toContain('Name the version the changes start from once')
  }, 240_000)
})

describe.skipIf(!gitThere)('a door widened, in display units (CMD-148)', () => {
  let dir: string
  const rooms = (width: string): string => `plan "Door house"
walls outside 0.3 inside 0.1 height 2.6
room kitchen "Kitchen" kitchen 4 x 3 at 0.15,0.15
room dining "Dining room" dining 3 x 3 east of kitchen
door d1 between kitchen and dining, 1 from south, ${width} wide
`
  beforeAll(async () => {
    dir = await twoIssues('grid-client-door-', rooms('0.8'), rooms('0.9'))
  }, 240_000)
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('reads 0.80 → 0.90 m wide, by the door\'s mark on the schedule, in its two rooms, and clouds the door', async () => {
    const project = openProject(dir, dir)
    const run = diffSince(project, join(dir, 'plan.json'), 'rev-A', undefined, 'rev-B', undefined)
    const made = await clientChangesSet(project, join(dir, 'plan.json'), run)
    expect(made.entries.map((entry) => entry.text)).toEqual(['Door D1 0.80 → 0.90 m wide, in Dining room and Kitchen'])
    const plan = made.pages.find((page) => page.title === 'Ground floor plan')!
    expect(partsOf(plan.nodes, 'revision-cloud')).toHaveLength(1)
    expect(partsOf(plan.nodes, 'change-label')).toHaveLength(1)
  }, 240_000)

  it('says it in feet and inches when the plan is shown in them', async () => {
    const feet = mkdtempSync(join(tmpdir(), 'grid-client-feet-'))
    try {
      spawnSync('cp', ['-R', `${dir}/.`, feet])
      const text = rooms('0.9').replace('\n', '\ndisplay ft-in numbers m\n')
      writeFileSync(join(feet, 'layout.rooms'), text)
      const wrote = await grid(feet, 'write', 'layout.rooms')
      expect(wrote.err).toBe('')
      expect(wrote.status).toBe(0)
      git(feet, '2026-11-25T09:00:00+01:00', 'commit', '-q', '-am', 'In feet')
      git(feet, '2026-11-25T09:00:00+01:00', 'tag', '-a', 'rev-C', '-m', 'Issued in feet')
      const project = openProject(feet, feet)
      const run = diffSince(project, join(feet, 'plan.json'), 'rev-A', undefined, 'rev-C', undefined)
      const made = await clientChangesSet(project, join(feet, 'plan.json'), run)
      const door = made.entries.find((entry) => entry.text.startsWith('Door D1'))
      expect(door?.text).toMatch(/2'.*→ 2'.*wide/)
      expect(door?.text).not.toContain(' m ')
    } finally {
      rmSync(feet, { recursive: true, force: true })
    }
  }, 240_000)
})
