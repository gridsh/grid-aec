/**
 * LVL-57: a room under a sloping ceiling (C36) says its ceiling's lowest and highest height, for a
 * person and for an agent; its height is measured from the slope, and its floor is given by
 * headroom band with no roof over it.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { describeText } from '../card'
import { planFacts } from '../facts'
import { roomHeight } from '../../quantities/measure'

type Point = [number, number]
const wall = (id: string, start: Point, end: Point) => ({ id, start, end, thickness: 0.2, height: 3, kind: 'exterior' })

const plan = parseFloorPlan({
  version: '1',
  units: 'm',
  walls: [wall('s', [0, 0], [10, 0]), wall('e', [10, 0], [10, 6]), wall('n', [10, 6], [0, 6]), wall('w', [0, 6], [0, 0])],
  rooms: [{ id: 'hall', name: 'Hall', use: 'living', boundary: ['s', 'e', 'n', 'w'], ceiling: { slope: [{ at: [0, 0], height: 2 }, { at: [0, 6], height: 3.2 }] } }],
  openings: [],
  floors: [{ id: 'ground', name: 'Ground', level: 0, height: 3 }],
})

describe('a sloping ceiling, described and measured (LVL-57)', () => {
  it('says its lowest and highest for a person', () => {
    const lines = describeText(planFacts(plan), 'rooms', 'person').split('\n')
    expect(lines.find((l) => l.startsWith('Hall:'))).toContain('Its ceiling slopes from 2.02 m to 3.18 m over its floor.')
  })

  it('gives an agent the same as a token', () => {
    expect(describeText(planFacts(plan), 'rooms', 'agent')).toMatch(/hall "Hall" .* slope:2\.02-3\.18/)
  })

  it('measures the room as high as the slope leaves it', () => {
    const height = roomHeight(plan, 'hall')
    expect(height.from).toBe('ceiling')
    expect(height.value).toBeCloseTo(3.18, 9)
    expect(height.ceiling!.lowest).toBeCloseTo(2.02, 9)
  })
})
