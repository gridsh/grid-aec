import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { FloorPlan } from '../plan'
import { indexPlan } from '../plan'
import { buildFloorPlan } from '../floorplan'
import { planFloors, planForFloor } from '../floors'
import { buildScene } from '../scene3d'
import { roomArea } from '../room'
import { wallExposure } from '../exposure'
import { openingSpan, wallPolygon } from '../wall'
import { validatePlan } from '../validate'
import { parseFloorPlan } from '../../types/floorplan'
import { insideArea, outline, type Point } from '../../test-support/outline'

/**
 * The five conventions the team closed, one test each. If someone changes one
 * by accident, it shows up here and not in the render — which matters, because
 * none of these mistakes make anything fail. They just draw the wrong house.
 */

const plan: FloorPlan = JSON.parse(
  readFileSync(resolve(__dirname, '../../../fixtures/floor-plan.json'), 'utf8')
)
const index = indexPlan(plan)

describe('C1 · walls are drawn about their center axis', () => {
  it('splits the thickness evenly on both sides', () => {
    // w3 has its axis at y = 5 and is 0.25 thick.
    const ys = wallPolygon(index.wallsById.get('w3')!).map((p) => p.y)
    expect(Math.min(...ys)).toBeCloseTo(4.875)
    expect(Math.max(...ys)).toBeCloseTo(5.125)
  })
})

describe('C2 · offset is the near edge of the opening', () => {
  it('the opening runs from offset to offset + width', () => {
    const o2 = plan.openings.find((o) => o.id === 'o2')!
    const span = openingSpan(o2)
    expect(span.from).toBeCloseTo(o2.offset)
    expect(span.to).toBeCloseTo(o2.offset + o2.width)
  })

  it('validation requires it to fit along the wall', () => {
    const broken: FloorPlan = JSON.parse(JSON.stringify(plan))
    broken.openings.find((o) => o.id === 'o2')!.offset = 7.5
    expect(validatePlan(broken).issues.map((i) => i.code)).toContain('opening/out-of-wall')
  })
})

describe('C3 · room area is measured on the inner faces', () => {
  it('uses usable area, not the wall axes', () => {
    const dining = plan.rooms.find((r) => r.id === 'r1')!
    // 4.80 × 2.375 between faces. Measured on the axes it would be 5 × 2.5 =
    // 12.5, which includes half a wall on each side.
    expect(roomArea(dining, index)).toBeCloseTo(11.4, 2)
    expect(roomArea(dining, index)).toBeLessThan(12.5)
  })

  it('returns vertices counter-clockwise', () => {
    for (const room of buildFloorPlan(plan).rooms) {
      let signed = 0
      const polygon = room.polygon
      for (let i = 0; i < polygon.length; i++) {
        const a = polygon[i]!
        const b = polygon[(i + 1) % polygon.length]!
        signed += a.x * b.y - b.x * a.y
      }
      expect(signed).toBeGreaterThan(0)
    }
  })
})

describe('C4 · the origin is where the 3D rises from', () => {
  it('the sample plan is anchored at the origin', () => {
    expect(validatePlan(plan, index).issues).toEqual([])
    expect(buildScene(plan).bounds.min).toEqual({ x: 0, y: 0 })
  })

  it('every wall starts at floor level', () => {
    for (const wall of buildScene(plan).walls) {
      expect(wall.basis.origin.z).toBe(0)
      expect(wall.elevation.outline.some((p) => p.y === 0)).toBe(true)
    }
  })

  it('warns when the plan drifts far from the origin, without refusing to draw', () => {
    const far: FloorPlan = JSON.parse(JSON.stringify(plan))
    for (const wall of far.walls) {
      wall.start = [wall.start[0] + 3000, wall.start[1]]
      wall.end = [wall.end[0] + 3000, wall.end[1]]
    }

    const warning = validatePlan(far).issues.find((i) => i.code === 'plan/far-from-origin')!
    expect(warning.severity).toBe('warning')
    expect(warning.message).toMatch(/^The plan reaches \d+ m from the origin, and lies further from it than its own \d+ m across\./)
    expect(buildScene(far).walls).toHaveLength(5)
  })

  it('asks nothing of a plan that reaches far because it is large, drawn from the origin (ARE-129)', () => {
    // A kilometre-long building from (0, 0): as far from the origin as it is long.
    const long: FloorPlan = JSON.parse(JSON.stringify(plan))
    for (const wall of long.walls) {
      wall.start = [wall.start[0] * 200, wall.start[1]]
      wall.end = [wall.end[0] * 200, wall.end[1]]
    }
    expect(Math.max(...long.walls.flatMap((w) => [w.start[0], w.end[0]]))).toBeGreaterThan(500)
    expect(validatePlan(long).issues.map((i) => i.code)).not.toContain('plan/far-from-origin')
  })
})

