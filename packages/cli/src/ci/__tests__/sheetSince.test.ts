import { spawnSync } from 'child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { compileRooms } from '../../api'
import { callIn, markStart } from '../../versions/__tests__/inFolder'

/**
 * SHT-98: Grid's own construction set against the same set built from an earlier version
 * (`grid ci --since <version>`, `grid_ci` with `since`). A lab building of four floors, 9.0 by
 * 14.0 m outside, a stair core, a WC and a store down its west side and the lab east of them, cut
 * by sections A and B, is kept under the marker `start`; then changed, and its set compared.
 *
 * SHT-100: a marker is an issue, and after an issue Grid's set holds its sheet numbers and scales,
 * so a new section goes on a number of its own and nothing is renumbered or rescaled. The lab
 * committed to git with no tag and no marker has no issue: its set is laid out afresh, and the
 * check finds what that moved.
 */
const FLOORS = [['ground', 'Ground floor'], ['first', 'First floor'], ['second', 'Second floor'], ['third', 'Third floor']] as const

function lab(change: { readonly windowFromWest?: number; readonly sections?: readonly object[] } = {}): string {
  let text = 'plan "Lab building"\nwalls outside 0.3 inside 0.1 height 3.2\nwindows sill 0.9 height 1.5\n'
  FLOORS.forEach(([floor, label], i) => {
    const p = i === 0 ? '' : `${floor}-`
    text += `\nfloor ${floor} "${label}" level ${i}\n`
    if (i === 0) text += 'room stair "Stair" stair 2.4 x 5.0 at 0.3,0.3 through third\n'
    text += `room ${p}lab "Lab ${i}" office 5.9 x 13.4 east of stair\n`
    text += `room ${p}wc "WC" wc 2.4 x 2.0 north of stair\n`
    text += `room ${p}store "Store" storage 2.4 x * north of ${p}wc until ${p}lab\n`
    text += `opening ${p}o-stair between ${p}lab and stair, 0.5 from south, 1.0 wide\n`
    text += `door ${p}d-wc between ${p}lab and ${p}wc, centred, 0.8 wide, opens into ${p}wc, hinged south\n`
    text += `door ${p}d-store between ${p}lab and ${p}store, centred, 0.8 wide, opens into ${p}store, hinged south\n`
    if (i === 0) text += 'door front in lab south, centred, 1.0 wide, opens in, hinged west\n'
    text += `window ${p}w-e1 in ${p}lab east, 2.0 from south, 1.8 wide\n`
    text += `window ${p}w-e2 in ${p}lab east, 8.0 from south, 1.8 wide\n`
    // The one window the first change moves: the ground floor's north window, 1.0 m from the lab's west side for centred.
    text += i === 0 && change.windowFromWest !== undefined ? `window ${p}w-n in ${p}lab north, ${change.windowFromWest} from west, 1.8 wide\n` : `window ${p}w-n in ${p}lab north, centred, 1.8 wide\n`
  })
  const written = compileRooms(text)
  if (!written.ok) throw new Error(`compileRooms refused: ${JSON.stringify(written)}`)
  return `${JSON.stringify({ ...written.file, sections: change.sections ?? SECTIONS }, null, 2)}\n`
}

const SECTIONS = [
  { name: 'A', from: [5.5, -1], to: [5.5, 15] },
  { name: 'B', from: [-1, 10], to: [10, 10] },
]

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

