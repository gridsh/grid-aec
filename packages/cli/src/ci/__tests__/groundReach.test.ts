import { describe, expect, it } from 'vitest'
import { cabinWithLanding, edit, lakesideCabin, loftOverLiving, raisedCabin, upperDoor } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { ciPlan, type CiPlanResult } from '../../api'

/**
 * SHT-95: a door whose floor stands more than a step over the ground with nothing drawn in front
 * of it fails grid ci unless the plan accepts it (C48); an open edge over a drop and a deck reached
 * only from inside warn.
 */

function ci(plan: FloorPlan): CiPlanResult {
  const result = ciPlan(plan)
  if (!result.ok) throw new Error(`ciPlan refused: ${JSON.stringify(result)}`)
  return result
}

const CODES = new Set(['opening/door-no-steps', 'floor/edge-unguarded', 'item/deck-no-way-down'])
const ours = (result: CiPlanResult): Readonly<Record<string, unknown>>[] => result.findings.filter((f) => CODES.has(String(f['code'])))

describe('doors and edges above the ground reach it or are guarded', () => {
  it('runs after glass meets solid walls', () => {
    const checks = ci(raisedCabin()).checks
    expect(checks[checks.indexOf('glass meets solid walls at a face or a post') + 1]).toBe('doors and edges above the ground reach it or are guarded')
  })

  it('fails the cabin door 0.45 m above the ground with nothing in front of it, naming the steps to the south: 3 risers of 0.15 m', () => {
    const result = ci(raisedCabin())
    const found = ours(result)
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({
      code: 'opening/door-no-steps',
      severity: 'fail',
      where: ['front', 'cabin'],
      about: 'Door "front"',
      found: 'its floor 0.45 m above the ground outside it, on Floor "Ground floor", with no steps, ramp, deck or landing in front of it',
      fits: 'steps down to the south: 3 risers of 0.15 m',
    })
    expect(result.pass).toBe(false)
  })

  it('passes with three steps in front of the door, and on a 0.15 m plinth', () => {
    const stepped = edit(raisedCabin(), (copy) => {
      copy.site = { ...copy.site, things: [{ id: 'st', kind: 'steps', points: [[3, -0.1], [3, -0.94]], width: 1, levels: [0, -0.45], risers: 3 }] }
    })
    expect(ours(ci(stepped))).toEqual([])
    expect(ours(ci(raisedCabin(0.15)))).toEqual([])
  })

  it('reports the door as accepted when the plan accepts it, and passes on it', () => {
    const accepted = [{ code: 'opening/door-no-steps', where: 'front', reason: 'The steps are built on site from the old ones' }]
    const result = ci({ ...raisedCabin(), accepted })
    const found = ours(result)
    expect(found).toHaveLength(1)
    expect(found[0]!['severity']).toBe('accepted')
    expect(String(found[0]!['line'])).toContain('kept as the plan accepts it: "The steps are built on site from the old ones"')
    expect(result.findings.filter((f) => f['severity'] === 'fail' && CODES.has(String(f['code'])))).toEqual([])
  })

  it('warns on the landing 0.40 m up in front of the door, guarded on three sides with no steps, and not on the door', () => {
    const found = ours(ci(cabinWithLanding()))
    expect(found.map((f) => [f['code'], f['severity'], f['about']])).toEqual([['item/deck-no-way-down', 'warn', 'Room "Landing"']])
    expect(found[0]!['found']).toBe('0.40 m above the ground, walled or guarded on every side, with no steps and no door but the building\'s, on Floor "Ground floor"')
  })

  it('gives nothing for the lakeside deck 0.42 m up with its steps only at its far end, about 10 m from the door', () => {
    expect(ours(ci(lakesideCabin()))).toEqual([])
  })

  it('warns on the loft\'s open edge over the double-height living room, a drop of 2.66 m, and not with a railing there', () => {
    const found = ours(ci(loftOverLiving()))
    expect(found.map((f) => [f['code'], f['severity'], f['where']])).toEqual([['floor/edge-unguarded', 'warn', ['loft', 'edge']]])
    expect(found[0]!['found']).toBe('open from (3.00, 0.10) to (3.00, 2.90), 2.80 m long, over a drop of 2.66 m, on Floor "Loft"')
    expect(ours(ci(loftOverLiving(true)))).toEqual([])
  })

  it('gives nothing for the balcony at +3.00 m guarded on its three open sides, nor for the door on the floor 3.00 m up', () => {
    expect(ours(ci(upperDoor(true)))).toEqual([])
    expect(ours(ci(upperDoor(false)))).toEqual([])
  })
})
