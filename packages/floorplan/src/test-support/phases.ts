/**
 * CNT-10: the plan that stands in for the lab's EL-10 case, in Grid's own words: a flat whose
 * kitchen and dining room are knocked into one, whose living room gets a new partition for a
 * study, whose bathroom door is widened (the old opening demolished, a new one in its place) and
 * whose south window is blocked up for a new one along the wall. `fixtures/refurbishment.json`.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseFloorPlan, type FloorPlan } from '../types/floorplan'

export const REFURBISHMENT = resolve(__dirname, '../../fixtures/refurbishment.json')

/** The refurbishment as its file holds it. */
export function refurbishmentRaw(): Record<string, unknown> {
  return JSON.parse(readFileSync(REFURBISHMENT, 'utf8')) as Record<string, unknown>
}

/** The refurbishment, read. */
export function refurbishment(): FloorPlan {
  return parseFloorPlan(refurbishmentRaw())
}

/** VEW-104: the refurbishment with a shed in the garden, taken down in the work. */
export function withShed(): FloorPlan {
  const raw = refurbishmentRaw() as { walls: unknown[]; rooms: unknown[] }
  const wall = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.1, height: 2.2, kind: 'exterior', phase: 'demolished' })
  return parseFloorPlan({
    ...raw,
    walls: [...raw.walls, wall('h1', [14, 0], [17, 0]), wall('h2', [17, 0], [17, 3]), wall('h3', [17, 3], [14, 3]), wall('h4', [14, 3], [14, 0])],
    rooms: [...raw.rooms, { id: 'shed', name: 'Shed', boundary: ['h1', 'h2', 'h3', 'h4'], phase: 'demolished' }]
  })
}

/**
 * SHT-91: a flat's back room made into a bedroom. The partition `p` across the west half is taken
 * down, the wall `b` between the bedroom and the bathroom stays, and a storage wall `store` is built
 * off the north wall:
 *
 *   y 6 +--n--+-------+-------+
 *       |    store    |       |
 *       |     |  bed  b  bath e
 *   y 3 +-----p-------+       |
 *       |   (front)   |       |
 *   y 0 +------s------+-------+
 *       x 0   2       4       8
 *
 * The doors are `d1` in the south wall and `d2` in `b`; `openings` gives others in their place.
 */
export function bedroomRenovation(openings?: readonly unknown[]): FloorPlan {
  const outer = (id: string, start: [number, number], end: [number, number]) => ({ id, start, end, thickness: 0.3, height: 2.7, kind: 'exterior', phase: 'existing' })
  const inner = (id: string, start: [number, number], end: [number, number], phase: string) => ({ id, start, end, thickness: 0.1, height: 2.7, kind: 'interior', phase })
  const doors = [
    { id: 'd1', wall: 's', type: 'door', offset: 1, width: 0.9, height: 2.1, sill: 0 },
    { id: 'd2', wall: 'b', type: 'door', offset: 1, width: 0.8, height: 2.1, sill: 0 },
  ]
  return parseFloorPlan({
    version: '1',
    units: 'm',
    walls: [outer('s', [0, 0], [8, 0]), outer('e', [8, 0], [8, 6]), outer('n', [8, 6], [0, 6]), outer('w', [0, 6], [0, 0]), inner('p', [0, 3], [4, 3], 'demolished'), inner('b', [4, 0], [4, 6], 'existing'), inner('store', [2, 6], [2, 4], 'new')],
    rooms: [
      { id: 'front', name: 'Front room', boundary: ['s', 'b', 'p', 'w'], phase: 'demolished' },
      { id: 'back', name: 'Back room', boundary: ['p', 'b', 'n', 'w'], phase: 'demolished' },
      { id: 'bed', name: 'Bedroom', boundary: ['s', 'b', 'n', 'w'], phase: 'new' },
      { id: 'bath', name: 'Bathroom', boundary: ['s', 'e', 'n', 'b'], phase: 'existing' },
    ],
    openings: openings ?? doors,
  })
}
