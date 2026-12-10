/**
 * SHT-73: structure drawn for the engineer, never sized: the grid's axes and the chain between
 * them, the load-bearing walls, beams overhead, slab spans and foundations, each against an answer
 * worked out by hand from the geometry.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { buildFloorPlan } from '../floorplan'
import { planForFloor } from '../floors'
import { gridDimensions, planGrid } from '../structuralGrid'
import { planHasStructure, spanWay } from '../structure'

/**
 * Two rooms side by side, 9.00 m by 6.00 m to the walls' centre lines, split at x = 4.50 m:
 * W01 and W02 along the south, W03 the east, W04 and W05 the north, W06 the west, W07 between.
 * Walls 0.2 m thick, so room A is 4.30 m by 5.80 m inside, from (0.1, 0.1) to (4.4, 5.9).
 */
function pair(extra: Record<string, unknown> = {}, bearing: readonly string[] = []): FloorPlan {
  const wall = (id: string, start: [number, number], end: [number, number], kind = 'exterior') => ({ id, start, end, thickness: 0.2, height: 2.7, kind, ...(bearing.includes(id) ? { loadBearing: true } : {}) })
  return parseFloorPlan({
    walls: [
      wall('W01', [0, 0], [4.5, 0]),
      wall('W02', [4.5, 0], [9, 0]),
      wall('W03', [9, 0], [9, 6]),
      wall('W04', [9, 6], [4.5, 6]),
      wall('W05', [4.5, 6], [0, 6]),
      wall('W06', [0, 6], [0, 0]),
      wall('W07', [4.5, 0], [4.5, 6], 'interior'),
    ],
    rooms: [
      { id: 'A', name: 'Living', use: 'living', boundary: ['W01', 'W07', 'W05', 'W06'] },
      { id: 'B', name: 'Kitchen', use: 'kitchen', boundary: ['W02', 'W03', 'W04', 'W07'] },
    ],
    openings: [],
    ...extra,
  })
}

const close = (value: number) => expect.closeTo(value, 6)

describe('the structural grid', () => {
  it('a grid at 0, 4.50, 9.00 m by 0, 6.00 m: axes 1-3 and A-B, its chain 4.50 + 4.50 = 9.00 m', () => {
    const grid = planGrid(parseFloorPlan({ walls: [], rooms: [], openings: [], grids: [{ id: 'g', origin: [0, 0], x: { spacing: [4.5, 4.5] }, y: { spacing: [6] } }] }).grids![0]!)
    expect(grid.lines.map((line) => line.name)).toEqual(['1', '2', '3', 'A', 'B'])
    const dims = gridDimensions(grid)
    const across = dims.filter((dim) => dim.id.startsWith('grid:g:x:'))
    expect(across.map((dim) => [dim.id, dim.value])).toEqual([
      ['grid:g:x:1-2', close(4.5)],
      ['grid:g:x:2-3', close(4.5)],
      ['grid:g:x:overall', close(9)],
    ])
    expect(across[0]!.value + across[1]!.value).toBeCloseTo(across[2]!.value, 9)
    expect(dims.filter((dim) => dim.id.startsWith('grid:g:y:')).map((dim) => [dim.id, dim.value])).toEqual([['grid:g:y:A-B', close(6)]])
  })
})

describe('load-bearing walls', () => {
  it('a plan with W01 and W03 load-bearing draws exactly those two as load-bearing', () => {
    const plan = pair({}, ['W01', 'W03'])
    expect(buildFloorPlan(plan).structure?.loadBearing).toEqual(['W01', 'W03'])
    expect(planHasStructure(plan)).toBe(true)
  })

  it('a plan that states no structure draws none, and has none to put on a sheet', () => {
    const plan = pair()
    expect(buildFloorPlan(plan).structure).toBeUndefined()
    expect(planHasStructure(plan)).toBe(false)
  })
})

