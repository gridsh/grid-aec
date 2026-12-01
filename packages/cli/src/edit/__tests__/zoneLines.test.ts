/**
 * CMD-79: zones drawn across a long deck by lines every 40 m, through `grid_zone_lines`: the rooms
 * a line runs through are split on it, the walls on the lines become bulkheads and their doors fire
 * doors, and every room carries its zone, which `grid_count` then counts and sums by.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench, type Reply } from '../../mcp/__tests__/replay/harness'

/** A deck 160 m long: a corridor along it, 32 cabins 5 m wide north of it, a lounge and a store south of it. */
function deck(): FloorPlan {
  const lines = [
    'walls outside 0.3 inside 0.1 height 2.6',
    'room corridor "Corridor" corridor 160m x 2m centre at 0,5',
    'room lounge "Lounge" living 40m x 5m centre at 0,0',
    'room store "Store" storage 120m x 5m centre at 40,0',
    'door d-lounge between corridor and lounge, 2 from west, 1.2 wide',
    'door d-store between corridor and store, 2 from west, 1.2 wide',
  ]
  for (let i = 0; i < 32; i++) {
    lines.push(`room c${i + 1} "Cabin ${i + 1}" bedroom 5m x 5m centre at ${5 * i},7`)
    lines.push(`door d-c${i + 1} between corridor and c${i + 1}, centred, 0.8 wide`)
  }
  const compiled = compileRoomsText(lines.join('\n'))
  return compiled.plan
}

const ZONES = [
  { id: 'fz1', name: 'Fire zone 1', to: 40 },
  { id: 'fz2', name: 'Fire zone 2', from: 40, to: 80 },
  { id: 'fz3', name: 'Fire zone 3', from: 80, to: 120 },
  { id: 'fz4', name: 'Fire zone 4', from: 120 },
]

let b: Bench | undefined
afterAll(() => b?.close())

const read = (file: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(b!.folder, file), 'utf8')))
const room = (plan: FloorPlan, id: string) => plan.rooms.find((r) => r.id === id)

async function zoned(args: Record<string, unknown> = {}): Promise<{ reply: Reply; plan: FloorPlan }> {
  b?.close()
  b = bench({ 'deck.json': deck() })
  const reply = await b.call('grid_zone_lines', { plan: 'deck.json', zones: ZONES, fire_doors: true, rating: 'A-60', ...args })
  expect(reply.isError, reply.text).toBe(false)
  return { reply, plan: read('deck.json') }
}

