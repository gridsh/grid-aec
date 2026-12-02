import { describe, expect, it } from 'vitest'
import type { FloorPlan, Opening, Wall } from '../plan'
import { checkOpeningClearances } from '../openingClearance'

const wall = (id: string, extra: Partial<Wall> = {}): Wall => ({ id, start: [0, 0], end: [8, 0], thickness: 0.2, height: 2.95, kind: 'exterior', ...extra })
const opening = (id: string, offset: number, extra: Partial<Opening> = {}): Opening => ({ id, wall: 'w1', type: 'window', offset, width: 1, sill: 0.9, height: 1.2, ...extra })
const plan = (walls: Wall[], openings: Opening[], floors?: FloorPlan['floors']): FloorPlan => ({
  version: '1',
  units: 'm',
  walls,
  rooms: [],
  openings,
  ...(floors === undefined ? {} : { floors })
})
const two = [{ id: 'g', name: 'Ground', level: 0 }, { id: 'f1', name: 'First', level: 1 }]

describe('a narrow pier between openings', () => {
  it('notes a 50 mm pier on the second opening, naming the first', () => {
    const found = checkOpeningClearances(plan([wall('w1')], [opening('win', 3.1), opening('door', 1, { type: 'door', width: 2.05, sill: 0, height: 2.1 })]))
    expect(found.map((i) => [i.code, i.id, i.severity, i.hits])).toEqual([['opening/narrow-pier', 'win', 'warning', ['door']]])
    expect(found[0]!.message).toContain('50 mm')
  })

  it('leaves a pier of the limit, touching openings and other walls alone', () => {
    expect(checkOpeningClearances(plan([wall('w1')], [opening('a', 1), opening('b', 2.3)]))).toEqual([])
    expect(checkOpeningClearances(plan([wall('w1')], [opening('a', 1), opening('b', 2)]))).toEqual([])
    expect(checkOpeningClearances(plan([wall('w1'), wall('w2')], [opening('a', 1), opening('b', 2.05, { wall: 'w2' })]))).toEqual([])
  })

  it('does not read a dividing line', () => {
    expect(checkOpeningClearances(plan([wall('w1', { virtual: true })], [opening('a', 1), opening('b', 2.05)]))).toEqual([])
  })
})

describe('a head close to the floor above', () => {
  const heads = (floors: FloorPlan['floors'], height: number): string[] =>
    checkOpeningClearances(plan([wall('w1', { floor: 'g' })], [opening('d', 1, { type: 'door', sill: 0, height })], floors)).map((i) => i.code)

  it('notes a 2.85 m head under a 2.95 m wall with a floor above', () => {
    const found = checkOpeningClearances(plan([wall('w1', { floor: 'g' })], [opening('d', 1, { type: 'door', sill: 0, height: 2.85 })], two))
    expect(found.map((i) => i.code)).toEqual(['opening/head-near-floor-above'])
    expect(found[0]!.message).toContain('100 mm')
  })

  it('does not note it on the top floor, or a head with room left', () => {
    expect(heads([{ id: 'g', name: 'Ground', level: 0 }], 2.85)).toEqual([])
    expect(heads(two, 2.1)).toEqual([])
  })

  it('does not change the plan it reads', () => {
    const given = plan([wall('w1', { floor: 'g' })], [opening('d', 1, { type: 'door', sill: 0, height: 2.85 })], two)
    const before = JSON.stringify(given)
    checkOpeningClearances(given)
    expect(JSON.stringify(given)).toBe(before)
  })
})
