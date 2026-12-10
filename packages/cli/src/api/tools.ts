/**
 * CMD-147: a library function for every tool that reads or changes a plan, each the tool itself
 * run in memory (`callTool`), so the library, the tool server and the commands give one answer.
 * Each takes the plan and the tool's arguments as the tool server takes them, less `plan`, and
 * answers `{ ok: true, text, data, file?, written, images }` or `{ ok: false, error }`, `data` the
 * tool's `structuredContent` and `file` the plan after a change.
 *
 * The functions named before (CMD-73: `checkPlan`, `planAreas`, the room changes) answer in their
 * own shapes, as they did; `callTool` with the tool's name gives any tool's own answer.
 */
import { callTool, type CallOptions, type FilesBeside, type ToolAnswered, type ToolOptions } from './engine'
import type { PlanInput, Refused } from './read'

/** A library function over one tool: the plan, the tool's arguments less `plan`, and the files beside it. */
export type PlanCall = (plan: PlanInput, options?: ToolOptions, call?: CallOptions) => Promise<ToolAnswered | Refused>

/** A library function over a tool that reads no one plan, such as one that writes new plan files. */
export type FolderCall = (options?: ToolOptions, call?: CallOptions) => Promise<ToolAnswered | Refused>

/** Every library function over a tool, by its name, with the tool it runs; the parity test runs each. */
export const TOOL_FUNCTIONS = {
  // --- Reading: they change nothing. ---
  describePlan: 'grid_describe',
  planSchedule: 'grid_schedule',
  planTakeoff: 'grid_takeoff',
  measurePlan: 'grid_measure',
  countPlan: 'grid_count',
  findInPlan: 'grid_find',
  planFields: 'grid_fields',
  viewPlan: 'grid_view',
  planLots: 'grid_lots',
  planStages: 'grid_stages',
  fitOnSite: 'grid_fit_on_site',
  diffDrawing: 'grid_diff_drawing',
  problemReport: 'grid_report_problem',
  planMarks: 'grid_marks',
  // --- Files made from the plan, handed back as bytes: the plan stays as it is. ---
  exportFile: 'grid_export',
  sheetFile: 'grid_sheet',
  planMap: 'grid_map',
  copyPlan: 'grid_copy_plan',
  startFitOut: 'grid_start_fit_out',
  // --- Files kept beside the plan: give them back in `files` to read them on the next call. ---
  markStart: 'grid_mark_start',
  markSeen: 'grid_mark_seen',
  reviewNotes: 'grid_review_notes',
  writeBrief: 'grid_write_brief',
  // --- Changes: each gives back the plan to keep in `file`. ---
  writeRooms: 'grid_write_rooms',
  setStages: 'grid_set_stages',
  writeWords: 'grid_words',
  undoChange: 'grid_undo',
  restoreVersion: 'grid_restore',
  changeWall: 'grid_change_wall',
  changeType: 'grid_change_type',
  mirrorPlan: 'grid_mirror',
  respaceRow: 'grid_respace_row',
  stretchPlan: 'grid_stretch',
  squareScan: 'grid_square_scan',
  placeFromLibrary: 'grid_place_item',
  fillRoom: 'grid_fill_room',
  addExtension: 'grid_add_extension',
  setPhase: 'grid_set_phase',
  startWorks: 'grid_start_works',
  rebuildWall: 'grid_rebuild_wall',
  tidyPlan: 'grid_tidy',
  renameId: 'grid_rename_id',
  setFacts: 'grid_set_facts',
  recordTaped: 'grid_record_taped',
  groupFlat: 'grid_group_flat',
  markSource: 'grid_mark_source',
  markAccessible: 'grid_mark_accessible',
  setFinishes: 'grid_set_finishes',
  setBuildUps: 'grid_set_buildups',
  markZone: 'grid_mark_zone',
  setDoorState: 'grid_set_door_state',
  changeRooms: 'grid_change_rooms',
  zoneLines: 'grid_zone_lines',
  addStair: 'grid_add_stair',
  changeStair: 'grid_change_stair',
  setBuilding: 'grid_set_building',
  writeBuilding: 'grid_write_building',
  addStorey: 'grid_add_storey',
  removeBuilding: 'grid_remove_building',
  placeBuilding: 'grid_place_building',
  readBack: 'grid_read_back',
  shapeOutline: 'grid_shape_outline',
  setLevels: 'grid_set_levels',
  linkParts: 'grid_link',
  moveItem: 'grid_move_item',
  removeItem: 'grid_remove_item',
  furnishRooms: 'grid_furnish_rooms',
  laySeats: 'grid_lay_seats',
  placeBays: 'grid_place_bays',
  addRamp: 'grid_add_ramp',
  placeModules: 'grid_place_modules',
  setSite: 'grid_set_site',
  changeSite: 'grid_change_site',
  setDatums: 'grid_set_datums',
  setLots: 'grid_set_lots',
  setPartyWall: 'grid_set_party_wall',
  changeNeighbour: 'grid_change_neighbour',
  setPlan: 'grid_set_plan',
  setColours: 'grid_set_colours',
  placeTrace: 'grid_place_trace',
  annotatePlan: 'grid_annotate',
  drawFlow: 'grid_draw_flow',
  saveView: 'grid_save_view',
} as const

