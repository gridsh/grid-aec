/**
 * CMD-52: `tools/list` gives each tool short, so a host can read it on every turn. Before, the
 * list was about 740 KB (near 185,000 tokens). Every list, whole and by group, is held under a
 * ceiling in tokens (four characters a token); a tool whose listed text grows past it fails here,
 * and its detail belongs in its full description, which grid_help gives.
 */
import { describe, expect, it } from 'vitest'
import { PathRefused } from '../../fs/projectFiles'
import { UsageError } from '../../command/options'
import { handleLine } from '../protocol'
import { GRID_TOOLS, projectTools } from '../serveTools'
import { writeRoomsDefaultTool } from '../writeTools'
import { firstSentence, tokensOf } from '../toolList'
import { groupOf, readToolGroups, TOOL_GROUPS, type ToolGroup } from '../toolGroups'
import { allArgs, toolDefinition } from '../toolkit'

interface Listed {
  name: string
  title: string
  description: string
  inputSchema: { type: string; properties: Record<string, Record<string, unknown>>; required?: string[]; additionalProperties: boolean }
  outputSchema?: unknown
  annotations: Record<string, unknown>
}

/** The list as a host reads it: the JSON text of the answer to tools/list. */
async function listText(groups?: readonly ToolGroup[]): Promise<string> {
  return (await handleLine(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }), projectTools(new PathRefused('no project in this test'), groups))) as string
}

async function listed(groups?: readonly ToolGroup[]): Promise<Listed[]> {
  return (JSON.parse(await listText(groups)) as { result: { tools: Listed[] } }).result.tools
}

