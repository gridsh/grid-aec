/**
 * CMD-107: a ramp marked pedestrian or shared is a way through, as a stair is.
 *
 * The basement car park with its mouth to the street closed: only its ramp leaves the basement,
 * brought up into the entrance hall on the ground floor.
 */
import { describe, expect, it } from 'vitest'
import { edit } from '@ongrid/floorplan/test-support/plans'
import { basementCarPark } from '@ongrid/floorplan/test-support/parking'
import { floorJoins } from '@ongrid/floorplan/geometry/floorJoins'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { routeBetween } from '../measure'
import { surveyPlan } from '../survey'

type Use = 'vehicle' | 'pedestrian' | 'shared' | undefined

/** The ramp comes up inside the hall (8 m long, 3 m up), and no opening leads from the basement to the street. */
const carPark = (use: Use, run: number[][] = [[1.8, 9], [1.8, 17]]): FloorPlan =>
  edit(basementCarPark(), (copy) => {
    copy.openings = copy.openings.filter((o) => o.id !== 'ramp-mouth')
    copy.ramps = [{ id: 'ramp', name: 'Car ramp', from: 'B1', to: 'ground', width: 3.2, run: run as [number, number][], ...(use === undefined ? {} : { use }) }]
  })

describe('a ramp people walk (CMD-107)', () => {
  it('a ramp marked pedestrian or shared joins the room at each end', () => {
    for (const use of ['pedestrian', 'shared'] as const) {
      const found = floorJoins(carPark(use))
      expect(found.joins.filter((j) => j.kind === 'ramp')).toEqual([
        { kind: 'ramp', via: 'ramp', lower: { floor: 'B1', room: 'car-park' }, upper: { floor: 'ground', room: 'hall' } },
      ])
      expect(found.ramps.map((r) => r.id)).toEqual(['ramp'])
    }
  })

  it('a ramp for vehicles, or one that states no use, joins nothing', () => {
    for (const use of ['vehicle', undefined] as const) expect(floorJoins(carPark(use)).joins.filter((j) => j.kind === 'ramp')).toEqual([])
  })

  it('a ramp with an end in no room joins nothing', () => {
    expect(floorJoins(carPark('pedestrian', [[1.8, 9], [1.8, 27]])).joins.filter((j) => j.kind === 'ramp')).toEqual([])
  })

  it('the way out from the basement goes up the ramp, with its slope and its length on the way', () => {
    const route = routeBetween(surveyPlan(carPark('pedestrian')), 'car-park', 'outside')!
    expect(route).not.toBeNull()
    const step = route.steps.find((s) => s.type === 'ramp')!
    expect(step.via).toBe('ramp')
    expect(step.into).toBe('hall')
    expect(step.width).toBe(3.2)
    expect(step.slope).toBeCloseTo(37.5, 6)
    expect(route.steps.at(-1)!.via).toBe('d-hall')
    expect(route.floors).toEqual(['B1', 'ground'])
    expect(route.length).not.toBeNull()
    expect(route.onStairs).toBeCloseTo(8, 6)
  })

  it('the same plan with a ramp for vehicles has no way out from the basement', () => {
    expect(routeBetween(surveyPlan(carPark('vehicle')), 'car-park', 'outside')).toBeNull()
  })
})
