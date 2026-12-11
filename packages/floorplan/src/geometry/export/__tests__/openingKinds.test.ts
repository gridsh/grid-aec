/**
 * CNT-14 (done when 3): the 3D files show each door's and window's glass, frame and leaves, the
 * leaves hung from the face of the wall the door opens toward.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Opening } from '../../plan'
import { buildScene } from '../../scene3d'
import { toObj } from '../obj'
import { toGlb } from '../gltf'
import { parseGlb, readMeshes } from './glb-reader'

/** One 6 m wall along +x, 0.3 m thick, with a door opening north (to its left face) and a window. */
function plan(door: Partial<Opening> = {}, window: Partial<Opening> = {}): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [{ id: 'w', start: [0, 0], end: [6, 0], thickness: 0.3, height: 2.7, kind: 'exterior' }],
    rooms: [],
    openings: [
      { id: 'd', wall: 'w', type: 'door', offset: 0.5, width: 0.9, sill: 0, height: 2.1, hinge: 'start', swing: 'left', ...door },
      { id: 'win', wall: 'w', type: 'window', offset: 3, width: 1.2, sill: 0.9, height: 1.2, ...window }
    ]
  } as FloorPlan
}

describe('OBJ and GLB', () => {
  it('hold each door\'s frame and leaf and each window\'s frame and glass, as objects of their own', () => {
    const obj = toObj(buildScene(plan()))
    const objects = obj.split('\n').filter((line) => line.startsWith('o ')).map((line) => line.slice(2))
    expect(objects).toEqual(['wall_w', 'frame_d', 'leaf_d', 'frame_win', 'glass_win'])
  })

  it('hangs the door\'s leaf from the face of the wall it opens toward, in the GLB as in the scene', () => {
    for (const [swing, face] of [['left', 0.15], ['right', -0.15]] as const) {
      const meshes = readMeshes(parseGlb(toGlb(buildScene(plan({ swing })))))
      const leaf = meshes.find((m) => m.name === 'leaf_d')!
      // glTF is Y up: plan y is -z.
      const ys = leaf.points.map((p) => -p.z)
      expect(swing === 'left' ? Math.max(...ys) : Math.min(...ys)).toBeCloseTo(face, 6)
      expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(0.04, 6)
    }
  })

  it('draws the glass in a material of its own, seen through, and writes none when there is no glass', () => {
    const glb = parseGlb(toGlb(buildScene(plan())))
    const materials = glb.json.materials as { name?: string; alphaMode?: string }[]
    const glass = (glb.json.meshes as { name?: string; primitives: { material?: number }[] }[]).find((m) => m.name === 'glass_win')!
    expect(materials[glass.primitives[0]!.material!]).toMatchObject({ name: 'glass', alphaMode: 'BLEND' })
    // VEW-73: every other material is its kind's, and none is seen through.
    for (const material of materials) if (material.name !== 'glass') expect(material.alphaMode).toBeUndefined()
    const noWindow = { ...plan(), openings: [plan().openings[0]!] }
    const left = parseGlb(toGlb(buildScene(noWindow))).json.materials as { name?: string }[]
    expect(left.map((m) => m.name)).not.toContain('glass')
  })

  it('gives a pair two leaves, a sliding door two leaves in the wall, and a fixed window glass with no sash', () => {
    const leaves = (door: Partial<Opening>): number => buildScene(plan(door)).openings[0]!.parts.filter((p) => p.part === 'leaf').length
    expect(leaves({ width: 1.6, kind: 'double' })).toBe(2)
    expect(leaves({ width: 2.4, kind: 'sliding' })).toBe(2)
    // WRT-104: a double-acting door's one leaf hangs in the middle of the wall, whatever face is said.
    const both = buildScene(plan({ kind: 'double-acting' })).openings[0]!.parts.filter((p) => p.part === 'leaf')
    expect(both).toHaveLength(1)
    const ys = both[0]!.outline.map((p) => p.y)
    expect(Math.min(...ys) + Math.max(...ys)).toBeCloseTo(0, 9)
    const fixed = buildScene(plan({}, { kind: 'fixed' })).openings[1]!
    expect(fixed.parts.map((p) => p.part)).toEqual(['frame', 'frame', 'frame', 'frame', 'glass'])
  })
})