/**
 * The ceilings in tokens, a little over each list's size when they were set: every tool about
 * 39,000, view 7,900 (grid_view alone takes 1,900), areas 5,800, write 6,600 and edit 20,200. The
 * whole list holds every tool, each with every argument's name, type, allowed values and range, so
 * it cannot be as short as one group's. Raise one only with the reason, as tools are added.
 * CMD-69: edit from 23,000 to 23,600, for grid_rename's change of use (with, ensuites,
 * ensuite_use, doors, type) and what it answers.
 * LVL-33: edit 1,000 more, to 24,600, and every tool 1,000 more, to 46,000, for grid_place_modules, a
 * row of volumetric modules placed and stacked.
 * ARE-91: every tool 1,000 more, to 47,000, and write 500 more, to 8,500, for grid_set_datums,
 * the site's named datums.
 * LVL-35: edit 100 more, to 24,700, for the stair tools' kind, centre and sweep (a ladder, an
 * escalator and a curved or spiral stair), each listed in both grid_add_stair and grid_change_stair.
 * CNT-65: edit 700 more, to 25,400, for grid_lay_seats (seat rows along an edge, its seat
 * sizes, spacing, aisles and clearances), and every tool 1,000 more, to 48,000.
 * WRT-97: every tool 700 more, to 48,700, and edit 700 more, to 26,100, for grid_record_taped,
 * lengths taped on site recorded.
 * CMD-75: edit 600 more, to 26,700, for grid_mark_zone, zones marked inside one open room.
 * LVL-37: every tool 1,000 more, to 49,700, and write 500 more, to 9,000, for grid_link, typical
 * floors and unit types kept linked.
 * ARE-92: edit 500 more, to 27,200, for grid_shape_outline (massing outlines reshaped).
 * ARE-93: edit 100 more, to 27,300, for grid_change_opening's onto_ground and front.
 * LVL-39: edit 100 more, to 27,400, for grid_add_ramp's ends at a stated level or point.
 * CNT-68: edit 100 more, to 27,500, for grid_add_item's shelves and double_sided (shelving runs).
 * ARE-95: every tool 600 more, to 50,300, and edit 400 more, to 27,900, for grid_set_lots and
 * grid_lots, the lots of a community.
 * ARE-97: every tool 100 more, to 50,400, for grid_areas' headroom heights set by the call.
 * ARE-98: every tool 300 more, to 50,700, for grid_measure's table of routes (many starts to
 * many targets) and grid_write_brief's reach wish.
 * ARE-99: every tool 300 more, to 51,000, for grid_measure's walk on the free floor, along the
 * walls and the map of the ways, and grid_view's route.
 * ARE-101: every tool 100 more, to 51,100, for grid_measure's route through rooms in a set order (via).
 * ARE-104: every tool 400 more, to 51,500, and edit 400 more, to 28,300, for grid_set_door_state
 * (a door locked, out of use or exit only), which routes, the walk and the check follow.
 * ARE-105: every tool 100 more, to 51,600, for grid_measure what=capacity (places a module fits).
 * ARE-105: areas 100 more, to 7,100, for grid_measure what=capacity.
 * ARE-107: every tool 200 more, to 51,800, and areas 100 more, to 7,200, for a route kept out of
 * rooms, uses or groups (avoid, keep_to) and the rooms routes share.
 * ARE-109: every tool 100 more, to 51,900, and areas 100 more, to 7,300, for lengths in shaku and
 * ken and areas in tsubo and jo (grid_set_plan's mat).
 * WRT-103: every tool 100 more, to 52,000, and write 100 more, to 9,100, for grid_write_rooms' decimal (rooms text typed with a
 * decimal comma).
 * CMD-99: every tool 400 more, to 52,400 (measured 52,349), and edit 400 more, to 28,700, for grid_draw_flow (a named flow through rooms and doors).
 * VEW-97: every tool 100 more, to 52,500 (measured 52,439), for grid_export's origin and modelScale.
 * WRT-105: every tool 500 more, to 53,000 (measured 52,901), and edit 500 more, to 29,200 (measured 29,128), for grid_group_flat (rooms already written grouped into a flat) and the grammar's separating walls, flat lines and outdoor names in grid_write_rooms.
 * VEW-99: grid_view's colours fit under these ceilings (measured all 52,938, view 8,868), so none is raised.
 * WRT-107: every tool 1,100 more, to 54,100 (measured 54,020), and edit 1,100 more, to 30,300 (measured 30,210), for
 * grid_mark_source (where a size or place came from), grid_mark_accessible (the rooms and routes that need to be
 * accessible) and taped heights, angles and overalls.
 * VEW-103: every tool 400 more, to 54,500 (measured 54,476), and view 400 more, to 9,400 (measured 9,324), for grid_map, a robot map.
 * WRT-109: every tool 200 more, to 54,700 (measured 54,668), and edit 200 more, to 30,500 (measured 30,402), for grid_add_opening's count and every (a pattern of openings along a room's side).
 * VEW-105: grid_view's paper and its longer paper_scale fit under these ceilings (measured all 54,699, view 9,354), so none is raised.
 * VEW-107: every tool 100 more, to 54,800 (measured 54,733), for grid_export's colliders.
 * VEW-109: every tool 100 more, to 54,900 (measured 54,833), and view 100 more, to 9,500 (measured 9,489), for grid_view's minimap and bare looks.
 * VEW-110: view 100 more, to 9,600 (measured 9,521), for the preview's own 3D view; every tool fits (measured 54,866).
 * VEW-113: every tool 100 more, to 55,000 (measured 54,916), for grid_view's kind=elevation and its wall (interior elevations); view fits (measured 9,571).
 * CMD-91: every tool 900 more, to 55,900 (measured 55,840), and edit 900 more, to 31,400 (measured 31,360), for grid_change_rooms
 * (one change over many rooms or openings).
 * CMD-88: every tool 300 more, to 56,200 (measured 56,196), and edit 400 more, to 31,800 (measured 31,716), for grid_rebuild_wall, a
 * wall taken down and rebuilt in its place.
 * CMD-82: every tool 800 more, to 57,000 (measured 56,954), view 300 more, to 9,900 (measured 9,842), and write 400 more, to 9,500
 * (measured 9,436), for grid_stages, grid_set_stages and the stage argument.
 * CMD-86: every tool 500 more, to 57,500 (measured 57,423), and view 500 more, to 10,400 (measured 10,311), for grid_diff_drawing,
 * the plan against a DXF or IFC drawing.
 * CMD-90: every tool 700 more, to 58,200 (measured 58,154), view 200 more, to 10,600 (measured 10,593), and write 400 more, to
 * 9,900 (measured 9,886), for grid_write_sizes and grid_sizes, one design written in several sizes.
 * WRT-110: every tool 400 more, to 58,600 (measured 58,509), view 100 more, to 10,700 (measured 10,631), and write 400 more, to
 * 10,300 (measured 10,202), for grid_write_rooms' mode, grid_describe's floor and room with as=rooms, house type variants and
 * grid_start_homes.
 * CMD-133: every tool 500 more, to 59,100 (measured 59,010), and view 400 more, to 11,100 (measured 11,046), for grid_marks (the
 * marks the person draws on the preview) and grid_preview_sync's mark and unmark.
 * CMD-134: every tool fits under 59,100 (measured 59,070), and view 100 more, to 11,200 (measured 11,106), for grid_preview_sync's
 * ask (a part dragged in the preview, kept as a request).
 * CMD-131: every tool 300 more, to 59,400 (measured 59,376), and edit 300 more, to 32,100 (measured 32,031), for grid_read_back
 * (Grid's own DXF and IFC read back into the plan).
 * CMD-130: every tool 100 more, to 59,500 (measured 59,417), and areas 100 more, to 7,400 (measured 7,329), for grid_areas'
 * shared_coefficient (a flat's share of the common parts in China).
 * VEW-119: grid_change_opening's set fits under these ceilings (measured all 59,468, edit 32,067).
 * SHT-32: grid_sheet's works layout fits under these ceilings (measured all 59,470).
 * CMD-94: every tool 100 more, to 59,600 (measured 59,543), and areas 100 more, to 7,500 (measured 7,407), for grid_count's then_by
 * and per and the colouring by any fact.
 * VEW-126: grid_export's usdz fits under these ceilings (measured all 59,545).
 * SHT-41: the title block's client, architect, number, revision and phase fit under these ceilings (measured all 59,588).
 * CMD-132: every tool 100 more, to 59,700 (measured 59,658), for grid_areas' french_figures (the person's figures for France's
 * habitable, lot and floor areas); areas fits (measured 7,476).
 * ARE-121: every tool 100 more, to 59,800 (measured 59,711), and areas 100 more, to 7,600 (measured 7,530), for grid_measure
 * what=sight (what a place sees across many rooms).
 * CMD-135: every tool 300 more, to 60,100 (measured 60,005), and edit 300 more, to 32,400 (measured 32,360), for the curve edits:
 * grid_change_wall's bulge, radius and offset, grid_split_room along a curve and grid_add_room built along one.
 * CMD-136: the curved outdoor space fits under the ceilings raised for the curve edits (measured all 60,005, edit 32,360).
 * ARE-131: every tool 600 more, to 60,700 (measured 60,651), and areas 600 more, to 8,200 (measured 8,177), for grid_fit_on_site (a
 * pool or an outbuilding test-fitted on the plot).
 * WRT-108: every tool 800 more, to 61,500 (measured 61,486), and edit 800 more, to 33,200 (measured 33,194), for grid_add_extension
 * (an extension built across a side of the building).
 * WRT-98: every tool 100 more, to 61,600 (measured 61,560), and edit 100 more, to 33,300 (measured 33,269), for grid_square_scan's turn
 * onto the page or a given angle.
 * ARE-132: grid_measure's route across the site and its speed fit under these ceilings (measured all 61,583, areas 8,200).
 * SHT-45: grid_view's kind=stack and sections and facades coloured by use fit under these ceilings (measured all 61,587, view
 * 11,155).
 * ARE-122: the brief's plan_gross_area (grid_write_brief) fits under these ceilings (measured all 61,587).
 * SHT-30: every tool 100 more, to 61,700 (measured 61,683), and edit 100 more, to 33,400 (measured 33,365), for grid_change_type's
 * spacing of a glazed wall's members.
 * SHT-42: brief's clear_height (grid_write_brief) fits under these ceilings (measured all 61,683, write 10,290).
 * SHT-34: every tool 100 more, to 61,800 (measured 61,729), and view 100 more, to 11,300 (measured 11,201), for grid_view's set of
 * sections (cuts).
 * SHT-44: every tool 100 more, to 61,900 (measured 61,845), and edit 100 more, to 33,500 (measured 33,481), for grid_set_party_wall's
 * underpinning and grid_change_neighbour's base and footing.
 * SHT-46: grid_sheet's client sheet words fit under these ceilings (measured all 61,893, view 11,249).
 * SHT-29: every tool 200 more, to 62,100 (measured 62,043), and view 100 more, to 11,400 (measured 11,399), for grid_export's side,
 * cut and toward.
 * LVL-45: edit 100 more, to 33,600 (measured 33,537), for the parking tools' ramp profile; every tool fits (measured 62,099).
 * LVL-46: every tool fits under these ceilings (measured all 62,099, view 11,399, edit 33,537).
 * LVL-47: every tool fits under these ceilings (measured all 62,099, view 11,399, edit 33,537).
 * SHT-38: every tool 100 more, to 62,200 (measured 62,133), and view 100 more, to 11,500 (measured 11,433), for grid_sheet's imperial
 * scales and US papers.
 * CMD-124: every tool 400 more, to 62,600 (measured 62,509), and write 400 more, to 10,700 (measured 10,667), for grid_sweep_rooms
 * (one plan per row of a rooms-text template).
 * LVL-50: areas 100 more, to 8,300 (measured 8,202), for the shaft use words in the uses and the guide; every tool fits (measured 62,515).
 * LVL-51 (grid_set's from), CMD-123 (grid_measure's sides) and MSG-51 fit under these ceilings, merged together (measured all 62,555,
 * areas 8,204, edit 33,576).
 * VEW-139: every tool 300 more, to 62,900 (measured 62,896), and edit 400 more, to 34,000 (measured 33,918), for grid_set_colours.
 * CMD-122 (grid_brief's document and drawn_otherwise) and SHT-64 (grid_sheet's include), merged together with CMD-125 and LVL-56:
 * every tool 100 more, to 63,000 (measured 62,944, view 11,483, areas 8,204, write 10,667, edit 33,918).
 * CMD-141: every tool 600 more, to 63,600 (measured 63,567), and edit 600 more, to 34,600 (measured 34,541), for grid_set_buildups.
 * VEW-116: every tool 100 more, to 63,700, and view 100 more, to 11,600, for labels on grid_view and grid_sheet; merged together
 * with SHT-48, SHT-59 and VEW-117 (measured all 63,645, view 11,561).
 * WRT-102: every tool 300 more, to 64,000 (measured 63,988), and edit 300 more, to 34,900 (measured 34,884), for grid_rename_id.
 * VEW-118 (grid_view kind=roof), merged together with SHT-31, SHT-35 and SHT-39, fits under these ceilings (measured all 63,990,
 * view 11,562).
 * VEW-121 (grid_export's schema), VEW-123 (its redact) and VEW-125 (its profile and seats), merged together with VEW-124:
 * every tool 200 more, to 64,200 (measured 64,159), and view 200 more, to 11,800 (measured 11,732).
 * WRT-100 (dry_run on 22 tools), WRT-101 (grid_split_room's corner) and VEW-122 (floor views), merged together with CMD-109:
 * every tool 800 more, to 65,000 (measured 64,925), view 200 more, to 12,000 (measured 11,903), and edit 600 more, to 35,500
 * (measured 35,479).
 * CMD-80 (grid_compare's brief) and CMD-78 (grid_schedule's compare), merged together with CMD-106 and CMD-110, on top of SHT-40's
 * grid_view state: every tool 100 more, to 65,100 (measured 65,010, view 11,950).
 * CMD-108 (floors on grid_describe and grid_areas), CMD-113 (corridors), CMD-115 (aisles), CMD-116 (grid_diff's floorMotions),
 * CMD-117 (door approaches), CMD-119 (the brief's place and size_order), VEW-120, CMD-83, then CMD-79 (grid_zone_lines) and
 * CMD-107 (a ramp's use), merged together: every tool 700 more, to 65,800 (measured 65,771), view 100 more, to 12,100
 * (measured 12,016), areas 100 more, to 8,400 (measured 8,320), and edit 600 more, to 36,100 (measured 36,068).
 * CMD-114 (plan_json on the reading tools), CMD-118 (grid_review_notes) and CMD-120 (a turning ramp's edges in grid_takeoff),
 * merged one after another: every tool 900 more, to 66,700 (measured 66,606), view 600 more, to 12,700 (measured 12,651), and
 * areas 200 more, to 8,600 (measured 8,520).
 * CMD-81 (grid_mark_start's list and replace), merged together with CMD-85, CMD-87 and WRT-118: edit 100 more, to 36,200
 * (measured 36,134); every tool fits (measured 66,672).
 * CMD-89 (grid_compare's mixChange and notSameRoom), MSG-44 (sizes, words and currency from the plan's place) and CMD-93
 * (grid_move_room_side's only, grid_merge_rooms' L), merged together with CMD-95: every tool 100 more, to 66,800
 * (measured 66,721); edit fits (measured 36,182), write fits (measured 10,694).
 * CNT-70 (grid_add_item's lights, every_room and rooms), CMD-96 (grid_areas' furniture and takenOff), CMD-97 (area ranges),
 * WRT-120 and LVL-57, merged together on top of the 66,800 above: every tool 100 more, to 66,900 (measured 66,840), and edit
 * 100 more, to 36,300 (measured 36,269); areas fits (measured 8,553).
 * LVL-54 (an inclined lift and a stair-lift) and LVL-55 (grid_schedule of=lifts, the zoning table), merged one after the other:
 * edit 100 more, to 36,400 (measured 36,315); every tool fits (measured 66,888).
 * CMD-138 (grid_set_stages in the edit list, based_on and who), CNT-69 (grid_add_item's hollow, water and coping), CNT-73
 * (a kitchen run, grid_schedule's units and worktops) and CNT-74, merged one after another with CMD-139: every tool 300 more,
 * to 67,200 (measured 67,140), and edit 600 more, to 37,000 (measured 36,976); write (measured 10,262) and areas (measured
 * 8,578) fit.
 * ARE-123 (grid_measure's against=brief), ARE-124 (grid_takeoff's wall panels), ARE-125 (grid_schedule of=mix), ARE-126, ARE-127
 * (grid_measure's loop, deadends and carry), ARE-128, ARE-129 and ARE-130, merged one after another: every tool 300 more, to 67,500
 * (measured 67,424), and areas 200 more, to 8,800 (measured 8,751); write (10,373) and edit (36,976) fit.
 * WRT-122 (grid_rebuild_wall's replaces), LVL-52 (a storey on top takes the cores), CNT-77 (grid_add_item's deck, joists, posts
 * and steps) and LVL-53 (spot levels), merged one after another: every tool 100 more, to 67,600 (measured 67,554), and edit
 * 100 more, to 37,100 (measured 37,095).
 * CNT-78 (grid_change_type's room, side, wall and stretch) and CMD-92, merged after them: every tool 100 more, to 67,700
 * (measured 67,692), and edit 200 more, to 37,300 (measured 37,234).
 * CMD-145 (grid_help's topic): every tool 100 more, to 67,800 (measured 67,727); the groups fit.
 * QAR-22 (grid_ci, a reading tool of its own in the view list), merged after CMD-145: every tool 200 more, to 68,000
 * (measured 67,938), and view 200 more, to 12,900 (measured 12,897).
 * SHT-73 (the switch, socket and data point among the item kinds a count names): areas 100 more, to
 * 8,900 (measured 8,823); every tool and the other groups fit.
 * SHT-68 (grid_takeoff's by, the take-off by wall segment, its listed line one short sentence), merged after
 * SHT-69, SHT-74 and WRT-124: every tool 100 more, to 68,100 (measured 68,007); areas (8,848) and the other groups fit.
 * CMD-153 (grid_issue, in the edit list): every tool 300 more, to 68,300 (measured 68,249), and edit 300 more, to 37,600 (measured 37,542); the other groups fit.
 * Both merged: every tool measured 68,274, under 68,300.
 * SHT-70 (grid_set_buildups' examples), merged after them: every tool 100 more, to 68,400 (measured 68,304); edit (37,572) and the other groups fit.
 * CMD-148 (grid_diff's client argument, in the view list): view 100 more, to 13,000 (measured 12,913); every tool and the other groups fit.
 * CMD-146 (detail, one boolean on every tool, its listed sentence "true for the full text."): every tool 1,800 more, to 70,200
 * (measured 70,113), view 400 more, to 13,400 (measured 13,379), write 100 more, to 10,800 (measured 10,727), and edit 1,100
 * more, to 38,700 (measured 38,643); areas fits (measured 8,890).
 * SHT-75 (grid_sheet's words: the cover's idea, assumed, toDecide and notes, and the sheets' list): 26 tokens more, view 100
 * more, to 13,500 (measured 13,405); every tool fits (measured 70,139), and the other groups.
 * CMD-155 (grid_read_back gone, and grid_export's DXF and IFC text, schema and sheets with it): every tool 400 less, from 70,200
 * to 69,800 (measured 69,725), and edit 300 less, from 38,700 to 38,400 (measured 38,305); view (13,329), areas (8,890) and
 * write (10,727) keep theirs.
 * Both (SHT-75 and CMD-155): view 13,500, edit 38,400, every tool 69,800.
 * CMD-156 (the layout generators leave the default list: grid_start_homes, and layout=tidy, options and arrangement on
 * grid_write_rooms, listed only with the layout group): every tool 400 less, from 70,200 to 69,800 (measured 69,738, from
 * 70,113), write 400 less, from 10,800 to 10,400 (measured 10,352, from 10,727); the layout group is new, at 1,700 (measured
 * 1,620: grid_write_rooms with its layout arguments and grid_start_homes); view, areas and edit are as they were.
 * All three (SHT-75, CMD-155, CMD-156): every tool 69,400, view 13,500, write 10,400, edit 38,400, layout 1,700.
 * SHT-79 (grid_part, a drawing part, in the view list): every tool 600 more, to 70,000 (measured 69,898), and view 400 more,
 * to 13,900 (measured 13,877); the other groups keep theirs.
 * SHT-82 (grid_compose, in the view list): every tool 300 more, to 69,700 (measured 69,658), and view 200 more, to
 * 13,700 (measured 13,637); the other groups fit.
 * Both (SHT-79 and SHT-82): every tool 70,200 (measured 70,180), view 14,200 (measured 14,159).
 * SHT-83 (grid_ci's composed, a set made with grid_compose, in the view list): every tool 100 more, to 70,300 (measured
 * 70,221); the groups fit.
 * SHT-80 (grid_part of every kind: its side, section, room and wall, and each kind's layers): every tool 300 more, to 70,600
 * (measured 70,530), and view 400 more, to 14,600 (measured 14,509); the other groups keep theirs.
 * SHT-81 (grid_part's type, detail, opening-type, structure and setting-out, with type and junction): every tool 100 more,
 * to 70,700 (measured 70,667), and view 100 more, to 14,700 (measured 14,646); the other groups keep theirs.
 * SHT-90 (grid_figures, the key figures, in the areas list): every tool 200 more, to 71,000 (measured 70,958), and areas 300 more, to 9,200
 * (measured 9,106); the other groups keep theirs.
 * SHT-100 (grid_sheet's renumber): every tool 100 more, to 71,100 (measured 71,031); the other groups keep theirs.
 */
