/**
 * Line weights by kind, by part and by depth: the cut heaviest, the front plane next, what stands
 * back finer, openings, hidden lines and figures finest.
 */
import { describe, expect, it } from 'vitest'
import { depthTiers, weighLines } from '../weights'
import type { ViewLine } from '../views'

const line = (path: string, kind: ViewLine['kind'], depth: number): ViewLine => {
  const [floor = '', k = '', ...rest] = path.split('/')
  return { path, part: { floor, kind: k, id: rest.join('/') }, kind, points: [[0, 0], [1, 0]], depth, qi: 0, hiddenBy: [], behindGlass: false }
}

describe('line weights', () => {
  it('ranks depths into planes, those within 5 cm one plane, every plane past the second the third', () => {
    const tiers = depthTiers([0, 0.02, 0.04, 0.6, 0.62, 3, 9])
    expect([0, 0.02, 0.04, 0.6, 0.62, 3, 9].map((d) => tiers.get(d))).toEqual([0, 0, 0, 1, 1, 2, 2])
  })

  it('weighs an elevation: front plane fine, its silhouette medium, set back finest, joints and openings finest, figures finest', () => {
    const lines = weighLines(
      [
        line('ground/wall/front', 'crease', 0),
        line('ground/wall/back', 'crease', 1.2),
        line('ground/wall/far', 'crease', 6),
        line('first/slab/first', 'border', 0),
        line('ground/frame/w1', 'outline', 0.1),
        line('ground/wall/front', 'material', 0),
        line('figure/room/hall#1', 'outline', 0),
      ],
      'elevation'
    )
    expect(lines.map((l) => [l.role, l.pen])).toEqual([
      ['near', 'fine'],
      ['back', 'finest'],
      ['far', 'finest'],
      ['opening', 'finest'],
      ['opening', 'finest'],
      ['opening', 'finest'],
      ['figure', 'finest'],
    ])
    // The window's frame, set back in its reveal, takes the plane at or behind it.
    expect(lines[4]!.tier).toBe(1)
    // A silhouette a step heavier than its plane's creases: the front's medium, one set back fine.
    const outlines = weighLines([line('ground/wall/front', 'outline', 0), line('ground/wall/back', 'outline', 1.2), line('ground/wall/front', 'crease', 0)], 'elevation')
    expect(outlines.map((l) => [l.role, l.pen])).toEqual([
      ['near', 'medium'],
      ['back', 'fine'],
      ['near', 'fine'],
    ])
  })

  it('weighs a section: walls and slabs cut heaviest, a frame cut medium, glass fine, hidden finest', () => {
    const lines = weighLines([line('ground/wall/w', 'cut', 0), line('ground/slab/ground', 'cut', 0), line('ground/frame/w', 'cut', 0), line('ground/glass/w', 'cut', 0), line('ground/wall/w', 'hidden', 2)], 'section')
    expect(lines.map((l) => l.pen)).toEqual(['cut', 'cut', 'medium', 'fine', 'finest'])
  })

  it('weighs a plan: an edge in view below the cut medium, furniture finest', () => {
    const lines = weighLines([line('ground/wall/w', 'crease', 1), line('ground/item/sofa', 'outline', 0.8)], 'plan')
    expect(lines.map((l) => l.pen)).toEqual(['medium', 'finest'])
  })
})
