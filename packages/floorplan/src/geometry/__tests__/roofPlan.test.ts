/**
 * VEW-118: the roof plan: each roof's lines by kind, its falls, its rooflights and parapets, read
 * from the roofs the envelope lays; and the top floor's plan drawing its roof's edge dashed past
 * its walls.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { roofPlan, type RoofLineKind, type RoofPlan } from '../roofPlan'
import { floorAbove } from '../above'
import { planForFloor } from '../floors'

type Raw = Record<string, unknown>

const wall = (id: string, start: number[], end: number[], floor = 'ground'): Raw => ({ id, start, end, thickness: 0.3, kind: 'exterior', height: 2.7, floor })

/** An 8 by 6 box, its roof as given, and with `upper` a first floor over its west half. */
function box(roof: Raw | undefined, extra: { upper?: boolean; parapet?: number } = {}): FloorPlan {
  const floors: Raw[] = [{ id: 'ground', name: 'Ground', level: 0, ...(roof === undefined ? {} : { roof }), ...(extra.parapet === undefined ? {} : { parapet: extra.parapet }) }]
  const walls = [wall('s', [0, 0], [8, 0]), wall('e', [8, 0], [8, 6]), wall('n', [8, 6], [0, 6]), wall('w', [0, 6], [0, 0])]
  const rooms: Raw[] = [{ id: 'r', name: 'Hall', boundary: ['s', 'e', 'n', 'w'], use: 'living' }]
  if (extra.upper === true) {
    floors.push({ id: 'first', name: 'First', level: 1 })
    walls.push(wall('fs', [0, 0], [4, 0], 'first'), wall('fe', [4, 0], [4, 6], 'first'), wall('fn', [4, 6], [0, 6], 'first'), wall('fw', [0, 6], [0, 0], 'first'))
    rooms.push({ id: 'f', name: 'Study', boundary: ['fs', 'fe', 'fn', 'fw'], use: 'office', floor: 'first' })
  }
  return parseFloorPlan({ floors, walls, rooms, openings: [] })
}

/** An L: a 10 by 4 bar along the south with a 4 by 6 wing up its west end. */
function ell(roof: Raw): FloorPlan {
  const points = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]]
  const walls = points.map((p, i) => wall(`w${i}`, p, points[(i + 1) % points.length]!))
  return parseFloorPlan({ floors: [{ id: 'ground', name: 'Ground', level: 0, roof }], walls, rooms: [{ id: 'r', name: 'Hall', boundary: walls.map((w) => w['id']), use: 'living' }], openings: [] })
}

const counts = (drawn: RoofPlan): Partial<Record<RoofLineKind, number>> => {
  const out: Partial<Record<RoofLineKind, number>> = {}
  for (const line of drawn.lines) out[line.kind] = (out[line.kind] ?? 0) + 1
  return out
}

