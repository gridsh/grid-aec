/**
 * SHT-67: the setting-out on the plot. A house 10.00 x 8.00 m to its outside faces, walls 0.30 m
 * thick on centre lines, on a plot 20 x 30 m whose south-west corner is the plan's origin, the
 * house 5.00 m east and 6.00 m north of it.
 */
import { describe, expect, it } from 'vitest'
import type { FloorPlan, Wall } from '../plan'
import { settingOut, type SettingOutPoint } from '../settingOut'

const outer = (id: string, start: [number, number], end: [number, number], thickness = 0.3): Wall => ({ id, start, end, thickness, height: 2.7, kind: 'exterior' })

function boxHouse(site = true): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [outer('s', [5.15, 6.15], [14.85, 6.15]), outer('e', [14.85, 6.15], [14.85, 13.85]), outer('n', [14.85, 13.85], [5.15, 13.85]), outer('w', [5.15, 13.85], [5.15, 6.15])],
    rooms: [{ id: 'house', name: 'House', boundary: ['s', 'e', 'n', 'w'] }],
    openings: [],
    ...(site ? { site: { boundary: [[0, 0], [20, 0], [20, 30], [0, 30]] as [number, number][] } } : {}),
  }
}

/** Within a millimetre. */
const mm = (got: number, want: number): void => expect(Math.abs(got - want)).toBeLessThan(0.001)
const en = (p: SettingOutPoint): [number, number] => [Math.round(p.e * 1000) / 1000, Math.round(p.n * 1000) / 1000]

describe('the setting-out', () => {
  it('gives the corners of a 10 x 8 house set 5 m east and 6 m north of the plot\'s south-west corner', () => {
    const out = settingOut(boxHouse())
    expect(out.frame).toMatchObject({ origin: { x: 0, y: 0 }, corner: 1, way: 'south-west', plot: true })
    const corners = out.points.filter((p) => p.corner)
    expect(corners.map(en)).toEqual([
      [5, 14],
      [15, 14],
      [15, 6],
      [5, 6],
    ])
    // Points 1 to 4, clockwise from the north-west corner.
    expect(corners.map((p) => p.number)).toEqual([1, 2, 3, 4])
    // Each corner is where two outside faces end.
    expect(corners[0]!.face).toEqual(['W01', 'W04'])
  })

  it('measures each outside wall to the boundary line it faces', () => {
    const out = settingOut(boxHouse())
    expect(out.distances.map((d) => [d.tags.join(' '), d.faces, Math.round(d.distance * 1000) / 1000])).toEqual([
      ['W01', 'north', 16],
      ['W02', 'east', 5],
      ['W03', 'south', 6],
      ['W04', 'west', 5],
    ])
    // A face square to its line is measured from its middle: the south face's at (10, 6).
    const south = out.distances.find((d) => d.faces === 'south')!
    mm(south.from.x, 10)
    mm(south.from.y, 6)
    mm(south.to.y, 0)
  })

  it('gives each segment\'s centre line ends after the corners, one point where two meet', () => {
    const out = settingOut(boxHouse())
    // 4 corners, each also two faces' ends; 4 centre-line corners, each two segments' ends.
    expect(out.points).toHaveLength(8)
    const nw = out.points[4]!
    expect(en(nw)).toEqual([14.85, 13.85])
    expect(nw.centre).toEqual(['W01', 'W02'])
  })

  it('measures from a corner asked for by its number', () => {
    const out = settingOut(boxHouse(), { corner: 3 })
    expect(out.frame).toMatchObject({ origin: { x: 20, y: 30 }, corner: 3, way: 'north-east' })
    expect(en(out.points[0]!)).toEqual([-15, -16])
  })

  it('with no plot, measures from the building\'s south-west corner and says so', () => {
    const out = settingOut(boxHouse(false))
    expect(out.frame).toMatchObject({ origin: { x: 5, y: 6 }, corner: null, way: 'south-west', plot: false })
    expect(out.points.filter((p) => p.corner).map(en)).toEqual([
      [0, 8],
      [10, 8],
      [10, 0],
      [0, 0],
    ])
    expect(out.distances).toEqual([])
  })

  it('sets out a wing turned 45 degrees to the cos and sin worked by hand', () => {
    // A wing 4 x 3 on centre lines, walls 0.2 thick, its first corner at (10, 10), turned 45°.
    const c = Math.SQRT1_2
    const at = (u: number, v: number): [number, number] => [10 + u * c - v * c, 10 + u * c + v * c]
    const wing: FloorPlan = {
      version: '1',
      units: 'm',
      walls: [outer('a', at(0, 0), at(4, 0), 0.2), outer('b', at(4, 0), at(4, 3), 0.2), outer('c', at(4, 3), at(0, 3), 0.2), outer('d', at(0, 3), at(0, 0), 0.2)],
      rooms: [{ id: 'wing', name: 'Wing', boundary: ['a', 'b', 'c', 'd'] }],
      openings: [],
      site: { boundary: [[0, 0], [30, 0], [30, 30], [0, 30]] },
    }
    const out = settingOut(wing)
    const a = out.tags.find((t) => t.wall === 'a')!
    // By hand: 4 x cos 45° = 4 x sin 45° = 2.828 m; the face 0.1 out, and at a square corner
    // 0.1 past the end: 0.1 x √2 = 0.141 m straight down from the corner's centre line.
    const point = (p: { x: number; y: number }): SettingOutPoint => out.points.find((q) => Math.hypot(q.at.x - p.x, q.at.y - p.y) < 1e-9)!
    mm(point(a.start).e, 10)
    mm(point(a.start).n, 10)
    mm(point(a.end).e, 12.828)
    mm(point(a.end).n, 12.828)
    mm(point(a.face![0]).e, 10)
    mm(point(a.face![0]).n, 9.859)
    mm(point(a.face![1]).e, 12.970)
    mm(point(a.face![1]).n, 12.828)
  })
})
