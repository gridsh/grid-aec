import type { FloorPlan, Opening, Room, Wall } from '../geometry/plan'

/**
 * Plans for the local rules check, drawn the way the assistant draws them: one
 * wall per room edge, exterior walls 0.2 m, interior 0.1 m. The one copy (QAR-6):
 * the core's tests and the rules package's import them from here, the rules
 * package as `@ongrid/floorplan/test-support/plans`.
 */

export function wall(
  id: string,
  start: [number, number],
  end: [number, number],
  extra: Partial<Wall> = {}
): Wall {
  const kind = extra.kind ?? 'interior'
  return { id, start, end, thickness: kind === 'exterior' ? 0.2 : 0.1, height: 2.7, kind, ...extra }
}

export const exterior = (id: string, start: [number, number], end: [number, number], extra: Partial<Wall> = {}) =>
  wall(id, start, end, { kind: 'exterior', ...extra })

export function room(id: string, name: string, boundary: string[], floor?: string): Room {
  return { id, name, boundary, ...(floor === undefined ? {} : { floor }) }
}

export function door(id: string, wallId: string, offset: number, width = 0.9): Opening {
  return { id, wall: wallId, type: 'door', offset, width, sill: 0, height: 2.1 }
}

export function window_(id: string, wallId: string, offset: number, width = 1.2): Opening {
  return { id, wall: wallId, type: 'window', offset, width, sill: 0.9, height: 1.2 }
}

function plan(parts: Partial<FloorPlan> & Pick<FloorPlan, 'walls'>): FloorPlan {
  return { version: '1', units: 'm', rooms: [], openings: [], ...parts }
}

/**
 * A 10 × 8 flat on the ground floor:
 *
 *   y 8 +-----------+-----------+
 *       |  Bedroom  d_bb Bathroom|
 *   y 4 +--d_hb-+---+-----------+
 *       | Hall  d_hk   Kitchen  |
 *   y 0 +-front-+---------------+
 *       x 0     4   5           10
 *
 * The front door is the only exit. Windows on the kitchen and the bathroom.
 */
export function flat(): FloorPlan {
  return plan({
    walls: [
      exterior('s1', [0, 0], [4, 0]),
      exterior('s2', [4, 0], [10, 0]),
      exterior('e1', [10, 0], [10, 4]),
      exterior('e2', [10, 4], [10, 8]),
      exterior('n1', [10, 8], [5, 8]),
      exterior('n2', [5, 8], [0, 8]),
      exterior('w2', [0, 8], [0, 4]),
      exterior('w1', [0, 4], [0, 0]),
      wall('hk', [4, 0], [4, 4]),
      wall('hb', [0, 4], [4, 4]),
      wall('kb1', [4, 4], [5, 4]),
      wall('kb2', [5, 4], [10, 4]),
      wall('bb', [5, 4], [5, 8])
    ],
    rooms: [
      room('hall', 'Hall', ['s1', 'hk', 'hb', 'w1']),
      room('kitchen', 'Kitchen', ['s2', 'e1', 'kb2', 'kb1', 'hk']),
      room('bedroom', 'Bedroom', ['hb', 'kb1', 'bb', 'n2', 'w2']),
      room('bathroom', 'Bathroom', ['kb2', 'e2', 'n1', 'bb'])
    ],
    openings: [
      door('front', 's1', 1.5),
      door('d_hk', 'hk', 1.5),
      door('d_hb', 'hb', 1.5),
      door('d_bb', 'bb', 1),
      window_('win_k', 's2', 2),
      window_('win_b', 'n1', 2)
    ]
  })
}

/**
 * The flat on the ground floor and, above it, a study and a landing with a door
 * between them and a balcony door on the study's exterior wall.
 */
