import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import type { Wall } from '../plan'
import { curveFault, curvePointAt, wallCurve } from '../arc'
import { arcThroughBulge, curveBulge, curveEndsAtRadius, curvePieces, rayMeetsWall } from '../curveEdits'

/** CMD-135: the arcs the curve edits write. */

const wallOf = (raw: Record<string, unknown>): Wall => parseFloorPlan({ version: '1', walls: [{ thickness: 0.2, height: 2.7, ...raw }] }).walls[0]!

describe('the arc through two ends with a bulge', () => {
  it('makes a half circle of a bulge half the distance between the ends, to the side asked', () => {
    const right = arcThroughBulge({ x: 0, y: 0 }, { x: 4, y: 0 }, 2, 'right')!
    expect(right.centre.x).toBeCloseTo(2, 9)
    expect(right.centre.y).toBeCloseTo(0, 9)
    expect(right.sweep).toBeCloseTo(180, 9)
    // Going east, the right is south: the curve's middle is at (2, -2).
    const wall = wallOf({ id: 'w', start: [0, 0], end: [4, 0], arc: { centre: [right.centre.x, right.centre.y], sweep: right.sweep } })
    const curve = wallCurve(wall)!
    const middle = curvePointAt(curve, curve.length / 2)
    expect(middle.x).toBeCloseTo(2, 9)
    expect(middle.y).toBeCloseTo(-2, 9)
    expect(curveFault(wall)).toBeNull()
    const left = arcThroughBulge({ x: 0, y: 0 }, { x: 4, y: 0 }, 2, 'left')!
    expect(left.sweep).toBeCloseTo(-180, 9)
  })

  it('makes a shallow curve whose middle stands the bulge off the line, and reads the bulge back', () => {
    const arc = arcThroughBulge({ x: 0, y: 0 }, { x: 10, y: 0 }, 1, 'left')!
    // radius (1 + 25) / 2 = 13, centre 12 below the chord's middle.
    expect(arc.centre.x).toBeCloseTo(5, 9)
    expect(arc.centre.y).toBeCloseTo(-12, 9)
    const wall = wallOf({ id: 'w', start: [0, 0], end: [10, 0], arc: { centre: [arc.centre.x, arc.centre.y], sweep: arc.sweep } })
    expect(curveFault(wall)).toBeNull()
    const curve = wallCurve(wall)!
    expect(curve.radius).toBeCloseTo(13, 9)
    expect(curvePointAt(curve, curve.length / 2).y).toBeCloseTo(1, 9)
    const back = curveBulge(wall)!
    expect(back.bulge).toBeCloseTo(1, 9)
    expect(back.side).toBe('left')
  })

  it('turns past a half circle for a bulge more than half the chord', () => {
    const arc = arcThroughBulge({ x: 0, y: 0 }, { x: 2, y: 0 }, 3, 'right')!
    expect(Math.abs(arc.sweep)).toBeGreaterThan(180)
    const wall = wallOf({ id: 'w', start: [0, 0], end: [2, 0], arc: { centre: [arc.centre.x, arc.centre.y], sweep: arc.sweep } })
    expect(curveFault(wall)).toBeNull()
    expect(curveBulge(wall)!.bulge).toBeCloseTo(3, 9)
  })

  it('has none for a bulge of nothing or ends that are one point', () => {
    expect(arcThroughBulge({ x: 0, y: 0 }, { x: 4, y: 0 }, 0, 'left')).toBeNull()
    expect(arcThroughBulge({ x: 1, y: 1 }, { x: 1, y: 1 }, 1, 'left')).toBeNull()
  })
})

describe('a curve moved round its centre and cut in pieces', () => {
  const quarter = wallOf({ id: 'q', start: [5, 0], end: [0, 5], arc: { centre: [0, 0], sweep: 90 } })

  it('moves its ends out along their radius', () => {
    const ends = curveEndsAtRadius(wallCurve(quarter)!, 7)
    expect(ends.start.x).toBeCloseTo(7, 9)
    expect(ends.start.y).toBeCloseTo(0, 9)
    expect(ends.end.x).toBeCloseTo(0, 9)
    expect(ends.end.y).toBeCloseTo(7, 9)
  })

  it('cuts an open curve into arcs that add up to it', () => {
    const curve = wallCurve(quarter)!
    const pieces = curvePieces(curve, [curve.length / 3, 0, curve.length])
    expect(pieces).toHaveLength(2)
    expect(pieces[0]!.arc.sweep + pieces[1]!.arc.sweep).toBeCloseTo(90, 9)
    expect(pieces[0]!.end.x).toBeCloseTo(pieces[1]!.start.x, 9)
    expect(pieces[1]!.end.y).toBeCloseTo(5, 9)
  })

  it('cuts a whole circle only at two places or more, round from the first', () => {
    const drum = wallOf({ id: 'd', start: [3, 0], end: [3, 0], arc: { centre: [0, 0], sweep: 360 } })
    const curve = wallCurve(drum)!
    expect(curvePieces(curve, [1])).toEqual([])
    const halves = curvePieces(curve, [curve.length * 0.75, curve.length * 0.25])
    expect(halves).toHaveLength(2)
    expect(halves[0]!.arc.sweep).toBeCloseTo(180, 9)
    expect(halves[0]!.start.y).toBeCloseTo(3, 9)
    expect(halves[1]!.end.y).toBeCloseTo(3, 9)
  })

  it('finds where a ray meets a straight wall and a curve, nearest first', () => {
    const inner = wallOf({ id: 'i', start: [3, 0], end: [0, 3], arc: { centre: [0, 0], sweep: 90 } })
    const s = Math.SQRT1_2
    const hits = rayMeetsWall({ x: 5 * s, y: 5 * s }, { x: -s, y: -s }, inner, 0.001, 0.01)
    expect(hits).toHaveLength(1)
    expect(hits[0]!.t).toBeCloseTo(2, 9)
    expect(hits[0]!.along).toBeCloseTo((3 * Math.PI) / 4, 9)
    const straight = wallOf({ id: 's', start: [0, 0], end: [5, 0] })
    expect(rayMeetsWall({ x: 2, y: 3 }, { x: 0, y: -1 }, straight, 0, 0)[0]!.along).toBeCloseTo(2, 9)
    expect(rayMeetsWall({ x: 6, y: 3 }, { x: 0, y: -1 }, straight, 0, 0.5)).toEqual([])
  })
})
