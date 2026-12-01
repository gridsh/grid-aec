import { describe, expect, it } from 'vitest'
import { comparePlans, optionRow } from '../compare'
import { mixChange, mixLine } from '../compareMix'
import { surveyPlan, type Survey } from '../survey'
import { STORES_HEAD as head, lockersPlan, storePlan as compiled, unitsPlan } from './storePlans'

/**
 * CMD-89: eight small stores swapped for two large ones, two of which keep old names. Comparing
 * by name alone read the two as small stores that grew; the mix and the lettable area went unsaid.
 */
const lockers = (): Survey => surveyPlan(lockersPlan())
const units = (): Survey => surveyPlan(unitsPlan())

describe('the change in the mix and the lettable area', () => {
  it('counts each type lost and gained, the rooms in all and the lettable area as the options table does', () => {
    const [a, b] = [lockers(), units()]
    const mix = mixChange(a, b)
    expect(mix.types.map((t) => t.change)).toEqual([-8, 2])
    expect(mix.types.every((t) => t.type.startsWith('storage '))).toBe(true)
    expect(mix.rooms).toEqual({ before: 8, after: 2, change: -6 })
    expect(mix.lettable.before).toBeCloseTo(optionRow('A', a).lettable, 6)
    expect(mix.lettable.after).toBeCloseTo(optionRow('B', b).lettable, 6)
    const line = mixLine(mix, (m2) => `${m2.toFixed(2)} m²`)
    expect(line).toMatch(/^Mix of the lettable rooms by type: storage [\d.]+ × [\d.]+ m 8 → 0 \(-8\); storage [\d.]+ × [\d.]+ m 0 → 2 \(\+2\); 8 → 2 rooms in all \(-6\)\. Lettable [\d.]+ m² → [\d.]+ m² \([+-][\d.]+ m²\)\.$/)
  })

  it('counts only the rooms chosen as lettable when the person chooses', () => {
    const mix = mixChange(lockers(), units(), { uses: ['corridor'] })
    expect(mix.types).toEqual([])
    expect(mix.rooms).toEqual({ before: 1, after: 1, change: 0 })
    expect(mixLine(mix, (m2) => `${m2.toFixed(2)} m²`)).toBeNull()
  })

  it('says no line when no type gained or lost two rooms, as a home whose rooms each took another size', () => {
    const one = (type: string, change: number): { type: string; before: number; after: number; change: number } => ({ type, before: change < 0 ? 1 : 0, after: change < 0 ? 0 : 1, change })
    const mix = { types: [one('bedroom 3.00 × 4.00 m', -1), one('bedroom 3.10 × 4.00 m', 1)], rooms: { before: 1, after: 1, change: 0 }, lettable: { before: 12, after: 12.4, change: 0.4 } }
    expect(mixLine(mix, (m2) => `${m2.toFixed(2)} m²`)).toBeNull()
  })
})

describe('rooms of one name paired by place', () => {
  it('lists a name whose room changed much and stands elsewhere as taken out and new, never grown', () => {
    const [a, b] = [lockers(), units()]
    const c = comparePlans(a, b, ['A', 'B'])
    const r1 = c.rooms.filter((r) => r.name === 'Unit R1')
    expect(r1).toHaveLength(2)
    expect(r1.map((r) => [r.before === null, r.after === null, r.notSameRoom])).toEqual([[false, true, true], [true, false, true]])
    expect(c.rooms.find((r) => r.name === 'Aisle')!.notSameRoom).toBeUndefined()
    // The verdict's net is the options table's.
    expect(c.netBefore).toBeCloseTo(optionRow('A', a).net, 6)
    expect(c.netAfter).toBeCloseTo(optionRow('B', b).net, 6)
  })

  it('keeps a room grown in its own place as one room', () => {
    const text = (wide: number): string => `${head}room living "Living" living ${wide} x 4 at 0,0\nroom bed "Bedroom" bedroom 3 x 4 east of living\n`
    const c = comparePlans(surveyPlan(compiled(text(4))), surveyPlan(compiled(text(6))))
    const living = c.rooms.filter((r) => r.name === 'Living')
    expect(living).toHaveLength(1)
    expect(living[0]!.after! / living[0]!.before!).toBeGreaterThan(1.4)
    expect(living[0]!.notSameRoom).toBeUndefined()
  })

  it('leaves a name held by several rooms summed', () => {
    const two = `${head}room s1 "Store" storage 1.5 x 3 at 0,0\nroom s2 "Store" storage 1.5 x 3 east of s1\n`
    const one = `${head}room s1 "Store" storage 6 x 6 at 10,10\n`
    const c = comparePlans(surveyPlan(compiled(two)), surveyPlan(compiled(one)))
    const store = c.rooms.filter((r) => r.name === 'Store')
    expect(store).toHaveLength(1)
    expect(store[0]!.notSameRoom).toBeUndefined()
  })
})
