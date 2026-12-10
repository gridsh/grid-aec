import { spawnSync } from 'child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { runGrid } from '../../command/main'
import { openProject } from '../../fs/projectFiles'
import { GRID_TOOLS, serverTool } from '../../mcp/serveTools'
import { readConstructionSet } from '../../sheet/sheetFile'
import type { SetPage } from '../../sheet/set/page'

/**
 * CMD-153: `grid issue <name>` in a real git repository: the plan as committed, tagged and drawn
 * as the set in one step. The repository is made with the system git in a temp folder; the tag is
 * made by Grid's own `git tag`, read back by Grid's reader (SHT-74).
 */

const HOUSE = readFileSync(resolve(__dirname, '../../../fixtures/two-floor-house.json'), 'utf8')
const gitThere = spawnSync('git', ['--version']).status === 0

type Plan = { accepted?: { code: string; where: string; reason: string }[]; walls: { id: string; start: number[]; end: number[] }[]; rooms: { id: string; name: string; properties?: Record<string, unknown> }[] }

/** The two-floor house, with the missing stair between its floors accepted as a choice, so grid ci passes. */
function house(): Plan {
  const plan = JSON.parse(HOUSE) as Plan
  plan.accepted = [{ code: 'floor/no-stair', where: 'first', reason: 'The stair is not drawn in this test plan' }]
  return plan
}

/** Bed 2 widened by 0.30 m: the wall between it and the bathroom moved from x = 5.00 to 5.30 m, the walls it meets cut there. */
function widened(): Plan {
  const plan = house()
  const wall = (id: string) => plan.walls.find((w) => w.id === id)!
  wall('bb').start = [5.3, 4]
  wall('bb').end = [5.3, 8]
  wall('kb1').end = [5.3, 4]
  wall('kb2').start = [5.3, 4]
  wall('n1').end = [5.3, 8]
  wall('n2').start = [5.3, 8]
  return plan
}

const made: string[] = []
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

