/**
 * CMD-67: grid_add_room adds outdoor space (C26), roofed or open, with open, railed or post
 * edges, instead of a walled room counted inside.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { indexPlan, planAreaFigures, roomColumns, type FloorPlan } from '@ongrid/floorplan/geometry'
import { compileRoomsText, readRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { surveyPlan } from '../../quantities/survey'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

const written = compileRoomsText('walls outside 0.3 inside 0.1 height 2.7\nroom living "Living room" living 6 x 4 at 0,0\n')
if (written.plan === null) throw new Error(JSON.stringify(written.problems))
const HOUSE = written.plan as unknown as Record<string, unknown>

let b: Bench
beforeAll(() => {
  b = bench({ 'house.json': HOUSE })
})
afterAll(() => b.close())

const read = (file: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(b.folder, file), 'utf8')))
const LANAI = { plan: 'house.json', room: 'lanai', name: 'Lanai', against: 'living', side: 'south', width: 4, depth: 3.5 }

async function add(out: string, more: Record<string, unknown>) {
  const reply = await b.call('grid_add_room', { ...LANAI, ...more, out })
  expect(reply.isError, reply.text).toBe(false)
  const data = reply.data as { guessed: string[]; couldNotKeep: string[]; drawingProblems: { before: number; after: number } }
  return { reply, data, plan: read(out) }
}
const room = (plan: FloorPlan) => plan.rooms.find((r) => r.id === 'lanai')!
const own = (plan: FloorPlan) => plan.walls.filter((w) => w.id.startsWith('lanai-'))
const area = (plan: FloorPlan) => surveyPlan(plan).byId.get('lanai')!.facts.shape!.area
const net = (plan: FloorPlan) => planAreaFigures(plan).net.area!
const covered = (plan: FloorPlan) => plan.walls.find((w) => room(plan).boundary.includes(w.id) && !w.id.startsWith('lanai-'))!

describe('grid_add_room adds outdoor space', () => {
  it('adds a roofed porch with open edges, apart from the areas inside', async () => {
    const { reply, data, plan } = await add('porch.json', { outdoor: 'porch' })
    expect(room(plan).outdoor).toBe('porch')
    // As its kind usually is, so nothing is written.
    expect(room(plan).roofed).toBeUndefined()
    expect(own(plan).map((w) => [w.virtual, w.thickness, w.height])).toEqual([[true, 0, 0], [true, 0, 0], [true, 0, 0]])
    expect(area(plan)).toBeCloseTo(4 * 3.5, 6)
    expect(net(plan)).toBeCloseTo(net(parseFloorPlan(HOUSE)), 6)
    expect(covered(plan).kind).toBe('exterior')
    expect(plan.columns).toBeUndefined()
    expect(data.drawingProblems.after).toBe(data.drawingProblems.before)
    expect(reply.text).toContain('"Lanai" is outdoor space (porch) with a roof')
    expect(reply.text).toContain('is an outside wall')
    expect(reply.text).not.toContain('is an inside wall')
    expect(data.guessed.join(' ')).toContain('pass roofed')
  })

  it('writes roofed as said, and a railing of the height given', async () => {
    const { reply, plan } = await add('deck.json', { outdoor: 'terrace', roofed: 'yes', edge: 'railing', railing_height: 1, size: 'centre' })
    expect(room(plan)).toMatchObject({ outdoor: 'terrace', roofed: true })
    expect(own(plan).map((w) => [w.railing, w.thickness, w.height])).toEqual([[true, 0.1, 1], [true, 0.1, 1], [true, 0.1, 1]])
    // To centre lines: half a railing off each side, half of it and half the house wall off the depth.
    expect(area(plan)).toBeCloseTo((4 - 0.1) * (3.5 - 0.15 - 0.05), 6)
    expect(reply.text).toContain('a railing 1.00 m high and 0.10 m thick')
  })

  it('stands posts along open edges, none against the house', async () => {
    const { reply, data, plan } = await add('posts.json', { outdoor: 'porch', edge: 'posts' })
    expect(own(plan).every((w) => w.virtual === true)).toBe(true)
    // Across 3.80 m between the corner posts' middles: two bays. Out 3.40 m from the house: two bays.
    const places = plan.columns!.map((c) => c.at)
    expect(places).toHaveLength(5)
    const xs = [...new Set(places.map((p) => p[0]))].sort((a, c) => a - c)
    expect(xs.map((x) => Number((x - xs[0]!).toFixed(2)))).toEqual([0, 1.9, 3.8])
    const face = Math.max(...own(plan).flatMap((w) => [w.start[1], w.end[1]])) - 0.15
    const ys = [...new Set(places.map((p) => p[1]))].sort((a, c) => a - c)
    expect(ys.map((y) => Number((face - y).toFixed(2))).sort()).toEqual([1.7, 3.4])
    expect(plan.columns!.every((c) => c.shape === 'square' && c.width === 0.2)).toBe(true)
    expect([...roomColumns(room(plan), indexPlan(plan))].sort()).toEqual(plan.columns!.map((c) => c.id).sort())
    expect(data.drawingProblems.after).toBe(data.drawingProblems.before)
    expect(reply.text).toContain('5 square posts of 0.20 m')
  })

  it('reads back as rooms text that writes the same outdoor space', async () => {
    const { plan } = await add('back.json', { outdoor: 'porch', edge: 'railing', railing_height: 0.9 })
    const again = compileRoomsText(readRoomsText(plan).text)
    expect(again.problems).toEqual([])
    if (again.plan === null) return
    const walls = again.plan.walls.filter((w) => w.railing === true)
    expect(walls.map((w) => [w.thickness, w.height])).toEqual([[0.1, 0.9], [0.1, 0.9], [0.1, 0.9]])
    expect(again.plan.rooms.find((r) => r.id === 'lanai')!.outdoor).toBe('porch')
  })

  it('leaves an indoor room a walled room with an inside wall between', async () => {
    const { reply, plan } = await add('indoor.json', {})
    expect(room(plan).outdoor).toBeUndefined()
    expect(own(plan).map((w) => [w.virtual, w.thickness, w.height])).toEqual([[undefined, 0.3, 2.7], [undefined, 0.3, 2.7], [undefined, 0.3, 2.7]])
    expect(covered(plan).kind).toBe('interior')
    expect(reply.text).toContain('is an inside wall now.')
  })

  it('keeps the wall between an outdoor space and a room built against it an outside wall', async () => {
    await add('walled.json', { outdoor: 'porch', edge: 'railing', railing_height: 1 })
    const reply = await b.call('grid_add_room', { plan: 'walled.json', room: 'shed', name: 'Shed', against: 'lanai', side: 'south', width: 2, depth: 2, out: 'shed.json' })
    expect(reply.isError, reply.text).toBe(false)
    const plan = read('shed.json')
    const shed = plan.rooms.find((r) => r.id === 'shed')!
    expect(plan.walls.find((w) => shed.boundary.includes(w.id) && !w.id.startsWith('shed-'))!.kind).toBe('exterior')
  })

  it('opens the wall between with opening_width, and keeps the porch in new work with its posts in a plan with phases', async () => {
    const existing = <T>(parts: T): T => (parts as unknown as Record<string, unknown>[]).map((part) => ({ ...part, phase: 'existing' })) as unknown as T
    const phased = { ...HOUSE, walls: existing(HOUSE['walls']), rooms: existing(HOUSE['rooms']) }
    writeFileSync(join(b.folder, 'phased.json'), JSON.stringify(phased))
    const { data, plan } = await add('phased-porch.json', { plan: 'phased.json', outdoor: 'porch', edge: 'posts', opening_width: 2 })
    expect(room(plan)).toMatchObject({ outdoor: 'porch', phase: 'new' })
    expect(own(plan).every((w) => w.phase === 'new')).toBe(true)
    expect(plan.openings.find((o) => o.id === 'pass-lanai')?.phase).toBe('new')
    expect(plan.columns).toHaveLength(5)
    expect(data.couldNotKeep.join(' ')).toContain('a column, which takes no phase')
  })

  it.each([
    [{ roofed: 'yes' }, 'roofed is for outdoor space'],
    [{ edge: 'posts' }, 'edge is for outdoor space'],
    [{ railing_height: 1 }, 'railing_height is for outdoor space'],
    [{ outdoor: 'porch', edge: 'railing' }, 'A railing needs its height'],
    [{ outdoor: 'porch', railing_height: 1 }, 'railing_height goes with edge railing'],
    [{ outdoor: 'porch', door_width: 0.9 }, 'door_width puts a door in the far side'],
  ])('refuses %o and writes nothing', async (more, words) => {
    const reply = await b.call('grid_add_room', { ...LANAI, ...more, out: 'no.json' })
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain(words)
    expect(() => read('no.json')).toThrow()
  })

  it('writes a porch said to have no roof', async () => {
    const { reply, plan } = await add('open.json', { outdoor: 'porch', roofed: 'no' })
    expect(room(plan).roofed).toBe(false)
    expect(reply.text).toContain('with no roof')
  })
})
