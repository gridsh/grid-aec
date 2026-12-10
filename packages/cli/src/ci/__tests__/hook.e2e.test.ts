import { spawnSync } from 'child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { flat } from '@ongrid/floorplan/test-support/plans'
import { HOOK_MARK } from '../hook'

/**
 * QAR-22: `grid ci --install-hook` in a real git repository, run as a person runs it: the built
 * file as its own Node process, then `git commit`, which runs the hook. A commit of a plan that
 * fails grid ci is stopped; one that passes goes through; a hook of the repository's own is
 * never written over.
 */

const bundle = join(resolve(__dirname, '../../..'), 'dist', 'grid.mjs')
const gitThere = spawnSync('git', ['--version']).status === 0
// The hook is a shell script made a program by its mode, as git runs it on macOS and Linux.
const posix = process.platform !== 'win32'

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

beforeAll(() => {
  if (!existsSync(bundle)) throw new Error('dist/grid.mjs is missing: run npm run build first (npm test does it)')
})

function repository(): string {
  const dir = mkdtempSync(join(tmpdir(), 'grid-ci-hook-'))
  made.push(dir)
  git(dir, 'init', '-q')
  return dir
}

function git(dir: string, ...args: string[]): { status: number; out: string } {
  const run = spawnSync('git', ['-c', 'user.name=Grid test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=.git/hooks', ...args], { cwd: dir, timeout: 60_000 })
  return { status: run.status ?? -1, out: `${run.stdout.toString()}${run.stderr.toString()}` }
}

function grid(dir: string, ...args: string[]): { status: number; out: string } {
  const run = spawnSync(process.execPath, [bundle, ...args], { cwd: dir, timeout: 60_000 })
  return { status: run.status ?? -1, out: `${run.stdout.toString()}${run.stderr.toString()}` }
}

const hookFile = (dir: string): string => join(dir, '.git', 'hooks', 'pre-commit')
const commits = (dir: string): number => Number(spawnSync('git', ['rev-list', '--count', 'HEAD'], { cwd: dir }).stdout.toString().trim() || 0)

describe.skipIf(!gitThere || !posix)('grid ci --install-hook in a git repository', () => {
  it('writes a hook git runs: a failing plan is not committed, a passing one is', () => {
    const dir = repository()
    const installed = grid(dir, 'ci', '--install-hook')
    expect(installed.status).toBe(0)
    expect(installed.out).toContain('.git/hooks/pre-commit')
    const hook = readFileSync(hookFile(dir), 'utf8')
    expect(hook.split('\n')[0]).toBe('#!/bin/sh')
    expect(hook.split('\n')).toContain(HOOK_MARK)
    expect(hook).toContain(bundle)
    // The owner may run it, as git needs.
    expect(statSync(hookFile(dir)).mode & 0o100).toBe(0o100)

    writeFileSync(join(dir, 'plan.json'), `${JSON.stringify(flat(), null, 2)}\n`)
    writeFileSync(join(dir, 'package.json'), '{"name": "not a plan"}\n')
    git(dir, 'add', 'plan.json', 'package.json')
    const passing = git(dir, 'commit', '-q', '-m', 'A plan that agrees with itself')
    expect(passing.out).toContain('ci: pass')
    expect(passing.status).toBe(0)
    expect(commits(dir)).toBe(1)

    const plan = flat()
    plan.rooms.find((r) => r.id === 'bedroom')!.properties = { 'area stated': 12 }
    writeFileSync(join(dir, 'plan.json'), `${JSON.stringify(plan, null, 2)}\n`)
    git(dir, 'add', 'plan.json')
    const failing = git(dir, 'commit', '-q', '-m', 'A room that states an area it does not measure')
    expect(failing.status).not.toBe(0)
    expect(failing.out).toContain('fail set/area-mismatch Room "Bedroom"')
    expect(failing.out).toContain('ci: fail (1)')
    expect(commits(dir)).toBe(1)

    // A commit of no plan is not held up.
    writeFileSync(join(dir, 'notes.txt'), 'notes\n')
    git(dir, 'reset', '-q', 'plan.json')
    git(dir, 'add', 'notes.txt')
    expect(git(dir, 'commit', '-q', '-m', 'Notes').status).toBe(0)
    expect(commits(dir)).toBe(2)
  }, 60_000)

  it('writes over its own hook, and never over one of the repository\'s own', () => {
    const dir = repository()
    expect(grid(dir, 'ci', '--install-hook').status).toBe(0)
    const again = grid(dir, 'ci', '--install-hook')
    expect(again.status).toBe(0)
    const own = '#!/bin/sh\nnpm test\n'
    writeFileSync(hookFile(dir), own)
    const refused = grid(dir, 'ci', '--install-hook')
    expect(refused.status).toBe(1)
    expect(refused.out).toContain('xargs -0')
    expect(refused.out).toContain('ci --plans-only')
    expect(readFileSync(hookFile(dir), 'utf8')).toBe(own)
  }, 60_000)

  it('refuses a folder with no git repository, without saying where it is on the disk', () => {
    const dir = mkdtempSync(join(tmpdir(), 'grid-ci-nogit-'))
    made.push(dir)
    const refused = grid(dir, 'ci', '--install-hook')
    expect(refused.status).toBe(1)
    expect(refused.out).toContain('no .git folder in the project folder')
    expect(refused.out).not.toContain(realpathSync(dir))
    expect(existsSync(join(dir, '.git'))).toBe(false)
  }, 60_000)
})
