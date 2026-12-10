/**
 * SHT-68: the technical look reads the drafting standard (`geometry/drafting.ts`): its pens, the
 * weight each part is drawn with, its hatches, its room names' height and its typeface.
 */
import { describe, expect, it } from 'vitest'
import { DRAFTED_WEIGHTS, DRAFTING_TYPEFACE, HATCH_SPACING, LINE_WEIGHTS, PEN_WIDTHS, TEXT_HEIGHTS, WALL_HATCHES } from '@ongrid/floorplan/geometry/drafting'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { edit } from '../../canvas2d/__tests__/fixtures'
import { PAPER_PENS, PAPER_SCALES, TECHNICAL_LOOK, TEXT_PX, lengthText } from '../look'
import { planToSvg } from '../planSvg'

/** The house with a sofa, a bed and a basin in its rooms. */
function furnished(): FloorPlan {
  return edit((p) => {
    p.items = [
      { id: 'sofa1', kind: 'sofa', at: [2, 1.2], size: [1.8, 0.8], height: 0.8 },
      { id: 'bed1', kind: 'bed', at: [6.5, 2], size: [1.4, 2], height: 0.5 },
      { id: 'basin1', kind: 'basin', at: [1, 3.4], size: [0.5, 0.4], height: 0.85 },
    ]
  })
}

const tagsOf = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])
const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1]
/** The stroke of each item's outline, by its kind. */
function itemStrokes(svg: string): Map<string, number> {
  const strokes = new Map<string, number>()
  for (const match of svg.matchAll(/<g [^>]*data-part="fixture"[^>]*data-kind="([^"]+)"[^>]*>([\s\S]*?)<\/g>/g)) {
    const ring = /data-part="fixture-ring"[^>]*stroke-width="([^"]+)"/.exec(match[2]!)
    if (ring !== null) strokes.set(match[1]!, Number(ring[1]))
  }
  return strokes
}

describe('the technical look reads the drafting standard (SHT-68)', () => {
  it('has its scales, its pens, its hatches and its typeface', () => {
    expect(PAPER_SCALES).toEqual([50, 100, 200])
    expect(PAPER_PENS).toBe(PEN_WIDTHS)
    expect(TECHNICAL_LOOK.detail).toMatchObject({ from: 50, hatchSpacing: HATCH_SPACING, hatches: WALL_HATCHES })
    expect(TECHNICAL_LOOK.colors.font).toBe(DRAFTING_TYPEFACE.family)
    expect(TECHNICAL_LOOK.lines.unit === 'mm' && TECHNICAL_LOOK.lines.pen.wallOutline).toBe(DRAFTED_WEIGHTS.cutWall)
  })

  it.each([50, 100] as const)('at 1:%i draws the cut walls with the heaviest pen and the furniture with the thinnest, in the SVG', (scale) => {
    const svg = planToSvg(furnished(), { look: 'technical', paperScale: scale })
    const metres = (mm: number): number => Number(lengthText((mm * scale) / 1000))
    const [heaviest, , , thinnest] = LINE_WEIGHTS.map((weight) => PEN_WIDTHS[scale][weight])
    // The outline is drawn twice the pen's width, its inner half under the wall's fill: what shows is the pen.
    const outlines = tagsOf(svg, 'wall-outline')
    expect(outlines.length).toBeGreaterThan(0)
    for (const tag of outlines) expect(Number(attr(tag, 'stroke-width'))).toBe(Number(lengthText((2 * heaviest! * scale) / 1000)))
    const items = itemStrokes(svg)
    expect(items.get('sofa')).toBe(metres(thinnest!))
    expect(items.get('bed')).toBe(metres(thinnest!))
    // A fixture a weight up from the furniture.
    expect(items.get('basin')).toBe(metres(PEN_WIDTHS[scale][DRAFTED_WEIGHTS.fixture]))
    for (const tag of tagsOf(svg, 'dimension-line')) expect(Number(attr(tag, 'stroke-width'))).toBe(metres(thinnest!))
  })

  it('writes a room\'s name 3.5 mm high on paper against its figures\' 2.5 mm', () => {
    const svg = planToSvg(furnished(), { look: 'technical', paperScale: 50 })
    const names = tagsOf(svg, 'label').map((tag) => Number(attr(tag, 'font-size')))
    const figures = tagsOf(svg, 'dimension-text').map((tag) => Number(attr(tag, 'font-size'))).filter((size) => size > 0)
    expect(names.length).toBeGreaterThan(0)
    expect(Math.max(...names) / TEXT_PX.dimension).toBeCloseTo(TEXT_HEIGHTS.roomName / TEXT_HEIGHTS.note, 2)
    if (figures.length > 0) expect(Math.max(...figures)).toBe(TEXT_PX.dimension)
  })
})
