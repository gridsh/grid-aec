import { spawnSync } from 'child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bedWidened, changed, doorInW04, fileText, fiveRoomFlat, kitchenWindow, movedWall, studyRemoved, withKitchenWindow } from '../../versions/__tests__/fiveRoomFlat'

/**
 * CMD-152: `grid merge-plan` as git's merge driver, in a real git repository, run as a person
 * runs it: the driver set in the repository's config, the plan file given `merge=grid` in
 * `.gitattributes`, two branches that change the plan, then `git merge`, which runs the built
 * file as its own Node process.
 */

const bundle = join(resolve(__dirname, '../../..'), 'dist', 'grid.mjs')
const gitThere = spawnSync('git', ['--version']).status === 0
const made: string[] = []

afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

beforeAll(() => {
  if (!existsSync(bundle)) throw new Error('dist/grid.mjs is missing: run npm run build first (npm test does it)')
})

function git(dir: string, ...args: string[]): { status: number; out: string } {
  const run = spawnSync('git', ['-c', 'user.name=Grid test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, timeout: 60_000 })
  return { status: run.status ?? -1, out: `${run.stdout.toString()}${run.stderr.toString()}` }
}

/** A path as the shell reads it, in single quotes. */
const quotedForShell = (path: string): string => `'${path.replace(/'/g, `'\\''`)}'`

/**
 * A repository whose plan.json is `base` on its first commit, `ours` on the branch checked out and
 * `theirs` on another; then `git merge` of theirs into ours. Returns what git said, its exit code
 * and the plan file after.
 */
function merged(base: unknown, ours: unknown, theirs: unknown): { status: number; out: string; plan: unknown; unmerged: string } {
  const dir = mkdtempSync(join(tmpdir(), 'grid-merge-plan-'))
  made.push(dir)
  git(dir, 'init', '-q')
  git(dir, 'config', 'merge.grid.name', 'Grid plan, merged by its parts')
  git(dir, 'config', 'merge.grid.driver', `${quotedForShell(process.execPath)} ${quotedForShell(bundle)} merge-plan %O %A %B %P`)
  writeFileSync(join(dir, '.gitattributes'), 'plan.json merge=grid\n')
  writeFileSync(join(dir, 'plan.json'), fileText(base))
  git(dir, 'add', '.gitattributes', 'plan.json')
  expect(git(dir, 'commit', '-q', '-m', 'base').status).toBe(0)
  git(dir, 'branch', 'theirs')
  git(dir, 'checkout', '-q', '-b', 'ours')
  writeFileSync(join(dir, 'plan.json'), fileText(ours))
  expect(git(dir, 'commit', '-q', '-a', '-m', 'ours').status).toBe(0)
  git(dir, 'checkout', '-q', 'theirs')
  writeFileSync(join(dir, 'plan.json'), fileText(theirs))
  expect(git(dir, 'commit', '-q', '-a', '-m', 'theirs').status).toBe(0)
  git(dir, 'checkout', '-q', 'ours')
  const run = git(dir, 'merge', '--no-edit', 'theirs')
  const unmerged = git(dir, 'diff', '--name-only', '--diff-filter=U').out.trim()
  return { ...run, plan: JSON.parse(readFileSync(join(dir, 'plan.json'), 'utf8')) as unknown, unmerged }
}

/** The lines the driver printed for its conflicts, each indented under its first line. */
const conflictLines = (out: string): string[] => out.split('\n').filter((line) => /^ {2}\S/.test(line)).map((line) => line.trim())

describe.skipIf(!gitThere)('grid merge-plan, git merge driver', () => {
  it('merges Bed 1 widened on one branch and a kitchen window on the other cleanly, as both applied by hand', () => {
    const base = fiveRoomFlat()
    const run = merged(base, bedWidened(base), withKitchenWindow(base))
    expect(run.status).toBe(0)
    expect(run.out).toContain('Merged plan.json part by part, with 1 of their changes.')
    expect(run.unmerged).toBe('')
    const byHand = changed(base, (copy) => {
      const w07 = copy.walls.find((w) => w['id'] === 'W07')!
      w07['start'] = [4.3, 4]
      w07['end'] = [4.3, 8]
      copy.openings.push(kitchenWindow())
    })
    expect(run.plan).toEqual(byHand)
  })

  it('stops at a wall moved both ways, says it in words with both moves and leaves ours in the file', () => {
    const base = fiveRoomFlat()
    const ours = movedWall(base, 'W07', 0.3, 0)
    const run = merged(base, ours, movedWall(base, 'W07', -0.2, 0))
    expect(run.status).not.toBe(0)
    expect(run.out).toContain('plan.json: 1 conflict that a merge part by part cannot settle. The file holds ours there:')
    expect(conflictLines(run.out)).toEqual(['Wall "W07": ours moved 0.30 m east, theirs moved 0.20 m west'])
    expect(run.unmerged).toBe('plan.json')
    expect(run.plan).toEqual(ours)
  })

  it('stops at a door added on a wall the other branch removed, naming both', () => {
    const base = fiveRoomFlat()
    const run = merged(base, studyRemoved(base), doorInW04(base))
    expect(run.status).not.toBe(0)
    expect(conflictLines(run.out)).toEqual(['Wall "W04": ours removed it, and theirs added door "D9" on it'])
    expect(run.unmerged).toBe('plan.json')
    expect(run.plan).toEqual(studyRemoved(base))
  })

  it('keeps a change both branches made the same way once', () => {
    const base = fiveRoomFlat()
    // The same move on both, and a window on theirs, so git hands the file to the driver.
    const run = merged(base, bedWidened(base), withKitchenWindow(bedWidened(base)))
    expect(run.status).toBe(0)
    expect(run.out).toContain('Merged plan.json part by part, with 1 of their changes.')
    expect(run.unmerged).toBe('')
    expect(run.plan).toEqual(withKitchenWindow(bedWidened(base)))
    expect((run.plan as { walls: { id: string }[] }).walls.filter((w) => w.id === 'W07')).toHaveLength(1)
  })

  it('is left out of grid --help, and still answers grid merge-plan --help', () => {
    const help = spawnSync(process.execPath, [bundle, '--help'], { timeout: 60_000 }).stdout.toString()
    expect(help).not.toContain('merge-plan')
    const own = spawnSync(process.execPath, [bundle, 'merge-plan', '--help'], { timeout: 60_000 })
    expect(own.status).toBe(0)
    expect(own.stdout.toString().split('\n')[0]).toContain('grid merge-plan <ancestor> <ours> <theirs> [<path>]')
  })
})
