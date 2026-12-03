/**
 * SHT-44: a section across a terrace draws both neighbours, a stated footing dashed, the
 * underpinning under a party wall as a part of its own and the line each party wall is shared on,
 * and lists them under the drawing.
 */
import { describe, expect, it } from 'vitest'
import { flat } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SectionLine } from '@ongrid/floorplan/geometry'
import { pictureToSvg } from '../planSvg'
import { sectionPicture } from '../section'

function terrace(): FloorPlan {
  const house = flat()
  const party = new Set(['w1', 'w2', 'e1', 'e2'])
  return {
    ...house,
    site: { ground: 0 },
    walls: house.walls.map((w) => (party.has(w.id) ? { ...w, kind: 'separating' as const, beyond: 'neighbour' as const, ...(w.id === 'w1' ? { underpinning: 3 } : {}) } : w)),
    context: [
      { id: 'no-10', name: 'No. 10', points: [[-6, 0], [0, 0], [0, 8], [-6, 8]], height: 9, base: 2.5, footing: 3.2 },
      { id: 'no-14', name: 'No. 14', points: [[10, 0], [16, 0], [16, 8], [10, 8]], height: 7 },
    ],
  }
}

const ACROSS: SectionLine = { from: { x: -8, y: 2 }, to: { x: 18, y: 2 }, toward: 'left' }
const texts = (svg: string): string[] => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((t) => t[1]!)
const parts = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`data-part="${part}"[^>]*`, 'g'))].map((m) => m[0])

describe('a section across a terrace and its neighbours, as a picture', () => {
  const svg = pictureToSvg(sectionPicture(terrace(), ACROSS, { look: 'technical' }))

  it('draws each neighbour cut, named, and the stated footing dashed with its level', () => {
    expect(parts(svg, 'section-neighbour').map((p) => /data-id="([^"]+)"/.exec(p)?.[1])).toEqual(['no-10', 'no-14'])
    const [footing] = parts(svg, 'section-footing')
    expect(footing).toMatch(/stroke-dasharray/)
    expect(texts(svg)).toEqual(expect.arrayContaining(['No. 10', 'No. 14', 'Footing −3.200']))
  })

  it('draws the underpinning as a part of its own, and a shared line up each party wall', () => {
    expect(parts(svg, 'section-underpinning').map((p) => /data-id="([^"]+)"/.exec(p)?.[1])).toEqual(['w1'])
    expect(parts(svg, 'section-shared')).toHaveLength(2)
    for (const line of parts(svg, 'section-shared')) expect(line).toMatch(/stroke-dasharray/)
    // The neighbours go under the cut, the underpinning and the shared lines over it.
    const at = (part: string): number => svg.indexOf(`data-part="${part}"`)
    expect(at('section-neighbour-group')).toBeLessThan(at('section-cut-group'))
    expect(at('section-underpinning-group')).toBeGreaterThan(at('section-cut-group'))
  })

  it('lists them under the drawing', () => {
    const words = texts(svg).join(' ')
    expect(words).toContain('Round the building and under it, as the plan states:')
    expect(words).toContain('No. 10')
  })

  it('draws none of it for a plan that states none', () => {
    const plain = pictureToSvg(sectionPicture(flat(), ACROSS, { look: 'technical' }))
    expect(plain).not.toContain('section-neighbour')
    expect(plain).not.toContain('section-shared')
    expect(plain).not.toContain('Round the building')
  })
})
