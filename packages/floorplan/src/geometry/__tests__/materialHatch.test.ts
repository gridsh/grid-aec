import { describe, expect, it } from 'vitest'
import type { Vec2 } from '../vec2'
import { hatchLines } from '../detail'
import { MATERIAL_HATCHES, hatchesToldApart, materialHatch, materialHatched, type MaterialHatch } from '../materialHatch'
import { buildFloorPlan } from '../floorplan'
import { toDxf } from '../export/dxf'
import { exportPlan } from '../../export/planExport'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { dxfProblems, modelEntities, valueOf, valuesOf } from '../export/__tests__/dxf-reader'

/**
 * VEW-120: the wall materials' hatches. Each can be told apart from every other on a thin wall
 * running either way, the pictures and the DXF draw the same one for a material, and the DXF
 * writes each hatched wall's pattern on a layer of its own.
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

/** A room of brick outside walls, a block wall across it and a stud partition, the last two 100 mm. */
function plan(): FloorPlan {
  return parseFloorPlan({
    version: '1',
    units: 'm',
    title: 'Hatch house',
    types: {
      walls: [
        { id: 'brick', name: 'Brick wall', material: 'Brick' },
        { id: 'block', name: 'Block wall', material: 'Block' },
        { id: 'stud', name: 'Stud partition', material: 'Plasterboard' }
      ]
    },
    walls: [
      { id: 'w1', start: [0, 0], end: [9, 0], thickness: 0.3, height: 2.7, kind: 'exterior', wallType: 'brick' },
      { id: 'w2', start: [9, 0], end: [9, 4], thickness: 0.3, height: 2.7, kind: 'exterior', wallType: 'brick' },
      { id: 'w3', start: [9, 4], end: [0, 4], thickness: 0.3, height: 2.7, kind: 'exterior', wallType: 'brick' },
      { id: 'w4', start: [0, 4], end: [0, 0], thickness: 0.3, height: 2.7, kind: 'exterior', wallType: 'brick' },
      { id: 'w5', start: [3, 0], end: [3, 4], thickness: 0.1, height: 2.7, kind: 'interior', wallType: 'block' },
      { id: 'w6', start: [6, 0], end: [6, 4], thickness: 0.1, height: 2.7, kind: 'partition', wallType: 'stud' }
    ],
    rooms: [
      { id: 'r1', name: 'Living', boundary: ['w1', 'w5', 'w3', 'w4'] },
      { id: 'r2', name: 'Kitchen', boundary: ['w1', 'w6', 'w3', 'w5'] },
      { id: 'r3', name: 'Bedroom', boundary: ['w1', 'w2', 'w3', 'w6'] }
    ],
    openings: []
  })
}

const text = (data: string | Uint8Array): string => (typeof data === 'string' ? data : new TextDecoder().decode(data))

describe('the wall materials\' hatches in the DXF (VEW-120)', () => {
  it('writes each wall of a material as a pattern hatch over its fill, on its own layer, with its material\'s hatch', () => {
    const dxf = toDxf(buildFloorPlan(plan()), { materials: ['Brick', 'Block', 'Plasterboard'], scale: 50 })
    expect(dxfProblems(dxf)).toEqual([])
    const hatches = modelEntities(dxf, 'HATCH').filter((e) => e.layer === 'GRID-WALLS-HATCH')
    expect(hatches).toHaveLength(6)
    const byWall = new Map(hatches.map((e) => [valuesOf(e, 1000).at(-1)!, e]))
    expect([...byWall.keys()].sort()).toEqual(['w1', 'w2', 'w3', 'w4', 'w5', 'w6'])
    for (const e of hatches) {
      expect(valueOf(e, 2)).toBe('_USER')
      expect(valueOf(e, 70)).toBe('0')
      expect(valueOf(e, 76)).toBe('0')
    }
    // Brick diagonal, block crossed, plasterboard squared, each 1.5 mm apart on paper at 1:50.
    const pattern = (id: string): { angles: number[]; spacing: number; crossed: string | undefined } => {
      const e = byWall.get(id)!
      return { angles: valuesOf(e, 53).map(Number), spacing: Number(valueOf(e, 41)), crossed: valueOf(e, 77) }
    }
    expect(pattern('w1')).toEqual({ angles: [45], spacing: 0.075, crossed: '0' })
    expect(pattern('w5')).toEqual({ angles: [45, -45], spacing: 0.075, crossed: '1' })
    expect(pattern('w6')).toEqual({ angles: [0, 90], spacing: 0.075, crossed: '1' })
    // The fill stays solid, under the hatches.
    const fills = modelEntities(dxf, 'HATCH').filter((e) => e.layer === 'GRID-WALLS-FILL')
    expect(fills.length).toBeGreaterThan(0)
    expect(fills.every((e) => valueOf(e, 2) === 'SOLID')).toBe(true)
  })

  it('takes the plan\'s order of materials when the plan is exported, as the pictures do', () => {
    const reordered: FloorPlan = { ...plan(), types: { walls: [...plan().types!.walls!].reverse() } }
    const dxf = text(exportPlan(reordered, 'dxf', { projectId: 'hatch', projectName: 'Hatch house', now: new Date('2026-12-01T12:00:00.000Z') }).data)
    const stud = modelEntities(dxf, 'HATCH').find((e) => e.layer === 'GRID-WALLS-HATCH' && valuesOf(e, 1000).includes('w6'))!
    // Plasterboard is first in the reversed list: the diagonal.
    expect(valuesOf(stud, 53).map(Number)).toEqual([45])
  })

  it('writes no pattern hatch for a plan with no materials', () => {
    const bare = structuredClone(plan()) as { types?: unknown; walls: { wallType?: string }[] }
    delete bare.types
    for (const one of bare.walls) delete one.wallType
    expect(modelEntities(toDxf(buildFloorPlan(bare as unknown as FloorPlan)), 'HATCH').some((e) => e.layer === 'GRID-WALLS-HATCH')).toBe(false)
  })
})
