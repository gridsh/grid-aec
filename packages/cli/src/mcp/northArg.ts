/**
 * ARE-129: north as people and surveys give it, a true-north bearing in degrees clockwise from up
 * the drawing, beside the plan file's own `north` (counter-clockwise, C7) and `north_points`.
 * `grid_set_site` and `grid_set_plan` take all three, one at a time.
 */
import { NORTH_WAYS } from '@ongrid/floorplan/rooms'
import { ToolRefusal, type GridTool } from './toolkit'

/** The argument: a bearing, clockwise from up the drawing. */
export const NORTH_BEARING_ARG: GridTool['args'][string] = {
  type: 'number',
  length: false,
  description: 'A true-north bearing, degrees clockwise from up the drawing. As a survey or a sketch\'s arrow gives it: 15 is north 15° to the right of up, written into the plan as north, counter-clockwise (-15). In place of north and north_points.',
  examples: [15, 270],
  minimum: 0,
  maximum: 360,
}

/** The north the call gives, counter-clockwise from up the drawing as the plan file holds it; undefined when it gives none. */
export function northOfArgs(args: Readonly<Record<string, unknown>>): number | undefined {
  const given = ['north', 'north_points', 'north_bearing'].filter((key) => args[key] !== undefined)
  if (given.length > 1) throw new ToolRefusal(`Give one of north, north_points and north_bearing, not ${given.join(' and ')}.`)
  if (args['north_points'] !== undefined) return NORTH_WAYS[args['north_points'] as string]!
  if (args['north_bearing'] !== undefined) {
    const turned = -(args['north_bearing'] as number)
    // Into (-180, 180]: 270 clockwise is 90 counter-clockwise.
    return (turned <= -180 ? turned + 360 : turned) + 0
  }
  return args['north'] as number | undefined
}
