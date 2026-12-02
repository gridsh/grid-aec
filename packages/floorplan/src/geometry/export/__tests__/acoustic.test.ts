/**
 * VEW-125: an OBJ grouped by surface class for acoustic and render tools. Before, the OBJ named its
 * objects by part with no class, a raised floor's edge was part of its floor and seats were loose
 * items, so nothing could go straight into an acoustic program.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Item } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { buildScene } from '../../scene3d'
import { SURFACE_CLASSES, seatingBlocks } from '../acoustic'

const ids = { projectId: 'p', projectName: 'Hall', now: new Date(0) }

const seat = (id: string, x: number, y: number): Item => ({ id, kind: 'seat', at: [x, y], size: [0.5, 0.6], height: 0.9 }) as Item

/** A row of `n` seats side by side from `x`, touching, at `y`. */
const row = (prefix: string, x: number, y: number, n: number): Item[] => Array.from({ length: n }, (_, i) => seat(`${prefix}-${i + 1}`, x + i * 0.5, y))

/**
 * A small hall: stalls at the floor's level with two blocks of two rows each, parted by a 1.2 m
 * aisle, and a tier at the back raised 0.4 m with one row. Oak on the stalls' floor, plaster walls,
 * an acoustic ceiling, a sofa in the foyer corner.
 */
function hall(): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [
      { id: 'w1', start: [0, 0], end: [12, 0], thickness: 0.3, height: 6, kind: 'exterior', wallType: 'concrete' },
      { id: 'w2', start: [12, 0], end: [12, 10], thickness: 0.3, height: 6, kind: 'exterior', wallType: 'concrete' },
      { id: 'w3', start: [12, 10], end: [0, 10], thickness: 0.3, height: 6, kind: 'exterior', wallType: 'concrete' },
      { id: 'w4', start: [0, 10], end: [0, 0], thickness: 0.3, height: 6, kind: 'exterior', wallType: 'concrete' },
      { id: 'w5', start: [0, 7], end: [12, 7], thickness: 0.1, height: 6, kind: 'partition' }
    ],
    rooms: [
      { id: 'stalls', name: 'Stalls', boundary: ['w1', 'w2', 'w5', 'w4'], finishes: { floor: 'Oak boards', walls: 'Plaster', ceiling: 'Acoustic panel' } },
      { id: 'tier', name: 'Tier', boundary: ['w5', 'w2', 'w3', 'w4'], floorOffset: 0.4, finishes: { floor: 'Carpet' } }
    ],
    openings: [{ id: 'd1', wall: 'w1', type: 'door', offset: 1, width: 0.9, sill: 0, height: 2.1, hinge: 'start', swing: 'left' }],
    items: [
      ...row('a-1', 2, 3, 4),
      ...row('a-2', 2, 3.9, 4),
      // 2 + 4 × 0.5 = 4 is where block a ends: 1.2 m of aisle, then block b.
      ...row('b-1', 5.45, 3, 4),
      ...row('b-2', 5.45, 3.9, 4),
      ...row('t-1', 2, 8.5, 6),
      { id: 'sofa', kind: 'sofa', at: [10, 1.5], size: [2, 0.9], height: 0.85 }
    ],
    types: { walls: [{ id: 'concrete', name: 'Concrete', material: 'Grey concrete' }] }
  } as FloorPlan
}

/** Each object's name, group and material, in the file's order. */
function objects(text: string): { name: string; group: string; material: string; faces: number }[] {
  const out: { name: string; group: string; material: string; faces: number }[] = []
  for (const line of text.split('\n')) {
    if (line.startsWith('o ')) out.push({ name: line.slice(2), group: '', material: '', faces: 0 })
    else if (line.startsWith('g ')) out.at(-1)!.group = line.slice(2)
    else if (line.startsWith('usemtl ')) out.at(-1)!.material = line.slice(7)
    else if (line.startsWith('f ')) out.at(-1)!.faces++
  }
  return out
}

