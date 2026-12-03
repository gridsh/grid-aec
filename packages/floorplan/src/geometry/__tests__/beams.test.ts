/**
 * SHT-42: downstand beams on a structural grid's lines, services zones, and the clear height under
 * the lowest soffit, laid out from the plan and drawn in section.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { outline, type Point } from '../../test-support/outline'
import { warehouse } from '../../test-support/columns'
import { hasSoffits, planBeams, roomSoffit, soffitUnder } from '../beams'
import { planSection, type SectionLine } from '../section'
import { sectionChains } from '../sectionDimensions'

/** A car park deck 30 m by 20 m, walls 2.6 m high, a grid of four bays by two with beams on its x lines. */
function carPark(beam: Record<string, unknown> | null = { depth: 0.5 }, extra: Record<string, unknown> = {}): FloorPlan {
  const points: Point[] = [[0, 0], [30, 0], [30, 20], [0, 20]]
  const { walls, room } = outline(points)
  return parseFloorPlan({
    floors: [{ id: 'p1', name: 'Deck 1', level: 0, height: 2.6 }],
    walls: walls.map((wall) => ({ ...wall, height: 2.6, floor: 'p1' })),
    rooms: [{ ...room, name: 'Parking', use: 'parking', floor: 'p1' }],
    openings: [],
    grids: [{ id: 'g', origin: [0, 0], x: { spacing: [7.5, 7.5, 7.5, 7.5], ...(beam === null ? {} : { beam }) }, y: { spacing: [10, 10] } }],
    ...extra,
  })
}

