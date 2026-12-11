/**
 * LVL-8: `grid_view kind=facade` draws a side of the building as an SVG, on a plan file with two
 * floors and an opening pattern: what the picture holds, and the dimension chains it draws.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, type Bench } from '../../mcp/__tests__/replay/harness'

const wall = (id: string, start: number[], end: number[], floor: string) => ({ id, start, end, thickness: 0.3, height: 2.7, floor })
const PLAN = {
  version: '1',
  floors: [
    { id: 'ground', name: 'Ground floor', level: 0 },
    { id: 'first', name: 'First floor', level: 1 },
  ],
  walls: [
    wall('gs', [0, 0], [10, 0], 'ground'),
    wall('ge', [10, 0], [10, 8], 'ground'),
    wall('gn', [10, 8], [0, 8], 'ground'),
    wall('gw', [0, 8], [0, 0], 'ground'),
    wall('fs', [0, 3], [6, 3], 'first'),
    wall('fe', [6, 3], [6, 8], 'first'),
    wall('fn', [6, 8], [0, 8], 'first'),
    wall('fw', [0, 8], [0, 3], 'first'),
  ],
  rooms: [
    { id: 'g', name: 'Living', boundary: ['gs', 'ge', 'gn', 'gw'], floor: 'ground' },
    { id: 'f', name: 'Bedroom', boundary: ['fs', 'fe', 'fn', 'fw'], floor: 'first' },
  ],
  openings: [{ id: 'front', wall: 'gs', type: 'door', offset: 4.5, width: 1, height: 2.1 }],
  patterns: [{ id: 'row', wall: 'fs', opening: { type: 'window', width: 1, height: 1.2, sill: 0.9 }, count: 3, margins: { start: 0.6, end: 0.6 } }],
}

let b: Bench
beforeAll(() => {
  b = bench({ 'plan.json': PLAN })
})
afterAll(() => b.close())

/** Draws a side to an SVG file and gives the file's text. */
async function svgOf(args: Record<string, unknown>, out: string): Promise<string> {
  const reply = await b.call('grid_view', { plan: 'plan.json', kind: 'facade', out, ...args })
  expect(reply.isError, reply.text).toBe(false)
  return readFileSync(join(b.folder, 'exports', out), 'utf8')
}

describe('grid_view kind=facade, as an SVG', () => {
  it('draws a side of the building in the technical look, with every floor and the pattern\'s windows, and no label (SHT-66)', async () => {
    const svg = await svgOf({ side: 'south', look: 'technical' }, 'south.svg')
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('aria-label="South facade of the plan, 2 floors at their levels"')
    expect(svg).not.toContain('General guidance')
    expect(svg).toContain('data-part="facade-ground"')
    expect(svg).toContain('stroke="#000000"')
    for (const id of ['front', 'row-first-1', 'row-first-2', 'row-first-3']) expect(svg).toContain(`data-id="${id}"`)
  })

  // SHT-33: an elevation carries its levels, height and width; the doors' and windows' on request.
  it('dimensions the elevation by default, adds the openings with marks openings and leaves the chains off with dimensions false', async () => {
    const chains = (svg: string): string[] => [...svg.matchAll(/data-part="facade-chain" data-chain="([a-z]+)" data-axis="([a-z]+)"/g)].map((m) => `${m[2]} ${m[1]}`)
    expect(chains(await svgOf({ side: 'south' }, 'plain.svg'))).toEqual(['vertical levels', 'vertical height', 'horizontal width'])
    expect(chains(await svgOf({ side: 'south', marks: ['openings'] }, 'marks.svg'))).toEqual(['vertical openings', 'vertical levels', 'vertical height', 'horizontal openings', 'horizontal width'])
    expect(chains(await svgOf({ side: 'south', dimensions: false }, 'off.svg'))).toEqual([])
  })
})
