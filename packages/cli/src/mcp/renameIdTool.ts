/**
 * `grid_rename_id` (WRT-102): a room's, wall's, opening's or item's id changed, and every place
 * the plan names it changed with it. The change is `edit/renameId.ts`, written through
 * `writeChange` as every change is, so it answers with the receipt every edit gives, refuses with
 * nothing written when it would break the drawing, and takes `based_on` through the server.
 */
import { ID_KINDS, type IdKind } from '../edit/idRefs'
import { renameId } from '../edit/renameId'
import { objectSchema, PLAN_ARG, STRING, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

export const renameIdTool: GridTool = {
  name: 'grid_rename_id',
  title: 'Change the id of a room, wall, opening or item',
  hint: 'change-plan',
  description:
    'Use this when an id has to change: "call the wall w-kitchen-n", "that id is refused, give the room a plain one", "the door should be d-front". '
    + 'It gives one room, wall, opening or fixture and furniture item a new id, and every place the plan names the old one says the new one: the rooms\' boundaries and holes, the openings\' walls, a flat\'s or a typical floor\'s rooms, the front, notes, views, taped lengths, accessible routes, finish faces and bands, an item\'s serving pass and the marks on the part. '
    + 'It is refused, with nothing written, when no part has the id, when two kinds do and kind does not say which, or when another part of the same kind already has the new id. It answers with what was renamed and how many other places named it (renamed). '
    + 'Do not use to change a room\'s name, use or finishes (grid_rename_room), or any other field of a part (grid_set); only the plan file changes, so a note set aside as seen on the part is new again. It changes no length and no figure in metres. It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    id: { type: 'string', id: true, required: true, description: 'The id the part has now, as grid_find lists it.', examples: ['w3', 'bed2'] },
    to: { type: 'string', id: true, required: true, description: 'The id it is to have: letters, digits, dash, underscore and dot.', examples: ['w-kitchen-n', 'bedroom-2'] },
    kind: { type: 'string', enum: ID_KINDS, description: 'Which kind of part the id names, when one id is used by two kinds (a room and a wall both called "hall").', examples: ['wall'] },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), renamed: objectSchema({ kind: STRING, from: STRING, to: STRING, moved: { type: 'number' } }, ['kind', 'from', 'to', 'moved']) } },
  run(args, context) {
    return writeChange(context, args, (_survey, _problemsOf, stated) =>
      renameId(stated, { id: args['id'] as string, to: args['to'] as string, ...(args['kind'] === undefined ? {} : { kind: args['kind'] as IdKind }) }),
    )
  },
}