function git(dir: string, ...args: string[]): string {
  const run = spawnSync('git', ['-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.no-global-config') } })
  if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.stderr}`)
  return run.stdout.trim()
}

/** A repository with its tagger named in its own config, and the plan committed as plan.json. */
function repository(plan: Plan = house()): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-issue-'))
  made.push(dir)
  git(dir, 'init', '-q', '-b', 'main')
  git(dir, 'config', 'user.name', 'Grid test')
  git(dir, 'config', 'user.email', 'test@example.invalid')
  save(dir, plan)
  git(dir, 'add', 'plan.json')
  git(dir, 'commit', '-q', '-m', 'First layout')
  return dir
}

const save = (dir: string, plan: Plan): void => writeFileSync(join(dir, 'plan.json'), `${JSON.stringify(plan, null, 2)}\n`)

interface Run {
  readonly status: number
  readonly out: string
  readonly err: string
}

async function grid(dir: string, ...args: string[]): Promise<Run> {
  let out = ''
  let err = ''
  const status = await runGrid(args, { stdout: (text) => (out += String(text)), stderr: (text) => (err += text), stdoutIsTerminal: false, cwd: dir })
  return { status, out, err }
}

const tags = (dir: string): string[] => git(dir, 'tag', '--list').split('\n').filter((line) => line !== '')
const commitCount = (dir: string): number => Number(git(dir, 'rev-list', '--count', 'HEAD'))

function texts(nodes: readonly SvgChild[]): string[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [node] : texts(node.children)))
}

function parts(nodes: readonly SvgChild[], part: string): SvgNode[] {
  return nodes.flatMap((node) => (typeof node === 'string' ? [] : [...(node.attrs['data-part'] === part ? [node] : []), ...parts(node.children, part)]))
}

const tableRows = (page: SetPage): string[][] => parts(page.nodes, 'revision-row').map((row) => texts([row]))
const setOf = async (dir: string): Promise<SetPage[]> => [...(await readConstructionSet(openProject(dir, dir), 'plan.json', null, undefined, '2026-12-01')).set.pages]
const plansOf = (pages: readonly SetPage[], floor: string): SetPage[] => pages.filter((page) => page.family === 'plans' && page.floor === floor)

describe.skipIf(!gitThere)('grid issue (CMD-153)', () => {
  let dir: string
  beforeAll(() => {
    dir = repository()
  })

  it('tags the commit with an annotated tag holding the message, and the set\'s revision table has one row, A, "For client"', async () => {
    const before = commitCount(dir)
    const head = git(dir, 'rev-parse', 'HEAD')
    const done = await grid(dir, 'issue', 'rev-A', '--message', 'For client', '--date', '2026-12-01', '--json', 'plan.json')
    expect(done.err).toBe('')
    expect(done.status).toBe(0)
    // An annotated tag object, on HEAD, with the message; no commit was made.
    expect(git(dir, 'cat-file', '-t', 'rev-A')).toBe('tag')
    expect(git(dir, 'rev-parse', 'rev-A^{commit}')).toBe(head)
    expect(git(dir, 'tag', '-n1', '--list', 'rev-A')).toMatch(/^rev-A\s+For client$/)
    expect(commitCount(dir)).toBe(before)
    expect(tags(dir)).toEqual(['rev-A'])
    // What it answers.
    expect(JSON.parse(done.out)).toMatchObject({ tag: 'rev-A', letter: 'A', commit: head, message: 'For client', earlier: null, pages: expect.any(Number), warns: 0 })
    // The set is in exports/, and reads the new tag as its one issue.
    const written = JSON.parse(done.out).written as string
    expect(written).toMatch(/^exports\/.*construction\.pdf$/)
    expect(existsSync(join(dir, written))).toBe(true)
    const pages = await setOf(dir)
    for (const page of pages) expect(tableRows(page)).toEqual([['A', expect.stringMatching(/^\d{1,2} [A-Z]{3} 20\d\d$/), 'For client', 'Grid test']])
    // The first issue: every sheet is at A, with no cloud.
    for (const page of pages.slice(1)) expect(page.revision).toBe('A')
    expect(pages.flatMap((page) => parts(page.nodes, 'revision-cloud'))).toEqual([])
  }, 240_000)

  it('says what it did, in words, when it is not asked for JSON', async () => {
    const copy = repository()
    const done = await grid(copy, 'issue', 'permit', '--date', '2026-12-01', 'plan.json')
    expect(done.status).toBe(0)
    expect(done.out).toMatch(/^Issued "permit" as revision A: an annotated tag on [0-9a-f]{7} with the message "permit"\./)
    expect(done.out).toContain('It is the first issue: no clouds.')
    expect(done.out).toMatch(/Wrote "exports\/.*construction\.pdf", the construction set of \d+ pages\./)
  }, 240_000)

  it('after a change and a commit, rev-B gives a table of A and B, the changed sheet at B with one cloud and the unchanged one at A', async () => {
    save(dir, widened())
    git(dir, 'commit', '-q', '-am', 'Bed 2 widened by 300 mm')
    const done = await grid(dir, 'issue', 'rev-B', '--message', 'Bed 2 widened by 300 mm', '--date', '2026-12-01', '--json', 'plan.json')
    expect(done.status).toBe(0)
    expect(JSON.parse(done.out)).toMatchObject({ tag: 'rev-B', letter: 'B', earlier: 'rev-A' })
    expect(tags(dir)).toEqual(['rev-A', 'rev-B'])
    const pages = await setOf(dir)
    for (const page of pages) {
      expect(tableRows(page).map((row) => [row[0], row[2]])).toEqual([['A', 'For client'], ['B', 'Bed 2 widened by 300 mm']])
    }
    const [ground] = plansOf(pages, 'ground')
    const [first] = plansOf(pages, 'first')
    expect(ground!.revision).toBe('B')
    expect(parts(ground!.nodes, 'revision-cloud').map((cloud) => cloud.attrs['data-letter'])).toEqual(['B'])
    expect(first!.revision).toBe('A')
    expect(parts(first!.nodes, 'revision-cloud')).toEqual([])
  }, 480_000)

  it('refuses a plan with changes that are not committed, naming plan.json, and makes no tag', async () => {
    const copy = repository()
    const plan = house()
    plan.rooms.find((room) => room.id === 'kitchen')!.name = 'Kitchen diner'
    save(copy, plan)
    const refused = await grid(copy, 'issue', 'rev-A', 'plan.json')
    expect(refused.status).toBe(1)
    expect(refused.err).toBe('grid: "plan.json" has changes that are not committed, so it is not issued. Commit them, then issue it.\n')
    expect(tags(copy)).toEqual([])
    expect(existsSync(join(copy, 'exports'))).toBe(false)
  })

  it('refuses a set that fails grid ci, naming the finding, and makes no tag', async () => {
    const plan = house()
    plan.rooms.find((room) => room.id === 'bedroom')!.properties = { 'area stated': 20 }
    const copy = repository(plan)
    const refused = await grid(copy, 'issue', 'rev-A', 'plan.json')
    expect(refused.status).toBe(1)
    expect(refused.err).toContain('The set contradicts itself, so it is not issued: fail set/area-mismatch Room "Bedroom": 18.67 m², stated 20.00 m²; 18.67 m² fits')
    expect(tags(copy)).toEqual([])
    expect(existsSync(join(copy, 'exports'))).toBe(false)
  })

  it('refuses a name already used, and never moves the tag', async () => {
    const copy = repository()
    git(copy, 'tag', '-a', 'rev-A', '-m', 'Issued for comment')
    const tagged = git(copy, 'rev-parse', 'rev-A')
    save(copy, widened())
    git(copy, 'commit', '-q', '-am', 'Bed 2 widened by 300 mm')
    const refused = await grid(copy, 'issue', 'rev-A', 'plan.json')
    expect(refused.status).toBe(1)
    expect(refused.err).toBe('grid: There is already an issue "rev-A", revision A: an issue is never moved or replaced. Give another name.\n')
    expect(git(copy, 'rev-parse', 'rev-A')).toBe(tagged)
    // A tag that is no issue (this one names a file's blob) is refused by git itself, in Grid's words.
    git(copy, 'tag', 'v0', git(copy, 'rev-parse', 'HEAD:plan.json'))
    const odd = await grid(copy, 'issue', 'v0', 'plan.json')
    expect(odd.status).toBe(1)
    expect(odd.err).toBe('grid: There is already a tag "v0" in the repository: an issue is never moved or replaced. Give another name.\n')
  })

  it('refuses a name git does not take for a tag, one with a space, and a folder that is no repository of its own', async () => {
    const copy = repository()
    const dots = await grid(copy, 'issue', 'a..b', 'plan.json')
    expect(dots.status).toBe(1)
    expect(dots.err).toContain('"a..b" is not a name for an issue')
    const space = await grid(copy, 'issue', 'rev A', 'plan.json')
    expect(space.status).toBe(1)
    expect(space.err).toContain('"rev A" is not a name for an issue')
    expect(tags(copy)).toEqual([])
    const none = mkdtempSync(join(tmpdir(), 'grid-issue-none-'))
    made.push(none)
    writeFileSync(join(none, 'plan.json'), HOUSE)
    const nowhere = await grid(none, 'issue', 'rev-A', 'plan.json')
    expect(nowhere.status).toBe(1)
    expect(nowhere.err).toContain('An issue is a git tag on a commit that holds the plan, and Grid cannot read that commit: The project folder holds no git repository of its own')
    expect(readdirSync(none)).toEqual(['plan.json'])
  })

  it('answers through grid_issue with the same fields, and refuses a second call with the same name', async () => {
    const copy = repository()
    const project = openProject(copy, copy)
    const tool = GRID_TOOLS.find((t) => t.name === 'grid_issue')!
    const first = await serverTool(tool, { project }).call({ plan: 'plan.json', name: 'tender', message: 'Out to tender', date: '2026-12-01' })
    expect(first.isError).not.toBe(true)
    expect(first.data).toMatchObject({ tag: 'tender', letter: 'A', message: 'Out to tender', earlier: null, warns: 0 })
    expect(git(copy, 'tag', '-n1', '--list', 'tender')).toMatch(/^tender\s+Out to tender$/)
    const again = await serverTool(tool, { project }).call({ plan: 'plan.json', name: 'tender' })
    expect(again.isError).toBe(true)
    expect(again.text).toContain('There is already an issue "tender", revision A')
  }, 240_000)
})
