/**
 * VEW-101: a car park's ramps and bays in every export: the OBJ and the GLB hold a solid each,
 * the IFC an IfcRamp of flights and each bay as an element, the DXF the bays and the ramps on
 * layers of their own. A plan with neither writes neither.
 */
import { describe, expect, it } from 'vitest'
import { exportPlan } from '../../../export/planExport'
import { basementCarPark } from '../../../test-support/parking'
import { helixRun } from '../../../rooms/parking'
import { parseDoc, str, items, ref, en } from './step-reader'
import { modelEntities, valueOf } from './dxf-reader'
import { parseGlb, readMeshes } from './glb-reader'

const options = { projectId: 'p', projectName: 'Car park', now: new Date('2026-11-22T12:00:00Z') }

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
})

describe('a car park\'s ramp and bays in the IFC', () => {
  it('holds an IfcRamp of one flight for a straight ramp, on the basement\'s storey', () => {
    const doc = parseDoc(text(exportPlan(basementCarPark(), 'ifc', options).data))
    const ramps = doc.order.filter((e) => e.type === 'IFCRAMP')
    expect(ramps.map((e) => str(e.args[2]))).toEqual(['Car ramp'])
    expect(str(ramps[0]!.args[7])).toBe('ramp')
    expect(en(ramps[0]!.args[8])).toBe('STRAIGHT_RUN_RAMP')
    expect(doc.order.filter((e) => e.type === 'IFCRAMPFLIGHT')).toHaveLength(1)
    const contained = doc.order.filter((e) => e.type === 'IFCRELCONTAINEDINSPATIALSTRUCTURE').find((e) => items(e.args[4]).some((v) => ref(v) === ramps[0]!.id))!
    const storey = doc.entities.get(ref(contained.args[5]))!
    expect(storey.type).toBe('IFCBUILDINGSTOREY')
    expect(str(storey.args[2])).toBe('Basement car park')
  })

  // WRT-114: a helix is one arc, so its flights follow it step by step with no landing between them.
  it('writes a helix as one IfcRamp of a flight per stretch, with no landings on its arc', () => {
    const doc = parseDoc(text(exportPlan(helixPlan(), 'ifc', options).data))
    const ramps = doc.order.filter((e) => e.type === 'IFCRAMP')
    expect(ramps).toHaveLength(1)
    expect(en(ramps[0]!.args[8])).toBe('NOTDEFINED')
    const flights = doc.order.filter((e) => e.type === 'IFCRAMPFLIGHT').length
    expect(flights).toBeGreaterThan(4)
    expect(doc.order.filter((e) => e.type === 'IFCSLAB' && /^Helix /.test(str(e.args[2]))).length).toBe(0)
  })

  it('holds each bay as an element named by its number, never a space', () => {
    const doc = parseDoc(text(exportPlan(basementCarPark(), 'ifc', options).data))
    const bays = doc.order.filter((e) => e.type === 'IFCBUILDINGELEMENTPROXY' && str(e.args[4]) === 'parking bay')
    expect(bays).toHaveLength(16)
    expect(bays.map((e) => str(e.args[2]))).toContain('16')
    expect(doc.order.filter((e) => e.type === 'IFCPROPERTYSET' && str(e.args[2]) === 'Grid_ParkingBay')).toHaveLength(16)
    // The three rooms are the only spaces.
    expect(doc.order.filter((e) => e.type === 'IFCSPACE')).toHaveLength(3)
  })
})

describe('a car park\'s ramp and bays in the DXF', () => {
  it('puts the bays and the ramp on layers of their own, with the bays\' numbers and the ramp\'s slope', () => {
    const dxf = text(exportPlan(basementCarPark(), 'dxf', { ...options, floorId: 'B1' }).data)
    const bays = modelEntities(dxf).filter((e) => valueOf(e, 8) === 'GRID-PARKING-BAYS')
    expect(bays.filter((e) => e.type === 'LWPOLYLINE')).toHaveLength(16)
    expect(bays.filter((e) => e.type === 'TEXT').map((e) => valueOf(e, 1))).toContain('16')
    const ramp = modelEntities(dxf).filter((e) => valueOf(e, 8) === 'GRID-RAMPS')
    // Its outline, its middle line and its arrow.
    expect(ramp.filter((e) => e.type === 'LWPOLYLINE')).toHaveLength(3)
    expect(ramp.filter((e) => e.type === 'TEXT').map((e) => valueOf(e, 1))).toEqual(['16.7 %'])
  })

  it('writes neither layer, no ramp and no bay for a plan with none', () => {
    const plain = basementCarPark({ ramps: undefined, bays: undefined })
    const dxf = text(exportPlan(plain, 'dxf', options).data)
    expect(dxf).not.toContain('GRID-PARKING-BAYS')
    expect(dxf).not.toContain('GRID-RAMPS')
    const ifc = text(exportPlan(plain, 'ifc', options).data)
    expect(ifc).not.toContain('IFCRAMP')
    expect(ifc).not.toContain('Grid_ParkingBay')
    const obj = text(exportPlan(plain, 'obj', options).data)
    expect(obj).not.toMatch(/^o (ramp|bay)_/m)
  })
})
