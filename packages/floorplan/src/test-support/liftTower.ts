/**
 * LVL-55: a small tower with three lift shafts drawn as rooms on every floor, for the lift tests.
 *
 * Six floors, `g` (level 0) to `l5`. On each a lobby (x 0 to 10) and three lift rooms along its
 * east side, x 10 to 12: car A (y 0 to 2) and car B (2 to 4), an express bank opening onto the
 * lobby at `g` and `l5` only, and car C (4 to 6), a local car opening onto it at `g`, `l3`, `l4`
 * and `l5`. Floors `l1` and `l2` (the function floors) have no passenger lift stopping. The
 * ground floor's front door is in the lobby's south wall. Each room's id starts with its floor's,
 * as a plan's room ids are its own on every floor. `cName` names car C's rooms; `cDoors` and
 * `aDoors` give the floors car C, and cars A and B, open at.
 *
 *   y 6 +---------------+--+
 *       |               d C|
 *   y 4 |     lobby     +--+
 *       |               d B|
 *   y 2 |               +--+
 *       |               d A|
 *   y 0 +--front--------+--+
 *       x 0            10  12
 */

import type { FloorPlan, Opening, Room, Wall } from '../types/floorplan'
import { door, exterior, room, wall } from './plans'

export const TOWER_FLOORS = ['g', 'l1', 'l2', 'l3', 'l4', 'l5'] as const

export function liftTower(options: { cName?: string; cDoors?: readonly string[]; aDoors?: readonly string[] } = {}): FloorPlan {
  const aDoors = options.aDoors ?? ['g', 'l5']
  const cDoors = options.cDoors ?? ['g', 'l3', 'l4', 'l5']
  const floors = TOWER_FLOORS.map((id, level) => ({ id, name: id === 'g' ? 'Ground' : `Level ${level}`, level }))
  const walls: Wall[] = []
  const rooms: Room[] = []
  const openings: Opening[] = []
  for (const f of TOWER_FLOORS) {
    const on = { floor: f }
    walls.push(
      exterior(`${f}-s1`, [0, 0], [10, 0], on),
      exterior(`${f}-s2`, [10, 0], [12, 0], on),
      exterior(`${f}-ea`, [12, 0], [12, 2], on),
      exterior(`${f}-eb`, [12, 2], [12, 4], on),
      exterior(`${f}-ec`, [12, 4], [12, 6], on),
      exterior(`${f}-n2`, [12, 6], [10, 6], on),
      exterior(`${f}-n1`, [10, 6], [0, 6], on),
      exterior(`${f}-w`, [0, 6], [0, 0], on),
      wall(`${f}-xa`, [10, 0], [10, 2], on),
      wall(`${f}-xb`, [10, 2], [10, 4], on),
      wall(`${f}-xc`, [10, 4], [10, 6], on),
      wall(`${f}-h2`, [10, 2], [12, 2], on),
      wall(`${f}-h4`, [10, 4], [12, 4], on)
    )
    rooms.push(
      { ...room(`${f}-lobby`, 'Lobby', [`${f}-s1`, `${f}-xa`, `${f}-xb`, `${f}-xc`, `${f}-n1`, `${f}-w`], f), use: 'corridor' },
      { ...room(`${f}-car-a`, 'Lift A', [`${f}-s2`, `${f}-ea`, `${f}-h2`, `${f}-xa`], f), use: 'lift' },
      { ...room(`${f}-car-b`, 'Lift B', [`${f}-h2`, `${f}-eb`, `${f}-h4`, `${f}-xb`], f), use: 'lift' },
      { ...room(`${f}-car-c`, options.cName ?? 'Lift C', [`${f}-h4`, `${f}-ec`, `${f}-n2`, `${f}-xc`], f), use: 'lift' }
    )
    if (aDoors.includes(f)) openings.push(door(`${f}-da`, `${f}-xa`, 0.5), door(`${f}-db`, `${f}-xb`, 0.5))
    if (cDoors.includes(f)) openings.push(door(`${f}-dc`, `${f}-xc`, 0.5))
  }
  openings.push(door('front', 'g-s1', 4))
  return { version: '1', units: 'm', floors, walls, rooms, openings }
}
