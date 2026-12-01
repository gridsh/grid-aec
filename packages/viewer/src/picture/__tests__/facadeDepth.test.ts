/**
 * SHT-50: a facade drawn with its depth: a face set back is greyer in line and washed in fill by
 * how far back it stands, and its shadows are drawn inside its own group, on a drawing at a paper
 * scale or when asked.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { facadeToSvg } from '../facade'
import { mixColour } from '../facadeDepth'
import { TECHNICAL_LOOK } from '../look'

const wall = (id: string, start: [number, number], end: [number, number], floor: string) => ({ id, start, end, thickness: 0.3, height: 2.7, floor })

/** A two-storey house with a single-storey extension 4 m deep in front of its south wall, and a window upstairs. */
const extended = (): FloorPlan =>
  parseFloorPlan({
    version: '1',
    floors: [
      { id: 'ground', name: 'Ground floor', level: 0 },
      { id: 'first', name: 'First floor', level: 1 },
    ],
    walls: [
      wall('gs', [0, 0], [10, 0], 'ground'), wall('ge', [10, 0], [10, 7], 'ground'), wall('gn', [10, 7], [0, 7], 'ground'), wall('gw', [0, 7], [0, 0], 'ground'),
      wall('fs', [0, 0], [10, 0], 'first'), wall('fe', [10, 0], [10, 7], 'first'), wall('fn', [10, 7], [0, 7], 'first'), wall('fw', [0, 7], [0, 0], 'first'),
      wall('xs', [2, -4], [6, -4], 'ground'), wall('xe', [6, -4], [6, 0], 'ground'), wall('xw', [2, 0], [2, -4], 'ground'),
    ],
    rooms: [
      { id: 'g', name: 'Living', boundary: ['gs', 'ge', 'gn', 'gw'], floor: 'ground' },
      { id: 'f', name: 'Bedroom', boundary: ['fs', 'fe', 'fn', 'fw'], floor: 'first' },
    ],
    openings: [{ id: 'w', wall: 'fs', type: 'window', offset: 2, width: 1.2, height: 1.2, sill: 0.9 }],
  })

/** The first path of the face group of a wall: its fill and its stroke. */
const facePaint = (svg: string, wallId: string): { fill: string; stroke: string } => {
  const m = new RegExp(`<g data-part="facade-face"[^>]*data-wall="${wallId}"[^>]*><path [^>]*fill="([^"]+)" stroke="([^"]+)"`).exec(svg)!
  return { fill: m[1]!, stroke: m[2]! }
}
const grey = (hex: string): number => parseInt(hex.slice(1, 3), 16)
/** Each face group, whole, with the shadows inside it. */
const groups = (svg: string): string[] => [...svg.matchAll(/<g data-part="facade-face"(?:(?!<g data-part="facade-face").)*/gs)].map((m) => m[0])

describe('a facade drawn with its depth', () => {
  it('mixes two colours', () => {
    expect(mixColour('#000000', '#ffffff', 0)).toBe('#000000')
    expect(mixColour('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(mixColour('#000000', '#ffffff', 2)).toBe('#ffffff')
    expect(mixColour('black', '#ffffff', 0.5)).toBe('black')
  })

  it('draws the house wall 4 m behind the extension greyer and washed, the extension as the front', () => {
    const svg = facadeToSvg(extended(), { side: 'south', look: 'technical' })
    const front = facePaint(svg, 'xs')
    const back = facePaint(svg, 'fs')
    expect(front.stroke).toBe(TECHNICAL_LOOK.ink)
    expect(front.fill).toBe(TECHNICAL_LOOK.colors.room)
    // Lines toward the paper, the fill toward the ink.
    expect(grey(back.stroke)).toBeGreaterThan(grey(front.stroke))
    expect(grey(back.fill)).toBeLessThan(grey(front.fill))
  })

  it('draws the shadows only when asked, or on a drawing at a paper scale, each inside the face it falls on', () => {
    const plain = facadeToSvg(extended(), { side: 'south', look: 'technical' })
    expect(plain).not.toContain('facade-shadow')
    const scaled = facadeToSvg(extended(), { side: 'south', look: 'technical', paperScale: 100 })
    expect(scaled).toContain('data-part="facade-shadow"')
    expect(facadeToSvg(extended(), { side: 'south', look: 'technical', paperScale: 100, shadows: false })).not.toContain('facade-shadow')
    const asked = facadeToSvg(extended(), { side: 'south', look: 'working', shadows: true })
    const shaded = groups(asked).filter((g) => g.includes('facade-shadow'))
    // The extension's shadow on the house wall, and the window's reveal.
    expect(shaded.some((g) => g.includes('data-wall="gs"') && g.includes('data-kind="setback"'))).toBe(true)
    expect(shaded.some((g) => g.includes('data-kind="reveal"'))).toBe(true)
    // None on the extension's own front.
    expect(shaded.some((g) => /data-wall="xs"/.test(g.slice(0, 200)))).toBe(false)
  })
})
