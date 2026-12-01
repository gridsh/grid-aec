import { describe, expect, it } from 'vitest'
import { placeOf } from '@ongrid/floorplan/messages'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { safeParseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planEstimate } from '../estimate'
import { rateCard } from '../rates'
import { surveyPlan } from '../survey'

/**
 * MSG-44: the estimate words the skirting and offers the rate card's currency by the plan's
 * place: a baseboard and USD in the United States, EUR in Germany, nothing guessed with no place.
 */

function planIn(extra: Partial<FloorPlan>): FloorPlan {
  const plan = compileRoomsText('room living "Living" living 5 x 4\nroom bed "Bedroom" bedroom 3.5 x 4 east of living\ndoor d1 between living and bed 0.9 wide centred').plan!
  return safeParseFloorPlan({ ...plan, ...extra })!
}

const skirtingLine = (plan: FloorPlan): string => planEstimate(surveyPlan(plan)).lines.find((line) => line.key === 'skirting')!.what

describe("the estimate's words and currency, by the place (MSG-44)", () => {
  it('calls the skirting a baseboard in the United States, and keeps its key', () => {
    expect(skirtingLine(planIn({ site: { country: 'US' } } as Partial<FloorPlan>))).toBe('Baseboard, every room')
    expect(skirtingLine(planIn({ display: { length: 'ft-in' } }))).toBe('Baseboard, every room')
    expect(skirtingLine(planIn({ site: { country: 'GB' } } as Partial<FloorPlan>))).toBe('Skirting, every room')
  })

  it("fills the rate card's currency from the place, and leaves it to fill in with none", () => {
    const lines = [{ key: 'skirting', unit: 'm' as const }]
    expect(rateCard({ lines }, placeOf({ site: { country: 'US' } }).currency).currency).toBe('USD')
    expect(rateCard({ lines }, placeOf({ display: { length: 'ft-in' } }).currency).currency).toBe('USD')
    expect(rateCard({ lines }, placeOf({ site: { country: 'Germany' } }).currency).currency).toBe('EUR')
    expect(rateCard({ lines }, placeOf({}).currency).currency).toBe('')
    expect(rateCard({ lines }).currency).toBe('')
  })
})
