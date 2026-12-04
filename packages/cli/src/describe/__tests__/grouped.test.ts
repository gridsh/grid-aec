/** CMD-95: repeated openings, columns and bays described as groups, not one line each. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { describeText } from '../card'
import { planFacts } from '../facts'
import { evenSpacing, idRuns } from '../grouped'

type Tuple = [number, number]
const wall = (id: string, start: Tuple, end: Tuple, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ id, start, end, thickness: 0.2, height: 6, kind: 'exterior', ...extra })

/** A hall 240 × 30 whose south wall holds `doors` doors 3 m wide at 4 m centres. */
function hall(extra: Record<string, unknown>, doors = 60, doorCentre = (i: number): number => 2 + i * 4): Record<string, unknown> {
  return {
    version: '1',
    units: 'm',
    walls: [wall('s', [0, 0], [240, 0]), wall('e', [240, 0], [240, 30]), wall('n', [240, 30], [0, 30]), wall('w', [0, 30], [0, 0])],
    rooms: [{ id: 'hall', name: 'Hall', boundary: ['s', 'e', 'n', 'w'], use: 'warehouse' }],
    openings: Array.from({ length: doors }, (_, i) => ({ id: `dock${i + 1}`, type: 'door', wall: 's', offset: doorCentre(i) - 1.5, width: 3, height: 3, sill: 0 })),
    ...extra,
  }
}

const text = (plan: Record<string, unknown>, audience: 'person' | 'agent', length: 'rooms' | 'walls' = 'rooms'): string => describeText(planFacts(parseFloorPlan(plan)), length, audience)

describe('openings alike in a room', () => {
  it('say sixty dock doors once, with their spacing, for a person', () => {
    const out = text(hall({}), 'person')
    expect(out).toContain('60 doors 3 m wide to outside, S side at 4 m centres.')
    expect(out.split('\n').filter((l) => l.startsWith('  Door'))).toEqual([])
    expect(out).not.toMatch(/dock\d/)
  })

  it('give an agent the group with its ids as one run', () => {
    const out = text(hall({}), 'agent')
    expect(out).toContain('x60 d3>OUT S every 4 ids dock1-dock60')
    expect(out).not.toContain('dock30 ')
  })

  it('leave the spacing out when the centres are uneven', () => {
    const out = text(hall({}, 5, (i) => 2 + i * 4 + (i === 2 ? 1 : 0)), 'person')
    expect(out).toContain('5 doors 3 m wide to outside, S side.')
  })

  it('keep fewer than four alike as they were, one line each', () => {
    const out = text(hall({}, 3), 'person')
    expect(out.split('\n').filter((l) => l.startsWith('  Door'))).toHaveLength(3)
    expect(text(hall({}, 3), 'agent')).toContain('dock1 d3>OUT S')
  })

  it('group a wall\'s openings in the long form', () => {
    expect(text(hall({}), 'person', 'walls')).toContain('60 doors 3 m wide (Hall | outside) at 4 m centres')
    expect(text(hall({}), 'agent', 'walls')).toContain('x60 d w3 from 0.5 every 4')
  })
})

describe('columns alike', () => {
  const grid = Array.from({ length: 111 }, (_, i) => ({ id: `c${i + 1}`, shape: 'square', width: 0.4, depth: 0.4, at: [6 + (i % 37) * 6, 10 + Math.floor(i / 37) * 5] }))

  it('are said as a grid of a size, in one short line', () => {
    const out = text(hall({ columns: grid }, 0), 'person')
    const line = out.split('\n').find((l) => l.startsWith('  Columns'))!
    expect(line).toBe('  Columns (111): 111 of 0.4 × 0.4 m, in Hall, on a grid of 37 by 3 at 6 × 5 m centres.')
  })

  it('give an agent the grid and the ids as a run', () => {
    const line = text(hall({ columns: grid }, 0), 'agent').split('\n').find((l) => l.startsWith('COLUMNS'))!
    expect(line).toBe('COLUMNS x111 sq0.4x0.4 hall grid 37x3 every 6x5 ids c1-c111')
  })

  it('say a row, a span and a different size apart', () => {
    const row = Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, shape: 'round', width: 0.5, at: [10 + i * 8, 15] }))
    const odd = [{ id: 'a', shape: 'square', width: 0.3, at: [3, 3] }, { id: 'b', shape: 'square', width: 0.3, at: [50, 9] }, { id: 'c', shape: 'square', width: 0.3, at: [51, 20] }, { id: 'd', shape: 'square', width: 0.3, at: [70, 5] }]
    const out = text(hall({ columns: [...row, ...odd] }, 0), 'person')
    expect(out).toContain('5 of 0.5 m round, in Hall, in a row at 8 m centres')
    expect(out).toContain('4 of 0.3 × 0.3 m, in Hall, between 3, 3 and 70, 20')
  })
})

describe('bays alike', () => {
  const bays = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, at: [10 + i * 4, 10], width: 3.5, length: 15 })),
    ...Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, at: [10 + i * 3, 25], width: 2.5, length: 5 })),
  ]

  it('are counted by size', () => {
    const plan = hall({ bays }, 0)
    expect(text(plan, 'person')).toContain('By size: 9 of 2.5 × 5 m and 6 of 3.5 × 15 m.')
    expect(text(plan, 'agent')).toMatch(/^BAYS 15 .*sizes 2\.5x5 9, 3\.5x15 6$/m)
  })
})

describe('the helpers', () => {
  it('find an even spacing only when every gap is the same', () => {
    expect(evenSpacing([0, 4, 8, 12])).toBe(4)
    expect(evenSpacing([0, 4, 9, 12])).toBeNull()
    expect(evenSpacing([5])).toBeNull()
  })

  it('write runs of ids, and cap them', () => {
    expect(idRuns(['d1', 'd2', 'd3', 'd7', 'x', 'y1', 'y2']).shown).toEqual(['d1-d3', 'd7', 'x', 'y1', 'y2'])
    expect(idRuns(Array.from({ length: 30 }, (_, i) => `k${i * 2}`)).more).toBe(18)
  })
})
