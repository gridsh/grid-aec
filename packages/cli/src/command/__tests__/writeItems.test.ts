import { readFileSync, writeFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterAll, describe, expect, it } from 'vitest'
import { runGrid } from '../main'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/**
 * WRT-46: rooms text holds no fixtures or furniture, so a plan written again from rooms text keeps
 * its items where they stood. The answer says so, names each one with the room it is in now, and
 * names at once a kept item the new walls run into, which the count after holds too.
 */

const FLAT = readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/rooms/flat.rooms'), 'utf8')
const NARROW = FLAT.replace('bedroom  4.4 x 3.1  east of living', 'bedroom  3.0 x 3.1  east of living')
const made: Bench[] = []
afterAll(() => {
  for (const b of made) b.close()
})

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

function project(): Bench {
  const b = bench({})
  made.push(b)
  return b
}

const write = (b: Bench, rooms: string, extra: Record<string, unknown> = {}) => b.call('grid_write_rooms', { plan: 'plan.json', rooms, ...extra })

/** The sample flat written from rooms text, then three double beds put in its file: two in the living room, one in bedroom 1. */
async function flatWithBeds(): Promise<Bench> {
  const b = project()
  expect((await write(b, FLAT)).isError).toBe(false)
  const plan = JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as Record<string, unknown>
  plan['items'] = [
    { id: 'bed-1', library: 'double-bed', at: [1.5, 2.2] },
    { id: 'bed-2', library: 'double-bed', at: [3.3, 2.2] },
    { id: 'bed-3', library: 'double-bed', at: [7.2, 1.7] },
  ]
  writeFileSync(join(b.folder, 'plan.json'), JSON.stringify(plan, null, 2))
  return b
}

describe('grid_write_rooms over a plan that holds items', () => {
  it('says which items it kept and where, and names the one the new walls run into', async () => {
    const b = await flatWithBeds()
    // Bedroom 1 made narrower: its east wall now stands across bed-3.
    const ran = await write(b, NARROW, { replace: true })
    expect(ran.isError, ran.text).toBe(false)
    expect(ran.text).toContain('Kept the plan\'s 3 items where they stood, as the file has them: bed "bed-1" in "Living room"; bed "bed-2" in "Living room"; bed "bed-3" in "Bedroom 1".')
    expect(ran.text).toContain('their ids stay taken')
    expect(ran.text).toMatch(/Worth a look: Bed "bed-3" runs into wall "[^"]+" by [0-9.]+ m/)
    expect(ran.text).not.toMatch(/Worth a look: Bed "bed-[12]"/)
    // The items stay in the file as they were.
    const items = (JSON.parse(readFileSync(join(b.folder, 'plan.json'), 'utf8')) as { items: { id: string }[] }).items
    expect(items.map((i) => i.id)).toEqual(['bed-1', 'bed-2', 'bed-3'])
    // The count after holds the bed the wall runs into, as grid check does: the same text written
    // over the flat with no beds counts fewer.
    const after = (text: string): number => Number(/problems in the drawing \d+ → (\d+)\./.exec(text)?.[1])
    expect((await grid(b.folder, 'check', '--json', '--full')).out).toContain('item/into-wall')
    const bare = project()
    expect(after(ran.text)).toBeGreaterThan(after((await write(bare, NARROW)).text))
  })

  it('answers the kept items as data, each with its room and what is worth a look', async () => {
    const b = await flatWithBeds()
    const ran = await write(b, NARROW, { replace: true })
    expect(ran.isError, ran.text).toBe(false)
    const answer = ran.data as unknown as { itemsKept: { id: string; kind: string; at: number[]; floor: string; room: string | null; worthALook: string[] }[] }
    expect(answer.itemsKept.map((item) => [item.id, item.kind, item.room])).toEqual([
      ['bed-1', 'bed', 'Living room'],
      ['bed-2', 'bed', 'Living room'],
      ['bed-3', 'bed', 'Bedroom 1'],
    ])
    expect(answer.itemsKept[2]!.at).toEqual([7.2, 1.7])
    expect(answer.itemsKept[2]!.worthALook.join(' ')).toContain('runs into wall')
    expect(answer.itemsKept[0]!.worthALook).toEqual([])
  })

  it('says nothing of items when the plan holds none', async () => {
    const b = project()
    const ran = await write(b, FLAT)
    expect(ran.isError, ran.text).toBe(false)
    expect(ran.text).not.toContain('items')
    expect((await write(b, FLAT)).data!['itemsKept']).toEqual([])
  })
})
