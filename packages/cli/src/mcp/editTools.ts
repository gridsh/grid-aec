/**
 * The room edits of `grid serve` (WRT-3, lab WR-2): one sentence of request is one call. Merge
 * two rooms, split one, build a room against a side, stretch the whole building, and rename a
 * room or change its use. Each goes through `writeChange` as the other changes do: worked out
 * on Grid's reading of the plan, refused with nothing written when it would break the drawing,
 * and written back with only that change in the file's own JSON. Each answer says what changed,
 * what was guessed and what could not be kept, and names the file as a path in the project.
 */
import { OPENING_KINDS, OUTDOOR_KINDS, ROOM_USES, type OutdoorKind } from '@ongrid/floorplan/types/floorplan'
import { NAME_MAX } from '../command/planText'
import { english, said, say } from '@ongrid/floorplan/messages'
import { addOpening } from '../edit/addOpening'
import { addPatternOpening } from '../edit/patternOpening'
import { addRoom, IN_THE_WAY, OUTDOOR_EDGES, SIZE_BASES } from '../edit/addRoom'
import { DIRECTIONS, type Direction } from '../edit/edits'
import { NARROWEST_ACROSS } from '../edit/fit'
import { mergeRooms } from '../edit/merge'
import { convertRoom, DOOR_CHOICES, ENSUITE_CHOICES, type DoorChoice, type EnsuiteChoice } from '../edit/convert'
import type { UseOrNone } from '../edit/rename'
import type { RoomUse } from '@ongrid/floorplan/types/floorplan'
import { splitRoom } from '../edit/split'
import { addRoomAlongCurve, splitAlongCurve } from '../edit/curveRooms'
import { CORNERS, cornerRoom, type Corner } from '../edit/cornerRoom'
import { squarePlan } from '../edit/square'
import type { StandingChoice, StandingRequest } from '../edit/standing'
import { stretchPlan } from '../edit/stretch'
import { SIDE_WORDS, type SideWord } from '../edit/sideNames'
import { limit } from '@ongrid/floorplan/geometry'
import type { OwnFigures, PlaceRequest } from '@ongrid/floorplan/library'
import { placeItems } from '../edit/place'
import { FILL_AISLE, FILL_DOOR_CLEARANCE, FILL_MOST, fillRoom, type FillRequest } from '../edit/fill'
import { surveyPlan } from '../quantities/survey'
import { libraryFor } from '../library/office'
import { FLOOR_ARG, BOOLEAN, DECIMAL_IN_ARG, floorArg, listSchema, NULLABLE_NUMBER, NULLABLE_STRING, NUMBER, objectSchema, PLAN_ARG, planFileOf, projectOf, entrySchema, readEntry, readPlan, roomArg, STRING, ToolRefusal, type ArgSpecs, type GridTool } from './toolkit'
import { EditRefused } from '../edit/refused'
import { CORRECTION_ARG, EDIT_OUTPUT, OUT_ARG, writeChange, writeCorrectable } from './writeTools'

const NAME = (description: string, example: string, required = false): { type: 'string'; maxLength: number; description: string; examples: string[]; required: boolean } => ({ type: 'string', maxLength: NAME_MAX, description, examples: [example], required })
const USE_WORDS_TAKEN = `One of ${ROOM_USES.join(', ')}; or a word that plainly means one, in the person's language (cocina, Flur, salle de bains), read as that use.`
/** MSG-22: a room's use, or a word that plainly means one in the person's language (`cocina`), read as the use. */
const USE = (description: string): { type: 'string'; use: true; description: string; examples: string[] } => ({ type: 'string', use: true, description: `${description} ${USE_WORDS_TAKEN}`, examples: ['bathroom', 'cocina'] })

/** CNT-63: what becomes of the fixtures and furniture standing in the rooms a merge, split or new use makes. */
const ITEMS_ARG = (choices: readonly StandingChoice[], what: string) => ({
  type: 'string' as const,
  enum: choices,
  description: `What becomes of the fixtures and furniture standing in ${what}: keep (where they stand), remove (taken out with this change)${choices.includes('move') ? ', or move (each one the new wall runs through set on the side of the wall its middle is on, clear of it)' : ''}. keep when left out, and the answer names them.`,
  examples: ['remove'],
})
const ITEM_KINDS_ARG = {
  type: 'array' as const,
  items: { id: true },
  minItems: 1,
  maxItems: 50,
  description: 'With items: the kinds it is for (desk, chair, storage); the others are kept. Every kind when left out.',
  examples: [['desk', 'chair']],
}
/** CNT-63: the call's choice for what stands in the rooms it makes. */
function standingArgs(args: Readonly<Record<string, unknown>>): StandingRequest {
  return {
    ...(args['items'] !== undefined ? { items: args['items'] as StandingChoice } : {}),
    ...(args['item_kinds'] !== undefined ? { itemKinds: args['item_kinds'] as string[] } : {}),
  }
}
/** CNT-63: per room, the items standing in it and what became of them. */
const STANDING_OUTPUT = listSchema(objectSchema({ room: STRING, name: STRING, items: listSchema(STRING), kept: listSchema(STRING), removed: listSchema(STRING), moved: listSchema(STRING) }))
const WITH_STANDING = { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), standing: STANDING_OUTPUT } }

/** CMD-69: the most rooms one change of use knocks in. */
const CONVERT_WITH_MOST = 8
const CONVERT_FIGURES = objectSchema({ beds: NUMBER, bathrooms: NUMBER, bedsPerBathroom: NULLABLE_NUMBER, netPerBed: NULLABLE_NUMBER })

