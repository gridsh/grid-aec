/**
 * CNT-19 (lab EL-11): the parking bays and the ramps in the take-off and the description, and on
 * the sheet's list of what it does with each part of a plan.
 */
import { describe, expect, it } from 'vitest'
import { basementCarPark } from '@ongrid/floorplan/test-support/parking'
import { surveyPlan } from '../survey'
import { planTakeoff } from '../takeoff'
import { planFacts } from '../../describe/facts'
import { describeText } from '../../describe/card'
import { SHEET_COVERAGE } from '../../sheet/coverage'
import { setFields } from '../../edit/set'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'

describe('parking bays and ramps in the quantities and the description', () => {
  it('counts the basement\'s 16 bays by number and returns the ramp\'s slope as a number (EL-11)', () => {
    const t = planTakeoff(surveyPlan(basementCarPark()))
    expect(t.bays).toEqual([{ floor: 'B1', floorName: 'Basement car park', count: 16, numbers: Array.from({ length: 16 }, (_, i) => String(i + 1)), unnumbered: 0, grossPerBay: expect.any(Number) }])
    expect(t.ramps).toEqual([
      {
        id: 'ramp',
        name: 'Car ramp',
        from: 'B1',
        to: 'ground',
        lower: { floor: 'B1', level: -3 },
        upper: { floor: 'ground', level: 0 },
        width: 3.2,
        rise: expect.closeTo(3, 9),
        length: expect.closeTo(18, 9),
        slope: expect.closeTo(100 / 6, 9),
        oneIn: expect.closeTo(6, 9),
        statedSlope: 16.7,
        profile: null,
        edges: null,
      },
    ])
    expect(t.rules.at(-1)).toMatch(/^A parking bay is counted on its own floor/)
  })

  it('counts only the floors asked for, and leaves the take-off as it was on a plan with none', () => {
    const plan = basementCarPark()
    const ground = planTakeoff(surveyPlan(plan), ['ground'])
    expect('bays' in ground).toBe(false)
    expect(ground.ramps).toHaveLength(1)
    const none = planTakeoff(surveyPlan(basementCarPark({ bays: undefined, ramps: undefined })))
    expect('bays' in none).toBe(false)
    expect('ramps' in none).toBe(false)
    expect(none.rules.some((rule) => rule.includes('parking'))).toBe(false)
  })

  it('says each floor\'s bays and ramps, for a person and for an agent', () => {
    const facts = planFacts(basementCarPark())
    const person = describeText(facts, 'rooms', 'person')
    expect(person).toContain('  Parking bays (16): 1 to 16.')
    expect(person).toContain('  Ramp Car ramp, up from Basement car park to Ground floor: 3 m over 18 m, a slope of 16.7 %.')
    const agent = describeText(facts, 'rooms', 'agent')
    expect(agent).toContain('BAYS 16 numbers 1-16')
    expect(agent).toContain('RAMP ramp B1->ground rise 3 length 18 slope 16.7%')
  })

  it('gives a profiled ramp\'s stretches from its lower end, in the take-off and the description (LVL-45)', () => {
    const ramp = { id: 'ramp', name: 'Car ramp', from: 'B1', to: 'ground', width: 3.2, run: [[1.8, 9], [1.8, 27], [17.4, 27]], profile: [{ slope: 5, length: 3.6 }, { slope: 10 }, { slope: 5, length: 3.6 }] }
    const plan = basementCarPark({ ramps: [ramp] })
    const [figures] = planTakeoff(surveyPlan(plan)).ramps!
    expect(figures!.profile).toEqual({
      length: expect.closeTo(33.6, 9),
      climbs: expect.closeTo(3, 9),
      stretches: [
        { along: 0, length: 3.6, slope: 5, oneIn: 20, rise: expect.closeTo(0.18, 9), worked: false },
        { along: 3.6, length: expect.closeTo(26.4, 9), slope: 10, oneIn: 10, rise: expect.closeTo(2.64, 9), worked: true },
        { along: expect.closeTo(30, 9), length: 3.6, slope: 5, oneIn: 20, rise: expect.closeTo(0.18, 9), worked: false },
      ],
    })
    const facts = planFacts(plan)
    expect(describeText(facts, 'rooms', 'person')).toContain('  It climbs from Basement car park in 3 stretches: 3.6 m at 5.0 %, 26.4 m at 10.0 % and 3.6 m at 5.0 %.')
    expect(describeText(facts, 'rooms', 'agent')).toContain('RAMP ramp B1->ground rise 3 length 33.6 slope 8.9% stretches 3.6@5.0%,26.4@10.0%,3.6@5.0%')
  })

  it('is placed on the sheet: the bays and the ramps drawn', () => {
    expect(SHEET_COVERAGE.bays).toEqual({ shown: 'drawn' })
    expect(SHEET_COVERAGE.ramps).toEqual({ shown: 'drawn' })
  })
})