function git(dir: string, ...args: string[]): void {
  const run = spawnSync('git', ['-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(dir, '.no-global-config') } })
  if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.stderr}`)
}

/** SHT-101: the lab's set on A3, stated, as these tests were worked out on: with no paper stated the set chooses A2 for 1:50. */
const ON_A3 = { version: '1', sheets: { paper: 'A3' } }

/** A folder with the lab kept under `start` (an issue), or committed to git with no issue, then changed. */
async function changed(after: string, sheet: object = ON_A3, kept: 'start' | 'git' = 'start'): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'grid-sheet-since-'))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'plan.sheet.json'), `${JSON.stringify(sheet)}\n`)
  writeFileSync(join(dir, 'plan.json'), lab())
  if (kept === 'start') expect((await markStart(dir, { replace: true })).isError).toBe(false)
  else {
    git(dir, 'init', '-q', '-b', 'main')
    git(dir, '-c', 'user.name=Grid test', '-c', 'user.email=test@example.invalid', 'add', '.')
    git(dir, '-c', 'user.name=Grid test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '-m', 'Lab')
  }
  writeFileSync(join(dir, 'plan.json'), after)
  return dir
}

interface Finding { readonly code: string; readonly line: string; readonly found: string; readonly where: readonly string[] }

async function since(dir: string, version = 'start'): Promise<{ data: Record<string, unknown>; text: string; found: Finding[] }> {
  const answer = await callIn(dir, 'grid_ci', { since: version, whole: true })
  expect(answer.isError, answer.text).toBe(false)
  const data = answer.data!
  return { data, text: answer.text, found: (data['findings'] as Finding[]).filter((f) => f.code === 'sheet/renumbered' || f.code === 'sheet/rescaled') }
}

describe('grid ci --since on Grid\'s own set of a lab building (SHT-98)', () => {
  it('finds no sheet/renumbered and no sheet/rescaled where one window moved, and counts the sheets that changed', async () => {
    const dir = await changed(lab({ windowFromWest: 1.0 }))
    const { data, text, found } = await since(dir)
    expect(found).toEqual([])
    expect(data['checks']).toContain('Grid\'s own sheets kept through the change, at their scales')
    const own = (data['since'] as { own: { since: string; built: boolean; changed: number; came: number; went: number } }).own
    // The window moved prints on three sheets: the setting-out plan (A-01), the ground floor's plan (A-02) and the
    // elevations sheet with the north side (A-06). Its size is the same, so the schedule is as it was.
    expect(own).toMatchObject({ built: true, changed: 3, came: 0, went: 0 })
    expect(text.split('\n')[0]).toMatch(/ Against Grid's own set built from the plan at marker "start", set [\d-]+ [\d:]+ UTC: 3 sheets changed, 0 came and 0 went\.$/)
  }, 600_000)

  it('finds nothing renumbered or rescaled where a section is added after an issue: the new one goes on a sheet of its own', async () => {
    // SHT-100: A-08 holds sections A and B at 1:200 at the issue, the marker start; C goes on a sheet of its own after it, at 1:200.
    const dir = await changed(lab({ sections: [...SECTIONS, { name: 'C', from: [-1, 2.5], to: [10, 2.5] }] }))
    const { data, found } = await since(dir)
    expect((data['since'] as { own: object }).own).toMatchObject({ came: 1, went: 0 })
    expect(found).toEqual([])
  }, 600_000)

  it('names a new section as the reason where the sheets after it moved, and the two sections it rescaled, with no issue', async () => {
    // Before: A-08 holds sections A and B at 1:200. With C, Grid's sections no longer fit one sheet at 1:200
    // two to a sheet at 1:100 do: A on A-08, B and C on A-09, and the seven sheets after them each move one on.
    const dir = await changed(lab({ sections: [...SECTIONS, { name: 'C', from: [-1, 2.5], to: [10, 2.5] }] }), undefined, 'git')
    const { data, found } = await since(dir, 'git')
    expect((data['since'] as { own: object }).own).toMatchObject({ came: 1, went: 0 })
    expect(found.map((f) => f.line)).toEqual([
      'warn sheet/renumbered Sheet A-08 "Sections": the drawings of "A-08" are on "A-08" and "A-09" now, for "section:C", which came or went with the change; '
      + 'renumbered after it, 7 in all: "A-09" → "A-10", "A-10" → "A-11", "A-11" → "A-12" and 4 more; '
      + 'the new drawing on a number of its own after its neighbours (A-301a, or the next free one in its series), every page after it keeping its number',
      'warn sheet/rescaled Sheet A-08 "Sections": "section:A" prints at 1:100; at 1:200 on "A-08"; at 1:200, as before, or the change of scale said on the cover',
      'warn sheet/rescaled Sheet A-09 "Sections": "section:B" prints at 1:100; at 1:200 on "A-08"; at 1:200, as before, or the change of scale said on the cover',
    ])
    expect(found[0]!.where.slice(0, 3)).toEqual(['sheet:A-08', 'sheet:A-09', 'before:sheet:A-08'])
  }, 600_000)

  it('names no sheet/renumbered for the new section where the sections are the set\'s last sheets, so no sheet after them moves, with no issue', async () => {
    // The plan's sheet file lists the cover, the plans, the elevations and the sections, in that order: the new
    // sections sheet is the set's last, A-09 after A-08, and no sheet is numbered otherwise.
    const dir = await changed(lab({ sections: [...SECTIONS, { name: 'C', from: [-1, 2.5], to: [10, 2.5] }] }), { version: '1', sheets: { paper: 'A3', list: ['cover', 'plans', 'elevations', 'sections'] } }, 'git')
    const { data, found } = await since(dir, 'git')
    expect((data['since'] as { own: object }).own).toMatchObject({ came: 1, went: 0 })
    expect(found.map((f) => f.code)).toEqual(['sheet/rescaled', 'sheet/rescaled'])
  }, 600_000)
})
