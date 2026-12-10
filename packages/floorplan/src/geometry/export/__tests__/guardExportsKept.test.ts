/**
 * MOD-3: a railing and a glass wall are no solid walls of the scene any more, and the exports that
 * read the scene's walls keep what they held: the GLB's collider boxes, the acoustic OBJ's wall
 * class, a glass wall's facts and a solid railing's wall-type material.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { parseGlb, type Glb } from './glb-reader'

const ids = { projectId: 'p', projectName: 'Plot', now: new Date(0) }
const wall = (id: string, start: [number, number], end: [number, number], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.3, height: 3, floor: 'ground', ...extra })

/** A 10 x 6 shop: a glass south wall, a brick-typed solid railing, a plain rail, a glass screen and a gated rail. */
function shop(): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    types: { walls: [{ id: 'glass', name: 'Curtain wall', glazed: true }, { id: 'brick', name: 'Brick', material: 'Red brick' }] },
    walls: [
      wall('s', [0, 0], [10, 0], { wallType: 'glass' }),
      wall('e', [10, 0], [10, 6]),
      wall('n', [10, 6], [0, 6]),
      wall('w', [0, 6], [0, 0]),
      wall('solid', [2, 3], [6, 3], { railing: true, guard: 'solid', thickness: 0.2, height: 1.1, wallType: 'brick' }),
      wall('rail', [2, 4], [8, 4], { railing: true, thickness: 0.05, height: 1.1 })
    ],
    rooms: [{ id: 'r', name: 'Shop', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [{ id: 'gate', wall: 'rail', type: 'door', offset: 2.5, width: 1, sill: 0, height: 1 }]
  })
}

type Node = NonNullable<Glb['json']['nodes']>[number] & { extras?: Record<string, unknown>; scale?: number[] }
const glbOf = (plan: FloorPlan, more: Record<string, unknown> = {}): Glb => parseGlb(exportPlan(plan, 'glb', { ...ids, ...more }).data as Uint8Array)
const nodesOf = (glb: Glb): Node[] => glb.json.nodes as Node[]
const materialOfNode = (glb: Glb, name: string): string => {
  const node = nodesOf(glb).find((n) => n.name === name)!
  const mesh = glb.json.meshes![node.mesh!] as { primitives: { material: number }[] }
  return (glb.json.materials![mesh.primitives[0]!.material] as { name: string }).name
}

describe('the GLB\'s collider boxes keep every railing', () => {
  const glb = glbOf(shop(), { colliders: true })
  const guards = nodesOf(glb).filter((n) => n.extras?.['gridCollider'] === 'box' && n.extras['gridKind'] === 'guard')

  it('has a box for a solid railing, as long and as thick as it is and as high as its height', () => {
    const [box] = guards.filter((n) => n.extras!['gridId'] === 'solid')
    expect(box).toBeDefined()
    expect(box!.scale![0]).toBeCloseTo(4, 6)
    expect(box!.scale![1]).toBeCloseTo(1.1, 6)
    expect(box!.scale![2]).toBeCloseTo(0.2, 6)
    // glTF is Y up: the middle of the box is half its height up and at the plan's (4, 3).
    expect(box!.translation![0]).toBeCloseTo(4, 6)
    expect(box!.translation![1]).toBeCloseTo(0.55, 6)
    expect(box!.translation![2]).toBeCloseTo(-3, 6)
  })

  it('has a box for each stretch of a railing a gate leaves, none across the gate', () => {
    const rail = guards.filter((n) => n.extras!['gridId'] === 'rail')
    const lengths = rail.map((n) => n.scale![0]!).sort((a, b) => a - b)
    expect(lengths[0]).toBeCloseTo(2.5, 6)
    expect(lengths[1]).toBeCloseTo(2.5, 6)
    expect(rail.length).toBe(2)
    // The gate: x from 4.5 to 5.5 at y 4: no box covers it.
    for (const n of rail) {
      const middle = n.translation![0]!
      const half = n.scale![0]! / 2
      expect(middle + half <= 4.5 + 1e-6 || middle - half >= 5.5 - 1e-6).toBe(true)
    }
  })

  it('writes no box for a wall the plan has not, and the walls\' boxes as before', () => {
    expect(guards.every((n) => ['solid', 'rail'].includes(n.extras!['gridId'] as string))).toBe(true)
    expect(nodesOf(glb).some((n) => n.extras?.['gridCollider'] === 'box' && n.extras['gridKind'] === 'wall' && n.extras['gridId'] === 'e')).toBe(true)
  })
})

describe('the acoustic OBJ keeps a solid railing among its walls', () => {
  const obj = exportPlan(shop(), 'obj', { ...ids, profile: 'acoustic' }).data as string

  it('counts it in the wall class, in its wall type\'s material', () => {
    expect(obj).toMatch(/^o guardsolid_solid$/m)
    const at = obj.indexOf('o guardsolid_solid')
    expect(obj.slice(at).split('\n').slice(0, 3).join('\n')).toMatch(/usemtl walltype_brick/)
    const classes = /^# grid-classes (.*)$/m.exec(obj)![1]!
    // e, n, w, the glass wall as a block, the solid railing and the room's linings.
    expect(classes).toMatch(/wall=(\d+)/)
    const walls = Number(/wall=(\d+)/.exec(classes)![1])
    const without = Number(/wall=(\d+)/.exec(/^# grid-classes (.*)$/m.exec(exportPlan(parseFloorPlan({ ...shop(), walls: shop().walls.filter((w) => w.id !== 'solid') }), 'obj', { ...ids, profile: 'acoustic' }).data as string)![1]!)![1])
    expect(walls).toBe(without + 1)
  })

  it('keeps a glass wall as a block there, as before', () => {
    expect(obj).toMatch(/^o wall_s$/m)
  })
})

describe('a glass wall and a railing keep their wall\'s facts and material in a GLB', () => {
  const glb = glbOf(shop())

  it('has the glass wall\'s type in its pane\'s extras', () => {
    const pane = nodesOf(glb).find((n) => n.name === 'pane_s')!
    expect(pane.extras).toMatchObject({ gridId: 's', gridType: 'glass' })
    expect(pane.extras!['gridRooms']).toEqual({ left: ['r'], right: [] })
  })

  it('has a stated railing\'s facts, and Grid\'s own guard none', () => {
    const solid = nodesOf(glb).find((n) => n.name === 'guardsolid_solid')!
    expect(solid.extras).toMatchObject({ gridId: 'solid', gridKind: 'guard', gridStated: true, gridType: 'brick' })
  })

  it('draws a solid railing in its wall type\'s material', () => {
    expect(materialOfNode(glb, 'guardsolid_solid')).toBe('walltype_brick')
    expect(materialOfNode(glb, 'pane_s')).toBe('walltype_glass')
  })
})
