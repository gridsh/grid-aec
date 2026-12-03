/**
 * LVL-45 (C29): a ramp's gradient profile, stretch by stretch, and the changes of grade along it.
 */
import { describe, expect, it } from 'vitest'
import { planRamps, rampGradeChanges } from '../parking'
import { validatePlan } from '../validate'
import { RAMP_PLACE_CODES } from '../rampChecks'
import { basementCarPark } from '../../test-support/parking'

/** 1 in 10 between transitions of 1 in 20, 3.6 m each; the middle stretch's length left to Grid. */
const TRANSITIONS = [{ slope: 5, length: 3.6 }, { slope: 10 }, { slope: 5, length: 3.6 }]

/** The basement's ramp, 3 m up from B1 to the ground, along `run`, with `profile`. */
const withRamp = (run: number[][], profile?: unknown, extra: Record<string, unknown> = {}) =>
  basementCarPark({ ramps: [{ id: 'ramp', name: 'Car ramp', from: 'B1', to: 'ground', width: 3.2, run, ...(profile === undefined ? {} : { profile }), ...extra }] })

/** CMD-125: a ramp against what stands round it is `rampChecks.test.ts`'s. */
const rampIssues = (plan: ReturnType<typeof basementCarPark>) =>
  validatePlan(plan).issues.filter((i) => i.code.startsWith('plan/ramp') && !RAMP_PLACE_CODES.has(i.code))

/** 18 m up the west wall, then 15.6 m east: 33.6 m in all. */
const LONG_RUN = [[1.8, 9], [1.8, 27], [17.4, 27]]

describe('a ramp states its profile, transitions and all', () => {
  it('works the middle stretch out from the rise the transitions leave', () => {
    const [ramp] = planRamps(withRamp(LONG_RUN, TRANSITIONS)).ramps
    const profile = ramp!.profile!
    expect(profile.stretches.map((s) => [s.along, s.length, s.slope, s.worked])).toEqual([
      [0, 3.6, 5, false],
      [3.6, expect.closeTo(26.4, 9), 10, true],
      [expect.closeTo(30, 9), 3.6, 5, false],
    ])
    expect(profile.length).toBeCloseTo(33.6, 9)
    expect(profile.climbs).toBeCloseTo(3, 9)
    expect(profile.stretches[2]!.toLevel).toBeCloseTo(3, 9)
    expect(profile.noRoom).toBe(false)
    // The run is as long as the profile needs, and no change of grade is past Grid's figure.
    expect(rampIssues(withRamp(LONG_RUN, TRANSITIONS))).toEqual([])
  })

  it('gives every change of grade, the level floors at both ends included', () => {
    const [ramp] = planRamps(withRamp(LONG_RUN, TRANSITIONS)).ramps
    expect(rampGradeChanges(ramp!).map((c) => [c.from, c.to, c.change])).toEqual([[0, 5, 5], [5, 10, 5], [10, 5, 5], [5, 0, 5]])
  })

  it('says how long a run the profile needs when the run drawn is shorter', () => {
    const issues = rampIssues(withRamp([[1.8, 9], [1.8, 33]], TRANSITIONS))
    expect(issues.map((i) => [i.code, i.severity])).toEqual([['plan/ramp-profile-length-differs', 'warning']])
    expect(issues[0]!.message).toBe('Ramp "Car ramp" ("ramp") needs 33.60 m along its run for the stretches of its profile, but its run is 24.00 m on plan: lengthen the run or steepen a stretch.')
  })

  it('takes a profile stated from the upper floor down in reverse', () => {
    const plan = basementCarPark({ ramps: [{ id: 'down', from: 'ground', to: 'B1', width: 3, run: [...LONG_RUN].reverse(), profile: [{ slope: 4, length: 3 }, { slope: 12 }, { slope: 6, length: 4 }] }] })
    const [ramp] = planRamps(plan).ramps
    expect(ramp!.profile!.stretches.map((s) => s.slope)).toEqual([6, 12, 4])
    expect(ramp!.profile!.stretches[1]!.length).toBeCloseTo((3 - 0.24 - 0.12) / 0.12, 9)
  })

  it('says when the stated stretches do not climb the floors\' rise', () => {
    const issues = rampIssues(withRamp([[1.8, 9], [1.8, 27]], [{ slope: 10, length: 12 }, { slope: 15, length: 6 }]))
    expect(issues.map((i) => i.code)).toEqual(['plan/ramp-profile-rise-differs', 'plan/ramp-grade-change'])
    expect(issues[0]!.message).toBe('Ramp "Car ramp" ("ramp") climbs 2.10 m in the stretches of its profile, but the floors it joins are 3.00 m apart. The profile is kept as stated.')
  })

  it('gives the stretch left to Grid no length when the others climb the whole rise', () => {
    const [ramp] = planRamps(withRamp(LONG_RUN, [{ slope: 5, length: 3.6 }, { slope: 10 }, { slope: 10, length: 30 }])).ramps
    expect(ramp!.profile!.noRoom).toBe(true)
    expect(ramp!.profile!.stretches[1]!.length).toBe(0)
    const codes = rampIssues(withRamp(LONG_RUN, [{ slope: 5, length: 3.6 }, { slope: 10 }, { slope: 10, length: 30 }])).map((i) => i.code)
    expect(codes).toContain('plan/ramp-profile-rise-differs')
  })
})

describe('a sharp change of grade is questioned', () => {
  it('questions a steep ramp with no profile at its foot and its head', () => {
    const issues = rampIssues(withRamp([[1.8, 9], [1.8, 27]]))
    expect(issues.map((i) => [i.code, i.severity])).toEqual([['plan/ramp-grade-change', 'warning']])
    expect(issues[0]!.message).toBe('Ramp "Car ramp" ("ramp") changes grade by 16.7 % at its foot, from 0.0 % to 16.7 %, more than Grid\'s own 8.0 % at one place, and by more than that at 2 places in all; a gentler stretch at each eases it.')
  })

  it('leaves a gentle ramp with no profile alone', () => {
    // 3 m up over 40 m is 7.5 %, within Grid's figure at each end.
    expect(rampIssues(withRamp([[1.8, 9], [1.8, 27], [23.8, 27]]))).toEqual([])
  })

  it('names the place along the ramp where one stretch meets a much steeper one', () => {
    const issues = rampIssues(withRamp([[1.8, 9], [1.8, 27], [3.8, 27]], [{ slope: 5, length: 4 }, { slope: 15, length: 14 }, { slope: 7, length: 2 }]))
    const grade = issues.find((i) => i.code === 'plan/ramp-grade-change')!
    expect(grade.message).toBe('Ramp "Car ramp" ("ramp") changes grade by 10.0 % 4.00 m up the ramp from its foot, from 5.0 % to 15.0 %, more than Grid\'s own 8.0 % at one place; a gentler stretch between the two eases it.')
  })
})

describe('the plan file refuses a profile it cannot read', () => {
  it('refuses two stretches left to Grid', () => {
    expect(() => withRamp(LONG_RUN, [{ slope: 5 }, { slope: 10 }])).toThrow(/at most one may be left for Grid/)
  })

  it('refuses a level stretch with no length, and a field it does not know', () => {
    expect(() => withRamp(LONG_RUN, [{ slope: 0 }, { slope: 10, length: 30 }])).toThrow(/level stretch/)
    expect(() => withRamp(LONG_RUN, [{ slope: 5, run: 3 }])).toThrow()
  })
})
