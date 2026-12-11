import { spawnSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../../command/main'
import { GENERATED_IGNORED } from '../../export/projectExports'
import { openProject } from '../../fs/projectFiles'
import { handleLine } from '../../mcp/protocol'
import { projectTools } from '../../mcp/serveTools'
import { readHistory } from '../history'
import { readMarkers } from '../markers'
import { namedVersion } from '../named'
import { undoLast } from '../restore'

/**
 * CMD-150: git is a plan's history. In a project inside a git repository the change log, the
 * checkpoints and the markers are kept under `.git/grid/`, so a commit holds only the source and
 * undo still works between commits; the named versions read the commits where git has them.
 * Every repository here is made with the system's git, in a temporary folder.
 */

const gitThere = spawnSync('git', ['--version']).status === 0
const made: string[] = []
afterAll(() => {
  for (const folder of made) rmSync(folder, { recursive: true, force: true })
})

function folder(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'grid-git-')))
  made.push(dir)
  return dir
}

function git(dir: string, ...args: string[]): string {
  const run = spawnSync('git', ['-c', 'user.name=Grid test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args], { cwd: dir })
  if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.stderr.toString()}`)
  return run.stdout.toString()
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

/** The tool server on a folder, as an agent's host calls it. */
function tools(dir: string): (name: string, args: Record<string, unknown>) => Promise<{ text: string; isError: boolean }> {
  const served = projectTools(openProject(dir, dir, 'project'))
  let id = 1
  return async (name, args) => {
    const line = JSON.stringify({ jsonrpc: '2.0', id: id++, method: 'tools/call', params: { name, arguments: args } })
    const out = JSON.parse((await handleLine(line, served)) as string) as { result: { content: Array<{ type: string; text?: string }>; isError?: boolean } }
    return { text: out.result.content.find((c) => c.type === 'text')?.text ?? '', isError: out.result.isError === true }
  }
}

/** Every file under a folder, `.git` left out, sorted. */
function tree(dir: string, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === '.git') return []
    const name = `${prefix}${entry.name}`
    return entry.isDirectory() ? tree(join(dir, entry.name), `${name}/`) : [name]
  }).sort()
}

const ROOMS = [
  'room living "Living room" living 4.0 x 3.5 at 0,0',
  'room kitchen "Kitchen" kitchen 2.5 x 3.5 east of living',
  'door front in living south, centred, 0.9 wide, opens in',
  'opening pass between living and kitchen, centred, 0.9 wide',
].join('\n')

/** A Grid project in a new repository: init, a plan written from rooms text and three changes. */
async function threeChanges(dir: string): Promise<{ call: ReturnType<typeof tools>; before: string[] }> {
  git(dir, 'init', '-q')
  expect((await grid(dir, 'init')).status).toBe(0)
  const call = tools(dir)
  const wrote = await call('grid_write_rooms', { plan: 'plan.json', rooms: ROOMS, replace: true })
  expect(wrote.isError, wrote.text).toBe(false)
  const before: string[] = []
  for (const name of ['Cook room', 'Galley', 'Scullery']) {
    before.push(readFileSync(join(dir, 'plan.json'), 'utf8'))
    const renamed = await call('grid_rename_room', { room: 'kitchen', name })
    expect(renamed.isError, renamed.text).toBe(false)
  }
  return { call, before }
}

describe.skipIf(!gitThere)('a Grid project in git commits only its source (CMD-150)', () => {
  it('commits plan.json, grid.json, .gitignore and .gitattributes, and no log, checkpoint, marker or export', async () => {
    const dir = folder()
    await threeChanges(dir)
    expect((await tools(dir)('grid_mark_start', { name: 'kept' })).isError).toBe(false)
    expect((await tools(dir)('grid_export', { plan: 'plan.json', format: 'dxf' })).isError).toBe(false)
    git(dir, 'add', '-A')
    git(dir, 'commit', '-q', '-m', 'A plan and three changes')
    expect(git(dir, 'ls-tree', '-r', '--name-only', 'HEAD').trim().split('\n')).toEqual(['.gitattributes', '.gitignore', 'grid.json', 'plan.json'])

    // The history is in the git folder: the plan written, the three changes, and their checkpoints.
    const kept = join(dir, '.git', 'grid')
    expect(readFileSync(join(kept, 'plan.history.jsonl'), 'utf8').trim().split('\n')).toHaveLength(4)
    expect(readdirSync(join(kept, 'plan.checkpoints'))).toHaveLength(4)
    expect(readMarkers(openProject(dir, dir), 'plan.json').map((m) => m.name)).toEqual(['start', 'kept'])
    expect(existsSync(join(kept, 'plan.markers.json'))).toBe(true)
    // Nothing of it beside the plan.
    expect(tree(dir)).toEqual(['.gitattributes', '.gitignore', 'exports/plan.dxf', 'grid.json', 'plan.json'])
  })

  it('grid_undo puts back the plan before the third change, byte for byte, before the commit and after it', async () => {
    const before = folder()
    const one = await threeChanges(before)
    const undone = await one.call('grid_undo', {})
    expect(undone.isError, undone.text).toBe(false)
    expect(readFileSync(join(before, 'plan.json'), 'utf8')).toBe(one.before[2])

    const after = folder()
    const two = await threeChanges(after)
    git(after, 'add', '-A')
    git(after, 'commit', '-q', '-m', 'three changes')
    const p = openProject(after, after)
    expect(undoLast(p, 'plan.json', { via: 'test' }).undid.tool).toBe('grid_rename_room')
    expect(readFileSync(join(after, 'plan.json'), 'utf8')).toBe(two.before[2])
    // And on, past the commit: the second change too.
    undoLast(p, 'plan.json', { via: 'test' })
    expect(readFileSync(join(after, 'plan.json'), 'utf8')).toBe(two.before[1])
  })

  it('names the committed plan for since=last after one commit and one more change', async () => {
    const dir = folder()
    const { call } = await threeChanges(dir)
    git(dir, 'add', '-A')
    git(dir, 'commit', '-q', '-m', 'three changes')
    const commit = git(dir, 'rev-parse', 'HEAD').trim()
    const committed = readFileSync(join(dir, 'plan.json'), 'utf8')
    expect((await call('grid_rename_room', { room: 'living', name: 'Lounge' })).isError).toBe(false)

    const version = namedVersion(openProject(dir, dir), 'plan.json', 'last')
    expect(version).toMatchObject({ kind: 'git', ref: 'last', commit, text: committed })
    const run = await grid(dir, 'diff', '--since', 'last')
    expect(run.status, run.err).toBe(0)
    expect(run.out).toContain(`the plan as committed in ${commit.slice(0, 7)} (last)`)
    expect(run.out).toContain('"Living room" renamed "Lounge"')
  })
})

describe.skipIf(!gitThere)('versions git has and the log does not (CMD-150)', () => {
  it('reads first and last from the commits in a clone with no log, and undoes past a checkpoint no longer kept', async () => {
    const dir = folder()
    const { before } = await threeChanges(dir)
    git(dir, 'add', '-A')
    git(dir, 'commit', '-q', '-m', 'three changes')
    const third = readFileSync(join(dir, 'plan.json'), 'utf8')

    // A clone has the commits and none of the log, which stays in the first repository's git folder.
    const clone = join(folder(), 'clone')
    git(dir, 'clone', '-q', dir, clone)
    const p = openProject(clone, clone)
    expect(readHistory(p, 'plan.json')).toEqual([])
    expect(namedVersion(p, 'plan.json', 'first')).toMatchObject({ kind: 'git', ref: 'first', text: third })
    writeFileSync(join(clone, 'plan.json'), third.replace('"Scullery"', '"Pantry"'))
    expect(namedVersion(p, 'plan.json', 'last')).toMatchObject({ kind: 'git', ref: 'last', text: third })

    // Back in the first: the checkpoint of the plan before the third change is gone, and a commit holds it.
    const q = openProject(dir, dir)
    const target = readHistory(q, 'plan.json').at(-1)!.before!
    rmSync(join(dir, '.git', 'grid', 'plan.checkpoints', `${target}.json`))
    expect(() => undoLast(q, 'plan.json', { via: 'test' })).toThrow('has rolled off')
    writeFileSync(join(dir, 'plan.json'), before[2]!)
    git(dir, 'commit', '-q', '-am', 'the plan before the third change')
    writeFileSync(join(dir, 'plan.json'), third)
    expect(undoLast(q, 'plan.json', { via: 'test' }).to).toBe(target)
    expect(readFileSync(join(dir, 'plan.json'), 'utf8')).toBe(before[2])
  })
})

describe.skipIf(!gitThere)('where the files are kept (CMD-150)', () => {
  it('keeps them beside the plan outside git, as before', async () => {
    const dir = folder()
    expect((await grid(dir, 'init')).status).toBe(0)
    expect((await tools(dir)('grid_rename_room', { room: 'bedroom', name: 'Study' })).isError).toBe(false)
    expect(tree(dir)).toEqual(expect.arrayContaining(['plan.history.jsonl', 'plan.markers.json']))
    expect(readdirSync(join(dir, 'plan.checkpoints'))).toHaveLength(1)
  })

  it('keeps a project in a folder below the repository\'s top at its place under .git/grid/', async () => {
    const top = folder()
    git(top, 'init', '-q')
    mkdirSync(join(top, 'jobs'))
    expect((await grid(top, 'init', 'jobs/flat')).status).toBe(0)
    const project = join(top, 'jobs', 'flat')
    const set = await tools(project)('grid_mark_start', {})
    expect(set.isError, set.text).toBe(false)
    expect(set.text).toContain('.git/grid/jobs/flat/plan.markers.json')
    expect(set.text).not.toContain(top)
    expect((await tools(project)('grid_rename_room', { room: 'bedroom', name: 'Study' })).isError).toBe(false)
    expect(readFileSync(join(top, '.git', 'grid', 'jobs', 'flat', 'plan.history.jsonl'), 'utf8').trim().split('\n')).toHaveLength(1)
    expect(tree(project)).toEqual(['.gitattributes', '.gitignore', 'grid.json', 'plan.json'])
    expect(undoLast(openProject(project, project), 'plan.json', { via: 'test' }).undid.tool).toBe('grid_rename_room')
  })

  it('follows no link inside .git/grid/', async () => {
    const top = folder()
    const outside = folder()
    git(top, 'init', '-q')
    mkdirSync(join(top, 'job'))
    expect((await grid(top, 'init', 'job')).status).toBe(0)
    symlinkSync(outside, join(top, '.git', 'grid'))
    const project = join(top, 'job')
    expect((await tools(project)('grid_mark_start', {})).isError).toBe(true)
    expect(readdirSync(outside)).toEqual([])
  })

  it('carries a log kept beside the plan before the project was in git into .git/grid/ on the next change', async () => {
    const dir = folder()
    expect((await grid(dir, 'init')).status).toBe(0)
    const call = tools(dir)
    const first = readFileSync(join(dir, 'plan.json'), 'utf8')
    expect((await call('grid_rename_room', { room: 'bedroom', name: 'Study' })).isError).toBe(false)
    git(dir, 'init', '-q')
    expect(readHistory(openProject(dir, dir), 'plan.json')).toHaveLength(1)
    expect((await call('grid_rename_room', { room: 'bedroom', name: 'Office' })).isError).toBe(false)
    expect(readFileSync(join(dir, '.git', 'grid', 'plan.history.jsonl'), 'utf8').trim().split('\n').map((l) => (JSON.parse(l) as { seq: number }).seq)).toEqual([1, 2])
    const p = openProject(dir, dir)
    undoLast(p, 'plan.json', { via: 'test' })
    undoLast(p, 'plan.json', { via: 'test' })
    expect(readFileSync(join(dir, 'plan.json'), 'utf8')).toBe(first)
    // The files beside it are left out of the commits by the lines grid init wrote.
    git(dir, 'add', '-A')
    expect(git(dir, 'diff', '--cached', '--name-only').trim().split('\n')).toEqual(['.gitattributes', '.gitignore', 'grid.json', 'plan.json'])
  })
})

describe.skipIf(!gitThere)('grid init and git (CMD-150)', () => {
  it('writes the ignore lines and the attributes, which git reads, and changes no git setting', async () => {
    const dir = folder()
    git(dir, 'init', '-q')
    const config = readFileSync(join(dir, '.git', 'config'), 'utf8')
    const run = await grid(dir, 'init')
    expect(run.status, run.err).toBe(0)
    expect(run.out).toContain('.gitattributes  names Grid\'s diff and merge drivers for plan files')
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toBe(`${GENERATED_IGNORED.join('\n')}\n`)
    expect(readFileSync(join(dir, '.gitattributes'), 'utf8')).toBe([
      '# Grid diffs and merges plans by their parts once its drivers are on: run grid init --git.',
      '*.plan.json diff=grid merge=grid',
      'plan.json diff=grid merge=grid',
      '',
    ].join('\n'))
    expect(git(dir, 'check-attr', 'diff', 'merge', '--', 'plan.json', 'b.plan.json', 'other.json')).toBe([
      'plan.json: diff: grid', 'plan.json: merge: grid', 'b.plan.json: diff: grid', 'b.plan.json: merge: grid',
      'other.json: diff: unspecified', 'other.json: merge: unspecified', '',
    ].join('\n'))
    expect(git(dir, 'check-ignore', 'plan.history.jsonl', 'plan.checkpoints/abc.json', 'plan.markers.json', 'plan.preview.json', 'exports/plan.pdf').trim().split('\n')).toHaveLength(5)
    expect(readFileSync(join(dir, '.git', 'config'), 'utf8')).toBe(config)
  })

  it('--git turns the drivers on in the repository\'s config, once, and in a project already does only that', async () => {
    const { initProject } = await import('../../command/init')
    const dir = folder()
    git(dir, 'init', '-q')
    const done = initProject(undefined, dir, { git: true })
    expect(done.written.map((w) => openProject(dir, dir).relative(w.real))).toEqual(['exports', 'plan.json', '.gitignore', '.gitattributes', '.git/config', 'grid.json'])
    expect(git(dir, 'config', '--get', 'diff.grid.command').trim()).toBe('grid diff --git')
    expect(git(dir, 'config', '--get', 'diff.grid.textconv').trim()).toBe('grid diff --textconv')
    expect(git(dir, 'config', '--get', 'merge.grid.driver').trim()).toBe('grid merge-plan %O %A %B %P')
    const config = readFileSync(join(dir, '.git', 'config'), 'utf8')
    const again = initProject(undefined, dir, { git: true })
    expect([again.gitOnly, again.written]).toEqual([true, []])
    expect(readFileSync(join(dir, '.git', 'config'), 'utf8')).toBe(config)

    // A project made before the repository: --git adds git's files and the drivers, and nothing else.
    const later = folder()
    expect((await grid(later, 'init')).status).toBe(0)
    const plan = readFileSync(join(later, 'plan.json'), 'utf8')
    git(later, 'init', '-q')
    expect(initProject(undefined, later, { git: true }).written.map((w) => openProject(later, later).relative(w.real))).toEqual(['.git/config'])
    expect(readFileSync(join(later, 'plan.json'), 'utf8')).toBe(plan)
  })

  it('--git is refused, writing nothing, with no repository or one whose config is outside the project', async () => {
    const { initProject } = await import('../../command/init')
    const bare = folder()
    expect(() => initProject(undefined, bare, { git: true })).toThrow('No git repository holds')
    expect(tree(bare)).toEqual([])
    const top = folder()
    git(top, 'init', '-q')
    mkdirSync(join(top, 'job'))
    expect(() => initProject('job', top, { git: true })).toThrow('keeps its config outside the project folder')
    expect(tree(join(top, 'job'))).toEqual([])
  })
})