const mergeTool: GridTool = {
  name: 'grid_merge_rooms',
  title: 'Knock two rooms into one',
  hint: 'change-plan',
  description:
    'Use this when the person asks to knock two rooms into one, open them up or take out the wall between them: "knock the kitchen and living room into one". '
    + 'It takes out the stretch of wall the two rooms share, cut where the walls round them meet it, with the doors and windows in that stretch; rooms of different sizes that share part of a side make an L. the first room takes in the second and keeps its id, name and use unless name or use say otherwise. '
    + 'Two rooms of different uses (a kitchen and a living room) need use, the merged room\'s, or zones true, which keeps both as zones of one open-plan room, each with its id, name and use, either side of a dividing line; left out, the call is refused and asks. It answers with the area of the room it makes, and the verdict names any use the plan no longer has. A type fact the rooms carry ("1.5x3") is kept as the first room\'s and said to be out of date, unless type gives the merged room its own; two doors on one wall of the merged room are named, with the call that takes one out. '
    + 'When the two share several walls (an earlier knock-through left two), every shared stretch is taken out in the one call, and the answer names each wall cut; a counted fact the two rooms state differently (desks 28 and 40) is answered with the value kept and the one not, so correct it if it should be the sum. Rooms whose meeting would leave more than one outline or a hole are refused. The fixtures and furniture standing in the merged room are named, counted by kind (two offices made a meeting room keep their 8 desks unless items is remove; item_kinds desk takes out the desks only), and standing lists them. Do not use to make a room bigger by moving a wall (grid_move_room_side). In a plan with phases the change is building work; pass correction to fix the survey instead. It replaces the plan file unless out is given. Lengths are metres, or text with their unit (12\'6", 360 cm).',
  args: {
    plan: PLAN_ARG,
    room: { type: 'string', id: true, required: true, description: 'The room that takes in the other and keeps its id; with zones, the first zone.', examples: ['living'] },
    with: { type: 'string', id: true, required: true, description: 'The room it takes in, which is gone after; with zones, the second zone.', examples: ['kitchen'] },
    name: NAME('The merged room\'s name. The first room\'s when left out.', 'Kitchen and living'),
    use: USE('The merged room\'s use. The first room\'s when left out; needed when the two rooms have different uses, unless zones is true.'),
    type: { type: 'string', maxLength: NAME_MAX, description: 'The merged room\'s type, the value of the type fact its rooms carry (a fact named "type" when they carry none). Left out, the merged room keeps the first room\'s type, and the answer says it may no longer fit.', examples: ['3x3'] },
    zones: { type: 'boolean', description: 'true to keep both rooms as zones of the merged room, each with its id, name and use: an open-plan room. The merged room is a new room.', examples: [true] },
    new_room: { type: 'string', id: true, description: 'With zones: the merged room\'s id. Made from the two rooms\' ids when left out.', examples: ['kitchen-living'] },
    items: ITEMS_ARG(['keep', 'remove'], 'the merged room'),
    item_kinds: ITEM_KINDS_ARG,
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: WITH_STANDING,
  run(args, context) {
    return writeCorrectable(context, args, (survey) => {
      const a = roomArg(survey.plan, args['room'])
      const b = roomArg(survey.plan, args['with'], 'with room')
      return mergeRooms(survey, a, b, {
        ...(args['name'] !== undefined ? { name: args['name'] as string } : {}),
        ...(args['use'] !== undefined ? { use: args['use'] as string } : {}),
        ...(args['type'] !== undefined ? { type: args['type'] as string } : {}),
        ...(args['zones'] === true ? { zones: true } : {}),
        ...(args['new_room'] !== undefined ? { id: args['new_room'] as string } : {}),
        ...standingArgs(args),
      })
    })
  },
}

const splitTool: GridTool = {
  name: 'grid_split_room',
  title: 'Split a room in two',
  hint: 'change-plan',
  description:
    'Use this when the person asks to divide a room, or take part of one for another room: "bedroom 2 into a study and a second bathroom", "a 1.4 m bathroom off the east end", "a 1.2 x 1.5 m store in the hall\'s north-east corner". '
    + 'With side, one new wall goes across the whole room; the new room takes that side, size metres inside from that side\'s face. With corner (ne, nw, se or sw) instead, two new walls cut a room out of that corner: size is its inside width east to west and depth its inside size south to north, and the room becomes an L; its door is centred in the longer new wall (door_from and door_distance are for side only), and the answer names the doors and windows that now belong to it. The room keeps its id and the rest, with name and use for its own if they change. A door goes in the new wall, centred unless door_from and door_distance place it (door_width 0 for none). It answers with both areas, what it guessed and a room left with no window, and names the fixtures and furniture standing in each part and any the new wall runs through: items remove takes them out, items move sets each one in the way of the wall on the side its middle is on, and standing lists them. '
    + 'With at instead of side and size, a room with a curved side (a drum, a band, a wedge) is split radially: the new wall runs from at metres along the curve toward its centre to the room\'s other side, cutting any curve it meets, and the new room takes the stretch from the curve\'s start (its end if at is negative). '
    + 'Otherwise rectangles square to the drawing only. Do not use to add a room outside the walls (grid_add_room). In a plan with phases the change is building work; pass correction to fix the survey instead. It replaces the plan file unless out is given. Lengths are metres, or text with their unit (12\'6", 360 cm).',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    room: { type: 'string', id: true, required: true, description: 'The room to split.', examples: ['bed2'] },
    side: { type: 'string', enum: DIRECTIONS, description: 'The side of the room the new room takes, across its whole length. Give this or corner, or at.', examples: ['east'] },
    corner: { type: 'string', enum: CORNERS, description: 'Or the corner of the room the new room takes, with size and depth. Give this or side.', examples: ['ne'] },
    size: { type: 'number', length: true, description: 'The new room\'s inside size across from that side, in metres; with corner, its inside width east to west.', examples: [1.4], minimum: 0.3, maximum: 100 },
    depth: { type: 'number', length: true, description: 'With corner: the new room\'s inside size from south to north, in metres.', examples: [1.5], minimum: 0.3, maximum: 100 },
    at: { type: 'number', length: true, description: 'Instead of side and size: metres along the room\'s curved wall from its start (negative: from its end) where a new wall runs toward its centre.', examples: [6, -2.5], minimum: -1000, maximum: 1000 },
    curve: { type: 'string', id: true, description: 'With at: which curved wall, when the room has more than one.', examples: ['drum'] },
    new_room: { type: 'string', id: true, required: true, description: 'The new room\'s id.', examples: ['bath2'] },
    new_name: NAME('The new room\'s name.', 'Bathroom 2', true),
    new_use: USE('The new room\'s use.'),
    name: NAME('The room\'s own new name, if it changes.', 'Study'),
    use: USE('The room\'s own new use, if it changes.'),
    wall: { type: 'string', id: true, description: 'An id for the new wall. Made from the new room\'s when left out.', examples: ['study-east'] },
    thickness: { type: 'number', length: true, description: 'The new wall\'s thickness, in metres. 0.1 when left out (4 1/2 in on a plan in the United States or in feet).', examples: [0.1], minimum: 0.03, maximum: 1 },
    door_width: { type: 'number', length: true, description: 'The door in the new wall, in metres; 0 for none. 0.8 when left out (2 ft 8 in on a plan in the United States or in feet). As wide as the new wall allows.', examples: [0.7, 0], minimum: 0, maximum: limit('openingWidest') },
    door_from: { type: 'string', enum: DIRECTIONS, description: 'Which end of the new wall the door is measured from: a side of the room.', examples: ['south'] },
    door_distance: { type: 'number', length: true, description: 'Metres from that side\'s inside face to the door\'s nearer edge.', examples: [1.35], minimum: 0, maximum: 100 },
    items: ITEMS_ARG(['keep', 'remove', 'move'], 'the two parts'),
    item_kinds: ITEM_KINDS_ARG,
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: WITH_STANDING,
  run(args, context) {
    if (args['at'] !== undefined) {
      const straightOnly = ['side', 'corner', 'size', 'depth', 'door_from', 'door_distance', 'items', 'item_kinds'].find((arg) => args[arg] !== undefined)
      if (straightOnly !== undefined) throw new ToolRefusal(say('en', 'edit.curveRoom.refused.curveOnly', { arg: straightOnly }))
      return writeCorrectable(context, args, (survey) => splitAlongCurve(survey, roomArg(survey.plan, args['room']), {
        at: args['at'] as number,
        ...(args['curve'] !== undefined ? { curve: args['curve'] as string } : {}),
        newRoom: { id: args['new_room'] as string, name: args['new_name'] as string, ...(args['new_use'] !== undefined ? { use: args['new_use'] as string } : {}) },
        ...(args['name'] !== undefined ? { name: args['name'] as string } : {}),
        ...(args['use'] !== undefined ? { use: args['use'] as string } : {}),
        ...(args['wall'] !== undefined ? { wallId: args['wall'] as string } : {}),
        ...(args['thickness'] !== undefined ? { thickness: args['thickness'] as number } : {}),
        ...(args['door_width'] !== undefined ? { doorWidth: args['door_width'] as number } : {}),
      }))
    }
    if ((args['side'] === undefined && args['corner'] === undefined) || args['size'] === undefined || args['curve'] !== undefined) throw new ToolRefusal(say('en', 'edit.curveRoom.refused.splitArgs'))
    return writeCorrectable(context, args, (survey) => {
      const id = roomArg(survey.plan, args['room'])
      if ((args['side'] === undefined) === (args['corner'] === undefined)) throw new EditRefused('Give side (a strip across the whole room) or corner (a room cut from one corner of it), one of the two.')
      if (args['corner'] !== undefined) {
        if (args['depth'] === undefined) throw new EditRefused('A room in a corner needs size (east to west) and depth (south to north) inside, in metres.')
        if (args['door_from'] !== undefined || args['door_distance'] !== undefined) throw new EditRefused('door_from and door_distance place a door in the new wall of a side split; a corner room\'s door is centred in the longer of its two walls: leave them out, or give door_width 0 and add the door with grid_add_opening.')
        return cornerRoom(survey, id, {
          corner: args['corner'] as Corner,
          size: args['size'] as number,
          depth: args['depth'] as number,
          newRoom: { id: args['new_room'] as string, name: args['new_name'] as string, ...(args['new_use'] !== undefined ? { use: args['new_use'] as string } : {}) },
          ...(args['name'] !== undefined ? { name: args['name'] as string } : {}),
          ...(args['use'] !== undefined ? { use: args['use'] as string } : {}),
          ...(args['wall'] !== undefined ? { wallId: args['wall'] as string } : {}),
          ...(args['thickness'] !== undefined ? { thickness: args['thickness'] as number } : {}),
          ...(args['door_width'] !== undefined ? { doorWidth: args['door_width'] as number } : {}),
          ...standingArgs(args),
        })
      }
      if (args['depth'] !== undefined) throw new EditRefused('depth goes with corner: a side split takes size only.')
      return splitRoom(survey, id, {
        side: args['side'] as Direction,
        size: args['size'] as number,
        newRoom: { id: args['new_room'] as string, name: args['new_name'] as string, ...(args['new_use'] !== undefined ? { use: args['new_use'] as string } : {}) },
        ...(args['name'] !== undefined ? { name: args['name'] as string } : {}),
        ...(args['use'] !== undefined ? { use: args['use'] as string } : {}),
        ...(args['wall'] !== undefined ? { wallId: args['wall'] as string } : {}),
        ...(args['thickness'] !== undefined ? { thickness: args['thickness'] as number } : {}),
        ...(args['door_width'] !== undefined ? { doorWidth: args['door_width'] as number } : {}),
        ...(args['door_from'] !== undefined ? { doorFrom: args['door_from'] as Direction } : {}),
        ...(args['door_distance'] !== undefined ? { doorDistance: args['door_distance'] as number } : {}),
        ...standingArgs(args),
      })
    })
  },
}

const addRoomTool: GridTool = {
  name: 'grid_add_room',
  title: 'Add a room against a side',
  hint: 'change-plan',
  description:
    'Use this when the person asks for an extension or a new room outside the walls, against one side of a room: "a 3 x 4 m extension at the back of the living room, with an opening into it and a door to the garden". '
    + 'It builds the room\'s three walls, as thick as the wall it stands against, cuts that wall where they meet it, and makes the stretch between the rooms an inside wall. A door or window in that stretch is in the way: pass in_the_way remove or keep (kept, it joins the two rooms); left out, the call is refused naming them. opening_width puts a doorless opening between the rooms and door_width a door in the far side, both centred. '
    + 'With curve instead of side, the room is built along a curved wall of that room, on its far side: two side walls toward or away from the curve\'s centre and a new curve depth metres off, along width metres of it from at (the whole curve when left out); outdoor, roofed, edge open or railing work there as on a straight side. '
    + 'For a lanai, porch, deck or terrace pass outdoor: the room is then outdoor space, listed apart from the net and gross areas, roofed or not, its other sides open, railed or on posts, with no door in them. '
    + 'Sizes are inside sizes unless size is centre (to the walls\' centre lines). The door is drawn with no swing until grid_change_opening gives it one, or a kind such as sliding or folding. Do not use to make an existing room bigger (grid_move_room_side) or to divide one (grid_split_room). In a plan with phases the change is building work; pass correction to fix the survey instead. It replaces the plan file unless out is given. Lengths are metres, or text with their unit (12\'6", 360 cm).',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    room: { type: 'string', id: true, required: true, description: 'The new room\'s id.', examples: ['extension'] },
    name: NAME('The new room\'s name.', 'Garden room', true),
    use: USE('The new room\'s use.'),
    against: { type: 'string', id: true, required: true, description: 'The room it is built against.', examples: ['living'] },
    side: { type: 'string', enum: DIRECTIONS, description: 'Which side of that room: north is the top of the drawing. Unless curve is given.', examples: ['south'] },
    width: { type: 'number', length: true, description: 'Its size along that side, in metres. With curve: along the curve between its side walls\' centre lines.', examples: [3], minimum: NARROWEST_ACROSS, maximum: 1000 },
    curve: { type: 'string', id: true, description: 'Instead of side: a curved wall of that room to build along.', examples: ['front'] },
    at: { type: 'number', length: true, description: 'With curve: metres along it from its start to the first side wall\'s centre line. Centred when left out.', examples: [2], minimum: 0, maximum: 1000 },
    depth: { type: 'number', length: true, required: true, description: 'Its size out from that side, in metres.', examples: [4], minimum: NARROWEST_ACROSS, maximum: 100 },
    size: { type: 'string', enum: SIZE_BASES, description: 'inside (the default) or centre: what width and depth measure to.', examples: ['inside', 'centre'] },
    from: { type: 'string', enum: DIRECTIONS, description: 'Its place along the side: which side of the room it is built against it is measured from. Centred when left out.', examples: ['west'] },
    distance: { type: 'number', length: true, description: 'Metres from that side\'s inside face to the new room\'s inside face.', examples: [0.8], minimum: 0, maximum: 100 },
    in_the_way: { type: 'string', enum: IN_THE_WAY, description: 'What happens to doors and windows in the stretch of wall it covers: remove, or keep them between the two rooms.', examples: ['remove'] },
    opening_width: { type: 'number', length: true, description: 'A doorless opening between the two rooms, centred, in metres.', examples: [2.4], minimum: 0, maximum: limit('openingWidest') },
    door_width: { type: 'number', length: true, description: 'A door in the far side, to the outside, centred, in metres. Not with outdoor.', examples: [2.2], minimum: 0, maximum: limit('openingWidest') },
    outdoor: { type: 'string', enum: OUTDOOR_KINDS, description: 'Outdoor space of this kind: a veranda is porch, a patio terrace.', examples: ['porch', 'terrace'] },
    roofed: { type: 'string', enum: ['yes', 'no'], description: 'With outdoor: yes if roofed. Left out, a porch or carport is roofed, other kinds not.', examples: ['yes', 'no'] },
    edge: { type: 'string', enum: OUTDOOR_EDGES, description: 'With outdoor: its far sides. open by default, railing (give railing_height) or posts (open, with square columns).', examples: ['posts', 'railing'] },
    railing_height: { type: 'number', length: true, description: 'With edge railing: its height. In metres.', examples: [1], minimum: 0.1, maximum: 3 },
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    if (args['curve'] !== undefined) {
      const straightOnly = ['side', 'from', 'distance'].find((arg) => args[arg] !== undefined)
      if (straightOnly !== undefined) throw new ToolRefusal(say('en', 'edit.curveRoom.refused.curveOnly', { arg: straightOnly }))
      return writeCorrectable(context, args, (survey) => addRoomAlongCurve(survey, {
        id: args['room'] as string,
        name: args['name'] as string,
        ...(args['use'] !== undefined ? { use: args['use'] as string } : {}),
        against: roomArg(survey.plan, args['against'], 'against room'),
        curve: args['curve'] as string,
        ...(args['at'] !== undefined ? { at: args['at'] as number } : {}),
        ...(args['width'] !== undefined ? { width: args['width'] as number } : {}),
        depth: args['depth'] as number,
        ...(args['size'] !== undefined ? { size: args['size'] as (typeof SIZE_BASES)[number] } : {}),
        ...(args['in_the_way'] !== undefined ? { inTheWay: args['in_the_way'] as (typeof IN_THE_WAY)[number] } : {}),
        ...(args['opening_width'] !== undefined ? { openingWidth: args['opening_width'] as number } : {}),
        ...(args['door_width'] !== undefined ? { doorWidth: args['door_width'] as number } : {}),
        ...(args['outdoor'] !== undefined ? { outdoor: args['outdoor'] as OutdoorKind } : {}),
        ...(args['roofed'] !== undefined ? { roofed: args['roofed'] === 'yes' } : {}),
        ...(args['edge'] !== undefined ? { edge: args['edge'] as (typeof OUTDOOR_EDGES)[number] } : {}),
        ...(args['railing_height'] !== undefined ? { railingHeight: args['railing_height'] as number } : {}),
      }))
    }
    if (args['side'] === undefined || args['width'] === undefined || args['at'] !== undefined) throw new ToolRefusal(say('en', 'edit.curveRoom.refused.addArgs'))
    return writeCorrectable(context, args, (survey) => {
      const against = roomArg(survey.plan, args['against'], 'against room')
      return addRoom(survey, {
        id: args['room'] as string,
        name: args['name'] as string,
        ...(args['use'] !== undefined ? { use: args['use'] as string } : {}),
        against,
        side: args['side'] as Direction,
        width: args['width'] as number,
        depth: args['depth'] as number,
        ...(args['size'] !== undefined ? { size: args['size'] as (typeof SIZE_BASES)[number] } : {}),
        ...(args['from'] !== undefined ? { from: args['from'] as Direction } : {}),
        ...(args['distance'] !== undefined ? { distance: args['distance'] as number } : {}),
        ...(args['in_the_way'] !== undefined ? { inTheWay: args['in_the_way'] as (typeof IN_THE_WAY)[number] } : {}),
        ...(args['opening_width'] !== undefined ? { openingWidth: args['opening_width'] as number } : {}),
        ...(args['door_width'] !== undefined ? { doorWidth: args['door_width'] as number } : {}),
        ...(args['outdoor'] !== undefined ? { outdoor: args['outdoor'] as OutdoorKind } : {}),
        ...(args['roofed'] !== undefined ? { roofed: args['roofed'] === 'yes' } : {}),
        ...(args['edge'] !== undefined ? { edge: args['edge'] as (typeof OUTDOOR_EDGES)[number] } : {}),
        ...(args['railing_height'] !== undefined ? { railingHeight: args['railing_height'] as number } : {}),
      })
    })
  },
}

