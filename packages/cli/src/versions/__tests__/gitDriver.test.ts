import { spawnSync } from 'child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { build } from 'esbuild'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runGrid } from '../../command/main'
import { isDiffDriver, runDiffDriver } from '../../command/diff'
import { UsageError } from '../../command/options'
import { gitDiffText, NO_FILE } from '../gitDriver'

/**
 * CMD-151: git's diff driver and textconv for plan files, run by the real git in a repository of
 * the test's own, configured as docs/git.md says, with the driver bundled from the sources
 * (`driverBin.ts`) so git starts it as it starts `grid`.
 */

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function tempDir(prefix: string): string {
  const path = mkdtempSync(join(tmpdir(), prefix))
  made.push(path)
  return path
}

const gitThere = spawnSync('git', ['--version']).status === 0
/** The bundled driver, and the command git runs it by. */
let driver = ''

beforeAll(async () => {
  if (!gitThere) return
  const out = tempDir('grid-driver-bin-')
  driver = join(out, 'grid-driver.mjs')
  await build({
    entryPoints: [resolve(__dirname, 'driverBin.ts')],
    outfile: driver,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    external: ['@napi-rs/canvas'],
    loader: { '.md': 'text' },
    logLevel: 'error',
  })
}, 60_000)

/** A path as git's shell reads it: forward slashes, quoted. */
const shell = (path: string): string => `"${path.replace(/\\/g, '/')}"`

interface Repo {
  readonly dir: string
  /** git with the test's identity and no settings of this computer's. */
  git(...args: string[]): { status: number | null; out: string; err: string }
}

function repo(): Repo {
  const dir = tempDir('grid-driver-')
  const empty = join(dir, '..', `${dir.split(/[\\/]/).pop()}-gitconfig`)
  writeFileSync(empty, '')
  made.push(empty)
  const env = { ...process.env, GIT_CONFIG_GLOBAL: empty, GIT_CONFIG_NOSYSTEM: '1', GIT_PAGER: 'cat', LC_ALL: 'C' }
  const git = (...args: string[]): { status: number | null; out: string; err: string } => {
    const run = spawnSync('git', ['-c', 'user.name=Grid test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd: dir, env, timeout: 60_000 })
    if (run.error) throw run.error
    return { status: run.status, out: run.stdout.toString('utf8'), err: run.stderr.toString('utf8') }
  }
  const ok = (...args: string[]): void => {
    const run = git(...args)
    if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.err}`)
  }
  ok('init', '-q')
  // The two git config lines and the diff half of the .gitattributes lines docs/git.md gives, with `grid` the bundled driver.
  ok('config', 'diff.grid.command', `${shell(process.execPath)} ${shell(driver)} diff --git`)
  ok('config', 'diff.grid.textconv', `${shell(process.execPath)} ${shell(driver)} diff --textconv`)
  writeFileSync(join(dir, '.gitattributes'), '*.plan.json diff=grid\nplan.json diff=grid\n')
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  return { dir, git }
}

function commit(r: Repo, message: string, ...files: string[]): void {
  for (const args of [['add', ...files], ['commit', '-q', '-m', message]]) {
    const run = r.git(...args)
    if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.err}`)
  }
}

/** Writes rooms text as a plan file, as `grid write` does, in the repository's folder. */
async function writePlan(dir: string, rooms: string, file: string): Promise<void> {
  const source = `${file}.rooms`
  writeFileSync(join(dir, source), rooms)
  let err = ''
  const status = await runGrid(['write', source, '--plan', file], { stdout: () => {}, stderr: (text) => (err += text), stdoutIsTerminal: false, cwd: dir })
  if (status !== 0) throw new Error(`grid write ${source}: ${err}`)
}

/** A kitchen 3.80 x 3.00 m north of a living room 4.00 x 3.00 m, joined by door D3, 0.80 m wide. */
const HOUSE = `plan "Small house"
walls outside 0.3 inside 0.1 height 2.6

room living  "Living room" living   4.0 x 3.0  at 0.15,0.15
room kitchen "Kitchen"     kitchen  3.8 x 3.0  north of living

door D1 in living south, 1.0 from west, 0.9 wide
door D3 between kitchen and living, 0.5 from west, 0.8 wide
`
/** The kitchen 3.18 m deep, not 3.00. */
const deeper = (rooms: string): string => rooms.replace('3.8 x 3.0 ', '3.8 x 3.18')
/** D3 0.90 m wide, not 0.80. */
const wider = (rooms: string): string => rooms.replace('0.5 from west, 0.8 wide', '0.5 from west, 0.9 wide')

