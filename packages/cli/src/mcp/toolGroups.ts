/**
 * CMD-52: the tool groups `grid mcp --tools` lists, for an app or an agent that needs one part of
 * Grid. `grid_project` and `grid_help` are in every list. A tool not named here is in the group
 * of its hint (a reading tool `view`, a file written beside the plan `write`, a change `edit`),
 * so a tool another change adds lands in a group without an edit here.
 */
import { UsageError } from '../command/options'
import type { GridTool, Hint } from './toolkit'

export const TOOL_GROUPS = ['view', 'areas', 'write', 'edit', 'layout'] as const
export type ToolGroup = (typeof TOOL_GROUPS)[number]

/** What each group is for, for `grid_help` and the option's help. */
export const GROUP_SUMMARIES: Readonly<Record<ToolGroup, string>> = {
  view: 'Read, show and check a plan: describe, view, check, compare, diff, the preview, export and the sheet.',
  areas: 'Measure a plan: areas, take-off, schedules, fields, find, count and measure.',
  write: 'Write a plan: from rooms text, the brief, a building, a fit-out, the plan, site and trace settings.',
  edit: 'Change a plan already written: rooms, walls, openings, items, stairs, phases, facts, undo and restore.',
  // CMD-156: left out of a server's list unless asked for by name.
  layout: "Grid's layout generators: tidy layouts, options and arrangements, start homes. Not listed unless asked.",
}

/** The tools every list holds, whatever the groups. */
export const ALWAYS_LISTED: ReadonlySet<string> = new Set(['grid_project', 'grid_help'])

/** The tools whose group is not the one their hint gives. */
const NAMED: Readonly<Record<string, ToolGroup>> = {
  grid_areas: 'areas',
  grid_takeoff: 'areas',
  grid_schedule: 'areas',
  grid_fields: 'areas',
  grid_find: 'areas',
  grid_count: 'areas',
  grid_measure: 'areas',
  // ARE-131: a test fit on the plot is a measure.
  grid_fit_on_site: 'areas',
  grid_view: 'view',
  grid_preview: 'view',
  grid_preview_sync: 'view',
  grid_marks: 'view',
  grid_export: 'view',
  grid_sheet: 'view',
  // SHT-82: the agent's own pages as one PDF, beside the sheet.
  grid_compose: 'view',
  grid_map: 'view',
  // SHT-79: a drawing part, for a page composed elsewhere, is a drawing.
  grid_part: 'view',
  // SHT-90: the key figures are measures of the plan.
  grid_figures: 'areas',
  grid_mark_seen: 'view',
  grid_review_notes: 'view',
  grid_words: 'view',
  grid_save_view: 'view',
  grid_mark_start: 'edit',
  // CMD-153: a tag and the set written: neither reads nor draws only, so not the view group.
  grid_issue: 'edit',
  grid_phase_from: 'edit',
  grid_write_rooms: 'write',
  // CMD-156: typical homes started from their kind and size are a layout generator.
  grid_start_homes: 'layout',
  grid_write_building: 'write',
  grid_start_fit_out: 'write',
  grid_set_plan: 'write',
  grid_set_site: 'write',
  grid_change_site: 'write',
  grid_set_datums: 'write',
  grid_place_trace: 'write',
  grid_set_building: 'write',
  grid_set_levels: 'write',
  // LVL-37: which floors and rooms are copies of which, beside the floors' levels.
  grid_link: 'write',
}

const BY_HINT: Readonly<Record<Hint, ToolGroup>> = { read: 'view', 'write-file': 'write', 'change-plan': 'edit' }

/** The group a tool is listed in. */
export function groupOf(tool: Pick<GridTool, 'name' | 'hint'>): ToolGroup {
  return NAMED[tool.name] ?? BY_HINT[tool.hint]
}

/** CMD-156: whether the groups given ask for the layout generators, by name. */
export function layoutAsked(groups: readonly ToolGroup[] | undefined): boolean {
  return groups?.includes('layout') === true
}

/**
 * Whether a list of the groups given holds the tool. CMD-156: with no groups, every tool but the layout
 * group's; grid_write_rooms is also listed when the layout group is asked for, as it takes layout=tidy then.
 */
export function inGroups(tool: Pick<GridTool, 'name' | 'hint'>, groups: readonly ToolGroup[] | undefined): boolean {
  if (groups === undefined) return groupOf(tool) !== 'layout'
  return ALWAYS_LISTED.has(tool.name) || groups.includes(groupOf(tool)) || (layoutAsked(groups) && tool.name === 'grid_write_rooms')
}

/** The groups `--tools` names, split at commas; a group Grid does not know is refused by name. */
export function readToolGroups(value: string): ToolGroup[] {
  const names = value.split(',').map((name) => name.trim().toLowerCase()).filter((name) => name !== '')
  if (names.length === 0) throw new UsageError(`--tools takes one or more of ${TOOL_GROUPS.join(', ')}, split at commas.`)
  const unknown = names.filter((name) => !(TOOL_GROUPS as readonly string[]).includes(name))
  if (unknown.length > 0) throw new UsageError(`--tools takes ${TOOL_GROUPS.join(', ')}, split at commas: ${unknown.length === 1 ? 'one group named is' : `${unknown.length} groups named are`} none of them.`)
  return [...new Set(names as ToolGroup[])]
}