describe('wall kind is not inferred from thickness', () => {
  it('derives it from having rooms on both sides of the axis', () => {
    const exposure = Object.fromEntries(
      plan.walls.filter((w) => !w.virtual).map((w) => [w.id, wallExposure(index, w.id)])
    )

    expect(exposure).toEqual({
      w1: 'exterior',
      w2: 'exterior',
      w3: 'exterior',
      w4: 'exterior',
      w5: 'interior'
    })
  })

  it('a perimeter wall bordering two rooms is still exterior', () => {
    // w1 names both the dining room and the bedroom in their boundaries, but
    // both fall on the same side — the street is on the other. Counting rooms
    // would call it interior, and that would be wrong.
    expect(index.roomsByWall.get('w1')).toHaveLength(2)
    expect(wallExposure(index, 'w1')).toBe('exterior')
  })

  it('does not get confused by thickness', () => {
    const swapped: FloorPlan = JSON.parse(JSON.stringify(plan))
    swapped.walls.find((w) => w.id === 'w5')!.thickness = 0.4
    swapped.walls.find((w) => w.id === 'w2')!.thickness = 0.1
    const other = indexPlan(swapped)

    expect(wallExposure(other, 'w5')).toBe('interior')
    expect(wallExposure(other, 'w2')).toBe('exterior')
  })
})

describe('C5 · every floor rises from z = 0', () => {
  /** The sample house, with a second storey standing on the same footprint. */
  function stacked(): FloorPlan {
    const copy: FloorPlan = JSON.parse(JSON.stringify(plan))
    return {
      ...copy,
      floors: [
        { id: 'ground', name: 'Ground floor', level: 0 },
        { id: 'first', name: 'First floor', level: 1 }
      ],
      walls: [
        ...copy.walls.map((wall) => ({ ...wall, floor: 'ground' })),
        ...copy.walls
          .filter((wall) => !wall.virtual)
          .map((wall) => ({ ...wall, id: `up-${wall.id}`, floor: 'first' }))
      ],
      rooms: copy.rooms.map((room) => ({ ...room, floor: 'ground' }))
    }
  }

  const zRange = (floorId: string): { low: number; high: number } => {
    const scene = buildScene(planForFloor(stacked(), floorId))
    const vs = scene.walls.flatMap((wall) => wall.elevation.outline.map((p) => p.y))
    return { low: Math.min(...vs), high: Math.max(...vs) }
  }

  it('anchors every wall of every floor at floor level', () => {
    for (const floor of planFloors(stacked())) {
      const scene = buildScene(planForFloor(stacked(), floor.id))
      expect(scene.walls.length).toBeGreaterThan(0)

      for (const wall of scene.walls) {
        expect(wall.basis.origin.z).toBe(0)
        expect(wall.elevation.outline.some((p) => p.y === 0)).toBe(true)
      }
    }
  })

  it('gives both floors the same vertical range — storeys are not stacked', () => {
    // If this ever fails, stacking has leaked into the geometry: the one-floor-
    // at-a-time decision is gone and C4's z = 0 anchor no longer holds.
    expect(zRange('first')).toEqual(zRange('ground'))
  })

  it('keeps both floors on the same origin and footprint', () => {
    const ground = buildScene(planForFloor(stacked(), 'ground'))
    const first = buildScene(planForFloor(stacked(), 'first'))

    // Same coordinates, so the upper storey lines up over the lower one rather
    // than being shifted aside to separate them.
    expect(first.bounds.min).toEqual(ground.bounds.min)
  })

  it('leaves the single-floor sample plan reading as one ground floor', () => {
    expect(planFloors(plan).map((f) => f.id)).toEqual(['ground'])
    expect(buildFloorPlan(planForFloor(plan, 'ground')).walls).toHaveLength(
      buildFloorPlan(plan).walls.length
    )
  })
})

/**
 * Known failures from the lab (entry Z-4). They ran as expected failures until ARE-1 chose
 * each wall's face from the outline, and pass now. Three passed before ARE-1 as well and were
 * never expected failures: the control rectangle and the two AR-14 cases on the deep L, whose
 * wrong figure did not change with the turn. The hand-worked table in room-areas.test.ts
 * holds more cases of the same faults.
 */
