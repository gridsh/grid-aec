/**
 * VEW-119: a door or window set in the depth of its wall (`set`): the outside face found from the
 * rooms, the frame placed by each word and by a depth, and the 3D model, the plan symbol, the
 * detail, the facade and the check all reading the same place. A plan with no set is unchanged.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, safeParseFloorPlan, type FloorPlan } from '../../types/floorplan'
import { indexPlan } from '../plan'
import { openingOutside, openingReveals, openingSetAt, planOpeningSetAt } from '../openingSet'
import { openingParts } from '../openingParts'
import { buildScene } from '../scene3d'
import { buildFloorPlan } from '../floorplan'
import { openingSymbol } from '../openingSymbol'
import { openingDetail } from '../detail'
import { planFacade } from '../facade'
import { validatePlan } from '../validate'
import { limit } from '../tolerances'

const T = 0.5
const DEPTH = limit('frameDepth')

const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: T, height: 2.7, floor: 'ground' })

/** One room 10 m by 8 m in 0.5 m walls; its south wall `s` runs west to east, or east to west when `reversed`. */
function box(openings: readonly Record<string, unknown>[], reversed = false): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    walls: [reversed ? wall('s', [10, 0], [0, 0]) : wall('s', [0, 0], [10, 0]), wall('e', [10, 0], [10, 8]), wall('n', [10, 8], [0, 8]), wall('w', [0, 8], [0, 0])],
    rooms: [{ id: 'r', name: 'Living', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }],
    openings,
  })
}

const win = (set?: unknown, extra: Record<string, unknown> = {}) => ({ id: 'win', wall: 's', type: 'window', offset: 4, width: 1.2, sill: 0.9, height: 1.2, ...(set === undefined ? {} : { set }), ...extra })

/** The y range of a scene opening's parts: the south wall's axis is y = 0, its outside face y = -0.25. */
function yRange(plan: FloorPlan): [number, number] {
  const opening = buildScene(plan).openings.find((o) => o.id === 'win')!
  const ys = opening.parts.flatMap((p) => p.outline.map((v) => v.y))
  return [Math.min(...ys), Math.max(...ys)]
}

