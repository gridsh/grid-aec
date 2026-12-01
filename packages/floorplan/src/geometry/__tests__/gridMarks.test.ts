/**
 * SHT-47: where a plan's structural grid lines fall across a section and an elevation.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { warehouse } from '../../test-support/columns'
import { planFacade } from '../facade'
import { planSection } from '../section'

const ACROSS = { from: { x: -1, y: 5 }, to: { x: 31, y: 5 }, toward: 'left' } as const

describe('grid lines in a section', () => {
  it('names each line the cut crosses, left to right, and leaves the parallel ones out', () => {
    const marks = planSection(warehouse(), ACROSS).gridMarks ?? []
    expect(marks.map((m) => m.name)).toEqual(['1', '2', '3', '4', '5'])
    expect(marks.map((m) => m.at)).toEqual([1, 8.5, 16, 23.5, 31])
    expect(marks.every((m) => m.grid === 'main')).toBe(true)
  })

  it('stops at the cut: a line beyond its end is not a mark', () => {
    const marks = planSection(warehouse(), { from: { x: 2, y: 5 }, to: { x: 16, y: 5 }, toward: 'left' }).gridMarks ?? []
    expect(marks.map((m) => m.name)).toEqual(['2', '3'])
    expect(marks.map((m) => m.at)).toEqual([5.5, 13])
  })

  it('reads a cut along the other way as the letters', () => {
    const marks = planSection(warehouse(), { from: { x: 4, y: -1 }, to: { x: 4, y: 21 }, toward: 'left' }).gridMarks ?? []
    expect(marks.map((m) => m.name)).toEqual(['A', 'B', 'C'])
  })

  it('has none for a plan with no grid, or a grid that names another floor', () => {
    expect(planSection(warehouse({ grids: undefined }), ACROSS).gridMarks).toBeUndefined()
    const elsewhere = warehouse({ grids: [{ id: 'g', origin: [0, 0], x: { spacing: [10] }, y: { spacing: [10] }, floors: ['nowhere'] }] })
    expect(planSection(elsewhere, ACROSS).gridMarks).toBeUndefined()
  })

  it('crosses a turned grid where its lines meet the cut', () => {
    const turned = warehouse({ grids: [{ id: 't', origin: [0, 0], turn: 90, x: { spacing: [10] }, y: { spacing: [10] } }] })
    const marks = planSection(turned, ACROSS).gridMarks ?? []
    // Turned a quarter, its x lines run along the plan's x (parallel to the cut) and its y lines
    // across it, A at x = 0 and B ten metres the other side of the origin, off the cut.
    expect(marks.map((m) => m.name)).toEqual(['A'])
    expect(marks[0]!.at).toBeCloseTo(1, 9)
  })
})

describe('grid lines in an elevation', () => {
  it('shows the lines square to the side, across it left to right', () => {
    const south = planFacade(warehouse(), 'south').gridMarks ?? []
    expect(south.map((m) => m.name)).toHaveLength(5)
    expect(new Set(south.map((m) => m.name))).toEqual(new Set(['1', '2', '3', '4', '5']))
    const gaps = south.slice(1).map((m, i) => Math.round((m.at - south[i]!.at) * 100) / 100)
    expect(gaps).toEqual([7.5, 7.5, 7.5, 7.5])
    const east = planFacade(warehouse(), 'east').gridMarks ?? []
    expect(new Set(east.map((m) => m.name))).toEqual(new Set(['A', 'B', 'C']))
  })

  it('has none without a grid', () => {
    expect(planFacade(warehouse({ grids: undefined }), 'south').gridMarks).toBeUndefined()
    expect(planFacade(parseFloorPlan({ ...warehouse(), walls: [], rooms: [], openings: [], columns: [] }), 'south').gridMarks).toBeUndefined()
  })
})
