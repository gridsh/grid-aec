import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { planPicture, planToSvg } from '../planSvg'

/**
 * SHT-73: structure on the plan as an architect draws it for the engineer: the load-bearing walls
 * hatched apart from the partitions, beams dashed overhead, an arrow on each slab panel and the
 * foundations dashed; and the lighting and sockets symbols keyed by name. Nothing written in
 * figures.
 */
const parts = (svg: string, part: string): string[] =>
  [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])

/** The markup of the first group of a part, its own groups inside it. */
function groupAt(svg: string, part: string): string {
  const start = svg.indexOf(`<g data-part="${part}"`)
  let depth = 0
  for (const match of svg.slice(start).matchAll(/<g[ >]|<\/g>/g)) {
    depth += match[0] === '</g>' ? -1 : 1
    if (depth === 0) return svg.slice(start, start + match.index! + 4)
  }
  return svg.slice(start)
}

/** Two rooms side by side, 9.00 m by 6.00 m to the walls' centre lines, split at x = 4.50 m by W07. */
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

describe('structure on the plan', () => {
  for (const look of ['working', 'technical'] as const) {
    it(`hatches exactly the load-bearing walls W01 and W03, over the walls and under the openings, in the ${look} look`, () => {
      const svg = planToSvg(pair({ openings: [{ id: 'D1', wall: 'W07', type: 'door', offset: 2, width: 0.9, height: 2.1 }] }, ['W01', 'W03']), { look })
      const hatched = parts(svg, 'load-bearing').map((node) => /data-wall="([^"]+)"/.exec(node)?.[1])
      expect(hatched).toEqual(['W01', 'W03'])
      expect(svg.indexOf('data-part="load-bearing"')).toBeGreaterThan(svg.lastIndexOf('data-part="wall"'))
      expect(svg.indexOf('data-part="structure"')).toBeLessThan(svg.indexOf('data-part="opening"'))
    })
  }

  it('draws a beam as two dashed lines, an arrow with two heads on each slab panel and the foundation dashed', () => {
    const svg = planToSvg(pair({ structure: { beams: [{ id: 'B1', from: [0, 3], to: [9, 3] }], spans: [{ id: 'S1', way: 'north-south' }], foundations: [{ id: 'F1', outline: [[-0.3, -0.3], [9.3, -0.3], [9.3, 6.3], [-0.3, 6.3]] }] } }), { look: 'technical' })
    const sides = parts(svg, 'beam-side')
    expect(sides).toHaveLength(2)
    for (const side of sides) expect(side).toContain('stroke-dasharray')
    // One arrow on each of the two rooms, a head at each end of each.
    expect(parts(svg, 'slab-span').map((node) => /data-room="([^"]+)"/.exec(node)?.[1])).toEqual(['A', 'B'])
    expect(parts(svg, 'span-line')).toHaveLength(2)
    expect(parts(svg, 'span-head')).toHaveLength(4)
    expect(parts(svg, 'foundation')).toEqual([expect.stringContaining('stroke-dasharray')])
  })

  it('writes no word and no figure for the structure', () => {
    const svg = planToSvg(pair({ structure: { beams: [{ id: 'B1', from: [0, 3], to: [9, 3], width: 0.4 }], spans: [{ id: 'S1', way: 'east-west' }] } }, ['W01']), { look: 'technical' })
    const group = groupAt(svg, 'structure')
    expect(group).toContain('data-part="beam-side"')
    expect(group).not.toContain('<text')
  })

  it('draws a plan with no structure exactly as before', () => {
    expect(planToSvg(pair())).not.toMatch(/data-part="(structure|load-bearing|beam|slab-span|foundation)"/)
  })
})

describe('the lighting and sockets symbols', () => {
  it('draws a switch, a socket and a data point and keys each by its name', () => {
    const plan = pair({
      items: [
        { id: 'sw1', kind: 'switch', at: [0.2, 1], size: [0.1, 0.1], height: 0.1, turn: -90, elevation: 1.2 },
        { id: 'so1', kind: 'socket', at: [2, 0.2], size: [0.15, 0.1], height: 0.1, elevation: 0.3 },
        { id: 'so2', kind: 'power point', at: [3, 0.2], size: [0.15, 0.1], height: 0.1, elevation: 0.3 },
        { id: 'dp1', kind: 'data-point', at: [4, 0.2], size: [0.15, 0.1], height: 0.1, elevation: 0.3 },
      ],
    })
    expect(plan.items!.map((item) => item.kind)).toEqual(['switch', 'socket', 'socket', 'data-point'])
    const picture = planPicture(plan, {})
    const band = JSON.stringify(picture.key)
    for (const words of ['Light switch', 'Socket', 'Data point']) expect(band.match(new RegExp(`"${words}"`, 'g'))).toHaveLength(1)
  })
})
