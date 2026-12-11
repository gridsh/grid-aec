/**
 * SHT-80: a standing seam roof's seams run down the slope: on an eaves side they stand square to
 * the eaves, and on a gable side only the roof's edge is drawn. Any other covering keeps its
 * courses level along the eaves.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { facadeToSvg } from '../facade'
import { standingSeamFloors } from '../facadeMaterials'

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 2.7, floor: 'ground' })

/** A duo-pitch box 8 × 6 m, its ridge east to west, its roof's covering `covering`. */
const duoPitch = (covering: string | null): FloorPlan =>
  parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0, roof: { shape: 'gable', eaves: 2.7, ridge: 4.6, ridgeRuns: 'east-west' }, ...(covering === null ? {} : { roofBuildUp: 'roof' }) }],
    walls: [wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 6]), wall('n', [8, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Room', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    ...(covering === null ? {} : { buildUps: [{ id: 'roof', name: 'Metal roof', layers: [{ material: covering, thickness: 0.05, kind: 'covering' }, { material: 'Insulation', thickness: 0.2 }] }] }),
  })

/** Each line of a part drawn, as its ends. */
function linesOf(svg: string, part: string): { x1: number; y1: number; x2: number; y2: number }[] {
  return [...svg.matchAll(new RegExp(`<line data-part="${part}" x1="([-\\d.e]+)" y1="([-\\d.e]+)" x2="([-\\d.e]+)" y2="([-\\d.e]+)"`, 'g'))].map((m) => ({ x1: Number(m[1]), y1: Number(m[2]), x2: Number(m[3]), y2: Number(m[4]) }))
}

/** A line's angle from level, in degrees, 0 to 180. */
const angle = (l: { x1: number; y1: number; x2: number; y2: number }): number => ((Math.atan2(-(l.y2 - l.y1), l.x2 - l.x1) * 180) / Math.PI + 180) % 180

describe('a standing seam roof on an elevation', () => {
  it('reads the seam from the roof build-up\'s covering', () => {
    expect([...standingSeamFloors(duoPitch('Standing seam zinc'))]).toEqual(['ground'])
    expect([...standingSeamFloors(duoPitch('Clay tiles'))]).toEqual([])
    expect([...standingSeamFloors(duoPitch(null))]).toEqual([])
  })

  it('draws every seam on the eaves side within half a degree of square to the eaves', () => {
    for (const look of ['technical', 'working'] as const) {
      const svg = facadeToSvg(duoPitch('Standing seam zinc'), { side: 'south', look, paperScale: 50 })
      const seams = linesOf(svg, 'facade-roof-seam')
      expect(seams.length).toBeGreaterThan(4)
      for (const seam of seams) expect(Math.abs(angle(seam) - 90)).toBeLessThanOrEqual(0.5)
      expect(linesOf(svg, 'facade-roof-course')).toEqual([])
    }
  })

  it('draws only the roof\'s edge on a gable side', () => {
    const svg = facadeToSvg(duoPitch('Standing seam zinc'), { side: 'east', look: 'technical', paperScale: 50 })
    expect(linesOf(svg, 'facade-roof-seam')).toEqual([])
    expect(linesOf(svg, 'facade-roof-course')).toEqual([])
  })

  it('keeps any other covering\'s courses level along the eaves, as before', () => {
    const svg = facadeToSvg(duoPitch('Clay tiles'), { side: 'south', look: 'technical', paperScale: 50 })
    const courses = linesOf(svg, 'facade-roof-course')
    expect(courses.length).toBeGreaterThan(0)
    for (const course of courses) expect(Math.abs(angle(course) % 180)).toBeLessThan(1e-6)
    expect(facadeToSvg(duoPitch(null), { side: 'south', look: 'technical', paperScale: 50 })).toBe(facadeToSvg(duoPitch(null), { side: 'south', look: 'technical', paperScale: 50 }))
  })
})
