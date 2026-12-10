/**
 * textures that line up. Each face has axes of its own: u along a wall from its start, v up
 * from the floor it stands on; on a roof, u along the eaves and v up the slope; on a floor, u along
 * the room's longest side; on a curved wall, u is the length along the face. Where two outside walls
 * meet, the second starts where the first ended, going round the building once.
 *
 * The check is a texture of 1 m squares laid on every part of the test buildings: how far each
 * triangle's edges stretch or shrink in the texture, and whether bricks start level at a corner.
 */
import { describe, expect, it } from 'vitest'
import { buildScene, wallFaceUs, type Scene3D, type SceneSlab } from '../../scene3d'
import { toGlb } from '../gltf'
import { floorMesh, shellPartMesh, stripMeshes, wallMesh, type Mesh } from '../mesh'
import { flat } from '../../../test-support/plans'
import { OUTSIDE_BUILDINGS, scenesOf } from './outsideBuildings'
import { parseGlb, readAccessor } from './glb-reader'

/** Every textured mesh of one floor, with what it is. */
function textured(scene: Scene3D): { readonly name: string; readonly mesh: Mesh; readonly curved?: true }[] {
  const out: { name: string; mesh: Mesh; curved?: true }[] = []
  const add = (name: string, mesh: Mesh | null, curved = false): void => {
    if (mesh !== null) out.push({ name, mesh, ...(curved && { curved: true as const }) })
  }
  for (const wall of scene.walls) add(`wall ${wall.id}`, wallMesh(wall), wall.pieces !== undefined)
  for (const slab of scene.slabs) add(`floor ${slab.roomId}`, floorMesh(slab))
  const shell = scene.shell
  if (shell !== null) {
    for (const part of ['slab', 'roof', 'parapet'] as const) add(part, shellPartMesh(shell, part))
    for (const strip of stripMeshes(shell)) add(`strip ${strip.wall}`, strip.mesh)
  }
  return out
}

/**
 * The faces of a mesh that lie in a bent quad: a quad of two triangles whose four corners are not on one plane, the
 * two triangles sharing an edge and leaning on each other by between 0.3 and 60 degrees. The cap of a gable end's wall
 * where the corners are mitred is one; no texture can lie on it without stretching, and nothing draws on it.
 */
function bentFaces(points: readonly (readonly [number, number, number])[], faces: readonly (readonly [number, number, number])[]): Set<number> {
  const normals = faces.map(([i, j, l]) => {
    const [a, b, c] = [points[i]!, points[j]!, points[l]!]
    const x = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])
    const y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
    const z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    const size = Math.hypot(x, y, z)
    return size === 0 ? ([0, 0, 0] as const) : ([x / size, y / size, z / size] as const)
  })
  const key = (v: number): string => points[v]!.map((n) => Math.round(n * 1000)).join(',')
  const out = new Set<number>()
  for (let k = 0; k + 1 < faces.length; k++) {
    const next = new Set(faces[k + 1]!.map(key))
    if (faces[k]!.filter((v) => next.has(key(v))).length !== 2) continue
    const [p, q] = [normals[k]!, normals[k + 1]!]
    const cos = p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
    if (cos < Math.cos((0.3 * Math.PI) / 180) && cos > Math.cos((60 * Math.PI) / 180)) {
      out.add(k)
      out.add(k + 1)
    }
  }
  return out
}

const buildings = OUTSIDE_BUILDINGS.map(([name, make]) => [name, scenesOf(make())] as const)

