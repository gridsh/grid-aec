/**
 * ARE-129: a street frontage drawn as a run of short edges is one frontage.
 *
 * The lab's G series house (outside face x 3 to 12, y 10 to 20) on its 15 × 30 m plot, the street
 * edge drawn as a curve: 12 chords from (0, 0) to (15, 0) on a circle bowing 2 m south (radius
 * 15.0625 m, centre (7.5, 13.0625)), each chord turning about 5° from the last. Edges 1 to 12 are
 * the curve, 13 the east side, 14 the north, 15 the west.
 */
import { describe, expect, it } from 'vitest'
import { checkPlanSanity, plotBoundary, streetFrontages, type FloorPlan } from '../index'
import { parseFloorPlan } from '../../types/floorplan'
import { labPlanText } from '../../test-support/lab'

/** The lab's house with `site` as its site. */
function houseInPlot(site: Record<string, unknown>): FloorPlan {
  const raw = JSON.parse(labPlanText('G/scenarios/s01b-site-fields.json')) as Record<string, unknown>
  return parseFloorPlan({ ...raw, site: { boundary: [[0, 0], [15, 0], [15, 30], [0, 30]], streets: [1], ...site } })
}

const CHORDS = 12
const RADIUS = 15.0625
const CENTRE = [7.5, 13.0625] as const

/** The curve's 13 points, west to east. */
function curve(): number[][] {
  const from = Math.atan2(-CENTRE[1], -CENTRE[0])
  const to = Math.atan2(-CENTRE[1], 15 - CENTRE[0])
  return Array.from({ length: CHORDS + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / CHORDS
    return i === 0 ? [0, 0] : i === CHORDS ? [15, 0] : [CENTRE[0] + RADIUS * Math.cos(angle), CENTRE[1] + RADIUS * Math.sin(angle)]
  })
}

const STREET = Array.from({ length: CHORDS }, (_, i) => i + 1)
const curved = (site: Record<string, unknown> = {}): FloorPlan =>
  houseInPlot({ boundary: [...curve(), [15, 30], [0, 30]], streets: STREET, setbacks: [{ from: 'street', distance: 12, source: 'given' }, { from: 'all', distance: 3, source: 'given' }], ...site })

describe('a curved street frontage (ARE-129)', () => {
  it('is one frontage of its twelve edges, as long as the run', () => {
    const plot = plotBoundary(curved())!
    const frontages = streetFrontages(plot.edges)
    expect(frontages.map((f) => f.edges)).toEqual([STREET])
    const run = plot.edges.slice(0, CHORDS).reduce((sum, e) => sum + e.length, 0)
    expect(frontages[0]!.length).toBeCloseTo(run, 9)
    // Just short of the true curve's 15.69 m.
    expect(frontages[0]!.length).toBeGreaterThan(15.6)
  })

  it('is named once by the set-back check, at its nearest edge', () => {
    const found = checkPlanSanity(curved()).findings.filter((f) => f.code === 'setback_short')
    expect(found).toHaveLength(1)
    expect(found[0]!.message).toMatch(/^The building is \d+\.\d\d m from the street frontage, edges 1 to 12; you asked for 12\.00 m$/)
  })

  it('stays apart where the street, the set-back or a corner says two', () => {
    // A corner plot's two streets turn a right angle: two edges, no frontage.
    expect(streetFrontages(plotBoundary(houseInPlot({ streets: [1, 2] }))!.edges)).toEqual([])
    // Two streets named along the curve: two frontages.
    const named = curved({ streetNames: [...STREET.slice(0, 6).map((edge) => ({ edge, name: 'Quay Street' })), ...STREET.slice(6).map((edge) => ({ edge, name: 'Mill Lane' }))] })
    expect(streetFrontages(plotBoundary(named)!.edges).map((f) => f.edges)).toEqual([STREET.slice(0, 6), STREET.slice(6)])
    // A set-back asked for one edge of the run breaks it there.
    const one = curved({ setbacks: [{ from: 'street', distance: 12 }, { from: 4, distance: 11 }] })
    expect(streetFrontages(plotBoundary(one)!.edges).map((f) => f.edges)).toEqual([[1, 2, 3], STREET.slice(4)])
  })

  it('runs on past the last edge to the first, and goes all the way round a round plot', () => {
    // The boundary starts half way along the curve: edges 10 to 15 and 1 to 6 are the curve.
    const points = curve()
    const plot = plotBoundary(curved({ boundary: [...points.slice(6), [15, 30], [0, 30], ...points.slice(0, 6)], streets: [1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 14, 15] }))!
    expect(streetFrontages(plot.edges).map((f) => f.edges)).toEqual([[10, 11, 12, 13, 14, 15, 1, 2, 3, 4, 5, 6]])
    const ring = Array.from({ length: 24 }, (_, i) => [10 * Math.cos((i * Math.PI) / 12), 10 * Math.sin((i * Math.PI) / 12)])
    const round = plotBoundary(houseInPlot({ boundary: ring, streets: ring.map((_, i) => i + 1) }))!
    expect(streetFrontages(round.edges).map((f) => f.edges)).toEqual([ring.map((_, i) => i + 1)])
  })
})
