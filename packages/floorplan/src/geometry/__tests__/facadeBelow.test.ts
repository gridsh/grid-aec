/**
 * SHT-49: an elevation draws the parts under the ground dashed, with the ramp going down, and
 * marks the same floors on every side.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { FACADE_SIDES, planFacade } from '../facade'

const wall = (id: string, start: [number, number], end: [number, number], floor: string) => ({ id, start, end, thickness: 0.3, height: 2.7, floor })
const box = (p: string, floor: string, x: number, y: number) => [wall(`${p}s`, [0, 0], [x, 0], floor), wall(`${p}e`, [x, 0], [x, y], floor), wall(`${p}n`, [x, y], [0, y], floor), wall(`${p}w`, [0, y], [0, 0], floor)]

/** A ground floor 8 by 6 over a basement that fills only its south half, with a ramp down to it. */
function carPark(extra: Record<string, unknown> = {}): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'b1', name: 'B1', level: -3 }, { id: 'g', name: 'Ground', level: 0 }],
    walls: [...box('b', 'b1', 8, 3), ...box('g', 'g', 8, 6)],
    rooms: [
      { id: 'r', name: 'Hall', use: 'living', boundary: ['gs', 'ge', 'gn', 'gw'], floor: 'g' },
      { id: 'c', name: 'Store', use: 'storage', boundary: ['bs', 'be', 'bn', 'bw'], floor: 'b1' },
    ],
    openings: [],
    ...extra,
  })
}

describe('an elevation marks the same floors on every side', () => {
  it('marks the basement on the side where only the ground floor shows, with its name', () => {
    const plan = carPark()
    const sets = FACADE_SIDES.map((side) => planFacade(plan, side).marks.filter((m) => m.kind === 'floor').map((m) => `${m.floor}@${m.level}`))
    for (const set of sets) expect(set).toEqual(sets[0])
    expect(sets[0]).toHaveLength(2)
    const north = planFacade(plan, 'north')
    const b1 = north.marks.find((m) => m.floor === 'b1')!
    expect(b1.level).toBeLessThan(0)
    expect(north.extent!.bottom).toBeLessThanOrEqual(b1.level)
  })

  it('leaves a plan with one floor as it was', () => {
    const plan = parseFloorPlan({ version: '1', floors: [{ id: 'g', name: 'Ground', level: 0 }], walls: box('g', 'g', 8, 6), rooms: [], openings: [] })
    expect(planFacade(plan, 'south').marks.map((m) => m.kind)).toEqual(['ground', 'floor', 'roof'])
    expect(planFacade(plan, 'south').below).toBeUndefined()
  })
})

describe('an elevation draws what lies under the ground', () => {
  it('gives the basement\'s walls cut at the ground line, and nothing above it', () => {
    const south = planFacade(carPark(), 'south')
    const parts = south.below!.faces.filter((f) => f.floor === 'b1')
    expect(parts.length).toBeGreaterThan(0)
    for (const part of parts) for (const ring of part.rings) for (const [, z] of ring) expect(z).toBeLessThanOrEqual(south.ground.level + 1e-9)
  })

  it('gives each ramp that goes down, from its lower end up to the ground', () => {
    const plan = carPark({ ramps: [{ id: 'ramp', from: 'b1', to: 'g', width: 3, run: [[1, 1], [7, 1]] }] })
    const ramp = planFacade(plan, 'south').below!.ramps[0]!
    expect(ramp.id).toBe('ramp')
    expect(ramp.from[1]).toBeLessThan(ramp.to[1])
    expect(ramp.to[1]).toBeLessThanOrEqual(0 + 1e-9)
  })

  it('does not change the plan it reads', () => {
    const plan = carPark()
    const before = JSON.stringify(plan)
    planFacade(plan, 'east')
    expect(JSON.stringify(plan)).toBe(before)
  })
})
