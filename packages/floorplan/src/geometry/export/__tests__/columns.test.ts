/**
 * CNT-16 (lab EL-6): columns export as columns: the OBJ and the GLB hold a solid each.
 */
import { describe, expect, it } from 'vitest'
import { exportPlan } from '../../../export/planExport'
import { warehouse } from '../../../test-support/columns'
import { parseGlb, readMeshes } from './glb-reader'

const options = { projectName: 'Warehouse' }

const text = (data: string | Uint8Array): string => (typeof data === 'string' ? data : new TextDecoder().decode(data))

describe('the warehouse with eight columns (EL-6)', () => {
  it('makes each column a solid of its own in the OBJ and the GLB', () => {
    const obj = text(exportPlan(warehouse(), 'obj', options).data)
    expect(obj.split('\n').filter((line) => line.startsWith('o column_'))).toEqual(['o column_c1', 'o column_c2', 'o column_c3', 'o column_c4', 'o column_c5', 'o column_c6', 'o column_c7', 'o column_c8'])
    const glb = parseGlb(exportPlan(warehouse(), 'glb', options).data as Uint8Array)
    const meshes = readMeshes(glb).filter((m) => m.name.startsWith('column_'))
    expect(meshes.length).toBe(8)
    // glTF's y is up.
    expect(Math.max(...meshes[0]!.points.map((p) => p.y))).toBeCloseTo(6, 6)
  })
})
