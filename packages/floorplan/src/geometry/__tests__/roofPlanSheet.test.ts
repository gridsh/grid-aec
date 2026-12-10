/**
 * SHT-69: what the roof plan sheet draws beside the roof's lines: its eaves dimensions, the
 * outline of the walls below, and the gutters and downpipes a roof's drainage states (C50).
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { roofDimensions, roofPlan } from '../roofPlan'

type Raw = Record<string, unknown>

/** A house 10.00 x 8.00 m to its walls' outside faces, walls 0.30 m, its roof as given. */
function house(roof: Raw): FloorPlan {
  const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, kind: 'exterior' })
  return parseFloorPlan({
    version: '1',
    units: 'm',
    floors: [{ id: 'ground', name: 'Ground', level: 0, roof }],
    walls: [wall('s', [0.15, 0.15], [9.85, 0.15]), wall('e', [9.85, 0.15], [9.85, 7.85]), wall('n', [9.85, 7.85], [0.15, 7.85]), wall('w', [0.15, 7.85], [0.15, 0.15])],
    rooms: [{ id: 'house', name: 'House', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [],
  })
}

const round = (value: number): number => Math.round(value * 100) / 100

describe('the roof plan sheet (SHT-69)', () => {
  const hipped = roofPlan(house({ shape: 'hip', pitch: 30, eaves: 2.7, overhang: 0.6 }))

  it('gives a hipped roof on a 10 x 8 m house with a 0.60 m overhang an outline of 11.20 x 9.20 m', () => {
    const box = hipped.bounds!
    expect(round(box.width)).toBe(11.2)
    expect(round(box.height)).toBe(9.2)
    const dims = roofDimensions(hipped)
    const along = (side: 'south' | 'west', row: 'chain' | 'overall'): number[] => dims.filter((d) => d.side === side && d.row === row).map((d) => round(d.length))
    expect(along('south', 'chain')).toEqual([0.6, 10, 0.6])
    expect(along('south', 'overall')).toEqual([11.2])
    expect(along('west', 'chain')).toEqual([0.6, 8, 0.6])
    expect(along('west', 'overall')).toEqual([9.2])
  })

  it('draws its ridge 11.20 − 9.20 = 2.00 m long, and four falls at 30°', () => {
    const ridges = hipped.lines.filter((l) => l.kind === 'ridge')
    expect(ridges).toHaveLength(1)
    const ridge = ridges[0]!
    expect(round(Math.hypot(ridge.to.x - ridge.from.x, ridge.to.y - ridge.from.y))).toBe(2)
    expect(hipped.falls).toHaveLength(4)
    for (const fall of hipped.falls) expect(fall.pitch).toBeCloseTo(30, 6)
  })

  it('keeps the outline of the walls below: the 10 x 8 m outside faces', () => {
    const walls = hipped.roofs[0]!.walls
    expect(walls).toHaveLength(1)
    const xs = walls[0]!.outline.map((p) => p.x)
    const ys = walls[0]!.outline.map((p) => p.y)
    expect([round(Math.min(...xs)), round(Math.max(...xs)), round(Math.min(...ys)), round(Math.max(...ys))]).toEqual([0, 10, 0, 8])
  })

  it('runs a gutter along each long side of a gable and puts its four downpipes where they drop', () => {
    const drawn = roofPlan(house({
      shape: 'gable', pitch: 35, eaves: 2.7, overhang: 0.3, ridgeRuns: 'east-west',
      drainage: { gutters: ['north', 'south'], downpipes: [[-0.1, -0.2], [10.1, -0.2], [-0.1, 8.2], [10.1, 8.2]] },
    }))
    expect(drawn.gutters.map((g) => g.side).sort()).toEqual(['north', 'south'])
    for (const gutter of drawn.gutters) expect(round(Math.abs(gutter.to.x - gutter.from.x))).toBe(10.6)
    const south = drawn.gutters.find((g) => g.side === 'south')!
    expect(round(south.from.y)).toBe(-0.3)
    expect(south.outward).toEqual({ x: 0, y: -1 })
    expect(drawn.downpipes).toHaveLength(4)
    expect(drawn.downpipes[1]).toEqual({ floor: 'ground', at: { x: 10.1, y: -0.2 } })
    expect(drawn.noEaves).toEqual([])
  })

  it('says so when a gutter is named on a side with no eaves: a gable\'s end', () => {
    const drawn = roofPlan(house({ shape: 'gable', pitch: 35, eaves: 2.7, ridgeRuns: 'east-west', drainage: { gutters: ['east', 'south'] } }))
    expect(drawn.gutters.map((g) => g.side)).toEqual(['south'])
    expect(drawn.noEaves).toEqual([{ floor: 'ground', side: 'east' }])
  })

  it('refuses a side named twice, and a drainage that states nothing', () => {
    expect(() => house({ shape: 'flat', eaves: 2.7, drainage: { gutters: ['north', 'north'] } })).toThrow(/names a side twice/)
    expect(() => house({ shape: 'flat', eaves: 2.7, drainage: {} })).toThrow(/drainage states one of them/)
  })
})
