/**
 * LVL-54: a block of six floors with two lift shafts side by side on each, for the tests of the
 * plan's lifts.
 */
import type { FloorPlan, Room, Wall } from '../geometry/plan'
import { exterior, room, wall } from './plans'

export const LIFT_BLOCK_FLOORS = ['f0', 'f1', 'f2', 'f3', 'f4', 'f5']

/**
 * Six floors of one block, each with a hall and two lift shafts side by side:
 *
 *   y 4 +--------+---+---+
 *       |  hall  | A | B |
 *   y 0 +--------+---+---+
 *       x 0      4   6   8
 */
export function liftBlock(name: (floor: string, shaft: 'A' | 'B') => string = (_f, shaft) => `Lift ${shaft}`): FloorPlan {
  const walls: Wall[] = []
  const rooms: Room[] = []
  LIFT_BLOCK_FLOORS.forEach((f) => {
    const on = { floor: f }
    walls.push(
      exterior(`${f}-s1`, [0, 0], [4, 0], on),
      exterior(`${f}-s2`, [4, 0], [6, 0], on),
      exterior(`${f}-s3`, [6, 0], [8, 0], on),
      exterior(`${f}-e`, [8, 0], [8, 4], on),
      exterior(`${f}-n3`, [8, 4], [6, 4], on),
      exterior(`${f}-n2`, [6, 4], [4, 4], on),
      exterior(`${f}-n1`, [4, 4], [0, 4], on),
      exterior(`${f}-w`, [0, 4], [0, 0], on),
      wall(`${f}-x1`, [4, 0], [4, 4], on),
      wall(`${f}-x2`, [6, 0], [6, 4], on)
    )
    rooms.push(
      { ...room(`${f}-hall`, 'Hall', [`${f}-s1`, `${f}-x1`, `${f}-n1`, `${f}-w`], f), use: 'corridor' },
      { ...room(`${f}-a`, name(f, 'A'), [`${f}-s2`, `${f}-x2`, `${f}-n2`, `${f}-x1`], f), use: 'lift' },
      { ...room(`${f}-b`, name(f, 'B'), [`${f}-s3`, `${f}-e`, `${f}-n3`, `${f}-x2`], f), use: 'lift' }
    )
  })
  return {
    version: 1,
    units: 'm',
    floors: LIFT_BLOCK_FLOORS.map((id, level) => ({ id, name: `Level ${level}`, level })),
    walls,
    rooms,
    openings: []
  } as FloorPlan
}
