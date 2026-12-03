import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { checkDrawing, type DrawingFacts, type ReferenceCheck, type Verdict } from '../reference/checks'
import { REFERENCE_SET, drawReference } from '../reference/set'
import { pathPoints, readSvg } from '../reference/svgRead'

/**
 * SHT-43: each check of the reference set on a drawing made wrong on purpose: the gable house's
 * section and its east side (a gable end with a window), drawn as a sheet draws them, then changed
 * in the file the way a drawing goes wrong.
 */
const plan = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/drawings/gable-house.plan.json'), 'utf8')))
const house = REFERENCE_SET.find((b) => b.id === 'gable-house')!
const section = drawReference(plan, house.drawings.find((d) => d.kind === 'section')!)
const east = drawReference(plan, house.drawings.find((d) => d.kind === 'elevation' && d.side === 'east')!)

const verdict = (svg: string, facts: DrawingFacts, check: ReferenceCheck): Verdict => checkDrawing(svg, facts).find((r) => r.check === check)!.verdict
/** The SVG with the first element of `part` replaced by what `change` makes of its markup. */
function changed(svg: string, part: string, change: (tag: string) => string): string {
  const m = new RegExp(`<([a-z]+) data-part="${part}"[^>]*>`).exec(svg)
  if (m === null) throw new Error(`no ${part}`)
  return svg.slice(0, m.index) + change(m[0]) + svg.slice(m.index + m[0].length)
}
/** The SVG with every element of `part`, and what it holds, taken out. */
function without(svg: string, part: string): string {
  return svg.replace(new RegExp(`<(rect|path|line) data-part="${part}"[^>]*></\\1>`, 'g'), '')
}

describe('the drawings as drawn', () => {
  it('hold every check that applies to them', () => {
    for (const drawn of [section, east]) {
      expect(checkDrawing(drawn.svg, drawn.facts).filter((r) => r.verdict === 'fails')).toEqual([])
    }
  })
})

