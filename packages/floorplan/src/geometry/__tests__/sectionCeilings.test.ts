/**
 * SHT-54: a room's stated ceiling and its bulkheads in a section, as the IFC writes them. A kitchen
 * with a 2.6 m ceiling and a 2.2 m bulkhead along its north wall, cut across and seen from the side.
 */
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '../../rooms'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { planSection, type SectionLine } from '../section'

const ROOMS = ['walls outside 0.3 inside 0.1 height 3', 'room kitchen "Kitchen" kitchen 5 x 4 at 0,0'].join('\n')

/** The kitchen, 2.6 m high, with a bulkhead 2.2 m high over its north strip (y 2.5 to 4). */
function kitchen(ceiling: object | null = { lowered: [{ name: 'duct', points: [[0, 2.5], [5, 2.5], [5, 4], [0, 4]], height: 2.2 }] }, height: number | null = 2.6): FloorPlan {
  const result = compileRoomsText(ROOMS)
  expect(result.plan, JSON.stringify(result.problems)).not.toBeNull()
  const raw = result.plan as { rooms: Record<string, unknown>[] }
  raw.rooms = raw.rooms.map((room) => ({ ...room, ...(height === null ? {} : { height }), ...(ceiling === null ? {} : { ceiling }) }))
  return parseFloorPlan(raw)
}

// Along the kitchen's length, looking west: it crosses the flat ceiling (y 0 to 2.5) and the bulkhead (2.5 to 4).
const ALONG: SectionLine = { from: { x: 2.5, y: -1 }, to: { x: 2.5, y: 5 }, toward: 'left' }
// Across the kitchen below the bulkhead's edge, looking north toward it.
const ACROSS: SectionLine = { from: { x: -1, y: 1.5 }, to: { x: 6, y: 1.5 }, toward: 'left' }

const levels = (rings: readonly (readonly { x: number; y: number }[])[]): number[] => [...new Set(rings.map((ring) => Math.min(...ring.map((p) => p.y))))].sort((a, b) => a - b)

describe('a section along a kitchen with a bulkhead', () => {
  const section = planSection(kitchen(), ALONG)
  const ceiling = section.ceilings?.find((c) => c.room === 'kitchen')

  it('draws the ceiling at 2.6 m and the bulkhead at 2.2 m, as two cut boards', () => {
    expect(ceiling).toBeDefined()
    expect(ceiling!.levels).toEqual([{ zone: 'duct', level: 2.2 }, { zone: null, level: 2.6 }])
    const boards = ceiling!.cut.flatMap((piece) => piece.outline)
    const ys = boards.map((p) => p.y)
    expect(Math.min(...ys)).toBeCloseTo(2.2, 6)
    expect(Math.max(...ys)).toBeCloseTo(2.62, 6)
  })

  it('joins the two with the bulkhead\'s side, one connected cut', () => {
    expect(ceiling!.cut).toHaveLength(1)
    const step = ceiling!.cut[0]!.outline
    // It is one outline: the step at the bulkhead's edge spans from the lower to the upper board.
    expect(step.some((p) => Math.abs(p.y - 2.2) < 1e-6)).toBe(true)
    expect(step.some((p) => Math.abs(p.y - 2.62) < 1e-6)).toBe(true)
  })

  it('gives the void over each board, up to the top of the storey', () => {
    const above = ceiling!.above.flatMap((piece) => piece.outline)
    expect(Math.max(...above.map((p) => p.y))).toBeCloseTo(3, 6)
    expect(Math.min(...above.map((p) => p.y))).toBeCloseTo(2.22, 6)
  })

  it('is kept apart from the walls and slabs it sits among', () => {
    const without = planSection(kitchen(null), ALONG)
    expect(without.ceilings).toBeUndefined()
    expect(section.cut).toEqual(without.cut)
    expect(section.parts).toEqual(without.parts)
  })
})

describe('a section across the kitchen, beside the bulkhead', () => {
  const section = planSection(kitchen(), ACROSS)

  it('sees the bulkhead\'s face between its level and the ceiling\'s', () => {
    const seen = section.beyond.filter((face) => face.kind === 'ceiling')
    expect(seen).toHaveLength(1)
    const ys = seen[0]!.pieces.flatMap((piece) => piece.outline.map((p) => p.y))
    expect(Math.min(...ys)).toBeCloseTo(2.2, 6)
    expect(Math.max(...ys)).toBeCloseTo(2.6, 6)
    expect(seen[0]!.depth).toBeCloseTo(1, 6)
  })

  it('cuts the flat ceiling alone, at 2.6 m', () => {
    const ceiling = section.ceilings!.find((c) => c.room === 'kitchen')!
    expect(levels(ceiling.cut.flatMap((piece) => [piece.outline]))).toEqual([2.6])
  })
})

describe('a ceiling the line has nothing to do with', () => {
  it('adds nothing for a room that states none', () => {
    const section = planSection(kitchen(null), ALONG)
    expect(section.ceilings).toBeUndefined()
    expect(section.beyond.some((face) => face.kind === 'ceiling')).toBe(false)
  })

  it('draws a plain ceiling with no step and no seen face', () => {
    const section = planSection(kitchen({}), ACROSS)
    const ceiling = section.ceilings!.find((c) => c.room === 'kitchen')!
    expect(ceiling.levels).toEqual([{ zone: null, level: 2.6 }])
    expect(section.beyond.some((face) => face.kind === 'ceiling')).toBe(false)
  })

  it('leaves out a room the line misses', () => {
    const missed = planSection(kitchen(), { from: { x: -1, y: -2 }, to: { x: 6, y: -2 }, toward: 'left' })
    expect(missed.ceilings).toBeUndefined()
  })

  it('draws a zone higher than the ceiling as a recess, its face the other way', () => {
    const recess = kitchen({ lowered: [{ name: 'coffer', points: [[0, 2.5], [5, 2.5], [5, 4], [0, 4]], height: 2.9 }] })
    const along = planSection(recess, ALONG)
    expect(along.ceilings![0]!.levels).toEqual([{ zone: null, level: 2.6 }, { zone: 'coffer', level: 2.9 }])
    // From the open side the recess's wall faces into the recess, away from a viewer looking at it from outside it.
    const across = planSection(recess, ACROSS)
    expect(across.beyond.filter((face) => face.kind === 'ceiling')).toHaveLength(0)
  })
})
