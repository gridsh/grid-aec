/**
 * VEW-113: one wall of a room seen square on from inside: the face, its openings, the items against
 * it, its finishes and its chains.
 */
import { describe, expect, it } from 'vitest'
import { parseFloorPlan } from '../../types/floorplan'
import { isInteriorRefusal, roomElevation, roomFaces, type InteriorElevation } from '../interiorElevation'

const wall = (id: string, start: number[], end: number[]) => ({ id, start, end, thickness: 0.2, height: 2.7 })

/**
 * A kitchen 4 m by 3 m on its walls' centre lines (3.8 × 2.8 inside), north the top of the
 * drawing: a window in the east wall, a door in the west, a run and a wall unit against the east
 * wall, a table in the middle, a splashback over the run.
 */
function kitchen(extra: Record<string, unknown> = {}) {
  return parseFloorPlan({
    walls: [wall('s', [0, 0], [4, 0]), wall('e', [4, 0], [4, 3]), wall('n', [4, 3], [0, 3]), wall('w', [0, 3], [0, 0])],
    rooms: [{ id: 'kitchen', name: 'Kitchen', boundary: ['s', 'e', 'n', 'w'], height: 2.5, finishes: { walls: 'White paint', bands: [{ finish: 'Tile', wall: 'e', from: 0.9, height: 0.6 }] } }],
    openings: [
      { id: 'w1', wall: 'e', type: 'window', offset: 1, width: 1.2, height: 1.1, sill: 1.0 },
      { id: 'd1', wall: 'w', type: 'door', offset: 1, width: 0.9, height: 2.1 },
    ],
    items: [
      // Its back on the east wall's face (x 3.9), facing west.
      { id: 'run', kind: 'kitchen-run', at: [3.6, 0.8], size: [1.2, 0.6], height: 0.9, turn: 90 },
      { id: 'unit', kind: 'storage', at: [3.725, 2.2], size: [0.8, 0.35], height: 0.7, elevation: 1.5, turn: 90 },
      { id: 'table', kind: 'table', at: [2, 1.5], size: [1.2, 0.8], height: 0.75 },
    ],
    ...extra,
  })
}

const face = (plan: ReturnType<typeof kitchen>, room: string, wall: string): InteriorElevation => {
  const found = roomElevation(plan, room, wall)
  if (isInteriorRefusal(found)) throw new Error(`refused: ${found.refused}`)
  return found
}

