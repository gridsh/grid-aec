/**
 * MOD-4: a GLB holds each item's place, size and turn. Its node stands at the middle of the item's
 * footprint, at its underside, turned as the plan turns it, and half a circle more so its front faces +z, with its mesh in the item's own frame
 * (its width along x, its front toward +z, as a glTF model stands), and its extras say where it is,
 * how big, how turned and what it is. The OBJ names the same in a comment. What a viewer draws is
 * what was drawn before.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan, type Item } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { flat } from '../../../test-support/plans'
import { buildScene } from '../../scene3d'
import { itemSolid } from '../../items'
import { itemMesh } from '../mesh'
import { toObj } from '../obj'
import { toGlb } from '../gltf'
import { parseGlb, readAccessor, readPlacedMeshes, type Glb } from './glb-reader'

const ids = { projectName: 'Furnished' }

const sofa: Item = { id: 'sofa', kind: 'sofa', at: [2, 6], size: [2, 0.9], height: 0.85, turn: 30 }
const sofaToo: Item = { id: 'sofa-too', kind: 'sofa', at: [3.5, 5.5], size: [2, 0.9], height: 0.85, turn: -45 }
const table: Item = { id: 'table', kind: 'table', at: [7, 2], size: [1.2, 0.8], height: 0.75 }
const shelf: Item = { id: 'shelf', kind: 'table', at: [7.5, 6], size: [1.2, 0.5], height: 0.3, elevation: 1.2, turn: 180, library: 'wall-shelf' }
const lamp: Item = { id: 'lamp', kind: 'ceiling-light', at: [3, 2], size: [0.4, 0.4], height: 0.1, elevation: 2.4, turn: 20 }

function furnished(items: Item[], raise = 0): FloorPlan {
  const plan = flat()
  return { ...plan, rooms: plan.rooms.map((r) => (r.id === 'bedroom' && raise > 0 ? { ...r, floorOffset: raise } : r)), items }
}

type Node = { name?: string; mesh?: number; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; extras?: Record<string, unknown> }
const nodesOf = (glb: Glb): Node[] => glb.json.nodes as Node[]
const nodeOf = (glb: Glb, name: string): Node => {
  const node = nodesOf(glb).find((n) => n.name === name)
  expect(node, name).toBeDefined()
  return node!
}
const glbOf = (plan: FloorPlan): Glb => parseGlb(exportPlan(plan, 'glb', ids).data as Uint8Array)

/** The turn a node's unit quaternion makes about up, in degrees counter-clockwise seen from above. */
const turnOf = (q: number[]): number => {
  expect(q[0]).toBeCloseTo(0, 12)
  expect(q[2]).toBeCloseTo(0, 12)
  return (2 * Math.atan2(q[1]!, q[3]!) * 180) / Math.PI
}
const wrap = (degrees: number): number => ((degrees % 360) + 540) % 360 - 180

const MM = 1e-4

/** Every item of the plan, read back through its node, stands within 0.1 mm of where its blocks stand, in the building GLB and the floor's. */
function expectWhereTheyStood(plan: FloorPlan): void {
  const scene = buildScene(plan)
  for (const [writer, placed] of [['building', readPlacedMeshes(glbOf(plan))], ['floor', readPlacedMeshes(parseGlb(toGlb(scene)))]] as const) {
    for (const item of scene.items!) {
      const was = itemMesh(item)!
      // The model's frame was z up; a GLB is y up, its z the plan's -y.
      const expected = was.points.map((p) => [p.x, p.z, -p.y] as const)
      const got = placed.find((m) => m.name === `item_${item.id}`)!.points
      const near = (a: readonly number[], b: readonly number[]): boolean => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!) < MM
      for (const p of expected) expect(got.some((q) => near([q.x, q.y, q.z], p)), `${writer} ${item.id} corner ${p}`).toBe(true)
      for (const q of got) expect(expected.some((p) => near([q.x, q.y, q.z], p)), `${writer} ${item.id} written point ${[q.x, q.y, q.z]}`).toBe(true)
    }
  }
}

