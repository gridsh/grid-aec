import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { curveFault, planAreaFigures, validatePlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { surveyPlan } from '../../quantities/survey'

/**
 * CMD-135: rooms with a curved side split radially, and a room built along a curve. A round
 * drum hall; a band, a quarter of a ring, round a quarter-round core; a quarter-round wedge
 * closed by two radial walls, a window in its curve.
 */

type Tuple = [number, number]
const wall = (id: string, start: Tuple, end: Tuple, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ id, start, end, thickness: 0.2, height: 3, kind: 'exterior', ...extra })

const drum = {
  version: '1',
  units: 'm',
  walls: [wall('drum', [5, 0], [5, 0], { arc: { centre: [0, 0], sweep: 360 } })],
  rooms: [{ id: 'hall', name: 'Hall', boundary: ['drum'], use: 'circulation' }],
  openings: [{ id: 'entry', wall: 'drum', type: 'door', offset: 1, width: 1.2, sill: 0, height: 2.4 }],
}

const band = {
  version: '1',
  units: 'm',
  walls: [
    wall('w-s', [6, 0], [10, 0]),
    wall('outer', [10, 0], [0, 10], { arc: { centre: [0, 0], sweep: 90 } }),
    wall('w-n', [0, 10], [0, 6]),
    wall('inner', [0, 6], [6, 0], { arc: { centre: [0, 0], sweep: -90 }, kind: 'interior' }),
    wall('c-s', [0, 0], [6, 0]),
    wall('c-w', [0, 6], [0, 0]),
  ],
  rooms: [
    { id: 'band', name: 'Gallery', boundary: ['w-s', 'outer', 'w-n', 'inner'], use: 'office' },
    { id: 'core', name: 'Core', boundary: ['c-s', 'inner', 'c-w'], use: 'circulation' },
  ],
  openings: [{ id: 'glass', wall: 'outer', type: 'window', offset: 2, width: 1.5, sill: 0.9, height: 1.5 }],
}

const quarter = {
  version: '1',
  units: 'm',
  walls: [
    wall('r1', [0, 0], [5, 0]),
    wall('curve', [5, 0], [0, 5], { arc: { centre: [0, 0], sweep: 90 } }),
    wall('r2', [0, 5], [0, 0]),
  ],
  rooms: [{ id: 'wedge', name: 'Wedge', boundary: ['r1', 'curve', 'r2'], use: 'office' }],
  openings: [{ id: 'win', wall: 'curve', type: 'window', offset: 3, width: 1.2, sill: 0.9, height: 1.2 }],
}

let b: Bench
beforeAll(() => {
  b = bench({ 'drum.json': drum, 'band.json': band, 'quarter.json': quarter })
})
afterAll(() => b.close())

const written = (file: string): FloorPlan => parseFloorPlan(JSON.parse(readFileSync(join(b.folder, file), 'utf8')))
const area = (p: FloorPlan, id: string): number => surveyPlan(p).byId.get(id)!.facts.shape!.area
const drawn = (p: FloorPlan): void => {
  for (const w of p.walls) expect(curveFault(w), w.id).toBeNull()
  const faults = validatePlan(p).issues.filter((issue) => issue.severity === 'error')
  expect(faults.map((issue) => issue.code)).toEqual([])
}