const span = (rings: readonly (readonly { x: number; y: number }[])[]) => {
  const xs = rings.flat().map((p) => p.x)
  const ys = rings.flat().map((p) => p.y)
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

describe('beams on a grid\'s lines', () => {
  it('lays a beam along each x line, from the first y line to the last, hanging under the ceiling', () => {
    const beams = planBeams(carPark())
    expect(beams.map((b) => b.id)).toEqual(['g:1@p1', 'g:2@p1', 'g:3@p1', 'g:4@p1', 'g:5@p1'])
    const two = beams[1]!
    expect(two.path).toEqual([{ x: 7.5, y: 0 }, { x: 7.5, y: 20 }])
    expect(two.width).toBeCloseTo(0.3, 6)
    expect(two.top).toBeCloseTo(2.6, 6)
    expect(two.bottom).toBeCloseTo(2.1, 6)
    const box = span(two.pieces)
    expect([box.x0, box.x1, box.y0, box.y1]).toEqual([7.35, 7.65, 0, 20].map((v) => expect.closeTo(v, 6)))
  })

  it('carries beams only on the lines and floors named, at their own width', () => {
    const beams = planBeams(carPark({ depth: 0.6, width: 0.4, lines: ['2', '4'] }))
    expect(beams.map((b) => b.id)).toEqual(['g:2@p1', 'g:4@p1'])
    expect(beams[0]!.width).toBe(0.4)
    expect(planBeams(carPark({ depth: 0.6, floors: ['elsewhere'] }))).toEqual([])
  })

  it('refuses a beam on a line its set does not have, naming the lines it has', () => {
    expect(() => carPark({ depth: 0.5, lines: ['9'] })).toThrow(/1, 2, 3, 4, 5/)
  })

  it('hangs from the roof over a taller shed', () => {
    const shed = warehouse({ grids: [{ id: 'main', origin: [0, 0], x: { spacing: [7.5, 7.5, 7.5, 7.5] }, y: { spacing: [10, 10], beam: { depth: 0.9 } } }] })
    const beams = planBeams(shed)
    expect(beams.map((b) => b.line)).toEqual(['A', 'B', 'C'])
    expect(beams.every((b) => Math.abs(b.top - 6) < 1e-6 && Math.abs(b.bottom - 5.1) < 1e-6)).toBe(true)
  })

  it('lays a radial grid\'s beams along its rays and round its rings', () => {
    const plan = carPark(null, { grids: [{ id: 'r', origin: [15, 10], polar: { radius: 2 }, x: { spacing: [90], beam: { depth: 0.4 } }, y: { spacing: [5], beam: { depth: 0.3 } } }] })
    const beams = planBeams(plan)
    const rays = beams.filter((b) => b.set === 'x')
    const rings = beams.filter((b) => b.set === 'y')
    expect(rays.map((b) => b.line)).toEqual(['1', '2'])
    expect(rays[0]!.path[0]!.x).toBeCloseTo(17, 6)
    expect(rays[0]!.path[1]!.x).toBeCloseTo(22, 6)
    expect(rings.map((b) => b.line)).toEqual(['A', 'B'])
    // A quarter turn, a piece at most every 5 degrees.
    expect(rings[0]!.pieces.length).toBeGreaterThanOrEqual(18)
  })

  it('reads nothing new on a plan that states no beam or services zone', () => {
    const plan = carPark(null)
    expect(hasSoffits(plan)).toBe(false)
    expect(planBeams(plan)).toEqual([])
    expect(soffitUnder(plan, 'p1')).toBeNull()
    expect(roomSoffit(plan, plan.rooms[0]!)!.lowest).toEqual({ kind: 'ceiling', id: 'r1', height: 2.6 })
  })
})

describe('the lowest soffit over a room', () => {
  it('is the beams\' underside: 2.1 m clear in a 2.6 m storey under 0.5 m beams', () => {
    const plan = carPark()
    const soffit = roomSoffit(plan, plan.rooms[0]!)!
    expect(soffit.ceiling).toBeCloseTo(2.6, 6)
    expect(soffit.beams.length).toBe(5)
    expect(soffit.lowest.kind).toBe('beam')
    expect(soffit.lowest.height).toBeCloseTo(2.1, 6)
  })

  it('is a services zone deeper than the beams, the room\'s own before its floor\'s', () => {
    const plan = carPark({ depth: 0.5 }, { floors: [{ id: 'p1', name: 'Deck 1', level: 0, height: 2.6, servicesZone: 0.7 }] })
    expect(roomSoffit(plan, plan.rooms[0]!)!.lowest).toEqual({ kind: 'services', id: 'p1', height: expect.closeTo(1.9, 6) })
    const own = parseFloorPlan({ ...plan, rooms: plan.rooms.map((r) => ({ ...r, servicesZone: 0.3 })) })
    expect(roomSoffit(own, own.rooms[0]!)!.services).toEqual({ kind: 'services', id: 'r1', height: expect.closeTo(2.3, 6) })
    expect(roomSoffit(own, own.rooms[0]!)!.lowest.kind).toBe('beam')
  })

  it('is measured from a raised room\'s own floor', () => {
    const plan = carPark({ depth: 0.5 }, {})
    const raised = parseFloorPlan({ ...plan, rooms: plan.rooms.map((r) => ({ ...r, floorOffset: 0.2 })) })
    expect(roomSoffit(raised, raised.rooms[0]!)!.lowest.height).toBeCloseTo(1.9, 6)
  })

  it('gives the hook the level over the floor\'s, for a stated clear height to be set under', () => {
    const plan = carPark()
    expect(soffitUnder(plan, 'p1')).toEqual({ kind: 'beam', id: 'g:1@p1', level: expect.closeTo(2.1, 6) })
    expect(soffitUnder(plan, 'p1', 'r1')?.level).toBeCloseTo(2.1, 6)
    expect(soffitUnder(plan, 'elsewhere')).toBeNull()
  })
})

describe('beams in section', () => {
  // Across the deck at y = 5, through every x line's beam, looking north.
  const ACROSS: SectionLine = { from: { x: -1, y: 5 }, to: { x: 31, y: 5 }, toward: 'left' }
  // Along x line 2's beam, looking toward +x.
  const ALONG: SectionLine = { from: { x: 7.5, y: -1 }, to: { x: 7.5, y: 21 }, toward: 'right' }

  it('cuts each beam the line crosses, its width wide and its depth deep under the ceiling', () => {
    const section = planSection(carPark(), ACROSS)
    const cut = section.parts.filter((p) => p.kind === 'beam')
    expect(cut.map((p) => p.id)).toEqual(['g:1@p1', 'g:2@p1', 'g:3@p1', 'g:4@p1', 'g:5@p1'])
    const two = span(cut[1]!.rings)
    // Line 2 is 8.5 m from the line's start.
    expect(two.x0).toBeCloseTo(8.35, 2)
    expect(two.x1).toBeCloseTo(8.65, 2)
    expect(two.y0).toBeCloseTo(2.1, 6)
    expect(two.y1).toBeCloseTo(2.6, 6)
    expect(planSection(carPark(null), ACROSS).parts.some((p) => p.kind === 'beam')).toBe(false)
  })

  it('cuts a beam along its length where the line runs along it, and sees the next beyond', () => {
    const section = planSection(carPark(), ALONG)
    const along = section.parts.filter((p) => p.kind === 'beam')
    expect(along.map((p) => p.id)).toEqual(['g:2@p1'])
    expect(span(along[0]!.rings).x1 - span(along[0]!.rings).x0).toBeCloseTo(20, 2)
    // Looking toward +x along line 2 (looking right of a line running +y is toward +x): line 3's beam is 7.5 m beyond.
    const seen = section.beyond.filter((f) => f.kind === 'beam')
    expect(seen.some((f) => f.id === 'g:3@p1' && f.depth > 7)).toBe(true)
  })

  it('gives the room its lowest soffit and dimensions the clear height under it beside the ceiling', () => {
    const section = planSection(carPark(), ACROSS)
    const room = section.rooms.find((r) => r.room === 'r1')!
    expect(room.height).toBeCloseTo(2.6, 6)
    expect(room.soffit).toEqual({ kind: 'beam', id: 'g:1@p1', level: expect.closeTo(2.1, 6) })
    const detail = sectionChains(section).find((c) => c.kind === 'detail')!
    expect(detail.dimensions.map((d) => d.value)).toEqual([expect.closeTo(2.1, 6), expect.closeTo(0.5, 6), ...detail.dimensions.slice(2).map(() => expect.any(Number))])
    expect(detail.dimensions[0]!.ends[1]).toEqual({ kind: 'beam', id: 'g:1@p1' })
    const bare = planSection(carPark(null), ACROSS)
    expect(bare.rooms[0]!.soffit).toBeUndefined()
    expect(sectionChains(bare).find((c) => c.kind === 'detail')!.dimensions[0]!.value).toBeCloseTo(2.6, 6)
  })
})