describe('a door or window set in its wall (VEW-119)', () => {
  it('keeps the set in the plan file, and refuses a word it does not know', () => {
    expect(box([win(0.35)]).openings[0]!.set).toBe(0.35)
    expect(box([win('inside')]).openings[0]!.set).toBe('inside')
    expect(safeParseFloorPlan({ ...box([]), openings: [win('sideways')] })).toBeNull()
  })

  it('finds the outside face from the rooms, whichever way the wall was drawn', () => {
    const plan = box([win(0.35)])
    expect(openingOutside(indexPlan(plan), plan.openings[0]!)).toBe('right')
    const turned = box([{ ...win(0.35), offset: 4.8 }], true)
    expect(openingOutside(indexPlan(turned), turned.openings[0]!)).toBe('left')
  })

  it('places the frame by each word and by a depth from the outside face', () => {
    const w = { thickness: T }
    const at = (set: unknown) => openingSetAt({ type: 'window', set: set as never }, w, 'right')!
    // Right face outside: the outside face is at -0.25 across, the inside at +0.25.
    expect(at('outside').centre - DEPTH / 2).toBeCloseTo(-T / 2, 9)
    expect(at('inside').centre + DEPTH / 2).toBeCloseTo(T / 2, 9)
    expect(at('middle').centre).toBeCloseTo(0, 9)
    expect(at(0.35).centre - DEPTH / 2).toBeCloseTo(-T / 2 + 0.35, 9)
    expect(at(0.35).tooDeep).toBe(false)
    // The other face outside mirrors it.
    expect(openingSetAt({ type: 'window', set: 0.35 }, w, 'left')!.centre).toBeCloseTo(-at(0.35).centre, 9)
    // No set, a doorless opening, a dividing line: nothing to place.
    expect(openingSetAt({ type: 'window' }, w, 'right')).toBeNull()
    expect(openingSetAt({ type: 'opening', set: 0.2 }, w, 'right')).toBeNull()
    expect(openingSetAt({ type: 'window', set: 0.2 }, { thickness: T, virtual: true }, 'right')).toBeNull()
  })

  it('reads a depth with no room for the frame as set inside, and the check says so', () => {
    const at = openingSetAt({ type: 'window', set: 0.6 }, { thickness: T }, 'right')!
    expect(at.tooDeep).toBe(true)
    expect(at.centre + DEPTH / 2).toBeCloseTo(T / 2, 9)
    const issues = validatePlan(box([win(0.6)])).issues.filter((i) => i.code === 'opening/set-too-deep')
    expect(issues).toHaveLength(1)
    expect(issues[0]!.severity).toBe('warning')
    expect(validatePlan(box([win(0.35)])).issues.some((i) => i.code === 'opening/set-too-deep')).toBe(false)
  })

  it('splits the reveals either side of the frame', () => {
    const r = openingReveals({ type: 'window', set: 0.35 }, { thickness: T }, 'right')
    expect(r.outside).toBeCloseTo(0.35, 9)
    expect(r.inside).toBeCloseTo(T - DEPTH - 0.35, 9)
    const plain = openingReveals({ type: 'window' }, { thickness: T }, 'right')
    expect(plain.outside).toBeCloseTo((T - DEPTH) / 2, 9)
    expect(openingReveals({ type: 'door' }, { thickness: T }, 'right')).toEqual({ outside: 0, inside: 0 })
  })

  it('moves the 3D frame, sashes and glass to the set, and leaves an unset window in the middle', () => {
    const [lo, hi] = yRange(box([win(0.35)]))
    expect(lo).toBeCloseTo(-T / 2 + 0.35, 6)
    expect(hi).toBeCloseTo(-T / 2 + 0.35 + DEPTH, 6)
    const [plo, phi] = yRange(box([win()]))
    expect(plo).toBeCloseTo(-DEPTH / 2, 6)
    expect(phi).toBeCloseTo(DEPTH / 2, 6)
  })

  it('hangs a set door\'s frame at the set and its leaf on the face of the frame it opens toward', () => {
    const plan = box([{ id: 'win', wall: 's', type: 'door', offset: 4, width: 0.9, height: 2.1, hinge: 'start', swing: 'left', set: 'outside' }])
    const opening = plan.openings[0]!
    const setAt = planOpeningSetAt(plan, opening, plan.walls[0]!)!
    const parts = openingParts(opening, plan.walls[0]!, setAt)
    const frameHi = setAt.centre + setAt.depth / 2
    for (const p of parts) {
      expect(p.across[0]).toBeGreaterThanOrEqual(-T / 2 - 1e-9)
      expect(p.across[1]).toBeLessThanOrEqual(frameHi + 1e-9)
    }
    expect(parts.find((p) => p.part === 'leaf')!.across[1]).toBeCloseTo(frameHi, 9)
  })

  it('draws the glass at the set in plan and in detail', () => {
    const drawn = buildFloorPlan(box([win(0.35)])).openings.find((o) => o.id === 'win')!
    const centre = -T / 2 + 0.35 + DEPTH / 2
    expect(drawn.setAt).toBeCloseTo(centre, 9)
    const glass = openingSymbol(drawn)!.pieces.filter((p) => p.shape === 'line' && p.part === 'glass')
    expect(glass).toHaveLength(1)
    const g = glass[0]!
    if (g.shape !== 'line') throw new Error('not a line')
    expect(g.from.y).toBeCloseTo(centre, 9)
    const detail = openingDetail(drawn)
    const ys = detail.frames.flatMap((f) => f.map((v) => v.y))
    expect(Math.min(...ys)).toBeCloseTo(centre - DEPTH / 2, 9)
    expect(Math.max(...ys)).toBeCloseTo(centre + DEPTH / 2, 9)
    // Unset, as before: no key, and the glass on the axis.
    const plain = buildFloorPlan(box([win()])).openings.find((o) => o.id === 'win')!
    expect(plain.setAt).toBeUndefined()
  })

  it('shows the facade a reveal as deep as the frame is from the face seen', () => {
    const seen = (plan: FloorPlan, side: 'south' | 'north') => planFacade(plan, side).faces.flatMap((f) => f.openings).find((o) => o.id === 'win')
    expect(seen(box([win(0.35)]), 'south')!.reveal).toBeCloseTo(0.35, 6)
    expect(seen(box([win()]), 'south')!.reveal).toBeCloseTo(T, 6)
  })
})
