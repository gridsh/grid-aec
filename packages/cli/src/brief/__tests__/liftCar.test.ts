/**
 * LVL-41: the brief's `lift_car`, the person's least car, read with its depth and car door and
 * set against the car every lift's rooms state.
 */
import { describe, expect, it } from 'vitest'
import { edit, stairRoomHouse } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan, LiftCar } from '@ongrid/floorplan/types/floorplan'
import { BriefRefused, briefJson, parseBrief, parseBriefLines } from '../brief'
import { briefLines } from '../lines'

const CAR = { value: 1.1, depth: 1.4, level: 'must', source: 'given', quote: 'a car of 1.1 by 1.4' }
const brief = (car: Record<string, unknown> = CAR) => parseBrief({ figures: { lift_car: car } }, { versionNeeded: false })

const liftHouse = (cars: Record<string, LiftCar> = {}): FloorPlan =>
  edit(stairRoomHouse({ use: 'lift' }), (copy) => {
    copy.rooms = copy.rooms.map((r) => (cars[r.id] === undefined ? r : { ...r, liftCar: cars[r.id]! }))
  })

const liftLines = (plan: FloorPlan, car?: Record<string, unknown>) => briefLines(plan, brief(car)).filter((l) => l.wish === 'lift_car')

describe('the brief\'s lift car (LVL-41)', () => {
  it('reads the width as value, the depth and the car door, and writes them back', () => {
    const read = brief({ ...CAR, door: 0.9 })
    expect(read.figures[0]).toMatchObject({ figure: 'lift_car', value: 1.1, lift: { depth: 1.4, door: 0.9 } })
    expect((briefJson(read)['figures'] as Record<string, unknown>)['lift_car']).toEqual({ value: 1.1, depth: 1.4, door: 0.9, level: 'must', source: 'given', quote: 'a car of 1.1 by 1.4' })
    expect(brief().figures[0]!.lift).toEqual({ depth: 1.4, door: null })
  })

  it('refuses a lift car with no depth, and a depth on another figure', () => {
    const noDepth = Object.fromEntries(Object.entries(CAR).filter(([key]) => key !== 'depth'))
    expect(() => brief(noDepth)).toThrow(BriefRefused)
    expect(() => brief(noDepth)).toThrow('figures.lift_car needs depth')
    const parts = parseBriefLines({ figures: { door_width: { value: 0.9, depth: 1, level: 'must', source: 'assumed' }, lift_car: CAR } }, { versionNeeded: false })
    expect(parts.refused.map((r) => r.where)).toEqual(['figures.door_width'])
  })

  it('is met by a car at least as large, said with the car as stated', () => {
    const lines = liftLines(liftHouse({ 'first-stair': { width: 1.1, depth: 1.4, door: 0.9 } }))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ state: 'met', drawn: '1.10 m by 1.40 m, car door 0.90 m' })
    expect(lines[0]!.text).toContain('"Stair" lift car asked at least 1.10 m by 1.40 m, stated 1.10 m by 1.40 m, car door 0.90 m.')
  })

  it('is missed by a car narrower or shallower, and by a car door narrower than the one asked', () => {
    expect(liftLines(liftHouse({ 'ground-stair': { width: 1, depth: 1.25 } }))[0]!.state).toBe('missed')
    expect(liftLines(liftHouse({ 'ground-stair': { width: 1.2, depth: 1.5, door: 0.8 } }), { ...CAR, door: 0.9 })[0]!.state).toBe('missed')
  })

  it('is open when the lift states no car, or no car door the figure asks for, or the plan has no lift', () => {
    const none = liftLines(liftHouse())
    expect(none.map((l) => l.state)).toEqual(['open'])
    expect(none[0]!.text).toContain('the lift states no car (liftCar on one of its rooms states it)')
    const noDoor = liftLines(liftHouse({ 'ground-stair': { width: 1.2, depth: 1.5 } }), { ...CAR, door: 0.9 })
    expect(noDoor.map((l) => l.state)).toEqual(['open'])
    expect(noDoor[0]!.text).toContain('the lift states no car door')
    const stairs = liftLines(stairRoomHouse())
    expect(stairs.map((l) => l.state)).toEqual(['open'])
    expect(stairs[0]!.text).toContain('lift car asked at least 1.10 m by 1.40 m: the plan has no room used as a lift.')
  })

  it('says when the rooms of one shaft state different cars, and measures the least of each', () => {
    const lines = liftLines(liftHouse({ 'ground-stair': { width: 1.2, depth: 1.5 }, 'second-stair': { width: 1, depth: 1.5 } }))
    expect(lines.map((l) => l.state)).toEqual(['open', 'missed'])
    expect(lines[0]!.text).toContain('its rooms state different cars')
    expect(lines[1]!.drawn).toBe('1.00 m by 1.50 m')
  })
})
