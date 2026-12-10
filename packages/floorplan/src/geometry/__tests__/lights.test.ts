/**
 * CNT-70: the light kinds, a ceiling light, a pendant and a wall light: points with a mounting
 * height, drawn and keyed, raised in 3D, written to IFC as light fixtures and to a GLB as
 * punctual lights.
 */
import { describe, expect, it } from 'vitest'
import { LIGHT_KINDS, POINT_KINDS, SERVICE_KINDS, parseFloorPlan, readItemKind, type Item } from '../../types/floorplan'
import { builtInItem } from '../../library/builtIn'
import { say } from '../../messages/say'
import { flat } from '../../test-support/plans'
import type { FloorPlan } from '../plan'
import { hangsFromCeiling, isLightKind, itemLight } from '../lightKinds'
import { isPointKind, itemIfcType, itemKindDefinition, itemKinds, takesFloor } from '../itemKinds'
import { itemSolid, itemSymbol } from '../items'
import { validatePlan } from '../validate'
import { buildScene } from '../scene3d'
import { toIfc } from '../export/ifc'
import { toGlb } from '../export/gltf'
import { parseGlb } from '../export/__tests__/glb-reader'

const ceiling: Item = { id: 'l-hall', kind: 'ceiling-light', at: [2, 2], size: [0.3, 0.3], height: 0.1, elevation: 2.6 }
const pendant: Item = { id: 'l-kitchen', kind: 'pendant-light', at: [7, 2], size: [0.4, 0.4], height: 0.7, elevation: 2 }
const wall: Item = { id: 'l-bed', kind: 'wall-light', at: [0.15, 6], size: [0.25, 0.15], height: 0.25, elevation: 1.8, turn: -90 }

type Doc = {
  extensionsUsed?: string[]
  extensions?: { KHR_lights_punctual: { lights: { name: string; type: string; intensity: number; extras?: { gridLumens: number } }[] } }
  nodes: { name?: string; translation?: number[]; extensions?: { KHR_lights_punctual?: { light: number } } }[]
}

