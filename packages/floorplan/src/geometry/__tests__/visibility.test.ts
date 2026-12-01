/**
 * ARE-121: what a place sees across the rooms of its floor. Two rooms side by side, 4 × 4 m each,
 * a wall between them at x = 4; what stands in that wall decides what the left room sees of the
 * right one.
 */
import { describe, expect, it } from 'vitest'
import type { Polygon } from 'polygon-clipping'
import type { FloorPlan, Opening } from '../plan'
import { door, exterior, room, wall, window_ } from '../../test-support/plans'
import { firstBlocker, polygonOf, seenFloor, seenPart, sightAcross, sightBlockers, sourcePoints } from '../visibility'
import { polygonArea } from '../polygons'

function twoRooms(extra: { openings?: Opening[]; mid?: Partial<FloorPlan['walls'][number]>; plan?: Partial<FloorPlan> } = {}): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [
      exterior('s', [0, 0], [8, 0]),
      exterior('e', [8, 0], [8, 4]),
      exterior('n', [8, 4], [0, 4]),
      exterior('w', [0, 4], [0, 0]),
      wall('mid', [4, 0], [4, 4], extra.mid ?? {}),
    ],
    rooms: [room('left', 'Left', ['s', 'mid', 'n', 'w']), room('right', 'Right', ['s', 'e', 'n', 'mid'])],
    openings: extra.openings ?? [],
    ...(extra.plan ?? {}),
  }
}

/** The right room's floor inside its walls. */
const RIGHT: Polygon = [[[4.05, 0.1], [7.9, 0.1], [7.9, 3.9], [4.05, 3.9]]]
const LEFT: Polygon = [[[0.1, 0.1], [3.95, 0.1], [3.95, 3.9], [0.1, 3.9]]]
const EYE = { x: 2, y: 2 }
const box = (x0: number, y0: number, x1: number, y1: number): Polygon => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]

const share = (plan: FloorPlan, target: Polygon = RIGHT, from = EYE): number => seenPart(from, target, sightBlockers(plan, 'ground')).share

describe('what stops sight (ARE-121)', () => {
  it('a solid wall hides the room behind it and is named as what blocks the line', () => {
    const plan = twoRooms()
    expect(share(plan)).toBe(0)
    expect(firstBlocker(EYE, { x: 6, y: 2 }, sightBlockers(plan, 'ground'))?.blocker).toMatchObject({ id: 'mid', kind: 'wall' })
    const found = sightAcross(plan, 'ground', { kind: 'point', at: EYE }, [{ id: 'right', outline: RIGHT }])
    expect(found.targets[0]).toMatchObject({ share: 0, full: { share: 0, at: null } })
    expect(found.targets[0]!.blockedBy.map((b) => b.id)).toEqual(['mid'])
  })

  it('a doorless opening and a window let sight through, by what their hole shows', () => {
    const hole: Opening = { id: 'gap', wall: 'mid', type: 'opening', offset: 1.5, width: 1, sill: 0, height: 2.1 }
    const through = share(twoRooms({ openings: [hole] }))
    expect(through).toBeGreaterThan(0.2)
    expect(through).toBeLessThan(1)
    expect(share(twoRooms({ openings: [window_('glass', 'mid', 1.5, 1)] }))).toBeCloseTo(through, 6)
  })

  it('a door blocks until its type says it is glazed; a window its type says is not glazed blocks', () => {
    const shut = twoRooms({ openings: [door('d1', 'mid', 1.5, 1)] })
    expect(share(shut)).toBe(0)
    expect(firstBlocker(EYE, { x: 6, y: 2 }, sightBlockers(shut, 'ground'))?.blocker).toMatchObject({ id: 'd1', kind: 'door' })
    const glazed = twoRooms({ openings: [{ ...door('d1', 'mid', 1.5, 1), doorType: 'vision' }], plan: { types: { doors: [{ id: 'vision', name: 'Vision door', glazed: true }] } } })
    expect(share(glazed)).toBeGreaterThan(0.2)
    const blind = twoRooms({ openings: [{ ...window_('w1', 'mid', 1.5, 1), windowType: 'frosted' }], plan: { types: { windows: [{ id: 'frosted', name: 'Solid panel', glazed: false }] } } })
    expect(share(blind)).toBe(0)
  })

  it('a glazed wall and a dividing line stop nothing', () => {
    expect(share(twoRooms({ mid: { virtual: true } }))).toBe(1)
    expect(share(twoRooms({ mid: { wallType: 'screen' }, plan: { types: { walls: [{ id: 'screen', name: 'Glazed screen', glazed: true }] } } }))).toBe(1)
  })

  it('a column hides the part of the room behind it', () => {
    const plan = twoRooms({ plan: { columns: [{ id: 'c1', shape: 'square', width: 0.4, at: [2, 2] }] } })
    const behind = box(2.9, 1.9, 3.1, 2.1)
    expect(share(plan, behind, { x: 1, y: 2 })).toBe(0)
    expect(firstBlocker({ x: 1, y: 2 }, { x: 3, y: 2 }, sightBlockers(plan, 'ground'))?.blocker).toMatchObject({ id: 'c1', kind: 'column' })
    const room = share(plan, LEFT, { x: 1, y: 2 })
    expect(room).toBeGreaterThan(0.8)
    expect(room).toBeLessThan(1)
  })
})

