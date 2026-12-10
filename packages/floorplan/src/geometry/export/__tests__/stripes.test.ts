/**
 * the outside of a wall runs unbroken from the ground to the roof. A slab's or a roof's
 * edge that lies on an outside wall's face is drawn in that wall's material, in the exports and
 * (through `SceneShell.strips`) in the 3D view; an edge that is not flush with a wall keeps its colour.
 *
 * Each test builds the scene of every floor of the buildings in `outsideBuildings.ts` and looks at
 * what is drawn along upright lines on the outside faces.
 */
import { describe, expect, it } from 'vitest'
import { buildScene, shellStrips, type Scene3D, type SceneShell, type SceneSolid, type SceneWall } from '../../scene3d'
import { toObj, stripMaterial } from '../obj'
import { toGlb } from '../gltf'
import { MESH_MATERIALS, materialOf, shellPartMesh, stripMeshes, wallMesh, type Mesh } from '../mesh'
import { NO_SURFACES, wallMaterial } from '../surfaces'
import { flat } from '../../../test-support/plans'
import { OUTSIDE_BUILDINGS, scenesOf } from './outsideBuildings'
import { parseGlb } from './glb-reader'

type V = readonly [number, number, number]

/** Every face of what is drawn of one floor's walls and shell, each with its material. */
function surfaces(scene: Scene3D): { readonly material: string; readonly mesh: Mesh }[] {
  const out: { material: string; mesh: Mesh }[] = []
  for (const wall of scene.walls) {
    const mesh = wallMesh(wall)
    if (mesh !== null) out.push({ material: wallMaterial(wall, NO_SURFACES), mesh })
  }
  const shell = scene.shell
  if (shell !== null) {
    for (const part of ['slab', 'roof', 'parapet'] as const) {
      const mesh = shellPartMesh(shell, part)
      if (mesh !== null) out.push({ material: materialOf(part), mesh })
    }
    for (const strip of stripMeshes(shell)) out.push({ material: stripMaterial(scene, strip, NO_SURFACES), mesh: strip.mesh })
  }
  return out
}

/** The materials of the faces that lie at `p` and face `n`: a face whose plane holds the point, inside its triangle. */
function materialsAt(drawn: ReturnType<typeof surfaces>, p: V, n: V): string[] {
  const found: string[] = []
  for (const { material, mesh } of drawn) {
    for (const [i, j, k] of mesh.faces) {
      const [a, b, c] = [mesh.points[i]!, mesh.points[j]!, mesh.points[k]!].map((q) => [q.x, q.y, q.z] as const) as [V, V, V]
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const
      const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const
      const size = Math.hypot(...cross)
      if (size < 1e-12) continue
      const normal = [cross[0] / size, cross[1] / size, cross[2] / size] as const
      if (normal[0] * n[0] + normal[1] * n[1] + normal[2] * n[2] < 0.99) continue
      const w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]] as const
      if (Math.abs(w[0] * normal[0] + w[1] * normal[1] + w[2] * normal[2]) > 1e-6) continue
      // Inside the triangle: the point is on the left of every edge, seen along the normal.
      const side = (from: V, to: V): number => {
        const e = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as const
        const r = [p[0] - from[0], p[1] - from[1], p[2] - from[2]] as const
        const x = [e[1] * r[2] - e[2] * r[1], e[2] * r[0] - e[0] * r[2], e[0] * r[1] - e[1] * r[0]] as const
        return x[0] * normal[0] + x[1] * normal[1] + x[2] * normal[2]
      }
      if (side(a, b) >= -1e-9 && side(b, c) >= -1e-9 && side(c, a) >= -1e-9) found.push(material)
    }
  }
  return found
}

const buildings = OUTSIDE_BUILDINGS.map(([name, make]) => [name, scenesOf(make())] as const)

