import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import type { SectionLine } from '@ongrid/floorplan/geometry'
import { pictureToSvg } from '../planSvg'
import { sectionPicture } from '../section'

/** SHT-54: a stated ceiling and its bulkhead are in the section's picture; a room without one is as before. */
const plan = (ceiling: boolean) => {
  const result = compileRoomsText(['walls outside 0.3 inside 0.1 height 3', 'room kitchen "Kitchen" kitchen 5 x 4 at 0,0'].join('\n'))
  expect(result.plan, JSON.stringify(result.problems)).not.toBeNull()
  const raw = result.plan as { rooms: Record<string, unknown>[] }
  raw.rooms = raw.rooms.map((room) => ({ ...room, height: 2.6, ...(ceiling ? { ceiling: { lowered: [{ points: [[0, 2.5], [5, 2.5], [5, 4], [0, 4]], height: 2.2 }] } } : {}) }))
  return parseFloorPlan(raw)
}
const ALONG: SectionLine = { from: { x: 2.5, y: -1 }, to: { x: 2.5, y: 5 }, toward: 'left' }
const ACROSS: SectionLine = { from: { x: -1, y: 1.5 }, to: { x: 6, y: 1.5 }, toward: 'left' }

describe('a section picture of a kitchen with a bulkhead', () => {
  it('paints the boards and the void over them', () => {
    const svg = pictureToSvg(sectionPicture(plan(true), ALONG))
    expect(svg).toContain('data-part="section-ceiling"')
    expect(svg).toContain('data-part="section-ceiling-cut"')
    expect(svg).toContain('data-part="section-ceiling-void"')
    // The build-ups' ceiling void (SHT-62) leaves out a room that states its own ceiling.
    expect(svg).not.toContain('data-part="section-ceiling-line"')
  })

  it('paints the bulkhead beyond the cut as a face', () => {
    const svg = pictureToSvg(sectionPicture(plan(true), ACROSS))
    expect(svg).toContain('data-kind="ceiling"')
  })

  it('paints nothing of a ceiling for a room that states none', () => {
    const svg = pictureToSvg(sectionPicture(plan(false), ALONG))
    expect(svg).not.toContain('data-part="section-ceiling-group"')
    expect(svg).not.toContain('data-kind="ceiling"')
  })
})
