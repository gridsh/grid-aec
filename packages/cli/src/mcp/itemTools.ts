/**
 * The items' tools (CNT-45): `grid_add_item` puts a fixture or a piece of furniture against a
 * side of a room, its turn worked out, or at a point; `grid_move_item` moves or turns one;
 * `grid_remove_item` takes items out; `grid_furnish_rooms` (CNT-61) furnishes rooms with their usual sets; `grid_lay_seats`
 * (CNT-65) lays seat rows out along a room's edge, with aisles. Each goes through `writeChange`, as every change does, and
 * answers with the room the item stands in and what Grid's checks say of it. The words are rooms
 * text's own (`item tub bath in bathroom against north, at west`); the changes are `edit/items.ts`.
 * CNT-70: `grid_add_item` puts a light in every room or the rooms named (`edit/lights.ts`).
 */
import { hangsFromCeiling, limit } from '@ongrid/floorplan/geometry'
import { RUN_CORNERS, RUN_LEGS_MAX, RUN_UNIT_KINDS, RunSchema, type Run } from '@ongrid/floorplan/types/floorplan'
import { ITEM_CORNERS, ITEM_SIDES, type ItemCorner, type ItemSide, type RowWords } from '@ongrid/floorplan/rooms'
import { NAME_MAX, PARTS_MAX } from '../command/planText'
import { PathRefused } from '../fs/projectFiles'
import { addItem, moveItem, removeItems, type DeckRequest, type ItemPlace } from '../edit/items'
import { DECK_SIDES, type DeckSide } from '@ongrid/floorplan/types/floorplan'
import { addFixtureSet, typicalRoomOf } from '../edit/fixtureSets'
import { libraryFor } from '../library/office'
import { FLOOR_ARG, roomIdOr, BOOLEAN, DECIMAL_IN_ARG, NUMBER, floorArg, ID_MAX, ID_PATTERN, listSchema, NULLABLE_STRING, objectSchema, PLAN_ARG, planFileOf, projectOf, roomArg, STRING, ToolRefusal, type ArgSpecs, type GridTool, type ToolContext } from './toolkit'
import { furnishRooms, USUAL_SETS } from '../edit/furnish'
import { laySeats, SEAT_ROWS_MOST, SEAT_SIDES, SEATS_MOST, type SeatSide } from '../edit/seatRows'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'
import { readSet } from './factsTool'
import { addLights, hungFromCeiling, lightKindOf } from '../edit/lights'

const PLACE_ARGS: ArgSpecs = {
  room: { type: 'string', id: true, description: 'The room it stands in, whose side against names. With x and y, only to say its floor.', examples: ['bathroom', 'bed1'] },
  against: { type: 'string', enum: ITEM_SIDES, description: 'The side of room its back stands against (north is up): it faces into the room.', examples: ['north'] },
  end: { type: 'string', enum: ITEM_SIDES, description: 'With against: the end it goes to, as rooms text says "at west"; centred when left out.', examples: ['west'] },
  from: { type: 'string', enum: ITEM_SIDES, description: 'With against and distance: the end measured from, "0.3 from west".', examples: ['west'] },
  distance: { type: 'number', length: true, description: 'With from: metres from that end to its nearer edge.', examples: [0.3], minimum: 0, maximum: 1000 },
  full_width: { type: 'boolean', description: 'With against: as wide as that side, a built-in wardrobe.', examples: [true] },
  x: { type: 'number', length: true, description: 'In place of against: its middle on the drawing, in metres, with y.', examples: [2.5], minimum: -limit('largest'), maximum: limit('largest') },
  y: { type: 'number', length: true, description: 'In place of against: its middle on the drawing, in metres, with x.', examples: [1.2], minimum: -limit('largest'), maximum: limit('largest') },
  turn: { type: 'number', description: 'With x and y: degrees counter-clockwise; 0 puts its back to -y, 90 to +x, 180 to +y, 270 to -x.', examples: [0, 90], minimum: -360, maximum: 360 },
  floor: { ...FLOOR_ARG, description: 'With x and y: a floor id from the plan\'s "floors". The ground floor, or room\'s, when left out.', examples: ['first'] },
}

/** The corner and the gap an item is placed with: grid_add_item only. */
const CORNER_ARGS: ArgSpecs = {
  corner: { type: 'string', enum: ITEM_CORNERS, description: 'Room corner: back on the first side named, or against.' },
  gap: { type: 'number', length: true, description: 'Metres between wall face and item; 0 if left out.', minimum: 0, maximum: 1000 },
}

const ITEM_OUTPUT = {
  ...EDIT_OUTPUT,
  properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), item: STRING, fits: BOOLEAN, notPlaced: listSchema(STRING), worthALook: listSchema(objectSchema({ code: STRING, id: STRING, message: STRING })) },
}

/** An out path outside the project is refused before the item is placed, whatever the plan holds. */
function outFirst(context: ToolContext, args: Record<string, unknown>): void {
  const out = args['out']
  if (typeof out !== 'string') return
  try {
    projectOf(context).resolve(out)
  } catch (error) {
    if (error instanceof PathRefused) throw new ToolRefusal(error.message, { cause: error })
    throw error
  }
}