describe('texture axes', () => {
  it.each(buildings)('stretch no texture by more than 0.5% on any face of %s', (_name, floors) => {
    let triangles = 0
    for (const { scene } of floors) {
      for (const { name, mesh } of textured(scene)) {
        expect(mesh.uvs, name).toBeDefined()
        const bent = bentFaces(mesh.points.map((p) => [p.x, p.y, p.z] as const), mesh.faces)
        for (const [k, [i, j, l]] of mesh.faces.entries()) {
          if (bent.has(k)) continue
          const corners = [mesh.points[i]!, mesh.points[j]!, mesh.points[l]!]
          const uv = mesh.uvs![k]!
          for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
            const space = Math.hypot(corners[b]!.x - corners[a]!.x, corners[b]!.y - corners[a]!.y, corners[b]!.z - corners[a]!.z)
            if (space < 1e-9) continue
            const flat = Math.hypot(uv[b]![0] - uv[a]![0], uv[b]![1] - uv[a]![1])
            expect(flat / space, `${name}, face ${k}`).toBeGreaterThan(0.995)
            expect(flat / space, `${name}, face ${k}`).toBeLessThan(1.005)
          }
          triangles++
        }
      }
    }
    expect(triangles).toBeGreaterThan(0)
  })

  it.each(buildings)('never mirrors a texture on a face of %s: u runs to the right seen from the face', (_name, floors) => {
    for (const { scene } of floors) {
      // A curved wall's first and last chords can be shorter than the joint's reach, which folds the face there: its
      // own triangles turn over. Its texture is checked by its length instead.
      for (const { name, mesh, curved } of textured(scene)) {
        if (curved === true) continue
        for (const [k, [i, j, l]] of mesh.faces.entries()) {
          const [a, b, c] = [mesh.points[i]!, mesh.points[j]!, mesh.points[l]!]
          const [ua, ub, uc] = mesh.uvs![k]!
          // The triangle's own turn in space and in the texture: the texture is not flipped when both agree
          // about which side is "right" of the face, i.e. the signed areas have the same sense once v is up.
          // On a vertical face, seen from outside, counter-clockwise in space is counter-clockwise on the picture.
          const space = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
          const vertical = Math.abs(space) < 1e-12 && Math.hypot((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x), (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y)) > 1e-9
          const flatSense = (ub[0] - ua[0]) * (uc[1] - ua[1]) - (ub[1] - ua[1]) * (uc[0] - ua[0])
          if (vertical || space > 1e-12) expect(flatSense, `${name}, face ${k}`).toBeGreaterThan(0)
          // A face seen from below (a ceiling side of a slab) is mirrored on purpose: u runs right seen from below.
          else if (space < -1e-12) expect(flatSense, `${name}, face ${k}`).toBeGreaterThan(0)
        }
      }
    }
  })

  it.each(buildings)('starts every course level and equal at a corner of %s: v on an upright face is its height above the floor', (_name, floors) => {
    for (const { scene } of floors) {
      for (const wall of scene.walls) {
        const mesh = wallMesh(wall)!
        for (const [k, [i, j, l]] of mesh.faces.entries()) {
          const corners = [mesh.points[i]!, mesh.points[j]!, mesh.points[l]!]
          const [a, b, c] = corners
          const n = [(b!.y - a!.y) * (c!.z - a!.z) - (b!.z - a!.z) * (c!.y - a!.y), (b!.z - a!.z) * (c!.x - a!.x) - (b!.x - a!.x) * (c!.z - a!.z), (b!.x - a!.x) * (c!.y - a!.y) - (b!.y - a!.y) * (c!.x - a!.x)] as const
          if (Math.abs(n[2]) > 1e-9 * Math.hypot(...n)) continue
          for (const [m, p] of corners.entries()) expect(Math.abs(mesh.uvs![k]![m]![1] - p.z), `${wall.id}, face ${k}`).toBeLessThan(0.001)
        }
      }
    }
  })

  it.each(buildings)('puts the outside faces of %s on one run round the building, each wall starting where the last ended', (_name, floors) => {
    for (const { scene } of floors) {
      const ring = scene.walls.filter((wall) => wall.setOut !== undefined)
      if (ring.length === 0) continue
      // Where each outside face starts and ends, in u, and at which corner.
      const corners = new Map<string, Set<number>>()
      const mm = (n: number): number => Math.round(n * 1000)
      for (const wall of ring) {
        const mesh = wallMesh(wall)!
        const sign = wall.setOut!.outer === 'right' ? 1 : -1
        for (const [k, [i, j, l]] of mesh.faces.entries()) {
          const [a, b, c] = [mesh.points[i]!, mesh.points[j]!, mesh.points[l]!]
          const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y)
          const ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)
          const size = Math.hypot(nx, ny, (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))
          // A face on the outside plane, looking out.
          if (size < 1e-12 || (nx * wall.basis.across.x + ny * wall.basis.across.y) * sign / size < 0.99) continue
          for (const [m, p] of [a, b, c].entries()) {
            const key = `${mm(p.x)},${mm(p.y)}`
            corners.set(key, (corners.get(key) ?? new Set()).add(mm(mesh.uvs![k]![m]![0])))
          }
        }
      }
      const total = Math.max(...[...corners.values()].flatMap((set) => [...set]))
      const seams: string[] = []
      for (const [key, us] of corners) {
        // A corner of the ring has one u, but for the seam, where the run ends and starts again.
        if (us.size > 1) {
          seams.push(key)
          expect(Math.min(...us), key).toBe(0)
          expect(Math.max(...us), key).toBe(total)
        }
      }
      // A closed ring has one seam, at the corner farthest from the camera that looks from the south-east.
      expect(seams.length).toBeLessThanOrEqual(1)
      if (seams.length === 1) {
        const back = [...corners.keys()].map((key) => key.split(',').map(Number) as [number, number]).sort((p, q) => q[1]! - q[0]! - (p[1]! - p[0]!))[0]!
        const [x, y] = seams[0]!.split(',').map(Number)
        expect(y! - x!).toBe(back[1]! - back[0]!)
      }
    }
  })

  it('runs a floor\'s texture along the room\'s longest side from its corner', () => {
    const scene = buildScene(flat())
    const kitchen = scene.slabs.find((slab) => slab.roomId === 'kitchen')!
    const mesh = floorMesh(kitchen)!
    // The kitchen's longest side runs along x: u grows with x and v with y, from its lowest corner.
    const xs = kitchen.polygon.map((p) => p.x)
    const ys = kitchen.polygon.map((p) => p.y)
    for (const [k, [i, j, l]] of mesh.faces.entries()) {
      for (const [m, index] of [i, j, l].entries()) {
        const p = mesh.points[index]!
        expect(mesh.uvs![k]![m]![0]).toBeCloseTo(p.x - Math.min(...xs), 9)
        expect(mesh.uvs![k]![m]![1]).toBeCloseTo(p.y - Math.min(...ys), 9)
      }
    }
  })

  it('gives a floor the same texture when its corners are a hair apart, as the order of its walls leaves them', () => {
    // A room 4.00 by 2.45 m from (0.24, 0.185). Listing its walls in another order works its
    // corners out in another order, and one corner comes out at x = 0.2400000000000002.
    const corners = [{ x: 0.24, y: 0.185 }, { x: 4.24, y: 0.185 }, { x: 4.24, y: 2.635 }, { x: 0.24, y: 2.635 }]
    const slab = (polygon: { x: number; y: number }[]): SceneSlab => ({ roomId: 'r', name: 'Room', polygon, holes: [] })
    const exact = floorMesh(slab(corners))!
    const hair = floorMesh(slab([{ x: 0.2400000000000002, y: 0.185 }, ...corners.slice(1)]))!
    // The same coordinates, to the last bit: a coordinate a hair off 0 would be a number of its own in the file.
    expect(hair.uvs).toEqual(exact.uvs)
    const uvAt = (mesh: Mesh, x: number, y: number): readonly [number, number] => {
      for (const [k, face] of mesh.faces.entries()) {
        for (const [m, index] of face.entries()) {
          const p = mesh.points[index]!
          if (Math.abs(p.x - x) < 1e-9 && Math.abs(p.y - y) < 1e-9) return mesh.uvs![k]![m]!
        }
      }
      throw new Error(`no corner at ${x}, ${y}`)
    }
    // u along the 4.00 m sides, v up the 2.45 m ones, from the south-west corner.
    expect(uvAt(hair, 0.24, 0.185)).toEqual([0, 0])
    expect(uvAt(hair, 4.24, 2.635)[0]).toBeCloseTo(4, 9)
    expect(uvAt(hair, 4.24, 2.635)[1]).toBeCloseTo(2.45, 9)
  })

  it('runs a sloped roof\'s texture along its eaves and up its slope', () => {
    const [, floors] = buildings.find(([name]) => name === 'gable house')!
    const shell = floors[0]!.scene.shell!
    const slopes = shell.roof!.pieces.filter((piece) => piece.rise !== undefined)
    expect(slopes.length).toBeGreaterThan(0)
    const mesh = shellPartMesh(shell, 'roof')!
    // The ridge runs east-west, so the eaves do: u is a distance along x, whatever the height.
    let checked = 0
    for (const [k, [i, j, l]] of mesh.faces.entries()) {
      const corners = [mesh.points[i]!, mesh.points[j]!, mesh.points[l]!]
      const n = (() => {
        const [a, b, c] = corners as [typeof corners[0], typeof corners[0], typeof corners[0]]
        const x = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y)
        const y = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z)
        const z = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
        return [x, y, z] as const
      })()
      const size = Math.hypot(...n)
      // A sloped top face: it leans, and it looks up.
      if (size < 1e-12 || n[2] / size < 0.3 || n[2] / size > 0.99) continue
      const uv = mesh.uvs![k]!
      expect(uv[1]![0] - uv[0]![0]).toBeCloseTo(Math.abs(corners[1]!.x - corners[0]!.x) * Math.sign(uv[1]![0] - uv[0]![0]), 9)
      expect(Math.abs(uv[1]![0] - uv[0]![0])).toBeCloseTo(Math.abs(corners[1]!.x - corners[0]!.x), 9)
      expect(uv[1]![1] - uv[0]![1] !== 0 || corners[1]!.y === corners[0]!.y).toBe(true)
      checked++
    }
    expect(checked).toBeGreaterThan(0)
  })

  it('makes u of a curved wall the length along its face, from piece to piece', () => {
    const [, floors] = buildings.find(([name]) => name === 'drum with a curved wall')!
    const bay = floors[0]!.scene.walls.find((wall) => wall.id === 'bay')!
    expect(bay.pieces!.length).toBeGreaterThan(8)
    const faces = wallFaceUs(bay)
    const mesh = wallMesh(bay)!
    // The face that looks out, over every piece: u runs from the start of the run and ends one half-circle of the outer radius later.
    const outer = bay.setOut!.outer
    const us: number[] = []
    for (const [k, [i, j, l]] of mesh.faces.entries()) {
      const [a, b, c] = [mesh.points[i]!, mesh.points[j]!, mesh.points[l]!]
      const nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
      // Vertical faces only.
      if (Math.abs(nz) > 1e-9) continue
      const mid = { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 }
      // The outside is farther from the centre (3, 0) than the axis: radius 3.1.
      if (Math.hypot(mid.x - 3, mid.y) > 3.05) us.push(...mesh.uvs![k]!.map((uv) => uv[0]))
    }
    expect(faces.length).toBe(bay.pieces!.length)
    const start = Math.min(...us)
    const end = Math.max(...us)
    expect(outer).toBe('left')
    // Half a circle of the outer face's radius, 3.1 m, and the 0.1 m the face reaches past the axis at each corner it meets the base wall in.
    expect(end - start).toBeGreaterThan(Math.PI * 3.1 * 0.995)
    expect(end - start).toBeLessThan(Math.PI * 3.1 + 0.2 + 0.02)
  })
})

