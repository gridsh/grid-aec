/** CMD-122: a wish given by a document the person handed over, and why the drawing differs from it. */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { briefJson, parseBrief } from '../brief'
import { briefLines } from '../lines'

const wall = (id: string, start: [number, number], end: [number, number]): Record<string, unknown> => ({ id, start, end, thickness: 0.2, height: 2.7, kind: 'exterior' })
const PLAN = parseFloorPlan({
  version: '1',
  units: 'm',
  walls: [wall('w1', [0, 0], [3, 0]), wall('w2', [3, 0], [3, 4]), wall('w3', [3, 4], [0, 4]), wall('w4', [0, 4], [0, 0])],
  rooms: [{ id: 'r1', name: 'Bedroom', boundary: ['w1', 'w2', 'w3', 'w4'], use: 'bedroom' }],
  openings: [],
})
const read = (wish: Record<string, unknown>): ReturnType<typeof parseBrief> => parseBrief({ rooms: [{ name: 'Bedroom', area: 14, level: 'must', ...wish }] }, { versionNeeded: false })

describe('a wish from a document', () => {
  it('keeps the document and why the drawing differs, and writes them back', () => {
    const b = read({ source: 'given', document: 'Listing', drawn_otherwise: 'the listing counts the hall' })
    expect(b.rooms[0]).toMatchObject({ source: 'given', quote: null, document: 'Listing', drawnOtherwise: 'the listing counts the hall' })
    expect((briefJson(b)['rooms'] as Record<string, unknown>[])[0]).toMatchObject({ document: 'Listing', drawn_otherwise: 'the listing counts the hall' })
  })

  it('says so in the wish line', () => {
    const line = briefLines(PLAN, read({ source: 'given', document: 'Listing', drawn_otherwise: 'the hall is not counted' })).find((l) => l.wish === 'room')!
    expect(line.document).toBe('Listing')
    expect(line.text).toContain('from "Listing"')
    expect(line.text).toContain('Drawn otherwise: the hall is not counted.')
  })

  it('leaves a wish with neither as it was', () => {
    const line = briefLines(PLAN, read({ source: 'given', quote: '14 square metres' })).find((l) => l.wish === 'room')!
    expect(line.document).toBeNull()
    expect(line.text).not.toContain('Drawn otherwise')
  })

  it('refuses a document on an assumed wish, and a given wish with no words at all', () => {
    expect(() => read({ source: 'assumed', document: 'Listing' })).toThrow(/document is for a given wish/)
    expect(() => read({ source: 'given' })).toThrow(/keeps the person's words/)
  })
})
