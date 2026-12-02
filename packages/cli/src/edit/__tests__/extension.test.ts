/**
 * WRT-108: grid_add_extension builds an extension across a side of the building: the party walls
 * carried out, the old wall knocked through or kept, its own walls and roof, and no new fault.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { surveyPlan } from '../../quantities/survey'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

/** A terrace house 5 m wide between two party walls: kitchen and WC at the back (south), living room at the front. */
function terrace(): Record<string, unknown> {
  const wall = (id: string, start: number[], end: number[], thickness: number, kind: string, more: Record<string, unknown> = {}) => ({ id, start, end, thickness, height: 2.7, kind, ...more })
  return {
    version: '1',
    units: 'm',
    walls: [
      wall('pw-w', [0, 0], [0, 8], 0.2, 'separating', { beyond: 'neighbour' }),
      wall('pw-e', [5, 0], [5, 8], 0.2, 'separating', { beyond: 'neighbour' }),
      wall('rear-a', [0, 0], [3, 0], 0.3, 'exterior'),
      wall('rear-b', [3, 0], [5, 0], 0.3, 'exterior'),
      wall('front', [0, 8], [5, 8], 0.3, 'exterior'),
      wall('mid', [0, 4], [5, 4], 0.1, 'interior'),
      wall('kw', [3, 0], [3, 4], 0.1, 'interior'),
    ],
    rooms: [
      { id: 'kitchen', name: 'Kitchen', use: 'kitchen', boundary: ['rear-a', 'kw', 'mid', 'pw-w'] },
      { id: 'wc', name: 'WC', use: 'wc', boundary: ['rear-b', 'pw-e', 'mid', 'kw'] },
      { id: 'living', name: 'Living room', use: 'living', boundary: ['mid', 'pw-e', 'front', 'pw-w'] },
    ],
    openings: [
      { id: 'back-door', wall: 'rear-a', type: 'door', offset: 1, width: 0.9, height: 2.1, sill: 0 },
      { id: 'wc-window', wall: 'rear-b', type: 'window', offset: 0.6, width: 0.6, height: 0.6, sill: 1.5 },
      { id: 'kitchen-door', wall: 'mid', type: 'door', offset: 1, width: 0.9, height: 2.1, sill: 0 },
      { id: 'wc-door', wall: 'mid', type: 'door', offset: 3.6, width: 0.8, height: 2.1, sill: 0 },
      { id: 'front-door', wall: 'front', type: 'door', offset: 2, width: 0.9, height: 2.1, sill: 0 },
    ],
  }
}

const roofed = (): Record<string, unknown> => ({ ...terrace(), floors: [{ id: 'ground', name: 'Ground floor', level: 0, roof: { shape: 'gable', eaves: 2.7, pitch: 35 } }] })

let b: Bench
beforeAll(() => {
  b = bench({ 'house.json': terrace(), 'roofed.json': roofed() })
})
afterAll(() => b.close())

const read = (file: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(b.folder, file), 'utf8')))
const wallOf = (plan: FloorPlan, id: string) => plan.walls.find((w) => w.id === id)!
const areaOf = (plan: FloorPlan, room: string) => surveyPlan(plan).byId.get(room)!.facts.shape!.area

async function extend(args: Record<string, unknown>) {
  const reply = await b.call('grid_add_extension', { plan: 'house.json', side: 'south', ...args })
  expect(reply.isError, reply.text).toBe(false)
  const data = reply.data as { guessed: string[]; drawingProblems: { before: number; after: number } }
  return { reply, data, plan: read(args['out'] as string) }
}

async function refused(args: Record<string, unknown>): Promise<string> {
  const reply = await b.call('grid_add_extension', { plan: 'house.json', side: 'south', out: 'refused.json', ...args })
  expect(reply.isError, reply.text).toBe(true)
  return reply.text
}

