import { spawnSync } from 'child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { unifiedDiff } from '../textDiff'

/**
 * CMD-151: the plain text diff the driver prints for a file that is no plan, by hand and against
 * git's own `git diff --no-index` on the same two files.
 */

const names = { a: 'a/plan.json', b: 'b/plan.json' }

describe('a plain text diff, worked out by hand', () => {
  it('is empty for the same text', () => {
    expect(unifiedDiff('x\ny\n', 'x\ny\n', names)).toBe('')
  })

  it('keeps three lines of context round one changed line in the middle of nine', () => {
    const before = '1\n2\n3\n4\n5\n6\n7\n8\n9\n'
    const after = before.replace('5\n', 'five\n')
    expect(unifiedDiff(before, after, names)).toBe(['--- a/plan.json', '+++ b/plan.json', '@@ -2,7 +2,7 @@', ' 2', ' 3', ' 4', '-5', '+five', ' 6', ' 7', ' 8', ''].join('\n'))
  })

  it('makes two hunks of two changes more than six lines apart, and one of two closer', () => {
    const lines = Array.from({ length: 20 }, (_, i) => `${i + 1}`)
    const far = lines.map((l) => (l === '2' || l === '12' ? `${l}x` : l))
    const near = lines.map((l) => (l === '2' || l === '8' ? `${l}x` : l))
    const text = (list: string[]): string => `${list.join('\n')}\n`
    // Lines 2 and 12: 5 to 9 lie between their contexts (1-5 and 9-15), so two hunks.
    expect(unifiedDiff(text(lines), text(far), names).split('\n').filter((l) => l.startsWith('@@'))).toEqual(['@@ -1,5 +1,5 @@', '@@ -9,7 +9,7 @@'])
    // Lines 2 and 8: their contexts (1-5 and 5-11) meet, so one hunk from 1 to 11.
    expect(unifiedDiff(text(lines), text(near), names).split('\n').filter((l) => l.startsWith('@@'))).toEqual(['@@ -1,11 +1,11 @@'])
  })

  it('says two texts with more than 1,000 lines out and in as all of one out and all of the other in', () => {
    // 600 lines, each other in the two: 1,200 edits, past the 1,000 searched.
    const before = Array.from({ length: 600 }, (_, i) => `a${i}\n`).join('')
    const after = Array.from({ length: 600 }, (_, i) => `b${i}\n`).join('')
    const lines = unifiedDiff(before, after, names).trimEnd().split('\n')
    expect(lines[2]).toBe('@@ -1,600 +1,600 @@')
    expect(lines.slice(3, 603).every((l, i) => l === `-a${i}`)).toBe(true)
    expect(lines.slice(603).every((l, i) => l === `+b${i}`)).toBe(true)
    expect(lines).toHaveLength(1203)
  })

  it('marks a last line with no new line at its end', () => {
    expect(unifiedDiff('a\nb\n', 'a\nb', names)).toBe(['--- a/plan.json', '+++ b/plan.json', '@@ -1,2 +1,2 @@', ' a', '-b', '+b', '\\ No newline at end of file', ''].join('\n'))
  })
})

const gitThere = spawnSync('git', ['--version']).status === 0
const dir = mkdtempSync(join(tmpdir(), 'grid-textdiff-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** What git prints for the two texts, from the `---` line on, under the same names. */
function gitSays(before: string, after: string): string {
  writeFileSync(join(dir, 'before'), before)
  writeFileSync(join(dir, 'after'), after)
  const run = spawnSync('git', ['diff', '--no-index', '--no-color', '--no-ext-diff', '--no-textconv', '--diff-algorithm=myers', '-U3', 'before', 'after'], { cwd: dir, env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, 'none') } })
  const out = run.stdout.toString('utf8')
  const from = out.indexOf('\n---')
  return from === -1 ? '' : out.slice(from + 1).replace('--- a/before', '--- a/plan.json').replace('+++ b/after', '+++ b/plan.json').replace('--- /dev/null', '--- a/plan.json').replace('+++ /dev/null', '+++ b/plan.json')
}

describe.skipIf(!gitThere)('a plain text diff, as git diffs the same two texts', () => {
  const cases: Record<string, readonly [string, string]> = {
    'a line added at the start': ['b\nc\nd\n', 'a\nb\nc\nd\n'],
    'a line taken off the end': ['a\nb\nc\nd\n', 'a\nb\nc\n'],
    'two lines replaced by three': ['{\n  "walls": [\n    1,\n    2\n  ]\n}\n', '{\n  "walls": [\n    9,\n    8,\n    7\n  ]\n}\n'],
    'a file emptied': ['a\nb\n', ''],
    'a file filled': ['', 'a\nb\n'],
    'every line other': ['a\nb\nc\n', 'x\ny\nz\n'],
  }
  it.each(Object.entries(cases))('%s', (_name, [before, after]) => {
    expect(unifiedDiff(before, after, names)).toBe(gitSays(before, after))
  })
})