const stretchTool: GridTool = {
  name: 'grid_stretch',
  title: 'Make the building wider or longer',
  hint: 'change-plan',
  description:
    'Use this when the person asks for the whole building, flat or house wider, longer or deeper: "the flat 30 cm wider", "the house 1 m longer to the north, through the kitchen". '
    + 'Everything beyond a line across the building moves out by the distance: the line is just inside the outside wall on that side, or through the middle of a room with through. Walls across the line get longer and the rooms they bound grow, and the columns, parking bays, stairs, ramps, structural grids and site things beyond it move with them, an opening pattern keeping its pitch (what stays behind is named); every floor moves together unless floor names one. Doors and windows keep their anchor or their place in the building, so one in a wall that grows at its start does not slide. '
    + 'A building turned on the drawing, with no wall facing the way asked, is stretched along its own axis nearest that way, and the answer says so. A stretch that would turn a wall crossing the line at an angle (a room losing its shape) is refused, naming the walls. '
    + 'Do not use for one room (grid_move_room_side). In a plan with phases the change is building work; pass correction to fix the survey instead (grid_start_works and grid_set_phase set phases). It replaces the plan file unless out is given. Lengths are metres, or text with their unit (12\'6", 360 cm).',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    side: { type: 'string', enum: SIDE_WORDS, required: true, description: 'Which way it grows: north is the top of the drawing; ne, nw, se or sw for a way at 45 degrees.', examples: ['east'] },
    by: { type: 'number', length: true, required: true, description: 'Metres to grow; negative to shrink.', examples: [0.3, -0.2], minimum: -50, maximum: 50 },
    through: { type: 'string', id: true, description: 'A room the line runs through, across its middle: it and the rooms in line with it grow.', examples: ['living'] },
    floor: { ...FLOOR_ARG, description: 'A floor id from the plan\'s "floors": stretch that floor only. Every floor when left out.', examples: ['ground'] },
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    if (args['by'] === 0) throw new ToolRefusal('by is 0: nothing would move.')
    return writeCorrectable(context, args, (survey) => {
      const floor = floorArg(survey.plan, args['floor'])
      const through = args['through'] === undefined ? undefined : roomArg(survey.plan, args['through'], 'through room')
      return stretchPlan(survey, { side: args['side'] as SideWord, by: args['by'] as number, ...(through !== undefined ? { through } : {}), ...(floor !== undefined ? { floor } : {}) })
    })
  },
}

