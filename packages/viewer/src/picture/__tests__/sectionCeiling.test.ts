import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { pictureToSvg } from '../planSvg'
import { sectionPicture } from '../section'

/** LVL-57: a sloping ceiling's line (C36) is drawn on the section, and its headroom bands over the room. */
type Point = [number, number]
const wall = (id: string, start: Point, end: Point) => ({ id, start, end, thickness: 0.2, height: 3, kind: 'exterior' })
const hall = (ceiling?: unknown) =>
  parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [wall('s', [0, 0], [10, 0]), wall('e', [10, 0], [10, 6]), wall('n', [10, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'hall', name: 'Hall', use: 'living', boundary: ['s', 'e', 'n', 'w'], ...(ceiling === undefined ? {} : { ceiling }) }],
    openings: [],
    floors: [{ id: 'ground', name: 'Ground', level: 0, height: 3 }],
  })
const tagsOf = (svg: string, part: string): string[] => [...svg.matchAll(new RegExp(`<[a-z]+ [^>]*data-part="${part}"[^>]*>`, 'g'))].map((m) => m[0])
const LINE = { from: { x: 4, y: -2 }, to: { x: 4, y: 8 }, toward: 'left' as const }

describe('a sloping ceiling on a section picture (LVL-57)', () => {
  it('draws its line on the cut and its headroom bands', () => {
    const svg = pictureToSvg(sectionPicture(hall({ slope: [{ at: [0, 0], height: 2 }, { at: [0, 6], height: 3.2 }] }), LINE))
    expect(tagsOf(svg, 'section-ceiling-slope')).toHaveLength(1)
    expect(tagsOf(svg, 'section-headroom').length).toBeGreaterThan(0)
  })

  it('draws none under a flat ceiling', () => {
    const svg = pictureToSvg(sectionPicture(hall({}), LINE))
    expect(tagsOf(svg, 'section-ceiling-slope')).toEqual([])
  })
})