describe('zone lines across a deck (CMD-79)', () => {
  it('splits the corridor and the store on the lines, a door in each new wall', async () => {
    const { reply, plan } = await zoned()
    for (const id of ['corridor', 'corridor-fz2', 'corridor-fz3', 'corridor-fz4', 'store', 'store-fz3', 'store-fz4']) expect(room(plan, id), id).toBeDefined()
    expect(room(plan, 'corridor-fz2')!.name).toBe('Corridor (Fire zone 2)')
    expect(room(plan, 'lounge-fz2')).toBeUndefined()
    expect(plan.rooms.filter((r) => r.name.startsWith('Cabin'))).toHaveLength(32)
    const done = reply.data!['zoneLines'] as { split: unknown[]; notSplit: unknown[] }
    expect(done.split).toHaveLength(5)
    expect(done.notSplit).toEqual([])
    // The drawing's checks find nothing new, and every part can be drawn.
    const after = validatePlan(plan)
    expect(after.broken.size).toBe(0)
    expect(after.issues.length).toBeLessThanOrEqual(validatePlan(deck()).issues.length)
  }, 60_000)

  it('gives every room its zone by its middle', async () => {
    const { plan } = await zoned()
    expect(room(plan, 'c1')!.properties).toMatchObject({ zone: 'fz1', 'zone name': 'Fire zone 1' })
    expect(room(plan, 'c9')!.properties).toMatchObject({ zone: 'fz2' })
    expect(room(plan, 'c32')!.properties).toMatchObject({ zone: 'fz4' })
    expect(room(plan, 'corridor')!.properties).toMatchObject({ zone: 'fz1' })
    expect(room(plan, 'corridor-fz3')!.properties).toMatchObject({ zone: 'fz3' })
    expect(room(plan, 'store')!.properties).toMatchObject({ zone: 'fz2' })
    expect(plan.rooms.every((r) => typeof r.properties?.['zone'] === 'string')).toBe(true)
  }, 60_000)

  it('marks the walls on the lines bulkheads and their doors fire doors', async () => {
    const { reply, plan } = await zoned()
    const bulkheads = plan.walls.filter((w) => w.properties?.['bulkhead'] !== undefined)
    const pairs = new Set(bulkheads.map((w) => w.properties!['bulkhead']))
    expect([...pairs].sort()).toEqual(['fz1 / fz2', 'fz2 / fz3', 'fz3 / fz4'])
    expect(bulkheads.every((w) => w.properties!['fire rating'] === 'A-60')).toBe(true)
    // Each new wall across the corridor holds a door, a fire door.
    const crossing = plan.openings.filter((o) => bulkheads.some((w) => w.id === o.wall))
    expect(crossing.length).toBeGreaterThanOrEqual(3)
    expect(crossing.every((o) => o.properties?.['fire door'] === true)).toBe(true)
    // A cabin door, in no bulkhead, is no fire door.
    expect(plan.openings.find((o) => o.id === 'd-c1')!.properties?.['fire door']).toBeUndefined()
    const between = (reply.data!['zoneLines'] as { between: { zones: string; doors: string[] }[] }).between
    expect(between.find((x) => x.zones === 'fz1 / fz2')!.doors.length).toBeGreaterThanOrEqual(1)
    expect(reply.text).toMatch(/Bulkhead "fz1 \/ fz2"/)
  }, 60_000)

  it('answers each zone\'s rooms and area, and grid_count counts by zone', async () => {
    const { reply } = await zoned()
    const zones = (reply.data!['zoneLines'] as { zones: { id: string; rooms: string[]; area: number }[] }).zones
    expect(zones.map((z) => z.id)).toEqual(['fz1', 'fz2', 'fz3', 'fz4'])
    // Each zone: 8 cabins and a corridor; fz1 the lounge, fz2 to fz4 a part of the store.
    expect(zones.map((z) => z.rooms.length)).toEqual([10, 10, 10, 10])
    expect(zones.every((z) => z.area > 300)).toBe(true)
    const count = await b!.call('grid_count', { plan: 'deck.json', kind: ['room'], by: 'zone', sum: ['area'] })
    expect(count.isError, count.text).toBe(false)
    expect(count.text).toMatch(/fz3/)
  }, 60_000)

  it('splits nothing twice when called again', async () => {
    await zoned()
    const again = await b!.call('grid_zone_lines', { plan: 'deck.json', zones: ZONES, fire_doors: true, rating: 'A-60' })
    expect(again.isError, again.text).toBe(false)
    expect((again.data!['zoneLines'] as { split: unknown[] }).split).toEqual([])
    expect(read('deck.json').rooms).toHaveLength(40)
  }, 60_000)

  it('splits with no door when door_width is 0, and names a room in no zone', async () => {
    b?.close()
    b = bench({ 'deck.json': deck() })
    const reply = await b.call('grid_zone_lines', { plan: 'deck.json', zones: [{ id: 'aft', from: 120 }], door_width: 0 })
    expect(reply.isError, reply.text).toBe(false)
    const plan = read('deck.json')
    const wall = plan.walls.find((w) => w.properties?.['bulkhead'] === 'none / aft' && plan.rooms.some((r) => r.id === 'corridor-aft' && r.boundary.includes(w.id)))
    expect(wall).toBeDefined()
    expect(plan.openings.some((o) => o.wall === wall!.id)).toBe(false)
    expect((reply.data!['zoneLines'] as { noZone: string[] }).noZone).toContain('c1')
  }, 60_000)

  it('refuses bands that overlap, and a zone given twice, writing nothing', async () => {
    b?.close()
    b = bench({ 'deck.json': deck() })
    const overlap = await b.call('grid_zone_lines', { plan: 'deck.json', zones: [{ id: 'a', to: 50 }, { id: 'b', from: 40 }] })
    expect(overlap.isError).toBe(true)
    expect(overlap.text).toMatch(/overlap/)
    const twice = await b.call('grid_zone_lines', { plan: 'deck.json', zones: [{ id: 'a', to: 50 }, { id: 'a', from: 50 }] })
    expect(twice.isError).toBe(true)
    expect(read('deck.json').rooms).toHaveLength(35)
  }, 60_000)

  it('names a room it cannot split, and gives it the zone of its middle', async () => {
    b?.close()
    const plan = compileRoomsText([
      'walls outside 0.3 inside 0.1 height 2.6',
      'room hall "Hall" living polygon 0,0 20,0 20,4 10,4 10,8 0,8',
    ].join('\n')).plan
    b = bench({ 'l.json': plan })
    const reply = await b.call('grid_zone_lines', { plan: 'l.json', zones: [{ id: 'w', to: 15 }, { id: 'e', from: 15 }] })
    expect(reply.isError, reply.text).toBe(false)
    const done = reply.data!['zoneLines'] as { notSplit: { room: string }[] }
    expect(done.notSplit.map((n) => n.room)).toEqual(['hall'])
    expect(reply.text).toMatch(/not split/)
    expect(room(read('l.json'), 'hall')!.properties).toMatchObject({ zone: 'w' })
  }, 60_000)
})