const renameTool: GridTool = {
  name: 'grid_rename_room',
  title: 'Rename a room, or change its use, finishes or whether it is heated',
  hint: 'change-plan',
  description:
    'Use this when the person asks to call a room something else, to use it for something else, what its floor, walls, ceiling or skirting are finished in, or whether it is heated or cooled: "the front room is a bedroom now", "the room names in Spanish", "tile the kitchen floor", "the bathroom walls are tiled", "the lanai is not air-conditioned", "the garage is heated now". '
    + 'conditioned says whether the room is in the living area under air (grid_areas): unstated, a room is under air unless it is used for parking, and outdoor space never is. '
    + 'It changes the room\'s name, its use (none to leave it unstated), its finishes (by the person\'s own names; none takes one out), or more than one, and answers with which of Grid\'s checks now look at the room and which no longer do: they go by its use, never its name. A new use names the fixtures and furniture standing in the room (desks in a room that is a meeting room now): items remove takes them out in the same call. A zone of an open-plan room takes finishes too: its part of the room is finished in them. '
    + 'A room made something else in one call ("the two studios one lounge"): with knocks neighbours into it, keeping its id; the rooms that serve only it or them (an ensuite, a walk-in store) are named and kept, given ensuite_use, or knocked in too with ensuites merge; a door a room knocked in brings into a room it already has a door to is taken out, as are the fixtures of a room knocked in of another use (doors keep and items keep keep them); type sets its type fact. The answer gives the beds, bathrooms, beds per bathroom and net floor per bed before and after (converted). '
    + 'Do not use for finishes in many rooms at once, for one wall face, for a band such as a splashback, or for no skirting: use grid_set_finishes. Do not use to change a room\'s size (grid_move_room_side) or its id. It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    room: { type: 'string', id: true, required: true, description: 'The room to rename or give another use.', examples: ['bed2'] },
    name: NAME('Its new name.', 'Dormitorio 2'),
    use: { type: 'string', use: true, enum: ['none'], description: `Its new use, or none to leave its use unstated. ${USE_WORDS_TAKEN}`, examples: ['other', 'bedroom', 'cocina'] },
    floor_finish: NAME('Its floor finish, in the person\'s words, or none to take it out.', 'Porcelain tile'),
    wall_finish: NAME('The finish of its walls\' inside faces, or none to take it out.', 'Painted plaster'),
    ceiling_finish: NAME('Its ceiling finish, or none to take it out.', 'Painted plasterboard'),
    skirting_finish: NAME('Its skirting, or none to take it out.', 'Oak skirting'),
    conditioned: { type: 'string', enum: ['yes', 'no'], description: 'yes when the room is heated or cooled, so in the living area under air; no when it is not, so in the total under roof only.', examples: ['no', 'yes'] },
    items: ITEMS_ARG(['keep', 'remove'], 'the room, with a new use (and, with with, the fixtures of a room knocked in of another use, taken out unless keep)'),
    item_kinds: ITEM_KINDS_ARG,
    with: { type: 'array', items: { id: true }, minItems: 1, maxItems: CONVERT_WITH_MOST, description: 'Rooms knocked into it first, in order, each as grid_merge_rooms knocks one in: it keeps its id, and they are gone after.', examples: [['studio-2']] },
    ensuites: { type: 'string', enum: ENSUITE_CHOICES, description: 'The rooms that serve only it or a room of with (a bathroom, toilet, store or utility room whose every door opens into one of them): keep (as they are; the answer names them) or merge (knocked in too). keep when left out.', examples: ['merge'] },
    ensuite_use: USE('With ensuites keep: the use the rooms that serve only it take, such as storage.'),
    doors: { type: 'string', enum: DOOR_CHOICES, description: 'A door a room knocked in brings, into a room (or the outside) it has a door to already: one takes it out, keeping the room\'s own; keep keeps it. one when left out.', examples: ['keep'] },
    type: { type: 'string', maxLength: NAME_MAX, description: 'Its type, the value of the type fact it carries (a fact named "type" when it carries none).', examples: ['Lounge'] },
    out: OUT_ARG,
  },
  outputSchema: {
    ...EDIT_OUTPUT,
    properties: {
      ...(EDIT_OUTPUT['properties'] as Record<string, unknown>),
      checks: objectSchema({ now: listSchema(STRING), noLonger: listSchema(STRING) }),
      standing: STANDING_OUTPUT,
      // CMD-69: the rooms knocked in, the rooms that serve only it and what became of them, the doors and fixtures taken out, and the figures before and after.
      converted: objectSchema({
        merged: listSchema(STRING),
        ensuites: objectSchema({ rooms: listSchema(STRING), became: NULLABLE_STRING }),
        doorsRemoved: listSchema(STRING),
        fixturesRemoved: listSchema(STRING),
        figures: objectSchema({ before: CONVERT_FIGURES, after: CONVERT_FIGURES }),
      }),
    },
  },
  run(args, context) {
    return writeChange(context, args, (survey) => {
      const id = roomArg(survey.plan, args['room'])
      const withIds = (args['with'] as string[] | undefined)?.map((other) => roomArg(survey.plan, other, 'with room'))
      const finishes = Object.fromEntries((['floor', 'wall', 'ceiling', 'skirting'] as const).filter((surface) => args[`${surface}_finish`] !== undefined).map((surface) => [surface === 'wall' ? 'walls' : surface, args[`${surface}_finish`] as string]))
      return convertRoom(survey, id, {
        ...(args['name'] !== undefined ? { name: args['name'] as string } : {}),
        ...(args['use'] !== undefined ? { use: args['use'] as UseOrNone } : {}),
        ...(Object.keys(finishes).length === 0 ? {} : { finishes }),
        ...(args['conditioned'] === undefined ? {} : { conditioned: args['conditioned'] === 'yes' }),
        ...(args['items'] !== undefined ? { items: args['items'] as 'keep' | 'remove' } : {}),
        ...(args['item_kinds'] !== undefined ? { itemKinds: args['item_kinds'] as string[] } : {}),
        ...(withIds !== undefined ? { with: withIds } : {}),
        ...(args['ensuites'] !== undefined ? { ensuites: args['ensuites'] as EnsuiteChoice } : {}),
        ...(args['ensuite_use'] !== undefined ? { ensuiteUse: args['ensuite_use'] as RoomUse } : {}),
        ...(args['doors'] !== undefined ? { doors: args['doors'] as DoorChoice } : {}),
        ...(args['type'] !== undefined ? { type: args['type'] as string } : {}),
      })
    })
  },
}