describe('the edge of a slab, a roof or a parapet on an outside wall', () => {
  it.each(buildings)('is drawn once, in the wall\'s material, along each strip of %s', (_name, floors) => {
    let seen = 0
    for (const { scene } of floors) {
      const drawn = surfaces(scene)
      for (const strip of scene.shell?.strips ?? []) {
        const wall = scene.walls.find((w) => w.id === strip.wall)!
        const expected = strip.glazed === true ? 'frame' : wallMaterial(wall, NO_SURFACES)
        const d = { x: strip.b.x - strip.a.x, y: strip.b.y - strip.a.y }
        const length = Math.hypot(d.x, d.y)
        const n: V = [d.y / length, -d.x / length, 0]
        // Off the diagonal of the strip's two triangles, where a point is in both.
        for (const t of [0.2, 0.5, 0.8]) {
          const low = strip.bottom[0] + (strip.bottom[1] - strip.bottom[0]) * t
          const high = strip.top[0] + (strip.top[1] - strip.top[0]) * t
          const z = low + (high - low) * 0.37
          const at: V = [strip.a.x + d.x * t, strip.a.y + d.y * t, z]
          // One face, the strip's: the slab's own side there is gone, so nothing is drawn twice.
          expect(materialsAt(drawn, at, n), `${strip.part} of ${strip.wall} at ${t}`).toEqual([expected])
        }
        seen++
      }
    }
    expect(seen).toBeGreaterThan(0)
  })

  it.each(buildings)('leaves no change of colour at a slab or a roof along an upright line of one wall of %s', (_name, floors) => {
    for (const { scene } of floors) {
      const drawn = surfaces(scene)
      const shell = scene.shell
      if (shell === null || shell.slab.length === 0) continue
      const bottom = Math.min(...shell.slab.map((s) => s.bottom))
      const top = Math.max(...[shell.roof, shell.parapet].filter((s): s is SceneSolid => s !== null).flatMap((s) => [s.top + 3]), scene.height + 3)
      for (const wall of scene.walls) {
        if (wall.setOut === undefined || wall.glazed === true || wall.pieces !== undefined || wall.cut === true) continue
        const { outer } = wall.setOut
        const sign = outer === 'right' ? 1 : -1
        const n: V = [wall.basis.across.x * sign, wall.basis.across.y * sign, 0]
        const half = wall.elevation.thickness / 2
        for (const fraction of [0.3, 0.5, 0.7]) {
          const s = wall.elevation.length * fraction
          const x = wall.basis.origin.x + wall.basis.along.x * s + n[0] * half
          const y = wall.basis.origin.y + wall.basis.along.y * s + n[1] * half
          const materials = new Set<string>()
          for (let z = bottom + 0.005; z < top; z += 0.01) for (const material of materialsAt(drawn, [x, y, z], n)) materials.add(material)
          // The wall's own material from the foot of the slab to the top of the roof, wherever anything is drawn.
          expect([...materials], `${wall.id} at ${s.toFixed(2)}`).toEqual([wallMaterial(wall, NO_SURFACES)])
        }
      }
    }
  })

  it('draws a glass wall\'s strips in the frame\'s colour, a spandrel', () => {
    const [, floors] = buildings.find(([name]) => name === 'glass-walled office')!
    const shell = floors[0]!.scene.shell!
    const glazed = shell.strips!.filter((strip) => strip.glazed === true)
    expect(glazed.length).toBeGreaterThan(0)
    expect(new Set(glazed.map((strip) => strip.wall))).toEqual(new Set(['s']))
    for (const strip of glazed) expect(stripMaterial(floors[0]!.scene, { wall: strip.wall, glazed: true }, NO_SURFACES)).toBe('frame')
    expect(shell.strips!.filter((strip) => strip.glazed !== true).length).toBeGreaterThan(0)
  })

  it('is in the GLB as a part of its own named for its wall, in that wall\'s material, and in the OBJ', () => {
    const scene = buildScene(flat())
    const glb = parseGlb(toGlb(scene))
    const names = (glb.json.nodes as { name: string }[]).map((node) => node.name)
    expect(names).toContain('strip_s1')
    const materials = glb.json.materials as { name: string }[]
    const meshes = glb.json.meshes as unknown as { name: string; primitives: { material: number }[] }[]
    expect(materials[meshes.find((mesh) => mesh.name === 'strip_s1')!.primitives[0]!.material]!.name).toBe('wall')
    expect(toObj(scene)).toMatch(/^o strip_s1\nusemtl wall$/m)
    expect(MESH_MATERIALS.some((m) => m.name === 'wall')).toBe(true)
  })
})