describe('a roof cut at its pitch', () => {
  it('fails when no edge is drawn at the pitch the roof states', () => {
    expect(verdict(section.svg, section.facts, 'roof-pitch')).toBe('holds')
    expect(verdict(section.svg, { ...section.facts, pitches: [33] }, 'roof-pitch')).toBe('fails')
    // The cut drawn with its roof flat: the slopes are gone.
    const flat = changed(section.svg, 'section-cut', (tag) => tag.replace(/ d="[^"]*"/, ' d="M1.85,0.25L7.85,0.25L7.85,-5.45L1.85,-5.45Z"'))
    expect(verdict(flat.replace(/<path data-part="section-cut-outline"[^>]*><\/path>/, ''), section.facts, 'roof-pitch')).toBe('fails')
    expect(verdict(east.svg, east.facts, 'roof-pitch')).toBe('holds')
  })

  it('does not apply to a drawing that shows no roof across its slope', () => {
    expect(verdict(section.svg, { ...section.facts, pitches: [] }, 'roof-pitch')).toBe('none')
  })
})

describe('earth under the ground line', () => {
  it('fails with no earth, or with earth above the ground', () => {
    expect(verdict(section.svg, section.facts, 'earth')).toBe('holds')
    expect(verdict(without(section.svg, 'section-earth'), section.facts, 'earth')).toBe('fails')
    const raised = changed(section.svg, 'section-earth', (tag) => tag.replace(/ d="[^"]*"/, ' d="M-1,0L10,0L10,-1L-1,-1Z"'))
    expect(verdict(raised, section.facts, 'earth')).toBe('fails')
  })

  it('does not apply to an elevation', () => {
    expect(verdict(east.svg, east.facts, 'earth')).toBe('none')
  })
})

describe('a sill and a head for each window', () => {
  it('fails when a window has no sill or no head', () => {
    expect(verdict(east.svg, east.facts, 'sill-head')).toBe('holds')
    expect(verdict(without(east.svg, 'facade-window-sill'), east.facts, 'sill-head')).toBe('fails')
    expect(verdict(without(east.svg, 'facade-window-head'), east.facts, 'sill-head')).toBe('fails')
  })

  it('does not apply to a section', () => {
    expect(verdict(section.svg, section.facts, 'sill-head')).toBe('none')
  })
})

describe('fills by material', () => {
  const two = { ...section.facts, materials: ['Brick', 'Concrete'] }

  it('fails when walls of two materials share one fill, and holds when each has its own', () => {
    expect(verdict(section.svg, two, 'material-fills')).toBe('fails')
    const second = section.svg.replace('</g><g data-part="section-room-halos">', '<path data-part="section-cut" d="M0,0L1,0L1,-1Z" fill="#555555"></path></g><g data-part="section-room-halos">')
    expect(second).not.toBe(section.svg)
    expect(verdict(second, two, 'material-fills')).toBe('holds')
    expect(verdict(east.svg, { ...east.facts, materials: ['Brick', 'Render'] }, 'material-fills')).toBe('fails')
  })

  it('does not apply where the drawing shows one material', () => {
    expect(verdict(section.svg, { ...section.facts, materials: ['Brick'] }, 'material-fills')).toBe('none')
  })
})

describe('cut lines heavier than seen ones', () => {
  it('fails when the cut is drawn as light as what lies beyond it', () => {
    expect(verdict(section.svg, section.facts, 'cut-weight')).toBe('holds')
    const light = changed(section.svg, 'section-cut-outline', (tag) => tag.replace(/stroke-width="[^"]*"/, 'stroke-width="0.026"'))
    expect(verdict(light, section.facts, 'cut-weight')).toBe('fails')
  })

  it('fails when an elevation\'s outline is no heavier than its edges', () => {
    expect(verdict(east.svg, east.facts, 'cut-weight')).toBe('holds')
    const thin = changed(east.svg, 'facade-outline', (tag) => tag.replace(/stroke-width="[^"]*"/, 'stroke-width="0.013"'))
    expect(verdict(thin, east.facts, 'cut-weight')).toBe('fails')
  })
})

describe('level marks apart', () => {
  it('fails when two marks on one side are written over each other', () => {
    expect(verdict(east.svg, east.facts, 'levels-apart')).toBe('holds')
    // The eaves' mark moved onto the ridge's, its words not stepped clear.
    const ridge = /<g data-part="facade-ridge-level"[^>]*transform="(translate\([^)]*\) scale\([^)]*\))"/.exec(east.svg)![1]!
    const onTop = changed(east.svg, 'facade-eaves-level', (tag) => tag.replace(/transform="[^"]*"/, `transform="${ridge}"`))
    expect(verdict(onTop, east.facts, 'levels-apart')).toBe('fails')
  })
})

describe('dimension chains that add up', () => {
  it('fails on a figure that is not its length', () => {
    expect(verdict(section.svg, section.facts, 'chains-add-up')).toBe('holds')
    const wrong = section.svg.replace(/(data-part="dimension-text"[^>]*>)2\.60</, '$13.60<')
    expect(wrong).not.toBe(section.svg)
    expect(verdict(wrong, section.facts, 'chains-add-up')).toBe('fails')
  })

  it('fails on a gap between two dimensions of a chain', () => {
    const shifted = changed(section.svg, 'dimension-line', (tag) => tag.replace(/ y2="([^"]*)"/, (_, y) => ` y2="${Number(y) + 0.3}"`))
    expect(verdict(shifted, section.facts, 'chains-add-up')).toBe('fails')
  })

  it('does not apply to an elevation, which has no chains', () => {
    expect(verdict(east.svg, east.facts, 'chains-add-up')).toBe('none')
  })
})

describe('a stated scale', () => {
  it('fails with no scale in the title, or a scale bar that is not the length it says', () => {
    for (const drawn of [section, east]) expect(verdict(drawn.svg, drawn.facts, 'scale-stated')).toBe('holds')
    expect(verdict(section.svg.replace(/ 1:100</, '<'), section.facts, 'scale-stated')).toBe('fails')
    expect(verdict(changed(section.svg, 'scale-bar', (tag) => tag.replace(/data-metres="[^"]*"/, 'data-metres="3"')), section.facts, 'scale-stated')).toBe('fails')
  })
})

describe('the SVG reader', () => {
  it('reads Grid\'s own markup back, words and all', () => {
    const root = readSvg('<svg a="1"><g data-part="x"><text>A &amp; B</text></g><path d="M0,0L1,0Z"/></svg>')
    expect(root.tag).toBe('svg')
    expect(root.children.map((c) => c.tag)).toEqual(['g', 'path'])
    expect(root.children[0]!.children[0]!.text).toBe('A & B')
    expect(() => readSvg('<svg><g></svg>')).toThrow()
  })

  it('reads a path\'s points, absolute and relative', () => {
    expect(pathPoints('M0,0L2,0V-1H0Z')).toEqual([[{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: -1 }, { x: 0, y: -1 }, { x: 0, y: 0 }]])
    expect(pathPoints('M1 1l1 1M5,5L6,6')).toEqual([[{ x: 1, y: 1 }, { x: 2, y: 2 }], [{ x: 5, y: 5 }, { x: 6, y: 6 }]])
  })
})