const squareTool: GridTool = {
  name: 'grid_square_scan',
  title: 'Square a scanned plan',
  hint: 'change-plan',
  description:
    'Use this when a plan came from a scan or a capture and its walls are a degree or two off square, or the person asks to square it up or straighten the walls: "square the scan". '
    + 'It turns each wall within about 3 degrees of the plan\'s main directions onto them, about its middle, puts the corners back where the new lines cross, and answers with how far each wall turned and moved; a wall further off is left as it is and named. '
    + 'By default the walls go onto the plan\'s own main directions, which may leave the whole plan a little off the page: pass to_page to turn the plan onto the page (its walls along x and y), or to_angle to turn it onto a given angle, and the answer says which it did. '
    + 'Only the walls the plan marks scanned (its marks, source scanned) are squared unless all is true. The marks stay, so areas from those walls still carry their give or take. '
    + 'Do not use for a plan drawn by hand, or to move one wall (grid_move_room_side). In a plan with phases the change is building work; pass correction to fix the survey instead. It replaces the plan file unless out is given. Lengths are metres, or text with their unit (12\'6", 360 cm); angles are degrees.',
  args: {
    plan: PLAN_ARG,
    all: { type: 'boolean', description: 'true to square every wall, not only those marked scanned. false when left out.', examples: [true, false] },
    floor: { ...FLOOR_ARG, description: 'A floor id from the plan\'s "floors": square that floor only. Every floor when left out.', examples: ['ground'] },
    to_page: { type: 'boolean', description: 'true to turn the squared plan onto the page, its walls along x and y, instead of leaving it on its own main directions. false when left out.', examples: [true] },
    to_angle: { type: 'number', description: 'Degrees counter-clockwise from the page\'s x axis to turn the squared plan onto, taken to a quarter turn (10 and 100 are the same). Not with to_page. The plan stays on its own main directions when left out.', examples: [0, 12.5], minimum: -360, maximum: 360 },
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: {
    ...EDIT_OUTPUT,
    properties: {
      ...(EDIT_OUTPUT['properties'] as Record<string, unknown>),
      // WRT-6 (lab AE-4): each wall the squaring moved, and the walls it left as they were.
      moves: listSchema(objectSchema({ wall: STRING, turned: NUMBER, moved: NUMBER })),
      leftAsTheyAre: listSchema(STRING),
    },
  },
  run(args, context) {
    return writeCorrectable(context, args, (survey) => {
      const floor = floorArg(survey.plan, args['floor'])
      if (args['to_page'] === true && args['to_angle'] !== undefined) throw new ToolRefusal('Give to_page or to_angle, not both: the plan turns onto one of them.')
      return squarePlan(survey, {
        ...(args['all'] === true ? { all: true } : {}),
        ...(floor !== undefined ? { floor } : {}),
        ...(args['to_page'] === true ? { toPage: true } : {}),
        ...(args['to_angle'] !== undefined ? { toAngle: args['to_angle'] as number } : {}),
      })
    })
  },
}

/** CNT-43: an item's own figures from the place tool's arguments; width and depth come together. */
function ownFigures(args: Readonly<Record<string, unknown>>, where = ''): OwnFigures {
  const width = args['width'] as number | undefined
  const depth = args['depth'] as number | undefined
  if ((width === undefined) !== (depth === undefined)) throw new ToolRefusal(`${where}Give width and depth together: the item's own size is both. Only ${width === undefined ? 'depth' : 'width'} was given.`)
  return {
    ...(width !== undefined && depth !== undefined ? { size: [width, depth] as const } : {}),
    ...(args['height'] !== undefined ? { height: args['height'] as number } : {}),
    ...(args['clearance'] !== undefined ? { clearance: args['clearance'] as number } : {}),
    ...(args['label'] !== undefined ? { label: args['label'] as string } : {}),
  }
}

/** The most entries one grid_place_item call places (CNT-61). */
export const PLACE_LIST_MOST = 200

/** CNT-61: what one placing names, for one call and for each entry of items alike. */
const PLACE_ENTRY_ARGS: ArgSpecs = {
  name: { type: 'string', id: true, required: true, description: 'The library entry: an item (double-bed, wc, bath) or a typical room (bathroom, double-bedroom), or an office\'s own.', examples: ['double-bed', 'bathroom'] },
  x: { type: 'number', length: true, required: true, description: 'Where on the drawing, in metres: an item\'s middle, or a typical room\'s inside back-left corner.', examples: [2.5], minimum: -limit('largest'), maximum: limit('largest') },
  y: { type: 'number', length: true, required: true, description: 'Where on the drawing, in metres, with x.', examples: [1.2], minimum: -limit('largest'), maximum: limit('largest') },
  turn: { type: 'number', description: 'Degrees counter-clockwise: 0 puts an item\'s back to -y, 90 to +x, 180 to +y, 270 to -x. 0 when left out.', examples: [0, 90, 180], minimum: -360, maximum: 360 },
  floor: { ...FLOOR_ARG, description: 'A floor id from the plan\'s "floors". The ground floor when left out.', examples: ['first'] },
  id: { type: 'string', id: true, description: 'For an item: its id. Unstated, its library name, made unique.', examples: ['bed-main'] },
  width: { type: 'number', length: true, description: 'For an item: its own width along its back, in metres, in place of the entry\'s (with depth). Needed when name is a kind.', examples: [1.4], minimum: 0.01, maximum: 100 },
  depth: { type: 'number', length: true, description: 'For an item: its own depth from its back to its front, in metres, with width.', examples: [0.7], minimum: 0.01, maximum: 100 },
  height: { type: 'number', length: true, description: 'For an item: its own height from the floor, in metres. Needed when name is a kind.', examples: [0.35], minimum: 0.01, maximum: 100 },
  clearance: { type: 'number', length: true, description: 'For an item: the clear floor it keeps in front of it, in metres (0 for none), in place of the entry\'s.', examples: [0.6], minimum: 0, maximum: 100 },
  label: NAME('For an item: what the drawing calls it, in place of the entry\'s label.', 'Kennel'),
}

/** The JSON Schema of one entry of items, from the same specs the call's own arguments are checked by. */
const PLACE_ENTRY_SCHEMA = entrySchema(PLACE_ENTRY_ARGS)

/** CNT-61: the place request of one call or one entry, its floor read against the plan. */
function placeRequest(plan: Parameters<typeof floorArg>[0], args: Readonly<Record<string, unknown>>, where = ''): PlaceRequest {
  const floor = floorArg(plan, args['floor'])
  return {
    name: args['name'] as string,
    at: [args['x'] as number, args['y'] as number],
    ...(args['turn'] !== undefined ? { turn: args['turn'] as number } : {}),
    ...(floor !== undefined ? { floor } : {}),
    ...(args['id'] !== undefined ? { id: args['id'] as string } : {}),
    own: ownFigures(args, where),
  }
}

// CNT-20 (C30): a library item or a typical room placed by name; CNT-61: or a list of them.
const placeTool: GridTool = {
  name: 'grid_place_item',
  title: 'Place a fixture, furniture or a typical room from the library',
  hint: 'change-plan',
  description:
    'Use this when the person asks to put a fixture or a piece of furniture in the plan, or a whole typical room\'s worth: "put a double bed in the main bedroom", "a bath and a WC in the bathroom", "use our standard bathroom here", "will a double bed and two side tables fit". '
    + 'It places a library entry by name (grid_measure what=library lists them: Grid\'s own sizes, the office\'s files in the library folder beside the plan, and the plan\'s own), so a double bed is the same bed every time, with its size, height and the clear floor it keeps in front, and answers with the room it landed in and whether it fits: a wall it runs into, an item it stands in, the clear floor kept in front of one that something blocks. '
    + 'x and y are the middle of an item, or the inside back-left corner of a typical room, whose items are set out from there; unturned, an item\'s back faces -y (down the drawing), and turn turns it counter-clockwise. An entry from the office\'s folder is copied into the plan, so the plan reads the same without the folder.'
    + 'For an odd size, give the item its own width, depth, height, clearance or label: they are written on it and the entry fills the rest (a 1.40 × 0.70 desk from desk, a WC at 0.35 m high). A thing the library has no entry for is placed by its kind (storage, table, bed, toilet) with its width, depth and height: a 1.2 × 0.9 kennel as storage. '
    + `Many at once: items is a list of entries, each with the fields one call takes (name, x, y, and turn, floor, id, width, depth, height, clearance, label), up to ${PLACE_LIST_MOST}, placed in order as one change, in place of name, x and y; one entry refused refuses the list, naming it, and nothing is written. To furnish whole rooms by their use, use grid_furnish_rooms. `
    + 'Do not use to move or size an item already placed, or to add a room (grid_add_room). It replaces the plan file unless out is given. Lengths are metres, or text with their unit; angles are degrees.',
  args: {
    plan: PLAN_ARG,
    ...Object.fromEntries(Object.entries(PLACE_ENTRY_ARGS).map(([key, spec]) => [key, ['name', 'x', 'y'].includes(key) ? { ...spec, required: false, description: `${spec.description} Needed unless items is given.` } : spec])),
    items: {
      type: 'object',
      description: `Many entries placed in order as one change, in place of name, x and y: each an object with the fields one call takes (name, x and y needed). Up to ${PLACE_LIST_MOST}.`,
      examples: [[{ name: 'double-bed', x: 2, y: 1.2 }, { name: 'bedside-table', x: 1.05, y: 0.4 }, { name: 'wardrobe', x: 3.5, y: 2.7, turn: 180 }]],
      schema: { type: 'array', items: PLACE_ENTRY_SCHEMA, minItems: 1, maxItems: PLACE_LIST_MOST },
      read: (value) => {
        const list = value as readonly unknown[]
        if (list.length < 1 || list.length > PLACE_LIST_MOST) throw new ToolRefusal(`items takes a list of 1 to ${PLACE_LIST_MOST} entries.`)
        return list.map((entry, n) => readEntry(`entry ${n + 1} of items`, PLACE_ENTRY_ARGS, entry))
      },
    },
    out: OUT_ARG,
  },
  outputSchema: {
    ...EDIT_OUTPUT,
    properties: {
      ...(EDIT_OUTPUT['properties'] as Record<string, unknown>),
      placed: listSchema(STRING),
      fits: { type: 'boolean' },
      worthALook: listSchema(objectSchema({ code: STRING, id: STRING, message: STRING })),
    },
  },
  run(args, context) {
    const list = args['items'] as readonly Record<string, unknown>[] | undefined
    const single = Object.keys(PLACE_ENTRY_ARGS).filter((key) => args[key] !== undefined)
    if (list !== undefined && single.length > 0) throw new ToolRefusal(`Give items, or name, x and y for one entry, not both: ${single.join(', ')} ${single.length === 1 ? 'goes' : 'go'} in each entry of items.`)
    if (list === undefined) {
      const missing = ['name', 'x', 'y'].filter((key) => args[key] === undefined)
      if (missing.length > 0) throw new ToolRefusal(`Pass ${missing.join(', ')}: the library entry and where it goes, or items for several.`)
    }
    const project = projectOf(context)
    const file = planFileOf(project, args['plan'])
    return writeChange(context, args, (survey) => {
      const { library, problems } = libraryFor(project, file, survey.plan)
      const requests = list === undefined ? placeRequest(survey.plan, args) : list.map((entry, n) => placeRequest(survey.plan, entry, list.length > 1 ? `Entry ${n + 1} of items: ` : ''))
      return placeItems(survey, library, requests, problems)
    })
  },
}

// CNT-44: a room or a zone filled with desks, seats or tables at a pitch, as one group, in one call.
const FILL_FIELDS = {
  group: STRING,
  count: NUMBER,
  items: NUMBER,
  placed: listSchema(STRING),
  asked: NUMBER,
  rows: NUMBER,
  perRow: NUMBER,
  turn: NUMBER,
  pitch: NUMBER,
  rowPitch: NUMBER,
  aisle: NUMBER,
  backToBack: BOOLEAN,
  wallClearance: NUMBER,
  doorClearance: NUMBER,
  area: NUMBER,
  perModule: NULLABLE_NUMBER,
  leftOver: objectSchema({ alongRows: NUMBER, acrossRows: NUMBER }),
  givenUp: objectSchema({ door: NUMBER, column: NUMBER, item: NUMBER, shape: NUMBER, checks: NUMBER }),
  removed: NUMBER,
  dryRun: BOOLEAN,
}

const fillTool: GridTool = {
  name: 'grid_fill_room',
  title: 'Fill a room or zone with desks, seats or tables at a pitch',
  hint: 'change-plan',
  description:
    'Use this when the person asks how many desks, seats or tables fit in a room or zone, or to fill one with them: "how many desks fit in the hot-desk zone at 1.6 m", "fill the open office with bench desks back to back", "set out the café with tables for four". '
    + 'It repeats one library entry (a desk, a chair, a bench, or a set such as table-4-chairs; grid_measure what=library lists them) on a grid over the room\'s inside outline: pitch apart along each row, rows a module deep (two with back_to_back) plus the aisle apart, wall_clearance from the walls and door_clearance clear in front of every door, clear of the columns and of the items already there; Grid\'s own fit checks then take out any module they name. '
    + `Figures left out are Grid's own and the answer says so: the pitch is the module's width, the aisle ${FILL_AISLE} m, 0 m from the walls and ${FILL_DOOR_CLEARANCE} m in front of a door. With no turn it tries the rows square to the drawing and to the room's longest side and keeps the one that fits most. `
    + 'It writes the modules as one group, ids group-1, group-2 (a set\'s items group-1-1, group-1-2), and answers how many fit, against count if given, the rows, the floor each module has (the room\'s area over the count), what is left over along and across the rows, and how many places a door, a column, an item, the room\'s shape or Grid\'s checks took. dry_run true gives the same answer and writes nothing; replace true takes the group\'s earlier items out first, to fill again at another pitch. '
    + 'Do not use to place one item at a point (grid_place_item). In a plan with phases the change is building work; pass correction to fix the survey instead. It replaces the plan file unless out is given. Lengths are metres, or text with their unit; angles are degrees.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    room: { type: 'string', id: true, required: true, description: 'The room or zone to fill.', examples: ['open-office', 'hot-desks'] },
    name: { type: 'string', id: true, required: true, description: 'The library entry repeated: an item (desk, desk-1400, chair, sofa-2) or a set (table-4-chairs, table-6-chairs), or an office\'s own.', examples: ['desk', 'table-4-chairs'] },
    pitch: { type: 'number', length: true, description: 'Metres from one module\'s middle to the next along a row; at least the module\'s width. Its width when left out.', examples: [1.6], minimum: 0.1, maximum: 100 },
    aisle: { type: 'number', length: true, description: `The clear way between one row's modules (with the floor they keep in front) and the next row, in metres. ${FILL_AISLE} when left out.`, examples: [1.2], minimum: 0, maximum: 100 },
    back_to_back: { type: 'boolean', description: 'true to set the rows in pairs, back to back, as bench desks are, with the aisle between the pairs. false when left out.', examples: [true] },
    turn: { type: 'number', description: 'Degrees counter-clockwise the rows are turned: 0 runs them along x with the modules\' backs to -y, 90 along y with their backs to +x. Left out, Grid tries 0, 90, 180, 270 and square to the room\'s longest side, and keeps the one that fits most.', examples: [0, 90], minimum: -360, maximum: 360 },
    wall_clearance: { type: 'number', length: true, description: 'Metres kept clear between the modules and the room\'s walls and edges. 0 when left out.', examples: [0.9], minimum: 0, maximum: 100 },
    door_clearance: { type: 'number', length: true, description: `Metres kept clear in front of each door and doorless opening, on both sides of its wall. ${FILL_DOOR_CLEARANCE} when left out.`, examples: [1.5], minimum: 0, maximum: 100 },
    count: { type: 'number', description: `How many modules are wanted: at most this many are placed, and the answer says how many short. As many as fit (at most ${FILL_MOST}) when left out.`, examples: [40], minimum: 1, maximum: FILL_MOST },
    group: { type: 'string', id: true, description: 'The group\'s name, which its ids are made from (group-1, group-2). The entry\'s name when left out.', examples: ['hot-desk'] },
    label: { type: 'string', maxLength: NAME_MAX, description: 'For an item: what the drawing calls each one. Its library label when left out.', examples: ['Hot desk'] },
    replace: { type: 'boolean', description: 'true to take out the group\'s items placed before (ids group-1, group-2 …) and fill again. false when left out: a taken id is refused.', examples: [true] },
    dry_run: { type: 'boolean', description: 'true to answer how many fit and how, and write nothing. false when left out.', examples: [true] },
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: {
    ...objectSchema({ ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), ...FILL_FIELDS }, ['group', 'count', 'items', 'placed', 'rows', 'perRow', 'turn', 'pitch', 'rowPitch', 'aisle', 'backToBack', 'wallClearance', 'doorClearance', 'area', 'perModule', 'leftOver', 'givenUp', 'removed', 'dryRun']),
  },
  run(args, context) {
    const project = projectOf(context)
    const file = planFileOf(project, args['plan'])
    if (args['count'] !== undefined && !Number.isInteger(args['count'])) throw new ToolRefusal('count must be a whole number of modules.')
    const make = (survey: Parameters<typeof fillRoom>[0]) => {
      const { library, problems } = libraryFor(project, file, survey.plan)
      const request: FillRequest = {
        room: roomArg(survey.plan, args['room']),
        name: args['name'] as string,
        ...(args['pitch'] !== undefined ? { pitch: args['pitch'] as number } : {}),
        ...(args['aisle'] !== undefined ? { aisle: args['aisle'] as number } : {}),
        ...(args['back_to_back'] === true ? { backToBack: true } : {}),
        ...(args['turn'] !== undefined ? { turn: args['turn'] as number } : {}),
        ...(args['wall_clearance'] !== undefined ? { wallClearance: args['wall_clearance'] as number } : {}),
        ...(args['door_clearance'] !== undefined ? { doorClearance: args['door_clearance'] as number } : {}),
        ...(args['count'] !== undefined ? { count: args['count'] as number } : {}),
        ...(args['group'] !== undefined ? { group: args['group'] as string } : {}),
        ...(args['label'] !== undefined ? { label: args['label'] as string } : {}),
        ...(args['replace'] === true ? { replace: true } : {}),
      }
      return fillRoom(survey, library, request, problems)
    }
    if (args['dry_run'] !== true) {
      const answer = writeCorrectable(context, args, (survey) => {
        const patch = make(survey)
        if ((patch.extra?.['count'] as number) === 0) throw new EditRefused(`${patch.said.join(' ')} Nothing fits, so nothing was placed: try a smaller pitch or aisle, another turn, or dry_run to try set-outs.`)
        return patch
      })
      return { text: answer.text, data: { ...answer.data, dryRun: false } }
    }
    // A dry run: the same fill on the plan as it is, and nothing written.
    const { loaded } = readPlan(context, args['plan'], { whole: true, leftOutKept: true })
    let patch: ReturnType<typeof make>
    try {
      patch = make(surveyPlan(loaded.plan))
    } catch (error) {
      if (error instanceof EditRefused) throw new ToolRefusal(`${error.message} Nothing was written.`, { cause: error })
      throw error
    }
    const text = [...patch.said, ...(patch.guessed ?? []).map((line) => `Guessed: ${line}`), 'Dry run: nothing was written. Call again without dry_run to place them.'].join('\n')
    return { text, data: { ...(patch.extra ?? {}), changed: [...patch.said], guessed: [...(patch.guessed ?? [])], dryRun: true } }
  },
}

