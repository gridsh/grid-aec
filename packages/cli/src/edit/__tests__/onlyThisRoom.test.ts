/**
 * CMD-93: one side of a room moved for that room only. A kitchen and a hall behind one wall, a
 * living room across it: `only` cuts the wall where the kitchen's side ends, moves the kitchen's
 * piece and closes the step with the wall at the cut, a jog, so the hall keeps its size. Without
 * `only`, the answer names the hall that moved too.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { validatePlan, type FloorPlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { surveyPlan } from '../../quantities/survey'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

const wall = (id: string, a: [number, number], b: [number, number], thickness = 0.1) => ({ id, start: a, end: b, thickness, height: 2.4, kind: 'interior' })

/** Kitchen (5 x 4) and hall (5 x 6) west of wall "w", living (3 x 10) east of it. */
const kitchenHall = (extra: { walls?: unknown[]; openings?: unknown[]; living?: string[]; rooms?: unknown[] } = {}): Record<string, unknown> => ({
  version: '1',
  walls: [
    wall('s', [0, 0], [8, 0]), wall('n', [8, 10], [0, 10]), wall('west', [0, 10], [0, 0]), wall('e', [8, 0], [8, 10]),
    wall('w', [5, 0], [5, 10]), wall('d', [0, 4], [5, 4]),
    ...(extra.walls ?? []),
  ],
  rooms: [
    { id: 'kitchen', name: 'Kitchen', use: 'kitchen', boundary: ['s', 'w', 'd', 'west'] },
    { id: 'hall', name: 'Hall', use: 'circulation', boundary: ['d', 'w', 'n', 'west'] },
    ...(extra.rooms ?? [{ id: 'living', name: 'Living', use: 'living', boundary: extra.living ?? ['s', 'e', 'n', 'w'] }]),
  ],
  openings: extra.openings ?? [],
})

let b: Bench | undefined
afterAll(() => b?.close())
async function move(p: Record<string, unknown>, args: Record<string, unknown>) {
  b?.close()
  b = bench({ 'p.json': p })
  return b.call('grid_move_room_side', { plan: 'p.json', room: 'kitchen', side: 'east', ...args })
}
type Disk = { walls: Array<{ id: string; start: [number, number]; end: [number, number] }>; rooms: Array<{ id: string; boundary: string[] }>; openings: Array<{ id: string; wall: string; offset: number }> }
const onDisk = (): Disk => JSON.parse(readFileSync(join(b!.folder, 'p.json'), 'utf8')) as Disk
const read = (): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(b!.folder, 'p.json'), 'utf8')))
const areas = (plan: FloorPlan): Record<string, number> => Object.fromEntries(surveyPlan(plan).rooms.map((r) => [r.facts.id, Math.round((r.facts.shape?.area ?? 0) * 1000) / 1000]))
const wallOf = (disk: Disk, id: string) => disk.walls.find((x) => x.id === id)!
const before = areas(parseFloorPlan(kitchenHall()))

