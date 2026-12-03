/**
 * The extension tool (WRT-108): `grid_add_extension` builds an extension across a side of the
 * building in one call: its depth, its width (the full width between party walls by default), the
 * party walls carried out, the old wall knocked through or kept, and its own roof. The change is
 * `edit/extension.ts`, written through `writeCorrectable` as the room edits are, so in a plan with
 * phases it is the work.
 */
import { limit } from '@ongrid/floorplan/geometry'
import { DIRECTIONS, type Direction } from '../edit/edits'
import { addExtension, EXTENSION_ROOFS, OLD_WALL, type ExtensionRoof, type OldWall } from '../edit/extension'
import { NAME_MAX } from '../command/planText'
import { DECIMAL_IN_ARG, floorArg, PLAN_ARG, type GridTool } from './toolkit'
import { CORRECTION_ARG, EDIT_OUTPUT, OUT_ARG, writeCorrectable } from './writeTools'

export const addExtensionTool: GridTool = {
  name: 'grid_add_extension',
  title: 'Build an extension across a side of the building',
  hint: 'change-plan',
  description:
    'Use this when the person asks for an extension across a side of the house: "a 3 m rear extension, full width, knocked through to the kitchen", "a 4 m wide side return extension against the party wall". '
    + 'It finds the outside walls along that side of the floor and the walls they end on, carries the party walls (or the house\'s own side walls) the extension ends on out to its new end wall, builds its own side wall where it stops short of one, and knocks the old wall through (old_wall open, the default: a dividing line, its doors and windows taken out) or keeps it (old_wall keep: an inside wall, its doors and windows kept, or opening_width for a new opening). '
    + 'Its walls take thickness, else the old outside wall\'s. It takes its own roof over the new room: flat, or mono-pitch, gable or hip at a pitch, rising towards the house; on a floor whose roof covers all of it, that roof is kept over the old rooms and the extension\'s is flat. '
    + 'Depth is from the old wall\'s outside face to the new end wall\'s outside face; width between the outside faces of its sides, or a party wall\'s centre line, the full width when left out. A width that does not fit is refused naming the end it runs past and by how much. '
    + 'Do not use for a room against one room\'s side (grid_add_room) or to make a room bigger (grid_move_room_side, grid_stretch). In a plan with phases the change is building work; pass correction to fix the survey instead. It replaces the plan file unless out is given. Lengths are metres, or text with their unit.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    side: { type: 'string', enum: DIRECTIONS, required: true, description: 'The side of the building it is built across: north is the top of the drawing.', examples: ['south'] },
    depth: { type: 'number', length: true, required: true, description: 'Metres out from the old wall\'s outside face to the new end wall\'s outside face.', examples: [3], minimum: 0.5, maximum: 100 },
    width: { type: 'number', length: true, description: 'Metres along the side, between the outside faces of its sides (a party wall\'s centre line). The full width between the party walls, or the house\'s corners, when left out.', examples: [4], minimum: 0.5, maximum: 200 },
    from: { type: 'string', enum: DIRECTIONS, description: 'With width: the end of the side it stands against (west or east on a north or south side). Left out, the one party wall, else centred.', examples: ['west'] },
    distance: { type: 'number', length: true, description: 'With from: metres from that end to its side.', examples: [0.5], minimum: 0, maximum: 200 },
    floor: { type: 'string', id: true, description: 'The floor it is built on, by id or name. The ground floor when left out.', examples: ['ground'] },
    room: { type: 'string', id: true, description: 'The new room\'s id. extension when left out.', examples: ['extension'] },
    name: { type: 'string', maxLength: NAME_MAX, description: 'The new room\'s name. Extension when left out.', examples: ['Kitchen extension'] },
    use: { type: 'string', use: true, description: 'The new room\'s use, such as kitchen or living.', examples: ['kitchen'] },
    thickness: { type: 'number', length: true, description: 'Metres: the thickness of its new walls. The old outside wall\'s when left out.', examples: [0.3], minimum: 0.05, maximum: 2 },
    old_wall: { type: 'string', enum: OLD_WALL, description: 'open, the default, knocks the old wall it covers through; keep keeps it as an inside wall.', examples: ['open', 'keep'] },
    opening_width: { type: 'number', length: true, description: 'With old_wall keep: a doorless opening in the kept wall, centred, in metres.', examples: [2.4], minimum: 0, maximum: limit('openingWidest') },
    door_width: { type: 'number', length: true, description: 'A door in its end wall, to the outside, centred, in metres.', examples: [0.9], minimum: 0, maximum: limit('openingWidest') },
    roof: { type: 'string', enum: EXTENSION_ROOFS, description: 'Its own roof: flat (the default), mono-pitch (rising towards the house), gable or hip.', examples: ['mono-pitch'] },
    pitch: { type: 'number', description: 'Degrees: the pitch of a mono-pitch, gable or hip roof.', examples: [15], minimum: 1, maximum: 75 },
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    return writeCorrectable(context, args, (survey) => {
      const floor = floorArg(survey.plan, args['floor'])
      return addExtension(survey, {
        side: args['side'] as Direction,
        depth: args['depth'] as number,
        ...(args['width'] !== undefined ? { width: args['width'] as number } : {}),
        ...(args['from'] !== undefined ? { from: args['from'] as Direction } : {}),
        ...(args['distance'] !== undefined ? { distance: args['distance'] as number } : {}),
        ...(floor !== undefined ? { floor } : {}),
        ...(args['room'] !== undefined ? { id: args['room'] as string } : {}),
        ...(args['name'] !== undefined ? { name: args['name'] as string } : {}),
        ...(args['use'] !== undefined ? { use: args['use'] as string } : {}),
        ...(args['thickness'] !== undefined ? { thickness: args['thickness'] as number } : {}),
        ...(args['old_wall'] !== undefined ? { oldWall: args['old_wall'] as OldWall } : {}),
        ...(args['opening_width'] !== undefined ? { openingWidth: args['opening_width'] as number } : {}),
        ...(args['door_width'] !== undefined ? { doorWidth: args['door_width'] as number } : {}),
        ...(args['roof'] !== undefined ? { roof: args['roof'] as ExtensionRoof } : {}),
        ...(args['pitch'] !== undefined ? { pitch: args['pitch'] as number } : {}),
      })
    })
  },
}