// WRT-72: a door, window or opening added to a plan that already has its walls.
const addOpeningTool: GridTool = {
  name: 'grid_add_opening',
  title: 'Add a door, window or opening',
  hint: 'change-plan',
  description:
    'Use this when the person asks to put a door, window or doorless opening in a wall that has none there: "a door in the bathroom\'s north wall", "a window in the kitchen, 0.6 from the east side", "a door between the hall and the living room", "a 2.4 m opening into the garden room", "a sliding door to the terrace". '
    + 'It adds one opening to the plan as it is, with nothing else rewritten (so it works over a plan with phases, where it is new work, or one with parts written by hand). Say where: room with side (that side of the room\'s wall) or room with between (the wall the two rooms share). Centred unless from and distance place it, as rooms text does: "0.25 from west" is from and distance, from a side of room. '
    + 'width, height and sill default to rooms text\'s own (a door 0.9 × 2.1 m; a window 1.2 m wide, sill 0.9 m, 1.2 m high; on a plan in the United States or in feet, a door 3 ft × 6 ft 8 in and a window 4 ft × 4 ft on a 3 ft sill). A door opens into a room or "outside" with opens_into and is hinged on the left or right as seen from a room with hinged; given neither it has no swing drawn, and the answer says so. A width that does not fit is refused with the wall\'s free stretches, as grid_change_opening refuses one, and nothing is written. '
    + 'With count, every or both it repeats the opening along that side of room instead, as one opening pattern on the wall there (margins clear at both ends of the side, floors the floors above it repeats on): "60 dock doors 3 × 3.2 along the warehouse\'s south side, a metre clear at each end" is one call, never sixty. '
    + 'Do not use to change, move or take out an opening already there (grid_change_opening), or to build a room (grid_add_room). In a plan with phases the change is building work; pass correction to fix the survey instead. It replaces the plan file unless out is given. Lengths are metres, or text with their unit (12\'6", 360 cm).',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    type: { type: 'string', enum: ['door', 'window', 'opening'], required: true, description: 'A door, a window or a doorless opening.', examples: ['door', 'window', 'opening'] },
    room: { type: 'string', id: true, required: true, description: 'The room whose side it goes in; with between, the first of the two rooms.', examples: ['bath', 'hall'] },
    side: { type: 'string', enum: DIRECTIONS, description: 'The side of room whose wall it goes in. Give this or between.', examples: ['north'] },
    between: { type: 'string', id: true, description: 'A second room: it goes in the wall the two rooms share. Give this or side.', examples: ['living'] },
    from: { type: 'string', enum: DIRECTIONS, description: 'With distance: the side of room (its inside face) its place is measured from, as rooms text says "0.25 from west".', examples: ['west'] },
    distance: { type: 'number', length: true, description: 'With from: metres from that side to the opening\'s nearer edge. Left out with from, it is centred.', examples: [0.25], minimum: 0, maximum: 100 },
    width: { type: 'number', length: true, description: 'The width of the hole in the wall, in metres. 0.9 for a door or opening, 1.2 for a window when left out.', examples: [0.9, 1.5], minimum: 0.3, maximum: limit('openingWidest') },
    height: { type: 'number', length: true, description: 'Its height, in metres. 2.1 for a door or opening, 1.2 for a window when left out (6 ft 8 in and 4 ft on a plan in the United States or in feet).', examples: [2.1, 1.2], minimum: 0.2, maximum: 10 },
    sill: { type: 'number', length: true, description: 'The height of its lower edge above the floor, in metres. 0.9 for a window, 0 otherwise when left out.', examples: [0.9, 0], minimum: 0, maximum: 5 },
    kind: { type: 'string', enum: [...OPENING_KINDS], description: 'Its kind. A door: single, double, sliding, pocket, folding, roller or garage. A window: single, double, sliding, fixed, high-level or hatch (a serving hatch, no glass).', examples: ['sliding', 'double'] },
    opens_into: { type: 'string', id: true, description: 'Doors: the room id it opens into, or "outside": one of the two sides of its wall.', examples: ['hall', 'outside'] },
    hinged: { type: 'string', enum: ['left', 'right'], description: 'Doors, with opens_into: the side it is hinged on as seen from seen_from, else from the room it opens into.', examples: ['left'] },
    seen_from: { type: 'string', id: true, description: 'Doors, with hinged: the room id it is seen from, or "outside". The room it opens into when left out.', examples: ['bedroom'] },
    id: { type: 'string', id: true, description: 'Its id (a pattern\'s, with count or every). Unstated, made from its type, room and side, and unique.', examples: ['door-bath'] },
    count: { type: 'number', description: 'With side: how many to repeat along that side of room, spread evenly between its margins (with every, that many every so far).', examples: [60], minimum: 1, maximum: 1000 },
    every: { type: 'number', length: true, description: 'With side: the pitch, centre to centre, from the side\'s first margin; as many as fit unless count is given too.', examples: [4.5], minimum: 0.1, maximum: 1000 },
    margins: { type: 'number', length: true, description: 'With count or every: kept clear at both ends of the side, in metres. 0 when left out.', examples: [1], minimum: 0, maximum: 1000 },
    floors: { type: 'array', items: { id: true }, minItems: 1, maxItems: 200, description: 'With count or every: the floors above it repeats on, the openings standing where they stand on this wall.', examples: [['first', 'second']] },
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    return writeCorrectable(context, args, (survey) => {
      // WRT-109: with a count or a pitch, an opening pattern along the room's side.
      if (args['count'] !== undefined || args['every'] !== undefined) {
        const room = roomArg(survey.plan, args['room'])
        if (args['side'] === undefined) throw new EditRefused(english(said('edit.pattern.side')))
        return addPatternOpening(survey, {
          type: args['type'] as 'door' | 'window' | 'opening',
          room,
          side: args['side'] as Direction,
          ...(args['count'] !== undefined ? { count: args['count'] as number } : {}),
          ...(args['every'] !== undefined ? { every: args['every'] as number } : {}),
          ...(args['margins'] !== undefined ? { margins: args['margins'] as number } : {}),
          ...(args['width'] !== undefined ? { width: args['width'] as number } : {}),
          ...(args['height'] !== undefined ? { height: args['height'] as number } : {}),
          ...(args['sill'] !== undefined ? { sill: args['sill'] as number } : {}),
          ...(args['kind'] !== undefined ? { kind: args['kind'] as (typeof OPENING_KINDS)[number] } : {}),
          ...(args['floors'] !== undefined ? { floors: args['floors'] as string[] } : {}),
          ...(args['id'] !== undefined ? { id: args['id'] as string } : {}),
        })
      }
      const room = roomArg(survey.plan, args['room'])
      const between = args['between'] !== undefined ? roomArg(survey.plan, args['between'], 'between room') : undefined
      if (args['opens_into'] !== undefined && args['opens_into'] !== 'outside') roomArg(survey.plan, args['opens_into'], 'opens_into room')
      if (args['seen_from'] !== undefined && args['seen_from'] !== 'outside') roomArg(survey.plan, args['seen_from'], 'seen_from room')
      return addOpening(survey, {
        type: args['type'] as 'door' | 'window' | 'opening',
        room,
        ...(args['side'] !== undefined ? { side: args['side'] as Direction } : {}),
        ...(between !== undefined ? { between } : {}),
        ...(args['from'] !== undefined ? { from: args['from'] as Direction } : {}),
        ...(args['distance'] !== undefined ? { distance: args['distance'] as number } : {}),
        ...(args['width'] !== undefined ? { width: args['width'] as number } : {}),
        ...(args['height'] !== undefined ? { height: args['height'] as number } : {}),
        ...(args['sill'] !== undefined ? { sill: args['sill'] as number } : {}),
        ...(args['kind'] !== undefined ? { kind: args['kind'] as (typeof OPENING_KINDS)[number] } : {}),
        ...(args['opens_into'] !== undefined ? { opensInto: args['opens_into'] as string } : {}),
        ...(args['hinged'] !== undefined ? { hinged: args['hinged'] as 'left' | 'right' } : {}),
        ...(args['seen_from'] !== undefined ? { seenFrom: args['seen_from'] as string } : {}),
        ...(args['id'] !== undefined ? { id: args['id'] as string } : {}),
      })
    })
  },
}

/** In the order `tools/list` gives them, after the other changes to the plan. */
export const EDIT_TOOLS: readonly GridTool[] = [mergeTool, splitTool, addRoomTool, stretchTool, renameTool, squareTool, placeTool, fillTool, addOpeningTool]