describe('C3 · inside corners and dividing lines (lab failures fixed by ARE-1)', () => {
  const planOf = (raw: unknown): FloorPlan => parseFloorPlan(raw)
  const areaOf = (p: FloorPlan, id = 'r1') => roomArea(p.rooms.find((r) => r.id === id)!, indexPlan(p))
  const L_DEEP: Point[] = [[0, 0], [6, 0], [6, 2], [2, 2], [2, 6], [0, 6]] // 6 x 6 less a 4 x 4 piece
  const L_ROUND: Point[] = [[0, 0], [6, 0], [6, 3], [3, 3], [3, 6], [0, 6]] // 6 x 6 less a 3 x 3 piece
  const L_GLTF: Point[] = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]] // the L in gltf.test.ts

  // Lab AR-1: read 19.20 m² against 17.64 before ARE-1.
  it('AR-1 an L room with a deep cut measures between its inner faces', () => {
    const { walls, room } = outline(L_DEEP)
    expect(areaOf(planOf({ walls, rooms: [room] }))).toBeCloseTo(insideArea(L_DEEP), 4)
  })

  // Lab AR-1: read 11.20 m² against 10.44 before ARE-1.
  it('AR-1 the L room already used in gltf.test.ts measures between its inner faces', () => {
    const { walls, room } = outline(L_GLTF)
    expect(areaOf(planOf({ walls, rooms: [room] }))).toBeCloseTo(insideArea(L_GLTF), 4)
  })

  // Lab Z-4's control: passed before any fix. Only the rooms with an inside corner read wrong.
  it('control: a rectangle measures between its inner faces', () => {
    const RECT: Point[] = [[0, 0], [5, 0], [5, 4], [0, 4]]
    const { walls, room } = outline(RECT)
    expect(areaOf(planOf({ walls, rooms: [room] }))).toBeCloseTo(insideArea(RECT), 6)
  })

  // Lab AR-14: passed before ARE-1 too, because this L's proportions read the same wrong
  // figure (19.20 m²) at every turn. It now reads the right one at every turn.
  it('AR-14 the L room measures the same turned by 1, 45 and 180 degrees', () => {
    const at = (deg: number) => {
      const { walls, room } = outline(L_DEEP, { rotate: deg })
      return areaOf(planOf({ walls, rooms: [room] }))
    }
    const base = at(0)
    for (const deg of [1, 45, 180]) expect(at(deg), `${deg}°`).toBeCloseTo(base, 4)
  })

  // Lab AR-14: passed before ARE-1 too, for the same reason.
  it('AR-14 the L room measures the same with two walls drawn from their other end', () => {
    const a = outline(L_DEEP)
    const b = outline(L_DEEP, { reverse: [2, 3] })
    expect(areaOf(planOf({ walls: b.walls, rooms: [b.room] }))).toBeCloseTo(areaOf(planOf({ walls: a.walls, rooms: [a.room] })), 4)
  })

  // Lab AR-14: read 25.80, 25.24, 24.64 and 25.24 m² at 0, 1, 45 and 180 degrees before ARE-1.
  it('AR-14 the 6 x 6 L with a 3 x 3 cut measures 24.64 m² turned by 0, 1, 45 and 180 degrees', () => {
    const at = (deg: number) => {
      const { walls, room } = outline(L_ROUND, { rotate: deg })
      return areaOf(planOf({ walls, rooms: [room] }))
    }
    expect([0, 1, 45, 180].map((d) => at(d).toFixed(2))).toEqual(['24.64', '24.64', '24.64', '24.64'])
  })

  // Lab AR-2: through the schema the dividing line gets 0.2 m, and the halves added up to
  // 17.48 m² against 18.24 before ARE-1. A virtual wall now has no width.
  it('AR-2 a virtual dividing line takes no floor away', () => {
    const { walls, room } = outline([[0, 0], [5, 0], [5, 4], [0, 4]])
    const whole = areaOf(planOf({ walls, rooms: [room] }))
    const divider = { id: 'v', start: [2.5, 0], end: [2.5, 4], virtual: true, height: 2.7 }
    const plan = planOf({
      walls: [...walls, divider],
      rooms: [
        { id: 'a', name: 'A', boundary: ['w1', 'v', 'w3', 'w4'] },
        { id: 'b', name: 'B', boundary: ['w1', 'w2', 'w3', 'v'] }
      ]
    })
    expect(validatePlan(plan).issues).toEqual([])
    expect(areaOf(plan, 'a') + areaOf(plan, 'b')).toBeCloseTo(whole, 4)
  })
})
