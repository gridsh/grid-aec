import { spawnSync } from 'child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { flat } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'

/**
 * QAR-25: the git hook `grid ci --install-hook` writes, with `GRID_LOCK` set for one commit: the
 * built file as its own Node process, then `git commit`, which runs the hook. A commit that moved a
 * part outside the parts named is stopped; one that changed only those goes through; with no
 * `GRID_LOCK` the hook holds nothing.
 */

const bundle = join(resolve(__dirname, '../../..'), 'dist', 'grid.mjs')
const gitThere = spawnSync('git', ['--version']).status === 0
const posix = process.platform !== 'win32'

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

beforeAll(() => {
  if (!existsSync(bundle)) throw new Error('dist/grid.mjs is missing: run npm run build first (npm test does it)')
})

function git(dir: string, args: readonly string[], lock?: string): { status: number; out: string } {
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.no-global-config') } as Record<string, string | undefined>
  delete env['GRID_LOCK']
  if (lock !== undefined) env['GRID_LOCK'] = lock
  const run = spawnSync('git', ['-c', 'user.name=Grid test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=.git/hooks', ...args], { cwd: dir, env, timeout: 120_000 })
  return { status: run.status ?? -1, out: `${run.stdout.toString()}${run.stderr.toString()}` }
}

const commits = (dir: string): number => Number(spawnSync('git', ['rev-list', '--count', 'HEAD'], { cwd: dir }).stdout.toString().trim() || 0)

/**
 * The flat with its front door (on wall s1, in the hall) `front` m along its wall and the
 * kitchen's window (on s2) `window` m along its wall.
 */
function flatWith(front: number, window: number): FloorPlan {
  const plan = flat()
  plan.openings.find((o) => o.id === 'front')!.offset = front
  plan.openings.find((o) => o.id === 'win_k')!.offset = window
  return plan
}

describe.skipIf(!gitThere || !posix)('the git hook with GRID_LOCK (QAR-25)', () => {
  it('stops a commit that moved the front door when only the kitchen was to change, and lets the kitchen\'s own change through', () => {
    const dir = mkdtempSync(join(tmpdir(), 'grid-lock-hook-'))
    made.push(dir)
    expect(git(dir, ['init', '-q']).status).toBe(0)
    expect(spawnSync(process.execPath, [bundle, 'ci', '--install-hook'], { cwd: dir, timeout: 60_000 }).status).toBe(0)
    expect(readFileSync(join(dir, '.git', 'hooks', 'pre-commit'), 'utf8')).toContain('${GRID_LOCK:+--lock "$GRID_LOCK" --since git}')
    writeFileSync(join(dir, 'plan.json'), `${JSON.stringify(flatWith(1.5, 2), null, 2)}\n`)
    git(dir, ['add', 'plan.json'])
    expect(git(dir, ['commit', '-q', '-m', 'The flat'], 'kitchen').status).not.toBe(0)
    // The first commit has no version before it to hold the plan to: it goes in without a lock.
    expect(git(dir, ['commit', '-q', '-m', 'The flat']).status).toBe(0)
    expect(commits(dir)).toBe(1)

    // The kitchen's window 0.50 m east, and the front door, in the hall, 0.30 m east.
    writeFileSync(join(dir, 'plan.json'), `${JSON.stringify(flatWith(1.8, 2.5), null, 2)}\n`)
    git(dir, ['add', 'plan.json'])
    const stopped = git(dir, ['commit', '-q', '-m', 'The kitchen window moved'], 'kitchen')
    expect(stopped.status).not.toBe(0)
    expect(stopped.out).toContain('fail lock/moved Door "front": moved 0.30 m east; move 0.30 m west')
    expect(stopped.out).not.toContain('Window "win_k"')
    expect(commits(dir)).toBe(1)

    // Named too, the hall is free to change: the commit goes through.
    const through = git(dir, ['commit', '-q', '-m', 'The kitchen window and the front door moved'], 'kitchen,hall')
    expect(through.status).toBe(0)
    expect(commits(dir)).toBe(2)
  }, 240_000)
})
