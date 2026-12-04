import { describe, expect, it } from 'vitest'
import { checkPlanSanity } from '../rules'
import { liftZoning } from '../liftZoning'
import { floorElevations } from '../elevations'
import { liftTower } from '../../test-support/liftTower'

const doorless = (plan: Parameters<typeof checkPlanSanity>[0]): string[] =>
  checkPlanSanity(plan)
    // The function floors' lobbies have no way in either (no stair is drawn): only the cars count here.
    .findings.filter((f) => (f.code === 'room_without_door' || f.code === 'no_route_to_exit') && f.rooms.some((id) => id.includes('-car-')))
    .map((f) => `${f.code} ${f.floor} ${f.rooms.join(',')}`)

describe('a lift shaft that passes a floor (LVL-55)', () => {
  it('is no room without a door on the floors it passes', () => {
    expect(doorless(liftTower())).toEqual([])
  })

  it('is still said when no floor of its shaft has a way in', () => {
    const found = doorless(liftTower({ cDoors: [] }))
    expect(found).toContain('room_without_door g g-car-c')
    expect(found.filter((line) => line.endsWith('-car-c'))).toHaveLength(6)
    expect(found.some((line) => line.endsWith('-car-a'))).toBe(false)
  })
})

describe('liftZoning (LVL-55)', () => {
  it('gives each car its stops, the floors it passes and its travel', () => {
    const plan = liftTower()
    const lifts = liftZoning(plan)
    const levels = floorElevations(plan).floors
    expect(lifts.cars.map((c) => [c.id, c.name, c.stops.map((s) => s.floor), c.passes.map((p) => p.floor)])).toEqual([
      ['g-car-a', 'Lift A', ['g', 'l5'], ['l1', 'l2', 'l3', 'l4']],
      ['g-car-b', 'Lift B', ['g', 'l5'], ['l1', 'l2', 'l3', 'l4']],
      ['g-car-c', 'Lift C', ['g', 'l3', 'l4', 'l5'], ['l1', 'l2']],
    ])
    const a = lifts.cars[0]!
    expect(a.stops[0]!.landings).toEqual(['g-lobby'])
    expect(a.stops[0]!.openings).toEqual(['g-da'])
    expect(a.travel).toBeCloseTo(levels.get('l5')!.floorLevel - levels.get('g')!.floorLevel, 6)
    expect(a.travel).toBeGreaterThan(10)
    expect([a.lowest, a.highest]).toEqual(['g', 'l5'])
  })

  it('puts cars that open onto one landing in one bank', () => {
    const lifts = liftZoning(liftTower())
    // All three open onto the ground floor's lobby: one bank.
    expect(lifts.banks.map((b) => [b.number, b.cars, b.stops, b.passes])).toEqual([[1, ['g-car-a', 'g-car-b', 'g-car-c'], ['g', 'l3', 'l4', 'l5'], ['l1', 'l2']]])
    // Only the express pair share a landing when the local car stops nowhere they do.
    const apart = liftZoning(liftTower({ cDoors: ['l3', 'l4'] }))
    expect(apart.banks.map((b) => b.cars)).toEqual([['g-car-a', 'g-car-b'], ['g-car-c']])
  })

  it('gives the zoning table floor by floor and the floors no passenger lift stops at', () => {
    const lifts = liftZoning(liftTower())
    expect(lifts.floors.map((f) => [f.floor, f.stops, f.passes])).toEqual([
      ['g', ['g-car-a', 'g-car-b', 'g-car-c'], []],
      ['l1', [], ['g-car-a', 'g-car-b', 'g-car-c']],
      ['l2', [], ['g-car-a', 'g-car-b', 'g-car-c']],
      ['l3', ['g-car-c'], ['g-car-a', 'g-car-b']],
      ['l4', ['g-car-c'], ['g-car-a', 'g-car-b']],
      ['l5', ['g-car-a', 'g-car-b', 'g-car-c'], []],
    ])
    expect(lifts.notReached).toEqual(['l1', 'l2'])
  })

  it('reads a lift named a service lift as no passenger lift', () => {
    const lifts = liftZoning(liftTower({ cName: 'Service lift' }))
    const c = lifts.cars.find((car) => car.id === 'g-car-c')!
    expect([c.passenger, c.passengerFrom]).toEqual([false, 'name'])
    expect(lifts.cars[0]!.passengerFrom).toBe('assumed')
    expect(lifts.notReached).toEqual(['l1', 'l2', 'l3', 'l4'])
  })

  it('says nothing is unreached on a plan with no lift', () => {
    const plan = liftTower()
    const none = liftZoning({ ...plan, rooms: plan.rooms.filter((r) => r.use !== 'lift') })
    expect([none.cars, none.banks, none.notReached]).toEqual([[], [], []])
  })
})
