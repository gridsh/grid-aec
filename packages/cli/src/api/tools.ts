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

const planCall = (tool: string): PlanCall => (plan, options = {}, call = {}) => callTool(tool, plan, options, call)
const folderCall = (tool: string): FolderCall => (options = {}, call = {}) => callTool(tool, null, options, call)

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
export const describePlan: PlanCall = planCall(TOOL_FUNCTIONS.describePlan)
/** A schedule of rooms, doors, windows, flats, finishes or fixtures: `grid_schedule`. */
export const planSchedule: PlanCall = planCall(TOOL_FUNCTIONS.planSchedule)
/** The quantities to build it, and with `for` a bill: `grid_takeoff`. */
export const planTakeoff: PlanCall = planCall(TOOL_FUNCTIONS.planTakeoff)
/** A room, a wall, a distance, a fit, a route and more, measured: `grid_measure`. */
export const measurePlan: PlanCall = planCall(TOOL_FUNCTIONS.measurePlan)
/** Parts counted by kind, field or fact, in groups: `grid_count`. */
export const countPlan: PlanCall = planCall(TOOL_FUNCTIONS.countPlan)
/** The parts that meet every condition, with the fields asked for: `grid_find`. */
export const findInPlan: PlanCall = planCall(TOOL_FUNCTIONS.findInPlan)
/** The fields and facts each kind of part has: `grid_fields`. */
export const planFields: PlanCall = planCall(TOOL_FUNCTIONS.planFields)
/** A view drawn, with the numbers that made it: `grid_view` (`drawPlan` gives the picture's bytes). */
export const viewPlan: PlanCall = planCall(TOOL_FUNCTIONS.viewPlan)
/** The lots of a community and the houses on them: `grid_lots`. */
export const planLots: PlanCall = planCall(TOOL_FUNCTIONS.planLots)
/** The stages of the work: `grid_stages`. */
export const planStages: PlanCall = planCall(TOOL_FUNCTIONS.planStages)
/** A pool or an outbuilding test-fitted on the plot: `grid_fit_on_site`. */
export const fitOnSite: PlanCall = planCall(TOOL_FUNCTIONS.fitOnSite)
/** The plan against a DXF or IFC drawing given in `files`: `grid_diff_drawing`. */
export const diffDrawing: PlanCall = planCall(TOOL_FUNCTIONS.diffDrawing)
/** A report of a wrong answer drafted for Grid's makers, sent nowhere: `grid_report_problem`. */
export const problemReport: PlanCall = planCall(TOOL_FUNCTIONS.problemReport)
/** The marks a person drew on the preview, from the marks file in `files`: `grid_marks`. */
export const planMarks: PlanCall = planCall(TOOL_FUNCTIONS.planMarks)
/** A file for another program, in `written` (`exportPlan` gives its bytes): `grid_export`. */
export const exportFile: PlanCall = planCall(TOOL_FUNCTIONS.exportFile)
/** The sheet, in `written` (`planSheet` gives the PDF's bytes): `grid_sheet`. */
export const sheetFile: PlanCall = planCall(TOOL_FUNCTIONS.sheetFile)
/** A robot map, an occupancy grid, in `written`: `grid_map`. */
export const planMap: PlanCall = planCall(TOOL_FUNCTIONS.planMap)
/** The plan copied to a new option file, in `written`: `grid_copy_plan`. */
export const copyPlan: PlanCall = planCall(TOOL_FUNCTIONS.copyPlan)
/** A fit-out started on the plan as its base, in `written`: `grid_start_fit_out`. */
export const startFitOut: PlanCall = planCall(TOOL_FUNCTIONS.startFitOut)
/** The plan as it is now kept as a marker, in `written`: `grid_mark_start`. */
export const markStart: PlanCall = planCall(TOOL_FUNCTIONS.markStart)
/** A note of the check set aside as seen, in the marks file in `written`: `grid_mark_seen`. */
export const markSeen: PlanCall = planCall(TOOL_FUNCTIONS.markSeen)
/** Numbered review notes beside the plan, in `written`: `grid_review_notes`. */
export const reviewNotes: PlanCall = planCall(TOOL_FUNCTIONS.reviewNotes)
/** The brief written beside the plan, or read with no brief sent: `grid_write_brief`. */
export const writeBrief: PlanCall = planCall(TOOL_FUNCTIONS.writeBrief)
/** Rooms text written over the plan: `grid_write_rooms` (`compileRooms` writes a new one). */
export const writeRooms: PlanCall = planCall(TOOL_FUNCTIONS.writeRooms)
/** The stages of the work written into the plan: `grid_set_stages`. */
export const setStages: PlanCall = planCall(TOOL_FUNCTIONS.setStages)
/** Grid's words in a language written into the plan's display: `grid_words`. */
export const writeWords: PlanCall = planCall(TOOL_FUNCTIONS.writeWords)
/** The last change undone, from the change log in `files`: `grid_undo`. */
export const undoChange: PlanCall = planCall(TOOL_FUNCTIONS.undoChange)
/** An earlier version put back, from the files given: `grid_restore`. */
export const restoreVersion: PlanCall = planCall(TOOL_FUNCTIONS.restoreVersion)
/** One wall's thickness or curve changed: `grid_change_wall`. */
export const changeWall: PlanCall = planCall(TOOL_FUNCTIONS.changeWall)
/** A named wall, door or window type changed: `grid_change_type`. */
export const changeType: PlanCall = planCall(TOOL_FUNCTIONS.changeType)
/** The plan mirrored or turned: `grid_mirror`. */
export const mirrorPlan: PlanCall = planCall(TOOL_FUNCTIONS.mirrorPlan)
/** A row of rooms written again with a new count: `grid_respace_row`. */
export const respaceRow: PlanCall = planCall(TOOL_FUNCTIONS.respaceRow)
/** The building made wider or longer: `grid_stretch`. */
export const stretchPlan: PlanCall = planCall(TOOL_FUNCTIONS.stretchPlan)
/** A scanned plan's walls squared: `grid_square_scan`. */
export const squareScan: PlanCall = planCall(TOOL_FUNCTIONS.squareScan)
/** Library items or a typical room's set placed by name: `grid_place_item`. */
export const placeFromLibrary: PlanCall = planCall(TOOL_FUNCTIONS.placeFromLibrary)
/** A room filled with desks or seats at a pitch: `grid_fill_room`. */
export const fillRoom: PlanCall = planCall(TOOL_FUNCTIONS.fillRoom)
/** An extension across a side of the building: `grid_add_extension`. */
export const addExtension: PlanCall = planCall(TOOL_FUNCTIONS.addExtension)
/** Parts marked existing, demolished or new: `grid_set_phase`. */
export const setPhase: PlanCall = planCall(TOOL_FUNCTIONS.setPhase)
/** The plan as it stands set as existing, to start the works: `grid_start_works`. */
export const startWorks: PlanCall = planCall(TOOL_FUNCTIONS.startWorks)
/** A wall taken down and rebuilt in its place: `grid_rebuild_wall`. */
export const rebuildWall: PlanCall = planCall(TOOL_FUNCTIONS.rebuildWall)
/** The fixes where walls meet: `grid_tidy`. */
export const tidyPlan: PlanCall = planCall(TOOL_FUNCTIONS.tidyPlan)
/** A part's id changed with every place that names it: `grid_rename_id`. */
export const renameId: PlanCall = planCall(TOOL_FUNCTIONS.renameId)
/** Facts of the person's own: `grid_set_facts`. */
export const setFacts: PlanCall = planCall(TOOL_FUNCTIONS.setFacts)
/** Lengths taped on site, kept as checks: `grid_record_taped`. */
export const recordTaped: PlanCall = planCall(TOOL_FUNCTIONS.recordTaped)
/** Rooms grouped into a flat: `grid_group_flat`. */
export const groupFlat: PlanCall = planCall(TOOL_FUNCTIONS.groupFlat)
/** Where values came from: `grid_mark_source`. */
export const markSource: PlanCall = planCall(TOOL_FUNCTIONS.markSource)
/** The rooms and routes that need to be accessible: `grid_mark_accessible`. */
export const markAccessible: PlanCall = planCall(TOOL_FUNCTIONS.markAccessible)
/** The finishes of many rooms: `grid_set_finishes`. */
export const setFinishes: PlanCall = planCall(TOOL_FUNCTIONS.setFinishes)
/** The plan's build-ups, and the parts made of them: `grid_set_buildups`. */
export const setBuildUps: PlanCall = planCall(TOOL_FUNCTIONS.setBuildUps)
/** A zone marked inside one open room: `grid_mark_zone`. */
export const markZone: PlanCall = planCall(TOOL_FUNCTIONS.markZone)
/** Doors marked locked, out of use or exit only: `grid_set_door_state`. */
export const setDoorState: PlanCall = planCall(TOOL_FUNCTIONS.setDoorState)
/** One change over many rooms: `grid_change_rooms`. */
export const changeRooms: PlanCall = planCall(TOOL_FUNCTIONS.changeRooms)
/** Zones across the plan by lines: `grid_zone_lines`. */
export const zoneLines: PlanCall = planCall(TOOL_FUNCTIONS.zoneLines)
/** A stair between two floors: `grid_add_stair`. */
export const addStair: PlanCall = planCall(TOOL_FUNCTIONS.addStair)
/** A stair changed or removed: `grid_change_stair`. */
export const changeStair: PlanCall = planCall(TOOL_FUNCTIONS.changeStair)
/** A building of the plan added, changed or removed: `grid_set_building`. */
export const setBuilding: PlanCall = planCall(TOOL_FUNCTIONS.setBuilding)
/** A building written as rooms text into the plan: `grid_write_building`. */
export const writeBuilding: PlanCall = planCall(TOOL_FUNCTIONS.writeBuilding)
/** A storey added on top of a building: `grid_add_storey`. */
export const addStorey: PlanCall = planCall(TOOL_FUNCTIONS.addStorey)
/** A building taken out with everything on its floors: `grid_remove_building`. */
export const removeBuilding: PlanCall = planCall(TOOL_FUNCTIONS.removeBuilding)
/** A copy of a building placed on another lot: `grid_place_building`. */
export const placeBuilding: PlanCall = planCall(TOOL_FUNCTIONS.placeBuilding)
/** A drafter's changes to an exported drawing, given in `files`, read back: `grid_read_back`. */
export const readBack: PlanCall = planCall(TOOL_FUNCTIONS.readBack)
/** Massing floors' outlines moved, turned and resized: `grid_shape_outline`. */
export const shapeOutline: PlanCall = planCall(TOOL_FUNCTIONS.shapeOutline)
/** The floors' floor-to-floor heights: `grid_set_levels`. */
export const setLevels: PlanCall = planCall(TOOL_FUNCTIONS.setLevels)
/** Typical floors and unit types linked: `grid_link`. */
export const linkParts: PlanCall = planCall(TOOL_FUNCTIONS.linkParts)
/** A fixture or piece of furniture moved: `grid_move_item`. */
export const moveItem: PlanCall = planCall(TOOL_FUNCTIONS.moveItem)
/** Fixtures or furniture taken out: `grid_remove_item`. */
export const removeItem: PlanCall = planCall(TOOL_FUNCTIONS.removeItem)
/** Rooms furnished with their usual sets: `grid_furnish_rooms`. */
export const furnishRooms: PlanCall = planCall(TOOL_FUNCTIONS.furnishRooms)
/** Seat rows laid along a room's edge: `grid_lay_seats`. */
export const laySeats: PlanCall = planCall(TOOL_FUNCTIONS.laySeats)
/** Rows of parking bays placed: `grid_place_bays`. */
export const placeBays: PlanCall = planCall(TOOL_FUNCTIONS.placeBays)
/** A ramp between two floors: `grid_add_ramp`. */
export const addRamp: PlanCall = planCall(TOOL_FUNCTIONS.addRamp)
/** A row of volumetric modules placed: `grid_place_modules`. */
export const placeModules: PlanCall = planCall(TOOL_FUNCTIONS.placeModules)
/** The plot, its streets and set-backs, and north: `grid_set_site`. */
export const setSite: PlanCall = planCall(TOOL_FUNCTIONS.setSite)
/** A thing on the site added, changed or taken out: `grid_change_site`. */
export const changeSite: PlanCall = planCall(TOOL_FUNCTIONS.changeSite)
/** The site's named datums: `grid_set_datums`. */
export const setDatums: PlanCall = planCall(TOOL_FUNCTIONS.setDatums)
/** The lots of a community: `grid_set_lots`. */
export const setLots: PlanCall = planCall(TOOL_FUNCTIONS.setLots)
/** A party wall marked, with a neighbour or a common part beyond it: `grid_set_party_wall`. */
export const setPartyWall: PlanCall = planCall(TOOL_FUNCTIONS.setPartyWall)
/** A neighbouring building added, moved, resized or removed: `grid_change_neighbour`. */
export const changeNeighbour: PlanCall = planCall(TOOL_FUNCTIONS.changeNeighbour)
/** The plan's name, site name and address, language, units and north: `grid_set_plan`. */
export const setPlan: PlanCall = planCall(TOOL_FUNCTIONS.setPlan)
/** The colours kept for a field's values: `grid_set_colours`. */
export const setColours: PlanCall = planCall(TOOL_FUNCTIONS.setColours)
/** The trace image under the plan, given in `files`: `grid_place_trace`. */
export const placeTrace: PlanCall = planCall(TOOL_FUNCTIONS.placeTrace)
/** Writing on the drawing: `grid_annotate`. */
export const annotatePlan: PlanCall = planCall(TOOL_FUNCTIONS.annotatePlan)
/** A named flow through rooms and doors: `grid_draw_flow`. */
export const drawFlow: PlanCall = planCall(TOOL_FUNCTIONS.drawFlow)
/** A view saved with the plan: `grid_save_view`. */
export const saveView: PlanCall = planCall(TOOL_FUNCTIONS.saveView)

/** One plan from two, the before and after given in `files`: `grid_phase_from`. */
export const phaseFrom: FolderCall = folderCall(FOLDER_FUNCTIONS.phaseFrom)
/** One design written in several sizes, as new plan files in `written`: `grid_write_sizes`. */
export const writeSizes: FolderCall = folderCall(FOLDER_FUNCTIONS.writeSizes)
/** The sizes of a design, read back from `files`: `grid_sizes`. */
export const planSizes: FolderCall = folderCall(FOLDER_FUNCTIONS.planSizes)
/** Typical homes started as new plan files in `written`: `grid_start_homes`. */
export const startHomes: FolderCall = folderCall(FOLDER_FUNCTIONS.startHomes)
/** One plan per row of a rooms-text template, in `written`: `grid_sweep_rooms`. */
export const sweepRooms: FolderCall = folderCall(FOLDER_FUNCTIONS.sweepRooms)

export type { CallOptions, FilesBeside, ToolAnswered, ToolOptions }
