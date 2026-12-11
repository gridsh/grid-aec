import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { PlacementRefused, readModelScale, readOrigin, resolvePlacement, type PlacementAsk } from '../placement'
import { parseGlb, samplePlan } from './glb-reader'

const ids = { projectName: 'House' }
type Node = { name?: string; translation?: number[]; scale?: number[]; extras?: { gridExport?: Record<string, unknown> } }

function glbOf(plan: FloorPlan, ask: PlacementAsk | null, more: Record<string, unknown> = {}): { nodes: Node[]; asset: { extras?: { gridExport?: Record<string, unknown>; gridOrigin?: unknown } }; bytes: Uint8Array; roots: number[] } {
  const placement = ask === null ? undefined : (resolvePlacement(plan, ask) ?? undefined)
  const bytes = exportPlan(plan, 'glb', { ...ids, ...more, ...(placement === undefined ? {} : { placement }) }).data as Uint8Array
  const glb = parseGlb(bytes)
  return { nodes: glb.json.nodes as Node[], asset: glb.json.asset as never, bytes, roots: glb.json.scenes![0]!.nodes! }
}
const rootOf = (g: ReturnType<typeof glbOf>): Node => g.nodes[g.roots[0]!]!

describe('model scale and origin words (VEW-97)', () => {
  it('reads 1:N and a factor', () => {
    expect(readModelScale('1:50')).toBeCloseTo(0.02, 12)
    expect(readModelScale('0.02')).toBe(0.02)
    expect(readModelScale('2')).toBe(2)
    for (const bad of ['', '1:0', '50:1', '1:5000', '0', '-1', 'big', '5000', '1:']) expect(() => readModelScale(bad), bad).toThrow(PlacementRefused)
  })
  it('reads the words and a point', () => {
    expect(readOrigin('centre')).toBe('centre')
    expect(readOrigin('Center')).toBe('centre')
    expect(readOrigin('front-door')).toBe('door')
    expect(readOrigin('12.5, -3')).toEqual({ point: [12.5, -3] })
    expect(() => readOrigin('middle')).toThrow(PlacementRefused)
  })
})

describe('placement of a GLB (VEW-97)', () => {
  const plan = samplePlan() as FloorPlan

  it('changes nothing when nothing is asked', () => {
    expect(resolvePlacement(plan, {})).toBeNull()
    const plain = exportPlan(plan, 'glb', ids).data as Uint8Array
    expect(Buffer.from(glbOf(plan, {}).bytes).equals(Buffer.from(plain))).toBe(true)
  })

  it('works out each origin on the ground floor', () => {
    expect(resolvePlacement(plan, { origin: 'plan' })!.at).toEqual([0, 0])
    expect(resolvePlacement(plan, { origin: 'centre' })!.at).toEqual([2, 1.5])
    expect(resolvePlacement(plan, { origin: 'corner' })!.at).toEqual([0, 0])
    expect(resolvePlacement(plan, { origin: { point: [1, 2] } })!.at).toEqual([1, 2])
    const door = resolvePlacement(plan, { origin: 'door' })!
    // The widest outside door is o3, in the middle of its wall.
    expect(door.origin).toEqual({ mode: 'door', door: 'o3' })
    expect(door.at[0]).toBeCloseTo(4, 9)
    expect(door.at[1]).toBeCloseTo(1.5, 9)
  })

  it('puts the asked point at zero and scales the root, saying so in the extras', () => {
    const g = glbOf(plan, { origin: 'centre', scale: 0.02 })
    const root = rootOf(g)
    expect(root.name).toBe('building')
    expect(root.translation![0]).toBeCloseTo(-2 * 0.02, 12)
    expect(root.translation![1]).toBeCloseTo(0, 12)
    expect(root.translation![2]).toBeCloseTo(1.5 * 0.02, 12)
    expect(root.scale).toEqual([0.02, 0.02, 0.02])
    expect(root.extras!.gridExport).toEqual({ origin: { mode: 'centre', x: 2, y: 1.5 }, groundLevel: 0, scale: { factor: 0.02, as: '1:50' } })
    expect(g.asset.extras!.gridExport).toEqual(root.extras!.gridExport)
  })

  it('writes a factor of 1 without a scale on the node', () => {
    const root = rootOf(glbOf(plan, { origin: 'corner' }))
    expect(root.scale).toBeUndefined()
    expect(root.translation).toBeUndefined()
  })

  it('moves a far plan from the site offset to the asked point', () => {
    const far: FloorPlan = { ...plan, walls: plan.walls.map((w) => ({ ...w, start: [w.start[0] + 432000, w.start[1] + 4580000], end: [w.end[0] + 432000, w.end[1] + 4580000] })), site: { origin: [432000, 4580000] } }
    const g = glbOf(far, { origin: 'corner' })
    const root = rootOf(g)
    // The corner is where the site offset put zero, so the root needs no move at all.
    expect(root.translation).toBeUndefined()
    expect(g.asset.extras!.gridOrigin).toBeUndefined()
    expect(resolvePlacement(far, { origin: 'corner' })!.at).toEqual([432000, 4580000])
  })

  it('takes the ground floor\'s level as height 0', () => {
    const lowered: FloorPlan = { ...plan, floors: [{ id: 'ground', name: 'Ground', level: 0 }, { id: 'up', name: 'Up', level: 1 }], walls: plan.walls.map((w) => ({ ...w, floor: 'ground' })) }
    const g = glbOf(lowered, { scale: 0.5 })
    expect(rootOf(g).translation).toBeUndefined()
    expect(rootOf(g).scale).toEqual([0.5, 0.5, 0.5])
  })

  it('puts a floor alone, which is its own root, at the point and the scale', () => {
    const two: FloorPlan = { ...plan, floors: [{ id: 'ground', name: 'Ground', level: 0 }, { id: 'first', name: 'First', level: 1 }], walls: [...plan.walls, { id: 'up1', start: [0, 0], end: [3, 0], thickness: 0.2, height: 2.5, kind: 'exterior', floor: 'first' }] }
    const g = glbOf(two, { origin: { point: [1, 1] }, scale: 2 }, { floorId: 'first' })
    const root = rootOf(g)
    expect(root.name).toBe('first')
    expect(root.scale).toEqual([2, 2, 2])
    expect(root.translation![0]).toBeCloseTo(-2, 9)
    expect(root.translation![1]).toBeGreaterThan(2)
    expect(root.translation![2]).toBeCloseTo(2, 9)
    expect(root.extras!.gridExport).toBeDefined()
  })

  it('refuses an origin the plan cannot give', () => {
    const none: FloorPlan = { ...plan, openings: [], walls: plan.walls.map((w) => ({ ...w, kind: 'interior' as const })) }
    expect(() => resolvePlacement(none, { origin: 'door' })).toThrow(/door in an outside wall/)
    expect(() => resolvePlacement({ ...plan, walls: [], rooms: [], openings: [] }, { origin: 'centre' })).toThrow(/needs walls/)
  })
})
