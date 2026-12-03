/**
 * CMD-125: a ramp against the columns, walls, bays and openings round it, and the headroom under it.
 *
 * The plan: a basement `B1` 30 m by 20 m, 3 m below the ground floor, one car park room, and the
 * ground floor over it, one hall. The ramp runs up along x = 5 from y = 4 on the basement to the
 * ground floor's north wall at y = 20, 3.5 m wide: 3 m up over 16 m. The north wall holds a 6.5 m
 * entrance opening on the ramp's middle.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { validatePlan } from '../validate'
import { RAMP_PLACE_CODES } from '../rampChecks'
import { basementCarPark } from '../../test-support/parking'

type Pair = [number, number]

const wall = (id: string, start: Pair, end: Pair, floor: string) => ({ id, start, end, thickness: 0.4, height: 2.7, kind: 'exterior', floor })

interface Shape {
  readonly run?: Pair[]
  readonly width?: number
  readonly entrance?: { readonly offset: number; readonly width: number } | null
  readonly walls?: Record<string, unknown>[]
  readonly columns?: Record<string, unknown>[]
  readonly bays?: Record<string, unknown>[]
}

function carPark(shape: Shape = {}): FloorPlan {
  const entrance = shape.entrance === undefined ? { offset: 21.75, width: 6.5 } : shape.entrance
  return parseFloorPlan({
    floors: [
      { id: 'B1', name: 'Basement', level: -1, elevation: -3 },
      { id: 'G', name: 'Ground floor', level: 0, elevation: 0 },
    ],
    walls: [
      wall('b-s', [0, 0], [30, 0], 'B1'),
      wall('b-e', [30, 0], [30, 20], 'B1'),
      wall('b-n', [30, 20], [0, 20], 'B1'),
      wall('b-w', [0, 20], [0, 0], 'B1'),
      wall('g-s', [0, 0], [30, 0], 'G'),
      wall('g-e', [30, 0], [30, 20], 'G'),
      wall('g-n', [30, 20], [0, 20], 'G'),
      wall('g-w', [0, 20], [0, 0], 'G'),
      ...(shape.walls ?? []),
    ],
    rooms: [
      { id: 'car-park', name: 'Car park', use: 'parking', floor: 'B1', boundary: ['b-s', 'b-e', 'b-n', 'b-w'] },
      { id: 'hall', name: 'Hall', use: 'corridor', floor: 'G', boundary: ['g-s', 'g-e', 'g-n', 'g-w'] },
    ],
    openings: entrance === null ? [] : [{ id: 'entrance', wall: 'g-n', type: 'opening', offset: entrance.offset, width: entrance.width, height: 2.6, sill: 0 }],
    columns: shape.columns ?? [],
    bays: shape.bays ?? [],
    ramps: [{ id: 'ramp', from: 'B1', to: 'G', width: shape.width ?? 3.5, run: shape.run ?? [[5, 4], [5, 20]] }],
  })
}

const notes = (plan: FloorPlan) =>
  validatePlan(plan)
    .issues.filter((issue) => RAMP_PLACE_CODES.has(issue.code))
    .map((issue) => ({ code: issue.code, id: issue.id, hits: (issue as { hits?: readonly string[] }).hits ?? [], severity: issue.severity, message: issue.message }))

const codes = (plan: FloorPlan) => notes(plan).map((n) => [n.code, n.hits[0] ?? null])

describe('a ramp against the columns, walls and bays round it (CMD-125)', () => {
  it('says nothing of a ramp clear of everything, ending in the middle of its opening', () => {
    expect(notes(carPark())).toEqual([])
  })

  it('names a column of the basement on its line, with the floor and the depth', () => {
    const found = notes(carPark({ columns: [{ id: 'c-1', shape: 'square', width: 0.4, at: [5, 10], floor: 'B1' }] }))
    expect(found).toEqual([
      {
        code: 'plan/ramp-on-column',
        id: 'ramp',
        hits: ['c-1'],
        severity: 'warning',
        message: 'Ramp "ramp" runs 0.40 m into Column "c-1" on floor "B1": no car passes through a column.',
      },
    ])
  })

  it('names a column of the ground floor only where the ramp passes close under it', () => {
    const columns = [
      { id: 'high', shape: 'square', width: 0.4, at: [5, 12], floor: 'G' },
      { id: 'low', shape: 'square', width: 0.4, at: [5, 4.4], floor: 'G' },
    ]
    expect(codes(carPark({ columns }))).toEqual([['plan/ramp-on-column', 'high']])
  })

  it('names a basement wall across it', () => {
    const found = notes(carPark({ walls: [wall('b-x', [0, 12], [10, 12], 'B1')] }))
    expect(found.map((n) => [n.code, n.hits[0]])).toEqual([['plan/ramp-through-wall', 'b-x']])
    expect(found[0]!.message).toBe('Ramp "ramp" runs 0.40 m into wall "b-x" on floor "B1", where no door or opening lets it through.')
  })

  it('names a bay of the basement under its low part, with the headroom left', () => {
    const found = notes(carPark({ bays: [{ id: 'bay-1', at: [5, 16], width: 2.5, length: 5, floor: 'B1' }, { id: 'bay-2', at: [12, 10], width: 2.5, length: 5, floor: 'B1' }] }))
    expect(found.map((n) => [n.code, n.hits[0]])).toEqual([['plan/ramp-headroom', 'bay-1']])
    // Over the bay's south edge, 9.5 m up the ramp: its top at -1.22 m, its underside a slab lower.
    expect(found[0]!.message).toBe('Ramp "ramp" passes over Bay "bay-1" on floor "B1" with 1.53 m between its underside and the deck, less than the 2.20 m Grid keeps under a ramp.')
  })

  it('names a bay of the ground floor over it', () => {
    expect(codes(carPark({ bays: [{ id: 'bay-g', at: [5, 15], width: 2.5, length: 5, floor: 'G' }] }))).toEqual([['plan/ramp-under-bay', 'bay-g']])
  })
})

describe('a ramp\'s ends (CMD-125)', () => {
  it('names an end off the middle of its opening, by how much', () => {
    const found = notes(carPark({ entrance: { offset: 20.75, width: 6.5 } }))
    expect(found.map((n) => [n.code, n.hits[0]])).toEqual([['plan/ramp-end-off-centre', 'entrance']])
    expect(found[0]!.message).toBe('Ramp "ramp" crosses wall "g-n" 1.00 m off the middle of opening "entrance", which is 6.50 m wide: a ramp meets its opening on the middle.')
  })

  it('names a ramp wider than its opening', () => {
    expect(codes(carPark({ entrance: { offset: 23.5, width: 3 } }))).toEqual([['plan/ramp-wider-than-opening', 'entrance']])
  })

  it('names an end short of its opening, and one run on past it', () => {
    const short = notes(carPark({ run: [[5, 4], [5, 19]] }))
    expect(short.map((n) => n.code)).toEqual(['plan/ramp-end-short'])
    expect(short[0]!.message).toBe('Ramp "ramp" stops 0.80 m short of opening "entrance" in wall "g-n" on floor "G": its end should meet the opening.')
    const past = notes(carPark({ run: [[5, 4], [5, 20.6]] }))
    expect(past.map((n) => n.code)).toEqual(['plan/ramp-end-overshoots'])
    expect(past[0]!.message).toContain('runs 0.40 m on past opening "entrance"')
  })

  it('names an end in a wall with no opening', () => {
    const found = notes(carPark({ entrance: null }))
    expect(found.map((n) => [n.code, n.hits[0]])).toEqual([['plan/ramp-end-wall', 'g-n']])
    expect(found[0]!.message).toBe('Ramp "ramp" ends in wall "g-n" on floor "G", which has no door or opening where its middle line meets it: a car would drive into the wall.')
  })

  it('names an end on the basement outside every room of it', () => {
    const found = notes(carPark({ run: [[5, -5], [5, 20]] }))
    expect(found.map((n) => n.code)).toContain('plan/ramp-end-no-floor')
    // It runs out through the basement's south wall too, which has no opening.
    expect(found.map((n) => [n.code, n.hits[0] ?? null])).toContainEqual(['plan/ramp-through-wall', 'b-s'])
  })

  it('leaves the ramp drawn: every line is a warning', () => {
    const plan = carPark({ entrance: null, columns: [{ id: 'c-1', shape: 'square', width: 0.4, at: [5, 10], floor: 'B1' }] })
    expect(notes(plan).every((n) => n.severity === 'warning')).toBe(true)
  })
})

describe('the lab basement (CMD-125)', () => {
  it('names the ground floor\'s north wall over its ramp, and not the opening it passes out by', () => {
    expect(codes(basementCarPark())).toEqual([['plan/ramp-through-wall', 'g-n']])
  })
})
