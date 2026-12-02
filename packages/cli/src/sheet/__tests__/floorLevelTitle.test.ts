/**
 * VEW-117: a sheet page of a building with more than one floor carries the floor's finished floor
 * level in its title block, and the ground at an outside door that states it on its drawing.
 */
import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { loadLanguage } from '@ongrid/floorplan/messages'
import { edit, flat, stairHouse } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { drawingSheet, drawingSheetSvg } from '../drawingSheet'
import { sheetMeasure } from '../drawingFiles'

const measure = await sheetMeasure()
const loaded = (plan: FloorPlan) => ({ file: 'plan.json', plan, ...validatePlan(plan) })
const sheetOf = (plan: FloorPlan, floor: string, language?: 'en' | 'es') =>
  drawingSheet(loaded(plan), { floor }, { project: 'Test house', date: new Date('2026-11-22T12:00:00Z'), measure, ...(language ? { language } : {}) })

describe('VEW-117 each sheet page titled with its floor level', () => {
  it('states the level in the title block of each floor of a plan of two floors', () => {
    expect(sheetOf(stairHouse(), 'ground').words.drawing).toBe('Ground floor plan, floor level ±0.000')
    expect(sheetOf(stairHouse(), 'first').words.drawing).toMatch(/^First floor plan, floor level \+\d/)
  })

  it('titles a plan of one floor as before', () => {
    expect(sheetOf(flat(), 'ground').words.drawing).toBe('Ground floor plan')
  })

  it('writes the title in the sheet language', async () => {
    await loadLanguage('es')
    expect(sheetOf(stairHouse(), 'ground', 'es').words.drawing).toContain('nivel de piso')
  })

  it('marks the ground at an outside door that states it', () => {
    const plan = edit(stairHouse(), (copy) => {
      copy.openings.find((o) => o.id === 'front')!.ontoGround = -0.3
    })
    expect(drawingSheetSvg(sheetOf(plan, 'ground'))).toContain('door-level-mark')
  })
})
