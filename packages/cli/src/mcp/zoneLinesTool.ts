/**
 * `grid_zone_lines` (CMD-79): zones drawn across the plan as bands between lines, which split the
 * rooms they run through, mark the walls on them bulkheads (and their doors fire doors) and give
 * every room its zone as a fact. The change is `edit/zoneLines.ts`, written through `writeChange`
 * as every change is.
 */
import { NAME_MAX } from '../command/planText'
import { zoneLines, type ZoneBand } from '../edit/zoneLines'
import { entrySchema, FLOOR_ARG, floorArg, listSchema, NULLABLE_STRING, NUMBER, objectSchema, PLAN_ARG, readEntry, STRING, ToolRefusal, type ArgSpecs, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

export const ZONE_LINES_TOOL_NAME = 'grid_zone_lines'

/** The most zones one call draws. */
const ZONES_MAX = 50

const ZONE_ARGS: ArgSpecs = {
  id: { type: 'string', id: true, required: true, description: 'The zone\'s id, which each room in it carries as its zone.', examples: ['fz2'] },
  name: { type: 'string', maxLength: NAME_MAX, description: 'Its name, which each room in it carries as its zone name.', examples: ['Fire zone 2'] },
  from: { type: 'number', length: true, minimum: -100000, maximum: 100000, description: 'Where the band starts along axis, in plan metres. To the plan\'s edge when left out.', examples: [40] },
  to: { type: 'number', length: true, minimum: -100000, maximum: 100000, description: 'Where it ends. To the plan\'s edge when left out.', examples: [80] },
}

const ZONE_DONE = objectSchema({ id: STRING, name: NULLABLE_STRING, rooms: { ...listSchema(STRING), description: 'The ids of the rooms in the zone.' }, area: { ...NUMBER, description: 'The rooms\' net floor, in square metres.' } })
const BETWEEN_DONE = objectSchema({ zones: { ...STRING, description: 'The zones on the two sides of the bulkheads, as "fz1 / fz2".' }, walls: listSchema(STRING), doors: listSchema(STRING) })
const LINE = { ...NUMBER, description: 'Where the zone line runs along the axis, in metres.' }

export const zoneLinesTool: GridTool = {
  name: ZONE_LINES_TOOL_NAME,
  title: 'Draw zone lines across the plan',
  hint: 'change-plan',
  description:
    'Use this when the person divides the whole plan into zones by lines across it: fire zones every 40 m along a ship\'s deck, compartments of a long wing, "zone fz2 Fire zone 2 from x 40 to x 80". '
    + 'zones gives each band (id, name, from, to along axis x or y; an end left out runs to the plan\'s edge), on one floor or every floor. In one call every room a line runs through is split on it with a door in the new wall (door_width 0 for none), every wall standing on a line becomes a bulkhead (the fact bulkhead names its two zones, "fz1 / fz2"), fire_doors marks the doors in bulkheads fire doors, rating gives bulkheads and their doors a fire rating, and every room gets the zone its middle lies in as the facts zone and zone name. '
    + 'It answers each zone\'s rooms and net area and the bulkhead doors between each two zones; grid_count by=zone sum=area, grid_find and grid_view colour then read the zones. Called again with the same zones it splits nothing twice. '
    + 'Do not use for a zone inside one open room with no wall (a bar in a lounge), or to give a few rooms a fact (grid_set_facts). A room that is not a plain rectangle is not split and is named. A length is metres unless it gives its unit. It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    zones: {
      type: 'object',
      required: true,
      description: 'The zones, each a band: id, name, from and to along axis, in plan metres. Bands may touch but not overlap.',
      examples: [[{ id: 'fz1', name: 'Fire zone 1', to: 40 }, { id: 'fz2', name: 'Fire zone 2', from: 40, to: 80 }, { id: 'fz3', name: 'Fire zone 3', from: 80 }]],
      schema: { type: 'array', items: entrySchema(ZONE_ARGS), minItems: 1, maxItems: ZONES_MAX },
      read: (value) => {
        if (!Array.isArray(value) || value.length === 0) throw new ToolRefusal('zones takes a list of zones, each with an id and from or to.')
        if (value.length > ZONES_MAX) throw new ToolRefusal(`zones takes at most ${ZONES_MAX} zones in one call.`)
        return value.map((raw, i) => {
          const entry = readEntry(`zones[${i}]`, ZONE_ARGS, raw)
          return {
            id: entry['id'] as string,
            ...(entry['name'] === undefined ? {} : { name: (entry['name'] as string).normalize('NFC') }),
            ...(entry['from'] === undefined ? {} : { from: entry['from'] as number }),
            ...(entry['to'] === undefined ? {} : { to: entry['to'] as number }),
          } satisfies ZoneBand
        })
      },
    },
    axis: { type: 'string', enum: ['x', 'y'], description: 'x for lines of constant x (bands from west to east), y for lines of constant y. x when left out.', examples: ['x', 'y'] },
    floor: { ...FLOOR_ARG, description: 'Only this floor. Every floor when left out.' },
    fact: { type: 'string', maxLength: NAME_MAX, description: 'The name of the fact each room carries its zone in, and with " name" its zone\'s name. zone when left out.', examples: ['fire zone'] },
    fire_doors: { type: 'boolean', description: 'true to mark every door in a bulkhead a fire door (the fact fire door). false when left out.', examples: [true] },
    rating: { type: 'string', maxLength: NAME_MAX, description: 'A fire rating the bulkheads and their doors carry (the fact fire rating).', examples: ['A-60'] },
    thickness: { type: 'number', length: true, minimum: 0.05, maximum: 1, description: 'The thickness of each new wall a split draws, in metres. The split\'s own when left out.', examples: [0.12] },
    door_width: { type: 'number', length: true, minimum: 0, maximum: 5, description: 'The width of the door in each new wall; 0 for none. The split\'s own when left out.', examples: [1.2, 0] },
    out: OUT_ARG,
  },
  outputSchema: {
    ...EDIT_OUTPUT,
    properties: {
      ...(EDIT_OUTPUT['properties'] as Record<string, unknown>),
      zoneLines: objectSchema({
        zones: listSchema(ZONE_DONE),
        between: listSchema(BETWEEN_DONE),
        split: { ...listSchema(objectSchema({ room: STRING, line: LINE, newRoom: STRING })), description: 'The rooms split on a zone line, each with the line and the new room.' },
        notSplit: listSchema(objectSchema({ room: STRING, line: LINE, why: STRING })),
        noZone: listSchema(STRING),
      }),
    },
  },
  run(args, context) {
    return writeChange(context, args, (survey) => {
      const floor = floorArg(survey.plan, args['floor'])
      return zoneLines(survey, {
        zones: args['zones'] as ZoneBand[],
        axis: (args['axis'] as 'x' | 'y' | undefined) ?? 'x',
        ...(floor === undefined ? {} : { floor }),
        ...(args['fact'] === undefined ? {} : { fact: (args['fact'] as string).normalize('NFC') }),
        ...(args['fire_doors'] === undefined ? {} : { fireDoors: args['fire_doors'] as boolean }),
        ...(args['rating'] === undefined ? {} : { rating: (args['rating'] as string).normalize('NFC') }),
        ...(args['thickness'] === undefined ? {} : { thickness: args['thickness'] as number }),
        ...(args['door_width'] === undefined ? {} : { doorWidth: args['door_width'] as number }),
      })
    })
  },
}