/** The place from the call's arguments, each only when given. */
function placeOf(args: Record<string, unknown>): ItemPlace {
  const side = (key: string): ItemSide | undefined => args[key] as ItemSide | undefined
  const x = args['x'] as number | undefined
  const y = args['y'] as number | undefined
  if ((x === undefined) !== (y === undefined)) throw new ToolRefusal(`Give x and y together: an item's middle is both. Only ${x === undefined ? 'y' : 'x'} was given.`)
  if ((args['from'] === undefined) !== (args['distance'] === undefined)) throw new ToolRefusal('Give from and distance together: "0.3 from west" is both.')
  return {
    ...(args['room'] === undefined ? {} : { room: args['room'] as string }),
    ...(side('against') === undefined ? {} : { against: side('against')! }),
    ...(side('end') === undefined ? {} : { end: side('end')! }),
    ...(side('from') === undefined ? {} : { from: { side: side('from')!, distance: args['distance'] as number } }),
    ...(args['full_width'] === true ? { fullWidth: true } : {}),
    ...(args['corner'] === undefined ? {} : { corner: args['corner'] as ItemCorner }),
    ...(args['gap'] === undefined ? {} : { gap: args['gap'] as number }),
    ...(x === undefined || y === undefined ? {} : { at: [x, y] as const }),
    ...(args['turn'] === undefined ? {} : { turn: args['turn'] as number }),
    ...(args['floor'] === undefined ? {} : { floor: args['floor'] as string }),
  }
}

/** CNT-62: its curve, stools and pass from the call's arguments, each only when given. */
function shapeOf(args: Record<string, unknown>): { curve?: { radius: number; centre?: 'behind' | 'front' }; stools?: number; pass?: string; shelving?: { shelves: number; sides?: 1 | 2 }; hollow?: { depth: number; water?: number; coping?: number }; run?: Run; deck?: DeckRequest } {
  // CNT-69: a pool, a tank or a pit set into the floor, at its footprint.
  const hollow = args['hollow'] as number | undefined
  const water = args['water'] as number | undefined
  const coping = args['coping'] as number | undefined
  if (hollow === undefined && (water !== undefined || coping !== undefined)) throw new ToolRefusal('water and coping describe a hollow set into the floor: give hollow, its depth, too.')
  const radius = args['curve'] as number | undefined
  const centre = args['curve_centre'] as 'behind' | 'front' | undefined
  if (radius === undefined && centre !== undefined) throw new ToolRefusal('curve_centre says where a curve\'s centre lies: give curve, its radius, too.')
  const stools = args['stools'] as number | undefined
  if (stools !== undefined && !Number.isInteger(stools)) throw new ToolRefusal(`stools is a whole number, not ${stools}.`)
  return {
    ...(radius === undefined ? {} : { curve: { radius, ...(centre === undefined ? {} : { centre }) } }),
    ...(stools === undefined ? {} : { stools }),
    ...(args['pass'] === undefined ? {} : { pass: args['pass'] as string }),
    ...shelvingOf(args),
    ...(hollow === undefined ? {} : { hollow: { depth: hollow, ...(water === undefined ? {} : { water }), ...(coping === undefined ? {} : { coping }) } }),
    ...(args['run'] === undefined ? {} : { run: runOf(args['run']) }),
    ...deckOf(args),
  }
}

/** CNT-68: its shelves and sides from the call's arguments, only when given. */
function shelvingOf(args: Record<string, unknown>): { shelving?: { shelves: number; sides?: 1 | 2 } } {
  const shelves = args['shelves'] as number | undefined
  const double = args['double_sided'] as boolean | undefined
  if (shelves === undefined) {
    if (double !== undefined) throw new ToolRefusal('double_sided says which sides its shelves are on: give shelves, how many high, too.')
    return {}
  }
  if (!Number.isInteger(shelves)) throw new ToolRefusal(`shelves is a whole number, not ${shelves}.`)
  return { shelving: { shelves, ...(double === undefined ? {} : { sides: double ? 2 : 1 }) } }
}

/** CNT-73: a run of fitted units as the plan file holds it, or refused with the field that is wrong. */
function runOf(value: unknown): Run {
  const read = RunSchema.safeParse(value)
  if (read.success) return read.data
  const first = read.error.issues[0]!
  throw new ToolRefusal(`run.${first.path.join('.')}: ${first.message}.`)
}

/** CNT-77: a deck's joists, posts and steps from the call's arguments, only when given. */
function deckOf(args: Record<string, unknown>): { deck?: DeckRequest } {
  const side = args['steps'] as DeckSide | undefined
  const width = args['steps_width'] as number | undefined
  if (side === undefined && width !== undefined) throw new ToolRefusal('steps_width is the width of a deck\'s steps: give steps, the side they go down from, too.')
  const deck: DeckRequest = {
    ...(args['joists'] === undefined ? {} : { joists: args['joists'] as number }),
    ...(args['posts'] === undefined ? {} : { posts: args['posts'] as number }),
    ...(side === undefined ? {} : { steps: { side, ...(width === undefined ? {} : { width }) } }),
  }
  return Object.keys(deck).length === 0 ? {} : { deck }
}

/** CNT-47: the row from the call's arguments, or undefined for one item. */
function rowOf(args: Record<string, unknown>): RowWords | undefined {
  const count = args['repeat'] as number | undefined
  if (count === undefined) {
    const stray = ['every', 'rows', 'row_every', 'behind'].filter((key) => args[key] !== undefined)
    if (stray.length > 0) throw new ToolRefusal(`${stray.join(', ')} lay out a row: give repeat, how many side by side, too.`)
    return undefined
  }
  if (args['rows'] === undefined && (args['row_every'] !== undefined || args['behind'] !== undefined)) throw new ToolRefusal('row_every and behind lay out rows: give rows, how many, too.')
  const whole = (key: string): number => {
    const n = args[key] as number
    if (!Number.isInteger(n)) throw new ToolRefusal(`${key} is a whole number, not ${n}.`)
    return n
  }
  return {
    count: whole('repeat'),
    ...(args['every'] === undefined ? {} : { every: args['every'] as number }),
    ...(args['rows'] === undefined ? {} : { rows: whole('rows') }),
    ...(args['row_every'] === undefined ? {} : { rowEvery: args['row_every'] as number }),
    ...(args['behind'] === true ? { behind: true } : {}),
  }
}

