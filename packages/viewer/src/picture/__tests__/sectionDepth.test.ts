import { describe, expect, it } from 'vitest'
import { labPlan } from '@ongrid/floorplan/test-support/lab'
import type { SectionLine } from '@ongrid/floorplan/geometry'
import { pictureToSvg } from '../planSvg'
import { sectionPicture } from '../section'
import { beyondPart, sectionTiers } from '../sectionDepth'

/** SHT-51: what a section sees beyond the cut is drawn in the pen of its plane. */
const LINE: SectionLine = { from: { x: 4.9, y: -2 }, to: { x: 4.9, y: 13 }, toward: 'left' }
const tagsOf = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])
const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1]

describe('the planes beyond a section\'s cut', () => {
  it('puts faces within the facade tolerance on one plane and never goes past the third', () => {
    expect(sectionTiers([{ depth: 1 }, { depth: 1.03 }, { depth: 1.2 }, { depth: 3 }, { depth: 6 }])).toEqual([0, 0, 1, 2, 2])
    expect(sectionTiers([])).toEqual([])
  })

  it('names a heavier pen for a nearer plane', () => {
    expect([0, 1, 2].map((t) => beyondPart(t as 0 | 1 | 2))).toEqual(['elevationNear', 'elevationBack', 'elevationFar'])
  })
})

describe('a section\'s faces by depth', () => {
  for (const look of ['working', 'technical'] as const) {
    it(`draw nearer planes no lighter than farther ones, all lighter than the cut (${look})`, () => {
      const svg = pictureToSvg(sectionPicture(labPlan('A/scenarios/townhouse.json'), LINE, { look, paperScale: 100 }))
      const beyond = tagsOf(svg, 'section-beyond')
      const width = (tag: string): number => Number(attr(tag, 'stroke-width'))
      const tiers = new Set(beyond.map((tag) => attr(tag, 'data-tier')))
      expect(tiers.size).toBeGreaterThan(1)
      const widest = (t: string): number => Math.max(...beyond.filter((tag) => attr(tag, 'data-tier') === t).map(width))
      expect(widest('0')).toBeGreaterThanOrEqual(widest('1'))
      expect(widest('1')).toBeGreaterThanOrEqual(widest('2'))
      expect(widest('0')).toBeGreaterThan(widest('2'))
      // Only a look with an outline round its cut walls has the cut line to compare with.
      const outline = tagsOf(svg, 'section-cut-outline')[0]
      if (outline !== undefined) expect(widest('0')).toBeLessThan(width(outline))
    })
  }
})
