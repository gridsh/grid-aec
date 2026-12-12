import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { lockCheck } from '../../api'
import { runGrid } from '../../command/main'
import { openProject } from '../../fs/projectFiles'
import { serverTool } from '../../mcp/serveTools'
import { diffTool } from '../../mcp/diffTools'
import { ciTool } from '../../mcp/ciTool'
import { markStart, writeRoomsFile } from '../../versions/__tests__/inFolder'

/**
 * QAR-25: a lock, the proof that a change touched only what it should. `grid diff --lock`, the
 * tools `grid_diff` and `grid_ci` with `lock`, `grid ci --lock --since` and the library's
 * `lockCheck` hold every part outside the parts named to its place and size. Every figure below
 * is worked by hand from the rooms text.
 */

async function grid(dir: string, ...argv: string[]): Promise<{ status: number; out: string; err: string }> {
  let out = ''
  let err = ''
  const status = await runGrid(argv, { stdout: (data) => { out += typeof data === 'string' ? data : '' }, stderr: (text) => { err += text }, stdoutIsTerminal: false, cwd: dir })
  return { status, out, err }
}

const made: string[] = []
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true })
})

/**
 * A project whose plan is `first`, marked start, then written again as `second`: what a change
 * from one to the other did is what `grid diff` says since start.
 */
async function changed(prefix: string, first: string, second: string): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  made.push(dir)
  writeFileSync(join(dir, 'grid.json'), '{"version":1}\n')
  writeFileSync(join(dir, 'layout.rooms'), first)
  expect((await writeRoomsFile(dir, 'layout.rooms')).isError).toBe(false)
  expect((await markStart(dir, { replace: true })).isError).toBe(false)
  if (second !== first) {
    writeFileSync(join(dir, 'layout.rooms'), second)
    expect((await writeRoomsFile(dir, 'layout.rooms')).isError).toBe(false)
  }
  return dir
}

/**
 * A hall 2 × 3 m with the front door in its south wall, `front` m from its west side; the
 * kitchen east of it and the dining room east of the kitchen, 3 m deep. Swapped, the kitchen is
 * 3 m wide and the dining room 4 m: the wall between them moves 1 m west, and the house's outside
 * stays where it was (2 + 4 + 3 = 2 + 3 + 4).
 */
const house = (kitchen: number, dining: number, front: number): string => `plan "Swap house"
walls outside 0.3 inside 0.1 height 2.6
room hall "Hall" corridor 2 x 3 at 0.15,0.15
room kitchen "Kitchen" kitchen ${kitchen} x 3 east of hall
room dining "Dining room" dining ${dining} x 3 east of kitchen
door front in hall south, ${front} from west, 0.9 wide
door d1 between hall and kitchen, centred, 0.8 wide
`

/** Three bedrooms in a row, 3.5 m deep; Bed 2 `bed2` m wide and Bed 3 `bed3` m, the house's east wall kept. */
const bedrooms = (bed2: number, bed3: number): string => `plan "Bedrooms"
walls outside 0.3 inside 0.1 height 2.6
room bed1 "Bed 1" bedroom 3 x 3.5 at 0.15,0.15
room bed2 "Bed 2" bedroom ${bed2} x 3.5 east of bed1
room bed3 "Bed 3" bedroom ${bed3} x 3.5 east of bed2
`

const DOOR_MOVED = 'fail lock/moved Door "front": moved 0.30 m east; move 0.30 m west'
// Bed 3 was 3.00 × 3.50 = 10.50 m² and is 2.80 × 3.50 = 9.80 m²: 0.20 m narrower.
const BED3_RESIZED = 'fail lock/resized Room "Bed 3": resized by 0.20 m: 3.00 m → 2.80 m wide and 10.50 m² → 9.80 m²; 3.00 m wide and 10.50 m² as it was'