describe('a side moved for one room only (CMD-93)', () => {
  it('moves only the kitchen\'s part out, and the hall keeps its size', async () => {
    const reply = await move(kitchenHall(), { by: 1, only: true })
    expect(reply.isError, reply.text).toBe(false)
    const disk = onDisk()
    // The longest piece keeps the wall's id; the kitchen's piece is new, and moved.
    expect(wallOf(disk, 'w')).toMatchObject({ start: [5, 4], end: [5, 10] })
    expect(wallOf(disk, 'w-a')).toMatchObject({ start: [6, 0], end: [6, 4] })
    expect(wallOf(disk, 'd')).toMatchObject({ start: [0, 4], end: [6, 4] })
    expect(disk.rooms.find((r) => r.id === 'kitchen')!.boundary).toEqual(['s', 'w-a', 'd', 'west'])
    expect(disk.rooms.find((r) => r.id === 'hall')!.boundary).toEqual(['d', 'w', 'n', 'west'])
    expect(disk.rooms.find((r) => r.id === 'living')!.boundary).toEqual(['s', 'e', 'n', 'w', 'd', 'w-a'])
    const now = areas(read())
    expect(now['hall']).toBeCloseTo(before['hall']!, 3)
    expect(now['kitchen']! - before['kitchen']!).toBeCloseTo(3.9, 2)
    // Living gives the kitchen's 1 m, and the 1 m of the jog's body as well.
    expect(before['living']! - now['living']!).toBeCloseTo(4, 2)
    expect(validatePlan(read()).issues.filter((i) => i.severity === 'error')).toEqual([])
    expect(reply.text).toContain('Only the part of wall "w" along "Kitchen" moved')
    expect(reply.text).toContain('"d" closes the step')
    expect(reply.text).not.toContain('"Hall" grew')
  })

  it('moves only the kitchen\'s part in, and the wall at the cut stays as the jog', async () => {
    const reply = await move(kitchenHall(), { by: -1, only: true })
    expect(reply.isError, reply.text).toBe(false)
    const disk = onDisk()
    expect(wallOf(disk, 'w-a')).toMatchObject({ start: [4, 0], end: [4, 4] })
    expect(wallOf(disk, 'd')).toMatchObject({ start: [0, 4], end: [5, 4] })
    expect(disk.rooms.find((r) => r.id === 'living')!.boundary).toEqual(['s', 'e', 'n', 'w', 'd', 'w-a'])
    const now = areas(read())
    expect(now['hall']).toBeCloseTo(before['hall']!, 3)
    expect(before['kitchen']! - now['kitchen']!).toBeCloseTo(3.9, 2)
    expect(validatePlan(read()).issues.filter((i) => i.severity === 'error')).toEqual([])
  })

  it('jogs where a wall meets the cut on each face', async () => {
    // Living split in two at the kitchen's corner: "x" meets "w" from the east where "d" meets it from the west.
    const p = kitchenHall({
      walls: [wall('x', [5, 4], [8, 4])],
      rooms: [
        { id: 'study', name: 'Study', use: 'office', boundary: ['s', 'e', 'x', 'w'] },
        { id: 'living', name: 'Living', use: 'living', boundary: ['x', 'e', 'n', 'w'] },
      ],
    })
    const was = areas(parseFloorPlan(p))
    for (const by of [1, -1]) {
      const reply = await move(p, { by, only: true })
      expect(reply.isError, reply.text).toBe(false)
      const now = areas(read())
      expect(now['hall']).toBeCloseTo(was['hall']!, 3)
      expect(now['living']).toBeCloseTo(was['living']!, 3)
      expect(now['kitchen']! - was['kitchen']!).toBeCloseTo(3.9 * by, 2)
      expect(was['study']! - now['study']!).toBeCloseTo(3.9 * by, 2)
      expect(validatePlan(read()).issues.filter((i) => i.severity === 'error')).toEqual([])
    }
  })

  it('keeps a door on the part left standing where it was, and moves one on the kitchen\'s part', async () => {
    const reply = await move(kitchenHall({ openings: [{ id: 'hd', wall: 'w', type: 'door', offset: 6, width: 0.9, height: 2.1 }, { id: 'kd', wall: 'w', type: 'door', offset: 1, width: 0.9, height: 2.1 }] }), { by: 1, only: true })
    expect(reply.isError, reply.text).toBe(false)
    const disk = onDisk()
    expect(disk.openings.find((o) => o.id === 'hd')).toMatchObject({ wall: 'w', offset: 2 })
    expect(disk.openings.find((o) => o.id === 'kd')).toMatchObject({ wall: 'w-a', offset: 1 })
  })

  it('refuses a door across the cut by name, and writes nothing', async () => {
    const reply = await move(kitchenHall({ openings: [{ id: 'across', wall: 'w', type: 'door', offset: 3.6, width: 0.9, height: 2.1 }] }), { by: 1, only: true })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('"across" stands across the end of "Kitchen"\'s part of wall "w"')
    expect(onDisk().walls.map((x) => x.id)).not.toContain('w-a')
  })

  it('moves a side the room has alone as before, and says so', async () => {
    const reply = await move(kitchenHall(), { side: 'north', by: 0.5, only: true })
    expect(reply.isError, reply.text).toBe(false)
    expect(wallOf(onDisk(), 'd')).toMatchObject({ start: [0, 4.5], end: [5, 4.5] })
    expect(reply.text).toContain('is the room\'s alone, so it moved whole')
  })

  it('gives the inside size asked with to', async () => {
    const reply = await move(kitchenHall(), { to: 5.9, only: true })
    expect(reply.isError, reply.text).toBe(false)
    expect(wallOf(onDisk(), 'w-a')).toMatchObject({ start: [6, 0], end: [6, 4] })
    expect(areas(read())['hall']).toBeCloseTo(before['hall']!, 3)
  })

  it('names the hall that grew with a plain move, and how to keep it', async () => {
    const reply = await move(kitchenHall(), { by: 1 })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('"Hall" grew too: the wall is on the same side of them as of "Kitchen". To move only "Kitchen"\'s part, with a jog in the wall, pass only true.')
    expect(reply.text).toContain('"Living" gives the 1.00 m')
    expect(reply.text).not.toContain('"Hall" gives')
  })
})
