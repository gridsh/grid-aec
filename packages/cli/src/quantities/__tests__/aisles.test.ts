/**
 * CMD-115: the aisles between rows of items: rows found from items side by side facing the same
 * way; each aisle's length, narrowest point and what narrows it, and its kind from the facing;
 * each row's ends; the person's figures met and missed; one room and one floor.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { surveyPlan } from '../survey'
import { aislesData, aislesLines, planAisles, type AisleAsk } from '../aisles'

const L = (v: number): string => `${v.toFixed(2)} m`

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.1, height: 3, kind: 'exterior' })

/** A hall `w` × `h` between wall centre lines, its floor from 0.05 to w − 0.05. */
function hall(w: number, h: number, items: unknown[], extra: Record<string, unknown> = {}): unknown {
  return {
    version: '1',
    units: 'm',
    walls: [wall('s', [0, 0], [w, 0]), wall('e', [w, 0], [w, h]), wall('n', [0, h], [w, h]), wall('w', [0, h], [0, 0])],
    rooms: [{ id: 'hall', name: 'Data hall', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [],
    items,
    ...extra,
  }
}

/**
 * A row of `count` racks 0.6 wide and `depth` deep, their backs on the line y = `back`, facing
 * north (turn 0, standing above the line) or south (turn 180, below it), from x = `x0`.
 */
function racks(prefix: string, count: number, x0: number, back: number, facing: 'north' | 'south', depth = 1.2): unknown[] {
  const y = facing === 'north' ? back + depth / 2 : back - depth / 2
  return Array.from({ length: count }, (_, i) => ({ id: `${prefix}${i + 1}`, kind: 'rack', at: [x0 + 0.3 + 0.6 * i, y], size: [0.6, depth], height: 2, turn: facing === 'north' ? 0 : 180 }))
}

const measure = (plan: unknown, ask: AisleAsk = {}) => {
  const survey = surveyPlan(parseFloorPlan(plan))
  return { survey, found: planAisles(survey, ask) }
}

describe('CMD-115: the aisles between rows of items', () => {
  // Four rows of ten racks along x from 2 to 8: row 1 faces north, row 2 south (a cold aisle
  // between, 1.2 m), row 3 north (a hot aisle between rows 2 and 3, 1.0 m), row 4 south (cold, 1.2 m).
  const hallOfRacks = (more: unknown[] = []) =>
    hall(12, 10, [
      ...racks('a', 10, 2, 1, 'north'), // y 1 to 2.2
      ...racks('b', 10, 2, 4.6, 'south'), // y 3.4 to 4.6
      ...racks('c', 10, 2, 5.6, 'north'), // y 5.6 to 6.8
      ...racks('d', 10, 2, 9.2, 'south'), // y 8.0 to 9.2
      ...more,
    ])

  it('finds the rows and the cold, hot and cold aisles between them, with their widths', () => {
    const { found } = measure(hallOfRacks())
    expect(found.rows.map((r) => [r.row, r.items.length, r.length, r.facing])).toEqual([
      [1, 10, 6, 'north'],
      [2, 10, 6, 'south'],
      [3, 10, 6, 'north'],
      [4, 10, 6, 'south'],
    ])
    expect(found.rows[1]!.items[0]).toBe('b10')
    expect(found.aisles.map((x) => [x.rows, x.kind, x.airflow, x.length, x.narrowest, x.widest, x.narrowedBy])).toEqual([
      [[1, 2], 'fronts', 'cold', 6, 1.2, 1.2, null],
      [[2, 3], 'backs', 'hot', 6, 1, 1, null],
      [[3, 4], 'fronts', 'cold', 6, 1.2, 1.2, null],
    ])
    // Rows 1 and 3 face across rows 2 and 4: never an aisle with a row between.
    expect(found.aisles.some((x) => x.rows[0] === 1 && x.rows[1] === 3)).toBe(false)
  })

  it('measures each end of each row to the wall, square out over the end rack\'s depth', () => {
    const { found } = measure(hallOfRacks(), { clearance: 2.5 })
    const row1 = found.rows[0]!
    expect(row1.ends.map((e) => [e.end, e.item, e.way, e.bound])).toEqual([
      ['first', 'a1', 'west', { kind: 'wall', id: 'w' }],
      ['last', 'a10', 'east', { kind: 'wall', id: 'e' }],
    ])
    expect(row1.ends[0]!.clear).toBeCloseTo(1.95, 6)
    expect(row1.ends[1]!.clear).toBeCloseTo(3.95, 6)
    expect(row1.ends.map((e) => [e.figure, e.short])).toEqual([[2.5, true], [2.5, false]])
  })

  it('says what narrows an aisle: a column standing in it', () => {
    const plan = { ...(hallOfRacks() as Record<string, unknown>), columns: [{ id: 'col1', shape: 'square', at: [5, 2.5], width: 0.4 }] }
    const { found } = measure(plan, { width: 1.2 })
    const cold = found.aisles[0]!
    // The column stands 2.3 to 2.7 across the aisle from 2.2 to 3.4: the longest clear stretch is 0.7.
    expect(cold.narrowest).toBeCloseTo(0.7, 6)
    expect(cold.widest).toBeCloseTo(1.2, 6)
    expect(cold.narrowedBy).toEqual({ kind: 'column', id: 'col1' })
    expect(cold.at[0]).toBeGreaterThan(4.8)
    expect(cold.at[0]).toBeLessThan(5.2)
    expect(cold.at[1]).toBeCloseTo(3.05, 6)
    expect([cold.figure, cold.short]).toEqual([1.2, true])
    expect(found.aisles[2]!.short).toBe(false)
  })

  it('takes the narrowest point where the racks of a row are of different depths', () => {
    const deep = racks('a', 10, 2, 1, 'north').map((r, i) => (i === 4 ? { ...(r as Record<string, unknown>), at: [2 + 0.3 + 0.6 * 4, 1 + 0.7], size: [0.6, 1.4] } : r))
    const { found } = measure(hall(12, 10, [...deep, ...racks('b', 10, 2, 4.6, 'south')]))
    expect(found.aisles).toHaveLength(1)
    expect(found.aisles[0]!.narrowest).toBeCloseTo(1, 6)
    expect(found.aisles[0]!.widest).toBeCloseTo(1.2, 6)
    expect(found.aisles[0]!.at[0]).toBeCloseTo(2 + 0.3 + 0.6 * 4, 6)
  })

  it('reads a front facing a back as front to back, naming the row whose fronts face it first', () => {
    const { found } = measure(hall(12, 10, [...racks('a', 5, 2, 1, 'north'), ...racks('b', 5, 2, 3.4, 'north')]))
    expect(found.aisles.map((x) => [x.rows, x.kind, x.airflow, x.narrowest])).toEqual([[[1, 2], 'front-to-back', null, 1.2]])
    const behind = measure(hall(12, 10, [...racks('a', 5, 2, 2.2, 'south'), ...racks('b', 5, 2, 4.6, 'south')])).found
    // Row 1 (its fronts on y = 1) faces away; row 2's fronts (y = 3.4) face row 1's backs (y = 2.2).
    expect(behind.aisles.map((x) => [x.rows, x.kind])).toEqual([[[2, 1], 'front-to-back']])
  })

  it('gives no airflow between rows that are not all racks, and a long run of shelving is a row alone', () => {
    const shelf = (id: string, y: number, turn: number) => ({ id, kind: 'shelving', at: [5, y], size: [4, 0.4], height: 2, turn })
    const { found } = measure(hall(12, 10, [shelf('s1', 2, 0), shelf('s2', 3.6, 180), { id: 'chair', kind: 'chair', at: [10, 8], size: [0.5, 0.5], height: 0.9 }]))
    expect(found.rows.map((r) => r.items)).toEqual([['s1'], ['s2']])
    expect(found.aisles.map((x) => [x.kind, x.airflow, x.narrowest, x.length])).toEqual([['fronts', null, 1.2, 4]])
  })

  it('leaves out rows too far apart, and finds none in a plan with no rows', () => {
    const far = measure(hall(20, 12, [...racks('a', 5, 2, 1, 'north'), ...racks('b', 5, 2, 10.6, 'south')])).found
    expect(far.rows).toHaveLength(2)
    expect(far.aisles).toEqual([])
    const none = measure(hall(6, 6, []))
    expect(none.found.rows).toEqual([])
    expect(aislesLines(none.survey, none.found, L).join('\n')).toContain('No row of items stands on the floor')
  })

  it('keeps to one room and one floor when asked', () => {
    const plan = hall(12, 10, [...racks('a', 5, 2, 1, 'north'), ...racks('b', 5, 2, 4.6, 'south')])
    expect(measure(plan, { room: 'hall' }).found.aisles).toHaveLength(1)
    expect(measure(plan, { floor: 'other' }).found.rows).toEqual([])
  })

  it('words the answer: each aisle with its kind and figure, each row with its ends', () => {
    const { survey, found } = measure(hallOfRacks(), { width: 1.1, clearance: 2 })
    const text = aislesLines(survey, found, L).join('\n')
    expect(text).toContain('Rows of items (4) and the aisles between them (3);')
    expect(text).toContain('Aisle 1, between row 1 and row 2: the fronts face it (a cold aisle, as racks are usually cooled), 6.00 m long, 1.20 m at its narrowest, at least your 1.10 m.')
    expect(text).toContain('Aisle 2, between row 2 and row 3: the backs face it (a hot aisle, as racks are usually cooled), 6.00 m long, 1.00 m at its narrowest, short of your 1.10 m by 0.10 m.')
    expect(text).toContain('Row 1: ')
    expect(text).toContain('west 1.95 m clear to wall "w", short of your 2.00 m by 0.05 m')
    const data = aislesData(found)
    expect(data['short']).toContainEqual({ aisle: 2 })
    expect(data['short']).toContainEqual({ row: 1, end: 'first' })
  })
})
