/**
 * CMD-97: a room marked give or take, or a wall whose thickness is assumed, gives its areas as a
 * range with the reason.
 */
import { describe, expect, it } from 'vitest'
import { wallLength } from '@ongrid/floorplan/geometry'
import { labPlan } from '@ongrid/floorplan/test-support/lab'
import { parseFloorPlan, type FloorPlan, type Mark } from '@ongrid/floorplan/types/floorplan'
import { surveyPlan } from '../survey'
import { planAreas } from '../areas'

const STUDIO = 'A/scenarios/studio.json'

function marked(marks: (plan: FloorPlan) => Mark[]): FloorPlan {
  const plan = labPlan(STUDIO)
  return parseFloorPlan({ ...plan, marks: marks(plan) })
}

const plain = planAreas(surveyPlan(labPlan(STUDIO)))

describe('areas as ranges (CMD-97)', () => {
  it('leaves a plan with no marks as it was', () => {
    expect(plain.sureness).toBeUndefined()
    expect(plain.grossSureness).toBeUndefined()
    expect(plain.floors[0]!.grossSureness).toBeUndefined()
  })

  it('gives a room marked give or take a range, half the tolerance on each side, and the reason', () => {
    const room = plain.floors[0]!.rooms.find((r) => r.net !== null && r.net > 0)!
    const edges = surveyPlan(labPlan(STUDIO)).rooms.find((r) => r.facts.id === room.id)!.edges
    const perimeter = edges.reduce((a, e) => a + e.length, 0)
    const areas = planAreas(surveyPlan(marked(() => [{ part: 'room', id: room.id, source: 'given', tolerance: 0.5 }])))
    const sure = areas.floors[0]!.rooms.find((r) => r.id === room.id)!.sureness!
    expect(sure.source).toBe('given')
    expect(sure.plusMinus).toBeCloseTo((perimeter * 0.5) / 2, 9)
    expect(sure.percent).toBeCloseTo((100 * sure.plusMinus!) / room.net!, 9)
    expect(sure.reasons).toEqual([{ kind: 'room', count: 1 }])
    // The figure itself does not move, and the net total carries the room's range.
    expect(areas.net).toBeCloseTo(plain.net, 9)
    expect(areas.sureness?.reasons).toEqual([{ kind: 'room', count: 1 }])
    expect(areas.rules.some((rule) => rule.startsWith('Give or take on a size or a thickness'))).toBe(true)
  })

  it('gives the gross areas a range from an assumed thickness on the outside walls', () => {
    const survey = surveyPlan(labPlan(STUDIO))
    const outer = survey.plan.walls.filter((w) => w.id.startsWith('ext-'))
    const areas = planAreas(surveyPlan(marked(() => outer.map((w) => ({ part: 'wall', id: w.id, value: 'thickness', source: 'assumed', tolerance: 0.04 })))))
    const external = areas.grossSureness!.grossExternal!
    const internal = areas.grossSureness!.grossInternal!
    expect(external.source).toBe('assumed')
    expect(external.plusMinus).toBeGreaterThan(0)
    expect(internal.plusMinus).toBeCloseTo(external.plusMinus!, 9)
    expect(external.percent).toBeCloseTo((100 * external.plusMinus!) / areas.grossExternal!, 9)
    expect(external.reasons).toEqual([{ kind: 'thicknessAssumed', count: outer.length }])
    // Each outside wall's length times half the tolerance, none beyond the walls marked.
    const perimeter = outer.reduce((a, w) => a + wallLength(w), 0)
    expect(external.plusMinus!).toBeLessThanOrEqual((perimeter * 0.04) / 2 + 1e-9)
    expect(areas.floors[0]!.grossSureness?.grossExternal).toEqual(external)
    // The rooms against those faces carry a range too.
    expect(areas.sureness?.reasons?.some((r) => r.kind === 'thicknessAssumed')).toBe(true)
  })

  it('says the range is not stated when a thickness is assumed with no tolerance', () => {
    const outer = labPlan(STUDIO).walls.filter((w) => w.id.startsWith('ext-'))
    const areas = planAreas(surveyPlan(marked(() => outer.map((w) => ({ part: 'wall', id: w.id, value: 'thickness', source: 'assumed' })))))
    expect(areas.grossSureness!.grossExternal).toMatchObject({ source: 'assumed', plusMinus: null, percent: null })
  })

  it('leaves the gross areas alone when only an inner wall\'s thickness is marked', () => {
    const inner = labPlan(STUDIO).walls.filter((w) => !w.id.startsWith('ext-'))[0]!
    const areas = planAreas(surveyPlan(marked(() => [{ part: 'wall', id: inner.id, value: 'thickness', source: 'assumed', tolerance: 0.04 }])))
    expect(areas.grossSureness).toBeUndefined()
  })
})