describe('the light kinds (CNT-70)', () => {
  it('are points that take no floor, each with its own symbol, a solid, a library entry and its words', () => {
    const shapes = new Set<string>()
    for (const kind of LIGHT_KINDS) {
      expect(itemKindDefinition(kind)?.group, kind).toBe('point')
      expect(isPointKind(kind) && isLightKind(kind), kind).toBe(true)
      expect(takesFloor(kind), kind).toBe(false)
      const item: Item = { id: kind, kind, at: [0, 0], size: [0.4, 0.4], height: 0.5, elevation: 2 }
      shapes.add(JSON.stringify(itemSymbol(item)))
      const solid = itemSolid(item)
      expect(Math.min(...solid.map((b) => b.bottom)), kind).toBeCloseTo(2, 9)
      expect(Math.max(...solid.map((b) => b.top)), kind).toBeCloseTo(2.5, 9)
      expect(builtInItem(kind)?.kind, kind).toBe(kind)
      expect(itemIfcType(kind), kind).toEqual({ type: 'IFCLIGHTFIXTURETYPE', predefined: 'POINTSOURCE' })
      for (const key of [`kind.about.${kind}`, `drawing.key.point.${kind}`, `issue.part.item.${kind}`, `issue.part.Item.${kind}`, `describe.fixture.${kind}.one`, `describe.fixture.${kind}.many`] as const) {
        expect(say('en', key as Parameters<typeof say>[1], { id: 'x', count: 2 }), key).not.toBe(key)
        expect(say('es', key as Parameters<typeof say>[1], { id: 'x', count: 2 }), key).not.toBe(key)
      }
    }
    expect(shapes.size).toBe(LIGHT_KINDS.length)
    // SHT-73: the electrical points after them.
    expect(itemKinds('point')).toEqual([...POINT_KINDS, ...LIGHT_KINDS, ...SERVICE_KINDS])
    expect(LIGHT_KINDS.filter(hangsFromCeiling)).toEqual(['ceiling-light', 'pendant-light'])
    expect(say('en', 'line.item/unknown-kind.needed')).toContain('"wall-light"')
  })

  it('reads a lamp, a light, a downlight, a chandelier and a sconce as lights', () => {
    expect(['light', 'Lamp', 'downlight', 'chandelier', 'Sconce', 'pendant light'].map(readItemKind)).toEqual(['ceiling-light', 'ceiling-light', 'ceiling-light', 'pendant-light', 'wall-light', 'pendant-light'])
    const plan = parseFloorPlan({ ...flat(), items: [{ id: 'l1', kind: 'lamp', at: [2, 2], size: [0.3, 0.3], height: 0.1, elevation: 2.6 }] })
    expect(plan.items![0]!.kind).toBe('ceiling-light')
    expect(validatePlan(plan).issues.filter((issue) => issue.code === 'item/unknown-kind')).toEqual([])
  })

  it('stands on a wall or over another item without a word of where it stands, but not above its ceiling', () => {
    const items: Item[] = [ceiling, pendant, wall, { id: 'bed', kind: 'bed', at: [2, 6], size: [1.4, 2], height: 0.5 }, { ...pendant, id: 'over-bed', at: [2, 6] }]
    const plan: FloorPlan = { ...flat(), items }
    const issues = validatePlan(plan).issues.filter((issue) => issue.entity === 'item')
    expect(issues).toEqual([])
    const high: FloorPlan = { ...flat(), items: [{ ...ceiling, elevation: 3.5 }] }
    expect(validatePlan(high).issues.map((issue) => issue.code)).toContain('item/too-tall')
  })

  it('gives its light from its underside, or halfway up a wall light, with its output', () => {
    expect(itemLight(ceiling)).toEqual({ at: { x: 2, y: 2, z: 2.6 }, lumens: 800 })
    expect(itemLight(wall)).toEqual({ at: { x: 0.15, y: 6, z: 1.925 }, lumens: 400 })
    expect(itemLight({ kind: 'sofa', at: [0, 0], height: 1 })).toBeNull()
  })

  it('is written to IFC as a flow terminal typed by one light fixture type per kind', () => {
    const ifc = toIfc({ ...flat(), items: [ceiling, { ...ceiling, id: 'l-2', at: [3, 2] }, wall] })
    expect(ifc.match(/IFCFLOWTERMINAL\(/g)).toHaveLength(3)
    expect(ifc.match(/IFCLIGHTFIXTURETYPE\(/g)).toHaveLength(2)
    expect(ifc).toMatch(/IFCLIGHTFIXTURETYPE\([^;]*'ceiling-light','ceiling light',\.POINTSOURCE\.\);/)
  })

  it('is written to a GLB as a point light on its own node at its light\'s point, the sun after the lights', () => {
    const scene = buildScene({ ...flat(), items: [{ id: 'sofa', kind: 'sofa', at: [7, 6], size: [2, 0.9], height: 0.85 }, ceiling, wall] })
    expect(scene.items!.find((i) => i.id === 'l-hall')!.light).toEqual({ at: { x: 2, y: 2, z: 2.6 }, lumens: 800 })
    expect(scene.items!.find((i) => i.id === 'sofa')!.light).toBeUndefined()
    const doc = parseGlb(toGlb(scene)).json as unknown as Doc
    expect(doc.extensionsUsed).toEqual(['KHR_lights_punctual'])
    const lights = doc.extensions!.KHR_lights_punctual.lights
    expect(lights.map((l) => [l.name, l.type, l.extras?.gridLumens])).toEqual([
      ['item_l-hall', 'point', 800],
      ['item_l-bed', 'point', 400],
    ])
    expect(lights[0]!.intensity).toBeCloseTo(800 / (4 * Math.PI), 5)
    const node = doc.nodes.find((n) => n.name === 'item_l-hall')!
    expect(node.extensions?.KHR_lights_punctual?.light).toBe(0)
    // glTF's y is up and its z is the plan's -y.
    expect(node.translation).toEqual([2, 2.6, -2])
    expect(doc.nodes.find((n) => n.name === 'item_sofa')!.extensions).toBeUndefined()

    const sunny = parseGlb(toGlb(scene, { sun: { toward: [0, 1, 0], azimuth: 180, elevation: 90, date: '2026-06-21', time: '12:00', utcOffset: null } })).json as unknown as Doc
    const all = sunny.extensions!.KHR_lights_punctual.lights
    expect(all.map((l) => l.type)).toEqual(['point', 'point', 'directional'])
    expect(sunny.nodes.find((n) => n.name === 'sun')!.extensions?.KHR_lights_punctual?.light).toBe(2)
    expect(sunny.extensionsUsed).toEqual(['KHR_lights_punctual'])
  })

  it('writes no lights for a plan with none', () => {
    const doc = parseGlb(toGlb(buildScene({ ...flat(), items: [{ id: 'sofa', kind: 'sofa', at: [7, 6], size: [2, 0.9], height: 0.85 }] }))).json as unknown as Doc
    expect(doc.extensionsUsed).toBeUndefined()
    expect(doc.extensions).toBeUndefined()
  })
})