export const addItemTool: GridTool = {
  name: 'grid_add_item',
  title: 'Add a fixture, furniture or a point',
  hint: 'change-plan',
  description:
    'Use this when the person asks for a fixture or a piece of furniture against a wall of a room: "a bath along the north wall, in the west corner", "a WC 0.3 m from the west end of the south wall", "a built-in wardrobe the full width of the east wall", or for a point: "an extinguisher by the stair door", "a spawn point here". '
    + 'Give name (a library entry such as bath, wc, double-bed, wardrobe, sofa-3, rack, seat, pew, fume-cupboard; grid_measure what=library lists them; or a kind: toilet, basin, shower, bath, kitchen-run, bed, table, chair, sofa, storage, armchair, stool, desk, rug, plant, and the equipment rack, generator, pump, tank, seat, pew, altar, fume-cupboard, lab-bench, safety-shower, kennel, exam-table, clinical-sink, pendant, or equipment for any other thing, given its width, depth, height and label; the bathroom\'s bidet, urinal, vanity, double-basin, towel-radiator, shower-screen; the kitchen\'s sink, hob, oven, fridge (and fridge-freezer), tall-unit, wall-unit and a commercial kitchen\'s range, fryer, prep-table, dishwasher, hood, drawn with their label; a plain word such as WC, loo or tub is read as its kind; and the points extinguisher, aed, call-point, first-aid, sensor, desk-point, spawn, camera and the fire and wayfinding set you-are-here, hose-reel, fire-door, exit, refuge, assembly-point, each placed at x and y, on a wall or outside, and drawn with its symbol and keyed), room and against: its back goes on that side\'s inside face and its turn is worked out, so it faces into the room. end puts it in a corner, from and distance that far from one, full_width makes it the length of the side; centred otherwise. corner and gap put it in a corner, off the wall; clear floor in front cut short is warned in worthALook with the room needed. Or give x and y (its middle) and turn. '
    + 'Lights, points too, exported to a GLB as lights (KHR_lights_punctual) and to IFC as light fixtures: every_room=true puts one in every room (of floor, when given; outdoor spaces and rooms holding one already left out), rooms in the rooms named, room alone in that room: a ceiling light or a pendant light at the room\'s middle, hung from its ceiling (elevation the room\'s height less its own), a wall light against the side against names at its library height (1.8 m). A ceiling light or pendant light at x and y with no elevation hangs from its room\'s ceiling too. '
    + 'Counters and joinery: counter (bar-counter a bar), bench and joinery; curve bends one to a radius, stools sets stools along its front, pass names the opening it stands in as a serving pass. Shelving (shelving, shelving-double): width its run\'s length, shelves how many high, double_sided for both faces; grid_measure what=shelving totals the shelf metres. '
    + 'A pool, a pit or a tank set into the floor: pool, pit (or tank) with hollow, its depth, and water and coping; never a sunken room drawn inside another. A shaped outline is hollow.outline in the plan file. '
    + 'A kitchen run that turns its corners (an L or a U), with its units, worktop, plinth and cornice: run, on the first leg placed against its wall. '
    + 'A deck (deck) at x and y, height the top of its boards; grid_measure what=deck counts it. '
    + 'A garden\'s things: fountain, pergola (posts, beams and slats; things stand under it), planter and garden-bench, placed at x and y in a garden, a courtyard or the open, never as walls. '
    + 'width, depth, height, elevation, clearance and label are its own figures in place of the entry\'s; elevation hangs it above the floor (a wall unit, a hood, a wall-hung WC): drawn dashed above the cut from 1 m up, and in its height checked against what stands under it; a kind with no size is Grid\'s first entry of that kind. facts gives it facts of the person\'s own (an extinguisher\'s type and service date). It answers with the room it stands in and whether it fits (a wall it runs into, an item it stands in, the clear floor kept on a side of one that something blocks; a point is in no one\'s way). Rooms text writes the same: item tub bath in bathroom against north, at west. '
    + 'repeat lays out that many side by side along their backs, every metres apart (their width unstated), and rows that many rows, row_every apart, in front of the first (behind with behind, at a point): 200 racks, 1,800 seats or a bank of kennels in one call, ids <id>-<n> or <id>-<row>-<n>; rooms text writes the same with row r rack in hall against north, repeat 20, 10 rows every 2.4. '
    + 'A room\'s usual fixtures in one call: name a typical room (kitchen, bathroom, shower-room, cloakroom, or the office\'s own) with room and no against, x or y, and each of its items is set out against a side of that room where Grid\'s checks find it clear of the walls, the doors and the other fixtures, a smaller one of the same thing (a shower for a bath, a 2.4 m kitchen run for a 3 m one) when it fits nowhere; a kind the room holds already is not added again, and notPlaced lists what fits nowhere. '
    + 'Do not use to set a typical room out at a point as it is drawn (grid_place_item), or to move or take out an item already placed (grid_move_item, grid_remove_item). It replaces the plan file unless out is given. Lengths are metres, or text with their unit.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    name: { type: 'string', id: true, required: true, description: 'A library entry (bath, wc, double-bed, wardrobe), a kind (toilet, storage), or with room alone a typical room (kitchen, bathroom) whose usual fixtures are set out in it.', examples: ['bath', 'wardrobe', 'toilet', 'kitchen'] },
    id: { type: 'string', id: true, description: 'Its id. Unstated, its name, made unique.', examples: ['tub', 'robe-1'] },
    label: { type: 'string', maxLength: NAME_MAX, description: 'What the drawing calls it, in place of the entry\'s label.', examples: ['Bath 1700', 'Built-in wardrobe'] },
    ...PLACE_ARGS,
    ...CORNER_ARGS,
    width: { type: 'number', length: true, description: 'Its own width along its back, in metres, with depth.', examples: [1.7], minimum: 0.01, maximum: 100 },
    depth: { type: 'number', length: true, description: 'Its own depth from its back to its front, in metres; with full_width, alone.', examples: [0.7], minimum: 0.01, maximum: 100 },
    height: { type: 'number', length: true, description: 'Its own height, in metres: from the floor, or with elevation from its underside.', examples: [0.55], minimum: 0.01, maximum: 100 },
    elevation: { type: 'number', length: true, description: 'How high its underside hangs above the floor, in metres: a wall unit 1.45, a wall-hung WC 0.2. Its height is then its own. Unstated, its library entry\'s, else on the floor.', examples: [1.45, 0.2], minimum: 0, maximum: 100 },
    clearance: { type: 'number', length: true, description: 'The clear floor it keeps in front of it, in metres (0 for none).', examples: [0.7], minimum: 0, maximum: 100 },
    clear_back: { type: 'number', length: true, description: 'The clear floor it keeps behind it, as wide as it is, in metres.', examples: [0.6], minimum: 0, maximum: 100 },
    clear_left: { type: 'number', length: true, description: 'The clear floor it keeps at its own left (facing out of its front), as deep as it is, in metres.', examples: [0.9], minimum: 0, maximum: 100 },
    clear_right: { type: 'number', length: true, description: 'The clear floor it keeps at its own right (facing out of its front), as deep as it is, in metres.', examples: [0.9], minimum: 0, maximum: 100 },
    repeat: { type: 'number', description: 'How many to lay out side by side in a row, along their backs from the first one\'s left. One item when left out.', examples: [20], minimum: 1, maximum: PARTS_MAX },
    every: { type: 'number', length: true, description: 'With repeat: metres from one middle to the next along the row. Their width, so they touch, when left out.', examples: [0.6, 0.55], minimum: 0.01, maximum: 100 },
    rows: { type: 'number', description: 'With repeat: how many rows, each in front of the last.', examples: [10], minimum: 1, maximum: PARTS_MAX },
    row_every: { type: 'number', length: true, description: 'With rows: metres from one row to the next. Their depth and the clear floor in front, the aisle, when left out.', examples: [2.4, 0.9], minimum: 0.01, maximum: 1000 },
    behind: { type: 'boolean', description: 'With rows, at a point: each row behind the last in place of in front of it.', examples: [true] },
    curve: { type: 'number', length: true, description: 'Bends it to a curve of this radius, metres to its middle line, its centre behind it: a curved bar or bench, width its length along the curve.', examples: [2.5], minimum: 0.01, maximum: 1000 },
    curve_centre: { type: 'string', enum: ['behind', 'front'], description: 'With curve: front puts the curve\'s centre in front of it, so it wraps round what it faces.', examples: ['front'] },
    stools: { type: 'number', description: 'How many stools stand along its front, a counter\'s or a bar\'s: drawn there and counted as seats.', examples: [6], minimum: 0, maximum: 200 },
    pass: { type: 'string', id: true, description: 'The opening it stands in as a serving pass: that opening is then a pass, no way through, and it does not block it.', examples: ['o-pass'] },
    shelves: { type: 'number', description: 'How many shelves high it is, a run of shelving\'s: its shelf metres are its width times its shelves times its sides.', examples: [6], minimum: 1, maximum: PARTS_MAX },
    double_sided: { type: 'boolean', description: 'With shelves: true for shelves on its front and back, a double-sided run; one side when left out.', examples: [true] },
    every_room: { type: 'boolean', description: 'With a light (ceiling-light, pendant-light, wall-light): one in every room of the plan, or of floor, outdoor spaces and rooms that hold one already left out; a ceiling light or pendant light at each room\'s middle hung from its ceiling, a wall light against the side against names.', examples: [true] },
    rooms: { type: 'array', description: 'With a light: the rooms to put one in, each as every_room does, by id.', examples: [['kitchen', 'living', 'bed1']], items: { id: true }, minItems: 1, maxItems: PARTS_MAX },
    hollow: { type: 'number', length: true, description: 'Sets it into the floor as a hollow this deep, metres from the floor to its bottom: a pool, a pit, a tank in the floor. It cuts the slab, is drawn with its water below the floor and its floor comes off the room\'s area. A pool or a pit needs it.', examples: [1.4], minimum: 0.01, maximum: 100 },
    water: { type: 'number', length: true, description: 'With hollow: metres of water over its bottom. Dry when left out.', examples: [1.3], minimum: 0, maximum: 100 },
    coping: { type: 'number', length: true, description: 'With hollow: metres its coping\'s top stands above the floor, for a raised edge. Flush when left out.', examples: [0.45], minimum: 0, maximum: 100 },
    run: {
      type: 'object',
      description: 'A run of fitted units, a kitchen\'s: the item is its first leg (width its length along its back, depth the run\'s), legs turn a right angle at the far end of the one before (in round a room\'s inside corner, out round an outside one), units stand along its back in order by width, and it states its worktop (thickness, overhang, stock), plinth height and cornice (the wall units\' depth). grid_schedule of=units and of=worktops read it.',
      examples: [{ legs: [{ length: 2.4 }], units: [{ width: 0.6, kind: 'drawers' }, { width: 0.8, kind: 'sink', cutout: [0.7, 0.45] }, { width: 1, kind: 'corner' }, { width: 0.6, kind: 'hob' }], worktop: { thickness: 0.04, stock: 3 }, plinth: 0.15 }],
      schema: {
        type: 'object',
        properties: {
          legs: { type: 'array', maxItems: RUN_LEGS_MAX, items: { type: 'object', properties: { length: { type: 'number' }, corner: { type: 'string', enum: [...RUN_CORNERS] } }, required: ['length'], additionalProperties: false } },
          units: { type: 'array', maxItems: PARTS_MAX, items: { type: 'object', properties: { width: { type: 'number' }, kind: { type: 'string', enum: [...RUN_UNIT_KINDS] }, label: { type: 'string', maxLength: NAME_MAX }, cutout: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 } }, required: ['width'], additionalProperties: false } },
          worktop: { type: 'object', properties: { thickness: { type: 'number' }, overhang: { type: 'number' }, stock: { type: 'number' } }, additionalProperties: false },
          plinth: { type: 'number' },
          cornice: { type: 'number' },
        },
        additionalProperties: false,
      },
      read: (value) => value,
    },
    joists: { type: 'number', length: true, description: 'A deck\'s joist spacing, metres.', examples: [0.4], minimum: 0.05, maximum: 10 },
    posts: { type: 'number', length: true, description: 'A deck\'s farthest post span, metres.', examples: [1.8], minimum: 0.1, maximum: 20 },
    steps: { type: 'string', enum: [...DECK_SIDES], description: 'A deck\'s steps: the side they go down from.', examples: ['front'] },
    steps_width: { type: 'number', length: true, description: 'With steps: their width, metres.', examples: [1.2], minimum: 0.1, maximum: 100 },
    facts: {
      type: 'object',
      description: 'Facts of the person\'s own the item carries, by name: text, a number, or true or false (an extinguisher\'s type, a sensor\'s address). grid_find, grid_count and grid_schedule of=items read them.',
      examples: [{ type: 'CO2', serviced: '2026-09' }, { address: 'S-14' }],
      schema: { type: 'object', properties: {}, additionalProperties: { type: ['string', 'number', 'boolean'], maxLength: NAME_MAX }, maxProperties: 30 },
      read: (value) => readSet(value),
    },
    out: OUT_ARG,
  },
  outputSchema: { ...ITEM_OUTPUT, properties: { ...ITEM_OUTPUT.properties, placed: listSchema(STRING) } },
  run(args, context) {
    outFirst(context, args)
    const project = projectOf(context)
    const file = planFileOf(project, args['plan'])
    const width = args['width'] as number | undefined
    const depth = args['depth'] as number | undefined
    if (width !== undefined && depth === undefined) throw new ToolRefusal("Give width with depth: the item's own size is both.")
    const row = rowOf(args)
    const clearSides = {
      ...(args['clear_back'] === undefined ? {} : { back: args['clear_back'] as number }),
      ...(args['clear_left'] === undefined ? {} : { left: args['clear_left'] as number }),
      ...(args['clear_right'] === undefined ? {} : { right: args['clear_right'] as number }),
    }
    return writeChange(context, args, (survey) => {
      const { library } = libraryFor(project, file, survey.plan)
      // CNT-48: a typical room named with a room and no place: its usual fixtures, each where it fits.
      const set = args['room'] !== undefined && args['against'] === undefined && args['corner'] === undefined && args['x'] === undefined && args['y'] === undefined ? typicalRoomOf(library, args['name'] as string) : undefined
      const roomId = args['room'] === undefined ? undefined : roomIdOr(survey.plan, args['room'] as string)
      if (set !== undefined) {
        const own = ['id', 'label', 'facts', 'width', 'depth', 'height', 'elevation', 'clearance', 'clear_back', 'clear_left', 'clear_right', 'end', 'from', 'distance', 'full_width', 'corner', 'gap', 'turn', 'floor', 'repeat', 'every', 'rows', 'row_every', 'behind', 'curve', 'curve_centre', 'stools', 'pass', 'shelves', 'double_sided', 'every_room', 'rooms', 'hollow', 'water', 'coping', 'run', 'joists', 'posts', 'steps', 'steps_width'].filter((key) => args[key] !== undefined)
        if (own.length > 0) throw new ToolRefusal(`${JSON.stringify(args['name'])} is a typical room of several items, each set out where it fits, so it takes no ${own.join(', ')}: give name and room alone, or add its items one by one.`)
        return addFixtureSet(survey, library, { name: args['name'] as string, room: roomId as string })
      }
      const floor = floorArg(survey.plan, args['floor'])
      // CNT-70: a light in every room, in the rooms named, or a ceiling light or pendant named with a room alone, at its middle.
      const light = lightKindOf(survey.plan, library, args['name'] as string)
      const alone = light !== null && hangsFromCeiling(light) && args['room'] !== undefined && args['against'] === undefined && args['corner'] === undefined && args['x'] === undefined && args['y'] === undefined
      if (args['every_room'] === true || args['rooms'] !== undefined || alone) {
        if (args['every_room'] === true && (args['rooms'] !== undefined || args['room'] !== undefined)) throw new ToolRefusal('every_room lights every room: give it without room or rooms, or name the rooms in rooms alone.')
        if (args['rooms'] !== undefined && args['room'] !== undefined) throw new ToolRefusal('Give room for one light or rooms for several, not both.')
        const own = ['id', 'x', 'y', 'turn', 'end', 'from', 'distance', 'full_width', 'corner', 'gap', 'repeat', 'every', 'rows', 'row_every', 'behind', 'curve', 'curve_centre', 'stools', 'pass', 'clearance', 'clear_back', 'clear_left', 'clear_right'].filter((key) => args[key] !== undefined)
        if (own.length > 0) throw new ToolRefusal(`A light in each room is placed by its room, its id made from it, so it takes no ${own.join(', ')}.`)
        if (width === undefined && depth !== undefined) throw new ToolRefusal("Give depth with width: a light's own size is both.")
        const rooms = args['rooms'] !== undefined ? (args['rooms'] as string[]).map((room) => roomArg(survey.plan, room, 'each item of rooms')) : args['room'] !== undefined ? [roomArg(survey.plan, args['room'])] : undefined
        return addLights(survey, library, {
          name: args['name'] as string,
          ...(rooms === undefined ? {} : { rooms }),
          ...(floor === undefined ? {} : { floor }),
          ...(args['against'] === undefined ? {} : { against: args['against'] as ItemSide }),
          ...(args['label'] === undefined ? {} : { label: (args['label'] as string).normalize('NFC') }),
          ...(width !== undefined && depth !== undefined ? { size: [width, depth] as const } : {}),
          ...(args['height'] === undefined ? {} : { height: args['height'] as number }),
          ...(args['elevation'] === undefined ? {} : { elevation: args['elevation'] as number }),
          ...(args['facts'] === undefined ? {} : { facts: args['facts'] as Record<string, string | number | boolean> }),
        })
      }
      // CNT-70: a ceiling light or a pendant with no elevation hangs from its room's ceiling.
      return addItem(survey, library, hungFromCeiling(survey.plan, library, {
        name: args['name'] as string,
        ...(args['id'] === undefined ? {} : { id: args['id'] as string }),
        ...(args['label'] === undefined ? {} : { label: (args['label'] as string).normalize('NFC') }),
        ...(width !== undefined && depth !== undefined ? { size: [width, depth] as const } : {}),
        ...(width === undefined && depth !== undefined ? { depth } : {}),
        ...(args['height'] === undefined ? {} : { height: args['height'] as number }),
        ...(args['elevation'] === undefined ? {} : { elevation: args['elevation'] as number }),
        ...(args['clearance'] === undefined ? {} : { clearance: args['clearance'] as number }),
        ...(Object.keys(clearSides).length === 0 ? {} : { clearSides }),
        ...(row === undefined ? {} : { row }),
        ...(args['facts'] === undefined ? {} : { facts: args['facts'] as Record<string, string | number | boolean> }),
        ...shapeOf(args),
        ...placeOf(args),
        ...(roomId === undefined ? {} : { room: roomId }),
        ...(floor === undefined ? {} : { floor }),
      }))
    })
  },
}

