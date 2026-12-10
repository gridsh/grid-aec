/**
 * The buildings the outside-of-the-building tests (stripes on outside walls, textures that line up)
 * run on: the plans the tests already share, and five drawn here for what they add: a drum with a
 * curved wall, a glass-walled office, a set-back tower, a gable-roofed house with a parapet-less eave
 * and an L-shaped block with a flat roof and parapet.
 */
import type { FloorPlan } from '../../plan'
import { planFloors, planForFloor } from '../../floors'
import { buildScene, type Scene3D } from '../../scene3d'
import { atriumBuilding } from '../../../test-support/atrium'
import { liftTower } from '../../../test-support/liftTower'
import { stackTower } from '../../../test-support/stackTower'
import { door, exterior, flat, room, twoFloorHouse, wall, window_ } from '../../../test-support/plans'
import { outline } from '../../../test-support/outline'

/** A half-round bay on a straight back: one curved wall of 180 degrees, one straight. */
function drum(): FloorPlan {
  return {
    version: '1',
    units: 'm',
    walls: [
      exterior('base', [0, 0], [6, 0]),
      exterior('bay', [6, 0], [0, 0], { arc: { centre: [3, 0], sweep: -180 } })
    ],
    rooms: [room('hall', 'Hall', ['base', 'bay'])],
    openings: [door('d1', 'base', 2.5), window_('w1', 'bay', 3)]
  }
}

/** A one-storey office whose south wall is a curtain wall, the others masonry. */
function glassOffice(): FloorPlan {
  return {
    version: '1',
    units: 'm',
    types: { walls: [{ id: 'curtain', name: 'Curtain wall', glazed: true }] },
    walls: [
      exterior('s', [0, 0], [8, 0], { wallType: 'curtain' }),
      exterior('e', [8, 0], [8, 6]),
      exterior('n', [8, 6], [0, 6]),
      exterior('w', [0, 6], [0, 0])
    ],
    rooms: [room('office', 'Office', ['s', 'e', 'n', 'w'])],
    openings: [door('d1', 'n', 3)]
  }
}

/** Ground floor 10 x 8, first floor over its west 6 m only: a set-back, with a roof over the part left open. */
function setBack(): FloorPlan {
  const base = (id: string, start: [number, number], end: [number, number], floor: string) => exterior(id, start, end, { floor })
  return {
    version: '1',
    units: 'm',
    floors: [
      { id: 'ground', name: 'Ground', level: 0 },
      { id: 'first', name: 'First', level: 1 }
    ],
    walls: [
      base('g_s', [0, 0], [10, 0], 'ground'),
      base('g_e', [10, 0], [10, 8], 'ground'),
      base('g_n', [10, 8], [0, 8], 'ground'),
      base('g_w', [0, 8], [0, 0], 'ground'),
      base('f_s', [0, 0], [6, 0], 'first'),
      base('f_e', [6, 0], [6, 8], 'first'),
      base('f_n', [6, 8], [0, 8], 'first'),
      base('f_w', [0, 8], [0, 0], 'first')
    ],
    rooms: [room('ground-room', 'Ground', ['g_s', 'g_e', 'g_n', 'g_w'], 'ground'), room('first-room', 'First', ['f_s', 'f_e', 'f_n', 'f_w'], 'first')],
    openings: [window_('gw', 'g_s', 7), window_('fw', 'f_s', 2)]
  }
}

/** A one-storey house under a gable roof. */
function gableHouse(): FloorPlan {
  const plan = flat()
  return { ...plan, floors: [{ id: 'ground', name: 'Ground', level: 0, roof: { shape: 'gable', eaves: 2.7, ridge: 4.5, ridgeRuns: 'east-west' } }] }
}

/** An L-shaped block of two storeys, flat roof. */
function lBlock(): FloorPlan {
  const made = outline([[0, 0], [9, 0], [9, 4], [4, 4], [4, 8], [0, 8]])
  return {
    version: '1',
    units: 'm',
    floors: [
      { id: 'ground', name: 'Ground', level: 0 },
      { id: 'first', name: 'First', level: 1 }
    ],
    walls: [
      ...made.walls.map((w) => ({ ...w, id: `g-${w.id}`, floor: 'ground' })),
      ...made.walls.map((w) => ({ ...w, id: `f-${w.id}`, floor: 'first' }))
    ],
    rooms: [
      { ...made.room, id: 'g-room', boundary: made.room.boundary.map((id) => `g-${id}`), floor: 'ground' },
      { ...made.room, id: 'f-room', boundary: made.room.boundary.map((id) => `f-${id}`), floor: 'first' }
    ],
    openings: []
  }
}

/** The test buildings, each by name. */
export const OUTSIDE_BUILDINGS: readonly (readonly [string, () => FloorPlan])[] = [
  ['flat', flat],
  ['two-floor house', twoFloorHouse],
  ['atrium building', () => atriumBuilding()],
  ['hotel tower', stackTower],
  ['lift tower', () => liftTower()],
  ['drum with a curved wall', drum],
  ['glass-walled office', glassOffice],
  ['set-back house', setBack],
  ['gable house', gableHouse],
  ['L-shaped block', lBlock]
]

/** Each floor of a plan as its own scene, at its own floor level. */
export function scenesOf(plan: FloorPlan): readonly { readonly id: string; readonly scene: Scene3D }[] {
  return planFloors(plan).map((floor) => ({ id: floor.id, scene: buildScene(planForFloor(plan, floor.id)) }))
}

export { wall }
