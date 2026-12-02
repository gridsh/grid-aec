/**
 * WRT-100: `dry_run` on the tools that change a plan through `writeChange`. The call is worked
 * out as it would be made, on the plan as it is, and answered with its measures; nothing is
 * written. A tool with a `dry_run` of its own keeps it.
 */
import type { ArgSpec, GridTool } from './toolkit'

export const DRY_RUN_ARG_NAME = 'dry_run'

export const DRY_RUN_ARG: ArgSpec = {
  type: 'boolean',
  description: 'true to answer as the change would, writing nothing, out included.',
  examples: [true],
}

/** The tools whose change is made by `writeChange`, and so can be tried without it being written. */
export const DRY_RUN_TOOLS: ReadonlySet<string> = new Set([
  'grid_merge_rooms', 'grid_split_room', 'grid_add_room', 'grid_stretch', 'grid_rename_room', 'grid_square_scan',
  'grid_place_item', 'grid_add_opening', 'grid_change_opening', 'grid_change_wall', 'grid_move_room_side', 'grid_mirror',
  'grid_add_item', 'grid_move_item', 'grid_remove_item', 'grid_furnish_rooms', 'grid_lay_seats',
  'grid_move', 'grid_place_bays', 'grid_add_ramp', 'grid_place_modules', 'grid_mark_zone',
])

/** `dry_run`, on a tool in the list that has none of its own. */
export function dryRunArgs(tool: Pick<GridTool, 'name' | 'args'>): Readonly<Record<string, ArgSpec>> {
  if (!DRY_RUN_TOOLS.has(tool.name) || Object.hasOwn(tool.args, DRY_RUN_ARG_NAME)) return {}
  return { [DRY_RUN_ARG_NAME]: DRY_RUN_ARG }
}
