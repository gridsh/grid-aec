/**
 * Stand-in buildings for the figure tests (LIN-3), written in rooms text: a small public
 * building with a foyer, a cafe, a kitchen, a stair, offices, a lab and a balcony; a house; and
 * a tower. Each has the furniture and fittings figures stand at.
 */
import { compileRoomsText } from '../../rooms/compile'
import { parseFloorPlan, type FloorPlan } from '../../types/floorplan'

export function planOf(lines: readonly string[]): FloorPlan {
  const result = compileRoomsText(lines.join('\n'))
  if (result.problems.length > 0) throw new Error(JSON.stringify(result.problems))
  return parseFloorPlan(result.plan)
}

/** The public building's rooms text. */
export const HALL_TEXT: readonly string[] = [
  'walls outside 0.3 inside 0.12 height 3',
  'floor ground "Ground" level 0 height 3',
  'room stair "Stair" stair 2.6 x 6 at 0,0',
  'room foyer "Foyer" foyer 8 x 6 east of stair',
  'room cafe "Cafe" cafe 6 x 6 east of foyer',
  'room kitchen "Kitchen" kitchen 4 x 6 east of cafe',
  'door front in foyer south, centred, 1.8 wide',
  'door d1 between foyer and cafe, centred, 1.2 wide',
  'door d2 between cafe and kitchen, centred, 0.9 wide',
  'door d3 between stair and foyer, 1 from south, 1 wide',
  'door d4 in cafe north, centred, 1 wide',
  'window w1 in foyer south, 0.6 from west, 2 wide, sill 0.9, height 1.6',
  'window w2 in cafe south, centred, 3 wide, sill 0.9, height 1.6',
  'window w3 in kitchen south, centred, 1.5 wide, sill 1.1, height 1.2',
  'item run kitchen-run in kitchen against north, full width',
  'item sofa1 sofa in foyer against north, at west',
  'item t1 table 1.2 x 0.8 at 15,1.6',
  'item c1 chair at 15,0.85 turn 0',
  'item c2 chair at 15,2.35 turn 180',
  'item bench1 bench 1.6 x 0.45 0.45 high in cafe against east, at north',
  'stair st "Main stair" from ground to first in stair, 1.2 wide, straight, runs north',
  'floor first "First" level 1 height 3',
  'room landing "Landing" stair 2.6 x 6 at 0,0',
  'room office "Office" office 8 x 6 east of landing',
  'room lab "Lab" lab 6 x 6 east of office',
  'room store "Store" storage 4 x 6 east of lab',
  'room balcony "Balcony" - 8 x 1.6 south of office outdoor balcony edge railing 1.1',
  'door d5 between landing and office, 1 from south, 1 wide',
  'door d6 between office and lab, centred, 1 wide',
  'door d7 between office and balcony, centred, 1 wide',
  'window w4 in lab south, centred, 2 wide, sill 0.9, height 1.6',
  'item desk1 desk in office against north, at east',
  'item ch1 chair at 10,4.95 turn 0 on first',
  'item lb1 lab-bench in lab against north, full width',
  'item fc1 fume-cupboard in lab against east',
]

export function hall(): FloorPlan {
  return planOf(HALL_TEXT)
}

/** The same building with its balcony behind a solid parapet. */
export function hallWithParapet(): FloorPlan {
  return planOf(HALL_TEXT.map((l) => l.replace('edge railing 1.1', 'edge wall 1.1')))
}

/** A two-room house. */
export const HOUSE_TEXT: readonly string[] = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room living "Living" living 5 x 4 at 0,0',
  'room kitchen "Kitchen" kitchen 3 x 4 east of living',
  'room bath "Bath" bathroom 2 x 4 east of kitchen',
  'door front in living south, 1 from west, 0.9 wide',
  'door k1 between living and kitchen, centred, 0.8 wide',
  'door b1 between kitchen and bath, centred, 0.8 wide',
  'window lw in living south, 2.5 from west, 1.8 wide, sill 0.6, height 1.5',
  'item s1 sofa in living against north',
  'item kr kitchen-run in kitchen against north, full width',
]

export function house(): FloorPlan {
  return planOf(HOUSE_TEXT)
}

/** A tower of nine floors, a balcony on each floor above the ground. */
export function tower(): FloorPlan {
  const lines = [
    'walls outside 0.3 inside 0.12 height 3',
    'floor f0 "Ground" level 0 height 3',
    'room lobby "Lobby" foyer 8 x 6 at 0,0',
    'room shop "Shop" retail 6 x 6 east of lobby',
    'door front in lobby south, centred, 1.8 wide',
    'door s1 between lobby and shop, centred, 1 wide',
  ]
  for (let n = 1; n <= 8; n++) {
    lines.push(
      `floor f${n} "Floor ${n}" level ${n} height 3`,
      `room flat${n} "Flat ${n}" living 14 x 6 at 0,0`,
      `room bal${n} "Balcony ${n}" - 6 x 1.5 south of flat${n} outdoor balcony edge railing 1.1`,
      `door bd${n} between flat${n} and bal${n}, centred, 1 wide`
    )
  }
  return planOf(lines)
}
