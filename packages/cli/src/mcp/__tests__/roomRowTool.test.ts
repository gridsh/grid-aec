/**
 * WRT-96: `grid_respace_row` gives a row of rooms written with a `rooms` line a new count: twenty
 * cubicles filling a corridor raised to 26, answered with the width each gets; measured only with
 * dry_run; refused, writing nothing, for a row the plan does not write or a count that breaks it.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench, type Reply } from './replay/harness'

const ROOMS = [
  'walls outside 0.3 inside 0.1 height 2.7',
  'room corridor "Corridor" corridor 55.4 x 2 at 0,0',
  'rooms cub 20 "Cubicle {n}" - * x 3 north of corridor fill corridor door to corridor 0.9 wide',
].join('\n')

let b: Bench
const plan = (file: string): { rooms: { id: string }[]; written?: { text?: string } } => JSON.parse(readFileSync(join(b.folder, file), 'utf8')) as { rooms: { id: string }[] }
const cubicles = (file: string): number => plan(file).rooms.filter((r) => r.id.startsWith('cub-')).length
async function call(args: Record<string, unknown>, error = false): Promise<Reply> {
  const reply = await b.call('grid_respace_row', args)
  expect(reply.isError, reply.text).toBe(error)
  return reply
}

beforeAll(async () => {
  b = bench({})
  for (const file of ['ed.json', 'measured.json', 'kept.json']) {
    const reply = await b.call('grid_write_rooms', { plan: file, rooms: ROOMS })
    expect(reply.isError, reply.text).toBe(false)
  }
})
afterAll(() => b.close())

describe('grid_respace_row (WRT-96)', () => {
  it('raises twenty cubicles filling a corridor to 26, each narrower, and writes the plan', async () => {
    const reply = await call({ plan: 'ed.json', row: 'cub', count: 26 })
    // The line is the plan's rooms text's, as grid_describe as=rooms reads it back.
    expect(reply.text).toContain("Line 4: row 'cub' from 20 to 26 rooms: each 2.03 m wide (was 2.67 m) and 3.00 m deep, 55.40 m in all (was 55.40 m).")
    expect(reply.text).toContain("each room of row 'cub' is 2.03 m wide now, 0.64 m narrower than before")
    expect(cubicles('ed.json')).toBe(26)
    expect(plan('ed.json').written?.text).toContain('rooms cub 26 "Cubicle {n}"')
    const data = reply.data as { dryRun: boolean; rows: { line: number; floor: string; before: { count: number }; after: { count: number; width: number; rooms: string[] } }[] }
    expect(data.dryRun).toBe(false)
    expect(data.rows[0]).toMatchObject({ line: 4, floor: 'ground', before: { count: 20 }, after: { count: 26 } })
    expect(data.rows[0]!.after.width).toBeCloseTo(52.9 / 26, 3)
    expect(data.rows[0]!.after.rooms).toHaveLength(26)
  })

  it('measures with dry_run and writes nothing; keep=width keeps each room as wide, the row shorter', async () => {
    const before = readFileSync(join(b.folder, 'measured.json'), 'utf8')
    const reply = await call({ plan: 'measured.json', row: 'cub', count: 18, keep: 'width', dry_run: true })
    expect(readFileSync(join(b.folder, 'measured.json'), 'utf8')).toBe(before)
    expect((reply.data as { dryRun: boolean }).dryRun).toBe(true)
    expect(reply.text).toMatch(/each 2\.67 m wide \(was 2\.67 m\) and 3\.00 m deep, 49\.85 m in all \(was 55\.40 m\)/)
  })

  it('refuses a row the plan does not write, a count that is no whole number, and a count a line breaks; nothing is written', async () => {
    expect((await call({ plan: 'kept.json', row: 'bed', count: 4 }, true)).text).toContain("The rooms text writes no row 'bed'. The rows it writes: 'cub'. Nothing was written.")
    expect((await call({ plan: 'kept.json', row: 'cub', count: 2.5 }, true)).text).toContain('count is a whole number of rooms')
    // Kept as wide, 22 cubicles run past the corridor, and the last two have no wall to it for their doors.
    const past = await call({ plan: 'kept.json', row: 'cub', count: 22, keep: 'width' }, true)
    expect(past.text).toContain("row 'cub' of 22 rooms runs 5.55 m past the east end of 'corridor'")
    expect(past.text).toContain("'cub-22' and 'corridor' do not share a wall")
    expect(past.text).toContain('Nothing was written, and the plan is as it was.')
    expect(cubicles('kept.json')).toBe(20)
  })
})