describe('texture coordinates in the GLB', () => {
  it.each(buildings)('stretch nothing on a wall, a floor, a slab or a roof of %s, as the file writes them', (_name, floors) => {
    let triangles = 0
    for (const { scene } of floors) {
      const glb = parseGlb(toGlb(scene))
      for (const node of glb.json.nodes as { name: string; mesh?: number }[]) {
        if (node.mesh === undefined || !/^(wall|floor|slab|roof|parapet|strip)_/.test(node.name)) continue
        const primitive = (glb.json.meshes![node.mesh] as { primitives: { attributes: Record<string, number>; indices: number }[] }).primitives[0]!
        const points = readAccessor(glb, primitive.attributes['POSITION']!)
        const uvs = readAccessor(glb, primitive.attributes['TEXCOORD_0']!)
        const indices = readAccessor(glb, primitive.indices).map((row) => row[0]!)
        const triples = Array.from({ length: Math.floor(indices.length / 3) }, (_, t) => [indices[3 * t]!, indices[3 * t + 1]!, indices[3 * t + 2]!] as const)
        const bent = bentFaces(points as unknown as readonly (readonly [number, number, number])[], triples)
        for (let t = 0; t + 2 < indices.length; t += 3) {
          if (bent.has(t / 3)) continue
          for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
            const [p, q] = [points[indices[t + a]!]!, points[indices[t + b]!]!]
            const space = Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!, q[2]! - p[2]!)
            if (space < 1e-5) continue
            const [u, v] = [uvs[indices[t + a]!]!, uvs[indices[t + b]!]!]
            const ratio = Math.hypot(v[0]! - u[0]!, v[1]! - u[1]!) / space
            // 32-bit floats: a little room on the 0.5%.
            expect(ratio, node.name).toBeGreaterThan(0.994)
            expect(ratio, node.name).toBeLessThan(1.006)
          }
          triangles++
        }
      }
    }
    expect(triangles).toBeGreaterThan(0)
  })
})