export function twoFloorHouse(): FloorPlan {
  const ground = flat()
  const up = (id: string, start: [number, number], end: [number, number], kind: Wall['kind']) =>
    wall(id, start, end, { kind, floor: 'first' })
  return {
    ...ground,
    floors: [
      { id: 'ground', name: 'Ground floor', level: 0 },
      { id: 'first', name: 'First floor', level: 1 }
    ],
    walls: [
      ...ground.walls,
      up('u_s', [0, 0], [10, 0], 'exterior'),
      up('u_e', [10, 0], [10, 8], 'exterior'),
      up('u_n1', [10, 8], [5, 8], 'exterior'),
      up('u_n2', [5, 8], [0, 8], 'exterior'),
      up('u_w', [0, 8], [0, 0], 'exterior'),
      up('u_mid', [5, 0], [5, 8], 'interior')
    ],
    rooms: [
      ...ground.rooms,
      room('landing', 'Landing', ['u_s', 'u_mid', 'u_n2', 'u_w'], 'first'),
      room('study', 'Study', ['u_s', 'u_e', 'u_n1', 'u_mid'], 'first')
    ],
    openings: [
      ...ground.openings,
      door('d_up', 'u_mid', 3),
      door('balcony', 'u_n1', 2)
    ]
  }
}

/**
 * CNT-4: the two-floor house as two flats: a duplex of the hall and kitchen below and the landing
 * and study above, and a studio of the bedroom and bathroom on the ground floor. Each of its own
 * type.
 */
export function duplexHouse(): FloorPlan {
  return {
    ...twoFloorHouse(),
    flatTypes: [
      { id: 'duplex', name: 'Two-storey flat' },
      { id: 'studio', name: 'Studio' }
    ],
    flats: [
      { id: 'D1', name: 'Duplex 1', type: 'duplex', rooms: ['hall', 'kitchen', 'landing', 'study'] },
      { id: 'S1', name: 'Studio 1', type: 'studio', rooms: ['bedroom', 'bathroom'] }
    ]
  }
}

/**
 * Three 4 × 4 rooms side by side above one 12 m exterior wall; only the middle
 * one has a door on it. The dividers have doors between neighbours.
 */
export function longWallStrip(): FloorPlan {
  return plan({
    walls: [
      exterior('long', [0, 0], [12, 0]),
      exterior('east', [12, 0], [12, 4]),
      exterior('north', [12, 4], [0, 4]),
      exterior('west', [0, 4], [0, 0]),
      wall('div1', [4, 0], [4, 4]),
      wall('div2', [8, 0], [8, 4])
    ],
    rooms: [
      room('left', 'Left', ['long', 'div1', 'north', 'west']),
      room('middle', 'Middle', ['long', 'div2', 'north', 'div1']),
      room('right', 'Right', ['long', 'east', 'north', 'div2'])
    ],
    openings: [door('main', 'long', 5.5)]
  })
}

/**
 * LVL-7, lab R-4: a 4 × 3 flat entered through a genkan. The genkan (x 0 to 1.5) and the hall
 * (1.5 to 4) are joined by a doorless opening `g` in the partition `x`, which runs from (1.5, 0)
 * to (1.5, 3), so the genkan is on its left face. The front door `d` is in the west wall. The
 * genkan stands `offset` off the storey's floor.
 */
export function genkanFlat(offset = 0.18): FloorPlan {
  return plan({
    walls: [
      exterior('s', [0, 0], [4, 0]),
      exterior('e', [4, 0], [4, 3]),
      exterior('n', [4, 3], [0, 3]),
      exterior('w', [0, 3], [0, 0]),
      wall('x', [1.5, 0], [1.5, 3])
    ],
    rooms: [
      { ...room('genkan', 'Genkan', ['s', 'x', 'n', 'w']), use: 'corridor', floorOffset: offset },
      { ...room('hall', 'Hall', ['s', 'e', 'n', 'x']), use: 'corridor' }
    ],
    openings: [
      door('d', 'w', 1),
      { id: 'g', wall: 'x', type: 'opening', offset: 1, width: 0.9, sill: 0, height: 2.1 }
    ]
  })
}

/**
 * LVL-7, lab S-17: a 24 × 18 ballroom, walls 0.3 m thick and 5 m high, with an 8 × 4 m stage
 * 0.6 m high against its north wall. The stage is a room inside the ballroom, edged with
 * dividing lines, not a wall.
 */