describe('an interior elevation (roomElevation)', () => {
  it('frames the east face from corner to corner and floor to ceiling, seen from inside', () => {
    const east = face(kitchen(), 'kitchen', 'east')
    expect(east.faces).toBe('east')
    expect(east.walls).toEqual(['e'])
    expect(east.width).toBeCloseTo(2.8, 9)
    expect(east.height).toBe(2.5)
    expect(east.heightStated).toBe(true)
    // Looking east, the left hand is the north end.
    expect(east.left.y).toBeCloseTo(2.9, 9)
    expect(east.right.y).toBeCloseTo(0.1, 9)
  })

  it('draws the window at its place, sill and head, and not the door in another wall', () => {
    const east = face(kitchen(), 'kitchen', 'east')
    expect(east.openings).toHaveLength(1)
    const w = east.openings[0]!
    expect(w).toMatchObject({ id: 'w1', type: 'window', wall: 'e', bottom: 1.0 })
    expect(w.top).toBeCloseTo(2.1, 9)
    // Along the wall from y 1 to 2.2; seen from inside, from the north end at y 2.9.
    expect(w.u0).toBeCloseTo(0.7, 9)
    expect(w.u1).toBeCloseTo(1.9, 9)
  })

  it('draws the items against the face and leaves the table in the middle off', () => {
    const east = face(kitchen(), 'kitchen', 'east')
    expect(east.items.map((i) => i.id).sort()).toEqual(['run', 'unit'])
    const unit = east.items.find((i) => i.id === 'unit')!
    expect(unit.bottom).toBeCloseTo(1.5, 9)
    expect(unit.top).toBeCloseTo(2.2, 9)
    expect(unit.words).toBe('storage unit')
    const run = east.items.find((i) => i.id === 'run')!
    expect(run.u0).toBeCloseTo(2.9 - 1.4, 9)
    expect(run.u1).toBeCloseTo(2.9 - 0.2, 9)
  })

  it('gives the room\'s finish and the splashback band over its height', () => {
    const east = face(kitchen(), 'kitchen', 'east')
    const own = east.finishes.find((f) => !f.band)!
    expect(own).toMatchObject({ finish: 'White paint', wall: 'e', bottom: 0, top: 2.5 })
    const band = east.finishes.find((f) => f.band)!
    expect(band.finish).toBe('Tile')
    expect(band.bottom).toBeCloseTo(0.9, 9)
    expect(band.top).toBeCloseTo(1.5, 9)
  })

  it('gives chains that add up to the width and the height, with the sill, head and band edges', () => {
    const east = face(kitchen(), 'kitchen', 'east')
    const sum = (kind: string) => east.chains.find((c) => c.kind === kind)!.dimensions.reduce((s, d) => s + d.value, 0)
    expect(sum('detail')).toBeCloseTo(2.5, 9)
    expect(sum('height')).toBeCloseTo(2.5, 9)
    expect(sum('openings')).toBeCloseTo(2.8, 9)
    expect(sum('width')).toBeCloseTo(2.8, 9)
    const ends = east.chains.find((c) => c.kind === 'detail')!.dimensions.flatMap((d) => d.ends.map((e) => e.kind))
    expect(ends).toEqual(expect.arrayContaining(['floor', 'band', 'sill', 'head', 'ceiling']))
  })

  it('finds the same face by its wall\'s id', () => {
    const byWall = face(kitchen(), 'kitchen', 'e')
    expect(byWall.width).toBeCloseTo(2.8, 9)
    expect(byWall.openings.map((o) => o.id)).toEqual(['w1'])
  })

  it('reads the compass by the north the plan states', () => {
    // North a quarter turn counter-clockwise: the drawing's +x side faces south.
    const turned = face(kitchen({ north: 90 }), 'kitchen', 'south')
    expect(turned.walls).toEqual(['e'])
  })

  it('takes the room\'s height from its storey when it states none', () => {
    const plan = kitchen()
    const unstated = parseFloorPlan({ ...plan, rooms: plan.rooms.map((r) => ({ ...r, height: undefined })) })
    const east = face(unstated, 'kitchen', 'east')
    expect(east.heightStated).toBe(false)
    expect(east.height).toBeCloseTo(2.7, 9)
  })

  it('refuses a way the room has no face and a wall that is not the room\'s, with the faces it has', () => {
    const none = roomElevation(kitchen(), 'kitchen', 'north-east')
    expect(isInteriorRefusal(none) && none.refused).toBe('no-face')
    expect(isInteriorRefusal(none) && none.faces.map((f) => f.faces)).toEqual(['north', 'east', 'south', 'west'])
    const other = roomElevation(kitchen(), 'kitchen', 'nowhere')
    expect(isInteriorRefusal(other) && other.refused).toBe('not-the-rooms')
  })
})

describe('a room\'s faces (roomFaces, SHT-72)', () => {
  it('lists each line of solid wall from north round clockwise, each by the wall under it', () => {
    expect(roomFaces(kitchen(), 'kitchen').map((f) => [f.faces, f.wall, Math.round(f.out.x) + 0, Math.round(f.out.y) + 0])).toEqual([
      ['north', 'n', 0, 1], ['east', 'e', 1, 0], ['south', 's', 0, -1], ['west', 'w', -1, 0],
    ])
  })

  it('leaves out a side on a virtual wall, and a room it cannot shape', () => {
    const open = kitchen({ walls: [wall('s', [0, 0], [4, 0]), wall('e', [4, 0], [4, 3]), { ...wall('n', [4, 3], [0, 3]), virtual: true }, wall('w', [0, 3], [0, 0])] })
    expect(roomFaces(open, 'kitchen').map((f) => f.faces)).toEqual(['east', 'south', 'west'])
    expect(roomFaces(kitchen(), 'nowhere')).toEqual([])
  })
})