describe('an item in a GLB: its place, size and turn', () => {
  it('stands its node at the middle of its footprint, at its underside, turned as the plan turns it', () => {
    const plan = furnished([sofa, sofaToo, table, shelf], 0.3)
    const glb = glbOf(plan)
    const raised = 0.3
    for (const [item, floor] of [[sofa, raised], [sofaToo, raised], [table, 0], [shelf, 0]] as const) {
      const node = nodeOf(glb, `item_${item.id}`)
      // glTF's frame is y up and the plan's y runs toward -z.
      const [x, up, z] = node.translation!
      expect(x, item.id).toBeCloseTo(item.at[0], 4)
      expect(z, item.id).toBeCloseTo(-item.at[1], 4)
      expect(Math.abs(up! - (floor + (item.elevation ?? 0))), item.id).toBeLessThan(MM)
      // The front faces +z, so the node is turned half a circle past the plan's turn.
      expect(Math.abs(wrap(turnOf(node.rotation!) - (item.turn ?? 0) - 180)), item.id).toBeLessThan(0.01)
      // Nothing is scaled: the mesh is the item's own size.
      expect(node.scale, item.id).toBeUndefined()
    }
  })

  it('writes the mesh in the item\'s own frame: its width along x, its depth along z, its front toward +z, its underside at 0', () => {
    const glb = glbOf(furnished([sofa, table, shelf], 0.3))
    for (const item of [sofa, table, shelf]) {
      const node = nodeOf(glb, `item_${item.id}`)
      const primitive = (glb.json.meshes![node.mesh!] as { primitives: { attributes: { POSITION: number } }[] }).primitives[0]!
      const points = readAccessor(glb, primitive.attributes.POSITION)
      const range = (axis: number): [number, number] => [Math.min(...points.map((p) => p[axis]!)), Math.max(...points.map((p) => p[axis]!))]
      // A sofa, a table: the box of its footprint, centred on its middle.
      const [lo, hi] = range(0)
      expect(hi! - lo!, item.id).toBeCloseTo(item.size[0], 5)
      expect((hi! + lo!) / 2, item.id).toBeCloseTo(0, 5)
      const [back, front] = range(2)
      expect(front! - back!, item.id).toBeCloseTo(item.size[1], 5)
      expect((front! + back!) / 2, item.id).toBeCloseTo(0, 5)
      const [bottom, top] = range(1)
      expect(bottom, item.id).toBeCloseTo(0, 5)
      expect(top, item.id).toBeCloseTo(item.height, 5)
    }
    // A sofa's backrest, its tall part, is at its back: -z, since its front faces +z as a glTF model's does.
    const node = nodeOf(glb, 'item_sofa')
    const primitive = (glb.json.meshes![node.mesh!] as { primitives: { attributes: { POSITION: number } }[] }).primitives[0]!
    const tall = readAccessor(glb, primitive.attributes.POSITION).filter((p) => p[1]! > 0.5)
    expect(tall.reduce((sum, p) => sum + p[2]!, 0) / tall.length).toBeLessThan(-0.01)
  })

  it('draws the same picture as before: every item stands where its blocks stood, within 0.1 mm', () => {
    const plan = furnished([sofa, sofaToo, table, shelf], 0.3)
    const scene = buildScene(plan)
    // What the 3D view and the stills draw is the scene's blocks, and they are where they always were.
    for (const item of scene.items!) {
      const stated = plan.items!.find((i) => i.id === item.id)!
      const lift = item.id.startsWith('sofa') ? 0.3 : 0
      expect(item.blocks, item.id).toEqual(itemSolid(stated).map((b) => ({ ...b, bottom: b.bottom + lift, top: b.top + lift })))
    }
    expectWhereTheyStood(plan)
  })

  it('says in its extras where it is, how big, how turned, how high, what it is and what it came from', () => {
    const glb = glbOf(furnished([sofa, shelf]))
    expect(nodeOf(glb, 'item_sofa').extras).toMatchObject({ gridAt: [2, 6], gridSize: [2, 0.9, 0.85], gridTurn: 30, gridAboveFloor: 0, gridItemKind: 'sofa', gridId: 'sofa', gridKind: 'item' })
    expect(nodeOf(glb, 'item_sofa').extras).not.toHaveProperty('gridEntry')
    expect(nodeOf(glb, 'item_shelf').extras).toMatchObject({ gridAt: [7.5, 6], gridSize: [1.2, 0.5, 0.3], gridTurn: 180, gridAboveFloor: 1.2, gridItemKind: 'table', gridEntry: 'wall-shelf' })
  })

  it('shares one mesh among items that repeat, and none among items that differ', () => {
    const glb = glbOf(furnished([sofa, sofaToo, table, shelf]))
    const mesh = (id: string): number => nodeOf(glb, `item_${id}`).mesh!
    expect(mesh('sofa-too')).toBe(mesh('sofa'))
    expect(new Set([mesh('sofa'), mesh('table'), mesh('shelf')]).size).toBe(3)
    // One mesh for the pair: the file holds three item meshes, not four.
    const meshes = new Set(['sofa', 'sofa-too', 'table', 'shelf'].map(mesh))
    expect(meshes.size).toBe(3)
    // An item raised to a shelf's height shares with the same item on the floor.
    const apart = glbOf(furnished([table, { ...table, id: 'table-high', at: [2, 2], elevation: 0.5, turn: 90 }]))
    expect(nodeOf(apart, 'item_table-high').mesh).toBe(nodeOf(apart, 'item_table').mesh)
  })

  it('keeps a light\'s node at its point, and gives its footprint in the extras', () => {
    const glb = glbOf(furnished([lamp]))
    const node = nodeOf(glb, 'item_lamp') as Node & { extensions?: unknown }
    expect(node.extensions).toBeDefined()
    expect(node.rotation).toBeUndefined()
    expect(node.translation![0]).toBeCloseTo(3, 5)
    expect(node.translation![2]).toBeCloseTo(-2, 5)
    expect(node.extras).toMatchObject({ gridAt: [3, 2], gridSize: [0.4, 0.4, 0.1], gridTurn: 20, gridAboveFloor: 2.4, gridItemKind: 'ceiling-light' })
  })

  it('writes an item that turns its corners in its own frame too, and puts it back where it stood', () => {
    const run: Item = { id: 'galley', kind: 'kitchen-run', at: [6, 4.5], size: [3, 0.6], height: 0.9, turn: 90, run: { legs: [{ length: 1.8 }] } } as Item
    const plan = parseFloorPlan({ ...flat(), items: [run] })
    const scene = buildScene(plan)
    const item = scene.items!.find((i) => i.id === 'galley')!
    // The plain model keeps the run as an item with a place of its own; the building's GLB draws it as its parts.
    const glb = parseGlb(toGlb(scene))
    const node = nodeOf(glb, 'item_galley')
    expect(node.translation![0]).toBeCloseTo(6, 4)
    expect(node.translation![2]).toBeCloseTo(-4.5, 4)
    expect(Math.abs(wrap(turnOf(node.rotation!) - 90 - 180))).toBeLessThan(0.01)
    const placed = readPlacedMeshes(glb).find((m) => m.name === 'item_galley')!
    const was = itemMesh(item)!
    for (const p of was.points) expect(placed.points.some((q) => Math.hypot(q.x - p.x, q.y - p.z, q.z + p.y) < MM)).toBe(true)
  })

  it('places an item in a single floor\'s GLB the same way', () => {
    const plan = furnished([sofa, sofaToo, table])
    const glb = parseGlb(toGlb(buildScene(plan)))
    const node = nodeOf(glb, 'item_sofa')
    expect(node.translation![0]).toBeCloseTo(2, 4)
    expect(node.translation![2]).toBeCloseTo(-6, 4)
    expect(Math.abs(wrap(turnOf(node.rotation!) - 30 - 180))).toBeLessThan(0.01)
    expect(nodeOf(glb, 'item_sofa-too').mesh).toBe(node.mesh)
  })
})

