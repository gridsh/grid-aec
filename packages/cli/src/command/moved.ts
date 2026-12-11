/**
 * CMD-149: the commands that left the command line, each with what it did and where that is now.
 * The command line keeps what a model cannot work out on its own (`init`, `ci`, `check`, `areas`,
 * `schedule`, `takeoff`, `diff`, `sheet`, `mcp`, the page of `preview` and who sits where in
 * `seats`); every other operation is a library function (`import { compileRooms } from 'grid-aec'`,
 * docs/from-code.md) and a tool of the tool server (`grid mcp`, docs/tool-server.md).
 *
 * Typing one of them is refused with the usage code and one line saying where it went. The same
 * table is the list docs/commands.md gives.
 */

export interface MovedCommand {
  /** What the command did, in a few words. */
  readonly did: string
  /** The library function that does it now. */
  readonly fn: string
  /** The tool of the tool server that does it now. */
  readonly tool: string
  /** The whole line, for a command that went to another command and not to a function. */
  readonly line?: string
}

/** The commands removed, in the order the overview used to list them. */
export const MOVED_COMMANDS = {
  write: { did: 'wrote a plan from rooms text, a first layout from the brief, a phone room scan or a DXF or IFC drawing', fn: 'compileRooms (a new plan) and writeRooms', tool: 'grid_write_rooms' },
  edit: { did: 'changed a plan, one verb for each change (opening, wall, move-side, merge, split, add-room, rename and the others)', fn: 'the verb\'s function (rename is renameRoom, move-side is moveRoomSide, add-room is addRoom)', tool: 'the verb\'s tool (rename is grid_rename_room, move-side is grid_move_room_side, add-room is grid_add_room)' },
  copy: { did: 'copied the plan to a new file to start another option', fn: 'copyPlan', tool: 'grid_copy_plan' },
  mark: { did: 'kept the plan as it is now under a name, listed the markers or took one off', fn: 'markStart', tool: 'grid_mark_start' },
  describe: { did: 'described the plan in words, as rooms text or walked room by room', fn: 'describePlan', tool: 'grid_describe' },
  measure: { did: 'measured a room, a wall, a distance, a fit or a route', fn: 'measurePlan', tool: 'grid_measure' },
  count: { did: 'counted parts by kind, field or fact', fn: 'countPlan', tool: 'grid_count' },
  find: { did: 'found the parts that meet every condition', fn: 'findInPlan', tool: 'grid_find' },
  fields: { did: 'listed the fields and facts each kind of part has', fn: 'planFields', tool: 'grid_fields' },
  compare: { did: 'compared 2 to 6 plans, the first with each of the others', fn: 'comparePlans', tool: 'grid_compare' },
  brief: { did: 'read the brief beside the plan and said each line met or missed', fn: 'writeBrief (with no brief sent)', tool: 'grid_write_brief' },
  draw: { did: 'drew a floor, a section, a side or the 3D model as SVG or PNG', fn: 'drawPlan', tool: 'grid_view' },
  export: { did: 'wrote the plan as a GLB, OBJ, USDZ, JSON or GeoJSON file, a table as CSV or XLSX, or a robot map', fn: 'exportPlan', tool: 'grid_export' },
  tidy: { did: 'listed the faults where walls meet and made the fixes chosen', fn: 'tidyPlan', tool: 'grid_tidy' },
  occupancy: { did: 'listed who sits where, as seats does', fn: 'none', tool: 'none', line: 'occupancy was the earlier name of seats: run grid seats.' },
  serve: { did: 'started the tool server for an agent\'s host', fn: 'callTool', tool: 'grid mcp', line: 'serve was mcp under another name: run grid mcp, which takes the same options.' },
  batch: { did: 'ran one tool call per line of standard input and answered one JSON line each', fn: 'callTool', tool: 'any tool, through grid mcp' },
} as const satisfies Record<string, MovedCommand>

export type MovedName = keyof typeof MOVED_COMMANDS

export function isMovedCommand(name: string): name is MovedName {
  return Object.hasOwn(MOVED_COMMANDS, name)
}

/** The one line a removed command is refused with. */
export function movedLine(name: MovedName): string {
  const moved: MovedCommand = MOVED_COMMANDS[name]
  if (moved.line !== undefined) return moved.line
  return `${name} is not a command any more: it ${moved.did}. That is the library function ${moved.fn} and the tool ${moved.tool} (grid mcp serves the tools).`
}
