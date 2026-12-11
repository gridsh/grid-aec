import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'
import { checkExportRequest } from '../export'

/**
 * VEW-121: grid_export format ifc with schema IFC4 writes IFC4, in the plan's display length
 * unit, its shapes on the layers of the project's DXF profile.
 */

const flat = JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/two-bed-flat.json'), 'utf8')) as Record<string, unknown>
let open: Bench | undefined
afterEach(() => open?.close())

describe('grid_export schema (VEW-121)', () => {
  it('is for IFC only, and one of IFC2X3 and IFC4 in any case', () => {
    expect(() => checkExportRequest({ format: 'dxf', schema: 'IFC4' })).toThrow('--schema applies to IFC only: leave it out for this format.')
    expect(() => checkExportRequest({ format: 'ifc', schema: 'IFC5' })).toThrow('--schema "IFC5" is not one Grid writes: use one of IFC2X3, IFC4.')
    expect(checkExportRequest({ format: 'ifc', schema: 'ifc4' })).toBe('ifc')
  })

  it('writes IFC4 in the plan display unit, with the profile layers', async () => {
    open = bench({ 'flat.json': { ...flat, display: { length: 'mm' } } })
    open.write('dxf-layers.json', { layers: { doors: { layer: 'A-DOOR' } } })
    const run = await open.call('grid_export', { plan: 'flat.json', format: 'ifc', schema: 'IFC4' })
    expect(run.isError, run.text).toBe(false)
    const text = readFileSync(join(open.folder, 'exports', 'flat.ifc'), 'utf8')
    expect(text).toContain("FILE_SCHEMA(('IFC4'));")
    expect(text).toContain('IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)')
    expect(text).toContain("IFCPRESENTATIONLAYERASSIGNMENT('A-DOOR',")
  })

  it('writes IFC2X3 in metres with Grid own layers when nothing is asked', async () => {
    open = bench({ 'flat.json': flat })
    const run = await open.call('grid_export', { plan: 'flat.json', format: 'ifc' })
    expect(run.isError, run.text).toBe(false)
    const text = readFileSync(join(open.folder, 'exports', 'flat.ifc'), 'utf8')
    expect(text).toContain("FILE_SCHEMA(('IFC2X3'));")
    expect(text).toContain('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)')
    expect(text).toContain("IFCPRESENTATIONLAYERASSIGNMENT('GRID-DOORS',")
  })
})
