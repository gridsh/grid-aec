import { describe, expect, it } from 'vitest'
import { eaveCabin, eaveDoor, eaveWindow, FIFTY, LOW_EAVES, SHALLOW, STEEP } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { ciPlan, type CiPlanResult } from '../../api'

/**
 * SHT-96: a door whose way out passes under the roof's edge lower than its head or than walking
 * headroom fails grid ci unless the plan accepts it (C48); a head close under the roof and a
 * window the roof's edge crosses warn. The cabins are 6 × 4 under a gable whose eaves run along
 * their south and north walls, the walls 0.30 m thick (`eaveCabin`).
 */

function ci(plan: FloorPlan): CiPlanResult {
  const result = ciPlan(plan)
  if (!result.ok) throw new Error(`ciPlan refused: ${JSON.stringify(result)}`)
  return result
}

const CODES = new Set(['opening/eave-low', 'opening/head-at-roof', 'opening/eave-over-window'])
const ours = (result: CiPlanResult): Readonly<Record<string, unknown>>[] => result.findings.filter((f) => CODES.has(String(f['code'])))

describe("doors and windows clear of the roof's edge", () => {
  it('runs after the ways down to the ground', () => {
    const checks = ci(eaveCabin(SHALLOW, [])).checks
    expect(checks[checks.indexOf('doors and edges above the ground reach it or are guarded') + 1]).toBe("doors and windows clear of the roof's edge")
  })

  it('fails the 2.10 m door under the 45 degree cabin\'s edge at 1.75 m, naming the overhang of 0.15 m or the eaves at 2.75 m that clear it', () => {
    // 2.40 - (0.15 + 0.50) × tan 45° = 1.75 m; at the face 2.25 m, so 0.15 m of overhang brings the edge to 2.10 m.
    const result = ci(eaveCabin(STEEP, [eaveDoor('front', 's', 2.55)]))
    const found = ours(result)
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({
      code: 'opening/eave-low',
      severity: 'fail',
      where: ['front', 'cabin'],
      about: 'Door "front"',
      found: "the roof's edge over its way out at 1.75 m, under the 2.10 m it needs (its head 2.10 m, 2.00 m to walk under), on Floor \"Ground floor\"",
      fits: 'an overhang of at most 0.15 m on that side, or the eaves at 2.75 m',
    })
    expect(result.pass).toBe(false)
  })

  it('passes the same door in the gable end, and under the 30 degree roof whose edge stands at 2.34 m', () => {
    expect(ours(ci(eaveCabin(STEEP, [eaveDoor('side', 'e', 1.55)])))).toEqual([])
    expect(ours(ci(eaveCabin(SHALLOW, [eaveDoor('front', 's', 2.55)])))).toEqual([])
  })

  it('reports the door as accepted when the plan accepts it, and passes on it', () => {
    const accepted = [{ code: 'opening/eave-low', where: 'front', reason: 'A porch roof of its own goes over the door' }]
    const result = ci({ ...eaveCabin(STEEP, [eaveDoor('front', 's', 2.55)]), accepted })
    const found = ours(result)
    expect(found).toHaveLength(1)
    expect(found[0]!['severity']).toBe('accepted')
    expect(String(found[0]!['line'])).toContain('kept as the plan accepts it: "A porch roof of its own goes over the door"')
    expect(result.findings.filter((f) => f['severity'] === 'fail' && CODES.has(String(f['code'])))).toEqual([])
  })

  it('warns on the 2.10 m door whose roof meets its outer face at 2.10 m: no room left for a lintel', () => {
    const found = ours(ci(eaveCabin(LOW_EAVES, [eaveDoor('front', 's', 2.55)])))
    expect(found.map((f) => [f['code'], f['severity'], f['where']])).toEqual([['opening/head-at-roof', 'warn', ['front', 's']]])
    expect(found[0]!['found']).toBe('its head 2.10 m, 0.00 m under the roof\'s underside at a face of wall "s", on Floor "Ground floor"')
    // 2.10 - 0.15 = 1.95 m.
    expect(found[0]!['fits']).toBe('its head at 1.95 m or lower, 0.15 m under the roof')
  })

  it('warns on each window of the 50 degree cabin\'s eaves side, the edge at 1.61 m crossing their 2.10 m heads', () => {
    const found = ours(ci(eaveCabin(FIFTY, [eaveWindow('w1', 's', 0.8), eaveWindow('w2', 's', 4)])))
    expect(found.map((f) => [f['code'], f['severity'], f['where']])).toEqual([
      ['opening/eave-over-window', 'warn', ['w1', 's']],
      ['opening/eave-over-window', 'warn', ['w2', 's']],
    ])
    expect(found[0]!['found']).toBe('its head 2.10 m, above the roof\'s edge in front of it at 1.61 m, on Floor "Ground floor"')
    // 2.50 - 0.75 × tan 50° = 1.606 m, cut down to 1.60 m.
    expect(found[0]!['fits']).toBe('its head at 1.60 m or lower, or a shorter overhang on that side')
  })
})
