/**
 * ARE-132: the walk across the site along its paths, roads, streets, lanes and steps, from a
 * door's outside face to a site thing or another building's door.
 */
import { describe, expect, it } from 'vitest'
import type { SiteThing } from '../../types/floorplan'
import type { FloorPlan } from '../plan'
import { siteWalk, siteWays } from '../siteWalk'

const site = (...things: Partial<SiteThing>[]): Pick<FloorPlan, 'site'> => ({ site: { things } } as unknown as Pick<FloorPlan, 'site'>)
const path = (id: string, points: [number, number][], width = 2, kind: SiteThing['kind'] = 'path'): Partial<SiteThing> => ({ id, kind, points, width })
const at = (x: number, y: number) => ({ x, y })

describe('the site\'s walking ways', () => {
  it('are its paths, roads, streets, lanes and steps drawn by a line with a width, not its areas or fences', () => {
    const ways = siteWays(site(
      path('p1', [[0, 0], [10, 0]]),
      path('r1', [[0, 5], [10, 5]], 6, 'road'),
      path('s1', [[0, 9], [2, 9]], 1.2, 'steps'),
      { id: 'f1', kind: 'fence', points: [[0, 20], [10, 20]] },
      { id: 'pool', kind: 'pool', points: [[20, 0], [30, 0], [30, 5]] },
    ))
    expect(ways.map((w) => w.id)).toEqual(['p1', 'r1', 's1'])
    expect(ways[0]!.label).toBe('path')
  })
})

describe('a walk across the site', () => {
  it('steps from the door onto the nearest path, follows it round its bend and on to the thing', () => {
    // An L-shaped path; a door 1 m off its start; a pool 1 m beyond its end.
    const plan = site(path('p1', [[0, 0], [20, 0], [20, 20]]), { id: 'pool', kind: 'pool', points: [[19, 21], [21, 21], [21, 25], [19, 25]] })
    const walk = siteWalk(plan, [{ point: at(0, -1), before: 0 }], [{ shape: [at(19, 21), at(21, 21), at(21, 25), at(19, 25)], after: 0 }])!
    expect(walk.found).toBe(true)
    expect(walk.straight).toBe(false)
    expect(walk.ways).toEqual(['p1'])
    // 1 m onto the path, 20 m along, 20 m up, 1 m to the pool's edge.
    expect(walk.length).toBeCloseTo(42, 6)
    expect(walk.offWays).toBeCloseTo(2, 6)
    expect(walk.points[0]).toEqual(at(0, -1))
    expect(walk.points).toContainEqual(at(20, 0))
    expect(walk.points.at(-1)!.y).toBeCloseTo(21, 6)
  })

  it('changes ways where two paths cross and where one ends on another', () => {
    const plan = site(
      path('east-west', [[0, 0], [40, 0]]),
      path('north-south', [[20, -20], [20, 20]]),
      // Ends 0.5 m short of the north-south path's centre line, within half its width.
      path('spur', [[30, 10], [20.5, 10]], 1.5),
    )
    const walk = siteWalk(plan, [{ point: at(0, 0), before: 0 }], [{ shape: [at(30, 10)], after: 0 }])!
    expect(walk.ways).toEqual(['east-west', 'north-south', 'spur'])
    // 20 along, 10 up, 0.5 across the join, 9.5 along the spur.
    expect(walk.length).toBeCloseTo(40, 6)
    expect(walk.offWays).toBeCloseTo(0, 6)
  })

  it('weighs every start and end with what is walked inside, and takes the best', () => {
    const plan = site(path('p1', [[0, 0], [100, 0]]))
    const walk = siteWalk(
      plan,
      [{ point: at(0, 0), before: 30 }, { point: at(50, 0), before: 5 }],
      [{ shape: [at(100, 0)], after: 0 }, { shape: [at(10, 0)], after: 100 }],
    )!
    expect(walk.start).toBe(1)
    expect(walk.end).toBe(0)
    expect(walk.length).toBeCloseTo(50, 6)
  })

  it('goes straight across the ground when the site has no way, or the thing is nearer than any path', () => {
    const none = siteWalk(site(), [{ point: at(0, 0), before: 0 }], [{ shape: [at(3, 4)], after: 0 }])!
    expect(none).toMatchObject({ found: true, straight: true, ways: [] })
    expect(none.length).toBeCloseTo(5, 6)
    const near = siteWalk(site(path('p1', [[0, 50], [100, 50]])), [{ point: at(0, 0), before: 0 }], [{ shape: [at(6, 8)], after: 0 }])!
    expect(near.straight).toBe(true)
    expect(near.length).toBeCloseTo(10, 6)
  })

  it('says so when the paths by the start and by the end do not join', () => {
    const plan = site(path('a', [[0, 0], [10, 0]]), path('b', [[0, 100], [10, 100]]))
    const walk = siteWalk(plan, [{ point: at(0, -1), before: 0 }], [{ shape: [at(10, 101)], after: 0 }])!
    expect(walk.found).toBe(false)
    expect(walk.apart).toBeGreaterThan(100)
  })

  it('reaches an area where the path enters it', () => {
    const plan = site(path('p1', [[0, 0], [30, 0]]))
    const court = [at(20, -5), at(40, -5), at(40, 5), at(20, 5)]
    const walk = siteWalk(plan, [{ point: at(0, 0), before: 0 }], [{ shape: court, after: 0 }])!
    expect(walk.length).toBeCloseTo(20, 6)
  })

  it('leaves a path that runs alongside the place at the near end of the stretch, not the far one', () => {
    const plan = site(path('p1', [[0, 0], [100, 0]]))
    const pool = [at(20, 5), at(30, 5), at(30, 10), at(20, 10)]
    const walk = siteWalk(plan, [{ point: at(0, 0), before: 0 }], [{ shape: pool, after: 0 }])!
    expect(walk.length).toBeCloseTo(25, 6)
    expect(walk.points.at(-1)).toEqual(at(20, 5))
  })

  it('gives nothing to walk with no start or no end', () => {
    expect(siteWalk(site(), [], [{ shape: [at(0, 0)], after: 0 }])).toBeNull()
    expect(siteWalk(site(), [{ point: at(0, 0), before: 0 }], [])).toBeNull()
  })
})
