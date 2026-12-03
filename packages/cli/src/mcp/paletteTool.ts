/**
 * `grid_set_colours` (VEW-139, C38): the colours the plan keeps for a field, so every plan picture
 * coloured by the field draws its values in them without `colours` on each call. The change is
 * `edit/palettes.ts`, through `writeChange` as every change is; `grid_view` reads the palette.
 */
import { setPalette } from '../edit/palettes'
import { colourPairs, COLOUR_NAMES, valueKey } from './colourMap'
import { PLAN_ARG, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'

export const setColoursTool: GridTool = {
  name: 'grid_set_colours',
  title: 'Keep the colours of a field\'s values in the plan',
  hint: 'change-plan',
  description:
    'Use this when the person wants a field\'s colours kept for every picture: "always show available lots green, reserved amber and sold red", "Sales is blue on every plan". '
    + 'It keeps in the plan the colour of each value of the field, a fact or a field as grid_fields names it; every grid_view kind=plan coloured by that field (colour, or grid_count\'s view) then uses them, unless the call gives colours of its own. It replaces the field\'s earlier colours; remove takes them out. '
    + 'Do not use for one picture only (grid_view colours). It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    field: { type: 'string', required: true, maxLength: 120, description: 'The field or fact the colours are for, as grid_fields names it.', examples: ['availability', 'department'] },
    colours: {
      type: 'object',
      description: `Each value with its colour: a name (${Object.keys(COLOUR_NAMES).filter((name) => name !== 'gray').join(', ')}) or a hex code. Values match in any letter case.`,
      examples: [{ available: 'green', reserved: 'amber', sold: 'red' }],
      schema: { type: 'object', properties: {}, additionalProperties: { type: 'string', maxLength: 20 }, minProperties: 1 },
      read: (value) => colourPairs(value, 'colours'),
    },
    remove: { type: 'boolean', description: 'true takes the field\'s colours out of the plan.', examples: [true] },
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    const pairs = args['colours'] as [string, string][] | undefined
    const remove = args['remove'] === true
    if ((pairs === undefined) === !remove) throw new ToolRefusal('Give colours to keep, or remove=true to take them out, not both and not neither.')
    // One colour a value: the last given for words that match in any letter case.
    const colours = pairs === undefined ? null : new Map([...new Map(pairs.map(([words, hex]) => [valueKey(words), [words, hex] as const])).values()])
    return writeChange(context, args, (survey) => setPalette(survey, args['field'] as string, colours))
  },
}
