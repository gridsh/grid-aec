import { describe, expect, it } from 'vitest'
import { twoFloorHouse } from '@ongrid/floorplan/test-support/plans'
import { planSection, type MaterialHatch, type SectionLine } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { PAPER_PENS, TECHNICAL_COLORS, lengthText } from '../look'
import { pictureToSvg } from '../planSvg'
import { sectionPicture } from '../section'
import { CUT_HATCHES, cutKindOf, materialCutKind } from '../sectionCut'
import { wordBoxes } from '../modelLines'

/**
 * SHT-76: a section's cut drafted in a paper look: paper inside the heaviest pen, each part
 * hatched by what it is made of, a glazed wall two thin lines, nothing tinted; a screen look keeps
 * its solid cut.
 */
const LINE: SectionLine = { from: { x: 3, y: -2 }, to: { x: 3, y: 10 }, toward: 'left' }
/** The flat mid grey the technical look filled every cut part with. */
const OLD_FLAT_GREY = '#8c8c8c'

const tagsOf = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])
const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1]

describe('a section drafted in the technical look', () => {
  const svg = pictureToSvg(sectionPicture(twoFloorHouse(), LINE, { look: 'technical', paperScale: 100 }))
  const metres = (mm: number): number => Number(lengthText((mm * 100) / 1000))

  it('fills its cut with paper, not the old grey, and tints nothing', () => {
    expect(TECHNICAL_COLORS.wall).toBe(OLD_FLAT_GREY)
    expect(attr(tagsOf(svg, 'section-cut')[0]!, 'fill')).toBe('#ffffff')
    expect(svg).not.toContain(`fill="${OLD_FLAT_GREY}"`)
    expect(svg).not.toContain('fill-opacity')
    // The assumed slabs and roof keep their dashed outline, unfilled.
    const assumed = tagsOf(svg, 'section-assumed')
    expect(assumed.length).toBeGreaterThan(0)
    for (const tag of assumed) expect(attr(tag, 'fill')).toBe('none')
  })

  it('outlines the cut in the cut pen, each part a poche inside it hatched in the finest', () => {
    expect(Number(attr(tagsOf(svg, 'section-cut-outline')[0]!, 'stroke-width'))).toBe(metres(2 * PAPER_PENS[100].cut))
    const cutParts = tagsOf(svg, 'section-cut-part')
    // At 1:100 every wall, slab and roof is one poche: no layer is drawn.
    expect(tagsOf(svg, 'section-layer')).toEqual([])
    expect(new Set(cutParts.map((tag) => attr(tag, 'data-kind')))).toEqual(new Set(['wall', 'slab', 'roof']))
    const hatches = tagsOf(svg, 'section-hatch')
    // One a part, and one a footing, hatched as concrete under the cut.
    expect(hatches.length).toBe(cutParts.length + tagsOf(svg, 'section-footing').length)
    for (const tag of hatches) expect(Number(attr(tag, 'stroke-width'))).toBe(metres(PAPER_PENS[100].finest))
  })

  it('keeps each hatch clear of the words over it', () => {
    const picture = sectionPicture(twoFloorHouse(), LINE, { look: 'technical', paperScale: 100 })
    const boxes = wordBoxes(picture.nodes)
    expect(boxes.length).toBeGreaterThan(0)
    const hatches = tagsOf(pictureToSvg(picture), 'section-hatch')
    for (const tag of hatches) {
      for (const m of attr(tag, 'd')!.matchAll(/M(-?[\d.]+),(-?[\d.]+)L(-?[\d.]+),(-?[\d.]+)/g)) {
        const mid = { x: (Number(m[1]) + Number(m[3])) / 2, y: -(Number(m[2]) + Number(m[4])) / 2 }
        expect(boxes.some(([x0, y0, x1, y1]) => mid.x > x0 && mid.x < x1 && mid.y > y0 && mid.y < y1)).toBe(false)
      }
    }
  })

  it('draws the walls as masonry and the slabs as concrete when the plan names no material', () => {
    const kinds = tagsOf(svg, 'section-cut-part').map((tag) => `${attr(tag, 'data-kind')}:${attr(tag, 'data-material')}`)
    expect(new Set(kinds)).toEqual(new Set(['wall:masonry', 'slab:concrete', 'roof:concrete']))
  })

  it('keeps a screen look solid in its walls\' tone', () => {
    const screen = pictureToSvg(sectionPicture(twoFloorHouse(), LINE))
    expect(tagsOf(screen, 'section-cut-part')).toEqual([])
    expect(attr(tagsOf(screen, 'section-cut')[0]!, 'fill')).not.toBe('#ffffff')
  })
})

