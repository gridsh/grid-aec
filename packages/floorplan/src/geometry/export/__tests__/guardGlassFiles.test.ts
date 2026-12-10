/**
 * MOD-3: a railing and a glass wall in the 3D files. A railing wall is no solid wall in them: it is
 * its guard (posts, rail and uprights in the `railing` material, glass as glass). A glass wall is
 * its mullions and transoms in the frame's material and one closed pane no thicker than its glass,
 * never a block as thick as the wall.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { limit } from '../../tolerances'
import { MESH_MATERIALS } from '../mesh'
import { parseGlb, readMeshes, type Glb } from './glb-reader'

const ids = { projectId: 'p', projectName: 'Plot', now: new Date(0) }
const wall = (id: string, start: [number, number], end: [number, number], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.3, height: 3, floor: 'ground', ...extra })

/** A 10 x 6 shop: glass south wall, a railing across the middle (a glass one on the east side), and a door in the glass. */
function shop(): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    types: { walls: [{ id: 'glass', name: 'Curtain wall', glazed: true }] },
    walls: [
      wall('s', [0, 0], [10, 0], { wallType: 'glass' }),
      wall('e', [10, 0], [10, 6]),
      wall('n', [10, 6], [0, 6]),
      wall('w', [0, 6], [0, 0]),
      wall('rail', [2, 3], [6, 3], { railing: true, thickness: 0.05, height: 1.1 }),
      wall('screen', [7, 2], [9, 2], { railing: true, guard: 'glass', thickness: 0.05, height: 1.1 })
    ],
    rooms: [{ id: 'r', name: 'Shop', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings: [{ id: 'door', wall: 's', type: 'door', offset: 4, width: 1, sill: 0, height: 2.1 }]
  })
}

const glbOf = (plan: FloorPlan): Glb => parseGlb(exportPlan(plan, 'glb', ids).data as Uint8Array)
type Node = NonNullable<Glb['json']['nodes']>[number] & { extras?: Record<string, unknown> }
const nodesOf = (glb: Glb): Node[] => glb.json.nodes as Node[]
const nameList = (glb: Glb): string[] => nodesOf(glb).map((n) => n.name as string)
const materialOfMesh = (glb: Glb, name: string): string => {
  const node = nodesOf(glb).find((n) => n.name === name)!
  const mesh = glb.json.meshes![node.mesh!] as { primitives: { material: number }[] }
  return (glb.json.materials![mesh.primitives[0]!.material] as { name: string }).name
}

describe('a railing in a GLB', () => {
  const glb = glbOf(shop())

  it('is a guard of its own, not a wall', () => {
    const names = nameList(glb)
    expect(names).not.toContain('wall_rail')
    expect(names).not.toContain('wall_screen')
    expect(names).toContain('guard_rail')
    expect(materialOfMesh(glb, 'guard_rail')).toBe('railing')
  })

  it('writes a glass guard as railing parts and glass, each in its own material', () => {
    expect(materialOfMesh(glb, 'guard_screen')).toBe('railing')
    expect(materialOfMesh(glb, 'guardglass_screen')).toBe('glass')
  })

  it('says what it is in its extras and in a group of guards', () => {
    const node = nodesOf(glb).find((n) => n.name === 'guard_rail')!
    expect(node.extras).toMatchObject({ gridId: 'rail', gridKind: 'guard', gridFloor: 'ground', gridGuard: 'rail', gridSource: 'railing', gridStated: true })
    expect(nameList(glb).some((n) => n.startsWith('guards_'))).toBe(true)
  })

  it('has a material of its own in the list the files share', () => {
    expect(MESH_MATERIALS.map((m) => m.name)).toContain('railing')
  })
})

describe('a glass wall in a GLB', () => {
  const glb = glbOf(shop())
  const meshes = readMeshes(glb)

  it('is no block: no wall node for it, a pane, mullions and transoms instead', () => {
    const names = nameList(glb)
    expect(names).not.toContain('wall_s')
    expect(names).toEqual(expect.arrayContaining(['pane_s', 'mullion_s', 'transom_s']))
    // The pane is in the wall type's own glass, as the wall was when it was a solid.
    expect(materialOfMesh(glb, 'pane_s')).toBe('walltype_glass')
    expect(materialOfMesh(glb, 'mullion_s')).toBe('frame')
    expect(materialOfMesh(glb, 'transom_s')).toBe('frame')
  })

  it('has panes no thicker than the glass, not as thick as the wall', () => {
    const pane = meshes.find((m) => m.name === 'pane_s')!
    const ys = pane.points.map((p) => p.y)
    // The file's up axis is the plan's z; its depth across the wall is the plan's y, which is the file's -z.
    const zs = pane.points.map((p) => p.z)
    const across = Math.max(...zs) - Math.min(...zs)
    expect(across).toBeLessThanOrEqual(limit('glassThickness') + 1e-6)
    expect(across).toBeLessThan(0.3)
    expect(Math.max(...ys)).toBeGreaterThan(2.9)
  })

  it('has panes that are closed: every edge is shared by two triangles', () => {
    const pane = meshes.find((m) => m.name === 'pane_s')!
    // The writer splits vertices for normals: compare edges by position.
    const at = (i: number): string => [pane.points[i]!.x, pane.points[i]!.y, pane.points[i]!.z].map((v) => v.toFixed(5)).join(',')
    const edges = new Map<string, number>()
    const edge = (a: number, b: number): string => [at(a), at(b)].sort().join('|')
    for (const [a, b, c] of pane.triangles) for (const [p, q] of [[a, b], [b, c], [c, a]] as const) edges.set(edge(p, q), (edges.get(edge(p, q)) ?? 0) + 1)
    const open = [...edges.values()].filter((n) => n % 2 !== 0)
    expect(open.length).toBe(0)
  })

  it('keeps the door in its wall: its frame and leaf are still there', () => {
    expect(nameList(glb)).toEqual(expect.arrayContaining(['frame_door', 'leaf_door']))
  })
})

describe('the same in OBJ and USDZ', () => {
  const obj = exportPlan(shop(), 'obj', ids)
  const text = typeof obj.data === 'string' ? obj.data : new TextDecoder().decode(obj.data as Uint8Array)

  it('writes a guard and a glass wall\'s parts, and no solid for either', () => {
    expect(text).toMatch(/^o guard_rail$/m)
    expect(text).toMatch(/^o pane_s$/m)
    expect(text).not.toMatch(/^o wall_rail$/m)
    expect(text).not.toMatch(/^o wall_s$/m)
    expect(text).toMatch(/usemtl railing/)
  })

  it('names the railing material in the material file', () => {
    expect(obj.materials ?? '').toMatch(/newmtl railing/)
  })

  it('makes a USDZ with the guard and the pane', () => {
    const usdz = exportPlan(shop(), 'usdz', ids).data as Uint8Array
    const raw = new TextDecoder('latin1').decode(usdz)
    expect(raw).toContain('guard_rail')
    expect(raw).toContain('pane_s')
  })
})