export function ballroomWithStage(offset = 0.6): FloorPlan {
  const hall = (id: string, start: [number, number], end: [number, number]): Wall =>
    exterior(id, start, end, { thickness: 0.3, height: 5 })
  const edge = (id: string, start: [number, number], end: [number, number]): Wall =>
    wall(id, start, end, { thickness: 0, height: 0, virtual: true })
  return plan({
    walls: [
      hall('hall-s', [0, 0], [24, 0]),
      hall('hall-e', [24, 0], [24, 18]),
      hall('hall-n', [24, 18], [0, 18]),
      hall('hall-w', [0, 18], [0, 0]),
      edge('stg-s', [8, 13.6], [16, 13.6]),
      edge('stg-e', [16, 13.6], [16, 17.6]),
      edge('stg-n', [16, 17.6], [8, 17.6]),
      edge('stg-w', [8, 17.6], [8, 13.6])
    ],
    rooms: [
      { ...room('ballroom', 'Ballroom', ['hall-s', 'hall-e', 'hall-n', 'hall-w']), use: 'other' },
      { ...room('stage', 'Stage', ['stg-s', 'stg-e', 'stg-n', 'stg-w']), use: 'other', inside: true, floorOffset: offset }
    ],
    openings: [door('entry', 'hall-s', 11.5, 1.8)]
  })
}

/**
 * LVL-43: a 12 × 10 lecture hall, walls 0.3 m thick and 6 m high, its floor raked in `rows` rows
 * 0.9 m deep, each 0.15 m above the one in front, from the south wall, after 2 m of flat floor.
 * Inside, the room runs from x 0.15 to 11.85 and from y 0.15 to 9.85.
 */
export function lectureHall(rows = 8, extra: Partial<NonNullable<Room['rake']>> = {}): FloorPlan {
  const side = (id: string, start: [number, number], end: [number, number]): Wall =>
    exterior(id, start, end, { thickness: 0.3, height: 6 })
  return plan({
    walls: [
      side('hall-s', [0, 0], [12, 0]),
      side('hall-e', [12, 0], [12, 10]),
      side('hall-n', [12, 10], [0, 10]),
      side('hall-w', [0, 10], [0, 0])
    ],
    rooms: [
      { ...room('hall', 'Lecture hall', ['hall-s', 'hall-e', 'hall-n', 'hall-w']), use: 'other', rake: { front: 'hall-s', rows, rowDepth: 0.9, rise: 0.15, start: 2, ...extra } }
    ],
    openings: [door('entry', 'hall-w', 0.5, 1.2)]
  })
}

/** LVL-43: a room as it is, less its rake. */
export function unraked(room: Room): Room {
  const copy = { ...room }
  delete copy.rake
  return copy
}

/**
 * LVL-3, lab VE-1: a three-floor house, 6 × 4 on each floor, with the stair drawn as a room on
 * every floor, the way agents draw it. On each floor a partition at x 4 parts a main room
 * (x 0 to 4) from a stair room (4 to 6), with a door between them. The ground floor's front door
 * is in the south wall of its hall. `shifted` moves the first floor's stair room (and its
 * partition) to the west end, out of line with the stair rooms above and below. `use` is what
 * the stair rooms are used as.
 *
 *   y 4 +--------------+------+
 *       |  hall/room   d stair|
 *   y 0 +--front-------+------+
 *       x 0            4      6
 */
export function stairRoomHouse(options: { shifted?: boolean; use?: 'stair' | 'lift' | 'shaft' } = {}): FloorPlan {
  const floors = [
    { id: 'ground', name: 'Ground floor', level: 0 },
    { id: 'first', name: 'First floor', level: 1 },
    { id: 'second', name: 'Second floor', level: 2 }
  ]
  const walls: Wall[] = []
  const rooms: Room[] = []
  const openings: Opening[] = []
  for (const { id: f } of floors) {
    const moved = options.shifted === true && f === 'first'
    // The partition, and which side of it the stair room is on.
    const x = moved ? 2 : 4
    const on = { floor: f }
    walls.push(
      exterior(`${f}-s1`, [0, 0], [x, 0], on),
      exterior(`${f}-s2`, [x, 0], [6, 0], on),
      exterior(`${f}-e`, [6, 0], [6, 4], on),
      exterior(`${f}-n2`, [6, 4], [x, 4], on),
      exterior(`${f}-n1`, [x, 4], [0, 4], on),
      exterior(`${f}-w`, [0, 4], [0, 0], on),
      wall(`${f}-x`, [x, 0], [x, 4], on)
    )
    const main = { ...room(`${f}-main`, f === 'ground' ? 'Hall' : 'Room', moved ? [`${f}-s2`, `${f}-e`, `${f}-n2`, `${f}-x`] : [`${f}-s1`, `${f}-x`, `${f}-n1`, `${f}-w`], f), use: 'corridor' as const }
    const stair = { ...room(`${f}-stair`, 'Stair', moved ? [`${f}-s1`, `${f}-x`, `${f}-n1`, `${f}-w`] : [`${f}-s2`, `${f}-e`, `${f}-n2`, `${f}-x`], f), use: options.use ?? 'stair' }
    rooms.push(main, stair)
    openings.push(door(`${f}-d`, `${f}-x`, 1.5))
  }
  openings.push(door('front', 'ground-s1', 1.5))
  return plan({ floors, walls, rooms, openings })
}

