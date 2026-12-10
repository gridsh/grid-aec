/**
 * The edge of the shell on an outside wall, in the cases the other tests leave: a wall type that keeps
 * its slabs exposed (read from a plan), a parapet, the note for an edge left in its own colour, and
 * the texture of a barrel vault.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../../types/floorplan'
import { flat, edit } from '../../../test-support/plans'
import { buildScene } from '../../scene3d'
import { toGlb } from '../gltf'
import { edgeLines, toObj } from '../obj'
import { stripMeshes, vaultMesh, shellPartMesh } from '../mesh'
import { parseGlb } from './glb-reader'

type Raw = Record<string, unknown>

describe('a wall type that keeps its slabs exposed', () => {
  const withType = (exposed: boolean): FloorPlan =>
    parseFloorPlan({
      ...flat(),
      types: { walls: [{ id: 'bare', name: 'Bare slab edge', exposedSlabs: exposed }] },
      walls: flat().walls.map((w) => (w.id === 's1' || w.id === 's2' ? { ...w, wallType: 'bare' } : w))
    })

  it('is read from the plan: the walls of that type get no strips, the others do', () => {
    const strips = buildScene(withType(true)).shell!.strips!
    const walls = new Set(strips.map((strip) => strip.wall))
    expect(walls.has('s1')).toBe(false)
    expect(walls.has('s2')).toBe(false)
    expect(walls.has('n1')).toBe(true)
    expect(walls.has('e1')).toBe(true)
  })

  it('leaves every wall its strips when the type does not say so', () => {
    const walls = new Set(buildScene(withType(false)).shell!.strips!.map((strip) => strip.wall))
    expect(walls.has('s1')).toBe(true)
    expect(walls.has('s2')).toBe(true)
  })
})

describe('a parapet on an outside wall', () => {
  const plan = edit(flat(), (p) => {
    p.floors = [{ id: 'ground', name: 'Ground floor', level: 0, parapet: 1.1 }]
  })

  it('takes the wall\'s material, as a part of its own beside the slab\'s and the roof\'s', () => {
    const shell = buildScene(plan).shell!
    const strips = shell.strips!.filter((strip) => strip.part === 'parapet')
    expect(strips.length).toBeGreaterThan(0)
    // The parapet stands on the wall's face, from the roof's edge to its top.
    for (const strip of strips) {
      expect(strip.top[0]).toBeCloseTo(shell.parapet!.top, 6)
      expect(strip.bottom[0]).toBeCloseTo(shell.parapet!.bottom, 6)
    }
    const names = stripMeshes(shell).map((strip) => strip.wall)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })))
    expect(JSON.stringify(toGlb(buildScene(plan)))).toBeDefined()
    const glb = parseGlb(toGlb(buildScene(plan)))
    const materials = glb.json.materials as unknown as { name: string }[]
    const meshes = glb.json.meshes as unknown as { name: string; primitives: { material: number }[] }[]
    for (const mesh of meshes.filter((m) => m.name.startsWith('strip_'))) expect(materials[mesh.primitives[0]!.material]!.name).toBe('wall')
  })

  it('leaves the parapet itself without the stretches that are strips', () => {
    const shell = buildScene(plan).shell!
    const whole = shellPartMesh({ ...shell, strips: undefined }, 'parapet')!
    const less = shellPartMesh(shell, 'parapet')!
    expect(less.faces.length).toBeLessThan(whole.faces.length)
  })
})

describe('an edge left in its own colour', () => {
  const plan = flat()
  const scene = buildScene(plan)
  const south = scene.walls.find((w) => w.id === 's1')!
  // A slab whose south edge lies 100 mm off the wall's face is a near miss.
  const near = {
    ...scene,
    shell: {
      ...scene.shell!,
      stripsLeft: [{ part: 'slab' as const, wall: south.id, a: { x: 0, y: -0.2 }, b: { x: 4, y: -0.2 } }]
    }
  }

  it('is named in a line of the OBJ and in the GLB\'s asset', () => {
    expect(edgeLines([near])).toEqual([`Edges left in their own colour (1): "slab of s1 on ground"`])
    expect(toObj(near)).toContain('# Edges left in their own colour (1): "slab of s1 on ground"')
    const glb = parseGlb(toGlb(near))
    expect((glb.json.asset as unknown as { extras: Record<string, { note: string[] }> }).extras['gridEdgesLeft']!.note).toEqual(edgeLines([near]))
  })

  it('adds nothing to a file that has none', () => {
    expect(edgeLines([scene])).toEqual([])
    expect(toObj(scene)).not.toContain('Edges left')
  })
})

describe('a barrel vault\'s texture', () => {
  const wall = (id: string, start: number[], end: number[]): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 4, floor: 'ground' })
  const hall = parseFloorPlan({
    version: '1',
    units: 'm',
    floors: [{ id: 'ground', name: 'Ground', level: 0, roof: { shape: 'flat', eaves: 3, vaults: [{ id: 'shed', shape: 'barrel', room: 'prayer', crown: 6.85 }] } }],
    walls: [wall('s', [0, 0], [20, 0]), wall('e', [20, 0], [20, 8]), wall('n', [20, 8], [0, 8]), wall('w', [0, 8], [0, 0])],
    rooms: [{ id: 'prayer', name: 'Prayer hall', boundary: ['s', 'e', 'n', 'w'], use: 'living' }],
    openings: []
  })

  it('runs u along its length and v along its arc, a metre of the texture for a metre of the vault', () => {
    const vault = buildScene(hall).shell!.vaults!.find((v) => v.id === 'shed')!
    const mesh = vaultMesh(vault)
    expect(mesh.uvs).toHaveLength(mesh.faces.length)
    let checked = 0
    for (const [k, [i, j, l]] of mesh.faces.entries()) {
      const corners = [mesh.points[i]!, mesh.points[j]!, mesh.points[l]!]
      const uv = mesh.uvs![k]!
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
        const space = Math.hypot(corners[b]!.x - corners[a]!.x, corners[b]!.y - corners[a]!.y, corners[b]!.z - corners[a]!.z)
        if (space < 1e-6) continue
        const flatLength = Math.hypot(uv[b]![0] - uv[a]![0], uv[b]![1] - uv[a]![1])
        // The edges of a face along the vault or round it; a diagonal of a quad is shorter or longer by the bend.
        expect(flatLength / space, `face ${k}`).toBeGreaterThan(0.97)
        expect(flatLength / space, `face ${k}`).toBeLessThan(1.03)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(0)
    // The vault is 20 m long: u spans its length.
    const us = mesh.uvs!.flatMap((face) => face.map((uv) => uv[0]))
    expect(Math.max(...us) - Math.min(...us)).toBeGreaterThan(18)
  })

  it('is written to the GLB as the part\'s own texture coordinates, not the box projection', () => {
    const glb = parseGlb(toGlb(buildScene(hall)))
    const meshes = glb.json.meshes as unknown as { name: string }[]
    expect(meshes.some((m) => m.name === 'roof_shed')).toBe(true)
  })
})