const CEILINGS: Readonly<Record<ToolGroup | 'all', number>> = { all: 71_100, view: 14_800, areas: 9_200, write: 10_400, edit: 38_400, layout: 1_700 }

describe('the tool list (CMD-52)', () => {
  it('is a fraction of the tools in full, and each list is under its ceiling in tokens', async () => {
    const whole = JSON.stringify({ tools: GRID_TOOLS.map((tool) => toolDefinition(tool)) })
    const all = await listText()
    expect(tokensOf(all), 'every tool').toBeLessThanOrEqual(CEILINGS.all)
    expect(all.length).toBeLessThan(whole.length / 3)
    for (const group of TOOL_GROUPS) expect(tokensOf(await listText([group])), group).toBeLessThanOrEqual(CEILINGS[group])
  })

  it('lists every tool but the layout group\'s by default, in its order, with its name, title, hints and every argument', async () => {
    const tools = await listed()
    expect(tools.map((tool) => tool.name)).toEqual(GRID_TOOLS.filter((tool) => groupOf(tool) !== 'layout').map((tool) => tool.name))
    for (const tool of tools) {
      // CMD-156: grid_write_rooms is listed without its layout generators.
      const grid = tool.name === writeRoomsDefaultTool.name ? writeRoomsDefaultTool : GRID_TOOLS.find((one) => one.name === tool.name)!
      const whole = toolDefinition(grid) as unknown as Listed
      expect(tool.title, tool.name).toBe(grid.title)
      expect(tool.description, tool.name).toMatch(/^Use this when /)
      expect(tool.description.length, tool.name).toBeLessThanOrEqual(300)
      expect(whole.description.startsWith(tool.description.replace(/…$/, '')), tool.name).toBe(true)
      expect(typeof tool.annotations['readOnlyHint'], tool.name).toBe('boolean')
      expect(tool.outputSchema, tool.name).toBeUndefined()
      expect(tool.inputSchema.additionalProperties, tool.name).toBe(false)
      expect(tool.inputSchema.required, tool.name).toEqual(whole.inputSchema.required)
      expect(Object.keys(tool.inputSchema.properties), tool.name).toEqual(Object.keys(allArgs(grid)))
      for (const [name, property] of Object.entries(tool.inputSchema.properties)) {
        const full = whole.inputSchema.properties[name]!
        for (const key of ['type', 'enum', 'minimum', 'maximum']) expect(property[key], `${tool.name} ${name} ${key}`).toEqual(full[key])
        expect(typeof property['description'], `${tool.name} ${name}`).toBe('string')
        if (full['properties'] !== undefined) expect(Object.keys(property['properties'] as object), `${tool.name} ${name}`).toEqual(Object.keys(full['properties'] as object))
      }
    }
  })

  it('lists the groups asked for, with grid_project and grid_help always', async () => {
    const view = (await listed(['view'])).map((tool) => tool.name)
    expect(view.slice(0, 2)).toEqual(['grid_project', 'grid_help'])
    expect(view).toEqual(expect.arrayContaining(['grid_view', 'grid_describe', 'grid_check', 'grid_preview', 'grid_export', 'grid_sheet']))
    expect(view).not.toContain('grid_areas')
    expect(view).not.toContain('grid_write_rooms')
    const both = (await listed(['areas', 'edit'])).map((tool) => tool.name)
    expect(both).toEqual(expect.arrayContaining(['grid_areas', 'grid_measure', 'grid_merge_rooms', 'grid_undo']))
    expect(both).not.toContain('grid_view')
    expect((await listed(['write'])).map((tool) => tool.name)).toEqual(expect.arrayContaining(['grid_write_rooms', 'grid_write_brief']))
    // Every tool is in one group, so the four groups list every tool.
    expect((await listed([...TOOL_GROUPS])).length).toBe(GRID_TOOLS.length)
    for (const tool of GRID_TOOLS) expect(TOOL_GROUPS, tool.name).toContain(groupOf(tool))
  })

  it('leaves the layout generators off the default list, and lists them with the layout group (CMD-156)', async () => {
    const names = (await listed()).map((tool) => tool.name)
    expect(names).not.toContain('grid_start_homes')
    // The helpers stay in the default list.
    expect(names).toEqual(expect.arrayContaining(['grid_furnish_rooms', 'grid_lay_seats', 'grid_write_rooms']))
    const write = (await listed()).find((tool) => tool.name === 'grid_write_rooms')!
    expect(Object.keys(write.inputSchema.properties)).not.toContain('options')
    expect(Object.keys(write.inputSchema.properties)).not.toContain('arrangement')
    expect(write.inputSchema.properties['layout']!['enum']).toBeUndefined()
    expect(JSON.stringify(write)).not.toMatch(/tidy/)
    // A server started with --tools layout lists the generators, and grid_write_rooms takes layout=tidy, options and arrangement.
    const asked = await listed(['layout'])
    expect(asked.map((tool) => tool.name)).toEqual(['grid_project', 'grid_help', 'grid_write_rooms', 'grid_start_homes'])
    const full = asked.find((tool) => tool.name === 'grid_write_rooms')!
    expect(full.inputSchema.properties['layout']!['enum']).toEqual(['tidy', 'sizes'])
    expect(Object.keys(full.inputSchema.properties)).toEqual(expect.arrayContaining(['options', 'arrangement']))
    // Another group asked for alone leaves them off.
    expect((await listed(['write'])).map((tool) => tool.name)).not.toContain('grid_start_homes')
    expect(readToolGroups('layout')).toEqual(['layout'])
  })

  it('reads --tools split at commas, and refuses a group it does not know without repeating it', () => {
    expect(readToolGroups('view,areas')).toEqual(['view', 'areas'])
    expect(readToolGroups(' Edit , write,edit')).toEqual(['edit', 'write'])
    expect(() => readToolGroups('view,plans')).toThrow(UsageError)
    expect(() => readToolGroups('view,plans')).toThrow(/--tools takes view, areas, write, edit, layout/)
    expect(() => readToolGroups('view,plans')).not.toThrow(/plans/)
    expect(() => readToolGroups(',')).toThrow(UsageError)
  })

  it('cuts a text at its first sentence, and a long one at a word', () => {
    expect(firstSentence('Use this when it fits. Do not use it otherwise.', 300)).toBe('Use this when it fits.')
    expect(firstSentence('A plan file, such as plan.json or options/b.json. More.', 300)).toBe('A plan file, such as plan.json or options/b.json.')
    expect(firstSentence('one two three four five six', 15)).toBe('one two three…')
  })
})