export const moveItemTool: GridTool = {
  name: 'grid_move_item',
  title: 'Move or turn a fixture or furniture',
  hint: 'change-plan',
  description:
    'Use this when the person asks to move, turn or re-place a fixture or a piece of furniture already in the plan: "put the sofa against the east wall instead", "move the desk 0.5 m north", "turn the bed to face the window", "move the WC into the other bathroom", "a second seating layout". '
    + 'Name it by id (grid_view and grid_find of=item list them), then give where it goes: room and against (with end, from and distance, or full_width) as grid_add_item takes them, x and y with turn, turn alone to turn it where it stands, or dx and dy to move it by a distance. It keeps its kind, size and height. '
    + 'It answers with where it now stands and whether it fits. Do not move a door or a wall to clear an item: move the item. Do not use to add an item (grid_add_item) or take one out (grid_remove_item). It replaces the plan file unless out is given. Lengths are metres, or text with their unit.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    id: { type: 'string', id: true, required: true, description: 'The item to move.', examples: ['sofa-3', 'tub'] },
    ...PLACE_ARGS,
    dx: { type: 'number', length: true, description: 'With dy: metres to move it east (+) or west (-).', examples: [0.5], minimum: -1000, maximum: 1000 },
    dy: { type: 'number', length: true, description: 'With dx: metres to move it north (+) or south (-).', examples: [0], minimum: -1000, maximum: 1000 },
    out: OUT_ARG,
  },
  outputSchema: ITEM_OUTPUT,
  run(args, context) {
    outFirst(context, args)
    const dx = args['dx'] as number | undefined
    const dy = args['dy'] as number | undefined
    if ((dx === undefined) !== (dy === undefined)) throw new ToolRefusal('Give dx and dy together (0 for no move that way).')
    const place = placeOf(args)
    return writeChange(context, args, (survey) => {
      const floor = floorArg(survey.plan, args['floor'])
      return moveItem(survey, { id: args['id'] as string, ...place, ...(place.room === undefined ? {} : { room: roomIdOr(survey.plan, place.room) }), ...(floor === undefined ? {} : { floor }), ...(dx !== undefined && dy !== undefined ? { by: [dx, dy] as const } : {}) })
    })
  },
}

