/**
 * SHT-30: a glazed wall is drawn on a facade as glass with mullions and transoms at its spacing,
 * and a brick wall of the same size is not.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { facadePicture } from '../facade'
import { WORKING_LOOK } from '../look'
import { pictureToSvg } from '../planSvg'

const wall = (id: string, start: [number, number], end: [number, number], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.3, height: 3, floor: 'ground', ...extra })

const shop = (southType: string): FloorPlan =>
  parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    types: { walls: [{ id: 'glass', name: 'Curtain wall', glazed: true, mullionSpacing: 2, transomSpacing: 1 }, { id: 'brick', name: 'Brick', material: 'Brick' }] },
    walls: [wall('s', [0, 0], [11, 0], { wallType: southType }), wall('e', [11, 0], [11, 6]), wall('n', [11, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
    rooms: [{ id: 'r', name: 'Shop', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
  })

const svgOf = (plan: FloorPlan): string => pictureToSvg(facadePicture(plan, { side: 'south', look: WORKING_LOOK }))
const count = (svg: string, part: string): number => svg.split(`data-part="${part}"`).length - 1

describe('a curtain wall in elevation', () => {
  it('is glass divided by mullions and transoms at its spacing', () => {
    const svg = svgOf(shop('glass'))
    expect(count(svg, 'facade-mullion')).toBe(5)
    expect(count(svg, 'facade-transom')).toBe(2)
    expect(svg).toContain(WORKING_LOOK.colors.window)
  })

  it('is not drawn for a brick wall', () => {
    const svg = svgOf(shop('brick'))
    expect(count(svg, 'facade-mullion')).toBe(0)
    expect(count(svg, 'facade-transom')).toBe(0)
  })
})
