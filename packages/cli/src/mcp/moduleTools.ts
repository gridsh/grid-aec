/**
 * The module tool (LVL-33): `grid_place_modules` places a row of volumetric modules of a type,
 * the joint between them, on one floor or stacked on several, and adds the type when it is new.
 * It goes through `writeChange`, as every change does; the change is `edit/modules.ts`. What it
 * writes is the plan's own `modules` and `moduleTypes`, which the checks and `grid_schedule
 * of=modules` read.
 */
import { limit } from '@ongrid/floorplan/geometry'
import { NAME_MAX } from '../command/planText'
import { placeModules, type ModulesRequest, type ModuleTypeSizes } from '../edit/modules'
import { DECIMAL_IN_ARG, PLAN_ARG, STRING, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

const NUMBER = { type: 'number' } as const
/** The most modules one row may hold. */
export const MODULES_IN_A_ROW_MOST = 200

const size = (description: string, example: number, most: number) => ({ type: 'number' as const, length: true, description, examples: [example], minimum: 0.01, maximum: most })

export const placeModulesTool: GridTool = {
  name: 'grid_place_modules',
  title: 'Place a row of volumetric modules',
  hint: 'change-plan',
  description:
    'Use this when a building is made of volumetric modules, factory-made boxes: "eight 3.6 by 12 m classroom modules side by side with a 20 mm joint", "stack the same row on the first floor". '
    + 'It writes the plan\'s own modules, each a box with its own walls, floor and ceiling, which the checks and grid_schedule of=modules (the module count and schedule by type) read: never draw modules as rooms, which merges two modules\' walls into one and counts the joint as floor. '
    + 'Give group (the modules are <group>-1, <group>-2, ...), type, count and x, y, the row\'s first corner. A type the plan does not hold yet needs its width, length, height and wall, floor and ceiling thickness. The modules stand side by side across their width, or end to end with join end, joint apart (the type\'s joint when left out), turned about the corner by turn; floors places the same row on each floor named, so the modules stack. Placing a group again replaces its modules. '
    + 'Do not use for rooms inside a module (grid_write_rooms). It replaces the plan file unless out is given. Lengths are metres, or text with their unit.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    group: { type: 'string', id: true, required: true, description: 'The group\'s id: its modules are <group>-1, <group>-2 and on, across the floors.', examples: ['block-a', 'm'] },
    type: { type: 'string', id: true, required: true, description: 'The module type\'s id: the plan\'s, or a new one given its sizes.', examples: ['classroom'] },
    count: { type: 'number', required: true, description: 'How many modules in the row, on each floor.', examples: [8], minimum: 1, maximum: MODULES_IN_A_ROW_MOST },
    x: { type: 'number', length: true, required: true, description: 'With y: the row\'s first corner, its south-west corner before any turn.', examples: [0], minimum: -limit('largest'), maximum: limit('largest') },
    y: { type: 'number', length: true, required: true, description: 'With x: the row\'s first corner.', examples: [0], minimum: -limit('largest'), maximum: limit('largest') },
    join: { type: 'string', enum: ['side', 'end'], description: 'side: side by side, the row running east; end: end to end, running north. side when left out.', examples: ['side'] },
    joint: { type: 'number', length: true, description: 'The gap between two modules. The type\'s joint when left out.', examples: [0.02], minimum: 0, maximum: 10 },
    turn: { type: 'number', description: 'Degrees counter-clockwise the row turns about its first corner.', examples: [90], minimum: -360, maximum: 360 },
    floors: { type: 'array', description: 'The floors to place the same row on, so they stack. The ground floor when left out.', examples: [['ground', 'first']], items: { id: true }, minItems: 1, maxItems: 50 },
    name: { type: 'string', maxLength: NAME_MAX, description: 'For a new type: the person\'s name for it.', examples: ['Classroom module'] },
    width: size('For a new type: its outside width, across the row when side by side.', 3.6, 30),
    length: size('For a new type: its outside length.', 12, 60),
    height: size('For a new type: its outside height.', 3.2, 20),
    wall_thickness: size('For a new type: the thickness of its own walls.', 0.15, 2),
    floor_thickness: size('For a new type: the thickness of its own floor.', 0.25, 2),
    ceiling_thickness: size('For a new type: the thickness of its own ceiling.', 0.2, 2),
    type_joint: { type: 'number', length: true, description: 'For a new type: the joint it keeps from the next module.', examples: [0.02], minimum: 0, maximum: 10 },
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), modules: { type: 'number', description: 'The modules placed. A count.' }, group: STRING, type: STRING, first: STRING, last: STRING, total: NUMBER } },
  run(args, context) {
    const count = args['count'] as number
    if (!Number.isInteger(count)) throw new ToolRefusal('count takes a whole number.')
    const sizes: Partial<{ -readonly [K in keyof ModuleTypeSizes]: ModuleTypeSizes[K] }> = {}
    const read: Record<string, keyof ModuleTypeSizes> = { name: 'name', width: 'width', length: 'length', height: 'height', wall_thickness: 'wallThickness', floor_thickness: 'floorThickness', ceiling_thickness: 'ceilingThickness', type_joint: 'joint' }
    for (const [arg, key] of Object.entries(read)) {
      if (args[arg] !== undefined) (sizes as Record<string, unknown>)[key] = arg === 'name' ? (args[arg] as string).normalize('NFC') : args[arg]
    }
    const request: ModulesRequest = {
      group: args['group'] as string,
      type: args['type'] as string,
      ...(Object.keys(sizes).length === 0 ? {} : { sizes }),
      at: [args['x'] as number, args['y'] as number],
      count,
      ...(args['join'] === undefined ? {} : { join: args['join'] as 'side' | 'end' }),
      ...(args['joint'] === undefined ? {} : { joint: args['joint'] as number }),
      ...(args['turn'] === undefined ? {} : { turn: args['turn'] as number }),
      ...(args['floors'] === undefined ? {} : { floors: args['floors'] as string[] }),
    }
    return writeChange(context, args, (survey) => placeModules(survey, request))
  },
}

export const MODULE_TOOLS: readonly GridTool[] = [placeModulesTool]