export const removeItemTool: GridTool = {
  name: 'grid_remove_item',
  title: 'Take out fixtures or furniture',
  hint: 'change-plan',
  description:
    'Use this when the person asks to take a fixture or a piece of furniture out of the plan: "remove the second WC", "take the sofa out", "clear the lounge to lay it out again". '
    + 'Give ids (grid_view and grid_find of=item list them), or room to take out every item standing in that room. It answers with what it took out. '
    + 'Do not use to move an item (grid_move_item), or to take out a wall, a room or an opening. It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    ids: { type: 'array', description: 'The items to take out, by id.', examples: [['wc-2'], ['sofa-3', 'table-1']], items: { id: true }, minItems: 1, maxItems: 500 },
    room: { type: 'string', id: true, description: 'A room to clear: every item standing in it is taken out.', examples: ['lounge'] },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), removed: listSchema(STRING) } },
  run(args, context) {
    outFirst(context, args)
    if (args['ids'] === undefined && args['room'] === undefined) throw new ToolRefusal('Give ids, the items to take out, or room, a room to clear.')
    return writeChange(context, args, (survey) => removeItems(survey, { ...(args['ids'] === undefined ? {} : { ids: args['ids'] as string[] }), ...(args['room'] === undefined ? {} : { room: roomIdOr(survey.plan, args['room'] as string) }) }))
  },
}

