/**
 * SHT-69: what the site plan sheet writes on the plot: each side's length and bearing, the
 * dimensions tying the building to the boundary, the set-backs dimensioned, the ways in and the
 * spot levels the person gives.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { sitePlanSheet } from '../sitePlan'

type Raw = Record<string, unknown>

/** A house 10.00 x 8.00 m to its outside faces, walls 0.30 m, 5.00 m east and 6.00 m north of the plot's (0, 0). */
function house(site: Raw, extra: Raw = {}): FloorPlan {
  const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, kind: 'exterior' })
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [wall('s', [5.15, 6.15], [14.85, 6.15]), wall('e', [14.85, 6.15], [14.85, 13.85]), wall('n', [14.85, 13.85], [5.15, 13.85]), wall('w', [5.15, 13.85], [5.15, 6.15])],
    rooms: [{ id: 'house', name: 'House', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [{ id: 'd1', wall: 's', type: 'door', offset: 4, width: 0.9, height: 2.1 }],
    site,
    ...extra,
  })
}

const plot = [[0, 0], [20, 0], [20, 30], [0, 30]]
const round = (value: number): number => Math.round(value * 100) / 100

describe('the site plan sheet (SHT-69)', () => {
  it('gives each side of a 20 x 30 m plot its length and bearing: 20.00 m at 90°, 30.00 m at 0°', () => {
    const sheet = sitePlanSheet(house({ boundary: plot }))
    expect(sheet.sides.map((s) => round(s.length))).toEqual([20, 30, 20, 30])
    expect(sheet.sides.map((s) => s.bearing)).toEqual([90, 0, 270, 180])
    expect(sheet.northStated).toBe(false)
  })

  it('reads a trapezoid\'s slanting side from (0,0) to (24,7) as 25.00 m', () => {
    const sheet = sitePlanSheet(house({ boundary: [[0, 0], [24, 7], [24, 30], [0, 30]] }))
    expect(round(sheet.sides[0]!.length)).toBe(25)
    // Its bearing: 7 up for 24 across, 90° less atan(7/24) = 73.74°.
    expect(sheet.sides[0]!.bearing).toBeCloseTo(90 - (Math.atan2(7, 24) * 180) / Math.PI, 6)
  })

  it('turns the bearings with the north the plan states', () => {
    // North 90° counter-clockwise from up the drawing: it points to -x, so a side running +x runs south.
    const sheet = sitePlanSheet(house({ boundary: plot }, { north: 90 }))
    expect(sheet.sides.map((s) => s.bearing)).toEqual([180, 90, 0, 270])
    expect(sheet.northStated).toBe(true)
  })

  it('ties the 10 x 8 m house 5 m east and 6 m north of the corner to the boundary: 5.00, 6.00, 5.00 and 16.00 m', () => {
    const sheet = sitePlanSheet(house({ boundary: plot }))
    const ties = sheet.ties.filter((t) => t.kind === 'building')
    // Edge 1 south, 2 east, 3 north, 4 west.
    const byEdge = new Map(ties.map((t) => [t.edge, round(t.length)]))
    expect(byEdge).toEqual(new Map([[1, 6], [2, 5], [3, 16], [4, 5]]))
    expect(ties.map((t) => round(t.length)).sort((a, b) => a - b)).toEqual([5, 5, 6, 16])
  })

  it('dimensions each set-back from its edge, at the person\'s figure', () => {
    const sheet = sitePlanSheet(house({ boundary: plot, setbacks: [{ from: 'all', distance: 3 }] }))
    const setbacks = sheet.ties.filter((t) => t.kind === 'setback')
    expect(setbacks).toHaveLength(4)
    for (const tie of setbacks) {
      expect(tie.length).toBe(3)
      expect(round(Math.hypot(tie.to.x - tie.from.x, tie.to.y - tie.from.y))).toBe(3)
    }
    // The south edge's set-back line runs 3 m in, at y = 3, and its dimension ends on the edge, y = 0.
    const south = setbacks.find((t) => t.edge === 1)!
    expect(round(south.from.y)).toBe(3)
    expect(round(south.to.y)).toBe(0)
  })

  it('marks a gate into the plot and the front door into the building, and gives the spot levels', () => {
    const sheet = sitePlanSheet(house({
      boundary: plot,
      things: [{ id: 'g1', kind: 'gate', points: [[9, 0], [11, 0]], label: 'Front gate' }],
      spotLevels: [{ at: [10, 2], level: -0.35, label: 'Path' }, { at: [18, 28], level: 0.4 }],
    }, { front: { opening: 'd1' } }))
    expect(sheet.access.map((a) => a.kind)).toEqual(['gate', 'entrance'])
    const [gate, door] = sheet.access
    expect(gate!.at).toEqual({ x: 10, y: 0 })
    expect(gate!.inward).toEqual({ x: 0, y: 1 })
    expect(gate!.label).toBe('Front gate')
    // The door's middle: 4.45 m along the south wall from (5.15, 6.15); in is north.
    expect(round(door!.at.x)).toBe(9.6)
    expect(round(door!.at.y)).toBe(6.15)
    expect(round(door!.inward.y)).toBe(1)
    expect(sheet.levels).toEqual([{ at: { x: 10, y: 2 }, level: -0.35, label: 'Path' }, { at: { x: 18, y: 28 }, level: 0.4, label: null }])
  })

  it('writes nothing on a plan with no plot', () => {
    const plan = parseFloorPlan({ version: '1', units: 'm', walls: [], rooms: [], openings: [] })
    expect(sitePlanSheet(plan)).toEqual({ sides: [], northStated: false, access: [], levels: [], ties: [] })
  })
})