describe('slab spans', () => {
  it('a slab spanning north-south shows an arrow along the north-south axis on each slab panel', () => {
    const drawing = buildFloorPlan(pair({ structure: { spans: [{ id: 'S1', way: 'north-south' }] } }))
    const spans = drawing.structure!.spans
    expect(spans.map((span) => span.room)).toEqual(['A', 'B'])
    for (const span of spans) {
      // North is the top of the drawing (no north stated): the arrow runs along y, x unchanged.
      expect(span.arrow.from.x).toBeCloseTo(span.arrow.to.x, 9)
      // 0.7 of the panel's 5.80 m inside depth: 4.06 m, centred on the panel's middle, y = 3.00.
      expect(span.arrow.to.y - span.arrow.from.y).toBeCloseTo(4.06, 6)
      expect((span.arrow.from.y + span.arrow.to.y) / 2).toBeCloseTo(3, 6)
    }
    expect(spans[0]!.arrow.from.x).toBeCloseTo(2.25, 3)
    expect(spans[1]!.arrow.from.x).toBeCloseTo(6.75, 3)
    // A head at each end, its tip on the arrow's end.
    expect(spans[0]!.heads[1][0]).toEqual(spans[0]!.arrow.to)
    expect(spans[0]!.heads[0][0]).toEqual(spans[0]!.arrow.from)
  })

  it('reads north-south from the north the plan states: north 90 degrees round from the top runs the arrow along x', () => {
    const drawing = buildFloorPlan(pair({ north: 90, structure: { spans: [{ id: 'S1', way: 'north-south', rooms: ['A'] }] } }))
    const [span] = drawing.structure!.spans
    expect(span!.room).toBe('A')
    expect(span!.arrow.from.y).toBeCloseTo(span!.arrow.to.y, 9)
    // 0.7 of room A's 4.30 m inside width: 3.01 m.
    expect(Math.abs(span!.arrow.to.x - span!.arrow.from.x)).toBeCloseTo(3.01, 6)
    expect(spanWay({}, 'east-west')).toEqual({ x: 1, y: 0 })
    expect(spanWay({}, 30).x).toBeCloseTo(Math.cos(Math.PI / 6), 12)
  })

  it('draws one arrow on a panel stated by its outline, and refuses a span that names both', () => {
    const drawing = buildFloorPlan(pair({ structure: { spans: [{ id: 'S2', way: 0, outline: [[0, 0], [9, 0], [9, 2], [0, 2]] }] } }))
    const [span] = drawing.structure!.spans
    expect(span!.room).toBeNull()
    // 0.7 of 9.00 m: 6.30 m along x, at y = 1.00.
    expect(span!.arrow.to.x - span!.arrow.from.x).toBeCloseTo(6.3, 6)
    expect(span!.arrow.from.y).toBeCloseTo(1, 6)
    expect(() => pair({ structure: { spans: [{ id: 'S3', way: 0, rooms: ['A'], outline: [[0, 0], [1, 0], [1, 1]] }] } })).toThrow(/outline or by its rooms/)
  })
})

describe('beams overhead', () => {
  it('a beam from (0, 3) to (9, 3) is drawn 0.30 m wide: its sides at y = 3.15 and 2.85', () => {
    const drawing = buildFloorPlan(pair({ structure: { beams: [{ id: 'B1', from: [0, 3], to: [9, 3] }] } }))
    const [beam] = drawing.structure!.beams
    expect(beam!.width).toBe(0.3)
    expect(beam!.sides[0].map((p) => p.y)).toEqual([close(3.15), close(3.15)])
    expect(beam!.sides[1].map((p) => p.y)).toEqual([close(2.85), close(2.85)])
    expect(() => pair({ structure: { beams: [{ id: 'B2', from: [1, 1], to: [1, 1] }] } })).toThrow(/A beam runs from one point to another/)
  })

  it('draws a grid line\'s beam along its line between the lines across it', () => {
    const drawing = buildFloorPlan(pair({ grids: [{ id: 'g', origin: [0, 0], x: { spacing: [4.5, 4.5], beam: { depth: 0.5, lines: ['2'] } }, y: { spacing: [6] } }] }))
    expect(drawing.structure!.beams.map((beam) => [beam.id, beam.grid, beam.path])).toEqual([['g:2', 'g', [{ x: 4.5, y: 0 }, { x: 4.5, y: 6 }]]])
  })
})

describe('foundations', () => {
  it('draws a foundation that names no floor on the lowest floor only', () => {
    const base = pair()
    const plan = parseFloorPlan({
      ...base,
      floors: [{ id: 'g', name: 'Ground', level: 0 }, { id: 'f1', name: 'First', level: 3 }],
      walls: base.walls.map((w) => ({ ...w, floor: 'g' })),
      rooms: base.rooms.map((r) => ({ ...r, floor: 'g' })),
      structure: { foundations: [{ id: 'F1', outline: [[-0.3, -0.3], [9.3, -0.3], [9.3, 6.3], [-0.3, 6.3]] }] },
    })
    expect(buildFloorPlan(planForFloor(plan, 'g')).structure?.foundations.map((f) => f.outline.length)).toEqual([4])
    expect(buildFloorPlan(planForFloor(plan, 'f1')).structure).toBeUndefined()
  })
})

describe('nothing sized', () => {
  it('no structure output carries a size, a load, reinforcement or a calculation', () => {
    const drawing = buildFloorPlan(pair({ grids: [{ id: 'g', origin: [0, 0], x: { spacing: [4.5, 4.5], beam: { depth: 0.5 } }, y: { spacing: [6] } }], structure: { beams: [{ id: 'B1', from: [0, 3], to: [9, 3] }], spans: [{ id: 'S1', way: 'east-west' }], foundations: [{ id: 'F1', outline: [[0, 0], [9, 0], [9, 6], [0, 6]] }] } }, ['W01']))
    const keys = new Set<string>()
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk)
      else if (typeof value === 'object' && value !== null) for (const [key, inner] of Object.entries(value)) { keys.add(key); walk(inner) }
    }
    walk(drawing.structure)
    expect(drawing.structure!.beams.length).toBe(4)
    expect([...keys].filter((key) => /depth|load(?!Bearing)|reinforc|rebar|moment|stress|size|area|kn|kpa/i.test(key))).toEqual([])
  })
})