describe('a glazed wall cut, drafted', () => {
  const plan = () => {
    const p = structuredClone(twoFloorHouse())
    p.types = { walls: [{ id: 'curtain', name: 'Curtain wall', thickness: 0.15, glazed: true }] }
    for (const w of p.walls) if (w.id === 's1' || w.id === 's2') w.wallType = 'curtain'
    return p
  }

  it('is two thin lines along its faces, nothing filled, no frame', () => {
    const picture = sectionPicture(plan(), LINE, { look: 'technical', paperScale: 50 })
    const svg = pictureToSvg(picture)
    const panes = picture.section.glass.flatMap((part) => part.rings)
    expect(panes.length).toBeGreaterThan(0)
    const faces = tagsOf(svg, 'section-glass-face')
    expect(faces).toHaveLength(panes.length)
    for (const tag of faces) {
      expect(attr(tag, 'fill')).toBe('none')
      // Two lines: two moves, each with one line on.
      expect(attr(tag, 'd')!.match(/M/g)).toHaveLength(2)
      expect(attr(tag, 'd')!.match(/L/g)).toHaveLength(2)
      // In the glass pen, 0.25 mm at 1:50: thinner than the cut's 0.7 mm.
      expect(Number(attr(tag, 'stroke-width'))).toBe(Number(lengthText((PAPER_PENS[50].fine * 50) / 1000)))
    }
    expect(tagsOf(svg, 'section-glass-frame')).toEqual([])
    expect(tagsOf(svg, 'section-cut-part').filter((tag) => ['s1', 's2'].includes(attr(tag, 'data-id')!))).toEqual([])
  })
})

describe('what a cut part is made of', () => {
  it('reads the material the person names, in their own words', () => {
    expect(materialCutKind('Facing brick')).toBe('masonry')
    expect(materialCutKind('Concrete block')).toBe('masonry')
    expect(materialCutKind('Reinforced concrete')).toBe('concrete')
    expect(materialCutKind('Timber stud')).toBe('timber')
    expect(materialCutKind('Unobtainium')).toBeNull()
  })

  it('takes a partition as timber and its other walls as masonry, a slab as concrete, when no material is named', () => {
    const plan = parseFloorPlan({ ...twoFloorHouse(), walls: twoFloorHouse().walls.map((w) => (w.id === 's1' ? { ...w, kind: 'partition' } : w)) })
    const section = planSection(plan, LINE)
    const kinds = new Map(section.parts.map((part) => [`${part.kind}:${part.id}`, cutKindOf(plan, part)]))
    expect(kinds.get('wall:s1')).toBe('timber')
    expect([...kinds].filter(([key]) => key.startsWith('wall:') && key !== 'wall:s1').every(([, kind]) => kind === 'masonry')).toBe(true)
    expect([...kinds].filter(([key]) => key.startsWith('slab:')).every(([, kind]) => kind === 'concrete')).toBe(true)
  })

  it('hatches the three kinds so they are told apart', () => {
    const seen = (h: MaterialHatch): string => `${h.angles.join(',')}@${h.spacing}`
    expect(new Set(Object.values(CUT_HATCHES).map(seen)).size).toBe(3)
  })
})

describe('a build-up drawn at 1:50, drafted', () => {
  it('draws every layer, however thin, and tints no screed', () => {
    const plan = parseFloorPlan({
      ...twoFloorHouse(),
      buildUps: [{ id: 'thin', name: 'Thin skin wall', layers: [{ material: 'Brick', thickness: 0.2 }, { material: 'Plaster', thickness: 0.005 }] }],
      walls: twoFloorHouse().walls.map((w) => (w.id === 's1' ? { ...w, thickness: 0.205, buildUp: 'thin' } : w)),
    })
    const asked: string[] = []
    const svg = pictureToSvg(sectionPicture(plan, LINE, { look: 'technical', paperScale: 50, layerHatch: (material) => (asked.push(material), material === 'Plaster' ? { angles: [0], spacing: 1 } : null) }))
    const layers = tagsOf(svg, 'section-layer').filter((tag) => attr(tag, 'data-id') === 's1')
    expect(layers.map((tag) => attr(tag, 'data-material'))).toEqual(expect.arrayContaining(['Brick', 'Plaster']))
    expect(asked).toEqual(expect.arrayContaining(['Brick', 'Plaster']))
    expect(svg).not.toContain('fill-opacity')
  })
})
