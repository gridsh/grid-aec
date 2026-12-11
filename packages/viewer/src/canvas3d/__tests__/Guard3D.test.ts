/**
 * MOD-3: the 3D view draws a glass wall as thin panes and a railing as its guard, from what the
 * core gives, and rebuilds a floor's scene when a guard's own height changes.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { buildScene, floorGuardKey, limit, planForFloor } from '@ongrid/floorplan/geometry'
import { createSceneMemo } from '../building'
import { glassWallGeometries } from '../Guard3D'

const wall = (id: string, start: [number, number], end: [number, number], extra: Record<string, unknown> = {}) => ({ id, start, end, thickness: 0.3, height: 3, floor: 'ground', ...extra })

function shop(railingHeight = 1.1): FloorPlan {
  return parseFloorPlan({
    version: '1',
    floors: [{ id: 'ground', name: 'Ground floor', level: 0 }],
    types: { walls: [{ id: 'glass', name: 'Curtain wall', glazed: true }] },
    walls: [
      wall('s', [0, 0], [8, 0], { wallType: 'glass' }),
      wall('e', [8, 0], [8, 5]),
      wall('n', [8, 5], [0, 5]),
      wall('w', [0, 5], [0, 0]),
      wall('rail', [2, 3], [6, 3], { railing: true, thickness: 0.05, height: railingHeight })
    ],
    rooms: [{ id: 'r', name: 'Shop', boundary: ['s', 'e', 'n', 'w'], floor: 'ground' }]
  })
}

describe('the 3D view of a glass wall', () => {
  it('has panes as thin as the glass and a frame of mullions and transoms', () => {
    const glass = buildScene(shop()).glassWalls![0]!
    const { frame, panes } = glassWallGeometries(glass)
    expect(frame.length).toBe(2)
    expect(panes.length).toBe(1)
    panes[0]!.computeBoundingBox()
    const box = panes[0]!.boundingBox!
    // Three's frame: the plan's y runs along z, so a wall along x is as deep as its glass in z.
    expect(box.max.z - box.min.z).toBeLessThanOrEqual(limit('glassThickness') + 1e-6)
  })
})

describe('a floor\'s scene in the view', () => {
  it('holds a guard for a railing, and no wall for it', () => {
    const scene = createSceneMemo()(shop())
    expect(scene.guards?.map((g) => g.id)).toEqual(['rail'])
    expect(scene.walls.map((w) => w.id)).not.toContain('rail')
  })

  it('is built again when the railing is raised', () => {
    const memo = createSceneMemo()
    const low = memo(shop(1.1))
    expect(memo(shop(1.1))).toBe(low)
    const high = memo(shop(1.3))
    expect(high).not.toBe(low)
    expect(high.guards![0]!.height).toBeCloseTo(1.3, 9)
  })
})

describe('a floor\'s scene when a grid\'s beam is edited', () => {
  const withBeam = (depth: number): FloorPlan => ({ ...shop(), grids: [{ id: 'g', origin: [0, 0], x: { spacing: [4, 4], beam: { depth } }, y: { spacing: [5] } }] }) as FloorPlan

  it('is built again, and draws the beam at its new depth', () => {
    const memo = createSceneMemo()
    const shallow = memo(withBeam(0.3))
    expect(memo(withBeam(0.3))).toBe(shallow)
    const deep = memo(withBeam(0.6))
    expect(deep).not.toBe(shallow)
    expect(deep.fittings?.length).toBeGreaterThan(0)
  })
})

/** A tall building: `count` storeys of 8 x 5 m, a railing across each when `railed`, the storey `tall` 1 m higher. */
function tower(count: number, railed: boolean, tall = -1): FloorPlan {
  const floors = Array.from({ length: count }, (_, i) => ({ id: `f${i}`, name: `Floor ${i}`, level: i }))
  const walls = floors.flatMap((f, i) => {
    const height = i === tall ? 4 : 3
    const w = (id: string, a: [number, number], b: [number, number], extra: Record<string, unknown> = {}) => ({ id: `${f.id}-${id}`, start: a, end: b, thickness: 0.3, height, floor: f.id, ...extra })
    return [
      w('s', [0, 0], [8, 0]),
      w('e', [8, 0], [8, 5]),
      w('n', [8, 5], [0, 5]),
      w('w', [0, 5], [0, 0]),
      ...(railed ? [w('rail', [2, 3], [6, 3], { railing: true, thickness: 0.05, height: 1.1 })] : [])
    ]
  })
  const rooms = floors.map((f) => ({ id: `${f.id}-r`, name: 'Room', boundary: ['s', 'e', 'n', 'w'].map((id) => `${f.id}-${id}`), floor: f.id }))
  return parseFloorPlan({ version: '1', floors, walls, rooms })
}

describe('the guards of a floor in a tall building', () => {
  const now = (): number => performance.now()

  it('are worked out for no floor of a plan that can have none', () => {
    const plan = tower(50, false)
    const slices = plan.floors!.map((f) => planForFloor(plan, f.id))
    const start = now()
    for (const slice of slices) expect(floorGuardKey(slice)).toEqual([])
    // Working them out for each of 50 floors took seconds in a tall plan; looking is a few milliseconds.
    expect(now() - start).toBeLessThan(60)
  })

  it('are worked out once for all the floors of a plan that has some, not again for each', () => {
    const plan = tower(50, true)
    const slices = plan.floors!.map((f) => planForFloor(plan, f.id))
    const first = now()
    expect(floorGuardKey(slices[0]!).length).toBe(1)
    const one = now() - first
    const rest = now()
    for (const slice of slices.slice(1)) expect(floorGuardKey(slice).length).toBe(1)
    // The other 49 cost no more than a few times the first, which did the work.
    expect(now() - rest).toBeLessThan(Math.max(one * 3, 20))
  })

  it('leave a floor\'s scene as it was when a floor below it grows taller', () => {
    const before = tower(8, true)
    const after = tower(8, true, 1)
    const memos = before.floors!.map(() => createSceneMemo())
    const built = before.floors!.map((f, i) => memos[i]!(planForFloor(before, f.id)))
    const again = after.floors!.map((f, i) => memos[i]!(planForFloor(after, f.id)))
    // The floor that grew is built again; every other one, above and below, is the scene it was.
    expect(again[1]).not.toBe(built[1])
    for (const i of [0, 2, 3, 4, 5, 6, 7]) expect(again[i], `floor ${i}`).toBe(built[i])
  })
})