describe('what is not flush with an outside wall keeps its colour', () => {
  const scene = buildScene(flat())
  const south = scene.walls.find((w) => w.id === 's1')!
  const t = south.elevation.thickness / 2

  /** A shell with one slab of the given outline, 0.25 m thick. */
  const shellOf = (outline: readonly [number, number][]): SceneShell => ({
    floor: 'ground',
    slab: [{ pieces: [{ outline: outline.map(([x, y]) => ({ x, y })), holes: [] }], bottom: -0.25, top: 0 }],
    roof: null,
    parapet: null
  })

  // The building's outside face runs from (-0.1, -0.1) to (10.1, 8.1).
  const box: [number, number][] = [[-t, -t], [10 + t, -t], [10 + t, 8 + t], [-t, 8 + t]]

  it('gives each outside wall the slab edge on its face', () => {
    const { strips, left } = shellStrips(shellOf(box), scene.walls)
    expect(left).toEqual([])
    expect(new Set(strips.map((strip) => strip.wall))).toEqual(new Set(['s1', 's2', 'e1', 'e2', 'n1', 'n2', 'w1', 'w2']))
    // Walls end where the next begins, so every edge of the outline is covered end to end.
    const length = strips.reduce((sum, strip) => sum + Math.hypot(strip.b.x - strip.a.x, strip.b.y - strip.a.y), 0)
    expect(length).toBeCloseTo(2 * (10.2 + 8.2), 6)
  })

  it('leaves an edge that is 100 mm off the face as it is, and lists it', () => {
    const { strips, left } = shellStrips(shellOf([[-t, -t - 0.1], [10 + t, -t - 0.1], [10 + t, 8 + t], [-t, 8 + t]]), scene.walls)
    expect(strips.some((strip) => strip.wall.startsWith('s'))).toBe(false)
    expect(left.length).toBeGreaterThan(0)
    expect(left.every((gap) => gap.wall.startsWith('s'))).toBe(true)
  })

  it('keeps a balcony slab that passes through the wall a slab: only the stretches on the face are strips', () => {
    // A balcony 2 m wide and 1.4 m deep out of the south wall.
    const withBalcony: [number, number][] = [[-t, -t], [2, -t], [2, -1.5], [4, -1.5], [4, -t], [10 + t, -t], [10 + t, 8 + t], [-t, 8 + t]]
    const { strips, left } = shellStrips(shellOf(withBalcony), scene.walls)
    expect(left).toEqual([])
    const round = (n: number): number => Math.round(n * 1e6) / 1e6
    const south = strips.filter((strip) => round(strip.a.y) === -t && round(strip.b.y) === -t)
    expect(south.map((strip) => [strip.wall, round(strip.a.x), round(strip.b.x)])).toEqual([['s1', -t, 2], ['s2', 4, 10 + t]])
    // None of the balcony's own edges: they are not on the wall.
    expect(strips.every((strip) => strip.a.y > -1.4 && strip.b.y > -1.4)).toBe(true)
  })

  it('leaves a wall whose type keeps its slabs exposed without strips', () => {
    const { strips } = shellStrips(shellOf(box), scene.walls, new Set(['s1', 's2']))
    expect(strips.some((strip) => strip.wall === 's1' || strip.wall === 's2')).toBe(false)
    expect(strips.length).toBeGreaterThan(0)
  })

  it('cuts nothing when the walls are not the outside', () => {
    const inside: SceneWall[] = scene.walls.map((wall) => ({ ...wall, setOut: undefined })) as unknown as SceneWall[]
    expect(shellStrips(shellOf(box), inside).strips).toEqual([])
  })
})
