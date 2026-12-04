/**
 * ARE-127: a lap round a ring of rooms, the dead end of each room, and a long body carried
 * through the doors on a route.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import { compileRoomsText } from '@ongrid/floorplan/rooms'
import type { FloorPlan } from '@ongrid/floorplan/geometry'
import { parseFloorPlan } from '@ongrid/floorplan/types/floorplan'
import { carryBody, longestTurning } from '../carry'
import { deadEndsOf } from '../deadEnds'
import { lapsOf } from '../loops'
import { surveyPlan } from '../survey'

function plan(lines: readonly string[]): FloorPlan {
  const compiled = compileRoomsText(['walls outside 0.3 inside 0.1 height 2.6', ...lines, ''].join('\n'))
  expect(compiled.problems).toEqual([])
  return compiled.plan as unknown as FloorPlan
}

/**
 * Four corridors 2 m wide round a 4 m core, the walls between them 0.1 m: south and north run the
 * whole 8.2 m, west and east between them. A door joins each corridor to the next, near the
 * corners, and the core opens off the south corridor.
 */
const RING = [
  'room s "South corridor" corridor polygon 0,0 8.2,0 8.2,2 0,2',
  'room n "North corridor" corridor polygon 0,6.2 8.2,6.2 8.2,8.2 0,8.2',
  'room w "West corridor" corridor polygon 0,2.1 2,2.1 2,6.1 0,6.1',
  'room e "East corridor" corridor polygon 6.2,2.1 8.2,2.1 8.2,6.1 6.2,6.1',
  'room core "Core" storage polygon 2.1,2.1 6.1,2.1 6.1,6.1 2.1,6.1',
  'door d-sw between s and w, 0.5 from west, 1.0 wide',
  'door d-wn between w and n, 0.5 from west, 1.0 wide',
  'door d-ne between n and e, 0.5 from east, 1.0 wide',
  'door d-es between e and s, 0.5 from east, 1.0 wide',
  'door d-core between s and core, centred, 0.9 wide',
  'door front in s south, centred, 1.2 wide',
]

describe('a lap round a ring (ARE-127)', () => {
  it('gives the ring of four corridors once, from any of them, round the core', () => {
    const survey = surveyPlan(plan(RING))
    const all = lapsOf(survey)
    expect(all.laps).toHaveLength(1)
    const lap = all.laps[0]!
    expect(new Set(lap.rooms)).toEqual(new Set(['s', 'w', 'n', 'e']))
    expect(new Set(lap.vias)).toEqual(new Set(['d-sw', 'd-wn', 'd-ne', 'd-es']))
    // Round the core, hugging its corners: about the core's 4.1 m sides and the doors' offsets,
    // between the 4 × 4 core and the 8.2 × 8.2 outline's middle line.
    expect(lap.length).toBeGreaterThan(4 * 4.2)
    expect(lap.length).toBeLessThan(4 * 8.2)
    expect(lap.round).toBeGreaterThan(16)
    const fromNorth = lapsOf(survey, { room: 'n' }).laps
    expect(fromNorth).toHaveLength(1)
    expect(fromNorth[0]!.length).toBeCloseTo(lap.length, 6)
    // The core is on no ring: one door.
    expect(lapsOf(survey, { room: 'core' }).laps).toEqual([])
  })

  it('gives no lap for a room with two doors onto one corridor: that ring goes round a wall only', () => {
    const survey = surveyPlan(
      plan([
        'room c "Corridor" corridor 10 x 2',
        'room ward "Ward" ward 10 x 5 north of c',
        'door d1 between c and ward, 1 from west, 1.2 wide',
        'door d2 between c and ward, 1 from east, 1.2 wide',
        'door front in c south, centred, 1.2 wide',
      ]),
    )
    expect(lapsOf(survey).laps).toEqual([])
    expect(lapsOf(survey, { room: 'ward' }).laps).toEqual([])
  })

  it('gives a ring-shaped room its lap along the middle of its band', () => {
    const ring = parseFloorPlan(JSON.parse(readFileSync(resolve(__dirname, '../../../../floorplan/fixtures/ring-gallery.json'), 'utf8')))
    const laps = lapsOf(surveyPlan(ring), { room: 'ring' }).laps
    expect(laps).toHaveLength(1)
    // 4 × 9.70 round the outside and 4 × 4.30 round the core, halved.
    expect(laps[0]!.kind).toBe('band')
    expect(laps[0]!.length).toBeCloseTo(28, 6)
  })
})