describe('grid_add_extension', () => {
  it('builds a full-width rear extension, the party walls carried out and the old wall knocked through', async () => {
    const { reply, data, plan } = await extend({ depth: 3, use: 'kitchen', out: 'full.json' })
    // The party walls run on to the new end wall's centre line: 3 m out from the old wall's outside face, less half its 0.3 m.
    expect(wallOf(plan, 'pw-w').start).toEqual([0, -3])
    expect(wallOf(plan, 'pw-e').start).toEqual([5, -3])
    expect(wallOf(plan, 'pw-w').kind).toBe('separating')
    const end = wallOf(plan, 'extension-south')
    expect([end.start, end.end, end.thickness, end.kind]).toEqual([[0, -3], [5, -3], 0.3, 'exterior'])
    // Knocked through: dividing lines now, and the openings in them gone.
    expect([wallOf(plan, 'rear-a').virtual, wallOf(plan, 'rear-b').virtual]).toEqual([true, true])
    expect(plan.openings.map((o) => o.id).sort()).toEqual(['front-door', 'kitchen-door', 'wc-door'])
    const room = plan.rooms.find((r) => r.id === 'extension')!
    expect(room.use).toBe('kitchen')
    expect([...room.boundary].sort()).toEqual(['extension-south', 'pw-e', 'pw-w', 'rear-a', 'rear-b'])
    // 4.8 m between the party walls' faces, 2.85 m from the end wall's inside face to the old wall's line.
    expect(areaOf(plan, 'extension')).toBeCloseTo(4.8 * 2.85, 6)
    // Its own roof, over it alone.
    expect(plan.floors?.[0]?.roof).toEqual({ shape: 'flat', eaves: 2.7, over: { rooms: ['extension'] } })
    expect(data.drawingProblems.after).toBeLessThanOrEqual(data.drawingProblems.before)
    expect(reply.text).toContain('carried out to its end wall')
    expect(reply.text).toContain('is knocked through')
    expect(data.guessed.join(' ')).toContain('full width of the side, 5.00 m, between party wall "pw-w" and party wall "pw-e"')
  })

  it('keeps the old wall as an inside wall, its door kept and its window taken out', async () => {
    const { reply, data, plan } = await extend({ depth: 3, old_wall: 'keep', roof: 'mono-pitch', pitch: 15, out: 'kept.json' })
    expect([wallOf(plan, 'rear-a').kind, wallOf(plan, 'rear-a').virtual]).toEqual(['interior', undefined])
    expect(plan.openings.map((o) => o.id)).toContain('back-door')
    expect(plan.floors?.[0]?.roof).toEqual({ shape: 'mono-pitch', eaves: 2.7, pitch: 15, highSide: 'north', over: { rooms: ['extension'] } })
    expect(plan.openings.map((o) => o.id)).not.toContain('wc-window')
    expect(reply.text).toContain('Kept in the old wall, now between the rooms: "back-door".')
    expect(reply.text).toContain('as they would look into the extension: "wc-window"')
    expect(data.drawingProblems.after).toBeLessThanOrEqual(data.drawingProblems.before)
  })

  it('builds part of the width against one party wall, with its own side wall of the thickness given', async () => {
    const { reply, data, plan } = await extend({ depth: 3, width: 3.1, from: 'west', thickness: 0.2, out: 'part.json' })
    const side = wallOf(plan, 'extension-east')
    expect([side.start, side.end, side.thickness]).toEqual([[3, 0], [3, -3.05], 0.2])
    expect(wallOf(plan, 'pw-e').start).toEqual([5, 0])
    expect(wallOf(plan, 'rear-b').virtual).toBeUndefined()
    expect(wallOf(plan, 'rear-a').virtual).toBe(true)
    expect(areaOf(plan, 'extension')).toBeCloseTo((3 - 0.1 - 0.1) * 2.95, 6)
    expect(reply.text).toContain('are 0.20 m thick, as asked')
    expect(data.drawingProblems.after).toBeLessThanOrEqual(data.drawingProblems.before)
  })

  it('cuts the old wall where a narrower extension ends, the rooms naming its pieces', async () => {
    const { data, plan } = await extend({ depth: 2.5, width: 2.5, from: 'west', out: 'cut.json' })
    const kitchen = plan.rooms.find((r) => r.id === 'kitchen')!
    expect(kitchen.boundary.length).toBe(5)
    const pieces = plan.walls.filter((w) => w.id.startsWith('rear-a'))
    expect(pieces.map((w) => w.virtual === true).sort()).toEqual([false, true])
    expect(data.drawingProblems.after).toBeLessThanOrEqual(data.drawingProblems.before)
  })

  it('carries a party wall that rises through floors on the extension\'s floor alone, by a new piece', async () => {
    const two = terrace() as { walls: Record<string, unknown>[]; rooms: Record<string, unknown>[] }
    const upper = (id: string): Record<string, unknown> => ({ ...two.walls.find((w) => w['id'] === id)!, id: `${id}-1`, floor: 'first' })
    const plan2 = {
      ...two,
      floors: [{ id: 'ground', name: 'Ground floor', level: 0 }, { id: 'first', name: 'First floor', level: 1 }],
      walls: [...two.walls.map((w) => (String(w['id']).startsWith('pw-') ? { ...w, through: 'first' } : w)), upper('rear-a'), upper('rear-b'), upper('front')],
      rooms: [...two.rooms, { id: 'bed', name: 'Bedroom', use: 'bedroom', floor: 'first', boundary: ['rear-a-1', 'rear-b-1', 'pw-e', 'front-1', 'pw-w'] }],
    }
    const c = bench({ 'two.json': plan2 })
    try {
      const reply = await c.call('grid_add_extension', { plan: 'two.json', side: 'south', depth: 3, out: 'two-ext.json' })
      expect(reply.isError, reply.text).toBe(false)
      const plan = parseFloorPlan(JSON.parse(readFileSync(join(c.folder, 'two-ext.json'), 'utf8')))
      expect(wallOf(plan, 'pw-w').start).toEqual([0, 0])
      const piece = wallOf(plan, 'pw-w-extension')
      expect([piece.start, piece.end, piece.kind, piece.through]).toEqual([[0, 0], [0, -3], 'separating', undefined])
      expect(plan.floors?.find((f) => f.id === 'ground')?.roof).toEqual({ shape: 'flat', eaves: 2.7, over: { rooms: ['extension'] } })
      expect(reply.text).toContain('rises through floors')
      expect(plan.floors?.find((f) => f.id === 'first')?.overhang).toBe('meant')
      const data = reply.data as { drawingProblems: { before: number; after: number } }
      expect(data.drawingProblems.after).toBeLessThanOrEqual(data.drawingProblems.before)
    } finally {
      c.close()
    }
  })

  it('refuses a width that runs past an end, naming the end and by how much', async () => {
    const text = await refused({ depth: 3, width: 6, from: 'west' })
    expect(text).toContain('Its east end runs 1.00 m past the end of the south side, at party wall "pw-e".')
    expect(text).toContain('The south side is 5.00 m wide')
  })

  it('refuses a sloped roof on a floor whose roof covers all of it, and keeps that roof over the old rooms for a flat one', async () => {
    const text = await refused({ plan: 'roofed.json', depth: 3, roof: 'mono-pitch', pitch: 10 })
    expect(text).toContain('a floor holds one roof')
    const reply = await b.call('grid_add_extension', { plan: 'roofed.json', side: 'south', depth: 3, out: 'roofed-ext.json' })
    expect(reply.isError, reply.text).toBe(false)
    const plan = read('roofed-ext.json')
    expect(plan.floors?.[0]?.roof).toMatchObject({ shape: 'gable', over: { rooms: ['kitchen', 'wc', 'living'] } })
    expect(reply.text).toContain('keeps its roof over the rooms it stood over')
  })

  it('refuses a kept wall with no way through, and a side with no outside wall', async () => {
    expect(await refused({ side: 'east', depth: 3 })).toContain('no straight outside wall facing east')
    const noWay = { ...terrace(), openings: (terrace()['openings'] as { id: string }[]).filter((o) => o.id !== 'back-door') }
    const c = bench({ 'house.json': noWay })
    try {
      const reply = await c.call('grid_add_extension', { plan: 'house.json', side: 'south', depth: 3, old_wall: 'keep', out: 'x.json' })
      expect(reply.isError).toBe(true)
      expect(reply.text).toContain('pass opening_width')
      const opened = await c.call('grid_add_extension', { plan: 'house.json', side: 'south', depth: 3, old_wall: 'keep', opening_width: 2, out: 'y.json' })
      expect(opened.isError, opened.text).toBe(false)
    } finally {
      c.close()
    }
  })
})