describe('the take-off\'s ramp lines', () => {
  it('writes each unit once and names a floor with no bays by name', async () => {
    const { bench } = await import('../../mcp/__tests__/replay/harness')
    const b = bench({ 'car.json': basementCarPark() })
    try {
      const reply = await b.call('grid_takeoff', { plan: 'car.json' })
      const line = reply.text.split('\n').find((l) => l.startsWith('Ramp '))
      expect(line).toBeDefined()
      expect(line).not.toMatch(/ m m\b/)
      expect(line).toContain('from "Basement car park" at -3.00 m to "Ground floor" at 0.00 m, 3.00 m up over 18.00 m')
    } finally {
      b.close()
    }
  })
})

describe('bays counted by kind (ARE-88)', () => {
  it('sets a kind on bays by id, then counts, says and describes them by kind', () => {
    const plan = basementCarPark()
    const ids = plan.bays!.slice(0, 4).map((b) => b.id)
    const patch = setFields(plan, { parts: ids, kind: 'bay', set: { kind: 'ev' } })
    const changed = patch.parts!.get('bays')!
    const set = parseFloorPlan({ ...JSON.parse(JSON.stringify(plan)), bays: plan.bays!.map((b) => ({ ...b, ...changed.get(b.id) })) })
    expect(set.bays!.filter((b) => b.kind === 'ev')).toHaveLength(4)
    const t = planTakeoff(surveyPlan(set))
    expect(t.bays![0]!.kinds).toEqual([{ kind: 'standard', count: 12 }, { kind: 'ev', count: 4 }])
    const facts = planFacts(set)
    expect(describeText(facts, 'rooms', 'person')).toContain('  By kind: 12 standard and 4 EV.')
    expect(describeText(facts, 'rooms', 'agent')).toContain('BAYS 16 numbers 1-16 kinds standard 12, ev 4')
  })

  it('refuses a kind that is not one of the seven', () => {
    const plan = basementCarPark()
    expect(() => setFields(plan, { parts: [plan.bays![0]!.id], kind: 'bay', set: { kind: 'hover' } })).toThrow()
  })
})

describe('the take-off says bays by kind (ARE-88)', () => {
  it('words each floor\'s count with its kinds', async () => {
    const { bench } = await import('../../mcp/__tests__/replay/harness')
    const plan = basementCarPark()
    const kinded = { ...JSON.parse(JSON.stringify(plan)), bays: plan.bays!.map((b, i) => (i < 3 ? { ...b, kind: 'ev' } : b)) }
    const b = bench({ 'car.json': parseFloorPlan(kinded) })
    try {
      const reply = await b.call('grid_takeoff', { plan: 'car.json' })
      expect(reply.text).toContain('Parking bays: 16 on "Basement car park" (13 standard, 3 EV).')
    } finally {
      b.close()
    }
  })
})

describe('gross area per bay (CMD-128)', () => {
  it('gives each floor its gross area over its bays', () => {
    const t = planTakeoff(surveyPlan(basementCarPark()))
    const gross = t.bays![0]!.grossPerBay
    expect(gross).toBeGreaterThan(0)
    expect(planTakeoff(surveyPlan(basementCarPark()), ['B1']).bays![0]!.grossPerBay).toBe(gross)
  })
})
