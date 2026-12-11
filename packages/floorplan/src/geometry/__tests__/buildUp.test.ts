/**
 * MOD-5: each face of the model made of what the plan's build-ups say: a wall's outside its first
 * layer, its inside its room's finish or its last layer, a roof's top its first layer, a room's floor
 * its slab's covering unless the room states a finish, a reveal split at the cladding, a board over a
 * window's sill, and the same in the GLB, with the drawings and the IFC unchanged.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { buildScene } from '../scene3d'
import { storeyBuilds, surfaceMaterials, surfaceName, topFaces, wallFaceNames } from '../buildUp'
import { wallMesh, type Mesh } from '../export/mesh'
import { toBuildingGlb, type GlbStorey } from '../export/gltf'
import { planMaterials } from '../export/surfaces'
import { parseGlb } from '../export/__tests__/glb-reader'
import { compileRoomsText } from '../../rooms/compile'

type Raw = Record<string, unknown>

const BRICK: Raw = {
  id: 'brick',
  name: 'Brick and block',
  layers: [
    { material: 'Facing brick', thickness: 0.1 },
    { material: 'Mineral wool', thickness: 0.1, kind: 'insulation' },
    { material: 'Blockwork', thickness: 0.1 }
  ]
}
const SLAB: Raw = { id: 'slab', name: 'Ground slab', layers: [{ material: 'Oak boards', thickness: 0.02 }, { material: 'Concrete', thickness: 0.2 }] }
const ROOF: Raw = { id: 'roofs', name: 'Tiled roof', layers: [{ material: 'Clay tiles', thickness: 0.03 }, { material: 'Rafters', thickness: 0.2 }] }

/** An 8 m by 6 m house of two rooms, brick walls 0.3 m thick, a window in the south wall; the west room states its walls' and floor's finish. */
function house(withBuildUps = true): FloorPlan {
  const wall = (id: string, start: number[], end: number[], extra: Raw = {}): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', wallType: 'brick', height: 2.6, ...extra })
  return parseFloorPlan({
    floors: [{ id: 'ground', name: 'Ground', level: 0, ...(withBuildUps ? { slabBuildUp: 'slab', roofBuildUp: 'roofs' } : {}), roof: { shape: 'gable', eaves: 2.6, pitch: 30, ridgeRuns: 'east-west' } }],
    ...(withBuildUps ? { buildUps: [BRICK, SLAB, ROOF] } : {}),
    types: { walls: [{ id: 'brick', name: 'Brick', ...(withBuildUps ? { buildUp: 'brick' } : {}) }] },
    walls: [wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 6]), wall('n', [8, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Room', boundary: ['s', 'e', 'n', 'w'], use: 'living', finishes: { walls: 'Lime wash' } }],
    openings: [{ id: 'win', wall: 's', type: 'window', offset: 3, width: 1.2, sill: 0.9, height: 1.2 }]
  })
}

describe('what a plan\'s faces are made of', () => {
  const plan = house()
  const scene = buildScene(plan)
  const builds = storeyBuilds(plan, 'ground', scene.walls.map((w) => w.id))

  it('makes a wall\'s outside its first layer and its inside its room\'s finish, else its last layer', () => {
    // The south wall runs from (0, 0) to (8, 0): its left face is the room's, its right the street's.
    const south = builds.walls.get('s')!
    expect(south.outer).toBe('right')
    expect(south.right).toEqual({ from: 'layer', name: 'Facing brick' })
    expect(south.left).toEqual({ from: 'finish', name: 'Lime wash' })
    expect(south.cladding).toBeCloseTo(0.1, 9)
    // With no finish named, the inside is the last layer.
    const bare = parseFloorPlan({ ...JSON.parse(JSON.stringify(plan)), rooms: [{ id: 'r', name: 'Room', boundary: ['s', 'e', 'n', 'w'], use: 'living' }] })
    expect(storeyBuilds(bare, 'ground', ['s']).walls.get('s')!.left).toEqual({ from: 'layer', name: 'Blockwork' })
  })

  it('makes a roof\'s top its first layer and a room\'s floor its slab\'s covering, unless it states a floor finish', () => {
    expect(builds.roofTop).toEqual({ from: 'layer', name: 'Clay tiles' })
    expect(builds.floors.get('r')).toEqual({ from: 'layer', name: 'Oak boards' })
    const finished = parseFloorPlan({ ...JSON.parse(JSON.stringify(plan)), rooms: [{ id: 'r', name: 'Room', boundary: ['s', 'e', 'n', 'w'], use: 'living', finishes: { floor: 'Tiles' } }] })
    expect(storeyBuilds(finished, 'ground', []).floors.has('r')).toBe(false)
  })

  it('leaves a plan with no build-ups, and a wall naming none, as it was', () => {
    const none = house(false)
    const empty = storeyBuilds(none, 'ground', ['s'])
    expect(empty.walls.size).toBe(0)
    expect(empty.roofTop).toBeNull()
    expect(empty.floors.size).toBe(0)
  })

  it('stands a wall apart from the building outside on both faces', () => {
    const lone = parseFloorPlan({ ...JSON.parse(JSON.stringify(plan)), walls: [...plan.walls, { id: 'g', start: [20, 0], end: [24, 0], thickness: 0.3, kind: 'exterior', wallType: 'brick', height: 1.8 }] })
    const garden = storeyBuilds(lone, 'ground', ['g']).walls.get('g')!
    expect(garden.outer).toBeNull()
    expect(garden.left).toEqual({ from: 'layer', name: 'Facing brick' })
    expect(garden.right).toEqual({ from: 'layer', name: 'Facing brick' })
  })
})

describe('a porch, a terrace or a balcony against an outside wall', () => {
  const compiled = compileRoomsText(
    ['walls outside 0.3 inside 0.1 height 2.8', 'room living "Living room" living 7.0 x 5.0 at 0,0', 'room lanai "Lanai" - 6.0 x 3.5 south of living outdoor terrace'].join('\n')
  ).plan as Raw
  const plan = parseFloorPlan({
    ...compiled,
    floors: [{ id: 'ground', name: 'Ground', level: 0, slabBuildUp: 'slab' }],
    buildUps: [BRICK, SLAB],
    types: { walls: [{ id: 'brick', name: 'Brick', buildUp: 'brick' }] },
    walls: (compiled.walls as Raw[]).map((w) => ({ ...w, wallType: 'brick' })),
    rooms: (compiled.rooms as Raw[]).map((r) => (r.id === 'living' ? { ...r, finishes: { walls: 'Lime wash' } } : { ...r, finishes: { walls: 'Decking oil' } }))
  })
  const scene = buildScene(plan)
  const builds = storeyBuilds(plan, 'ground', scene.walls.map((w) => w.id))
  const living = new Set(plan.rooms.filter((r) => r.id === 'living').flatMap((r) => r.boundary))

  it('leaves the outside wall\'s outside its first layer, whatever the terrace\'s own finish says', () => {
    const lanai = plan.rooms.find((r) => r.id !== 'living')!
    const shared = lanai.boundary.filter((id) => living.has(id))
    expect(shared.length).toBeGreaterThan(0)
    const edge = [...builds.walls].filter(([id]) => (plan.walls.find((w) => w.id === id)?.kind ?? '') === 'exterior' && !shared.includes(id))
    expect(edge.length).toBeGreaterThan(0)
    for (const [id] of builds.walls) {
      const build = builds.walls.get(id)!
      // A wall of the living room with the terrace on its other side: the terrace's face is the outside, the room's face its finish.
      if (shared.includes(id)) {
        expect(build.outer, id).not.toBeNull()
        const outside = build[build.outer!]
        expect(outside, id).toEqual({ from: 'layer', name: 'Facing brick' })
        expect(build.cladding).toBeCloseTo(0.1, 9)
      }
    }
  })

  it('gives the terrace no slab covering, and the living room its own', () => {
    const lanai = plan.rooms.find((r) => r.id !== 'living')!
    expect(builds.floors.has(lanai.id)).toBe(false)
    expect(builds.floors.get('living')).toEqual({ from: 'layer', name: 'Oak boards' })
  })
})

describe('the faces of a wall mesh', () => {
  const plan = house()
  const scene = buildScene(plan)
  const south = scene.walls.find((w) => w.id === 's')!
  const names = wallFaceNames(storeyBuilds(plan, 'ground', ['s']).walls.get('s')!, (s) => (s === null ? null : `${s.from}_${s.name}`))
  const mesh = wallMesh(south, names) as Mesh

  const areaOf = (k: number): number => {
    const [a, b, c] = mesh.faces[k]!.map((i) => mesh.points[i]!)
    const [u, v] = [{ x: b!.x - a!.x, y: b!.y - a!.y, z: b!.z - a!.z }, { x: c!.x - a!.x, y: c!.y - a!.y, z: c!.z - a!.z }]
    return Math.hypot(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x) / 2
  }
  /** The area of the faces in a material that are not on the wall's two faces: its reveals and ends. */
  const edgeArea = (material: string | null): number =>
    mesh.faces.reduce((sum, _, k) => {
      const [a, b, c] = mesh.faces[k]!.map((i) => mesh.points[i]!)
      const n = {
        x: (b!.y - a!.y) * (c!.z - a!.z) - (b!.z - a!.z) * (c!.y - a!.y),
        y: (b!.z - a!.z) * (c!.x - a!.x) - (b!.x - a!.x) * (c!.z - a!.z),
        z: (b!.x - a!.x) * (c!.y - a!.y) - (b!.y - a!.y) * (c!.x - a!.x)
      }
      // The south wall runs along x: its two faces have normals along y.
      return mesh.faceMaterials![k] === material && Math.abs(n.y) < Math.hypot(n.x, n.y, n.z) * 0.5 ? sum + areaOf(k) : sum
    }, 0)

  it('gives each of its two faces its own material, and leaves its ends, top and foot to the wall', () => {
    expect(mesh.faceMaterials).toHaveLength(mesh.faces.length)
    expect(new Set(mesh.faceMaterials)).toEqual(new Set([`finish_Lime wash`, `layer_Facing brick`, 'joinery', null]))
  })

  it('splits a window\'s reveal at the cladding: the outside layer\'s depth in its material, the rest in the inside\'s', () => {
    // The window is 1.2 by 1.2: its four reveals are 4.8 m round; its sill, 1.2 m of that, has a board over its inside.
    const depth = 0.3
    const cladding = 0.1
    expect(edgeArea('layer_Facing brick')).toBeCloseTo(4.8 * cladding, 6)
    expect(edgeArea('finish_Lime wash')).toBeCloseTo(3.6 * (depth - cladding), 6)
  })

  it('covers the sill with a board', () => {
    expect(edgeArea('joinery')).toBeCloseTo(1.2 * (0.3 - 0.1), 6)
  })

  it('puts the board over a window\'s sill only: a raised door\'s foot gets none', () => {
    const raised = parseFloorPlan({
      ...JSON.parse(JSON.stringify(plan)),
      openings: [...plan.openings, { id: 'hatch', wall: 's', type: 'door', offset: 6, width: 1, sill: 0.3, height: 1.5 }]
    })
    const wall = buildScene(raised).walls.find((w) => w.id === 's')!
    const build = storeyBuilds(raised, 'ground', ['s']).walls.get('s')!
    expect(build.sills).toEqual([0.9])
    const withDoor = wallMesh(wall, wallFaceNames(build, (m) => (m === null ? null : `${m.from}_${m.name}`))) as Mesh
    const board = (m: Mesh): number => m.faceMaterials!.filter((x) => x === 'joinery').length
    // The same faces of board as with the window alone (two triangles for its sill), none more for the door's foot.
    expect(board(withDoor)).toBe(board(mesh))
  })

  it('draws a wall with no names as it always was', () => {
    expect(wallMesh(south)!.faceMaterials).toBeUndefined()
  })
})

describe('the same in the GLB', () => {
  const plan = house()
  const scene = buildScene(plan)
  const materials = planMaterials(plan)
  const layerMaterials = surfaceMaterials(plan)
  const storey = (builds: boolean): GlbStorey => ({
    id: 'ground',
    elevation: 0,
    scene,
    ...(builds ? { builds: storeyBuilds(plan, 'ground', scene.walls.map((w) => w.id)) } : {})
  })
  const names = (glb: ReturnType<typeof parseGlb>): string[] => (glb.json.materials as { name: string }[]).map((m) => m.name)

  it('writes a primitive for each material a wall\'s faces take, and the layers as materials of their own', () => {
    const glb = parseGlb(toBuildingGlb([storey(true)], { root: 'building', materials, layerMaterials }))
    const used = names(glb)
    expect(used).toEqual(expect.arrayContaining(['layer_Facing_brick', 'layer_Clay_tiles', 'layer_Oak_boards', 'finish_Lime_wash', 'joinery']))
    const wall = (glb.json.meshes as unknown as { name: string; primitives: { material: number }[] }[]).find((m) => m.name.startsWith('wall_s'))!
    expect(new Set(wall.primitives.map((p) => used[p.material]))).toEqual(new Set(['layer_Facing_brick', 'finish_Lime_wash', 'joinery', used[wall.primitives[0]!.material]]))
    expect(wall.primitives.length).toBeGreaterThanOrEqual(4)
  })

  it('draws the roof\'s top in its first layer and the room\'s floor in its covering', () => {
    const glb = parseGlb(toBuildingGlb([storey(true)], { root: 'building', materials, layerMaterials }))
    const used = names(glb)
    const meshes = glb.json.meshes as unknown as { name: string; primitives: { material: number }[] }[]
    expect(meshes.find((m) => m.name.startsWith('roof_'))!.primitives.map((p) => used[p.material])).toContain('layer_Clay_tiles')
    expect(meshes.find((m) => m.name.startsWith('floor_'))!.primitives.map((p) => used[p.material])).toEqual(['layer_Oak_boards'])
  })

  it('is the file it was when no build-ups are asked for: one primitive for each mesh', () => {
    const glb = parseGlb(toBuildingGlb([storey(false)], { root: 'building', materials }))
    for (const mesh of glb.json.meshes as { primitives: unknown[] }[]) expect(mesh.primitives).toHaveLength(1)
  })

  it('leaves the scene the drawings read, and the IFC, as they were', () => {
    // A face's material is the file's: the scene carries no build-up, so what the drawings and the IFC read is the same plan with or without them.
    const plain = house(false)
    expect(JSON.stringify(buildScene(plan).walls)).toBe(JSON.stringify(buildScene(plain).walls))
    expect(topFaces({ points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }], faces: [[0, 1, 2]] }, 'x').faceMaterials).toEqual(['x'])
    expect(surfaceName({ from: 'layer', name: 'Facing brick' }, layerMaterials, materials)).toBe('layer_Facing_brick')
  })
})