/** The tools that read no one plan: each writes new plan files, or reads a folder's. */
export const FOLDER_FUNCTIONS = {
  phaseFrom: 'grid_phase_from',
  writeSizes: 'grid_write_sizes',
  planSizes: 'grid_sizes',
  startHomes: 'grid_start_homes',
  sweepRooms: 'grid_sweep_rooms',
} as const

/** The plan described in words: `grid_describe`. */
export function describePlan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.describePlan, plan, options, call)
}
/** A schedule of rooms, doors, windows, flats, finishes or fixtures: `grid_schedule`. */
export function planSchedule(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.planSchedule, plan, options, call)
}
/** The quantities to build it, and with `for` a bill: `grid_takeoff`. */
export function planTakeoff(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.planTakeoff, plan, options, call)
}
/** A room, a wall, a distance, a fit, a route and more, measured: `grid_measure`. */
export function measurePlan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.measurePlan, plan, options, call)
}
/** Parts counted by kind, field or fact, in groups: `grid_count`. */
export function countPlan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.countPlan, plan, options, call)
}
/** The parts that meet every condition, with the fields asked for: `grid_find`. */
export function findInPlan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.findInPlan, plan, options, call)
}
/** The fields and facts each kind of part has: `grid_fields`. */
export function planFields(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.planFields, plan, options, call)
}
/** A view drawn, with the numbers that made it: `grid_view` (`drawPlan` gives the picture's bytes). */
export function viewPlan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.viewPlan, plan, options, call)
}
/** The lots of a community and the houses on them: `grid_lots`. */
export function planLots(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.planLots, plan, options, call)
}
/** The stages of the work: `grid_stages`. */
export function planStages(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.planStages, plan, options, call)
}
/** A pool or an outbuilding test-fitted on the plot: `grid_fit_on_site`. */
export function fitOnSite(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.fitOnSite, plan, options, call)
}
/** The plan against a DXF or IFC drawing given in `files`: `grid_diff_drawing`. */
export function diffDrawing(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.diffDrawing, plan, options, call)
}
/** A report of a wrong answer drafted for Grid's makers, sent nowhere: `grid_report_problem`. */
export function problemReport(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.problemReport, plan, options, call)
}
/** The marks a person drew on the preview, from the marks file in `files`: `grid_marks`. */
export function planMarks(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.planMarks, plan, options, call)
}
/** A file for another program, in `written` (`exportPlan` gives its bytes): `grid_export`. */
export function exportFile(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.exportFile, plan, options, call)
}
/** The sheet, in `written` (`planSheet` gives the PDF's bytes): `grid_sheet`. */
export function sheetFile(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.sheetFile, plan, options, call)
}
/** A robot map, an occupancy grid, in `written`: `grid_map`. */
export function planMap(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.planMap, plan, options, call)
}
/** The plan copied to a new option file, in `written`: `grid_copy_plan`. */
export function copyPlan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.copyPlan, plan, options, call)
}
/** A fit-out started on the plan as its base, in `written`: `grid_start_fit_out`. */
export function startFitOut(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.startFitOut, plan, options, call)
}
/** The plan as it is now kept as a marker, in `written`: `grid_mark_start`. */
export function markStart(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.markStart, plan, options, call)
}
/** A note of the check set aside as seen, in the marks file in `written`: `grid_mark_seen`. */
export function markSeen(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.markSeen, plan, options, call)
}
/** Numbered review notes beside the plan, in `written`: `grid_review_notes`. */
export function reviewNotes(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.reviewNotes, plan, options, call)
}
/** The brief written beside the plan, or read with no brief sent: `grid_write_brief`. */
export function writeBrief(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.writeBrief, plan, options, call)
}
/** Rooms text written over the plan: `grid_write_rooms` (`compileRooms` writes a new one). */
export function writeRooms(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.writeRooms, plan, options, call)
}
/** The stages of the work written into the plan: `grid_set_stages`. */
export function setStages(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setStages, plan, options, call)
}
/** Grid's words in a language written into the plan's display: `grid_words`. */
export function writeWords(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.writeWords, plan, options, call)
}
/** The last change undone, from the change log in `files`: `grid_undo`. */
export function undoChange(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.undoChange, plan, options, call)
}
/** An earlier version put back, from the files given: `grid_restore`. */
export function restoreVersion(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.restoreVersion, plan, options, call)
}
/** One wall's thickness or curve changed: `grid_change_wall`. */
export function changeWall(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.changeWall, plan, options, call)
}
/** A named wall, door or window type changed: `grid_change_type`. */
export function changeType(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.changeType, plan, options, call)
}
/** The plan mirrored or turned: `grid_mirror`. */
export function mirrorPlan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.mirrorPlan, plan, options, call)
}
/** A row of rooms written again with a new count: `grid_respace_row`. */
export function respaceRow(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.respaceRow, plan, options, call)
}
/** The building made wider or longer: `grid_stretch`. */
export function stretchPlan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.stretchPlan, plan, options, call)
}
/** A scanned plan's walls squared: `grid_square_scan`. */
export function squareScan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.squareScan, plan, options, call)
}
/** Library items or a typical room's set placed by name: `grid_place_item`. */
export function placeFromLibrary(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.placeFromLibrary, plan, options, call)
}
/** A room filled with desks or seats at a pitch: `grid_fill_room`. */
export function fillRoom(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.fillRoom, plan, options, call)
}
/** An extension across a side of the building: `grid_add_extension`. */
export function addExtension(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.addExtension, plan, options, call)
}
/** Parts marked existing, demolished or new: `grid_set_phase`. */
export function setPhase(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setPhase, plan, options, call)
}
/** The plan as it stands set as existing, to start the works: `grid_start_works`. */
export function startWorks(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.startWorks, plan, options, call)
}
/** A wall taken down and rebuilt in its place: `grid_rebuild_wall`. */
export function rebuildWall(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.rebuildWall, plan, options, call)
}
/** The fixes where walls meet: `grid_tidy`. */
export function tidyPlan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.tidyPlan, plan, options, call)
}
/** A part's id changed with every place that names it: `grid_rename_id`. */
export function renameId(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.renameId, plan, options, call)
}
/** Facts of the person's own: `grid_set_facts`. */
export function setFacts(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setFacts, plan, options, call)
}
/** Lengths taped on site, kept as checks: `grid_record_taped`. */
export function recordTaped(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.recordTaped, plan, options, call)
}
/** Rooms grouped into a flat: `grid_group_flat`. */
export function groupFlat(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.groupFlat, plan, options, call)
}
/** Where values came from: `grid_mark_source`. */
export function markSource(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.markSource, plan, options, call)
}
/** The rooms and routes that need to be accessible: `grid_mark_accessible`. */
export function markAccessible(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.markAccessible, plan, options, call)
}
/** The finishes of many rooms: `grid_set_finishes`. */
export function setFinishes(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setFinishes, plan, options, call)
}
/** The plan's build-ups, and the parts made of them: `grid_set_buildups`. */
export function setBuildUps(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setBuildUps, plan, options, call)
}
/** A zone marked inside one open room: `grid_mark_zone`. */
export function markZone(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.markZone, plan, options, call)
}
/** Doors marked locked, out of use or exit only: `grid_set_door_state`. */
export function setDoorState(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setDoorState, plan, options, call)
}
/** One change over many rooms: `grid_change_rooms`. */
export function changeRooms(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.changeRooms, plan, options, call)
}
/** Zones across the plan by lines: `grid_zone_lines`. */
export function zoneLines(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.zoneLines, plan, options, call)
}
/** A stair between two floors: `grid_add_stair`. */
export function addStair(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.addStair, plan, options, call)
}
/** A stair changed or removed: `grid_change_stair`. */
export function changeStair(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.changeStair, plan, options, call)
}
/** A building of the plan added, changed or removed: `grid_set_building`. */
export function setBuilding(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setBuilding, plan, options, call)
}
/** A building written as rooms text into the plan: `grid_write_building`. */
export function writeBuilding(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.writeBuilding, plan, options, call)
}
/** A storey added on top of a building: `grid_add_storey`. */
export function addStorey(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.addStorey, plan, options, call)
}
/** A building taken out with everything on its floors: `grid_remove_building`. */
export function removeBuilding(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.removeBuilding, plan, options, call)
}
/** A copy of a building placed on another lot: `grid_place_building`. */
export function placeBuilding(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.placeBuilding, plan, options, call)
}
/** A drafter's changes to an exported drawing, given in `files`, read back: `grid_read_back`. */
export function readBack(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.readBack, plan, options, call)
}
/** Massing floors' outlines moved, turned and resized: `grid_shape_outline`. */
export function shapeOutline(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.shapeOutline, plan, options, call)
}
/** The floors' floor-to-floor heights: `grid_set_levels`. */
export function setLevels(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setLevels, plan, options, call)
}
/** Typical floors and unit types linked: `grid_link`. */
export function linkParts(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.linkParts, plan, options, call)
}
/** A fixture or piece of furniture moved: `grid_move_item`. */
export function moveItem(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.moveItem, plan, options, call)
}
/** Fixtures or furniture taken out: `grid_remove_item`. */
export function removeItem(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.removeItem, plan, options, call)
}
/** Rooms furnished with their usual sets: `grid_furnish_rooms`. */
export function furnishRooms(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.furnishRooms, plan, options, call)
}
/** Seat rows laid along a room's edge: `grid_lay_seats`. */
export function laySeats(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.laySeats, plan, options, call)
}
/** Rows of parking bays placed: `grid_place_bays`. */
export function placeBays(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.placeBays, plan, options, call)
}
/** A ramp between two floors: `grid_add_ramp`. */
export function addRamp(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.addRamp, plan, options, call)
}
/** A row of volumetric modules placed: `grid_place_modules`. */
export function placeModules(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.placeModules, plan, options, call)
}
/** The plot, its streets and set-backs, and north: `grid_set_site`. */
export function setSite(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setSite, plan, options, call)
}
/** A thing on the site added, changed or taken out: `grid_change_site`. */
export function changeSite(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.changeSite, plan, options, call)
}
/** The site's named datums: `grid_set_datums`. */
export function setDatums(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setDatums, plan, options, call)
}
/** The lots of a community: `grid_set_lots`. */
export function setLots(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setLots, plan, options, call)
}
/** A party wall marked, with a neighbour or a common part beyond it: `grid_set_party_wall`. */
export function setPartyWall(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setPartyWall, plan, options, call)
}
/** A neighbouring building added, moved, resized or removed: `grid_change_neighbour`. */
export function changeNeighbour(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.changeNeighbour, plan, options, call)
}
/** The plan's name, site name and address, language, units and north: `grid_set_plan`. */
export function setPlan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setPlan, plan, options, call)
}
/** The colours kept for a field's values: `grid_set_colours`. */
export function setColours(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.setColours, plan, options, call)
}
/** The trace image under the plan, given in `files`: `grid_place_trace`. */
export function placeTrace(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.placeTrace, plan, options, call)
}
/** Writing on the drawing: `grid_annotate`. */
export function annotatePlan(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.annotatePlan, plan, options, call)
}
/** A named flow through rooms and doors: `grid_draw_flow`. */
export function drawFlow(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.drawFlow, plan, options, call)
}
/** A view saved with the plan: `grid_save_view`. */
export function saveView(plan: PlanInput, options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(TOOL_FUNCTIONS.saveView, plan, options, call)
}

/** One plan from two, the before and after given in `files`: `grid_phase_from`. */
export function phaseFrom(options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(FOLDER_FUNCTIONS.phaseFrom, null, options, call)
}
/** One design written in several sizes, as new plan files in `written`: `grid_write_sizes`. */
export function writeSizes(options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(FOLDER_FUNCTIONS.writeSizes, null, options, call)
}
/** The sizes of a design, read back from `files`: `grid_sizes`. */
export function planSizes(options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(FOLDER_FUNCTIONS.planSizes, null, options, call)
}
/** Typical homes started as new plan files in `written`: `grid_start_homes`. */
export function startHomes(options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(FOLDER_FUNCTIONS.startHomes, null, options, call)
}
/** One plan per row of a rooms-text template, in `written`: `grid_sweep_rooms`. */
export function sweepRooms(options: ToolOptions = {}, call: CallOptions = {}): Promise<ToolAnswered | Refused> {
  return callTool(FOLDER_FUNCTIONS.sweepRooms, null, options, call)
}

export type { CallOptions, FilesBeside, ToolAnswered, ToolOptions }