describe('an OBJ grouped by surface class (profile acoustic)', () => {
  const made = exportPlan(hall(), 'obj', { ...ids, profile: 'acoustic' })
  const obj = made.data as string
  const all = objects(obj)

  it('gives every object its class as its group, class by class in a fixed order', () => {
    expect(all.length).toBeGreaterThan(0)
    for (const o of all) expect(SURFACE_CLASSES as readonly string[]).toContain(o.group)
    const order = all.map((o) => SURFACE_CLASSES.indexOf(o.group as (typeof SURFACE_CLASSES)[number]))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(obj).toMatch(/^# grid-profile acoustic seats=blocks$/m)
    const counts = /^# grid-classes (.*)$/m.exec(obj)![1]!
    for (const cls of SURFACE_CLASSES) expect(counts).toContain(`${cls}=${all.filter((o) => o.group === cls).length}`)
  })

  it('writes a raised room\'s floor as its top, and its edge as risers, both in its floor finish', () => {
    expect(all.find((o) => o.name === 'floor_tier')).toMatchObject({ group: 'floor', material: 'finish_Carpet' })
    expect(all.find((o) => o.name === 'riser_tier')).toMatchObject({ group: 'riser', material: 'finish_Carpet' })
    expect(all.find((o) => o.name === 'floor_stalls')).toMatchObject({ group: 'floor', material: 'finish_Oak_boards' })
    // The stalls stand on the storey's floor: no riser.
    expect(all.some((o) => o.name === 'riser_stalls')).toBe(false)
  })

  it('takes every material from the plan\'s types and finishes, and the materials file holds each one', () => {
    expect(all.find((o) => o.name === 'wall_w1')).toMatchObject({ group: 'wall', material: 'walltype_concrete' })
    expect(all.filter((o) => o.name.startsWith('lining_stalls')).map((o) => [o.group, o.material])).toContainEqual(['wall', 'finish_Plaster'])
    expect(all.find((o) => o.name === 'ceiling_stalls')).toMatchObject({ group: 'ceiling', material: 'finish_Acoustic_panel' })
    expect(all.find((o) => o.name === 'item_sofa')).toMatchObject({ group: 'furniture', material: 'item' })
    expect(all.filter((o) => o.group === 'opening').length).toBeGreaterThan(0)
    expect(all.filter((o) => o.group === 'structure').map((o) => o.name)).toContain('slab_ground')
    const defined = new Set(made.materials!.split('\n').filter((l) => l.startsWith('newmtl ')).map((l) => l.slice(7)))
    for (const o of all) expect(defined.has(o.material), o.material).toBe(true)
  })

  it('writes each seat as its own blocks in seating, by default', () => {
    const seats = all.filter((o) => o.group === 'seating')
    expect(seats).toHaveLength(8 * 2 + 6)
    for (const s of seats) expect(s.material).toBe('seating')
  })

  it('leaves the plain OBJ as it was', () => {
    const plain = exportPlan(hall(), 'obj', ids)
    expect(plain.data).toBe(exportPlan(hall(), 'obj', { ...ids, profile: 'parts' }).data)
    expect(plain.data as string).not.toMatch(/^g /m)
    expect(plain.materials).not.toContain('newmtl seating')
  })
})

describe('seats as one volume per block (seats volumes)', () => {
  const obj = exportPlan(hall(), 'obj', { ...ids, profile: 'acoustic', seats: 'volumes' }).data as string
  const seating = objects(obj).filter((o) => o.group === 'seating')

  it('parts the blocks at the aisle and at the tier\'s step, and keeps each seat in one', () => {
    const blocks = seatingBlocks(buildScene(hall()).items ?? [])
    expect(blocks.map((b) => b.seats.length)).toEqual([8, 8, 6])
    expect(blocks.map((b) => b.seats[0])).toEqual(['a-1-1', 'b-1-1', 't-1-1'])
    // The tier's seats stand on its raised floor.
    expect(blocks[2]!.bottom).toBeCloseTo(0.4, 9)
    expect(blocks[2]!.top).toBeCloseTo(1.3, 9)
    // Block a's volume covers its two rows: 2 m along, from the first row's front to the second's back.
    const xs = blocks[0]!.outline.map((p) => p.x)
    const ys = blocks[0]!.outline.map((p) => p.y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(2, 9)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(0.9 + 0.6, 9)
  })

  it('writes one closed volume per block, named by its first seat, and says how many seats it holds', () => {
    expect(seating.map((o) => o.name)).toEqual(['seating_a-1-1', 'seating_b-1-1', 'seating_t-1-1'])
    expect(obj).toMatch(/^# grid-profile acoustic seats=volumes$/m)
    expect(obj).toMatch(/^# grid-seating-block seats=8 first="a-1-1"\no seating_a-1-1\ng seating\nusemtl seating$/m)
    // A box: two triangles on each of its six faces.
    for (const s of seating) expect(s.faces).toBe(12)
  })

  it('joins seats nearer than the gap even across rows, and parts seats at two levels', () => {
    const scene = buildScene({ ...hall(), items: [seat('x', 2, 3), seat('y', 2, 3.9)] } as FloorPlan)
    expect(seatingBlocks(scene.items ?? []).map((b) => b.seats)).toEqual([['x', 'y']])
    const split = buildScene({ ...hall(), items: [seat('x', 2, 6.5), seat('y', 2, 7.4)] } as FloorPlan)
    expect(seatingBlocks(split.items ?? []).map((b) => b.seats)).toEqual([['x'], ['y']])
  })
})
