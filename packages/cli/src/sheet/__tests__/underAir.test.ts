/**
 * ARE-60: the client sheet's cover. COD-9: no country picks its headline figure: a US home's cover
 * leads with the gross internal area, as every cover does.
 */
import { describe, expect, it } from 'vitest'
import { validatePlan } from '@ongrid/floorplan/geometry'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { FloorPlanSchema } from '@ongrid/floorplan/types/floorplan'
import type { LoadedPlan } from '../../command/plan'
import { sheetPages } from '../pages'

function loaded(country: string): LoadedPlan {
  const written = compileRoomsText([
    'walls outside 0.3 inside 0.1 height 2.7',
    'room living "Living" living 6 x 5 at 0,0',
    'room garage "Garage" parking 3 x 5 east of living',
  ].join('\n')).plan
  const plan = FloorPlanSchema.parse({ ...(written as object), site: { country } })
  const { issues, broken } = validatePlan(plan)
  return { file: 'house.json', plan, issues, broken }
}

const date = new Date('2026-11-21T12:00:00Z')
const cover = (country: string) => sheetPages(loaded(country), null, 'client', { name: 'house', date }).pages[0]!

describe('the client cover of a US home (ARE-60, COD-9)', () => {
  it('leads with the gross internal area, as for any country: the country switches no figure', () => {
    const figures = cover('US').figures
    expect(figures[0]!.label).toBe('gross internal area')
    expect(figures.some((f) => f.label === 'living area under air')).toBe(false)
    expect(figures.map((f) => [f.label, f.value])).toEqual(cover('GB').figures.map((f) => [f.label, f.value]))
  })

  it('keeps the gross internal area on a cover elsewhere', () => {
    expect(cover('GB').figures[0]!.label).toBe('gross internal area')
  })
})