describe('a room split radially along its curved side (CMD-135)', () => {
  it('splits the round hall across its middle, the drum cut in two halves', async () => {
    const reply = await b.call('grid_split_room', { plan: 'drum.json', room: 'hall', at: 10, new_room: 'store', new_name: 'Store', door_width: 0.9, out: 'halves.json' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('from 10.00 m along curved wall "drum" from its start, toward its centre, to wall "drum"')
    const after = written('halves.json')
    drawn(after)
    const curves = after.walls.filter((w) => w.arc !== undefined)
    expect(curves).toHaveLength(2)
    for (const c of curves) expect(Math.abs(c.arc!.sweep)).toBeCloseTo(180, 4)
    const whole = area(parseFloorPlan(drum), 'hall')
    expect(area(after, 'hall')).toBeCloseTo(area(after, 'store'), 1)
    expect(area(after, 'hall') + area(after, 'store')).toBeCloseTo(whole - 9.8 * 0.1, 0)
    // The entry, 1 m from the drum's start, is in the half the new room takes, on its own piece.
    const entry = after.openings.find((o) => o.id === 'entry')!
    const store = after.rooms.find((r) => r.id === 'store')!
    expect(store.boundary).toContain(entry.wall)
  })

  it('splits the band toward its centre, cutting the inner curve and giving the core its pieces', async () => {
    const reply = await b.call('grid_split_room', { plan: 'band.json', room: 'band', curve: 'outer', at: 5, new_room: 'band-2', new_name: 'Gallery 2', out: 'band-split.json' })
    expect(reply.isError, reply.text).toBe(false)
    const after = written('band-split.json')
    drawn(after)
    const before = parseFloorPlan(band)
    expect(area(after, 'core')).toBeCloseTo(area(before, 'core'), 2)
    expect(area(after, 'band') + area(after, 'band-2')).toBeCloseTo(area(before, 'band') - 3.8 * 0.1, 1)
    // The new room takes the stretch from the outer curve's start, 5 of its 15.71 m.
    expect(area(after, 'band-2')).toBeCloseTo((0.5 / 2) * (9.9 * 9.9 - 6.1 * 6.1) - 0.05 * 3.8 - 0.1 * 3.8, 0)
    const core = after.rooms.find((r) => r.id === 'core')!
    expect(core.boundary.filter((id) => after.walls.find((w) => w.id === id)!.arc !== undefined)).toHaveLength(2)
    // The window, 2 to 3.5 m along the outer curve, stays in the part from its start.
    const glass = after.openings.find((o) => o.id === 'glass')!
    expect(after.rooms.find((r) => r.id === 'band-2')!.boundary).toContain(glass.wall)
    expect(glass.offset).toBe(2)
  })

  it('splits the wedge from its curve to the corner at its centre, measured from the curve\'s end', async () => {
    const reply = await b.call('grid_split_room', { plan: 'quarter.json', room: 'wedge', at: -3, new_room: 'nook', new_name: 'Nook', door_width: 0, out: 'wedge-split.json' })
    expect(reply.isError, reply.text).toBe(false)
    const after = written('wedge-split.json')
    drawn(after)
    const nook = after.rooms.find((r) => r.id === 'nook')!
    const wedge = after.rooms.find((r) => r.id === 'wedge')!
    expect(nook.boundary).toHaveLength(3)
    expect(nook.boundary).toContain('r2')
    expect(wedge.boundary).toContain('r1')
    expect(area(after, 'nook')).toBeCloseTo((3 / 7.854) * area(parseFloorPlan(quarter), 'wedge'), 0)
  })

  it('refuses in words: a new wall in a window, both ways at once, a place off the curve', async () => {
    const window = await b.call('grid_split_room', { plan: 'quarter.json', room: 'wedge', at: 3.5, new_room: 'x', new_name: 'X', out: 'refused.json' })
    expect(window.isError).toBe(true)
    expect(window.text).toContain('The new wall would land in "win" on wall "curve"')
    const both = await b.call('grid_split_room', { plan: 'quarter.json', room: 'wedge', at: 3, side: 'east', new_room: 'x', new_name: 'X', out: 'refused.json' })
    expect(both.isError).toBe(true)
    expect(both.text).toContain('side is for a room built against a straight side')
    const off = await b.call('grid_split_room', { plan: 'quarter.json', room: 'wedge', at: 9, new_room: 'x', new_name: 'X', out: 'refused.json' })
    expect(off.isError).toBe(true)
    expect(off.text).toContain('at must lie along curved wall "curve"')
  })
})

describe('a room built along a curve (CMD-135)', () => {
  it('builds a room 3 m deep along part of the wedge\'s curve, its window taken out of the stretch it covers', async () => {
    const refused = await b.call('grid_add_room', { plan: 'quarter.json', room: 'arcade', name: 'Arcade', against: 'wedge', curve: 'curve', at: 2, width: 3, depth: 3, out: 'refused.json' })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('"win" lie in the stretch of curve the new room covers')
    const reply = await b.call('grid_add_room', { plan: 'quarter.json', room: 'arcade', name: 'Arcade', against: 'wedge', curve: 'curve', at: 2, width: 3, depth: 3, in_the_way: 'remove', opening_width: 1.5, door_width: 1, out: 'arcade.json' })
    expect(reply.isError, reply.text).toBe(false)
    expect(reply.text).toContain('New room "Arcade", 3.00 m deep inside, along 3.00 m of curved wall "curve", away from its centre')
    const after = written('arcade.json')
    drawn(after)
    const arcade = after.rooms.find((r) => r.id === 'arcade')!
    expect(arcade.boundary).toHaveLength(4)
    const outer = after.walls.find((w) => w.id === 'arcade-curve')!
    expect(outer.arc!.centre).toEqual([0, 0])
    expect(Math.hypot(outer.start[0], outer.start[1])).toBeCloseTo(8.2, 3)
    // Between radii 5.1 and 8.1 over 0.6 rad, less the two side walls' half thickness inside.
    expect(area(after, 'arcade')).toBeCloseTo(0.3 * (8.1 * 8.1 - 5.1 * 5.1) - 2 * 0.1 * 3, 0)
    expect(area(after, 'wedge')).toBeCloseTo(area(parseFloorPlan(quarter), 'wedge'), 2)
    // The curve is cut in three; the middle piece, between the rooms, is inside now, an opening centred in it.
    expect(after.openings.some((o) => o.id === 'win')).toBe(false)
    const pass = after.openings.find((o) => o.type === 'opening')!
    const between = after.walls.find((w) => w.id === pass.wall)!
    expect(between.kind).toBe('interior')
    expect(arcade.boundary).toContain(between.id)
    expect(pass.offset).toBeCloseTo(1.5 - 0.75, 3)
    expect(after.rooms.find((r) => r.id === 'wedge')!.boundary.filter((id) => after.walls.find((w) => w.id === id)!.arc !== undefined)).toHaveLength(3)
    expect(after.openings.some((o) => o.wall === 'arcade-curve' && o.type === 'door')).toBe(true)
  })

  it('builds outdoor space along the wedge\'s curve, open or railed, outside the gross internal area (CMD-136)', async () => {
    const open = await b.call('grid_add_room', { plan: 'quarter.json', room: 'deck', name: 'Deck', against: 'wedge', curve: 'curve', at: 2, width: 3, depth: 2, in_the_way: 'remove', outdoor: 'terrace', out: 'deck.json' })
    expect(open.isError, open.text).toBe(false)
    expect(open.text).toContain('"Deck" is outdoor space (terrace) with no roof')
    const after = written('deck.json')
    drawn(after)
    const deck = after.rooms.find((r) => r.id === 'deck')!
    expect(deck.outdoor).toBe('terrace')
    const outer = after.walls.find((w) => w.id === 'deck-curve')!
    expect(outer.virtual).toBe(true)
    expect(outer.arc!.centre).toEqual([0, 0])
    expect(Math.hypot(outer.start[0], outer.start[1])).toBeCloseTo(7.1, 3)
    const between = after.walls.find((w) => deck.boundary.includes(w.id) && w.arc !== undefined && w.id !== 'deck-curve')!
    expect(between.kind).toBe('exterior')
    const gross = (p: FloorPlan): number => planAreaFigures(p).grossInternal.area ?? 0
    expect(gross(after)).toBeCloseTo(gross(parseFloorPlan(quarter)), 1)

    const railed = await b.call('grid_add_room', { plan: 'quarter.json', room: 'deck', name: 'Deck', against: 'wedge', curve: 'curve', at: 2, width: 3, depth: 2, in_the_way: 'remove', outdoor: 'balcony', roofed: 'yes', edge: 'railing', railing_height: 1.1, out: 'railed.json' })
    expect(railed.isError, railed.text).toBe(false)
    const rail = written('railed.json')
    drawn(rail)
    expect(rail.walls.find((w) => w.id === 'deck-curve')).toMatchObject({ railing: true, height: 1.1 })
    expect(rail.rooms.find((r) => r.id === 'deck')).toMatchObject({ outdoor: 'balcony', roofed: true })
  })

  it('stands posts along the far curve and radial sides of outdoor space on a curve (CMD-140)', async () => {
    const base = { plan: 'quarter.json', room: 'deck', name: 'Deck', against: 'wedge', curve: 'curve', depth: 2, in_the_way: 'remove', outdoor: 'terrace', edge: 'posts', out: 'posts.json' }
    const reply = await b.call('grid_add_room', { ...base, at: 2, width: 5, depth: 4 })
    expect(reply.isError, reply.text).toBe(false)
    const after = written('posts.json')
    drawn(after)
    const posts = (after.columns ?? []).filter((c) => c.id.startsWith('deck-post-'))
    expect(posts).toHaveLength(6)
    const radius = (c: { at: readonly number[] }): number => Math.hypot(c.at[0]!, c.at[1]!)
    // The far curve is at 9.1 m: its posts stand half a post inside it, a pair at its corners no farther apart than the spacing.
    const far = posts.filter((c) => Math.abs(radius(c) - 9) < 1e-3)
    expect(far).toHaveLength(4)
    for (let i = 1; i < far.length; i++) {
      const a = far[i - 1]!.at, c = far[i]!.at
      expect(Math.hypot(a[0]! - c[0]!, a[1]! - c[1]!)).toBeLessThanOrEqual(3.01)
    }
    // None against the host wall (radius 5 plus half its thickness).
    expect(posts.every((c) => radius(c) > 5.1)).toBe(true)
    expect(after.walls.find((w) => w.id === 'deck-curve')!.virtual).toBe(true)

    const short = await b.call('grid_add_room', { ...base, at: 2, width: 0.5, depth: 2 })
    expect(short.isError, short.text).toBe(false)
    expect((written('posts.json').columns ?? []).filter((c) => c.id.startsWith('deck-post-')).length).toBeGreaterThanOrEqual(2)
  })

  it('still refuses what is unsafe along a curve: a far door, railing without a height', async () => {
    const base = { plan: 'quarter.json', room: 'deck', name: 'Deck', against: 'wedge', curve: 'curve', at: 2, width: 3, depth: 2, in_the_way: 'remove', outdoor: 'terrace', out: 'refused.json' }
    const door = await b.call('grid_add_room', { ...base, door_width: 1 })
    expect(door.isError).toBe(true)
    expect(door.text).toContain('door_width puts a door in the far side')
    const rail = await b.call('grid_add_room', { ...base, edge: 'railing' })
    expect(rail.isError).toBe(true)
  })

  it('refuses a room on a side of the curve another room takes', async () => {
    const reply = await b.call('grid_add_room', { plan: 'band.json', room: 'ring', name: 'Ring', against: 'band', curve: 'inner', depth: 1.5, out: 'ring.json' })
    // The core is on the inner curve's other side already.
    expect(reply.isError).toBe(true)
    expect(reply.text).toContain('"Core" is already on the other side of curved wall "inner"')
  })

  it('refuses a split or a new room given neither the straight way nor the curved way', async () => {
    const split = await b.call('grid_split_room', { plan: 'quarter.json', room: 'wedge', new_room: 'x', new_name: 'X', out: 'refused.json' })
    expect(split.isError).toBe(true)
    expect(split.text).toContain('give one of the two ways, whole')
    const add = await b.call('grid_add_room', { plan: 'quarter.json', room: 'x', name: 'X', against: 'wedge', depth: 3, out: 'refused.json' })
    expect(add.isError).toBe(true)
    expect(add.text).toContain('give one of the two ways, whole')
  })

  it('refuses a room deeper than the curve\'s centre, and side with curve', async () => {
    const drumReply = await b.call('grid_add_room', { plan: 'quarter.json', room: 'x', name: 'X', against: 'wedge', curve: 'curve', side: 'north', depth: 3, out: 'refused.json' })
    expect(drumReply.isError).toBe(true)
    expect(drumReply.text).toContain('side is for a room built against a straight side')
    const straight = await b.call('grid_add_room', { plan: 'quarter.json', room: 'x', name: 'X', against: 'wedge', curve: 'r1', depth: 3, out: 'refused.json' })
    expect(straight.isError).toBe(true)
    expect(straight.text).toContain('Wall "r1" of "Wedge" is straight')
  })
})
