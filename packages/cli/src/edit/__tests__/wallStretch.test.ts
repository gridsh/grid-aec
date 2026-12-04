/**
 * CNT-78: a wall type on one stretch of a wall, or on one room's side. A long partition runs
 * under two meeting rooms, above a corridor: glass along the second room, plasterboard elsewhere.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

const wall = (id: string, a: [number, number], b: [number, number], extra: Record<string, unknown> = {}) => ({ id, start: a, end: b, thickness: 0.2, height: 2.7, kind: 'exterior', ...extra })
const partition = (id: string, a: [number, number], b: [number, number], extra: Record<string, unknown> = {}) => ({ id, start: a, end: b, height: 2.7, kind: 'interior', wallType: 'pb', ...extra })

/** Two meeting rooms side by side over a corridor; `p` is the long partition between them and it. */
const offices = (): Record<string, unknown> => ({
  version: '1',
  types: { walls: [{ id: 'pb', name: 'Plasterboard partition', thickness: 0.1, kind: 'interior' }] },
  walls: [
    wall('s', [0, 0], [12, 0]), wall('e1', [12, 0], [12, 3]), wall('e2', [12, 3], [12, 6]),
    wall('n', [12, 6], [0, 6]), wall('w2', [0, 6], [0, 3]), wall('w1', [0, 3], [0, 0]),
    partition('p', [0, 3], [12, 3]), partition('m', [6, 3], [6, 6]),
  ],
  rooms: [
    { id: 'corridor', name: 'Corridor', use: 'circulation', boundary: ['s', 'e1', 'p', 'w1'] },
    { id: 'meet1', name: 'Meeting 1', use: 'office', boundary: ['p', 'm', 'n', 'w2'] },
    { id: 'meet2', name: 'Meeting 2', use: 'office', boundary: ['p', 'e2', 'n', 'm'], finishes: { faces: [{ wall: 'p', finish: 'Frosted film' }] } },
  ],
  openings: [
    { id: 'd1', wall: 'p', type: 'door', offset: 1, width: 0.9, height: 2.1 },
    { id: 'd2', wall: 'p', type: 'door', offset: 8, width: 0.9, height: 2.1 },
  ],
})

interface OnDisk {
  walls: Array<{ id: string; start: [number, number]; end: [number, number]; wallType?: string; thickness?: number; identity?: unknown }>
  rooms: Array<{ id: string; boundary: string[]; finishes?: { faces?: Array<{ wall: string; finish: string }> } }>
  openings: Array<{ id: string; wall: string; offset: number }>
  types: { walls: Array<{ id: string; name: string }> }
}

let b: Bench | undefined
afterAll(() => b?.close())
async function change(plan: Record<string, unknown>, args: Record<string, unknown>) {
  b?.close()
  b = bench({ 'p.json': plan })
  return b.call('grid_change_type', { plan: 'p.json', of: 'wall', ...args })
}
const onDisk = (): OnDisk => JSON.parse(readFileSync(join(b!.folder, 'p.json'), 'utf8')) as OnDisk
const glass = { type: 'glass', name: 'Glass partition', thickness: 0.1, glazed: true }
const roomAreas = async (): Promise<string> => {
  const reply = await b!.call('grid_areas', { plan: 'p.json' })
  return reply.text.split('\n').filter((line) => /Meeting|Corridor/.test(line)).join('\n')
}

