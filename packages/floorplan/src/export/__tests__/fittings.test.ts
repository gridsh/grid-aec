/**
 * The 3D export carries what the plan states: its build-ups on the outside walls of a GLB, a roofed
 * porch on its posts, a kitchen run's parts, and the sizes Grid chose where the plan states none.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../../types/floorplan'
import { compileRoomsText } from '../../rooms/compile'
import { parseGlb, readMeshes, samplePlan } from '../../geometry/export/__tests__/glb-reader'
import { exportPlan } from '../planExport'

type Raw = Record<string, unknown>

const ids = { projectName: 'House' }

const BRICK: Raw = {
  id: 'brick',
  name: 'Brick and block',
  layers: [{ material: 'Red brick', thickness: 0.1 }, { material: 'Blockwork', thickness: 0.1 }]
}

/** A 7 m by 5 m living room in brick and block, with a roofed porch 3.5 m deep south of it. */
function houseWithPorch(): FloorPlan {
  const compiled = compileRoomsText(
    ['walls outside 0.3 inside 0.1 height 2.8', 'room living "Living room" living 7.0 x 5.0 at 0,0', 'room lanai "Lanai" - 6.0 x 3.5 south of living outdoor porch edge wall'].join('\n')
  ).plan as Raw
  return parseFloorPlan({
    ...compiled,
    buildUps: [BRICK],
    types: { walls: [{ id: 'brick', name: 'Brick', buildUp: 'brick' }] },
    walls: (compiled['walls'] as Raw[]).map((w) => ({ ...w, wallType: 'brick' }))
  })
}

/** Material names a mesh's primitives use, from the file. */
function materialsOf(glb: ReturnType<typeof parseGlb>, meshName: string): string[] {
  const names = (glb.json.materials as { name: string }[]).map((m) => m.name)
  const mesh = (glb.json.meshes as unknown as { name: string; primitives: { material: number }[] }[]).find((m) => m.name === meshName)
  if (mesh === undefined) throw new Error(`no mesh ${meshName}: ${JSON.stringify((glb.json.meshes as unknown as { name: string }[]).map((m) => m.name))}`)
  return mesh.primitives.map((p) => names[p.material]!)
}

describe('a GLB of a plan with build-ups', () => {
  const plan = houseWithPorch()
  const glb = parseGlb(exportPlan(plan, 'glb', ids).data as Uint8Array)
  const names = (glb.json.materials as { name: string }[]).map((m) => m.name)

  it('names the layers of the walls\' build-up as materials, brick outside and blockwork inside', () => {
    expect(names).toContain('layer_Red_brick')
    expect(names).toContain('layer_Blockwork')
    const meshNames = (glb.json.meshes as unknown as { name: string }[]).map((m) => m.name)
    const outside = meshNames.filter((n) => n.startsWith('wall_'))
    expect(outside.length).toBeGreaterThanOrEqual(4)
    // Some wall carries the brick face and the blockwork face together.
    expect(outside.some((n) => materialsOf(glb, n).includes('layer_Red_brick') && materialsOf(glb, n).includes('layer_Blockwork'))).toBe(true)
  })

  it('leaves a porch\'s floor in the plain floor material', () => {
    const lanai = (glb.json.meshes as unknown as { name: string }[]).map((m) => m.name).find((n) => n.startsWith('floor_') && n.includes('lanai'))
    expect(lanai).toBeDefined()
    expect(materialsOf(glb, lanai!)).toEqual(['floor'])
  })

  it('stands the porch on posts, as the 3D view does, in the GLB and the OBJ', () => {
    const posts = (glb.json.nodes as { name?: string }[]).filter((n) => (n.name ?? '').startsWith('column_post')).length
    expect(posts).toBeGreaterThanOrEqual(4)
    const obj = String(exportPlan(plan, 'obj', ids).data)
    expect(obj.split('\n').filter((l) => l.startsWith('o column_post')).length).toBeGreaterThanOrEqual(4)
  })

  it('leaves the OBJ without the layers: it holds the plain materials', () => {
    const obj = exportPlan(plan, 'obj', ids)
    expect(String(obj.materials)).not.toContain('layer_')
  })
})

describe('a GLB of a plan with no build-ups', () => {
  it('draws one primitive for each mesh of the sample house', () => {
    const glb = parseGlb(exportPlan(samplePlan() as FloorPlan, 'glb', ids).data as Uint8Array)
    for (const mesh of glb.json.meshes as { primitives: unknown[] }[]) expect(mesh.primitives).toHaveLength(1)
    expect(readMeshes(glb).length).toBeGreaterThan(0)
  })
})

describe('the sizes Grid chose for a kitchen run', () => {
  const run = (id: string, at: number[], extra: Raw = {}): Raw => ({ id, kind: 'kitchen-run', at, size: [2, 0.6], height: 0.9, run: { units: [{ width: 1, kind: 'sink' }, { width: 1 }] }, ...extra })
  const room = (items: Raw[]): FloorPlan => {
    const wall = (id: string, start: number[], end: number[]): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 2.6 })
    return parseFloorPlan({
      floors: [{ id: 'ground', name: 'Ground', level: 0 }],
      walls: [wall('s', [0, 0], [6, 0]), wall('e', [6, 0], [6, 6]), wall('n', [6, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
      rooms: [{ id: 'r', name: 'Room', boundary: ['s', 'e', 'n', 'w'], use: 'kitchen' }],
      openings: [],
      items
    })
  }

  it('lists a worktop thickness of 40 mm once for two runs that state none, in a GLB', () => {
    const made = exportPlan(room([run('a', [2, 0.3]), run('b', [2, 3])]), 'glb', ids)
    const thickness = made.fallbacks!.filter((use) => use.name === 'worktopThickness')
    expect(thickness).toEqual([{ name: 'worktopThickness', metres: 0.04, fittings: ['run:a', 'run:b'] }])
    expect(made.fallbacks!.map((use) => use.name).sort()).toEqual(['cutoutMargin', 'plinthHeight', 'plinthRecess', 'worktopThickness'])
  })

  it('lists none in an OBJ, which draws no fittings, and only the plinth\'s recess where the run states the rest', () => {
    const plan = room([run('a', [2, 0.3])])
    expect(exportPlan(plan, 'obj', ids).fallbacks).toBeUndefined()
    const stated = room([run('a', [2, 0.3], { run: { units: [{ width: 1 }, { width: 1 }], worktop: { thickness: 0.03 }, plinth: 0.12 } })])
    expect(exportPlan(stated, 'glb', ids).fallbacks!.map((use) => use.name)).toEqual(['plinthRecess'])
  })
})