/**
 * LVL-3 (decided in LVL-2): the two-floor house with a stair stated once, from the hall up to
 * the landing: 0.9 m wide, its walking line from (0.6, 0.6) to (0.6, 3.4), along the hall's west
 * wall. The ground floor is 2.7 m high on a 0.25 m slab, so the stair climbs 2.95 m.
 */
export function stairHouse(): FloorPlan {
  return { ...twoFloorHouse(), stairs: [{ id: 's1', name: 'Main stair', from: 'ground', to: 'first', width: 0.9, run: [[0.6, 0.6], [0.6, 3.4]] }] }
}

/** A copy of the plan the test can edit without touching the original. */
export function edit(source: FloorPlan, change: (copy: FloorPlan) => void): FloorPlan {
  const copy = structuredClone(source) as FloorPlan
  change(copy)
  return copy
}

export const withoutOpening = (source: FloorPlan, id: string): FloorPlan =>
  edit(source, (copy) => {
    copy.openings = copy.openings.filter((o) => o.id !== id)
  })

export const withOpening = (source: FloorPlan, opening: Opening): FloorPlan =>
  edit(source, (copy) => {
    copy.openings.push(opening)
  })

export const madeVirtual = (source: FloorPlan, wallId: string): FloorPlan =>
  edit(source, (copy) => {
    const target = copy.walls.find((w) => w.id === wallId)!
    target.virtual = true
    copy.openings = copy.openings.filter((o) => o.wall !== wallId)
  })

/** SHT-95: a railing on the plan, 1 m high and 0.05 m thick. */
const railing = (id: string, start: [number, number], end: [number, number], floor?: string): Wall =>
  wall(id, start, end, { kind: 'exterior', railing: true, thickness: 0.05, height: 1, ...(floor === undefined ? {} : { floor }) })

/**
 * SHT-95: a one-storey cabin on piles, 6 × 4 inside, its floor `above` metres over a flat ground
 * (the site's ground at -`above`), its front door 0.9 m wide in the middle of its south wall
 * (the door's middle at (3, 0)), and nothing in front of it. The south wall is in three pieces,
 * x 0 to 2, 2 to 4 and 4 to 6, so a landing can stand on its middle one.
 */
export function raisedCabin(above = 0.45): FloorPlan {
  return plan({
    site: { ground: -above },
    walls: [
      exterior('s1', [0, 0], [2, 0]),
      exterior('s2', [2, 0], [4, 0]),
      exterior('s3', [4, 0], [6, 0]),
      exterior('e', [6, 0], [6, 4]),
      exterior('n', [6, 4], [0, 4]),
      exterior('w', [0, 4], [0, 0])
    ],
    rooms: [room('cabin', 'Cabin', ['s1', 's2', 's3', 'e', 'n', 'w'])],
    openings: [door('front', 's2', 0.55), window_('win', 'n', 2.4)]
  })
}

/** SHT-95: the cabin with a landing `level` metres from its floor in front of its door, 2 × 1.5, guarded by railings on its three open sides. */
export function cabinWithLanding(level = -0.05): FloorPlan {
  const cabin = raisedCabin()
  return {
    ...cabin,
    walls: [...cabin.walls, railing('l1', [4, 0], [4, -1.5]), railing('l2', [4, -1.5], [2, -1.5]), railing('l3', [2, -1.5], [2, 0])],
    rooms: [...cabin.rooms, { ...room('landing', 'Landing', ['s2', 'l1', 'l2', 'l3']), outdoor: 'terrace', floorOffset: level }]
  }
}

/**
 * SHT-95: a lakeside cabin, 12 × 4 inside, its floor 0.45 m over the ground, its door near the
 * west end of its south wall (its middle at (1.5, 0)), and a deck 0.42 m high along the whole
 * south side, its back against the wall, with its steps at its far, east end, about 10 m from
 * the door.
 */
