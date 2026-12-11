/**
 * MSG-48: the claims `docs/3d-files.md` makes about plan coordinates, an item's place and turn and
 * a door's hinge and swing, held to a GLB read back.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Item } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { parseGlb, readPlacedMeshes, samplePlan, type Glb } from './glb-reader'

const ids = { projectId: 'p', projectName: 'Coordinates', now: new Date(0) }
const glbOf = (plan: FloorPlan): Glb => parseGlb(exportPlan(plan, 'glb', ids).data as Uint8Array)

const range = (values: number[]): readonly [number, number] => [Math.min(...values), Math.max(...values)]
const bounds = (points: readonly { x: number; y: number; z: number }[]) => ({
  x: range(points.map((p) => p.x)),
  y: range(points.map((p) => p.y)),
  z: range(points.map((p) => p.z)),
})

describe('MSG-48: an item in a GLB', () => {
  const read = (turn: number) => {
    const item: Item = { id: 's', kind: 'sofa', at: [2, 1.5], size: [1.8, 0.9], height: 0.85, turn }
    // MOD-4: an item is written in its own frame and placed by its node, so it is read through the node.
    return readPlacedMeshes(glbOf({ ...samplePlan(), items: [item] })).find((m) => m.name === 'item_s')!.points
  }
  // The sofa's backrest is its tall part, at its back.
  const back = (points: ReturnType<typeof read>) => {
    const tall = points.filter((p) => p.y > 0.5)
    return { x: tall.reduce((s, p) => s + p.x, 0) / tall.length, y: tall.reduce((s, p) => s - p.z, 0) / tall.length }
  }

  it('is written where the plan puts it: x stays x, the plan\'s y is -z, its middle at `at`', () => {
    const b = bounds(read(0))
    expect((b.x[0] + b.x[1]) / 2).toBeCloseTo(2, 5)
    expect(-(b.z[0] + b.z[1]) / 2).toBeCloseTo(1.5, 5)
    expect(b.y[1]).toBeCloseTo(0.85, 5)
  })

  it('has its width along x at turn 0 and along y at turn 90, its front toward +y then -x', () => {
    const b0 = bounds(read(0))
    expect(b0.x[1] - b0.x[0]).toBeCloseTo(1.8, 5)
    expect(b0.z[1] - b0.z[0]).toBeCloseTo(0.9, 5)
    const b90 = bounds(read(90))
    expect(b90.x[1] - b90.x[0]).toBeCloseTo(0.9, 5)
    expect(b90.z[1] - b90.z[0]).toBeCloseTo(1.8, 5)
    expect(back(read(0)).y).toBeLessThan(1.5 - 0.01)
    expect(back(read(90)).x).toBeGreaterThan(2 + 0.01)
  })
})

describe('MSG-48: a door\'s hinge and swing in a GLB', () => {
  // o1 is on w1, (0,0) to (4,0), from 1.5 to 2.4 along it; the room is on its left, plan +y.
  const door = (hinge: 'start' | 'end', swing: 'left' | 'right'): FloorPlan => {
    const plan = samplePlan()
    return { ...plan, openings: plan.openings.map((o) => (o.id === 'o1' ? { ...o, hinge, swing } : o)) }
  }
  const leaf = (plan: FloorPlan) =>
    (glbOf(plan).json.nodes as { name?: string; translation?: number[]; extras?: Record<string, unknown> }[]).find((n) => n.name === 'leaf_o1')!

  it('hangs the leaf on the jamb hinge names, counted from the wall\'s start', () => {
    expect(leaf(door('start', 'left')).translation![0]).toBeLessThan(1.6)
    expect(leaf(door('end', 'left')).translation![0]).toBeGreaterThan(2.3)
  })

  it('gives gridOpens +1 or -1 by hinge and swing', () => {
    expect(leaf(door('start', 'left')).extras!['gridOpens']).toBe(1)
    expect(leaf(door('end', 'right')).extras!['gridOpens']).toBe(1)
    expect(leaf(door('start', 'right')).extras!['gridOpens']).toBe(-1)
    expect(leaf(door('end', 'left')).extras!['gridOpens']).toBe(-1)
  })
})
