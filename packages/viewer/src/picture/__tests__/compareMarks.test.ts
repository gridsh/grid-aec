/** CMD-92: the rooms marked on a plan in grid_compare's sheet take a colour for each kind and a label. */
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { ROOM_MARK_COLORS, withRoomMarks } from '../compareMarks'
import { pictureToSvg, planPicture } from '../planSvg'

const plan = {
  version: '1',
  units: 'm',
  walls: [
    { id: 's', start: [0, 0], end: [4, 0], thickness: 0.2, height: 2.7, kind: 'exterior' },
    { id: 'e', start: [4, 0], end: [4, 3], thickness: 0.2, height: 2.7, kind: 'exterior' },
    { id: 'n', start: [4, 3], end: [0, 3], thickness: 0.2, height: 2.7, kind: 'exterior' },
    { id: 'w', start: [0, 3], end: [0, 0], thickness: 0.2, height: 2.7, kind: 'exterior' }
  ],
  rooms: [{ id: 'r', name: 'Room', use: 'living', boundary: ['s', 'e', 'n', 'w'] }],
  openings: []
} as FloorPlan

describe('withRoomMarks', () => {
  const square = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 0, y: 3 }]

  it('draws each kind of mark in its colour with its label', () => {
    const picture = planPicture(plan, {})
    const svg = pictureToSvg(withRoomMarks(picture, [{ kind: 'use', polygon: square, at: { x: 2, y: 1.5 }, text: 'Toilet, was Kitchen in A' }]))
    expect(svg).toMatch(new RegExp(`data-part="compare-use-room"[^>]*stroke="${ROOM_MARK_COLORS.use.line}"`))
    expect(svg).toContain('Toilet, was Kitchen in A')
    expect(svg).toContain('data-part="compare-use-label"')
  })

  it('gives the picture back as it is when nothing is marked', () => {
    const picture = planPicture(plan, {})
    expect(withRoomMarks(picture, [])).toBe(picture)
  })
})