export function lakesideCabin(): FloorPlan {
  return plan({
    site: { ground: -0.45 },
    walls: [exterior('s', [0, 0], [12, 0]), exterior('e', [12, 0], [12, 4]), exterior('n', [12, 4], [0, 4]), exterior('w', [0, 4], [0, 0])],
    rooms: [room('cabin', 'Cabin', ['s', 'e', 'n', 'w'])],
    openings: [door('front', 's', 1.05)],
    items: [{ id: 'deck', kind: 'deck', at: [6, -1.35], size: [12, 2.5], turn: 180, height: 0.42, deck: { steps: { side: 'left' } } }]
  })
}

/**
 * SHT-95: a 6 × 3 house whose living room rises through two floors: on the ground floor the
 * living room; on the loft floor, at +2.66 m, a loft over its west half and a void over its east
 * half, the loft's edge to the void a dividing line 3.0 m long from (3, 0) to (3, 3). With
 * `railed`, that edge is a railing instead.
 */
export function loftOverLiving(railed = false): FloorPlan {
  const up = (id: string, start: [number, number], end: [number, number]): Wall => exterior(id, start, end, { floor: 'loft' })
  return plan({
    floors: [
      { id: 'ground', name: 'Ground floor', level: 0 },
      { id: 'loft', name: 'Loft', level: 1, elevation: 2.66 }
    ],
    walls: [
      exterior('gs', [0, 0], [6, 0]),
      exterior('ge', [6, 0], [6, 3]),
      exterior('gn', [6, 3], [0, 3]),
      exterior('gw', [0, 3], [0, 0]),
      up('s1', [0, 0], [3, 0]),
      up('s2', [3, 0], [6, 0]),
      up('e', [6, 0], [6, 3]),
      up('n2', [6, 3], [3, 3]),
      up('n1', [3, 3], [0, 3]),
      up('w', [0, 3], [0, 0]),
      railed ? railing('edge', [3, 0], [3, 3], 'loft') : wall('edge', [3, 0], [3, 3], { floor: 'loft', virtual: true, thickness: 0 })
    ],
    rooms: [
      room('living', 'Living', ['gs', 'ge', 'gn', 'gw']),
      room('loft', 'Loft', ['s1', 'edge', 'n1', 'w'], 'loft'),
      { ...room('over', 'Over the living room', ['s2', 'e', 'n2', 'edge'], 'loft'), void: true }
    ],
    openings: [door('front', 'gs', 1)]
  })
}

/**
 * SHT-95: a 6 × 4 house of two floors, the upper at +3.00 m with a door in its south wall (its
 * middle at (3, 0)); with `balcony`, a 2 × 1.5 balcony in front of it, guarded by railings on its
 * three open sides.
 */
export function upperDoor(balcony: boolean): FloorPlan {
  const up = (id: string, start: [number, number], end: [number, number]): Wall => exterior(id, start, end, { floor: 'first' })
  return plan({
    floors: [
      { id: 'ground', name: 'Ground floor', level: 0 },
      { id: 'first', name: 'First floor', level: 1, elevation: 3 }
    ],
    walls: [
      exterior('gs', [0, 0], [6, 0]),
      exterior('ge', [6, 0], [6, 4]),
      exterior('gn', [6, 4], [0, 4]),
      exterior('gw', [0, 4], [0, 0]),
      up('s1', [0, 0], [2, 0]),
      up('s2', [2, 0], [4, 0]),
      up('s3', [4, 0], [6, 0]),
      up('e', [6, 0], [6, 4]),
      up('n', [6, 4], [0, 4]),
      up('w', [0, 4], [0, 0]),
      ...(balcony ? [railing('b1', [4, 0], [4, -1.5], 'first'), railing('b2', [4, -1.5], [2, -1.5], 'first'), railing('b3', [2, -1.5], [2, 0], 'first')] : [])
    ],
    rooms: [
      room('hall', 'Hall', ['gs', 'ge', 'gn', 'gw']),
      room('bed', 'Bedroom', ['s1', 's2', 's3', 'e', 'n', 'w'], 'first'),
      ...(balcony ? [{ ...room('balcony', 'Balcony', ['s2', 'b1', 'b2', 'b3'], 'first'), outdoor: 'balcony' as const }] : [])
    ],
    openings: [door('front', 'gs', 2.5), door('up', 's2', 0.55)]
  })
}

