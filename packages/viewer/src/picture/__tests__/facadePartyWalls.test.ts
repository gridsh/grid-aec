/**
 * SHT-59: a terrace's party walls drawn on its facade, a line up each one through the roof.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { facadeToSvg } from '../facade'

const wall = (id: string, start: [number, number], end: [number, number], kind: 'exterior' | 'separating' = 'exterior') => ({ id, start, end, thickness: 0.3, height: 2.7, floor: 'g', kind })

/** Two single-storey houses side by side under a gable roof, the separating wall at x = 5 when `party`. */
const pair = (party: boolean): FloorPlan =>
  parseFloorPlan({
    version: '1',
    floors: [{ id: 'g', name: 'Ground floor', level: 0, roof: { shape: 'gable', eaves: 2.5, pitch: 35, ridgeRuns: 'east-west' } }],
    walls: [
      wall('s0', [0, 0], [5, 0]),
      wall('s1', [5, 0], [10, 0]),
      wall('e', [10, 0], [10, 8]),
      wall('n1', [10, 8], [5, 8]),
      wall('n0', [5, 8], [0, 8]),
      wall('w', [0, 8], [0, 0]),
      wall('p', [5, 0], [5, 8], party ? 'separating' : 'exterior'),
    ],
    rooms: [
      { id: 'a', name: 'Living', boundary: ['s0', 'p', 'n0', 'w'], floor: 'g' },
      { id: 'b', name: 'Living', boundary: ['s1', 'e', 'n1', 'p'], floor: 'g' },
    ],
    openings: [],
  })

describe('party walls on a facade picture', () => {
  it('draws a line up each party wall, through the roof', () => {
    const svg = facadeToSvg(pair(true), { side: 'south' })
    const lines = svg.match(/data-part="facade-party-wall"[^>]*/g) ?? []
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('data-walls="p"')
    // From the foot of the wall up past the eaves, to the ridge.
    const [, y1, y2] = /y1="([-\d.]+)"[^>]*y2="([-\d.]+)"/.exec(lines[0]!)!
    expect(Number(y1)).toBeGreaterThanOrEqual(-0.01)
    expect(-Number(y2)).toBeGreaterThan(2.5 + 1)
  })

  it('draws none where no wall is separating', () => {
    expect(facadeToSvg(pair(false), { side: 'south' })).not.toContain('facade-party-wall')
  })
})