describe.skipIf(!gitThere)('git diff with the driver configured', () => {
  it('says the kitchen grew from 11.40 to 12.08 m² with its moved wall, and D3 widened from 0.80 to 0.90 m, and nothing else', async () => {
    const r = repo()
    await writePlan(r.dir, HOUSE, 'plan.json')
    commit(r, 'kitchen 3.80 x 3.00', 'plan.json', '.gitattributes', 'grid.json')
    await writePlan(r.dir, wider(deeper(HOUSE)), 'next.json')
    copyFileSync(join(r.dir, 'next.json'), join(r.dir, 'plan.json'))

    const diff = r.git('diff', 'plan.json')
    expect(diff.status, diff.err).toBe(0)
    // 3.80 x 3.18 = 12.084 m², 12.08 to two places; the kitchen's north wall moved 3.18 - 3.00 = 0.18 m.
    expect(diff.out).toBe([
      'plan.json: 2 changes to the building',
      '  "Kitchen" 11.40 m² → 12.08 m² (3.80 × 3.00 m → 3.80 × 3.18 m), because wall "ext-north" moved 0.18 m',
      '  Door "D3" width 0.80 → 0.90 m, in "Kitchen" and "Living room"',
      '',
    ].join('\n'))
  }, 60_000)

  it('writes the figures in the plan\'s own units: feet and inches, square feet', async () => {
    const r = repo()
    const feet = HOUSE.replace('walls outside', 'display ft-in numbers m\nwalls outside')
    await writePlan(r.dir, feet, 'plan.json')
    commit(r, 'kitchen 3.80 x 3.00', 'plan.json', '.gitattributes', 'grid.json')
    await writePlan(r.dir, deeper(feet), 'next.json')
    copyFileSync(join(r.dir, 'next.json'), join(r.dir, 'plan.json'))

    const diff = r.git('diff', 'plan.json')
    expect(diff.status, diff.err).toBe(0)
    // To the whole inch, the display's own: 3.80 m = 149.61", 12'-6"; 3.00 m = 118.11", 9'-10";
    // 3.18 m = 125.20", 10'-5"; 0.18 m = 7.09", 0'-7". 11.40 m² = 122.7 sq ft, 123; 12.08 m² = 130.03 sq ft, 130.
    expect(diff.out).toBe([
      'plan.json: 1 change to the building',
      `  "Kitchen" 123 sq ft (11.40 m²) → 130 sq ft (12.08 m²) (12'-6" × 9'-10" → 12'-6" × 10'-5"), because wall "ext-north" moved 0'-7"`,
      '',
    ].join('\n'))
  }, 60_000)

  it('diffs a file that is not JSON as plain text, and git exits 0', () => {
    const r = repo()
    writeFileSync(join(r.dir, 'plan.json'), '{"walls": [\n  1,\n  2\n')
    commit(r, 'broken', 'plan.json', '.gitattributes')
    writeFileSync(join(r.dir, 'plan.json'), '{"walls": [\n  1,\n  3\n')

    const diff = r.git('diff', 'plan.json')
    expect(diff.status, diff.err).toBe(0)
    expect(diff.err).toBe('')
    expect(diff.out).toBe(['--- a/plan.json', '+++ b/plan.json', '@@ -1,3 +1,3 @@', ' {"walls": [', '   1,', '-  2', '+  3', ''].join('\n'))
  }, 60_000)

  it('says a plan whose building is the same but whose name changed changed one field', async () => {
    const r = repo()
    await writePlan(r.dir, HOUSE, 'plan.json')
    commit(r, 'house', 'plan.json', '.gitattributes')
    const text = readFileSync(join(r.dir, 'plan.json'), 'utf8')
    writeFileSync(join(r.dir, 'plan.json'), text.replace('"Small house"', '"Small home"'))

    const diff = r.git('diff', 'plan.json')
    expect(diff.status, diff.err).toBe(0)
    expect(diff.out).toBe(['plan.json: no change to the building; 1 field changed', '  name: "Small house" → "Small home"', ''].join('\n'))
  }, 60_000)

  it('says a plan added to the index is a new plan, room by room', async () => {
    const r = repo()
    commit(r, 'attributes', '.gitattributes')
    await writePlan(r.dir, HOUSE, 'house.plan.json')
    commit(r, 'nothing', 'grid.json')
    const add = r.git('add', 'house.plan.json')
    expect(add.status, add.err).toBe(0)

    const diff = r.git('diff', '--cached', 'house.plan.json')
    expect(diff.status, diff.err).toBe(0)
    const lines = diff.out.trimEnd().split('\n')
    expect(lines[0]).toBe('house.plan.json: a new plan')
    // 4.00 x 3.00 = 12.00 m², 3.80 x 3.00 = 11.40 m².
    expect(lines.slice(1, 3)).toEqual(['  Room added: "Living room", 12.00 m²', '  Room added: "Kitchen", 11.40 m²'])
    expect(lines).toContain('  Door added: "D3", 0.80 m wide, in "Kitchen" and "Living room"')
  }, 60_000)
})

