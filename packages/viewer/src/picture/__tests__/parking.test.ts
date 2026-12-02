import { describe, expect, it } from 'vitest'
import { basementCarPark } from '@ongrid/floorplan/test-support/parking'
import { planToSvg } from '../planSvg'

/**
 * CNT-19 (lab EL-11): parking bays and a ramp in the 2D picture, in the working look and the
 * technical one, through the one drawing function (`planScene`): each bay its marking and its
 * number, the ramp its outline, its middle line with an arrow pointing up and its slope.
 */
const parts = (svg: string, part: string): string[] =>
  [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])

const texts = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<text [^>]*data-part="${part}"[^>]*>([^<]*)</text>`, 'g'))].map((m) => m[1]!)

describe('parking bays and ramps in the 2D picture', () => {
  for (const look of ['working', 'technical'] as const) {
    it(`draws the basement's 16 bays with their numbers and the ramp with its slope, in the ${look} look`, () => {
      const svg = planToSvg(basementCarPark(), { look, floor: 'B1' })
      expect(parts(svg, 'bay')).toHaveLength(16)
      expect(texts(svg, 'bay-number').sort((a, b) => Number(a) - Number(b))).toEqual(Array.from({ length: 16 }, (_, i) => String(i + 1)))
      expect(parts(svg, 'ramp')).toHaveLength(1)
      expect(parts(svg, 'ramp')[0]).toContain('data-end="lower"')
      expect(parts(svg, 'ramp-arrow')).toHaveLength(1)
      expect(texts(svg, 'ramp-slope')).toEqual(['16.7 %'])
    })
  }

  it('draws the ramp on the floor it arrives on too, and no bay there', () => {
    const svg = planToSvg(basementCarPark(), { floor: 'ground' })
    expect(parts(svg, 'bay')).toHaveLength(0)
    expect(parts(svg, 'ramp')[0]).toContain('data-end="upper"')
  })

  it('writes the slope with the decimal mark of the plan\'s language', () => {
    const svg = planToSvg(basementCarPark({ display: { language: 'es' } }), { floor: 'B1' })
    expect(texts(svg, 'ramp-slope')).toEqual(['16,7 %'])
  })

  it('marks a bay of a kind with its symbol and leaves a standard bay bare (ARE-88)', () => {
    const bay = (id: string, kind?: string) => ({ id, number: id, at: [Number(id) * 3, 15], width: 2.5, length: 5, floor: 'B1', ...(kind === undefined ? {} : { kind }) })
    const svg = planToSvg(basementCarPark({ bays: [bay('1', 'ev'), bay('2', 'accessible'), bay('3', 'standard'), bay('4')] }), { floor: 'B1' })
    expect(texts(svg, 'bay-kind')).toEqual(['EV', 'A'])
    expect(parts(svg, 'bay').filter((p) => p.includes('data-kind="ev"'))).toHaveLength(1)
  })

  it('draws a helix of two turns as true arcs, its other turn dashed, with no sawtooth of pieces (WRT-114)', () => {
    // Two turns at 24 points a turn, round 10,10 at a radius of 6 to its middle line.
    const run = Array.from({ length: 49 }, (_, k) => [10 + 6 * Math.cos(-Math.PI / 2 + (k * Math.PI) / 12), 10 + 6 * Math.sin(-Math.PI / 2 + (k * Math.PI) / 12)])
    const svg = planToSvg(basementCarPark({ ramps: [{ id: 'h', from: 'B1', to: 'ground', width: 3.5, run }] }), { floor: 'B1' })
    const outlines = parts(svg, 'ramp-outline')
    // Four half turns, each its two edges as arc commands, not 48 bands and 47 squares.
    expect(outlines).toHaveLength(4)
    for (const outline of outlines) expect(outline).toMatch(/d="M[-0-9.,]+A/)
    expect(outlines.filter((o) => o.includes('data-dashed="true"'))).toHaveLength(2)
    expect(outlines.filter((o) => o.includes('stroke-dasharray'))).toHaveLength(2)
    expect(parts(svg, 'ramp-line').filter((o) => o.includes('data-dashed="true"'))).toHaveLength(2)
    expect(parts(svg, 'ramp-end')).toHaveLength(1)
    expect(parts(svg, 'ramp-arrow')).toHaveLength(1)
  })
})
