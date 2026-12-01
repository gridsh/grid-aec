/**
 * SHT-45: an invented mixed-use tower for the stacking diagram's tests: a car park under the
 * ground, a shop and a lobby on the ground floor, three hotel floors and two floors of flats,
 * each floor 3 m clear on a 0.25 m slab. Two lifts run the whole height (one bank) and a third
 * serves the ground and hotel floors only (a bank of its own). The hotel rooms are bedrooms; the
 * flats are listed as flats, and carry a `zone` fact; the shop's floor states its zone.
 */
import { compileRoomsText } from '../rooms/compile'
import { parseFloorPlan, type FloorPlan } from '../types/floorplan'

const TOWER = `plan "Harbour Tower"
walls outside 0.3 inside 0.2
floor b1 "Basement" level -1 height 3 building parking
room park "Car park" parking 16 x 10.2 at 0,0
room la "Lift A" lift 2 x 2 east of park
room lb "Lift B" lift 2 x 2 north of la
floor gf "Ground" level 0 height 3 building shop
room shop "Shop" retail 12 x 10.2 at 0,0
room lobby "Lobby" corridor 4 x 10.2 east of shop
room la "Lift A" lift 2 x 2 east of lobby
room lb "Lift B" lift 2 x 2 north of la
room lc "Lift C" lift 2 x 2 north of lb
floor h1 "Hotel 1" level 1 height 3 building hotel
room r1 "Room 1" bedroom 6 x 5 at 0,0
room r2 "Room 2" bedroom 6 x 5 east of r1
room r3 "Room 3" bedroom 6 x 5 north of r1
room r4 "Room 4" bedroom 6 x 5 north of r2
room hall "Hall" corridor 3.8 x 10.2 east of r2
room la "Lift A" lift 2 x 2 east of hall
room lb "Lift B" lift 2 x 2 north of la
room lc "Lift C" lift 2 x 2 north of lb
floor h2 "Hotel 2" level 2 height 3 building hotel copy h1
floor h3 "Hotel 3" level 3 height 3 building hotel copy h1
floor f1 "Flats 1" level 4 height 3 building flats
room fa "Flat A" living 8 x 10.2 at 0,0
room fb "Flat B" living 7.8 x 10.2 east of fa
room la "Lift A" lift 2 x 2 east of fb
room lb "Lift B" lift 2 x 2 north of la
floor f2 "Flats 2" level 5 height 3 building flats copy f1
`

/** The tower, read: the flats' rooms in zone "Residential" and the ground floor in zone "Retail". */
export function stackTower(): FloorPlan {
  const made = compileRoomsText(TOWER)
  if (made.problems.length > 0) throw new Error(made.problems.map((p) => p.message).join('; '))
  const raw = made.plan as unknown as FloorPlan
  const zoned = (room: { use?: string }): boolean => room.use === 'living'
  return parseFloorPlan({
    ...raw,
    floors: (raw.floors ?? []).map((floor) => (floor.id === 'gf' ? { ...floor, properties: { Zone: 'Retail' } } : floor)),
    rooms: raw.rooms.map((room) => (zoned(room) ? { ...room, properties: { zone: 'Residential' } } : room)),
    flats: (raw.floors ?? []).filter((f) => f.id.startsWith('f')).flatMap((floor) =>
      raw.rooms.filter((room) => room.floor === floor.id && zoned(room)).map((room) => ({ id: `${floor.id}-${room.id}`, rooms: [room.id] }))
    ),
  })
}
