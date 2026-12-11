/**
 * COD-9: no export file carries a fixed label. Each format is read for the words the label once
 * used, so a label cannot come back into a comment or an extra.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../../types/floorplan'
import { parseGlb, samplePlan } from '../../geometry/export/__tests__/glb-reader'
import { exportPlan, type ExportFormat } from '../planExport'

const OPTIONS = { projectName: 'Label' }
const EMPTY: FloorPlan = { version: '1', units: 'm', walls: [], rooms: [], openings: [] }
const bytes = (plan: FloorPlan, format: ExportFormat): string | Uint8Array => exportPlan(plan, format, OPTIONS).data
const text = (plan: FloorPlan, format: ExportFormat): string => bytes(plan, format) as string

describe.each([
  ['a plan', samplePlan()],
  ['an empty plan', EMPTY]
])('no label in any export of %s', (_name, plan) => {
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