describe('grid diff --lock (QAR-25)', () => {
  let swapped: string
  let swappedAndMoved: string
  let wider: string
  let same: string
  beforeAll(async () => {
    swapped = await changed('grid-lock-swap-', house(4, 3, 0.5), house(3, 4, 0.5))
    swappedAndMoved = await changed('grid-lock-door-', house(4, 3, 0.5), house(3, 4, 0.8))
    wider = await changed('grid-lock-beds-', bedrooms(3, 3), bedrooms(3.2, 2.8))
    same = await changed('grid-lock-same-', house(4, 3, 0.5), house(4, 3, 0.5))
  }, 240_000)

  it('passes the kitchen and the dining room swapped, locked on the two, and exits 0', async () => {
    const done = await grid(swapped, 'diff', '--lock', 'kitchen,dining')
    expect(done.err).toBe('')
    expect(done.status).toBe(0)
    expect(done.out).toContain('Lock: nothing outside "kitchen" and "dining" moved, changed size, went or came.')
    expect(done.out).not.toContain('lock/')
  }, 120_000)

  it('fails the same swap that also moved the front door 0.30 m, naming the door, and exits 3', async () => {
    const done = await grid(swappedAndMoved, 'diff', '--lock', 'kitchen,dining')
    expect(done.status).toBe(3)
    expect(done.out).toContain(`Lock: 1 changed outside "kitchen" and "dining":\n  ${DOOR_MOVED}\n`)
    const json = await grid(swappedAndMoved, 'diff', '--lock=kitchen,dining', '--json')
    expect(json.status).toBe(3)
    const lock = JSON.parse(json.out).lock
    expect(lock.ids).toEqual(['kitchen', 'dining'])
    expect(lock.pass).toBe(false)
    expect(lock.findings).toHaveLength(1)
    expect(lock.findings[0]).toMatchObject({ code: 'lock/moved', severity: 'fail', where: ['front'], about: 'Door "front"', found: 'moved 0.30 m east', fits: 'move 0.30 m west', line: DOOR_MOVED })
  }, 120_000)

  it('fails Bed 2 widened into Bed 3, locked on Bed 2 only, naming Bed 3 resized by 0.20 m', async () => {
    const done = await grid(wider, 'diff', '--lock', 'bed2')
    expect(done.status).toBe(3)
    expect(done.out).toContain(`Lock: 1 changed outside "bed2":\n  ${BED3_RESIZED}\n`)
    // Named too, Bed 3 is free to change: nothing else did.
    const both = await grid(wider, 'diff', '--lock', 'bed2,bed3')
    expect(both.status).toBe(0)
    expect(both.out).toContain('Lock: nothing outside "bed2" and "bed3" moved, changed size, went or came.')
  }, 120_000)

  it('passes an empty change with no line', async () => {
    const done = await grid(same, 'diff', '--lock', 'kitchen', '--json')
    expect(done.status).toBe(0)
    expect(JSON.parse(done.out).lock).toEqual({ ids: ['kitchen'], pass: true, findings: [] })
  }, 120_000)

  it('refuses a part neither version has, by name', async () => {
    const done = await grid(swapped, 'diff', '--lock', 'kitchn')
    expect(done.status).not.toBe(0)
    expect(done.err).toContain('--lock names "kitchn", which neither version of the plan has')
    // A lock holds the plan to an earlier version of itself, not to a drawing.
    const drawing = await grid(swapped, 'diff', '--lock', 'kitchen', '--against', 'survey.dxf')
    expect(drawing.status).not.toBe(0)
    expect(drawing.err).toContain('--lock holds the plan to an earlier version of itself')
  }, 120_000)

  it('gives grid_diff the same lock, from the tool server', async () => {
    const answer = await serverTool(diffTool, { project: openProject(swappedAndMoved, swappedAndMoved) }).call({ lock: ['kitchen', 'dining'], picture: false })
    expect(answer.isError).not.toBe(true)
    expect(answer.text).toContain(DOOR_MOVED)
    const lock = (answer.data as { lock: { pass: boolean; findings: { line: string }[] } }).lock
    expect(lock.pass).toBe(false)
    expect(lock.findings.map((f) => f.line)).toEqual([DOOR_MOVED])
  }, 120_000)

  it('holds the plan to the version since names in grid ci --lock, and fails with the door', async () => {
    const done = await grid(swappedAndMoved, 'ci', '--lock', 'kitchen,dining', '--since', 'start')
    expect(done.status).toBe(3)
    expect(done.out).toContain(DOOR_MOVED)
    const passing = await grid(swapped, 'ci', '--lock', 'kitchen,dining', '--since', 'start', '--json')
    const data = JSON.parse(passing.out)
    expect(data.findings.filter((f: { code: string }) => f.code.startsWith('lock/'))).toEqual([])
    expect(data.checks).toContain('everything outside the parts named kept its place and size')
    expect(data.lock.ids).toEqual(['kitchen', 'dining'])
    expect(data.lock.since).toContain('marker "start"')
    // Without a lock, the lock's check does not run.
    const plain = JSON.parse((await grid(swapped, 'ci', '--json')).out)
    expect(plain.checks).not.toContain('everything outside the parts named kept its place and size')
    expect(plain.lock).toBeNull()
  }, 240_000)

  // SHT-98: since without a lock compares Grid's own construction set with the set of that version, and holds nothing.
  it('runs no lock with since alone in grid_ci, and compares Grid\'s own set with the set at that version', async () => {
    const answer = await serverTool(ciTool, { project: openProject(swapped, swapped) }).call({ since: 'start', whole: true })
    expect(answer.isError, answer.text).toBeFalsy()
    const data = answer.data as { checks: string[]; lock: unknown; since: { own: { since: string } } }
    expect(data.checks).not.toContain('everything outside the parts named kept its place and size')
    expect(data.lock).toBeNull()
    expect(data.since.own.since).toContain('marker "start"')
  }, 120_000)

  it('gives lockCheck the same findings in memory, and passes an empty change with none', () => {
    const before = readFileSync(join(swappedAndMoved, 'plan.markers.json'), 'utf8')
    const start = (JSON.parse(before) as { markers: { name: string; text: string }[] }).markers.find((m) => m.name === 'start')!.text
    const now = readFileSync(join(swappedAndMoved, 'plan.json'), 'utf8')
    const moved = lockCheck(start, now, ['kitchen', 'dining'])
    expect(moved.ok).toBe(true)
    if (!moved.ok) return
    expect(moved.pass).toBe(false)
    expect(moved.fails).toBe(1)
    expect(moved.findings.map((f) => f['line'])).toEqual([DOOR_MOVED])
    expect(moved.text).toBe(`${DOOR_MOVED}\nci: fail (1)`)
    const empty = lockCheck(now, now, ['kitchen'])
    expect(empty).toMatchObject({ ok: true, pass: true, fails: 0, findings: [], text: 'ci: pass' })
    const unknown = lockCheck(start, now, ['kitchn'])
    expect(unknown.ok).toBe(false)
    if (unknown.ok) return
    expect(unknown.error.code).toBe('call/arguments')
  })
})
