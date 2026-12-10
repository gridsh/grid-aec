/**
 * `grid_set_buildups` (CMD-141, C35): the plan's named build-ups written without editing the plan
 * file: added, changed, removed, and given to or taken off the walls, wall types, slabs and roofs
 * that are made of them. The change is `edit/buildUps.ts`, written through `writeChange` as every
 * change is; the section, the take-off and the check then read the build-ups (SHT-65).
 */
import { BUILD_UP_LAYER_KINDS } from '@ongrid/floorplan/types/floorplan'
import { setBuildUps } from '../edit/buildUps'
import { entrySchema, PLAN_ARG, readEntry, ToolRefusal, type ArgSpecs, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

export const SET_BUILDUPS_TOOL_NAME = 'grid_set_buildups'

/** The most layers in one build-up, the most build-ups one call removes and the most parts it names. */
const LAYERS_MOST = 30
const BUILDUPS_MOST = 50
const PARTS_MOST = 2000

/** One layer of a build-up, as a call's `layers` gives it. */
const LAYER_ARGS: ArgSpecs = {
  material: { type: 'string', required: true, maxLength: 120, description: 'What the layer is made of, in the person\'s words.', examples: ['Facing brick', 'Mineral wool'] },
  thickness: { type: 'number', length: true, required: true, description: 'The layer\'s thickness, in metres; 0 only for a membrane.', examples: [0.1, 0.002], minimum: 0, maximum: 3 },
  kind: { type: 'string', enum: BUILD_UP_LAYER_KINDS, description: 'What the layer is: solid when left out.', examples: ['insulation', 'cavity'] },
}
const LAYER_SCHEMA = entrySchema(LAYER_ARGS)

const IDS = (description: string, examples: string[][]): { type: 'array'; description: string; examples: string[][]; items: { id: true }; minItems: number; maxItems: number } => ({ type: 'array', description, examples, items: { id: true }, minItems: 1, maxItems: PARTS_MOST })

export const setBuildUpsTool: GridTool = {
  name: SET_BUILDUPS_TOOL_NAME,
  title: 'Set the plan\'s build-ups',
  hint: 'change-plan',
  description:
    'Use this when the person says what walls, floors or roofs are made of, layer by layer: "the outside walls are brick, a 50 mm cavity, insulation and block", "the slab is 50 mm screed on 200 mm concrete", "the flat roof is a membrane on insulation on a deck". '
    + 'It adds a named build-up with its layers (name and layers), changes one\'s name or layers, or takes build-ups out (remove), and gives a build-up to walls (walls), wall types (wall_types), the slab a floor stands on (slabs) or the roof over a floor (roofs), by id; unassign takes it off them again. A wall\'s layers run from its outside face in, a slab\'s and a roof\'s from the top down; a layer is a material, a thickness in metres and, if it says so, its kind. '
    + 'The section then draws a part with its own layers, grid_takeoff lists each layer\'s volume, and grid_check says when a part is not as thick as its build-up. A build-up the plan does not hold, a part it does not have, a layer with no thickness that is not a membrane, build-ups still in use and layers that add up to a different thickness from the wall or slab that takes them are each refused, saying why, and nothing is written. Make the wall or the slab as thick as its layers first (grid_change_wall, grid_set). A roof states no thickness of its own, so its build-up is checked against nothing. '
    + 'examples: true adds Grid\'s three neutral examples, a timber stud wall (115 mm), a masonry cavity wall (350 mm) and a concrete slab (250 mm), each named as an example and tied to no country or standard, to copy from and change to the project\'s own; the same call may give one to parts (build_up with its id). '
    + 'It answers with what changed. Do not use to change a wall\'s thickness (grid_change_wall) or for a wall type\'s other values (grid_change_type). It replaces the plan file unless out is given. Lengths are metres, or text with their unit (50 mm).',
  args: {
    plan: PLAN_ARG,
    build_up: { type: 'string', id: true, description: 'The id of the build-up to add or change, or to give to or take off parts. Needed unless only remove is given.', examples: ['cavity-wall', 'slab-screed'] },
    name: { type: 'string', maxLength: 120, description: 'The build-up\'s name. Needed to add one.', examples: ['Cavity wall', 'Screeded slab'] },
    layers: {
      type: 'object',
      description: `The build-up's layers in order, each with material and thickness (metres) and, if it says so, kind (${BUILD_UP_LAYER_KINDS.join(', ')}). They replace the build-up's own. Needed to add one.`,
      examples: [[{ material: 'Facing brick', thickness: 0.1 }, { material: 'Air', thickness: 0.05, kind: 'cavity' }, { material: 'Mineral wool', thickness: 0.1, kind: 'insulation' }, { material: 'Blockwork', thickness: 0.1 }]],
      schema: { type: 'array', items: LAYER_SCHEMA, minItems: 1, maxItems: LAYERS_MOST },
      read: (value) => {
        const list = value as readonly unknown[]
        if (list.length < 1 || list.length > LAYERS_MOST) throw new ToolRefusal(`layers takes a list of 1 to ${LAYERS_MOST} layers.`)
        return list.map((layer, n) => readEntry(`layer ${n + 1} of layers`, LAYER_ARGS, layer))
      },
    },
    walls: IDS('Walls, by id, that are made of the build-up.', [['w-north', 'w-east']]),
    wall_types: IDS('Wall types, by id, whose walls are made of the build-up (a wall that names its own keeps it).', [['stud-100']]),
    slabs: IDS('Floors, by id, whose slab is made of the build-up.', [['ground', 'first']]),
    roofs: IDS('Floors, by id, whose roof is made of the build-up. A roof has no thickness to check it against.', [['first']]),
    unassign: { type: 'boolean', description: 'true takes the build-up off the walls, wall types, slabs and roofs named, instead of giving it to them.', examples: [true] },
    remove: { type: 'array', description: 'Build-ups to take out of the plan, by id. One a part still names is refused: take it off the part first.', examples: [['old-wall']], items: { id: true }, minItems: 1, maxItems: BUILDUPS_MOST },
    examples: { type: 'boolean', description: 'true adds Grid\'s three neutral example build-ups (example-timber-stud-wall, example-masonry-cavity-wall, example-concrete-slab) that the plan does not hold yet.', examples: [true] },
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    return writeChange(context, args, (survey) =>
      setBuildUps(survey, {
        ...(args['build_up'] === undefined ? {} : { id: args['build_up'] as string }),
        ...(args['name'] === undefined ? {} : { name: args['name'] as string }),
        ...(args['layers'] === undefined ? {} : { layers: args['layers'] as Record<string, unknown>[] }),
        ...(args['walls'] === undefined ? {} : { walls: args['walls'] as string[] }),
        ...(args['wall_types'] === undefined ? {} : { wallTypes: args['wall_types'] as string[] }),
        ...(args['slabs'] === undefined ? {} : { slabs: args['slabs'] as string[] }),
        ...(args['roofs'] === undefined ? {} : { roofs: args['roofs'] as string[] }),
        ...(args['unassign'] === true ? { unassign: true } : {}),
        ...(args['remove'] === undefined ? {} : { remove: args['remove'] as string[] }),
        ...(args['examples'] === true ? { examples: true } : {}),
      })
    )
  },
}
