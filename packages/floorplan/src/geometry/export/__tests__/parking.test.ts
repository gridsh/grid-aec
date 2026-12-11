/**
 * VEW-101: a car park's ramps and bays in every export: the OBJ and the GLB hold a solid each.
 * A plan with neither writes neither.
 */
import { describe, expect, it } from 'vitest'
import { exportPlan } from '../../../export/planExport'
import { basementCarPark } from '../../../test-support/parking'
import { helixRun } from '../../../rooms/parking'
import { parseGlb, readMeshes } from './glb-reader'

const options = { projectName: 'Car park' }

const text = (data: string | Uint8Array): string => (typeof data === 'string' ? data : new TextDecoder().decode(data))

const helixPlan = () =>
  basementCarPark({ ramps: [{ id: 'helix', name: 'Helix', from: 'B1', to: 'ground', width: 3.5, run: helixRun([13, 9], 5, 1, 270, false) }] })

describe('a car park\'s ramp and bays in the 3D files', () => {
  it('writes the ramp and each bay as an object of its own in the OBJ, in their materials', () => {
    const obj = text(exportPlan(basementCarPark(), 'obj', options).data)
    const lines = obj.split('\n')
    expect(lines.filter((line) => line === 'o ramp_ramp')).toHaveLength(1)
    expect(lines.filter((line) => line.startsWith('o bay_'))).toHaveLength(16)
    expect(lines[lines.indexOf('o ramp_ramp') + 1]).toBe('usemtl ramp')
    expect(lines[lines.indexOf('o bay_bay-1') + 1]).toBe('usemtl bay')
  })

  it('writes them in the GLB, the ramp rising from the basement to the ground floor, with their extras', () => {
    const glb = parseGlb(exportPlan(basementCarPark(), 'glb', options).data as Uint8Array)
    const ramp = readMeshes(glb).find((m) => m.name === 'ramp_ramp')!
    expect(ramp).toBeDefined()
    // glTF's y is up: from 3 m below the ground floor, less its thickness, up to the ground floor.
    expect(Math.max(...ramp.points.map((p) => p.y))).toBeCloseTo(0, 4)
    expect(Math.min(...ramp.points.map((p) => p.y))).toBeLessThan(-3)
    expect(readMeshes(glb).filter((m) => m.name.startsWith('bay_'))).toHaveLength(16)
    // The reader's node type leaves out `extras`; the file's nodes carry them.
    const nodes = (glb.json.nodes ?? []) as { name?: string; extras?: Record<string, unknown> }[]
    const rampNode = nodes.find((n) => n.name === 'ramp_ramp')!
    expect(rampNode.extras).toMatchObject({ gridId: 'ramp', gridKind: 'ramp', gridFloor: 'B1', gridName: 'Car ramp', gridFloors: ['B1', 'ground'] })
    const bayNode = nodes.find((n) => n.name === 'bay_bay-1')!
    expect(bayNode.extras).toMatchObject({ gridId: 'bay-1', gridKind: 'bay', gridFloor: 'B1', gridNumber: '1' })
    expect(nodes.some((n) => n.name === 'ramps_B1')).toBe(true)
    expect(nodes.some((n) => n.name === 'bays_B1')).toBe(true)
  })

  it('writes a helix as one ramp object', () => {
    const obj = text(exportPlan(helixPlan(), 'obj', options).data)
    expect(obj.split('\n').filter((line) => line === 'o ramp_helix')).toHaveLength(1)
  })

  it('writes no ramp and no bay for a plan with none', () => {
    const plain = basementCarPark({ ramps: undefined, bays: undefined })
    const obj = text(exportPlan(plain, 'obj', options).data)
    expect(obj).not.toMatch(/^o (ramp|bay)_/m)
  })
})
