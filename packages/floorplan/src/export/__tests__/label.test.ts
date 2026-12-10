/**
 * COD-9: no export file carries a fixed label. Each format is read for the words the label once
 * used, so a label cannot come back into a header, a layer, a description or an extra.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../types/floorplan'
import { parseGlb, samplePlan } from '../../geometry/export/__tests__/glb-reader'
import { exportPlan, type ExportFormat } from '../planExport'

const OPTIONS = { projectId: 'label', projectName: 'Label', now: new Date('2026-11-22T00:00:00Z') }
const EMPTY: FloorPlan = { version: '1', units: 'm', walls: [], rooms: [], openings: [] }
const bytes = (plan: FloorPlan, format: ExportFormat): string | Uint8Array => exportPlan(plan, format, OPTIONS).data
const text = (plan: FloorPlan, format: ExportFormat): string => bytes(plan, format) as string

describe.each([
  ['a plan', samplePlan()],
  ['an empty plan', EMPTY]
])('no label in any export of %s', (_name, plan) => {
  it('DXF: no text on a labels layer and no guidance words', () => {
    const dxf = text(plan, 'dxf')
    expect(dxf).not.toContain('General guidance')
    expect(dxf).not.toContain('GRID-LABELS')
  })

  it('IFC: the header and the project description hold no guidance words', () => {
    const ifc = text(plan, 'ifc')
    expect(ifc).not.toContain('General guidance')
    expect(ifc).toMatch(/^FILE_DESCRIPTION\(\('ViewDefinition \[CoordinationView_V2\.0\]'\),'2;1'\);$/m)
    expect(ifc).toMatch(/^#\d+=IFCPROJECT\('[^']+',#\d+,'Label',\$,/m)
  })

  it('GLB: asset.extras holds no label', () => {
    const glb = parseGlb(bytes(plan, 'glb') as Uint8Array)
    expect((glb.json.asset as { extras?: { label?: string } }).extras?.label).toBeUndefined()
    expect(JSON.stringify(glb.json)).not.toContain('General guidance')
  })

  it('OBJ: no first-line comment of guidance words', () => {
    const obj = text(plan, 'obj')
    expect(obj).not.toContain('General guidance')
    expect(obj.split('\n')[0]).not.toMatch(/^# General/)
  })
})
