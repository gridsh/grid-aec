/**
 * SHT-62: a section draws the build-ups and foundations the core works out beside it: footings
 * under the cut, layers and falls over it, ceiling voids with the rooms, and says in its key what
 * it took. `buildUps: false` draws it as before; layers too thin to read at the scale are left out.
 */
import { describe, expect, it } from 'vitest'
import { edit, twoFloorHouse } from '@ongrid/floorplan/test-support/plans'
import type { FloorPlan, SectionLine } from '@ongrid/floorplan/geometry'
import { pictureToSvg } from '../planSvg'
import { sectionPicture } from '../section'

const ACROSS: SectionLine = { from: { x: 9, y: -3 }, to: { x: 9, y: 11 }, toward: 'left' }
const house = (): FloorPlan =>
  edit(twoFloorHouse(), (copy) => {
    for (const w of copy.walls) if (w.kind === 'exterior') w.thickness = 0.3
    copy.rooms.find((r) => r.id === 'kitchen')!.height = 2.4
  })
const count = (svg: string, part: string): number => svg.split(`data-part="${part}"`).length - 1
const texts = (svg: string): string[] => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((t) => t[1]!)

describe('a section drawn with its build-ups', () => {
  const svg = pictureToSvg(sectionPicture(house(), ACROSS, { width: 1600 }))

  it('draws footings, layers, membranes, falls and the ceiling void', () => {
    expect(count(svg, 'section-footing')).toBe(3)
    expect(svg).toContain('data-part="section-footing" data-kind="beam" data-id="kb2"')
    expect(count(svg, 'section-layer')).toBeGreaterThan(5)
    expect(svg).toContain('data-kind="insulation"')
    expect(svg).toContain('data-kind="cavity"')
    expect(svg).toContain('data-kind="screed"')
    expect(count(svg, 'section-membrane')).toBeGreaterThan(1)
    expect(count(svg, 'section-fall')).toBe(1)
    expect(svg).toContain('data-part="section-ceiling" data-id="kitchen" data-floor="ground" data-void="0.3"')
  })

  it('draws the footings under the cut, and the layers over it', () => {
    const at = (part: string): number => svg.indexOf(`data-part="${part}"`)
    expect(at('section-footings')).toBeLessThan(at('section-cut-group'))
    expect(at('section-build-ups')).toBeGreaterThan(at('section-cut-group'))
  })

  it('lists what it took under the drawing', () => {
    const words = texts(svg).join(' ')
    expect(words).toContain("Grid's typical build-up")
    expect(words).toContain('Strip footings are drawn 0.80 m below the ground')
    expect(words).toContain('falls of 1 in 80')
  })

  it('draws the section as before when asked not to', () => {
    const plain = pictureToSvg(sectionPicture(house(), ACROSS, { width: 1600, buildUps: false }))
    for (const part of ['section-footings', 'section-build-ups', 'section-ceilings']) expect(plain).not.toContain(`data-part="${part}"`)
    expect(texts(plain).join(' ')).not.toContain('typical build-up')
  })

  it('leaves out layers too thin to read on a small picture, and says nothing of them', () => {
    const small = pictureToSvg(sectionPicture(house(), ACROSS, { width: 120 }))
    expect(count(small, 'section-layer')).toBe(0)
    expect(count(small, 'section-fall')).toBe(0)
    expect(texts(small).join(' ')).not.toContain('typical build-up')
    // The footings are structure, drawn at any size.
    expect(count(small, 'section-footing')).toBe(3)
  })
})