/** CNT-61: the most rooms one furnishing names. */
const FURNISH_ROOMS_MOST = 500

export const furnishRoomsTool: GridTool = {
  name: 'grid_furnish_rooms',
  title: 'Furnish rooms with their usual sets',
  hint: 'change-plan',
  description:
    'Use this when the person asks to furnish a plan or several rooms at once: "furnish the house", "put beds in the bedrooms and fit out the bathrooms and the kitchen", "furnish bed1 and the living room". '
    + `Each room in rooms, or when rooms is left out every room whose use has a usual set and that holds no item yet, takes a typical room's set from the library: a bedroom ${USUAL_SETS.bedroom!.join(' (then ')}), a bathroom ${USUAL_SETS.bathroom!.join(' (then ')}), a toilet ${USUAL_SETS.toilet!.join(', ')}, a kitchen ${USUAL_SETS.kitchen!.join(', ')}, a living room ${USUAL_SETS.living!.join(', ')} and a dining room ${USUAL_SETS.dining!.join(', ')}; sets names another typical room for a room (an office's own among them). `
    + 'A set is placed as it is drawn, its back against a side of the room (centred, then at each end), where Grid\'s fit checks find every item clear of the walls, the doors and the other items; a set of fixtures that fits nowhere so is set out item by item against the sides, and furniture that fits nowhere is left out and said why. Kinds a room holds already are left out of its set. It answers room by room with the set, where it went and what was left out. '
    + 'Do not use for one item or a list of them at points (grid_place_item items), or for desks or seats repeated at a pitch (grid_fill_room). Sizes are the library\'s, in metres. It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    rooms: { type: 'array', description: 'The rooms to furnish, by id. Left out, every room whose use has a usual set and that holds no item yet.', examples: [['bed1', 'bed2', 'bath', 'kitchen', 'living']], items: { id: true }, minItems: 1, maxItems: FURNISH_ROOMS_MOST },
    sets: {
      type: 'object',
      description: 'A typical room\'s name for a room, by the room\'s id, in place of its use\'s usual set: {"bed3": "single-bedroom", "study": "double-bedroom"}. grid_measure what=library lists them.',
      examples: [{ bed3: 'single-bedroom' }],
      schema: { type: 'object', properties: {}, additionalProperties: { type: 'string', pattern: ID_PATTERN, maxLength: ID_MAX }, maxProperties: FURNISH_ROOMS_MOST },
      read: (value) => {
        const entries = Object.entries(value as Record<string, unknown>)
        if (entries.length > FURNISH_ROOMS_MOST) throw new ToolRefusal(`sets names at most ${FURNISH_ROOMS_MOST} rooms.`)
        for (const [room, set] of entries) if (typeof set !== 'string' || set === '') throw new ToolRefusal(`sets gives each room a typical room's name: ${JSON.stringify(room)} has none.`)
        return Object.fromEntries(entries)
      },
    },
    out: OUT_ARG,
  },
  outputSchema: {
    ...EDIT_OUTPUT,
    properties: {
      ...(EDIT_OUTPUT['properties'] as Record<string, unknown>),
      placed: listSchema(STRING),
      fits: BOOLEAN,
      notFurnished: listSchema(STRING),
      rooms: listSchema(objectSchema({ room: STRING, set: NULLABLE_STRING, how: { type: 'string', enum: ['as-drawn', 'item-by-item', 'not-furnished'] }, placed: listSchema(STRING) })),
    },
  },
  run(args, context) {
    outFirst(context, args)
    const project = projectOf(context)
    const file = planFileOf(project, args['plan'])
    return writeChange(context, args, (survey) => {
      const { library, problems } = libraryFor(project, file, survey.plan)
      const rooms = args['rooms'] === undefined ? undefined : (args['rooms'] as string[]).map((room) => roomArg(survey.plan, room, 'each item of rooms'))
      const sets = args['sets'] === undefined ? undefined : Object.fromEntries(Object.entries(args['sets'] as Record<string, string>).map(([room, set]) => [roomArg(survey.plan, room, 'each room of sets'), set]))
      return furnishRooms(survey, library, { ...(rooms === undefined ? {} : { rooms }), ...(sets === undefined ? {} : { sets }) }, problems)
    })
  },
}