describe('items whose solid does not turn or rise with them', () => {
  it('keeps counters with stools at different turns where their blocks stand, to 0.1 mm', () => {
    // The stools are drawn on the plan's own axes, so a counter turned 37 degrees and one turned 90 are not one solid.
    const counter = (id: string, at: [number, number], turn: number): Item => ({ id, kind: 'counter', at, size: [2.4, 0.6], height: 1.05, stools: 4, turn })
    const plan = furnished([counter('c37', [3, 2], 37), counter('c90', [3, 4], 90), counter('c121', [8, 4], -121.5), counter('c0', [8, 2], 0)])
    expectWhereTheyStood(plan)
    // Counters of one turn still share one mesh.
    const glb = glbOf(furnished([counter('a', [3, 2], 37), counter('b', [8, 4], 37), counter('c', [3, 4], 90)]))
    expect(nodeOf(glb, 'item_b').mesh).toBe(nodeOf(glb, 'item_a').mesh)
    expect(nodeOf(glb, 'item_c').mesh).not.toBe(nodeOf(glb, 'item_a').mesh)
  })

  it('stands a pool that states an elevation where it is drawn, at its floor', () => {
    const pool = (id: string, at: [number, number], elevation?: number): Item => ({ id, kind: 'pool', at, size: [2, 1.2], height: 0.8, hollow: { depth: 0.8, water: 0.7 }, ...(elevation === undefined ? {} : { elevation }) }) as Item
    const plan = furnished([pool('plain', [3, 2]), pool('raised', [3, 4], 0.6)])
    expectWhereTheyStood(plan)
    const glb = glbOf(plan)
    // Its node stands at its floor, and says so: it is not hung above it.
    expect(nodeOf(glb, 'item_raised').translation![1]).toBeCloseTo(0, 5)
    expect(nodeOf(glb, 'item_raised').extras).toMatchObject({ gridAboveFloor: 0 })
  })
})

describe('an item in an OBJ', () => {
  it('has a comment line before its object that says where it is, how big, how turned and what it is', () => {
    const lines = toObj(buildScene(furnished([sofa, shelf]))).split('\n')
    const at = lines.indexOf('o item_sofa')
    expect(lines[at - 1]).toBe('# grid-item "sofa" kind="sofa" at=2.000000,6.000000 size=2.000000,0.900000,0.850000 turn=30.000000 above-floor=0.000000')
    const shelfAt = lines.indexOf('o item_shelf')
    expect(lines[shelfAt - 1]).toBe('# grid-item "shelf" kind="table" at=7.500000,6.000000 size=1.200000,0.500000,0.300000 turn=180.000000 above-floor=1.200000 entry="wall-shelf"')
  })
})