describe('the roof plan (VEW-118)', () => {
  it('draws a gable with one ridge, its eaves on the long sides and its verges at the ends', () => {
    const drawn = roofPlan(box({ shape: 'gable', pitch: 40, eaves: 2.7, ridgeRuns: 'east-west' }))
    expect(counts(drawn)).toEqual({ ridge: 1, eaves: 2, verge: 2 })
    const ridge = drawn.lines.find((l) => l.kind === 'ridge')!
    expect(Math.abs(ridge.from.y - 3)).toBeLessThan(1e-6)
    expect(Math.abs(ridge.to.x - ridge.from.x)).toBeCloseTo(8.3, 3)
    expect(ridge.levels[0]).toBeGreaterThan(2.7)
    // Each plane falls to its eaves: one to the south, one to the north, at the pitch.
    expect(drawn.falls).toHaveLength(2)
    expect(drawn.falls.map((f) => Math.round(f.down.y)).sort()).toEqual([-1, 1])
    for (const fall of drawn.falls) expect(fall.pitch).toBeCloseTo(40, 6)
    expect(drawn.roofs).toHaveLength(1)
    expect(drawn.roofs[0]!.shape).toBe('gable')
    expect(drawn.roofs[0]!.top).toBeCloseTo(ridge.levels[0], 6)
    expect(drawn.bounds).not.toBeNull()
  })

  it('draws a hip with four hips, a ridge and eaves all round', () => {
    const drawn = roofPlan(box({ shape: 'hip', pitch: 35, eaves: 2.7 }))
    expect(counts(drawn)).toEqual({ ridge: 1, hip: 4, eaves: 4 })
    expect(drawn.falls).toHaveLength(4)
  })

  it('draws a valley where two wings of an L meet', () => {
    const drawn = roofPlan(ell({ shape: 'gable', pitch: 40, eaves: 2.7 }))
    expect(counts(drawn).valley ?? 0).toBeGreaterThan(0)
    expect(counts(drawn).ridge ?? 0).toBeGreaterThanOrEqual(2)
  })

  it('draws a mono-pitch with its eaves on the low side and its high edge as its ridge', () => {
    const drawn = roofPlan(box({ shape: 'mono-pitch', pitch: 10, eaves: 2.7, highSide: 'north' }))
    expect(counts(drawn)).toEqual({ eaves: 1, ridge: 1, verge: 2 })
    expect(drawn.falls).toHaveLength(1)
    expect(drawn.falls[0]!.down.y).toBeCloseTo(-1, 6)
  })

  it('draws a flat roof with a parapet as parapet edges, with no fall', () => {
    const drawn = roofPlan(box(undefined, { parapet: 1 }))
    expect(counts(drawn)).toEqual({ parapet: 4 })
    expect(drawn.falls).toHaveLength(0)
    expect(drawn.roofs[0]!.parapets.length).toBeGreaterThan(0)
    expect(drawn.roofs[0]!.shape).toBeNull()
  })

  it('draws a flat roof with no parapet as eaves', () => {
    expect(counts(roofPlan(box({ shape: 'flat', eaves: 2.7 })))).toEqual({ eaves: 4 })
  })

  it('draws where a lower roof meets the walls of a floor above it, and both roofs, the lower first', () => {
    const drawn = roofPlan(box(undefined, { upper: true }))
    expect(drawn.roofs.map((r) => r.floor)).toEqual(['ground', 'first'])
    const ground = drawn.lines.filter((l) => l.floor === 'ground')
    const abutment = ground.filter((l) => l.kind === 'abutment')
    expect(abutment).toHaveLength(1)
    expect(abutment[0]!.from.x).toBeCloseTo(4.15, 3)
  })

  it('lists a rooflight and draws no roof line round it', () => {
    const plain = roofPlan(box({ shape: 'gable', pitch: 40, eaves: 2.7, ridgeRuns: 'east-west' }))
    const lit = roofPlan(box({ shape: 'gable', pitch: 40, eaves: 2.7, ridgeRuns: 'east-west', rooflights: [{ id: 'rl1', at: [3, 1.5], width: 0.8, length: 1.2 }] }))
    expect(lit.roofs[0]!.rooflights.map((r) => r.id)).toEqual(['rl1'])
    expect(counts(lit)).toEqual(counts(plain))
  })

  it('draws a canopy as an edge of its own, not as a meeting of the roof', () => {
    const drawn = roofPlan(box({ shape: 'flat', eaves: 2.7, parts: [{ id: 'c1', kind: 'canopy', side: 'south', depth: 1.5, height: 2.4 }] }))
    expect(drawn.roofs[0]!.parts.map((p) => p.id)).toEqual(['c1'])
    expect(counts(drawn).edge ?? 0).toBeGreaterThan(0)
    expect(counts(drawn).ridge ?? 0).toBe(0)
  })

  it('gives nothing on a plan with no walls', () => {
    const drawn = roofPlan(parseFloorPlan({ walls: [], rooms: [], openings: [] }))
    expect(drawn.roofs).toHaveLength(0)
    expect(drawn.bounds).toBeNull()
  })

  it("draws the top floor's roof edge dashed past its walls on that floor's plan", () => {
    const plan = box({ shape: 'hip', pitch: 35, eaves: 2.7, overhang: 0.6 })
    expect(floorAbove(planForFloor(plan, 'ground')).lines.length).toBeGreaterThan(0)
    // And its roof plan reaches as far: 8.3 by 6.3 to the walls' faces, 0.6 past them all round.
    const bounds = roofPlan(plan).bounds!
    expect(bounds.width).toBeCloseTo(9.5, 3)
    expect(bounds.height).toBeCloseTo(7.5, 3)
  })
})
