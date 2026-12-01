/**
 * SHT-47: the structural grid in the section and elevation pictures: a chain and a named bubble
 * for each line the drawing meets, none without a grid, and room above the building for them.
 */
import { describe, expect, it } from 'vitest'
import { warehouse } from '@ongrid/floorplan/test-support/columns'
import { planFacade, planSection, type SectionLine } from '@ongrid/floorplan/geometry'
import { facadeFraming, facadeToSvg } from '../facade'
import { pictureToSvg } from '../planSvg'
import { sectionFraming, sectionPicture } from '../section'

const ACROSS: SectionLine = { from: { x: -1, y: 5 }, to: { x: 31, y: 5 }, toward: 'left' }
const names = (svg: string): string[] => [...svg.matchAll(/data-part="grid-name"[^>]*>([^<]*)</g)].map((m) => m[1]!)

describe('grid lines in the pictures', () => {
  it('draws a chain and a named bubble for every line a section crosses', () => {
    const svg = pictureToSvg(sectionPicture(warehouse(), ACROSS, { look: 'technical' }))
    expect(names(svg)).toEqual(['1', '2', '3', '4', '5'])
    expect(svg.match(/data-part="grid-bubble"/g)).toHaveLength(5)
    expect(svg.match(/data-part="grid-line"/g)).toHaveLength(5)
    expect(svg.indexOf('data-part="grid-mark"')).toBeLessThan(svg.indexOf('data-part="section-beyond-group"'))
  })

  it('draws them on an elevation, the letters on the side that looks along them', () => {
    expect(names(facadeToSvg(warehouse(), { side: 'south', look: 'technical' })).sort()).toEqual(['1', '2', '3', '4', '5'])
    expect(names(facadeToSvg(warehouse(), { side: 'east' })).sort()).toEqual(['A', 'B', 'C'])
  })

  it('draws nothing, and frames no more, without a grid', () => {
    const bare = warehouse({ grids: undefined })
    expect(pictureToSvg(sectionPicture(bare, ACROSS))).not.toMatch(/grid-/)
    expect(facadeToSvg(bare, { side: 'south' })).not.toMatch(/grid-/)
    const top = (plan: ReturnType<typeof warehouse>): number => sectionFraming(plan, planSection(plan, ACROSS), 0.05).max.y
    expect(top(warehouse())).toBeGreaterThan(top(bare))
    const facadeTop = (plan: ReturnType<typeof warehouse>): number => facadeFraming(planFacade(plan, 'south')).max.y
    expect(facadeTop(warehouse())).toBeGreaterThan(facadeTop(bare))
  })

  it('keeps every bubble above the top of the drawing', () => {
    const picture = sectionPicture(warehouse(), ACROSS, { width: 1200 })
    const top = picture.view.y
    const ys = [...pictureToSvg(picture).matchAll(/data-part="grid-bubble" cx="[^"]*" cy="([^"]*)"/g)].map((m) => Number(m[1]))
    expect(ys).toHaveLength(5)
    for (const y of ys) expect(y).toBeGreaterThan(top)
  })
})
