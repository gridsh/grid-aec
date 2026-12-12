/**
 * The level marks of an interior elevation on the set stand right of the face, past any height
 * chain that stands there: a face whose low end is on the right, or whose highest point is at its
 * right end, has its chain on the right, and the marks stand beyond it.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { METRES } from '@ongrid/floorplan/types/units'
import type { SvgChild, SvgNode } from '@ongrid/viewer/src/picture/svgNode'
import { interiorViews, viewPicture } from '../interiors'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.2, height: 5, kind: 'exterior' })
const walls = [wall('s', [0, 0], [3.2, 0]), wall('e', [3.2, 0], [3.2, 4.2]), wall('n', [3.2, 4.2], [0, 4.2]), wall('w', [0, 4.2], [0, 0])]

/** A lean-to room 3.00 × 4.00 m inside rising 0.5 m a metre to the north: the east face rises to the left, the west face to the right. */
const lean = () =>
  parseFloorPlan({
    floors: [{ id: 'ground', name: 'Ground floor', roof: { shape: 'mono-pitch', eaves: 2.3, ridge: 4.4, highSide: 'north' } }],
    walls,
    rooms: [{ id: 'lean', name: 'Lean', use: 'kitchen', boundary: ['s', 'e', 'n', 'w'] }],
  })

const flat = () => parseFloorPlan({ walls, rooms: [{ id: 'flat', name: 'Flat', use: 'kitchen', boundary: ['s', 'e', 'n', 'w'] }] })

/** Where the ceiling level mark's line ends: 4 drawn pixels past its triangle's centre, which stands `gap` past the face. */
function lineEnd(nodes: readonly SvgChild[]): number {
  const line = nodes.find((n): n is SvgNode => typeof n !== 'string' && n.attrs['data-part'] === 'interior-level-ceiling-line')!
  return Number(/L(-?[\d.]+),/.exec(String(line.attrs['d']))![1])
}

const draw = (plan: ReturnType<typeof lean>, way: string) => {
  const view = interiorViews(plan).find((v) => v.faces === way)!
  const picture = viewPicture(plan, view, 50, 'en', METRES)
  return { view, picture, drawn: picture.view.width / picture.width }
}

describe('the level marks of an interior elevation on the set', () => {
  it('stand past the right-hand chain on a face rising to the left (east) and on one rising to the right (west)', () => {
    for (const way of ['east', 'west']) {
      const { view, picture, drawn } = draw(lean(), way)
      const right = view.elevation.chains.filter((c) => c.axis === 'vertical' && c.dimensions[0]!.from.x >= view.elevation.width && c.dimensions[0]!.normal.x > 0)
      expect(right.map((c) => c.kind), way).toHaveLength(1)
      // The gap is 6 px and the line runs 4 px past it; a chain on the right adds its band (18 px to its line and the room for its figures), so the end is more than 28 px out.
      expect((lineEnd(picture.nodes) - view.elevation.width) / drawn, way).toBeGreaterThan(28)
    }
  })

  it('stand 6 + 4 px past a face with no chain on its right, as before', () => {
    const { view, picture, drawn } = draw(flat(), 'east')
    expect(view.elevation.chains.filter((c) => c.axis === 'vertical' && c.dimensions[0]!.from.x >= view.elevation.width)).toEqual([])
    expect((lineEnd(picture.nodes) - view.elevation.width) / drawn).toBeCloseTo(10, 1)
  })
})
