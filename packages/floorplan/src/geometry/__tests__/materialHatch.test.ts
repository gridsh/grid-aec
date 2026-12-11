import { describe, expect, it } from 'vitest'
import type { Vec2 } from '../vec2'
import { hatchLines } from '../detail'
import { MATERIAL_HATCHES, hatchesToldApart, materialHatch, materialHatched, type MaterialHatch } from '../materialHatch'

/**
 * VEW-120: the wall materials' hatches. Each can be told apart from every other on a thin wall
 * running either way.
 */

/** A wall 1 m long and `thickness` thick, along x or along y, as a ring. */
function wall(thickness: number, along: 'x' | 'y'): Vec2[] {
  const ring = [
    { x: 0.37, y: 0.21 },
    { x: 1.37, y: 0.21 },
    { x: 1.37, y: 0.21 + thickness },
    { x: 0.37, y: 0.21 + thickness }
  ]
  return along === 'x' ? ring : ring.map((p) => ({ x: p.y, y: p.x }))
}

/** The lines of each family of a hatch across a ring, at a spacing in metres. */
const families = (hatch: MaterialHatch, ring: readonly Vec2[], spacing: number): number[] => hatch.angles.map((angle) => hatchLines(ring, spacing * hatch.spacing, (angle * Math.PI) / 180).length)

describe('the wall materials\' hatches (VEW-120)', () => {
  it('tells every hatch apart from every other', () => {
    const pairs = MATERIAL_HATCHES.flatMap((a, i) => MATERIAL_HATCHES.slice(i + 1).map((b, j) => ({ a: i, b: i + 1 + j, apart: hatchesToldApart(a, b) })))
    expect(pairs.filter((pair) => !pair.apart)).toEqual([])
  })

  it('does not tell a hatch from its mirror image or its quarter turn, which read the same on a wall', () => {
    expect(hatchesToldApart({ angles: [45], spacing: 1 }, { angles: [-45], spacing: 1 })).toBe(false)
    expect(hatchesToldApart({ angles: [0], spacing: 1 }, { angles: [90], spacing: 1 })).toBe(false)
    expect(hatchesToldApart({ angles: [30], spacing: 1 }, { angles: [60], spacing: 1 })).toBe(false)
    expect(hatchesToldApart({ angles: [45], spacing: 1 }, { angles: [45, -45], spacing: 1 })).toBe(true)
    expect(hatchesToldApart({ angles: [45], spacing: 1 }, { angles: [45], spacing: 0.5 })).toBe(true)
    expect(hatchesToldApart({ angles: [45, -45], spacing: 1 }, { angles: [0, 90], spacing: 1 })).toBe(true)
  })

  it('draws lines of every family across a 100 mm wall at 1:50, either way it runs', () => {
    // 1.5 mm apart on paper at 1:50, the technical look's spacing.
    const spacing = (1.5 * 50) / 1000
    for (const along of ['x', 'y'] as const) {
      for (const hatch of MATERIAL_HATCHES) expect(families(hatch, wall(0.1, along), spacing).every((count) => count > 0), `${hatch.angles.join(',')} x${hatch.spacing} along ${along}`).toBe(true)
    }
  })

  it('gives a material its hatch by its place in the plan\'s list, in turn, and none to one not listed', () => {
    const materials = ['Brick', 'Block', 'Plasterboard']
    expect(materialHatch(materials, 'Block')).toBe(MATERIAL_HATCHES[1])
    expect(materialHatch(materials, 'Plasterboard', MATERIAL_HATCHES.slice(0, 2))).toBe(MATERIAL_HATCHES[0])
    expect(materialHatch(materials, 'Glass')).toBeNull()
    expect(materialHatch(materials, 'Brick', [])).toBeNull()
  })

  it('hatches only a cut wall of a listed material that stands', () => {
    const materials = ['Brick']
    expect(materialHatched({ virtual: false, material: 'Brick' }, materials)).toBe(true)
    expect(materialHatched({ virtual: false, material: 'Glass' }, materials)).toBe(false)
    expect(materialHatched({ virtual: false }, materials)).toBe(false)
    expect(materialHatched({ virtual: false, material: 'Brick', low: true }, materials)).toBe(false)
    expect(materialHatched({ virtual: false, material: 'Brick', railing: true }, materials)).toBe(false)
    expect(materialHatched({ virtual: false, material: 'Brick', phase: 'demolished' }, materials)).toBe(false)
    expect(materialHatched({ virtual: false, material: 'Brick', phase: 'new' }, materials)).toBe(true)
  })
})