describe('a wall type on one stretch of a wall (CNT-78)', () => {
  it('gives one room\'s side its own type and leaves the rest of the wall as it was', async () => {
    b?.close()
    b = bench({ 'p.json': offices() })
    const areasBefore = await roomAreas()
    expect(areasBefore).toContain('Meeting 2')
    const reply = await b.call('grid_change_type', { plan: 'p.json', of: 'wall', ...glass, room: 'meet2', side: 'south' })
    expect(reply.isError, reply.text).toBe(false)
    const plan = onDisk()
    const p = plan.walls.find((w) => w.id === 'p')!
    const pb = plan.walls.find((w) => w.id === 'p-b')!
    expect([p.start, p.end, p.wallType]).toEqual([[0, 3], [6, 3], 'pb'])
    expect([pb.start, pb.end, pb.wallType]).toEqual([[6, 3], [12, 3], 'glass'])
    expect(plan.types.walls.map((t) => t.id)).toEqual(['pb', 'glass'])
    // The rooms name the pieces beside them, in their outline's order.
    const boundary = (id: string) => plan.rooms.find((r) => r.id === id)!.boundary
    expect(boundary('meet1')).toEqual(['p', 'm', 'n', 'w2'])
    expect(boundary('meet2')).toEqual(['p-b', 'e2', 'n', 'm'])
    expect(boundary('corridor')).toEqual(['s', 'e1', 'p-b', 'p', 'w1'])
    // A feature face on the wall follows the room to its piece.
    expect(plan.rooms.find((r) => r.id === 'meet2')!.finishes!.faces).toEqual([{ wall: 'p-b', finish: 'Frosted film' }])
    // Each door moves to the piece it stands in, its place kept.
    expect(plan.openings.map((o) => [o.id, o.wall, o.offset])).toEqual([['d1', 'p', 1], ['d2', 'p-b', 2]])
    expect(reply.text).toContain('Cut wall "p" (12.00 m) at 6.00 m from its start: "p-b" (6.00 m, beside "Corridor" and "Meeting 2") takes type "glass" ("Glass partition"); "p" (6.00 m) keeps its type "pb".')
    expect(await roomAreas()).toBe(areasBefore)
  })

  it('gives the n-th stretch between the walls meeting it, by wall and stretch', async () => {
    const reply = await change(offices(), { type: 'pb', wall: 'p', stretch: 1 })
    expect(reply.isError, reply.text).toBe(false)
    // An existing type: no "unchanged" line, the cut instead.
    expect(reply.text).not.toContain('is unchanged')
    const plan = onDisk()
    expect(plan.walls.filter((w) => w.id.startsWith('p')).map((w) => [w.id, w.start, w.end])).toEqual([['p', [0, 3], [6, 3]], ['p-b', [6, 3], [12, 3]]])
  })

  it('lists the wall\'s stretches when none is named, or one it does not have', async () => {
    for (const stretch of [undefined, 3]) {
      const reply = await change(offices(), { ...glass, wall: 'p', ...(stretch === undefined ? {} : { stretch }) })
      expect(reply.isError).toBe(true)
      expect(reply.text).toContain('Wall "p" has 2 stretches between the walls that meet it: 1 (0.00 to 6.00 m, 6.00 m long, beside "Corridor" and "Meeting 1"); 2 (6.00 to 12.00 m, 6.00 m long, beside "Corridor" and "Meeting 2").')
    }
  })

  it('gives a stretch that is the whole wall the type with no cut', async () => {
    const reply = await change(offices(), { ...glass, room: 'meet1', side: 'east' })
    expect(reply.isError, reply.text).toBe(false)
    const plan = onDisk()
    expect(plan.walls.find((w) => w.id === 'm')!.wallType).toBe('glass')
    expect(plan.walls).toHaveLength(8)
    expect(reply.text).toContain('the stretch is the whole wall (3.00 m)')
  })

  it('refuses a stretch that would cut through a door, and leaves the file as it was', async () => {
    const plan = offices()
    ;(plan['openings'] as Array<Record<string, unknown>>)[1]!['offset'] = 5.6
    const reply = await change(plan, { ...glass, room: 'meet2', side: 'south' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('inside door "d2"')
    expect(onDisk().walls).toHaveLength(8)
  })

  it('refuses a dividing line, and the stretch arguments for a door type', async () => {
    const plan = offices()
    ;(plan['walls'] as Array<Record<string, unknown>>).push({ id: 'line', start: [3, 0], end: [3, 3], thickness: 0, height: 0, kind: 'interior', virtual: true })
    const line = await change(plan, { ...glass, wall: 'line', stretch: 1 })
    expect(line.isError).toBe(true)
    expect(line.text).toContain('dividing line')
    const door = await change(offices(), { of: 'door', type: 'D90', name: 'Door 900', room: 'meet2', side: 'south' })
    expect(door.isError).toBe(true)
    expect(door.text).toContain('pass of wall')
  })
})