describe('a place looked from (ARE-121)', () => {
  const plan = twoRooms({ openings: [{ id: 'gap', wall: 'mid', type: 'opening', offset: 1.5, width: 1, sill: 0, height: 2.1 }] })
  const bed = box(5.5, 1.8, 6.5, 2.2)

  it('looks from a grid of points over an area, wider apart when it is large', () => {
    const small = sourcePoints({ kind: 'area', outline: LEFT })
    expect(small.step).toBe(0.5)
    expect(small.points.length).toBeLessThanOrEqual(64)
    const large = sourcePoints({ kind: 'area', outline: box(0, 0, 40, 40) })
    expect(large.points.length).toBeLessThanOrEqual(64)
    expect(large.step).toBeGreaterThan(4)
  })

  it('finds where in the area a target is fully seen from, and what hides it elsewhere', () => {
    const found = sightAcross(plan, 'ground', { kind: 'area', outline: LEFT }, [{ id: 'bed', outline: bed }, { id: 'right', outline: RIGHT }])
    const seenBed = found.targets[0]!
    expect(seenBed.share).toBe(1)
    expect(seenBed.best.share).toBe(1)
    expect(seenBed.full.share).toBeGreaterThan(0)
    expect(seenBed.full.share).toBeLessThan(1)
    expect(seenBed.full.at).not.toBeNull()
    const right = found.targets[1]!
    expect(right.share).toBeGreaterThan(right.best.share - 1e-9)
    expect(right.best.share).toBeLessThan(1)
    expect(right.full.share).toBe(0)
    expect(right.blockedBy[0]).toMatchObject({ id: 'mid', kind: 'wall' })
    expect(right.blockedBy[0]!.hides).toBeGreaterThan(0)
  })

  it('sweeps the floor seen from a point: its own room and the part of the next seen through the hole', () => {
    const floor = [LEFT, RIGHT]
    const seen = seenFloor(plan, 'ground', [EYE], floor)
    const area = seen.reduce((sum, p) => sum + polygonArea(p), 0)
    const left = polygonArea(LEFT)
    expect(area).toBeGreaterThan(left - 0.01)
    expect(area).toBeLessThan(left + polygonArea(RIGHT))
    expect(area - left).toBeCloseTo(share(plan) * polygonArea(RIGHT), 1)
  })

  it('reads a room with a hole as a polygon of rings', () => {
    expect(polygonOf([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }])).toEqual([[[0, 0], [1, 0], [1, 1]]])
  })
})