/** CNT-65: a point written `x,y`, in metres. */
function centreArg(text: string): readonly [number, number] {
  const parts = text.split(',').map((p) => p.trim())
  const point = parts.map(Number)
  if (parts.length !== 2 || parts.some((p) => p === '') || !point.every((v) => Number.isFinite(v) && Math.abs(v) <= limit('largest'))) throw new ToolRefusal('centre takes a point written x,y, in metres (12.5,30).')
  return [point[0]!, point[1]!]
}

export const laySeatsTool: GridTool = {
  name: 'grid_lay_seats',
  title: 'Lay out seat rows along a room\'s edge',
  hint: 'change-plan',
  description:
    'Use this when a hall, a lecture room, an auditorium, a lounge or a stand needs its rows of seats: "fill the stalls with seats facing the stage, two aisles", "curved rows round the platform, 0.95 m apart", "how many seats fit in the lounge at 0.55 m a seat". '
    + 'Give room and the edge the rows follow and face: front (a side of the room: straight rows parallel to it), wall (a wall\'s id: straight rows along a straight wall, rows curved round a curved wall\'s centre) or centre ("x,y": rows curved round that point, all round it when it is inside the room; radius is the first row\'s distance from it). '
    + 'seat_width and seat_depth (the library\'s seat when left out), row_spacing (back to back), aisles (how many cut across the rows, evenly spaced and lined up row behind row) and aisle (their width), side_clear (kept clear of the walls) and front_clear (the first row from the edge) are your figures; Grid\'s own, not a code\'s, when left out, said in guessed. '
    + 'Seats are left out where they would stand outside the room, on the floor kept in front of a door, on a column or on an item already there. Each seat is a plain seat item, <group>-<row>-<n> from the front row and the left, drawn, counted and checked as any other; laying the group out again replaces it. '
    + 'It answers with how many seats in how many rows and blocks, and the seats in the room, on its floor and in the plan once they are in (as grid_measure what=seats counts them). '
    + 'Do not use for desks or tables at a pitch (grid_fill_room), one item or a short row of them (grid_add_item with repeat), or parking bays (grid_place_bays). It replaces the plan file unless out is given. Lengths are metres.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    room: { type: 'string', id: true, required: true, description: 'The room the seats go in.', examples: ['stalls', 'lecture-1'] },
    group: { type: 'string', id: true, description: 'The seats\' ids are <group>-<row>-<n>; <room>-seat when left out. Laying a group out again replaces its seats.', examples: ['stalls-seat', 'balcony'] },
    front: { type: 'string', enum: SEAT_SIDES, description: 'The side of the room the rows follow and face (north is up the drawing): straight rows parallel to it.', examples: ['north'] },
    wall: { type: 'string', id: true, description: 'In place of front: the wall the rows follow and face, straight or curved; a curved one\'s rows curve round its centre.', examples: ['stage-edge'] },
    centre: { type: 'string', maxLength: 60, description: 'In place of front or wall: "x,y", the point the rows curve round and face, in metres.', examples: ['20,35'] },
    radius: { type: 'number', length: true, description: 'With centre: the first row\'s front from it, in place of front_clear.', examples: [6], minimum: 0.1, maximum: 1000 },
    seat_width: { type: 'number', length: true, description: 'A seat\'s width along its row, middle to middle.', examples: [0.5, 0.55], minimum: 0.2, maximum: 5 },
    seat_depth: { type: 'number', length: true, description: 'A seat\'s depth, back to front.', examples: [0.6], minimum: 0.2, maximum: 5 },
    row_spacing: { type: 'number', length: true, description: 'From one row\'s back to the next row\'s back; at least seat_depth.', examples: [0.9, 1.05], minimum: 0.2, maximum: 10 },
    aisles: { type: 'number', description: 'How many aisles cut across the rows, evenly spaced over the room. None when left out.', examples: [2], minimum: 0, maximum: 50 },
    aisle: { type: 'number', length: true, description: 'Each aisle\'s width.', examples: [1.2], minimum: 0.2, maximum: 20 },
    side_clear: { type: 'number', length: true, description: 'The floor kept clear between the seats and the walls (0 for none).', examples: [1.2, 0], minimum: 0, maximum: 50 },
    front_clear: { type: 'number', length: true, description: 'The first row\'s front from the edge the rows follow.', examples: [2.5], minimum: 0, maximum: 200 },
    rows: { type: 'number', description: 'At most this many rows, from the front.', examples: [20], minimum: 1, maximum: SEAT_ROWS_MOST },
    count: { type: 'number', description: `At most this many seats, row by row from the front. As many as fit, up to ${SEATS_MOST}, when left out.`, examples: [1800], minimum: 1, maximum: SEATS_MOST },
    label: { type: 'string', maxLength: NAME_MAX, description: 'What the drawing calls each seat.', examples: ['Stalls seat'] },
    out: OUT_ARG,
  },
  outputSchema: {
    ...EDIT_OUTPUT,
    properties: {
      ...(EDIT_OUTPUT['properties'] as Record<string, unknown>),
      seats: NUMBER,
      group: STRING,
      first: STRING,
      last: STRING,
      rows: NUMBER,
      perRow: listSchema(NUMBER),
      blocks: NUMBER,
      removed: NUMBER,
      leftOut: objectSchema({ door: NUMBER, column: NUMBER, item: NUMBER }),
      counts: objectSchema({ room: objectSchema({ id: STRING, seats: NUMBER }), floor: objectSchema({ id: STRING, seats: NUMBER }), plan: { type: 'number', description: 'The seats in the whole plan. A count.' } }),
    },
  },
  run(args, context) {
    outFirst(context, args)
    for (const key of ['aisles', 'rows', 'count']) {
      const n = args[key] as number | undefined
      if (n !== undefined && !Number.isInteger(n)) throw new ToolRefusal(`${key} is a whole number, not ${n}.`)
    }
    const centre = args['centre'] === undefined ? undefined : centreArg(args['centre'] as string)
    const given = <T>(key: string, as: string = key): { [k: string]: T } => (args[key] === undefined ? {} : { [as]: args[key] as T })
    return writeChange(context, args, (survey) =>
      laySeats(survey, {
        room: roomArg(survey.plan, args['room'] as string, 'room'),
        ...given<string>('group'),
        ...given<SeatSide>('front'),
        ...given<string>('wall'),
        ...(centre === undefined ? {} : { centre }),
        ...given<number>('radius'),
        ...given<number>('seat_width', 'seatWidth'),
        ...given<number>('seat_depth', 'seatDepth'),
        ...given<number>('row_spacing', 'rowSpacing'),
        ...given<number>('aisles'),
        ...given<number>('aisle'),
        ...given<number>('side_clear', 'sideClear'),
        ...given<number>('front_clear', 'frontClear'),
        ...given<number>('rows'),
        ...given<number>('count'),
        ...(args['label'] === undefined ? {} : { label: (args['label'] as string).normalize('NFC') }),
      })
    )
  },
}

export const ITEM_TOOLS: readonly GridTool[] = [addItemTool, moveItemTool, removeItemTool, furnishRoomsTool, laySeatsTool]