describe.skipIf(!gitThere)('git log -p and git blame with textconv', () => {
  it('shows the kitchen line that changed as one changed line of rooms text, and blames it on its commit', async () => {
    const r = repo()
    await writePlan(r.dir, HOUSE, 'plan.json')
    commit(r, 'kitchen 3.80 x 3.00', 'plan.json', '.gitattributes', 'grid.json')
    await writePlan(r.dir, deeper(HOUSE), 'next.json')
    copyFileSync(join(r.dir, 'next.json'), join(r.dir, 'plan.json'))
    commit(r, 'kitchen 3.18 deep', 'plan.json')

    const log = r.git('log', '-p', '-1', '--format=', 'plan.json')
    expect(log.status, log.err).toBe(0)
    const changed = log.out.split('\n').filter((line) => /^[-+](?![-+]{2} )/.test(line))
    expect(changed).toEqual([
      '-room kitchen "Kitchen"     kitchen  3.8 x 3.0  north of living',
      '+room kitchen "Kitchen"     kitchen  3.8 x 3.18 north of living',
    ])

    // One line from the second commit, the kitchen's; every other from the first.
    const blame = r.git('blame', '-s', 'plan.json')
    expect(blame.status, blame.err).toBe(0)
    const commits = r.git('log', '--format=%h', '--abbrev=7').out.trim().split('\n')
    const lines = blame.out.trimEnd().split('\n')
    const byLast = lines.filter((line) => line.startsWith(commits[0]!.slice(0, 7)))
    expect(byLast).toHaveLength(1)
    expect(byLast[0]).toMatch(/room kitchen "Kitchen" {5}kitchen {2}3\.8 x 3\.18 north of living$/)
  }, 60_000)
})

describe('the driver called as git calls it', () => {
  it('is the driver only when --git or --textconv comes first, and not for --help', () => {
    expect(isDiffDriver(['--git', 'plan.json', 'a', 'h', 'm', 'b', 'h', 'm'])).toBe(true)
    expect(isDiffDriver(['--textconv', 'plan.json'])).toBe(true)
    expect(isDiffDriver(['--git', '--help'])).toBe(false)
    expect(isDiffDriver(['plan.json', '--git'])).toBe(false)
  })

  it('says a path git could not merge has no two versions yet', async () => {
    let out = ''
    expect(await runDiffDriver(['--git', 'plan.json'], (text) => (out += text), tmpdir())).toBe(0)
    expect(out).toBe('plan.json: not merged yet, so there are not two versions to compare\n')
  })

  it('refuses a call with neither seven nor nine words after --git, by the words git names', async () => {
    await expect(runDiffDriver(['--git', 'a', 'b', 'c'], () => {}, tmpdir())).rejects.toThrow(UsageError)
    await expect(runDiffDriver(['--git', 'a', 'b', 'c'], () => {}, tmpdir())).rejects.toThrow('but was given 3')
    await expect(runDiffDriver(['--textconv'], () => {}, tmpdir())).rejects.toThrow('takes the one file git names')
  })

  it('names a renamed plan by both paths, and diffs a deleted file that is no plan as plain text', () => {
    const dir = tempDir('grid-driver-files-')
    writeFileSync(join(dir, 'a.json'), '{"x": 1}\n')
    writeFileSync(join(dir, 'b.json'), '{"x": 2}\n')
    const renamed = gitDiffText({ path: 'old.plan.json', oldFile: join(dir, 'a.json'), newFile: join(dir, 'b.json'), newPath: 'new.plan.json' }, dir)
    expect(renamed).toBe(['--- a/old.plan.json', '+++ b/new.plan.json', '@@ -1 +1 @@', '-{"x": 1}', '+{"x": 2}', ''].join('\n'))
    const deleted = gitDiffText({ path: 'gone.json', oldFile: join(dir, 'a.json'), newFile: NO_FILE }, dir)
    expect(deleted).toBe(['--- a/gone.json', '+++ /dev/null', '@@ -1 +0,0 @@', '-{"x": 1}', ''].join('\n'))
  })

  it('names a file it can\'t read, with why, in one line, and goes on', () => {
    const dir = tempDir('grid-driver-files-')
    writeFileSync(join(dir, 'b.json'), '{"x": 2}\n')
    const text = gitDiffText({ path: 'plan.json', oldFile: join(dir, 'missing.json'), newFile: join(dir, 'b.json') }, dir)
    expect(text).toMatch(/^plan\.json: can't be read, so it is not compared: .*missing\.json.*\n$/)
    expect(text.split('\n')).toHaveLength(2)
  })
})