/** A corridor 12 m long and 1.5 m wide, a door out at its west end and rooms off it. */
const CORRIDOR = [
  'room c "Corridor" corridor 12 x 1.5',
  'room r1 "Room 1" office 4 x 4 north of c align west',
  'room r3 "Room 3" office 4 x 4 north of c align east',
  'door d1 between c and r1, centred, 0.9 wide',
  'door d3 between c and r3, centred, 0.9 wide',
  'door out-w in c west, centred, 1.0 wide',
]

describe('dead ends (ARE-127)', () => {
  it('reads a room with one way out as a dead end its whole walk', () => {
    const found = deadEndsOf(surveyPlan(plan(CORRIDOR)))
    const r3 = found.rooms.find((r) => r.room === 'r3')!
    expect(r3.second).toBeNull()
    expect(r3.deadEnd).toBeCloseTo(r3.nearest.length, 9)
    expect(r3.nearest.length).toBeGreaterThan(10)
    // Longest first: the far office.
    expect(found.rooms[0]!.room).toBe('r3')
  })

  it('brings the dead end down to the part the two ways share once a second door out is added', () => {
    const found = deadEndsOf(surveyPlan(plan([...CORRIDOR, 'door out-e in c east, centred, 1.0 wide'])))
    const r3 = found.rooms.find((r) => r.room === 'r3')!
    expect(r3.second).not.toBeNull()
    expect(r3.nearest.exit).toBe('out-e')
    expect(r3.second!.exit).toBe('out-w')
    // From the far corner of the office to its door: the two ways part in the corridor.
    expect(r3.partIn).toBe('c')
    expect(r3.partAt).toBe('d3')
    expect(r3.deadEnd).toBeGreaterThan(3)
    expect(r3.deadEnd).toBeLessThan(r3.nearest.length)
    // The corridor itself: its two ways part where it stands.
    const c = found.rooms.find((r) => r.room === 'c')!
    expect(c.deadEnd).toBe(0)
    expect(c.partIn).toBe('c')
  })
})

describe('a long body carried through the doors (ARE-127)', () => {
  it('turns a 2.3 m by 1.0 m bed from a 2.4 m corridor through a 1.3 m door', () => {
    expect(longestTurning(2.4, 1.3, 1.0)).toBeGreaterThan(2.3)
    const survey = surveyPlan(
      plan([
        'room c "Corridor" corridor 20 x 2.4',
        'room ward "Ward" ward 5 x 6 north of c align west',
        'door dw between c and ward, centred, 1.3 wide',
        'door out in c east, centred, 1.6 wide',
      ]),
    )
    const carried = carryBody(survey, 'ward', 'outside', { length: 2.3, width: 1.0 })!
    expect(carried.way.passes).toBe(true)
    const at = carried.way.steps.find((s) => s.via === 'dw')!
    expect(at.measured).toBe(true)
    expect(at.depthInto).toBeCloseTo(2.4, 6)
    expect(at.longest!).toBeGreaterThan(2.3)
  })

  it('does not turn the bed from a 1.2 m corridor through a 0.9 m door, and says the longest that would', () => {
    // A body no wider than the doorway, but too long to turn there.
    expect(longestTurning(1.2, 0.9, 0.8)).toBeLessThan(1.5)
    const survey = surveyPlan(
      plan([
        'room c "Corridor" corridor 20 x 1.2',
        'room ward "Ward" ward 5 x 6 north of c align west',
        'door dw between c and ward, centred, 0.9 wide',
        'door out in c east, centred, 1.0 wide',
      ]),
    )
    const carried = carryBody(survey, 'ward', 'outside', { length: 2.3, width: 0.8 })!
    expect(carried.way.passes).toBe(false)
    const at = carried.way.steps.find((s) => s.via === 'dw')!
    expect(at.how).toBe('no')
    expect(at.longest!).toBeLessThan(2.3)
    expect(at.longest!).toBeGreaterThan(0.8)
    expect(carried.other).toBeNull()
    // A body wider than the doorway does not get through at any length.
    expect(carryBody(survey, 'ward', 'outside', { length: 2.3, width: 1.0 })!.way.steps.find((s) => s.via === 'dw')!.longest).toBe(0)
  })
})
