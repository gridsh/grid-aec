/**
 * SHT-71: an elevation and the plan say one length for one side, and a sheet prints both at the
 * one scale it states, so a side measures the same on both.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { buildFloorPlan, facadeChains, outsideChains, planFacade, planForFloor, validatePlan } from '@ongrid/floorplan/geometry'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { FloorPlanSchema, parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { LoadedPlan } from '../../command/plan'
import { planPictureOptions, plansAtScale, sheetPages, type SheetPicture } from '../pages'

const sample = (): LoadedPlan => {
  const plan = FloorPlanSchema.parse(JSON.parse(readFileSync(resolve(__dirname, '../../../../../docs/samples/house.json'), 'utf8')))
  return { file: 'house.json', plan, ...validatePlan(plan) }
}
const date = new Date('2026-12-10T12:00:00Z')

/** The overall of the plan's chain on a side of a floor. */
function planOverall(loaded: LoadedPlan, floor: string, side: 'bottom' | 'top' | 'left' | 'right'): number {
  const chain = outsideChains(buildFloorPlan(planForFloor(loaded.plan, floor))).find((c) => c.side === side && c.overall !== null)
  return chain!.overall!.value
}

/** The overall of an elevation's width chain. */
function elevationOverall(plan: LoadedPlan['plan'], side: 'south' | 'north' | 'east' | 'west'): number {
  const width = facadeChains(planFacade(plan, side)).find((c) => c.kind === 'width')!
  return width.dimensions.reduce((sum, d) => sum + d.value, 0)
}

describe('an elevation\'s length against the plan (SHT-71)', () => {
  it('gives the sample house\'s south elevation the plan\'s south chain overall, 8.30 m, to the millimetre', () => {
    const loaded = sample()
    expect(planOverall(loaded, 'ground', 'bottom')).toBeCloseTo(8.3, 6)
    expect(Math.abs(elevationOverall(loaded.plan, 'south') - planOverall(loaded, 'ground', 'bottom'))).toBeLessThan(0.001)
    expect(Math.abs(elevationOverall(loaded.plan, 'east') - planOverall(loaded, 'ground', 'right'))).toBeLessThan(0.001)
  })

  it('measures a terrace\'s parapet into both, as the plan\'s chain does: 7.45 m across, 7.75 m deep', () => {
    const result = compileRoomsText([
      'walls outside 0.3 inside 0.1 height 2.7',
      'room living "Living room" living 5 x 4 at 0,0',
      'room terrace "Terrace" - 7 x 3 north of living outdoor terrace',
      'wall terrace east 0.15 height 1.1',
      'wall terrace west 0.15 height 0.45',
      'wall terrace north 0.15 height 1.0',
    ].join('\n'))
    const plan = parseFloorPlan(result.plan)
    const loaded = { file: 'terrace.json', plan, ...validatePlan(plan) }
    for (const [side, chain, length] of [['south', 'bottom', 7.45], ['north', 'top', 7.45], ['east', 'right', 7.75], ['west', 'left', 7.75]] as const) {
      expect(planOverall(loaded, 'ground', chain)).toBeCloseTo(length, 6)
      expect(elevationOverall(plan, side)).toBeCloseTo(length, 6)
    }
  })

  it('prints the sample house\'s plans at 1:100 when its elevations page says 1:100, and says so on each floor\'s page', () => {
    const loaded = sample()
    const sheet = sheetPages(loaded, null, 'client', { name: 'house', date })
    const elevations = sheet.pages.find((page) => page.picture?.kind === 'drawings')
    expect(elevations?.picture?.kind === 'drawings' ? elevations.picture.scale : null).toBe(100)
    const floors = sheet.pages.filter((page) => page.picture?.kind === 'plan')
    expect(floors.length).toBeGreaterThan(0)
    for (const page of floors) {
      const { options } = planPictureOptions(page.picture as Extract<SheetPicture, { kind: 'plan' }>)
      expect(options.paperScale).toBeCloseTo(100, 9)
      expect(page.notes.some((note) => note.includes('1:100'))).toBe(true)
    }
  })

  it('leaves the frames as they are when the sheet draws no side at a true scale', () => {
    const frames = new Map([['ground', { min: { x: 0, y: 0 }, max: { x: 10, y: 8 }, width: 10, height: 8 }]])
    expect(plansAtScale(frames, null)).toEqual({ frames, scale: null })
    const grown = plansAtScale(frames, { scale: 100 })
    expect(grown.scale).toBe(100)
    expect(grown.frames.get('ground')!.width).toBeGreaterThan(10)
  })
})
