/**
 * MOD-2: a GLB of the whole building holds every kind of site thing as a node of its own kind,
 * in a material of its own: `hedge_`, `lawn_`, `planting_`, `courtyard_`, `deck_`, `light_` and
 * the rest, with the materials `grass`, `hedge` and `soil`. A paved area round a pool is open
 * over its water in the file too.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../../types/floorplan'
import { SITE_THING_SHAPES, type SiteThing } from '../../../types/floorplan'
import { exportPlan } from '../../../export/planExport'
import { SITE_THING_PARTS } from '../../siteScene'
import { MESH_MATERIALS, siteMaterial } from '../mesh'
import { parseGlb, readMeshes, samplePlan, type Glb } from './glb-reader'

const ids = { projectId: 'p', projectName: 'Plot', now: new Date(0) }
const KINDS = Object.keys(SITE_THING_SHAPES) as SiteThing['kind'][]

/** One thing of each kind, named by its kind, in its own place. */
function thingOf(kind: SiteThing['kind'], i: number): SiteThing {
  const x = 20 + (i % 6) * 12
  const y = -40 + Math.floor(i / 6) * 12
  const shape = SITE_THING_SHAPES[kind]
  const id = `t-${kind}`
  if (shape === 'point') return { id, kind, at: [x, y] } as SiteThing
  if (shape === 'line') return { id, kind, points: kind === 'gate' ? [[x, y], [x + 2, y]] : [[x, y], [x + 8, y]] } as SiteThing
  if (shape === 'strip') return { id, kind, points: [[x, y], [x + 8, y]], width: 3 } as SiteThing
  return { id, kind, points: [[x, y], [x + 6, y], [x + 6, y + 4], [x, y + 4]] } as SiteThing
}

function everyKind(): FloorPlan {
  return { ...samplePlan(), site: { ground: 0, things: KINDS.map(thingOf) } } as FloorPlan
}

const glbOf = (plan: FloorPlan): Glb => parseGlb(exportPlan(plan, 'glb', ids).data as Uint8Array)
type Node = NonNullable<Glb['json']['nodes']>[number]
const nodes = (glb: Glb): Node[] => glb.json.nodes as Node[]
const siteNodes = (glb: Glb): string[] => {
  const root = nodes(glb)[glb.json.scenes![0]!.nodes![0]!]!
  const site = root.children!.map((i) => nodes(glb)[i]!).find((n) => n.name === 'site')!
  return site.children!.map((i) => nodes(glb)[i]!.name as string)
}
const materialOfMesh = (glb: Glb, name: string): string => {
  const mesh = glb.json.meshes!.find((m) => (m as { name?: string }).name === name) as { primitives: { material: number }[] }
  return (glb.json.materials![mesh.primitives[0]!.material] as { name: string }).name
}

describe('every kind of site thing in a GLB', () => {
  it('writes a node of its own kind for each, named by the kind and the thing\'s id', () => {
    const names = siteNodes(glbOf(everyKind()))
    for (const kind of KINDS) {
      for (const part of SITE_THING_PARTS[kind]) expect(names, `${kind}: ${part}`).toContain(`${part}_t-${kind}`)
    }
    for (const prefix of ['hedge_', 'lawn_', 'planting_', 'courtyard_', 'deck_', 'light_']) expect(names.some((n) => n.startsWith(prefix)), prefix).toBe(true)
  })

  it('gives each kind a material of its own, a pond\'s water not a pool\'s', () => {
    const glb = glbOf(everyKind())
    const materials = new Map<string, string>()
    for (const kind of KINDS) {
      if (kind === 'other') continue
      const own = SITE_THING_PARTS[kind][0]!
      materials.set(kind, materialOfMesh(glb, `${own}_t-${kind}`))
      expect(materials.get(kind), kind).toBe(siteMaterial(own))
    }
    expect(new Set(materials.values()).size).toBe(materials.size)
    expect(materialOfMesh(glb, 'pond_t-pond')).toBe('pond')
    expect(materialOfMesh(glb, 'water_t-pool')).toBe('water')
    expect(materialOfMesh(glb, 'trunk_t-tree')).not.toBe(materialOfMesh(glb, 'crown_t-tree'))
    expect(materialOfMesh(glb, 'lawn_t-lawn')).toBe('grass')
    expect(materialOfMesh(glb, 'hedge_t-hedge')).toBe('hedge')
    expect(materialOfMesh(glb, 'planting_t-planting')).toBe('soil')
    const named = new Set(glb.json.materials!.map((m) => (m as { name: string }).name))
    for (const name of ['grass', 'hedge', 'soil']) expect(named.has(name), name).toBe(true)
  })

  it('names every material in the table once', () => {
    const names = MESH_MATERIALS.map((m) => m.name as string)
    expect(new Set(names).size).toBe(names.length)
  })

  it('has a mesh with points for each node, none empty', () => {
    const glb = glbOf(everyKind())
    const meshes = readMeshes(glb)
    for (const name of siteNodes(glb).filter((n) => n !== 'ground_site')) expect(meshes.find((m) => m.name === name)?.points.length ?? 0, name).toBeGreaterThan(0)
  })

  it('draws paving open over the water inside it', () => {
    const plan = {
      ...samplePlan(),
      site: {
        ground: 0,
        things: [
          { id: 'yard', kind: 'paving', points: [[20, 0], [30, 0], [30, 10], [20, 10]] },
          { id: 'pool', kind: 'pool', points: [[23, 3], [27, 3], [27, 7], [23, 7]] }
        ]
      }
    } as FloorPlan
    const meshes = readMeshes(glbOf(plan))
    const yard = meshes.find((m) => m.name === 'paving_yard')!
    // No point of the top face lies inside the pool's edge: it is open there.
    const top = yard.points.filter((p) => p.y > 0.01)
    expect(top.some((p) => Math.abs(p.x - 23) < 1e-4 || Math.abs(p.x - 27) < 1e-4)).toBe(true)
    // Its triangles together cover 100 - 16 square metres on top.
    let area = 0
    for (const [i, j, k] of yard.triangles) {
      const [a, b, c] = [yard.points[i]!, yard.points[j]!, yard.points[k]!]
      if (a.y > 0.01 && b.y > 0.01 && c.y > 0.01) area += Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2
    }
    expect(area).toBeCloseTo(100 - 16, 2)
  })
})
