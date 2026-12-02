/**
 * SHT-61: a dividing line that carries a wall above a stated height. A nave and its aisle meet
 * on an arcade, a dividing line open below; over the arches a clerestory wall rises to the nave's
 * ceiling. The section cuts that wall and the 3D view raises it; the line stays a line on the floor.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, WallSchema } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { carriedWall } from '../carriedWall'
import { planSection, type SectionLine } from '../section'
import { buildScene } from '../scene3d'

type Above = { from: number; to?: number; thickness?: number }

/** A nave 20 x 10 m and an aisle 20 x 4 m to its north, between them an arcade at y = 10. */
function basilica(above: Above | undefined, rooms: { nave?: number; aisle?: number } = { nave: 14, aisle: 7 }): FloorPlan {
  const solid = (id: string, start: [number, number], end: [number, number], height: number) => ({ id, start, end, thickness: 0.6, height, kind: 'exterior' })
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [
      solid('s', [0, 0], [20, 0], 14),
      solid('e1', [20, 0], [20, 10], 14),
      { id: 'arcade', start: [20, 10], end: [0, 10], kind: 'partition', virtual: true, ...(above === undefined ? {} : { above }) },
      solid('w1', [0, 10], [0, 0], 14),
      solid('e2', [20, 10], [20, 14], 7),
      solid('n', [20, 14], [0, 14], 7),
      solid('w2', [0, 14], [0, 10], 7),
    ],
    rooms: [
      { id: 'nave', name: 'Nave', boundary: ['s', 'e1', 'arcade', 'w1'], ...(rooms.nave === undefined ? {} : { height: rooms.nave }) },
      { id: 'aisle', name: 'Aisle', boundary: ['arcade', 'e2', 'n', 'w2'], ...(rooms.aisle === undefined ? {} : { height: rooms.aisle }) },
    ],
    openings: [],
  })
}

const wallOf = (plan: FloorPlan, id: string) => plan.walls.find((w) => w.id === id)!