/**
 * SHT-96: one-storey cabins under a gable roof whose edge comes down past the walls, for the
 * checks of headroom under the roof's edge. The core's, the rules package's and the command line's tests
 * share them.
 *
 * Each cabin is 6 × 4 on its walls' centre lines, its walls 0.30 m thick, so their outside faces
 * stand 0.15 m out. The gable's ridge runs east-west: the south and north walls are its eaves
 * sides, where the roof's underside stands at `eaves` on the walls' centre lines and falls at the
 * pitch past them, out over the overhang; the east and west walls are its gable ends. The roof's
 * heights are to its underside, so on an eaves side its underside stands at
 * `eaves - (0.15 + overhang) × tan(pitch)` at its edge: the half wall out to the face, and the
 * overhang past it.
 */

/** What a cabin's roof states. */
export interface EaveCabinRoof {
  readonly eaves: number
  readonly pitch: number
  /** Metres past the walls' outside faces, all round; none when 0. */
  readonly overhang: number
}

const EAVE_WALL = 0.3

const eaveWall = (id: string, start: [number, number], end: [number, number], height: number): Wall => ({ id, start, end, thickness: EAVE_WALL, height, kind: 'exterior' })

/** A door 0.9 m wide, 2.10 m high, `offset` along its wall. */
export const eaveDoor = (id: string, wall: string, offset: number, height = 2.1): Opening => ({ id, wall, type: 'door', offset, width: 0.9, sill: 0, height })

/** A window 1.20 m wide, its sill at 0.90 m and its head at 2.10 m. */
export const eaveWindow = (id: string, wall: string, offset: number): Opening => ({ id, wall, type: 'window', offset, width: 1.2, sill: 0.9, height: 1.2 })

/**
 * A cabin under `roof`, with these openings. The south wall runs from (0, 0) to (6, 0), so a door
 * at offset 2.55 stands in its middle, from x 2.55 to 3.45; the east wall from (6, 0) to (6, 4),
 * its gable end, a door at offset 1.55 in its middle.
 */
export function eaveCabin(roof: EaveCabinRoof, openings: readonly Opening[], extra: Partial<FloorPlan> = {}): FloorPlan {
  return {
    version: '1',
    units: 'm',
    floors: [
      {
        id: 'g',
        name: 'Ground floor',
        level: 0,
        roof: { shape: 'gable', eaves: roof.eaves, pitch: roof.pitch, ridgeRuns: 'east-west', ...(roof.overhang > 0 ? { overhang: roof.overhang } : {}) }
      }
    ],
    walls: [
      eaveWall('s', [0, 0], [6, 0], roof.eaves),
      eaveWall('e', [6, 0], [6, 4], roof.eaves),
      eaveWall('n', [6, 4], [0, 4], roof.eaves),
      eaveWall('w', [0, 4], [0, 0], roof.eaves)
    ].map((wall) => ({ ...wall, floor: 'g' })),
    rooms: [{ id: 'cabin', name: 'Cabin', boundary: ['s', 'e', 'n', 'w'], floor: 'g' }],
    openings: [...openings],
    ...extra
  }
}

/** The steep cabin: eaves at 2.40 m on the walls' lines, 45 degrees, 0.50 m overhang. Its edge stands at 2.40 - 0.65 = 1.75 m. */
export const STEEP: EaveCabinRoof = { eaves: 2.4, pitch: 45, overhang: 0.5 }

/** The shallow cabin: eaves at 2.60 m, 30 degrees, 0.30 m overhang. Its edge stands at 2.60 - 0.45 × tan 30° = 2.34 m. */
export const SHALLOW: EaveCabinRoof = { eaves: 2.6, pitch: 30, overhang: 0.3 }

/** The cabin whose roof meets its walls' outside faces at 2.10 m: eaves 2.25 m, 45 degrees, no overhang. */
export const LOW_EAVES: EaveCabinRoof = { eaves: 2.25, pitch: 45, overhang: 0 }

/** The 50 degree cabin: eaves 2.50 m, 0.60 m overhang. Its edge stands at 2.50 - 0.75 × tan 50° = 1.61 m. */
export const FIFTY: EaveCabinRoof = { eaves: 2.5, pitch: 50, overhang: 0.6 }