const span = (rings: readonly (readonly { x: number; y: number }[])[]) => {
  const xs = rings.flat().map((p) => p.x)
  const ys = rings.flat().map((p) => p.y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

// Across the nave and the aisle at x = 10, from south to north, looking west: the arcade is 12 m along.
const ACROSS: SectionLine = { from: { x: 10, y: -2 }, to: { x: 10, y: 16 }, toward: 'left' }

describe('the plan file states the wall a dividing line carries', () => {
  const line = { id: 'v', start: [0, 0], end: [5, 0], virtual: true }

  it('reads `above` on a dividing line and keeps it as stated', () => {
    const read = WallSchema.parse({ ...line, above: { from: 6, to: 14, thickness: 0.6 } })
    expect(read.above).toEqual({ from: 6, to: 14, thickness: 0.6 })
    expect(WallSchema.parse(line).above).toBeUndefined()
  })

  it('refuses it on a solid wall, and a top that is not above its foot', () => {
    const solid = WallSchema.safeParse({ ...line, virtual: false, thickness: 0.2, height: 3, above: { from: 2 } })
    expect(solid.success).toBe(false)
    expect(solid.error!.issues.map((i) => i.path.join('.'))).toEqual(['above'])
    const low = WallSchema.safeParse({ ...line, above: { from: 6, to: 6 } })
    expect(low.error!.issues.map((i) => i.path.join('.'))).toEqual(['above.to'])
    expect(WallSchema.safeParse({ ...line, above: { from: 0 } }).success).toBe(false)
  })
})

describe('the carried wall', () => {
  it('is a solid wall on the line, from its stated foot to its stated top, as thick as stated', () => {
    const carried = carriedWall(basilica({ from: 6, to: 13, thickness: 0.8 }), wallOf(basilica({ from: 6, to: 13, thickness: 0.8 }), 'arcade'))!
    expect(carried.from).toBe(6)
    expect(carried.top).toBe(13)
    expect(carried.wall.thickness).toBe(0.8)
    expect(carried.wall.height).toBe(13)
    expect(carried.wall.virtual).toBeUndefined()
    expect(carried.wall.above).toBeUndefined()
  })

  it('rises, stating no top, to the highest room either side; else the floor; and takes a solid wall\'s thickness', () => {
    const plan = basilica({ from: 6 })
    const carried = carriedWall(plan, wallOf(plan, 'arcade'))!
    expect(carried.top).toBe(14)
    expect(carried.wall.thickness).toBe(0.2)
    const unstated = basilica({ from: 2 }, {})
    expect(carriedWall(unstated, wallOf(unstated, 'arcade'))!.top).toBe(2.7)
    const storey = parseFloorPlan({ ...unstated, floors: [{ id: 'ground', name: 'Ground', level: 0, height: 9 }] })
    expect(carriedWall(storey, wallOf(storey, 'arcade'))!.top).toBe(9)
  })

  it('is none for a line that carries nothing, or whose top is not above its foot', () => {
    const plain = basilica(undefined)
    expect(carriedWall(plain, wallOf(plain, 'arcade'))).toBeNull()
    const over = basilica({ from: 15 })
    expect(carriedWall(over, wallOf(over, 'arcade'))).toBeNull()
  })
})

describe('a section across the arcade', () => {
  const section = planSection(basilica({ from: 6, thickness: 0.6 }), ACROSS)
  const plain = planSection(basilica(undefined), ACROSS)

  it('cuts the clerestory wall from the arches up to the nave\'s ceiling, and nothing under it', () => {
    const cut = section.parts.filter((p) => p.kind === 'wall' && p.id === 'arcade')
    expect(cut).toHaveLength(1)
    const wall = span(cut[0]!.rings)
    expect(wall.x0).toBeCloseTo(12 - 0.3, 6)
    expect(wall.x1).toBeCloseTo(12 + 0.3, 6)
    expect(wall.y0).toBeCloseTo(6, 6)
    expect(wall.y1).toBeCloseTo(14, 6)
  })

  it('sees its face beyond the cut, from the arches up', () => {
    const seen = section.beyond.filter((f) => f.kind === 'wall' && f.id === 'arcade')
    expect(seen.length).toBeGreaterThan(0)
    const ys = seen.flatMap((f) => [...f.pieces.flatMap((p) => p.outline), ...(f.edge ?? [])].map((p) => p.y))
    expect(Math.min(...ys)).toBeCloseTo(6, 6)
    expect(Math.max(...ys)).toBeCloseTo(14, 6)
  })

  it('draws a line carrying nothing as before: no wall on it', () => {
    expect(plain.parts.some((p) => p.id === 'arcade')).toBe(false)
    expect(plain.beyond.some((f) => f.id === 'arcade')).toBe(false)
  })
})

describe('the 3D scene', () => {
  const scene = buildScene(basilica({ from: 6, thickness: 0.6 }))
  const plain = buildScene(basilica(undefined))

  it('raises the carried wall from the arches to its top, and keeps the line on the floor', () => {
    const wall = scene.walls.find((w) => w.id === 'arcade')!
    const ys = wall.elevation.outline.map((p) => p.y)
    expect(Math.min(...ys)).toBeCloseTo(6, 6)
    expect(Math.max(...ys)).toBeCloseTo(14, 6)
    expect(wall.elevation.thickness).toBe(0.6)
    expect(wall.elevation.length).toBeCloseTo(20, 6)
    expect(scene.dividers.map((d) => d.wallId)).toContain('arcade')
  })

  it('gives the wall a new revision when its foot moves, and none for a line carrying nothing', () => {
    const lower = buildScene(basilica({ from: 5, thickness: 0.6 })).walls.find((w) => w.id === 'arcade')!
    expect(lower.revision).not.toBe(scene.walls.find((w) => w.id === 'arcade')!.revision)
    expect(plain.walls.some((w) => w.id === 'arcade')).toBe(false)
    expect(plain.dividers.map((d) => d.wallId)).toContain('arcade')
  })

  it('lifts a curved line\'s pieces from the arches too', () => {
    const plan = basilica({ from: 6, thickness: 0.6 })
    const curved = parseFloorPlan({ ...plan, walls: plan.walls.map((w) => (w.id === 'arcade' ? { ...w, arc: { centre: [10, 0], sweep: 90 } } : w)) })
    const wall = carriedWall(curved, wallOf(curved, 'arcade'))
    expect(wall).not.toBeNull()
    const pieces = buildScene(curved).walls.find((w) => w.id === 'arcade')?.pieces ?? []
    expect(pieces.length).toBeGreaterThan(0)
    for (const piece of pieces) expect(Math.min(...piece.elevation.outline.map((p) => p.y))).toBeCloseTo(6, 6)
  })
})
