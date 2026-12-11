/**
 * The tools of `grid serve` that write: an export file beside the plan, the
 * plan written from rooms text (WRT-2, the main way to write one), and the three changes to the
 * plan itself (an opening, one side of a room, a mirror).
 *
 * A change to the plan reads the file, works out the change on Grid's reading of it, and
 * writes the file's own JSON back with only that change in it. It is refused, and nothing is
 * written, when it would leave the drawing with a problem it did not have.
 */
import { baseRefusal, baseTouched, phasedPatch } from '../edit/phases'
import { baseReached, fitOutFile, fitOutReading } from '../edit/baseWork'
import { planInMetres } from '@ongrid/floorplan/types/units'
import { DOOR_KINDS, OPENING_KINDS, WINDOW_KINDS, WallKindSchema, type OpeningKind } from '@ongrid/floorplan/types/floorplan'
import { changeType, TYPE_FIELDS, TYPE_OF, type TypeOf } from '../edit/types'
import { ARC_SEGMENTS_RANGE, FACADE_SIDES, GLB_DOOR_MODES, GLB_WALL_MODES, limit, OBJ_PROFILES, SEATING_MODES, SURFACE_CLASSES, planFloors, phaseCounts, planHasPhases, planInState, polygonsOnCircles, validatePlan, type FloorPlan, type PlanState } from '@ongrid/floorplan/geometry'
import { typeStretch } from '../edit/wallStretch'
import { deepFreeze } from '@ongrid/floorplan/geometry/kept'
import { keptDerived, LAYOUT_SHAPES, LayoutRefused, readOutline, type LayoutShape } from '@ongrid/floorplan/rooms'
import { doorsThatChangedRooms } from '@ongrid/floorplan/geometry/rules/doors'
import { inspectPlan } from '@ongrid/rules'
import { REDACT_WHATS } from '../export/redact'
import { ALL_FLOORS, approximatedText, checkExportRequest, GRID_EXPORT_FORMATS, isGridExportFormat, dxfProfileLine, emptyFloorsText, exportFloorId, ExportWriteFailed, exportsIntoProject, exportToOut, floorsText, leftOutText, sheetsText, type ExportDone } from '../command/export'
import { DXF_PROFILE_FILE, DxfProfileRefused } from '../export/dxfProfile'
import { checkSideRequest, sideIntoProject, sideLines } from '../export/sideExport'
import { IFC_SCHEMAS } from '@ongrid/floorplan/geometry/export/ifcFile'
import { UsageError } from '../command/options'
import type { LabelledAs } from '@ongrid/viewer/src/canvas2d/labelPlacement'
import { LABELLED } from '../command/labelsArg'
import { loadPlan, PlanRefused, type LoadedPlan } from '../command/plan'
import { NAME_MAX, nameNotes, PLAN_FILE_MAX_BYTES } from '../command/planText'
import { occupancyFileOf } from '../occupancy/occupancy'
import { keepRoomNumbers } from '../edit/numbers'
import { PlanBusy, withPlanLock } from '../edit/revision'
import { changeOpening, changeWallThickness, listed, DIRECTIONS, EditRefused, FROMS, insideAcross, KEEPS, MIRRORS, mirrorPlan, applyPatch, readingAfter, TURNS, turnPlanBy, type Direction, type From, type Mirror, type OpeningChangeRequest, type Patch, type Turn } from '../edit/edits'
import { roomSide } from '../edit/sideNames'
import { openingSetArg } from './openingSetArg'
import { bulgeWall, moveCurve, OUTSIDE } from '../edit/curveWall'
import { NARROWEST_ACROSS, newProblems, problemsText, sideMoveThatFits, type ProblemsOf } from '../edit/fit'
import { parseSheetWordsChecked } from '../sheet/claims'
import { SheetWordsRefused, sheetWordsJsonSchema, sheetWordsProblem } from '@ongrid/floorplan/types/sheet'
import { checkSheetRequest, drawingIntoProject, drawingLine, readSheetWords, SHEET_SETS, sheetIntoProject, type SheetKind, type SheetMaking } from '../sheet/sheetFile'
import { EVERY_PAPER, SCALE_MAX } from '../sheet/drawingPapers'
import { readImperialScale, ScaleRefused } from '../sheet/usPapers'
import { REVIEW_PARTS, type ReviewPart } from '../sheet/reviewPages'
import { askedLanguage } from '../command/language'
import { readRoomsFile, RoomsRefused, writeRoomsIntoProject, type WriteDone } from '../command/write'
import type { PatchMode } from '@ongrid/floorplan/rooms'
import { roomsGrammarText } from './roomsGrammar'
import { PATCH_MODE_ARG, PATCH_OUTPUT, patchData, patchedRooms, patchLines, patchWhere } from './patchRooms'
import { stepLines } from '../describe/stepLines'
import { SUN_VIEW_ARG, sunOfArg } from './sunArgs'
import { writeScanIntoProject } from '../command/scan'
import { writeDrawingIntoProject } from '../drawing/fromDrawing'
import { PATH_MAX, PathRefused, quoted, type Project } from '../fs/projectFiles'
import { ROOM_NAMES_TRAVEL } from './protocol'
import { comparePlans } from '../quantities/compare'
import { withOutside } from '../quantities/outside'
import { displayFor } from '../quantities/units'
import { surveyPlan, type Survey } from '../quantities/survey'
import { throughQuestions, type HomeQuestion } from '../quantities/homes'
import { DECIMAL_ARG, LANGUAGE_ARG, openingBetween, UNITS_ARG, WHERE_ARG } from './readTools'
import { changeOpenings, pickOpenings } from '../edit/batch'
import { isTableFormat, isTableWhat, TABLE_FORMATS, TABLE_WHATS, writeTable, type TableFormat } from './tableExport'
import { MAP_FORMAT, mapData, mapLines, writeRobotMap } from './mapTool'
import { ENGLISH_SPEAKER, languageOfNames, say, type Language } from '@ongrid/floorplan/messages'
import { loadedFor, stateArg, stateLine } from './stateArg'
import { GLB_CONTENTS_SCHEMA, GLB_READ_MAX_BYTES, glbAnswer, glbContentsLine } from './glbContents'
import { briefAnswer } from '../brief/answer'
import { renameInBrief } from '../brief/rename'
import { causedText, newLines } from '../edit/caused'
import { followWalls } from '../edit/items'
import { carriedPatch } from '../edit/linked'
import { faultText } from '../command/plan'
import { refusePlanTarget } from '../command/planFile'
import { SEEN_NEW_OUTPUT, seenBefore as seenMarksBefore, seenMadeNew, seenNewData, seenNewLines } from '../edit/seen'
import { BRIEF_OUTPUT } from './briefTool'
import { writeLayout, writeOptions } from '../brief/layout'
import { ARRANGEMENTS, type Arrangement } from '../brief/wings'
import { VIA_SERVER } from './revisions'
import { optionsSheetAnswer } from './optionsSheetAnswer'
import { TAPED_OUTPUT, TAPED_ROWS_IN_AN_EDIT, tapedRows, tapedTable } from '../taped/table'
import {
  asRefusal,
  FLOOR_ARG,
  floorArg,
  listSchema,
  NULLABLE_STRING,
  NUMBER,
  objectSchema,
  openingArg,
  PLAN_ARG,
  DECIMAL_IN_ARG,
  planFileOf,
  projectOf,
  readPlan,
  roomArg,
  STRING,
  wallArg,
  ToolRefusal,
  type Answer,
  type GridTool,
  type ToolContext,
  usesRead,
} from './toolkit'
import { english, name as nameOf, said as sentence } from '@ongrid/floorplan/messages'
import { version } from '../../package.json'

export const EXPORT_TOOL_NAME = 'grid_export'

// ---------------------------------------------------------------------------------------------
// grid_export

/** The command's messages name its options; a tool names its arguments. */
function asArguments(message: string): string {
  return message.replace(/--no-roofs\b/g, 'roofs false').replace(/--arc-segments\b/g, 'arcSegments').replace(/--(format|floor|layout|sheet|scale|out|doors|walls|walkable|origin|colliders|profile|seats|redact)\b/g, '$1').replace(/--model-scale\b/g, 'modelScale')
}

/** What a written file leaves out of the plan, for the agent. */
function leftOutLine(count: number): string {
  return `Left out ${count} part${count === 1 ? '' : 's'} that can't be drawn: grid check says which and why.`
}

const exportTool: GridTool = {
  name: EXPORT_TOOL_NAME,
  title: 'Export the plan',
  hint: 'write-file',
  description:
    'Use this when the person wants the plan as a file to open in another program: dxf for AutoCAD and other 2D CAD programs (the nearest to DWG), ifc for BIM programs such as Revit, glb or obj for 3D, usdz for a phone\'s AR view, geojson or json for the geometry as data (a robot\'s map, a wayfinding app, a digital twin), csv or xlsx for a table in a spreadsheet. '
    + `csv and xlsx write the table what names (${TABLE_WHATS.join(', ')}), the same as grid_takeoff, grid_areas and grid_schedule give as CSV, into exports/ as <plan>-<what>.csv or .xlsx; pass out (exports/areas-rev-b.csv) to keep an earlier revision. The header is line 1; with a decimal comma the fields are split by semicolons and numbers written with a comma, lengths in units; a csv starts with a byte-order mark; money is rounded to its currency. The answer holds the CSV text as csv. `
    + 'It writes the file into the exports folder beside the plan, replacing an earlier copy of the same export, and answers with the path it wrote and every part of the plan the file leaves out (the file says so too). It never changes the plan, and refuses a file that would hold nothing of it. '
    + 'A dxf, glb or obj with no floor holds the whole building: a glb or obj each floor at its elevation (in a glb, a node per floor named by its id under one root node), a dxf each floor side by side in model space and on a paper layout of its own named after the floor. floor all writes one file per floor, each named after its floor, listed as files. The answer says which floors a file holds as floors and which it does not as floorsLeftOut. '
    + `A dxf is in metres, with doors and windows as blocks, one per schedule type, each insert carrying its MARK (the schedules' mark, the IFC's Tag), TYPE, WIDTH, HEIGHT and SILL, filled walls, dimensions, room tags and an A3 sheet per floor at the largest standard scale every floor fits at, or at scale; what draws a part names its Grid id in XDATA under GRID, and its handle stays while it is made of the same ids; sheets says the scale and any floor that does not fit. It takes its layer names and pens from ${DXF_PROFILE_FILE} in the project folder when there is one, and answers with that file as dxfProfile. A door's hand is the side of its hinges seen from the side it opens toward, in the schedule, the dxf and the ifc alike. `
    + 'A glb has flat normals, UVs in metres and a material named for each kind of part (wall, floor, door, frame, glass, slab, roof, stair, column, item, ceiling) and for each wall, door and window type and room finish (walltype_<id>, doortype_<id>, windowtype_<id>, finish_<name>; glazed ones as glass), every finished wall face lined and every room ceiled, and is Y up; an obj is Z up, names the same materials and comes with grid.mtl beside it, answered as materials. Room floors stand a few millimetres above the slab. roofs false leaves the roofs out; arcSegments writes a whole circle of curved wall with that many pieces, for a lighter model. '
    + 'A glb is ready for a game engine or a renderer: every part\'s node carries gridId, gridKind, gridFloor, gridRooms and, when the plan states them, gridUse, gridFinish, gridType and gridProperties in its extras; each floor\'s parts are grouped by kind under it (walls_ground, doors_ground ...); a swinging door leaf stands on its hinge, turned open about its Y axis the way gridOpens says; doors and walls choose what a door and a straight wall are written as; and every saved view is a camera. origin and modelScale set where its zero is (the plan\'s own, the ground floor\'s centre or corner, the front door or a point; height 0 is the ground floor\'s level) and its size (1:50 or a factor), on its root node, said in gridExport in the extras. Before placing something of your own in a glb, obj, dxf or ifc, or describing where an item or a door goes, read grid://docs/3d-files (plan x and y in each format, an item\'s at, size and turn, a door\'s hinge and swing). '
    + 'A glb says what it holds, in the answer as contents (one entry per file) and in the file as asset.extras.gridContents: its size in bytes, units (metres), up axis, the plan\'s north, the origin offset, its bounds (min, max, size), its parts by kind, its materials and what it leaves out; no need to open the binary to find them. '
    + 'A usdz is the glb\'s model as USD for AR Quick Look: metres, Y up, the same nodes, names, materials, origin and modelScale, extras as customData; no sun or cameras. '
    + 'A geojson or json holds every floor in one frame, the plan\'s x and y in metres, each part with its floor and elevation: each room\'s polygon, holes, centre (a point on its floor), centroid and net area; each door, window and opening\'s centre, along and across directions, hole, width, clear width, rooms on each side, sill, height, kind, hinge, swing, opensInto and sweeps (the floor its leaves sweep, as polygons); each wall\'s solid runs, centre line, thickness, height, kind and glazed; each item\'s footprint; and every part\'s facts. A door\'s state and a keep-out zone are facts the person keeps with grid_set_facts (door state: open, closed, automatic or held open; keep out: true), written as state, automatic and keepOut. A geojson is one FeatureCollection whose coordinates are plan metres, not longitude and latitude. For one part\'s geometry, use grid_find with fields polygon, centre, centroid or clear width. '
    + `${ROOM_NAMES_TRAVEL} `
    + 'map writes a robot map, an occupancy grid (a PGM and its YAML per floor, every floor in one frame, fixtures as obstacles, doors by their door state fact), the same as grid_map with its defaults; doors open or closed sets every door; for its resolution, origin, image or obstacles use grid_map. '
    + 'side (north, east, south or west) or cut (a line, with toward) exports that elevation or section instead, every floor at its level, as dxf (layers GRID-CUT, GRID-CUT-FILL, GRID-SEEN, GRID-GROUND, GRID-SIDE-TEXT, GRID-ASSUMED and GRID-DIMENSIONS, lines hidden behind nearer faces left out, an A3 sheet at scale or the largest it fits), or pdf or svg (one page at scale, else 1:100, 1:200 or 1:500, on the smallest paper, with a title block and scale bar), named <plan>-south-elevation or <plan>-section; a section lists what it takes that the plan does not state as assumed. '
    + 'Do not use for a picture to look at (grid_view). For a PDF of the plan to read or print, use grid_sheet; JPG is not made. The plan must be a file inside the project folder: any other path is refused.',
  args: {
    plan: { type: 'string', maxLength: PATH_MAX, required: true, description: 'The plan file, as a path inside the project folder.', examples: ['floor-plan.json', 'plan.json'] },
    format: { type: 'string', required: true, enum: [...GRID_EXPORT_FORMATS, ...TABLE_FORMATS, MAP_FORMAT, 'pdf', 'svg'], description: 'The file format; map for a robot map, an occupancy grid. pdf and svg only with side or cut.', examples: ['dxf', 'ifc', 'geojson', 'csv'] },
    // SHT-29: an elevation or a section as a file.
    side: { type: 'string', enum: FACADE_SIDES, description: 'dxf, pdf and svg: export this side of the building in elevation instead of the plan: north (the top of the drawing), east, south or west. Not with cut.', examples: ['south'] },
    cut: {
      type: 'object',
      description: 'dxf, pdf and svg: export the section along this line instead of the plan, from one point of the plan to another, in metres, through every floor. Not with side.',
      examples: [{ from: [4.9, -2], to: [4.9, 13] }],
      schema: objectSchema({ from: { type: 'array', items: NUMBER, minItems: 2, maxItems: 2 }, to: { type: 'array', items: NUMBER, minItems: 2, maxItems: 2 } }),
      // Its points are read with the request, in sideAnswer.
      read: (value) => value,
    },
    toward: { type: 'string', enum: ['left', 'right'], description: 'With cut: the side of the line the section looks toward, walking from its from point to its to point. left when left out.', examples: ['right'] },
    // VEW-83: a table as a file.
    what: { type: 'string', enum: TABLE_WHATS, description: 'csv and xlsx only, and needed for them: the table: estimate (the bill of quantities, priced from rates.json beside the plan), takeoff, areas, doors, windows, rooms or finishes.', examples: ['areas', 'estimate'] },
    units: { ...UNITS_ARG, description: 'csv and xlsx only: the unit of the lengths, named in the column heads. The plan\'s own display, or m, when left out.' },
    decimal: { ...DECIMAL_ARG, description: 'csv and xlsx only: point (fields split by commas) or comma (split by semicolons, as a spreadsheet set to a decimal comma reads them). The plan\'s own display, else its language\'s, when left out.' },
    floor: { type: 'string', maxLength: 200, description: 'dxf, obj, glb, usdz, geojson, json, csv and xlsx only: a floor id or name from the plan\'s "floors", for that floor alone at its elevation (a table of that floor), or all for each floor on its own (not for a table). Left out, every floor.', examples: ['ground', 'all'] },
    scale: { type: 'number', description: 'dxf only: N in 1:N, a whole number, such as 100 or 200, for its sheets. Left out, the scale the profile states, else the largest of 100, 200, 500 and 1000 every floor fits at on A3. With side or cut, also the scale of a pdf or svg page.', examples: [100, 200], minimum: 1, maximum: 1000 },
    out: { type: 'string', maxLength: PATH_MAX, description: 'The file to write, inside the project folder, ending in the format\'s extension. The exports folder beside the plan when left out. Not with floor all.', examples: ['drawings/ground.dxf', 'exports/areas-rev-b.csv'] },
    // CNT-58: a glb lit by the sun at a moment.
    sun: { ...SUN_VIEW_ARG, description: 'glb only: a moment, "YYYY-MM-DD HH:MM" in the site\'s solar time or with the clock\'s offset after it ("2026-06-21 18:30 +02:00"), written as a directional light node named sun (KHR_lights_punctual) shining the way the sun shines then, its bearing and elevation in the node\'s extras. Needs the site\'s latitude and longitude. The plan\'s north and place go into asset.extras.gridNorth whenever it states them.' },
    roofs: { type: 'boolean', description: 'glb, usdz and obj only: false leaves out every roof and the parapets on it, to look into the model or walk through it. Left out, the roofs are in.', examples: [false] },
    arcSegments: { type: 'number', description: `glb, usdz and obj only: the straight pieces a whole circle of curved wall is written with, a whole number from ${ARC_SEGMENTS_RANGE.min} to ${ARC_SEGMENTS_RANGE.max}. Left out, as finely as the plan is measured.`, examples: [32], minimum: ARC_SEGMENTS_RANGE.min, maximum: ARC_SEGMENTS_RANGE.max },
    // VEW-82: a glb for a game engine or a renderer.
    doors: { type: 'string', enum: GLB_DOOR_MODES, description: 'glb and usdz only: closed keeps each leaf shut on its hinge; open turns every swinging leaf open, for renders and walk-throughs; gaps leaves the leaves out and keeps the frames, a level to walk through; markers writes no door, an empty node in each door\'s place with its width, height and kind, for an engine\'s own door. Left out, closed.', examples: ['open', 'markers'] },
    walls: { type: 'string', enum: GLB_WALL_MODES, description: 'glb and usdz only: rooms writes each straight wall as a piece for each stretch between the rooms beside it, named by its wall and those rooms, never cut through a door or window; whole keeps a wall one mesh. Left out, whole.', examples: ['rooms'] },
    // ARE-117: the walkable floor, for an engine's navigation.
    walkable: { type: 'boolean', description: 'glb and usdz only: true writes each floor\'s walkable floor (the rooms joined through the doors a person passes, less the walls, fixtures, furniture and columns, as grid_measure what=walkable gives it) as one mesh, navmesh_<floor>, under a node walkable_<floor>, in a see-through material walkable, its extras gridArea and gridRooms, for an engine to build its navigation from. Left out, none.', examples: [true] },
    // VEW-97: where a glb's zero is, and its size.
    origin: { type: 'string', maxLength: 40, description: 'glb and usdz only: where the model\'s zero is. plan: the plan\'s own (0, 0), as before; centre or corner: the middle, or the lowest x and y, of the ground floor\'s walls; door: the middle of the widest door in an outside wall of the ground floor; or a point as "x,y" in plan metres. Height 0 is the ground floor\'s level. Written into the root node\'s extras and asset.extras as gridExport. Left out, plan.', examples: ['centre', 'door', '12.5,-3'] },
    modelScale: { type: 'string', maxLength: 12, description: 'glb and usdz only: the size the model is written at, "1:50" or a factor such as "0.02": one root node scales it and the parts keep their true sizes (scale is the dxf sheets\' scale, not this). Written into gridExport. Left out, 1:1.', examples: ['1:50', '0.02'] },
    // VEW-107: simple collider boxes for a game engine or a walk-through.
    colliders: { type: 'boolean', description: 'glb only: true adds a simple box collider for each stretch of wall between its openings and over and under each, each item and each closed door leaf, grouped on each floor as colliders_<floor>, each box an empty node scaled to its size with gridCollider in its extras. Left out, none.', examples: [true] },
    // VEW-121: an IFC4 file for a model in IFC4.
    schema: { type: 'string', enum: IFC_SCHEMAS, description: 'ifc only: IFC2X3 or IFC4. Either is in the plan\'s display length unit, its shapes on the dxf\'s layers. Left out, IFC2X3.', examples: ['IFC4'] },
    // VEW-125: an obj grouped by surface class, for acoustic and render tools.
    profile: { type: 'string', enum: OBJ_PROFILES, description: `obj only: acoustic groups every part by its surface class (g ${SURFACE_CLASSES.join(', ')}), a raised floor's edge as riser, each part in its material from the plan's types and finishes. Left out, parts.`, examples: ['acoustic'] },
    seats: { type: 'string', enum: SEATING_MODES, description: 'obj with profile acoustic only: blocks writes each seat as its blocks; volumes one closed seating volume per block of seats between the aisles. Left out, blocks.', examples: ['volumes'] },
    state: stateArg('is every part with its phase, as each format writes phases', 'as both'),
    // VEW-123: a copy safe to share.
    redact: { type: 'array', items: { enum: REDACT_WHATS }, minItems: 1, maxItems: REDACT_WHATS.length, description: 'A copy to share, safe to publish, that leaves out what is named: names (rooms become Room 1 and on, every part\'s id a plain word and a number such as room-1 and wall-12, in the file and the answer; every other name, label, note, the site\'s address and its latitude and longitude left out), openings (every door, window and opening), doors, windows, facts (the person\'s own facts and room numbers) and dimensions (dxf only: its dimension lines and rooms\' areas; every copy keeps its true sizes). Written beside the whole export as redacted.<format>, or <plan>-redacted.<format> when names are kept; the plan is never changed. The answer says what it left out as redacted.', examples: [['names', 'facts'], ['names', 'openings', 'dimensions']] },
  },
  outputSchema: objectSchema({
    written: STRING,
    format: STRING,
    leftOut: { type: 'number' },
    leftOutParts: listSchema(
      objectSchema({ kind: STRING, id: NULLABLE_STRING, place: NULLABLE_STRING, floor: NULLABLE_STRING, code: NULLABLE_STRING }, ['kind', 'id', 'place', 'floor', 'code'])
    ),
    // CNT-18: the curved walls and the rooms along them the file writes as straight pieces.
    approximated: listSchema(objectSchema({ kind: STRING, id: STRING, floor: NULLABLE_STRING }, ['kind', 'id', 'floor'])),
    // VEW-64: the floors the file holds, lowest first, each with its elevation in metres, and the plan's floors it does not hold.
    floors: listSchema(objectSchema({ id: STRING, elevation: NUMBER }, ['id', 'elevation'])),
    floorsLeftOut: listSchema(STRING),
    // VEW-72: every file written, one per floor for floor all, and each DXF sheet's scale and fit.
    files: listSchema(objectSchema({ written: STRING, floors: listSchema(STRING) }, ['written', 'floors'])),
    sheets: listSchema(objectSchema({ floor: NULLABLE_STRING, scale: NUMBER, stated: { type: 'boolean' }, fits: { type: 'boolean' }, fitsAt: { type: ['number', 'null'] } }, ['floor', 'scale', 'stated', 'fits', 'fitsAt'])),
    // VEW-102: what each GLB written holds: its bytes, unit, up axis, north, origin, bounds, parts by kind, materials and what it leaves out.
    contents: GLB_CONTENTS_SCHEMA,
    note: { type: ['string', 'null'] },
    dxfProfile: { type: ['string', 'null'] },
    // VEW-73: an obj's grid.mtl, written beside it.
    materials: { type: ['string', 'null'] },
    // VEW-123: what a copy to share leaves out.
    redacted: STRING,
    gridVersion: STRING,
    // VEW-83: a csv or xlsx table: which, its header, how many rows and the CSV text itself.
    what: STRING,
    columns: listSchema(STRING),
    rows: NUMBER,
    separator: STRING,
    csv: STRING,
    // VEW-103: a robot map: its frame and each floor's YAML and image, as grid_map answers them.
    map: { type: 'object' },
    // SHT-29: an elevation or a section: its title, scale, paper and what a section takes.
    drawing: STRING,
    scale: NUMBER,
    paper: STRING,
    assumed: listSchema(STRING),
  }, ['written', 'format', 'leftOut', 'leftOutParts', 'approximated', 'floors', 'floorsLeftOut', 'files', 'sheets', 'note', 'dxfProfile', 'materials', 'gridVersion']),
  run(args, context) {
    const project = projectOf(context)
    const plan = args['plan'] as string
    const format = args['format'] as string
    const floor = args['floor'] as string | undefined
    const scale = args['scale'] as number | undefined
    const out = args['out'] as string | undefined
    const roofs = args['roofs'] as boolean | undefined
    const arcSegments = args['arcSegments'] as number | undefined
    const sun = args['sun'] as string | undefined
    const doors = args['doors'] as string | undefined
    const walls = args['walls'] as string | undefined
    const walkable = args['walkable'] as boolean | undefined
    const origin = args['origin'] as string | undefined
    const modelScale = args['modelScale'] as string | undefined
    const colliders = args['colliders'] as boolean | undefined
    const schema = args['schema'] as string | undefined
    const redact = args['redact'] as readonly string[] | undefined
    const profile = args['profile'] as string | undefined
    const seats = args['seats'] as string | undefined
    // ARE-75: before or after the work, the building as it stands then; both, as left out, every part with its phase.
    const state = args['state'] === 'before' || args['state'] === 'after' ? (args['state'] as PlanState) : undefined
    // VEW-83: a table as a csv or xlsx file.
    if (isTableFormat(format)) return tableAnswer(context, args, format)
    // VEW-103: a robot map, an occupancy grid, as grid_map writes it.
    if (format === MAP_FORMAT) return mapAnswer(context, args)
    // SHT-29: an elevation or a section as a file.
    if (['side', 'cut', 'toward'].some((name) => args[name] !== undefined) || format === 'pdf' || format === 'svg') return sideAnswer(context, args)
    const tableOnly = ['what', 'units', 'decimal'].filter((name) => args[name] !== undefined)
    if (tableOnly.length > 0) throw new ToolRefusal(`${tableOnly.join(' and ')} ${tableOnly.length === 1 ? 'is' : 'are'} for csv and xlsx only: leave ${tableOnly.length === 1 ? 'it' : 'them'} out for ${format}.`)
    if (!isGridExportFormat(format)) throw new ToolRefusal(`Pass format: one of ${GRID_EXPORT_FORMATS.join(', ')}.`)
    // The floor is checked against the plan first, so an unknown one is not repeated back (MS-19).
    // VEW-72: by its id or its name, or all.
    if (floor !== undefined && floor !== ALL_FLOORS) {
      const stated = readPlan(context, plan).loaded.plan
      if (exportFloorId(stated, floor) === undefined) floorArg(stated, floor)
    }
    // CNT-58: the sun is read before anything is written, and refused with how to give it.
    if (sun !== undefined) {
      if (format !== 'glb') throw new ToolRefusal('sun lights a glb only: leave it out for this format.')
      sunOfArg(readPlan(context, plan).loaded.plan, sun)
    }
    try {
      const request = { format, floor, ...(scale === undefined ? {} : { scale: String(scale) }), ...(out === undefined ? {} : { out }), ...(roofs === false ? { roofs } : {}), ...(sun === undefined ? {} : { sun }), ...(arcSegments === undefined ? {} : { arcSegments: String(arcSegments) }), ...(doors === undefined ? {} : { doors }), ...(walls === undefined ? {} : { walls }), ...(walkable === true ? { walkable } : {}), ...(origin === undefined ? {} : { origin }), ...(modelScale === undefined ? {} : { modelScale }), ...(colliders === true ? { colliders } : {}), ...(schema === undefined ? {} : { schema }), ...(redact === undefined ? {} : { redact }), ...(profile === undefined ? {} : { profile }), ...(seats === undefined ? {} : { seats }) }
      checkExportRequest(request)
      let files: readonly ExportDone[]
      let empty: readonly string[] = []
      if (out === undefined) ({ done: files, empty } = exportsIntoProject(project, plan, format, request, state))
      else {
        // VEW-72: out, as grid export --out writes it.
        const loaded = loadedFor(loadPlan(project, plan), state)
        files = [
          exportToOut(project, loaded, plan, format, request, (data) => {
            try {
              return project.writeFile(out, data)
            } catch (error) {
              if (error instanceof PathRefused) throw error
              throw new ExportWriteFailed(`Can't write ${quoted(out)}: ${(error as NodeJS.ErrnoException).code === 'ENOENT' ? 'its folder does not exist' : 'it cannot be written there'}. Nothing was written.`)
            }
          }),
        ]
      }
      const each = floor === ALL_FLOORS && files.length > 1
      const opening = state === undefined ? null : stateLine(readPlan(context, plan).loaded.plan, state, ENGLISH_SPEAKER)
      const lines: string[] = opening === null ? [] : [opening]
      const wrote = (file: string): string => `Wrote ${quoted(project.relative(file))} in the project folder.`
      for (const done of files) {
        lines.push(wrote(done.written))
        // VEW-73: an obj's materials, beside it.
        if (done.materials !== null) lines.push(wrote(done.materials))
        if (done.note) lines.push(done.note)
        // VEW-123: what a copy to share leaves out.
        if (done.redacted !== undefined) lines.push(done.redacted)
        // HND-6: what this file leaves out, which the file says too.
        const left = leftOutText(done.leftOut)
        if (left !== null) lines.push(left)
        const curves = approximatedText(done.approximated)
        if (curves !== null) lines.push(curves)
        // VEW-64: which floors the file holds, and which it does not; a file of each floor asked for says neither.
        const held = each ? null : floorsText(done, format)
        if (held !== null) lines.push(held)
        // VEW-72: a DXF's scale, and a floor that does not fit at it.
        const sheets = sheetsText(done.sheets)
        if (sheets !== null) lines.push(sheets)
      }
      const nothing = emptyFloorsText(empty)
      if (nothing !== null) lines.push(nothing)
      const first = files[0]!
      // HND-1: a DXF names the project's profile when its layers and pens came from one.
      if (first.dxfProfile !== null) lines.push(dxfProfileLine(first.dxfProfile))
      const leftOutParts = files.flatMap((done) => done.leftOut)
      // VEW-102: what a GLB holds, read back from the file as it was written.
      const contents = glbAnswer(files.map((done) => ({ written: done.written, relative: project.relative(done.written) })), (written) => project.readBytes(written, GLB_READ_MAX_BYTES))
      for (const held of contents) lines.push(glbContentsLine(held))
      return {
        text: lines.join('\n'),
        data: {
          written: project.relative(first.written), format, leftOut: leftOutParts.length, leftOutParts, approximated: files.flatMap((done) => done.approximated),
          floors: files.flatMap((done) => done.floors), floorsLeftOut: each ? [] : first.floorsLeftOut,
          files: files.map((done) => ({ written: project.relative(done.written), floors: done.floors.map((held) => held.id) })),
          contents, sheets: files.flatMap((done) => done.sheets), note: files.map((done) => done.note).filter((note) => note !== undefined).join(' ') || null, dxfProfile: first.dxfProfile,
          materials: first.materials === null ? null : project.relative(first.materials), gridVersion: version,
          ...(opening === null ? {} : { state }),
          ...(first.redacted === undefined ? {} : { redacted: first.redacted }),
        },
      }
    } catch (error) {
      if (error instanceof PathRefused || error instanceof PlanRefused || error instanceof ExportWriteFailed || error instanceof DxfProfileRefused) throw new ToolRefusal(error.message, { cause: error })
      if (error instanceof UsageError) throw new ToolRefusal(asArguments(error.message))
      throw error
    }
  },
}

/**
 * VEW-83: grid_export format=csv|xlsx: the table `what` names, written into exports/ beside the
 * plan or to out, with the CSV text in the data.
 */
async function tableAnswer(context: ToolContext, args: Record<string, unknown>, format: TableFormat): Promise<Answer> {
  const what = args['what']
  if (!isTableWhat(what)) throw new ToolRefusal(`Pass what with format ${format}: the table to write, one of ${TABLE_WHATS.join(', ')}.`)
  const drawingOnly = ['scale', 'roofs', 'arcSegments', 'sun', 'doors', 'walls', 'walkable', 'origin', 'modelScale', 'colliders', 'side', 'cut', 'toward', 'profile', 'seats', 'redact'].filter((name) => args[name] !== undefined)
  if (drawingOnly.length > 0) throw new ToolRefusal(`${drawingOnly.join(' and ')} ${drawingOnly.length === 1 ? 'is' : 'are'} for drawings and models, not a ${format} table: leave ${drawingOnly.length === 1 ? 'it' : 'them'} out.`)
  const project = projectOf(context)
  const plan = args['plan'] as string
  const state = args['state'] as PlanState | 'both' | undefined
  try {
    const done = await writeTable(context, {
      plan, format, what,
      ...(args['floor'] === undefined ? {} : { floor: args['floor'] as string }),
      ...(args['units'] === undefined ? {} : { units: args['units'] as string }),
      ...(args['decimal'] === undefined ? {} : { decimal: args['decimal'] as string }),
      ...(state === undefined ? {} : { state }),
      ...(args['out'] === undefined ? {} : { out: args['out'] as string }),
    })
    const written = project.relative(done.written)
    const lines = [`Wrote ${quoted(written)} in the project folder: the ${what} table, ${done.table.rows.length} row${done.table.rows.length === 1 ? '' : 's'} under its header.`]
    if (done.note) lines.push(done.note)
    if (args['out'] === undefined) lines.push('A later export of this table replaces it: pass out to keep both.')
    return {
      text: lines.join('\n'),
      data: {
        written, format, leftOut: 0, leftOutParts: [], approximated: [], floors: [], floorsLeftOut: [],
        files: [{ written, floors: [] }], sheets: [], note: done.note ?? null, dxfProfile: null, materials: null, gridVersion: version,
        what, columns: [...done.table.header], rows: done.table.rows.length, separator: done.separator, csv: done.csv,
      },
    }
  } catch (error) {
    if (error instanceof PathRefused || error instanceof PlanRefused || error instanceof ExportWriteFailed) throw new ToolRefusal(error.message, { cause: error })
    throw error
  }
}

/** VEW-103: grid_export format=map: the robot map grid_map writes with its defaults, doors open or closed if asked. */
function mapAnswer(context: ToolContext, args: Record<string, unknown>): Answer {
  const others = ['what', 'units', 'decimal', 'scale', 'roofs', 'arcSegments', 'sun', 'walls', 'walkable', 'origin', 'modelScale', 'state', 'side', 'cut', 'toward', 'profile', 'seats', 'redact'].filter((name) => args[name] !== undefined)
  if (others.length > 0) throw new ToolRefusal(`${others.join(' and ')} ${others.length === 1 ? 'is' : 'are'} not for a map: leave ${others.length === 1 ? 'it' : 'them'} out, or use grid_map for a map's own choices.`)
  const doors = args['doors']
  if (doors !== undefined && doors !== 'open' && doors !== 'closed') throw new ToolRefusal(`doors ${quoted(String(doors))} is not for a map: give open or closed, or leave it out for each door's door state.`)
  try {
    const done = writeRobotMap(context, {
      plan: args['plan'] as string,
      ...(doors === undefined ? {} : { doors: doors as 'open' | 'closed' }),
      ...(args['floor'] === undefined ? {} : { floor: args['floor'] as string }),
      ...(args['out'] === undefined ? {} : { out: args['out'] as string }),
    })
    const project = done.project
    const written = project.relative(done.files[0]!.yaml)
    return {
      text: mapLines(done).join('\n'),
      data: {
        written, format: MAP_FORMAT, leftOut: 0, leftOutParts: [], approximated: [],
        floors: done.files.map((file) => ({ id: file.floor, elevation: file.elevation })), floorsLeftOut: [...done.floorsLeftOut],
        files: done.files.flatMap((file) => [{ written: project.relative(file.yaml), floors: [file.floor] }, { written: project.relative(file.image), floors: [file.floor] }]),
        sheets: [], note: done.note ?? null, dxfProfile: null, materials: null, gridVersion: version, map: mapData(done),
      },
    }
  } catch (error) {
    if (error instanceof PathRefused || error instanceof PlanRefused || error instanceof ExportWriteFailed) throw new ToolRefusal(error.message, { cause: error })
    throw error
  }
}

/**
 * SHT-29: grid_export with side or cut: that elevation or section as a dxf, pdf or svg, written
 * into exports/ beside the plan or to out, by `export/sideExport.ts`.
 */
async function sideAnswer(context: ToolContext, args: Record<string, unknown>): Promise<Answer> {
  const format = args['format'] as string
  const side = args['side'] as string | undefined
  const cut = args['cut'] as { from?: unknown; to?: unknown } | undefined
  if (side === undefined && cut === undefined) {
    if (args['toward'] !== undefined) throw new ToolRefusal('toward says which way a section looks: add cut, or leave toward out.')
    throw new ToolRefusal(`format ${format} writes an elevation or a section: pass side or cut. For the plan as a PDF, use grid_sheet.`)
  }
  const point = (name: 'from' | 'to'): [number, number] => {
    const p = cut?.[name]
    if (!Array.isArray(p) || p.length !== 2 || !p.every((v) => typeof v === 'number' && Number.isFinite(v))) throw new ToolRefusal(`cut.${name} takes a point as [x, y] in metres, for example [4.9, -2].`)
    return [p[0] as number, p[1] as number]
  }
  const section = cut === undefined ? undefined : (() => { const [a, b] = [point('from'), point('to')]; return `${a[0]},${a[1]}:${b[0]},${b[1]}` })()
  const others = ['floor', 'roofs', 'arcSegments', 'sun', 'doors', 'walls', 'walkable', 'origin', 'modelScale', 'colliders', 'state', 'what', 'units', 'decimal'].filter((name) => args[name] !== undefined)
  const project = projectOf(context)
  const plan = args['plan'] as string
  try {
    const checked = checkSideRequest({ format, side, section, toward: args['toward'] as string | undefined, scale: args['scale'] === undefined ? undefined : String(args['scale']), out: args['out'] as string | undefined }, others)
    const done = await sideIntoProject(project, plan, checked, readPlan(context, plan).loaded)
    const written = project.relative(done.written)
    const { made } = done
    const lines = [`Wrote ${quoted(written)} in the project folder.`, ...sideLines(made), ...(made.dxfProfile === null ? [] : [dxfProfileLine(made.dxfProfile)])]
    return {
      text: lines.join('\n'),
      data: {
        written, format, leftOut: 0, leftOutParts: [], approximated: [], floors: [], floorsLeftOut: [],
        files: [{ written, floors: [] }], sheets: made.sheet === null ? [] : [made.sheet], note: made.note ?? null, dxfProfile: made.dxfProfile, materials: null, gridVersion: version,
        drawing: made.drawing, scale: made.scale, paper: made.paper, assumed: [...made.assumed],
      },
    }
  } catch (error) {
    if (error instanceof PathRefused || error instanceof PlanRefused || error instanceof ExportWriteFailed || error instanceof DxfProfileRefused) throw new ToolRefusal(error.message, { cause: error })
    if (error instanceof UsageError) throw new ToolRefusal(asArguments(error.message.replace(/--section\b/g, 'cut').replace(/--(side|toward)\b/g, '$1')))
    throw error
  }
}

// ---------------------------------------------------------------------------------------------
// grid_sheet

export const SHEET_TOOL_NAME = 'grid_sheet'

/** The layout, checked as the command checks it, with the command's refusal in a tool's words. SHT-6: drawing takes words too. */
function sheetLayoutOf(layout: unknown, withWords: boolean): SheetKind {
  if (layout === 'drawing') return 'drawing'
  try {
    return checkSheetRequest({ layout: layout as string | undefined, sheet: withWords ? 'sheet' : undefined })
  } catch (error) {
    if (error instanceof UsageError) throw new ToolRefusal(asArguments(error.message))
    throw error
  }
}

/**
 * SHT-25: the sheet is made from the plan the call read (kept frozen by CMD-51), not read again,
 * and says how far it has got after each page when the client asked.
 */
function sheetMaking(context: ToolContext, loaded: LoadedPlan): SheetMaking {
  const progress = context.progress
  return {
    read: loaded,
    ...(progress === undefined ? {} : { onPage: (done: number, total: number) => progress(done, total, say(context.language ?? 'en', 'sheet.progress.page', { done, total })) }),
  }
}

/** SHT-6: the arguments only a drawing at a scale takes. */
const DRAWING_ARGS = ['scale', 'paper', 'floor', 'roomSizes', 'labels', 'split', 'view'] as const

/** SHT-38: a drawing's scale given as text: `1:48`, `48` or an imperial scale, `1/4"=1'-0"`. */
function sheetScaleText(text: string): number {
  const ratio = /^\s*(?:1:)?(\d{1,4})\s*$/.exec(text)
  if (ratio !== null) return Number(ratio[1])
  try {
    const scale = readImperialScale(text)
    if (scale !== null) return scale
  } catch (error) {
    if (error instanceof ScaleRefused) throw new ToolRefusal(`scale ${JSON.stringify(text)} is not taken: ${error.message}.`)
    throw error
  }
  throw new ToolRefusal('scale is N in 1:N, such as 100, or an imperial scale as text, such as 1/4"=1\'-0" or 1"=20\'.')
}

const sheetTool: GridTool = {
  name: SHEET_TOOL_NAME,
  title: 'Make a PDF sheet',
  hint: 'write-file',
  description:
    'Use this when the person wants the plan as a PDF to read, print or send. With no layout (or set construction, SHT-66) it makes the construction set, what a builder or a permit office reads: one vector PDF, black on white and true to scale, of numbered sheets under one title block (project, sheet title and number, scale, date, revision, status, drawn by, checked by): a cover with the drawing index and the symbols and abbreviations used, a plan of each floor with its dimensions and north, the four elevations, the sections, and the door and window and the room schedules. The plan\'s sheets settings (template iso, numbered A-01 on A3 in metres, or us, numbered A-101 on ANSI B in feet and inches; paper, scales, north, dimensions, schedules, status, drawnBy, checkedBy) win over <plan>.sheet.json\'s, and those over firm-standards.json\'s sheets, which may also list the sheets in the firm\'s order. The cover prints <plan>.sheet.json\'s idea, assumed, toDecide and notes; its sheets.list orders this plan\'s sheets over the firm\'s. '
    + 'Layout client is for the person the house is for (a cover with the 3D model and key figures, then a page per floor with its drawing and room areas; a brief with renders false keeps every 3D picture out), layout check for whoever checks the plan (every room\'s use, and what grid check finds on each floor). Both then have an elevations page (every side) and a sections page (A along the building, B across it, cut where Grid chooses and marked on every floor plan), all at one true scale on A3 with a scale bar and a title block; the check sheet says when the sections took something the plan does not state. '
    + 'The access layout (SHT-27) is the access sheet, for whoever reviews wheelchair and step-free access: what grid_measure what=access measures, printed: the person\'s own figures with their words from the brief, a page per floor drawing each way in and marked route, each room\'s turning circle, each door\'s clear width and sill and each step, with the floor\'s doors in a table, then the corridors and turning spaces, the ways in with their steps, and what Grid did not look at; a number short of the person\'s figure says so. It says no room or way is accessible. '
    + 'The works layout (SHT-32) is the works sheet of a plan with phases, a builder\'s pack in one call (never piece it together from grid_view pictures): the floor area before, after and gained, then for each floor its existing plan, its demolition plan and its proposed plan at one scale, each with its key and the floor\'s walls, doors, windows and rooms to be demolished or new; the elevations before and after; the quantities of the work in three lists (demolish, make good, new); the rooms before and after, the doors and windows of the work, and notes. It draws in the colours of the place: on a plan built in Spain, or in Spanish with no country, demolition yellow and new work red; else black and grey. A plan with no phases is refused. '
    + 'The words of a client sheet (name, headline, intro, a few paragraphs per floor, and pages, the order of the pages by name: site, cover, floors, elevations, sections, areas) are yours to write: pass them as sheet, or Grid reads <plan>.sheet.json beside the plan. The name is the one the person gave the building, else the plan\'s; never a name from an example. A drawing reads the same words: name is the project in its title block, and drawing is its title there (Grid\'s own, such as "Ground floor plan", when left out). Its title block also prints client, architect, number (the drawing number), revision with revisionDate (YYYY-MM-DD) and phase when given, labelled in the sheet\'s language, with its dates in the form of the plan\'s site country; the elevations and sections pages of a client sheet print them too. Grid draws only what the plan holds: no furniture or landscape. No sheet says what drew it. '
    + 'It writes the PDF into the exports folder beside the plan, replacing an earlier sheet of the same name and layout, and answers with the path and what is on each page. It never changes the plan. '
    + `${ROOM_NAMES_TRAVEL} `
    + 'Layout drawing (SHT-6, SHT-20) is the building to print and measure: every floor, one page each (or the one floor asked for), all drawn at one true scale (scale, N in 1:N, or an imperial scale such as 1/4"=1\'-0") on one paper (A4 to A0, Letter, Legal, Tabloid or ARCH A to E), in black on white with walls joined, dimensions along the walls and room sizes, each page with a scale bar, a caption, north and a title block; it writes one vector PDF, an SVG and a PNG of each page, and returns the PNGs to look at. Left out, the scale is the largest of 1:100, 1:200 and 1:500 every floor fits and the paper the smallest; a plan in feet and inches gets US paper, an imperial scale and a scale bar in feet; a floor too large for the paper asked for is refused naming it, with a paper and a scale that fit and the pages split would take. With split true, a long floor is cut over pages at the scale, each part saying which it is, with a dashed line where the next continues. '
    + 'Layout options (CMD-72) prints up to 4 plans of one brief side by side on one A3 page at one scale, to choose between: each option\'s floors (floors alike drawn once, as a typical floor with how many), the brief\'s lines met and missed, the person\'s own figures as measured, and a title block with the site\'s name and address. The options are the files in options, else the option files grid_write_rooms options= wrote beside the plan. '
    + 'A construction set, client or check sheet comes back with a small picture of each page, in order, to look at before you hand it over. Do not use for a single picture (grid_view) or a file for another program (grid_export).',
  args: {
    plan: { type: 'string', maxLength: PATH_MAX, required: true, description: 'The plan file, as a path inside the project folder.', examples: ['plan.json'] },
    layout: { type: 'string', enum: ['client', 'check', 'access', 'works', 'drawing', 'options'], description: 'client, check, access for the access measurements drawn and tabled, works for the building work before and after, drawing for one floor at a true scale, or options for up to 4 options of one brief side by side. Left out: the construction set.', examples: ['client', 'check', 'access', 'works', 'drawing', 'options'] },
    // SHT-66: the construction set, the default with no layout.
    set: {
      type: 'string', enum: [...SHEET_SETS],
      description: 'construction: the construction set, as when layout is left out. Not with layout.',
      examples: ['construction'],
    },
    // CMD-72: the options printed side by side.
    options: { type: 'array', items: { maxLength: PATH_MAX }, minItems: 1, maxItems: 4, description: 'Options only: the plan files to print side by side, in order (A, B, ...). The option files beside the plan (<plan>-option-a.json and on) when left out.', examples: [['plan-option-a.json', 'plan-option-b.json']] },
    sheet: {
      type: 'object',
      description: 'Client and drawing (a construction set, check, access or works sheet takes none: a set reads <plan>.sheet.json and the plan\'s sheets): the words, as the sheet file holds them. A drawing uses name as the project and drawing as its title in the title block. <plan>.sheet.json beside the plan is read when left out.',
      examples: [{ version: '1', name: 'Example House', drawing: 'Ground floor, as built', headline: 'A private retreat for one', intro: ['A two-storey home for work and rest.'], floors: { ground: ['The study sits beside the entry.'] } }],
      schema: sheetWordsJsonSchema(),
      // The shape and limits here; the plan's floor ids in run(), where the plan is known.
      read: (value, earlier) => {
        if (earlier['layout'] === 'options') throw new ToolRefusal('sheet is for client and drawing, not options: leave it out.')
        // A check sheet takes no words: that refusal comes before any about the words.
        sheetLayoutOf(earlier['layout'], true)
        const problem = sheetWordsProblem(value, null)
        if (problem !== null) throw new ToolRefusal(`The sheet words: ${problem}.`)
        return value
      },
    },
    scale: { type: 'number', description: 'Drawing only: N in 1:N, a whole number, such as 50, 100 or 200, or an imperial scale as text, such as 1/4"=1\'-0" (1:48), 1/8"=1\'-0" (1:96) or 1"=20\' (1:240). The largest of 100, 200 and 500 the floor fits when left out; for a plan in feet and inches, of 1/4", 1/8" and 1/16" to the foot and 1"=40\'.', examples: [100, 50, 48], minimum: 1, maximum: SCALE_MAX, text: sheetScaleText },
    paper: { type: 'string', enum: EVERY_PAPER, description: 'Drawing only: the paper, turned the way the floor fits: A4 to A0, or Letter, Legal, Tabloid and ARCH A to ARCH E. The smallest that fits when left out, of A4 to A0, or for a plan in feet and inches (or an imperial scale) of Letter, Tabloid and ARCH C to ARCH E.', examples: ['A4', 'A3', 'ARCH D'] },
    floor: { ...FLOOR_ARG, description: 'Drawing only: the one floor to draw, as one page: the floor as large as the paper allows at the scale, with your words for it (sheet floors) and its key in the foot. Every floor, one page each at one scale and paper, when left out.' },
    // VEW-122: a floor view saved beside the plan.
    view: { type: 'string', maxLength: NAME_MAX, description: 'Drawing only: a floor view saved with grid_save_view floor=, by name: its floor, only its annotations, turned as saved. Not with floor.', examples: ['Stair A'] },
    split: { type: 'boolean', description: 'Drawing only: true to cut a floor too large for the paper at the scale over pages at that scale (A0 when no paper is given). false when left out: such a floor is refused with what fits.', examples: [true] },
    roomSizes: { type: 'boolean', description: 'Drawing only: each room\'s width and depth along its walls. true when left out.', examples: [true, false] },
    // SHT-64: the record beside the plan, on pages of its own.
    include: { type: 'array', items: { enum: REVIEW_PARTS }, minItems: 1, maxItems: REVIEW_PARTS.length, description: 'Pages of the record beside the plan. Client, check, access or works only: revisions, a revision block from the start markers; brief, its lines met or missed; seen, the notes set aside as seen, with who and why.', examples: [['seen']] },
    labels: { type: 'string', enum: [...LABELLED], description: 'Drawing only: which rooms get a label: every room, each unit once, or none.', examples: ['units'] },
    date: { type: 'string', maxLength: 40, description: 'The date on the sheet: 2026-01-31 or a time such as 2026-01-31T09:00:00Z. SOURCE_DATE_EPOCH when left out, else today. The same date gives the same bytes.', examples: ['2026-01-31'] },
    language: LANGUAGE_ARG,
  },
  outputSchema: objectSchema({
    written: STRING, layout: STRING, pages: { type: 'array', items: objectSchema({ kind: STRING, title: NULLABLE_STRING, floor: STRING, number: STRING, part: { type: 'number' }, parts: { type: 'number' } }, ['kind', 'title']) }, leftOut: { type: 'number' }, note: { type: ['string', 'null'] },
    // SHT-6: a drawing's other files, its scale and its paper; null for a client or check sheet.
    // SHT-20: svg and png are the first page's; svgs and pngs every page's, in order.
    svg: NULLABLE_STRING, png: NULLABLE_STRING, scale: { type: ['number', 'null'] }, paper: NULLABLE_STRING,
    svgs: { type: ['array', 'null'], items: STRING }, pngs: { type: ['array', 'null'], items: STRING },
    // CMD-72: what an options sheet printed for each option; null otherwise.
    options: { type: ['array', 'null'], items: objectSchema({ label: STRING, file: STRING, drawn: listSchema(objectSchema({ floor: STRING, title: STRING, count: NUMBER })), met: NUMBER, missed: NUMBER, notPrinted: NUMBER }) },
  }),
  async run(args, context) {
    // Already read: layout is one of the four, and words with a check or access sheet were refused there.
    // SHT-66: no layout is the construction set.
    if (args['set'] !== undefined && args['layout'] !== undefined) throw new ToolRefusal(`set ${String(args['set'])} makes the construction set and layout ${String(args['layout'])} another sheet: give one of them.`)
    const layout = (args['layout'] as SheetKind | 'options' | undefined) ?? 'construction'
    const given = args['sheet'] as Record<string, unknown> | undefined
    const drawingAsked = DRAWING_ARGS.filter((name) => args[name] !== undefined)
    if (layout !== 'drawing' && drawingAsked.length > 0) {
      throw new ToolRefusal(`${drawingAsked.join(' and ')} ${drawingAsked.length === 1 ? 'is' : 'are'} for layout drawing, not ${layout}: leave ${drawingAsked.length === 1 ? 'it' : 'them'} out.`)
    }
    if (args['scale'] !== undefined && !Number.isInteger(args['scale'])) throw new ToolRefusal('scale is N in 1:N, a whole number, such as 100.')
    if (args['options'] !== undefined && layout !== 'options') throw new ToolRefusal(`options is for layout options, not ${layout}: leave it out.`)
    if (args['include'] !== undefined && (layout === 'drawing' || layout === 'options' || layout === 'construction')) throw new ToolRefusal(`include is for layout client, check, access or works, not ${layout}: leave it out.`)
    try {
      if (layout === 'options') return await optionsSheetAnswer(args, context)
      const { project, file, loaded } = readPlan(context, args['plan'])
      if (layout === 'drawing') {
        const words = given !== undefined ? parseSheetWordsChecked(given, planFloors(loaded.plan).map((floor) => floor.id)) : readSheetWords(project, file, loaded, undefined)
        const asked = {
          ...(args['scale'] === undefined ? {} : { scale: args['scale'] as number }),
          ...(args['paper'] === undefined ? {} : { paper: args['paper'] as (typeof EVERY_PAPER)[number] }),
          ...(args['floor'] === undefined ? {} : { floor: floorArg(loaded.plan, args['floor']) }),
          ...(args['roomSizes'] === undefined ? {} : { roomSizes: args['roomSizes'] as boolean }),
          ...(args['labels'] === undefined ? {} : { labels: args['labels'] as LabelledAs }),
          ...(args['split'] === true ? { split: true } : {}),
          ...(args['view'] === undefined ? {} : { viewName: args['view'] as string }),
        }
        if (args['view'] !== undefined && args['floor'] !== undefined) throw new ToolRefusal('view prints a floor view, which names its own floor: leave floor or view out.')
        const done = await drawingIntoProject(project, file, asked, words, askedLanguage(args['language']), args['date'] as string | undefined, sheetMaking(context, loaded))
        const written = { pdf: project.relative(done.written.pdf), svgs: done.written.svgs.map((file) => project.relative(file)), pngs: done.written.pngs.map((file) => project.relative(file)) }
        const files = [written.pdf, ...written.svgs.flatMap((svg, i) => [svg, written.pngs[i]!])].map(quoted)
        const several = files.length > 3
        const lines = [drawingLine(done.set), `Wrote ${files.slice(0, -1).join(', ')} and ${files.at(-1)} in the project folder. Print the PDF at 100%, not fitted to the page, to keep the scale. Look at ${several ? 'the pictures' : 'the picture'} before you describe ${several ? 'them' : 'it'}.`]
        if (done.note) lines.push(done.note)
        const leftOut = done.loaded.broken.size
        if (leftOut > 0) lines.push(leftOutLine(leftOut))
        const pages = done.set.sheets.map((sheet) => ({ kind: 'drawing', title: sheet.words.drawing, floor: sheet.floor, ...(sheet.part === null ? {} : { part: sheet.part.index, parts: sheet.part.count }) }))
        const [image, ...images] = done.pngs.map((data) => ({ data, mimeType: 'image/png' as const }))
        return {
          text: lines.join('\n'),
          data: { written: written.pdf, layout, pages, leftOut, note: done.note ?? null, svg: written.svgs[0]!, png: written.pngs[0]!, scale: done.set.scale, paper: done.set.paper, svgs: written.svgs, pngs: written.pngs, options: null },
          image: image!,
          ...(images.length > 0 ? { images } : {}),
        }
      }
      const words = layout === 'check' || layout === 'construction'
        ? null
        : given !== undefined
          ? parseSheetWordsChecked(given, planFloors(loaded.plan).map((floor) => floor.id))
          : readSheetWords(project, file, loaded, undefined)
      const include = { include: (args['include'] as readonly ReviewPart[] | undefined) ?? [] }
      const done = await sheetIntoProject(project, file, layout, words, askedLanguage(args['language']), args['date'] as string | undefined, true, { ...sheetMaking(context, loaded), ...include })
      const written = project.relative(done.written)
      const lines = [`Wrote ${quoted(written)} in the project folder: ${done.pages.length} pages.`]
      if (layout === 'construction') lines.push('Print the PDF at 100%, not fitted to the page, to keep the scales.')
      if (done.note) lines.push(done.note)
      const leftOut = done.loaded.broken.size
      if (leftOut > 0) lines.push(leftOutLine(leftOut))
      // VEW-62: each page as a small picture, in page order, to look at before the sheet goes on.
      const images = (done.previews ?? []).map((data) => ({ data, mimeType: 'image/png' as const }))
      if (images.length > 0) lines.push(`The ${images.length === 1 ? 'picture is' : `${images.length} pictures are`} the page${images.length === 1 ? '' : 's'}, in order, drawn small: look at ${images.length === 1 ? 'it' : 'them'} before you hand the sheet on.`)
      return { text: lines.join('\n'), data: { written, layout, pages: done.pages, leftOut, note: done.note ?? null, svg: null, png: null, scale: null, paper: null, svgs: null, pngs: null, options: null }, ...(images.length === 0 ? {} : { images }) }
    } catch (error) {
      if (error instanceof SheetWordsRefused) throw new ToolRefusal(`The sheet words: ${error.message}.`)
      if (error instanceof ExportWriteFailed) throw new ToolRefusal(error.message)
      // SHT-20: a drawing's refusal offers the command's --split, the tool's split true.
      if (layout === 'drawing' && error instanceof PlanRefused) throw new ToolRefusal(error.message.replace('--split prints', 'split true prints'), { cause: error })
      throw asRefusal(error)
    }
  },
}

// ---------------------------------------------------------------------------------------------
// The changes to the plan

export const OUT_ARG = {
  type: 'string' as const,
  maxLength: PATH_MAX,
  description: 'Write the changed plan to this file, inside the project folder, ending in .json, and leave plan as it is. The plan itself is replaced when left out.',
  examples: ['option-b2.json', 'plan.json'],
}

/**
 * WRT-73 (C16): the phase rules, in the words the tools that write and edit a plan carry. A plan
 * with phases is read in two states, before the work and after it; an edit of it is the work.
 */
export const PHASE_RULES =
  'Phases: parts may state existing, demolished or new. In a plan that states a phase an edit is building work: what it adds is new and what it takes out of what stands is kept, to be demolished; a plan that states none is read as it is. grid_start_works marks a plan as it stands existing, grid_set_phase marks parts by id or room, grid_phase_from writes one plan from a before and an after. To fix the survey itself ("the hall is on the right, actually") pass correction, so the change is not work.'

/** WRT-73: on an edit of a plan with phases, true makes the change a correction of the survey, not building work. */
export const CORRECTION_ARG = {
  type: 'boolean' as const,
  description: 'true when the change fixes the survey rather than making building work: a plan with phases keeps every part\'s phase and the change is made in place, as on a plan with none. false (left out) makes the change the work.',
  examples: [true],
}

const EDIT_FIELDS = {
  written: STRING,
  changed: listSchema(STRING),
  verdict: STRING,
  // CNT-45: and the notes on fixtures and furniture among them.
  drawingProblems: objectSchema({ before: { type: 'number' }, after: { type: 'number' }, items: objectSchema({ before: { type: 'number' }, after: { type: 'number' } }) }, ['before', 'after']),
  // MSG-1: the result record's one count, before and after, as grid_check gives it.
  toLookAt: objectSchema({ before: { type: 'number' }, after: { type: 'number' } }),
  // MSG-14: each door or doorless opening that joins other rooms after the change, in words.
  doors: listSchema(STRING),
  // WRT-3: what the request left open and Grid chose, and what the change could not keep.
  guessed: listSchema(STRING),
  couldNotKeep: listSchema(STRING),
  // BRF-1: each line of the brief beside the plan, met or missed after the change.
  brief: BRIEF_OUTPUT,
  // HND-11: each length taped on site against the plan as it now is; empty when it keeps none.
  taped: TAPED_OUTPUT,
  // WRT-59: the notes this change caused (the plot boundary's first), and what the reader left out of the plan.
  caused: { type: 'array', items: objectSchema({ code: STRING, message: STRING }) },
  leftOut: listSchema(STRING),
  // MSG-29: each note set aside as seen that the change made new again; empty when none did.
  seenNew: SEEN_NEW_OUTPUT,
  // ARE-84: each room or home the change left reached only through a bedroom, a bathroom or a toilet, in words.
  homesCaused: listSchema(STRING),
}
// ARE-84: homesCaused is the one field an answer may leave out.
export const EDIT_OUTPUT = objectSchema(EDIT_FIELDS, Object.keys(EDIT_FIELDS).filter((key) => key !== 'homesCaused'))

/** WRT-59: the rooms a change renames, as [old name, new name]. */
function renamesIn(plan: FloorPlan, patch: Patch): [string, string][] {
  const out: [string, string][] = []
  for (const [id, change] of patch.rooms) {
    const room = plan.rooms.find((r) => r.id === id)
    if (room !== undefined && typeof change.name === 'string' && change.name !== room.name) out.push([room.name, change.name])
  }
  return out
}

/** The parts new or demolished in a plan: the building work it holds. */
function workIn(plan: FloorPlan): number {
  const { new: made, demolished } = phaseCounts(plan)
  return made.walls + made.openings + made.rooms + made.items + made.columns + demolished.walls + demolished.openings + demolished.rooms + demolished.items + demolished.columns
}

/**
 * CMD-64: the guess a change made the first building work in a plan with phases, when its tool
 * takes `correction` and none was passed: before the change no part was new or demolished, after
 * it one is. A survey fixed after `grid_start_works` is told how to make the fix a correction.
 */
function firstWork(loaded: LoadedPlan, after: FloorPlan, args: Record<string, unknown>, how: ChangeWriting): string[] {
  if (how.correctable !== true || args['correction'] === true || loaded.base !== undefined) return []
  if (!planHasPhases(loaded.plan) || workIn(loaded.plan) > 0 || workIn(after) === 0) return []
  return [say('en', 'edit.phases.firstWork', {})]
}

/**
 * Applies a patch to the plan file, or refuses it with nothing written. CMD-41: it holds the plan's
 * lock from reading the plan to writing it back, so no other change, in this process or another,
 * comes between; `grid edit` gets it here too, the server already holds it (`revisions.ts`).
 */
/** CMD-64: how a change is written: `correctable` when its tool takes `correction`. */
export interface ChangeWriting {
  readonly correctable?: boolean
}

export function writeChange(context: ToolContext, args: Record<string, unknown>, make: (survey: Survey, problemsOf: ProblemsOf, stated: FloorPlan) => Patch, how: ChangeWriting = {}): { text: string; data: Record<string, unknown> } {
  const project = projectOf(context)
  try {
    return withPlanLock(project, planFileOf(project, args['plan']), () => writeChangeHeld(context, args, make, how))
  } catch (error) {
    if (error instanceof PlanBusy) throw new ToolRefusal(error.message, { cause: error })
    throw error
  }
}

/** CMD-64: a change written by a tool that takes `correction` (WRT-73). */
export const writeCorrectable = (context: ToolContext, args: Record<string, unknown>, make: (survey: Survey, problemsOf: ProblemsOf, stated: FloorPlan) => Patch): { text: string; data: Record<string, unknown> } =>
  writeChange(context, args, make, { correctable: true })

function writeChangeHeld(context: ToolContext, args: Record<string, unknown>, make: (survey: Survey, problemsOf: ProblemsOf, stated: FloorPlan) => Patch, how: ChangeWriting): { text: string; data: Record<string, unknown> } {
  const { project, file, loaded } = readPlan(context, args['plan'], { whole: true, leftOutKept: true })
  const out = (args['out'] as string | undefined) ?? file
  // WRT-100: dry_run works the change out and measures it, and writes nothing.
  const dry = args['dry_run'] === true
  if (!out.toLowerCase().endsWith('.json')) throw new ToolRefusal('out must name a .json file.')
  // CMD-45: out is never one of Grid's own files, nor a file there already that holds no plan.
  try {
    refusePlanTarget(project, out)
  } catch (error) {
    if (error instanceof PlanRefused || error instanceof PathRefused) throw new ToolRefusal(error.message, { cause: error })
    throw error
  }
  const before = surveyPlan(loaded.plan)
  // A plan written rooms first keeps its derived boundaries derived through Grid's own edits (WRT-2).
  const planAfter = (patch: Patch): FloorPlan => keptDerived(loaded.plan.rooms, readingAfter(loaded.plan, patch) as unknown as Record<string, unknown>) as unknown as FloorPlan
  // WRT-73: a correction fixes the survey itself, so the change is not the work and every phase stays as it was.
  const asWork = (patch: Patch): Patch => (args['correction'] === true ? patch : phasedPatch(loaded.plan, patch))
  const problemsOf: ProblemsOf = (patch) => newProblems(loaded.plan, planAfter(asWork(patch)))
  let patch: Patch
  try {
    patch = make(before, problemsOf, loaded.plan)
  } catch (error) {
    if (error instanceof EditRefused) throw new ToolRefusal(`${error.message} Nothing was written.`, { cause: error })
    throw error
  }
  // LVL-37: the change is made on every copy of what it changes, on typical floors and unit types.
  patch = carriedPatch(loaded.plan, patch).patch
  // WRT-59: one rule for a plan the reader leaves parts of out: the change goes on and the answer says
  // what was left out, the file keeping every part as written. A change of the whole plan would leave
  // those parts where they were, so it is refused, naming them.
  const unread = (loaded.faults ?? []).map((fault) => faultText(fault))
  if (patch.whole === true && unread.length > 0) {
    throw new ToolRefusal(`The plan has ${unread.length === 1 ? 'a part' : `${unread.length} parts`} Grid would leave out or read otherwise (${listed(unread, 3)}), and a change of the whole plan would leave ${unread.length === 1 ? 'it' : 'them'} where ${unread.length === 1 ? 'it is' : 'they are'}. grid check names each; correct ${unread.length === 1 ? 'it' : 'them'} first. Nothing was written.`)
  }
  // CNT-10: a fit-out's base is read-only; in a plan with phases, the change is the work.
  // CMD-85: but for its walls, openings and rooms, which a change makes the fit-out's own work on
  // them (a correction still changes only the fit-out, and a change of the whole plan would move the
  // whole shell, so neither may reach them).
  const onBase = loaded.base === undefined ? [] : baseReached(patch, loaded.base)
  if (loaded.base !== undefined) {
    const readOnly = args['correction'] === true || patch.whole === true
    const shell = readOnly ? loaded.base : { ...loaded.base, walls: new Set<string>(), openings: new Set<string>() }
    const touched = [...baseTouched(patch, shell), ...(readOnly ? onBase : [])]
    if (touched.length > 0) throw new ToolRefusal(baseRefusal([...new Set(touched)], loaded.base.file))
  }
  patch = onBase.length > 0 ? fitOutReading(loaded.plan, patch) : asWork(patch)
  // CNT-45: an item standing against a wall the change moves moves with it.
  patch = followWalls(loaded.plan, patch, planAfter)
  // CMD-85: what the fit-out's file takes for it: the base parts it reached, restated as its own.
  let toFile = patch
  if (onBase.length > 0) {
    try {
      toFile = fitOutFile(loaded.plan, loaded.base!, patch)
    } catch (error) {
      if (error instanceof EditRefused) throw new ToolRefusal(error.message, { cause: error })
      throw error
    }
  }
  // MSG-38: the plan after the change is the change's own new object, never the plan as read; frozen,
  // its validation, index, floor slices and survey are worked out once for every part of the answer.
  const after = deepFreeze(planAfter(patch))
  const fresh = newProblems(loaded.plan, after)
  if (fresh.length > 0) throw new ToolRefusal(`That change would break the drawing, so nothing was written: ${problemsText(fresh)}`)
  // MSG-29: the seen marks beside the plan, against the plan as it is, when the change replaces it.
  const marked = !dry && project.resolve(out) === project.resolve(file) ? seenMarksBefore(project, file) : null
  let raw: Record<string, unknown>
  try {
    // WRT-7: a file in another unit is written back in metres, the only unit Grid writes.
    raw = planInMetres(JSON.parse(project.readText(file).text) as Record<string, unknown>).raw
  } catch (error) {
    if (error instanceof PathRefused) throw new ToolRefusal(error.message, { cause: error })
    throw new ToolRefusal(`${file} could not be read again to write the change; nothing was written.`)
  }
  let written: string
  let next: unknown
  try {
    // WRT-23: the rooms keep the numbers they had when the change would move them.
    next = keepRoomNumbers(loaded.plan, keptDerived(loaded.plan.rooms, applyPatch(raw, toFile)))
    written = dry ? '' : project.relative(project.writeFile(out, `${JSON.stringify(next, null, 2)}\n`))
  } catch (error) {
    if (error instanceof PathRefused) throw new ToolRefusal(error.message, { cause: error })
    throw new ToolRefusal(`Can't write ${quoted(out)}: ${String((error as Error).message).replace(/\s+/g, ' ')}`)
  }
  // MSG-37: the verdict in the plan's display units, as the edit's own lines are.
  // CMD-66: then what it did to the outside outline, brief or none.
  const display = displayFor(undefined, undefined, loaded.plan)
  const compared = comparePlans(before, surveyPlan(after), ['the plan before', 'the plan now'], { inPlace: patch.whole !== true, display }).verdict
  const verdict = withOutside(compared, loaded.plan, after, { whole: patch.whole === true, display })
  // A door that joined a room now part of another (a merge) joins the same space: not a change.
  const become = patch.roomsBecome ?? new Map<string, string>()
  const key = (sides: readonly object[]): string => sides.map((side) => ('room' in side ? `r${become.get((side as { room: string }).room) ?? (side as { room: string }).room}` : JSON.stringify(side))).sort().join('|')
  // WRT-15: in a plan with phases, the doors of the building after the work, before and after the change.
  const doors = doorsThatChangedRooms(planInState(loaded.plan, 'after'), planInState(after, 'after'))
    .filter((change) => become.size === 0 || key(change.before) !== key(change.after))
    .map((change) => `${change.message}.`)
  // CNT-45: the notes on fixtures and furniture are counted on their own too, so an item left behind is seen.
  const issuesBefore = validatePlan(loaded.plan).issues
  const issuesAfter = validatePlan(after).issues
  const itemNotes = { before: issuesBefore.filter((issue) => issue.entity === 'item').length, after: issuesAfter.filter((issue) => issue.entity === 'item').length }
  const drawingProblems = { before: issuesBefore.length, after: issuesAfter.length, items: itemNotes }
  // The files as written, before and after (MSG-4): a field Grid does not read is kept by the change, and counted.
  // CNT-10: a fit-out's files are read with its base, as the command reads them.
  const withBase = loaded.base === undefined ? {} : { base: loaded.base.plan }
  const seenBefore = inspectPlan(raw, withBase)
  const seenAfter = inspectPlan(next, withBase)
  const toLookAt = { before: seenBefore.count, after: seenAfter.count }
  // WRT-59: the notes this change caused lead the answer, the plot boundary's first.
  const newNotes = newLines(seenBefore, seenAfter)
  const caused = causedText(newNotes)
  // ARE-84: a room or a home the change left reached only through a bedroom or a bathroom, as a split can.
  const throughKey = (question: HomeQuestion): string => `${question.home ?? ''}|${question.room ?? ''}|${question.through.join(',')}`
  const throughBefore = new Set(throughQuestions(before).map(throughKey))
  const homesCaused = throughQuestions(surveyPlan(after)).filter((question) => !throughBefore.has(throughKey(question))).map((question) => question.text)
  const guessed = [...(patch.guessed ?? []), ...firstWork(loaded, after, args, how)]
  const couldNotKeep = [...(patch.notKept ?? [])]
  // WRT-73: edits are worked out on the building after the work, so a correction does not reach what stands only before it.
  if (args['correction'] === true && patch.whole !== true && phaseCounts(loaded.plan).demolished.walls > 0) {
    couldNotKeep.push('A correction changes the plan as it stands after the work, so what is only to be demolished is left as it was: check it against the correction.')
  }
  // BRF-1: the brief beside the plan the change read, against the plan as it now is.
  // WRT-59: a room renamed is renamed in the brief's wishes too, so they do not read as missed.
  const renamed = renamesIn(loaded.plan, patch)
  const briefRenamed = dry || renamed.length === 0 ? null : renameInBrief(project, file, renamed, after)
  // CMD-91: the brief's lines this change moved; the rest are counted in one line.
  const brief = briefAnswer(project, file, after, loaded.plan)
  // HND-11 (lab WR-14): the taped lengths against the plan as it now is.
  const taped = tapedRows(after)
  // WRT-58: a use word read as another use (`gym` as `sport`) is said, so the person sees what it became.
  const seenNew = seenMadeNew(marked, project, file)
  const usesSaid = usesRead(args).map((read) => english(sentence('edit.use.read', { word: nameOf(read.word), use: read.use })))
  // CMD-30: a name the change brought in that reads as an instruction or holds a person's name, said gently.
  const namesSaid = nameNotes(next as Record<string, unknown>, raw, occupancyFileOf(dry ? out : written)).map((note) => english(note))
  const text = [
    ...(caused === null ? [] : [caused]),
    ...homesCaused.map((question) => say('en', 'edit.homes.through', { question })),
    ...toFile.said,
    ...usesSaid,
    ...(unread.length === 0 ? [] : [`Left out of the reading, and kept in the file as written: ${listed(unread, 3)}. grid check names each.`]),
    ...(briefRenamed === null || briefRenamed.line === null ? [] : [briefRenamed.line]),
    ...namesSaid,
    ...guessed.map((line) => `Guessed: ${line}`),
    ...couldNotKeep.map((line) => `Could not keep: ${line}`),
    verdict,
    ...doors,
    `To look at: ${toLookAt.before} → ${toLookAt.after}, of them problems in the drawing ${drawingProblems.before} → ${drawingProblems.after}${itemNotes.before + itemNotes.after === 0 ? '' : `, on fixtures and furniture ${itemNotes.before} → ${itemNotes.after}`}. grid_check lists them.`,
    ...seenNewLines(seenNew),
    ...brief.text,
    ...tapedTable(taped, { max: TAPED_ROWS_IN_AN_EDIT }),
    dry ? 'Dry run: nothing was written. Call again without dry_run to make the change.' : `Wrote ${quoted(written)}.`,
  ].join('\n')
  return { text, data: { written, changed: [...toFile.said], verdict, drawingProblems, toLookAt, doors, guessed, couldNotKeep, caused: newNotes.map((line) => ({ code: line.code, message: line.message })), leftOut: unread, homesCaused, brief: brief.data, taped, seenNew: seenNewData(seenNew), ...(dry ? { dryRun: true } : {}), ...(patch.extra ?? {}) } }
}

const changeOpeningTool: GridTool = {
  name: 'grid_change_opening',
  title: 'Change or remove a door or window',
  hint: 'change-plan',
  description:
    'Use this when the person asks to make a door or window wider or narrower, change which room a door opens into or which side it is hinged on, make it a sliding, double, folding, pocket, roller or garage door (or a fixed, sliding or high-level window), raise or lower a sill, turn a window into a door, or take a door or window out: "bathroom door to 90 cm, opening outwards", "hinged on the left as seen from the bedroom", "make the dock door a roller door", "block the kitchen door", "a 4 m opening to the garden". '
    + 'It changes one opening in place, or (CMD-91) every opening named in openings or picked as grid_find picks them (floor, where: "name contains gate"), each the same way in one change ("every gate door 1.2 m and double"), and answers with what changed and the area verdict. A width that does not fit is refused with the free stretches of the wall, and nothing is written. '
    + 'To move it to another wall, pass room and side ("the bathroom door to its north wall"); to place it, from and distance, as rooms text does ("0.25 from west"): from a side of room, or without room from an end of its wall. Given from, it keeps that distance when walls move later (its anchor). '
    + 'A door on a hillside: onto_ground gives the level of the ground it opens onto ("the street door on the top floor opens onto the street at 5.6 m"), and front: true names it the front door, where the walk, the access routes and the way-out check start, on any floor. '
    + 'Do not use to move a wall (grid_move_room_side). Grid has no roof windows. In a plan with phases the change is building work; pass correction to fix the survey instead (grid_start_works and grid_set_phase set phases). It replaces the plan file unless out is given. Lengths are metres, or text with their unit (12\'6", 360 cm).',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    opening: { type: 'string', id: true, description: 'The id of the door, window or opening to change (grid_describe with for=agent lists them). Or name several in openings, or pick them with floor and where.', examples: ['door-bath', 'win-kitchen'] },
    openings: { type: 'array', description: 'Several doors, windows or openings, by id, each given the same change in one call. With floor or where, only those of them that are picked.', examples: [['gate-1', 'gate-2', 'gate-3']], items: { id: true }, minItems: 1, maxItems: 500 },
    floor: { ...FLOOR_ARG, description: 'Pick the doors, windows and openings on this floor: an id, a name or a level.' },
    where: WHERE_ARG,
    width: { type: 'number', length: true, description: 'The new width of the hole in the wall, in metres. As wide as its wall allows.', examples: [0.9, 4], minimum: 0.3, maximum: limit('openingWidest') },
    keep: { type: 'string', enum: KEEPS, description: 'Which point stays put when the width changes: start (the end nearer the wall\'s start), centre or end. centre when left out.', examples: ['centre', 'start'] },
    height: { type: 'number', length: true, description: 'The new height of the opening, in metres.', examples: [2.1, 1.2], minimum: 0.2, maximum: 10 },
    sill: { type: 'number', length: true, description: 'The new height of its lower edge above the floor, in metres: a window\'s sill, or a door\'s threshold (0 takes the step away).', examples: [0.9, 0.6, 0], minimum: 0, maximum: 5 },
    type: { type: 'string', enum: ['door', 'window', 'opening'], description: 'Make it a door, a window or a doorless opening.', examples: ['door', 'opening'] },
    opens_into: { type: 'string', id: true, description: 'Doors: the room id it opens into, or "outside".', examples: ['hall', 'outside'] },
    hinge: { type: 'string', enum: ['start', 'end'], description: 'Doors: the end of the opening it hangs from, start being nearer the wall\'s start. For a sliding, pocket or folding door, the end it opens toward. hinged says the same in the person\'s terms.', examples: ['start', 'end'] },
    hinged: { type: 'string', enum: ['left', 'right'], description: 'Doors: the side it is hinged on as seen from a room, standing in it and facing the door: from seen_from, else the room it opens into.', examples: ['left', 'right'] },
    seen_from: { type: 'string', id: true, description: 'Doors, with hinged: the room id it is seen from, or "outside". The room it opens into when left out.', examples: ['bedroom', 'hall'] },
    kind: { type: 'string', enum: [...OPENING_KINDS], description: 'Its kind. A door: single (one swinging leaf, what a door with no kind is), double, sliding, pocket, folding, roller or garage. A window: single, double, sliding, fixed, high-level or hatch (a serving hatch, no glass). A sliding, pocket, roller or garage door sweeps nothing and needs no swing.', examples: ['sliding', 'double', 'roller'] },
    remove: { type: 'boolean', description: 'true to take the opening out and leave the wall solid. Takes nothing else.', examples: [true] },
    room: { type: 'string', id: true, description: 'A room: with side, the opening moves to that side of it; with from, it is measured from that room\'s side.', examples: ['bath', 'hall'] },
    side: { type: 'string', enum: DIRECTIONS, description: 'With room: the side of that room whose wall it moves to.', examples: ['north'] },
    from: { type: 'string', enum: FROMS, description: 'What its place is measured and kept from: with room, a side of that room (its inside face); without, an end of its wall: start, end, or the end toward north, east, south or west.', examples: ['west', 'start'] },
    distance: { type: 'number', length: true, description: 'Metres from that side or end to the opening\'s nearer edge. Left out with from, the distance it has now is kept.', examples: [0.25, 0.1], minimum: 0, maximum: 100 },
    onto_ground: { type: 'number', length: true, description: 'Doors: the level of the ground it opens onto, in metres from the plan\'s datum (the ground floor\'s floor at 0, as floor elevations are). A door out of an upper floor onto ground at its floor is a way out.', examples: [5.6, -0.15], minimum: -1000, maximum: 1000 },
    front: { type: 'boolean', description: 'Doors: true names it the plan\'s front door; false takes that name off it.', examples: [true] },
    set: { type: 'string', maxLength: 12, description: 'Frame\'s place in the wall: inside, middle, outside, metres in from outside, or none.', examples: ['0.35'] },
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    return writeCorrectable(context, args, (survey) => {
      // CMD-91: several openings, named or picked, each given the same change.
      const many = args['openings'] !== undefined || args['floor'] !== undefined || args['where'] !== undefined
      if (!many && args['opening'] === undefined) throw new ToolRefusal(say('en', 'edit.batch.pickOpenings', {}))
      const floor = floorArg(survey.plan, args['floor'])
      const ids = many
        ? pickOpenings(survey, {
            ...(args['opening'] === undefined && args['openings'] === undefined ? {} : { ids: [...(args['opening'] === undefined ? [] : [openingArg(survey.plan, args['opening'])]), ...((args['openings'] as string[] | undefined) ?? [])] }),
            ...(floor === undefined ? {} : { floor }),
            ...(args['where'] === undefined ? {} : { where: args['where'] as string[] }),
          })
        : [openingArg(survey.plan, args['opening'])]
      const id = ids[0]!
      if (args['room'] !== undefined) roomArg(survey.plan, args['room'])
      if (args['opens_into'] !== undefined && args['opens_into'] !== 'outside') roomArg(survey.plan, args['opens_into'], 'opens_into room')
      if (args['seen_from'] !== undefined && args['seen_from'] !== 'outside') roomArg(survey.plan, args['seen_from'], 'seen_from room')
      const request: OpeningChangeRequest = {
        ...(args['width'] !== undefined ? { width: args['width'] as number } : {}),
        ...(args['keep'] !== undefined ? { keep: args['keep'] as (typeof KEEPS)[number] } : {}),
        ...(args['height'] !== undefined ? { height: args['height'] as number } : {}),
        ...(args['sill'] !== undefined ? { sill: args['sill'] as number } : {}),
        ...(args['type'] !== undefined ? { type: args['type'] as 'door' | 'window' | 'opening' } : {}),
        ...(args['opens_into'] !== undefined ? { opensInto: args['opens_into'] as string } : {}),
        ...(args['hinge'] !== undefined ? { hinge: args['hinge'] as 'start' | 'end' } : {}),
        ...(args['hinged'] !== undefined ? { hinged: args['hinged'] as 'left' | 'right' } : {}),
        ...(args['seen_from'] !== undefined ? { seenFrom: args['seen_from'] as string } : {}),
        ...(args['kind'] !== undefined ? { kind: args['kind'] as OpeningKind } : {}),
        ...(args['remove'] === true ? { remove: true } : {}),
        ...(args['room'] !== undefined ? { room: args['room'] as string } : {}),
        ...(args['side'] !== undefined ? { side: args['side'] as Direction } : {}),
        ...(args['from'] !== undefined ? { from: args['from'] as From } : {}),
        ...(args['distance'] !== undefined ? { distance: args['distance'] as number } : {}),
        ...(args['onto_ground'] !== undefined ? { ontoGround: args['onto_ground'] as number } : {}),
        ...(args['front'] !== undefined ? { front: args['front'] as boolean } : {}),
        ...(args['set'] !== undefined ? { set: openingSetArg(args['set'] as string) } : {}),
      }
      if (ids.length > 1) return changeOpenings(survey, ids, request)
      const patch = changeOpening(survey, id, request)
      // MSG-28: what lies on each side of it where it is after the change, and moved to another
      // wall, what lay on each side of its old one.
      const moved = patch.openings.get(id)?.wall !== undefined
      const between = openingBetween(moved ? surveyPlan(readingAfter(survey.plan, patch)) : survey, id)
      if (!between) return patch
      const was = moved ? openingBetween(survey, id) : ''
      if (was) return { ...patch, said: [...patch.said, say('en', 'edit.opening.otherWall', { before: was, after: between })] }
      return { ...patch, said: [...patch.said, `It is between ${between}.`] }
    })
  },
}

/** WRT-38: one wall's thickness, a wall placed by its face keeping that face. CMD-135: or its curve. */
const changeWallTool: GridTool = {
  name: 'grid_change_wall',
  title: 'Change one wall\'s thickness or curve',
  hint: 'change-plan',
  description:
    'Use this when the person asks to make one wall thicker or thinner, or gives the thickness of a wall the plan guessed or left out: "the outside wall is 450 mm", "make the wall between the bedrooms 100 mm". '
    + 'Or to curve it, or change its curve: bulge curves a straight wall between its ends toward a room or outside ("a curved glass front on reception, 1.5 m out"), and 0 makes a curved wall straight; radius or offset move a curved wall round its own centre ("the drum 2 m bigger"), carrying the straight walls that end on it along their lines. Doors and windows keep their place along it. One of thickness, bulge, radius and offset per call. '
    + 'It sets that wall\'s own thickness. A wall placed by its face (face in the file, as a survey taped inside gives it) keeps that face where it is and grows or shrinks on its other side, so the rooms it was taped from keep their size; any other wall keeps its centre line and each face moves half the change. A wall that ended in it and would end short of the thinner wall is carried to its new centre line. It answers with every room whose area changed and the taped lengths against the plan as it now is. '
    + 'Do not use to change every wall of a kind or a named type (grid_change_type), or to move a wall (grid_move_room_side). In a plan with phases the change is building work; pass correction to fix the survey instead (grid_start_works and grid_set_phase set phases). It replaces the plan file unless out is given. Lengths are metres, or text with their unit (18", 450 mm).',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    wall: { type: 'string', id: true, required: true, description: 'The id of the wall (grid_describe with for=agent lists them).', examples: ['ext-s', 'w3'] },
    thickness: { type: 'number', length: true, description: 'Its new thickness, in metres.', examples: [0.45, 0.1], minimum: 0.01, maximum: 3 },
    bulge: { type: 'number', length: true, description: 'Metres from the straight line between its ends to the curve\'s middle; 0 makes it straight.', examples: [1.5, 0], minimum: 0, maximum: 100 },
    toward: { type: 'string', id: true, description: 'With bulge: a room along the wall, or outside, that the curve bulges toward. A curved wall keeps its side when left out.', examples: ['outside', 'reception'] },
    radius: { type: 'number', length: true, description: 'A curved wall\'s new radius, round the same centre, in metres.', examples: [8], minimum: 0.05, maximum: 1000 },
    offset: { type: 'number', length: true, description: 'Metres to move a curved wall round its centre: away from it (bigger), or toward it if negative.', examples: [2, -0.5], minimum: -1000, maximum: 1000 },
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    const given = ['thickness', 'bulge', 'radius', 'offset'].filter((key) => args[key] !== undefined)
    if (given.length !== 1) throw new ToolRefusal(say('en', 'edit.curve.refused.oneChange'))
    if (args['toward'] !== undefined && args['bulge'] === undefined) throw new ToolRefusal(say('en', 'edit.curve.refused.towardAlone'))
    return writeCorrectable(context, args, (survey) => {
      const wall = wallArg(survey.plan, args['wall'])
      if (args['bulge'] !== undefined) {
        const toward = args['toward'] === undefined || args['toward'] === OUTSIDE ? args['toward'] as string | undefined : roomArg(survey.plan, args['toward'], 'toward room')
        return bulgeWall(survey, wall, { bulge: args['bulge'] as number, ...(toward !== undefined ? { toward } : {}) })
      }
      if (args['radius'] !== undefined) return moveCurve(survey, wall, { radius: args['radius'] as number })
      if (args['offset'] !== undefined) return moveCurve(survey, wall, { offset: args['offset'] as number })
      return changeWallThickness(survey, wall, args['thickness'] as number)
    })
  },
}

const TYPE_KINDS = [...new Set([...WallKindSchema.options, ...DOOR_KINDS, ...WINDOW_KINDS])]
const TYPE_CLEARABLE = [...new Set(Object.values(TYPE_FIELDS).flat())].filter((field) => field !== 'name')

/** CNT-15 (C24): one change to a named type, which every part of the type takes. */
const changeTypeTool: GridTool = {
  name: 'grid_change_type',
  title: 'Change a wall, door or window type',
  hint: 'change-plan',
  description:
    'Use this when the person asks to change every wall, door or window of one kind at once, or to say what they are made of: "make every partition 120 mm", "all the internal doors are 0.9 m", "the glass partition is laminated glass", "raise the partitions to 2.6 m", "the party walls are 250 mm concrete". '
    + 'It changes one of the plan\'s named types (types in the plan: a wall type\'s thickness, height, kind, whether it is glazed and its material; a door or window type\'s size, kind and material), and every wall, door or window of the type takes it in the same change. With a new type id and a name it adds the type. parts gives the type to walls or openings by id, taking out their own values for what the type states; default makes it the type of every wall of its kind, or every door or window, that names none. clear takes a value out of the type. '
    + 'A wall type can go on part of a wall: room with side gives it to the stretch along that side of the room, wall with stretch to the n-th stretch of a wall between the walls meeting it; the wall is cut there and the other pieces keep what they were. '
    + 'It answers with what changed, every part of the type and the area verdict. A part that states a value of its own keeps it, and the answer says so. '
    + 'Do not use for one door or window alone (grid_change_opening), or to move a wall (grid_move_room_side). Grid checks no material. It replaces the plan file unless out is given. Lengths are metres, or text with their unit (12\'6", 360 cm).',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    of: { type: 'string', enum: TYPE_OF, required: true, description: 'Which list the type is in: wall, door or window.', examples: ['wall', 'door'] },
    type: { type: 'string', id: true, required: true, description: 'The type\'s id: one of the plan\'s types to change, or a new id to add one (then give its name).', examples: ['partition-100', 'D90'] },
    name: { type: 'string', maxLength: 120, description: 'The type\'s name, as the person and the IFC call it.', examples: ['Stud partition 100', 'Internal door 900'] },
    thickness: { type: 'number', length: true, description: 'Wall types: the thickness, in metres.', examples: [0.1, 0.25], minimum: 0.01, maximum: 3 },
    height: { type: 'number', length: true, description: 'The height, in metres: a wall type\'s walls, or a door or window type\'s opening. A wall type with none takes its floor\'s height.', examples: [2.6, 2.1], minimum: 0.1, maximum: 30 },
    width: { type: 'number', length: true, description: 'Door and window types: the width of the hole in the wall, in metres.', examples: [0.9, 1.2], minimum: 0.3, maximum: limit('openingWidest') },
    sill: { type: 'number', length: true, description: 'Window types: the sill above the floor, in metres.', examples: [0.9], minimum: 0, maximum: 5 },
    kind: { type: 'string', enum: TYPE_KINDS, description: `A wall type: ${WallKindSchema.options.join(', ')} (the kinds a wall may be). A door type: single, double, sliding, pocket, folding, roller or garage. A window type: single, double, sliding, fixed or high-level.`, examples: ['partition', 'sliding'] },
    glazed: { type: 'boolean', description: 'Whether the type is glass: a glazed partition, a glazed door.', examples: [true] },
    mullionSpacing: { type: 'number', length: true, description: 'Glazed wall types: how far apart the upright members are drawn in elevation, in metres.', examples: [1.5], minimum: 0.2, maximum: 10 },
    transomSpacing: { type: 'number', length: true, description: 'Glazed wall types: how far apart the cross members are drawn in elevation, from the floor up, in metres.', examples: [1.5], minimum: 0.2, maximum: 10 },
    material: { type: 'string', maxLength: 120, description: 'What it is made of, in the person\'s words; the IFC writes it, and "Not stated" when left out.', examples: ['Concrete', 'Laminated glass', 'Oak'] },
    clear: { type: 'array', description: 'Values to take out of the type, so its parts take their own or the default.', examples: [['height'], ['material']], items: { enum: TYPE_CLEARABLE }, minItems: 1, maxItems: TYPE_CLEARABLE.length },
    parts: { type: 'array', description: 'Walls (of=wall), doors or windows, by id, to give the type; each takes out its own values for what the type states.', examples: [['w-hall-bath', 'w-bed1-bed2'], ['door-bath']], items: { id: true }, minItems: 1, maxItems: 500 },
    default: { type: 'boolean', description: 'true makes it the type of every wall of its kind (or every door, or window) that names none: the template an office keeps.', examples: [true] },
    room: { type: 'string', id: true, description: 'With side: the room whose side alone takes a wall type, the wall cut at the walls meeting it there.', examples: ['meeting-1'] },
    side: { type: 'string', maxLength: 200, description: 'With room: which side, named as in grid_move_room_side.', examples: ['south', 'facing corridor'] },
    wall: { type: 'string', id: true, description: 'With stretch: the wall one stretch of which takes a wall type.', examples: ['w-corridor'] },
    stretch: { type: 'number', description: 'With wall: the stretch between the walls meeting it, 1 from its start; left out, the answer lists them.', examples: [2], minimum: 1, maximum: 500 },
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    const set = Object.fromEntries(['name', 'thickness', 'height', 'width', 'sill', 'kind', 'glazed', 'mullionSpacing', 'transomSpacing', 'material'].filter((field) => args[field] !== undefined).map((field) => [field, args[field] as string | number | boolean]))
    // CNT-78: one stretch of a wall, or one room's side, takes the type.
    const stretch = stretchArgs(args)
    return writeChange(context, args, (survey) => {
      const patch = changeType(survey, {
        of: args['of'] as TypeOf,
        id: args['type'] as string,
        set,
        ...(args['clear'] === undefined ? {} : { clear: args['clear'] as string[] }),
        ...(args['parts'] === undefined ? {} : { parts: args['parts'] as string[] }),
        ...(args['default'] === true ? { makeDefault: true } : {}),
      })
      return stretch === null ? patch : typeStretch(survey, patch, args['type'] as string, stretch)
    })
  },
}

/** CNT-78: grid_change_type's room and side, or wall and stretch, checked; null when none is given. */
function stretchArgs(args: Readonly<Record<string, unknown>>): { room?: string; side?: string; wall?: string; stretch?: number } | null {
  const [room, side, wall, stretch] = [args['room'] as string | undefined, args['side'] as string | undefined, args['wall'] as string | undefined, args['stretch'] as number | undefined]
  if (room === undefined && side === undefined && wall === undefined && stretch === undefined) return null
  if (args['of'] !== 'wall') throw new ToolRefusal('room, side, wall and stretch place a wall type: pass of wall.')
  if ((room !== undefined || side !== undefined) && (wall !== undefined || stretch !== undefined)) throw new ToolRefusal('Pass room with side, or wall with stretch, not both.')
  if (room !== undefined || side !== undefined) {
    if (room === undefined || side === undefined) throw new ToolRefusal('Pass room and side together: the side of that room takes the type.')
    return { room, side }
  }
  if (wall === undefined) throw new ToolRefusal('stretch goes with wall: the wall whose stretch takes the type.')
  return { wall, ...(stretch === undefined ? {} : { stretch }) }
}

const moveSideTool: GridTool = {
  name: 'grid_move_room_side',
  title: 'Move one side of a room',
  hint: 'change-plan',
  description:
    'Use this when the person asks to make a room deeper or wider by moving one of its walls, or to build out: "go out 3 m at the back, full width", "make the kitchen 1 m longer", "bring the bedroom wall in 0.5 m". '
    + 'It moves the wall on the named side of the room straight out (a positive distance) or in (negative), or to give the room an inside size (to: "the kitchen 4 m deep"); walls that end on it follow, and its doors and windows move with it. Doors and windows on the walls that grow keep their anchor or their place in the building, and a door that would end up between other rooms follows the wall where it can. It answers with every room whose area changed, what it guessed and what it could not keep. A move that would leave the drawing with a new problem is refused with the largest move that way that fits; call again with that by. '
    + 'Name the side as rooms text does: north (the top of the drawing), east, south, west, or ne, nw, se, sw for an angled side such as a chamfer; east.2 when more than one side faces east; a wall id on the room\'s outline; or facing <room> for the side it shares with that room. A side at an angle moves along its own normal, and walls that meet it at an angle keep their direction. Where the side\'s wall runs on along other rooms on the same side, they move with it unless only is true, which moves just this room\'s part and leaves a jog in the wall. A name the room has no side for is refused with its sides listed. Do not use to add a separate room or to split one. In a plan with phases the change is building work; pass correction to fix the survey instead (grid_start_works and grid_set_phase set phases). It replaces the plan file unless out is given. Lengths are metres, or text with their unit (12\'6", 360 cm).',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    room: { type: 'string', id: true, required: true, description: 'The room whose side moves.', examples: ['kitchen', 'bed1'] },
    side: { type: 'string', required: true, maxLength: 200, description: 'Which side of the room, as rooms text names it: north (the top of the drawing), east, south, west; ne, nw, se or sw for an angled side; east.2 for the second of two facing east; a wall id; or facing <room>.', examples: ['north', 'se', 'facing hall'] },
    by: { type: 'number', length: true, description: 'Metres to move it: positive makes the room bigger, negative smaller. Pass by or to.', examples: [3, -0.5], minimum: -50, maximum: 50 },
    to: { type: 'number', length: true, description: 'The room\'s inside size across that side after the move, in metres: its depth for north or south, its width for east or west, its size along the normal of an angled side. Pass by or to.', examples: [4, 3.2], minimum: NARROWEST_ACROSS, maximum: 100 },
    only: { type: 'boolean', description: 'true to move only this room\'s part of a wall it shares with other rooms on the same side (the kitchen\'s part of a wall that runs on along the hall): the wall is cut where the side ends and the wall there closes the step, a jog. Left out, the whole wall moves and those rooms grow or shrink with it, as the answer says.', examples: [true] },
    correction: CORRECTION_ARG,
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    if (args['by'] === undefined && args['to'] === undefined) throw new ToolRefusal('Pass by (metres to move it) or to (the inside size it should have).')
    if (args['by'] !== undefined && args['to'] !== undefined) throw new ToolRefusal('Pass by or to, not both.')
    if (args['by'] === 0) throw new ToolRefusal('by is 0: nothing would move.')
    return writeCorrectable(context, args, (survey, problemsOf) => {
      const id = roomArg(survey.plan, args['room'])
      const room = survey.byId.get(id)
      if (!room || room.polygon.length < 3) throw new EditRefused('That room has no outline Grid can measure; grid_check says why.')
      const side = args['side'] as string
      const only = args['only'] === true
      if (args['to'] === undefined) return sideMoveThatFits(survey, id, side, args['by'] as number, problemsOf, only)
      const found = roomSide(survey, id, side)
      const now = insideAcross(survey, id, found.out)
      const by = (args['to'] as number) - now
      const across = found.cardinal === 'north' || found.cardinal === 'south' ? 'depth (north-south)' : found.cardinal !== null ? 'width (east-west)' : english(sentence('edit.side.across', { side: found.called }))
      if (Math.abs(by) < 0.0005) throw new EditRefused(`${JSON.stringify(room.facts.name)} is ${now.toFixed(2)} m inside already, its ${across}.`)
      const patch = sideMoveThatFits(survey, id, side, by, problemsOf, only)
      return { ...patch, said: [`${JSON.stringify(room.facts.name)}: inside ${across} ${now.toFixed(2)} → ${(args['to'] as number).toFixed(2)} m.`, ...patch.said] }
    })
  },
}

const mirrorTool: GridTool = {
  name: 'grid_mirror',
  title: 'Mirror or turn the plan',
  hint: 'change-plan',
  description:
    'Use this when the person asks to flip the plan, mirror it, have it the other way round, or turn it a quarter or half round: "the lounge is on the right as you come in, flip it", "rotate it 90 degrees". '
    + 'how left-right swaps east and west, top-bottom swaps north and south; turn instead turns the whole plan by 90, 180 or 270 degrees (-90 is 270), counter-clockwise as Grid draws it, y up. Every room keeps its size and every door keeps opening into the same room. '
    + 'A mirror mirrors a north the plan states, so the swap is the real one; a turn keeps the north, so the building faces new ways. '
    + 'For "I drew it the wrong way round", pass keep_north: the building is mirrored and the north the plan states stays. On a plan with phases a mirror is a correction of the survey, not building work: pass correction. '
    + 'Do not use to turn the drawing for a picture (grid_view). It replaces the plan file unless out is given.',
  args: {
    plan: PLAN_ARG,
    how: { type: 'string', enum: MIRRORS, description: 'To mirror: left-right or top-bottom. Give how or turn, not both.', examples: ['left-right'] },
    keep_north: { type: 'boolean', description: 'With how: true keeps the north the plan states, for a plan drawn the wrong way round; false (left out) mirrors the north with the building.', examples: [true] },
    correction: CORRECTION_ARG,
    turn: { type: 'number', minimum: -270, maximum: 270, description: 'To turn instead: 90, 180, 270 or -90 degrees, counter-clockwise as Grid draws the plan (y up). Quarter turns only.', examples: [90] },
    out: OUT_ARG,
  },
  outputSchema: EDIT_OUTPUT,
  run(args, context) {
    const how = args['how'] as Mirror | undefined
    const turn = args['turn'] as number | undefined
    if (how !== undefined && turn !== undefined) throw new ToolRefusal('Pass how to mirror or turn to turn, not both: make two calls for a mirror and a turn.')
    if (args['keep_north'] === true && how === undefined) throw new ToolRefusal('keep_north goes with how: a turn keeps the north already.')
    if (how === undefined && turn === undefined) throw new ToolRefusal('Pass how (left-right or top-bottom) to mirror the plan, or turn (90, 180, 270 or -90 degrees) to turn it.')
    // WRT-73: a correction mirrors or turns the whole plan, what is to be demolished with the rest.
    const all = (survey: Survey, stated: FloorPlan): Survey => (args['correction'] === true ? { ...survey, plan: stated } : survey)
    if (turn === undefined) return writeCorrectable(context, args, (survey, _, stated) => mirrorPlan(all(survey, stated), how!, { keepNorth: args['keep_north'] === true }))
    const degrees = ((turn % 360) + 360) % 360
    if (!(TURNS as readonly number[]).includes(degrees)) throw new ToolRefusal(`turn is ${turn}: Grid turns a plan by quarter turns only, 90, 180, 270 or -90 degrees.`)
    return writeCorrectable(context, args, (survey, _, stated) => turnPlanBy(all(survey, stated), degrees as Turn))
  },
}

// ---------------------------------------------------------------------------------------------
// grid_write_rooms

/** The rooms text a tool call may pass, at most. */
export const ROOMS_TEXT_MAX = 200_000

/** BRF-6: a first layout's part of the answer, or null when rooms text was written. */
/** CMD-72: the floors a layout deals its rooms over, a number where other answers list floors. */
const LAYOUT_FLOORS = { type: 'number', description: 'The floors the rooms are dealt over. A count.' } as const

const LAYOUT_OUTPUT = {
  type: ['object', 'null'],
  properties: {
    shape: STRING,
    rooms: STRING,
    outline: listSchema(NUMBER),
    added: NULLABLE_STRING,
    notKept: listSchema(objectSchema({ room: STRING, name: STRING, text: STRING, by: NUMBER })),
    notPlaced: listSchema(STRING),
    touch: objectSchema({ wished: NUMBER, held: NUMBER }),
    // CMD-72: bars along corridors, floors, the rooms Grid added and the options written.
    arrangement: NULLABLE_STRING,
    floors: LAYOUT_FLOORS,
    addedRooms: listSchema(objectSchema({ id: STRING, name: STRING, kind: STRING })),
    options: { type: ['array', 'null'], items: objectSchema({ file: STRING, arrangement: STRING, shape: STRING, outline: listSchema(NUMBER), floors: LAYOUT_FLOORS, rooms: NUMBER, notKept: { type: 'number', description: 'The rooms of the brief this option could not keep. A count.' }, met: NUMBER, missed: NUMBER, missedLines: listSchema(STRING) }) },
  },
  required: ['shape', 'rooms', 'outline', 'added', 'notKept', 'notPlaced', 'touch', 'arrangement', 'floors', 'addedRooms', 'options'],
}

const ROOMS_EXAMPLE = [
  'walls outside 0.3 inside 0.1 height 2.6',
  'room living "Living room" living 4.4 x 4.2',
  'room kitchen "Kitchen" kitchen 4.4 x 3.0 north of living',
  'room hall "Hall" corridor 1.3 x * east of living until kitchen',
  'door d1 between hall and living, 0.1 from south, 0.8 wide, opens into living',
  'door front in hall north, centred, 0.9 wide, opens in, hinged east',
  'window w1 in living south, centred, 1.8 wide, sill 0.6, height 1.5',
].join('\n')

/**
 * BRF-6 and HND-12: grid_write_rooms writes from exactly one of rooms text, a first layout from
 * the brief and a phone room scan. Refused, naming them, when none or more than one is given.
 */
function refuseWaysIn(args: Readonly<Record<string, unknown>>): void {
  // CMD-38: roomsFile is rooms text too, read from the project. CMD-43: from reads a drawing.
  const given = (['rooms', 'roomsFile', 'layout', 'scan', 'from'] as const).filter((name) => args[name] !== undefined)
  if (given.length === 0) throw new ToolRefusal('Pass rooms (the rooms text to write), roomsFile (a rooms text file in the project), layout (sizes, a first layout from the brief beside the plan), scan (a phone room scan file in the project) or from (a DXF or IFC drawing in the project): one of the five.')
  if (given.includes('roomsFile') && given.length > 1) throw new ToolRefusal(`Pass roomsFile or ${given.find((name) => name !== 'roomsFile')}, not both: roomsFile is the rooms text to write, read from the project.`)
  if (given.includes('from') && given.length > 1) throw new ToolRefusal(`Pass from or ${given.find((name) => name !== 'from')}, not both: from reads a DXF or IFC drawing into rooms text, in place of the others.`)
  if (given.length === 3) throw new ToolRefusal('Pass one of rooms, layout and scan, not all three: each writes the plan in place of the others.')
  if (given.length === 2) {
    const [first, second] = given
    const why = second === 'scan' ? (first === 'layout' ? 'layout writes a first layout from the brief, scan writes the plan from a phone room scan' : 'scan writes the plan from a phone room scan, in place of rooms text') : 'layout writes a first layout from the brief, in place of rooms text'
    throw new ToolRefusal(`Pass ${first} or ${second}, not both: ${why}.`)
  }
  for (const name of ['layers', 'units'] as const) if (args[name] !== undefined && args['from'] === undefined) throw new ToolRefusal(`${name} goes with from: it says how to read a DXF drawing.`)
  // CMD-72: how a first layout stands goes with layout.
  for (const name of ['arrangement', 'floors', 'options', 'outline', 'module'] as const) if (args[name] !== undefined && args['layout'] === undefined) throw new ToolRefusal(`${name} goes with layout: it says how a first layout from the brief is laid out.`)
  for (const name of ['floors', 'options'] as const) if (args[name] !== undefined && !Number.isInteger(args[name])) throw new ToolRefusal(`${name} is a whole number.`)
  // CMD-54: a dry run tries rooms text only; layout, scan and from write files beside the plan.
  const other = (['layout', 'scan', 'from'] as const).find((name) => args[name] !== undefined)
  // WRT-110: mode merges rooms text into the plan's; the others write the plan in place of it.
  if (args['mode'] !== undefined && other !== undefined) throw new ToolRefusal(`mode goes with rooms or roomsFile, not ${other}: it merges the lines given into the plan's rooms text.`)
  if (args['dry_run'] === true && other !== undefined) throw new ToolRefusal(`dry_run goes with rooms or roomsFile, not ${other}: it tries rooms text and writes nothing.`)
}

/** WRT-112: the outline and module a first layout is asked to fill and stand on, read from the call. */
function outlineAsked(args: Readonly<Record<string, unknown>>): { outline?: ReturnType<typeof readOutline>; module?: number } {
  const module = args['module'] as number | undefined
  if (module !== undefined && !(Number.isFinite(module) && module > 0)) throw new ToolRefusal(english(sentence('rooms.outlineLayout.moduleSize')))
  for (const name of ['outline', 'module'] as const) if (args[name] !== undefined && args['options'] !== undefined) throw new ToolRefusal(`${name} goes with one first layout, not with options: each option is its own arrangement in bars.`)
  let outline: ReturnType<typeof readOutline> | undefined
  try {
    outline = args['outline'] === undefined ? undefined : readOutline(args['outline'] as string)
  } catch (error) {
    if (error instanceof LayoutRefused) throw new ToolRefusal(error.message)
    throw error
  }
  return { ...(outline === undefined ? {} : { outline }), ...(module === undefined ? {} : { module }) }
}

/**
 * CMD-156: the sentences about layout=tidy, arrangements and options. They are in the tool's text only when the
 * server was asked for the `layout` group (`grid mcp --tools layout`); the default list leaves them out.
 */
const LAYOUT_TIDY_TEXT = 'In place of rooms, layout=tidy writes a first layout from the brief (grid_write_brief) in a rectangle, naming each size not kept and by how much; layout=sizes keeps every size. '
const LAYOUT_BARS_TEXT = 'A brief of more than 10 rooms (up to 200), or one given arrangement or floors, is laid out in bars of two rows along corridors: arrangement=rows (bars side by side, joined at one end), wings (meeting at a central hall) or court (rings round an open court); floors deals the rooms over that many floors on one frame. options=2 to 4 writes that many options, each its own arrangement, into <plan>-option-a.json and on, each with the brief and its met and missed lines, and leaves the plan as it is. '

const writeRoomsTool: GridTool = {
  name: 'grid_write_rooms',
  title: 'Write the plan rooms first',
  hint: 'change-plan',
  description:
    'Use this when you write a plan, or change more than one door or wall of it: the main way to write a plan. Name each room with its inside size, east-west by north-south, and where it goes (at x,y for the first, then "north of living"; * x 1.6 with until <room> stretches it); name each door and window by the two rooms it joins or the room side it is in, with its distance from a corner. '
    + 'Grid works out the walls, their kinds, each room\'s boundary and each opening\'s place, and writes them into the plan file, which stays the source of truth: its walls stay there and stay editable. '
    + 'To add a room or change a few lines of a large plan, pass only those lines with mode=append or mode=patch (WRT-110): every other line of the plan\'s rooms text is kept. '
    + 'To change a plan, read it back with grid_describe as=rooms, change that text and pass it here: rooms text read from an older plan, or written over a plan changed some other way, is refused with the difference, and nothing is written (replace=true writes over it). Overlapping rooms and gaps that are neither wall nor room are refused, naming both rooms. '
    + 'A size may say centre or outside (8 x 10 outside: to the outside faces); inside is the default. What rooms cannot say (a free-standing wall, a room with a hole) is written raw, as one line of Grid\'s own JSON: raw wall {...}. '
    + `${ROOM_NAMES_TRAVEL} `
    + LAYOUT_TIDY_TEXT
    + LAYOUT_BARS_TEXT
    + 'A plain number is metres; a length may carry its unit in one word (360cm, 3600mm, 12ft, 12ft6in, 12\'6"). A display line (display ft-in, display mm, display m decimal comma) records how the person reads lengths: drawings, figures and sheets follow it, and the plan file stays in metres. Under a display that is not metres, say what a plain number is on that line (display ft-in numbers ft, display mm numbers mm), or write every length with its unit: a plain number is refused there. '
    + 'From a phone room scan: pass scan, the scan file in the project (Apple\'s room model, as JSON), in place of rooms. Grid pairs each wall\'s two faces into one wall as thick as the gap between them, takes a wall seen from one side as an outside wall of its usual thickness, places the doors and windows on their walls, keeps the scan beside the plan as <plan>.scan.json keyed by its ids, and lists everything it assumed to confirm with the person. A re-scan keeps the plan\'s ids for the parts it finds again. '
    + 'Rooms text writes far more than rectangles (the rooms argument holds its whole grammar, each topic with an example, and grid://guide/rooms serves it): floors with their level, elevation and height, a floor copied from another and a stair or shaft standing through floors; rooms drawn as a polygon at any angle and corners cut out; a curved wall written raw with its arc\'s centre and sweep in degrees; a raw room bounded by its own walls; outdoor rooms (garden, terrace, balcony); a room\'s own height and its floor set lower or higher; rooms open to each other; a floor\'s roof in one line (roof gable pitch 45 eaves 2.7) with its roof lights; columns and grids of columns; lengths taped on site (taped kitchen north 4.215, taped kitchen sw to ne 5.12) and walls placed by the face the tape ran along (wall kitchen north face); and a room type written once as a unit and placed many times by place and repeat, mirrored. Write a whole building, every floor, in one rooms text: a long one goes in a file in the project, passed as roomsFile. '
    + `${PHASE_RULES} `
    + 'From a DXF or IFC drawing (a survey, a CAD plan, a BIM model): pass from, the drawing in the project, in place of rooms, and Grid reads its rooms (room outlines, an IFC\'s spaces, or the regions its wall faces close round), their names, the doors and windows by the gaps they stand in, and the floors with their elevations, into rooms text it writes beside the plan as <plan>.rooms, then writes the plan from it. The answer says how each DXF layer or IFC class was read (layers=walls=A-WALL;doors=A-DOOR reads a layer otherwise), what was assumed to confirm with the person, each room\'s area against the drawing and each opening\'s distance from it; every room, wall and opening keeps its DXF handle or IFC GlobalId as the fact handle or guid. Check the rooms text, change a line and pass it back as roomsFile. Do not retype a drawing\'s coordinates by hand. '
    + 'Pass one of rooms, roomsFile, layout, scan and from. '
    + 'To try rooms text first (to learn the grammar, or to see what a change would do), pass dry_run=true: Grid answers as the write would, every problem of the text included, and writes nothing, so no scratch plan is left in the folder. '
    + 'Fixtures and furniture are item lines (item tub bath in bath against north, at west): a text with item lines replaces the file\'s items; one with none keeps them, each against a wall moved with it, with their ids, and lists them with their rooms and any a new wall runs into (itemsKept). '
    + 'Do not use for one door or window (grid_change_opening) or one wall moved (grid_move_room_side), nor for one building of a site of many (grid_write_building). It replaces the plan file. Rooms text that names fewer floors than the plan holds is refused, naming the floors it would drop (replace=true drops them); rooms text with no rooms is always refused.',
  args: {
    plan: { ...PLAN_ARG, description: 'The plan file to write, inside the project folder, ending in .json. The project\'s own plan.json when left out.' },
    rooms: {
      type: 'string',
      lines: true,
      maxLength: ROOMS_TEXT_MAX,
      // CMD-38: the whole grammar, by topic, each with one example (roomsGrammar.ts).
      description: `The rooms text, one statement a line; pass it, roomsFile, layout or scan. The whole grammar, by topic:\n\n${roomsGrammarText()}`,
      examples: [ROOMS_EXAMPLE],
    },
    // CMD-38: rooms text from a file in the project, so a long building is not pasted into the call.
    roomsFile: { type: 'string', maxLength: PATH_MAX, description: 'In place of rooms: a file of rooms text, as a path inside the project folder (such as building.rooms). Written as if its text were passed as rooms.', examples: ['building.rooms'] },
    scan: { type: 'string', maxLength: PATH_MAX, description: 'In place of rooms: a phone room scan, as a path inside the project folder (Apple\'s room model saved as JSON). The plan is written from it, and the scan kept beside the plan.', examples: ['scans/flat.json'] },
    // CMD-43: a DXF or IFC drawing, read into rooms text beside the plan.
    from: { type: 'string', maxLength: PATH_MAX, description: 'In place of rooms: a DXF or IFC drawing, as a path inside the project folder (ending in .dxf or .ifc). Its rooms text is written beside the plan as <plan>.rooms, then the plan from it.', examples: ['survey.dxf', 'model.ifc'] },
    layers: { type: 'string', maxLength: 4000, description: 'With from and a DXF: what its layers hold, over what their names say, as <what>=<layer>,<layer>;... with what one of walls, doors, windows, openings, rooms (closed room outlines), names (room names) and nothing.', examples: ['walls=A-WALL,A-WALL-EXT;doors=A-DOOR;rooms=A-AREA'] },
    units: { type: 'string', enum: ['m', 'cm', 'mm', 'in', 'ft'], description: 'With from and a DXF that states no unit (or the wrong one): the unit it is drawn in.', examples: ['mm'] },
    // CMD-54: rooms text tried against the plan, and nothing written.
    dry_run: { type: 'boolean', description: 'true to try rooms or roomsFile against the plan and answer as the write would, writing nothing: no plan file, no change log entry. false when left out.', examples: [true] },
    // WRT-103: the decimal mark of the rooms text's lengths, as the edit tools take it.
    decimal: DECIMAL_IN_ARG,
    // WRT-110: the lines given added to the plan's rooms text, or put in place of the lines they name.
    mode: PATCH_MODE_ARG,
    replace: { type: 'boolean', description: 'true to write over a plan that was not written from this text, scan or drawing, or was changed since. Refused with the difference when left out.', examples: [true] },
    // BRF-6: a first layout from the brief, in place of rooms text.
    layout: { type: 'string', enum: [...LAYOUT_SHAPES], description: 'In place of rooms: a first layout from the brief beside the plan. tidy: a rectangle; sizes: every size kept.', examples: ['tidy'] },
    // CMD-72: bars along corridors for a big brief, floors and options.
    arrangement: { type: 'string', enum: [...ARRANGEMENTS], description: 'With layout: bars along corridors, as rows, wings or a court. rows when a brief of more than 10 rooms names none.', examples: ['court'] },
    floors: { type: 'number', minimum: 1, maximum: 50, description: 'With layout: the floors the rooms are dealt over, in the brief\'s order, each on the same frame. 1 when left out.', examples: [4] },
    options: { type: 'number', minimum: 2, maximum: 4, description: 'With layout: write this many options into their own files beside the plan, each its own arrangement; the plan is not changed.', examples: [3] },
    // WRT-112: a first layout inside a stated outline, on a planning module.
    outline: { type: 'string', maxLength: 200, description: 'With layout: the outline to fill with the brief\'s rooms, in metres: <width> x <depth> (east-west by north-south), <area> m2 for an area alone, either to the outside faces of the outside walls or with inside after it; or plot, the plot less its set-backs. The brief\'s footprint when left out and it states one. The rooms go in one row through the depth, one row along a hall or two rows either side of it, each its share of the floor, and the answer lists each room\'s area asked and drawn.', examples: ['3 x 12', '70 m2', '9 x 7 inside', 'plot'] },
    module: { type: 'number', minimum: 0, maximum: 30, description: 'With layout and an outline (or the brief\'s footprint): the planning module in metres, such as 0.91: every wall between two rooms stands on its lines, counted from the outside walls\' centre lines, the hall the fewest whole modules wide that leaves it as wide as a hall Grid adds, and the module grid is written with the rooms.', examples: [0.91] },
  },
  outputSchema: objectSchema({
    written: STRING,
    origin: objectSchema({
      drawing: { type: 'array', items: NUMBER, minItems: 2, maxItems: 2 },
      wallBoundsCorner: { type: ['array', 'null'], items: NUMBER, minItems: 2, maxItems: 2 },
      site: { type: ['array', 'null'], items: NUMBER, minItems: 2, maxItems: 2 },
    }),
    rooms: listSchema(objectSchema({ id: STRING, name: STRING, floor: STRING, width: { type: 'number' }, depth: { type: 'number' }, area: { type: 'number' }, basis: { type: ['string', 'null'] } })),
    walls: { type: 'number' },
    openings: { type: 'number' },
    guesses: listSchema(STRING),
    warnings: listSchema(STRING),
    verdict: { type: ['string', 'null'] },
    // WRT-82: the problems the write added, by code and part, with their sentences.
    drawingProblems: objectSchema({ before: { type: 'number' }, after: { type: 'number' }, new: listSchema(objectSchema({ code: STRING, id: STRING, message: STRING })) }, ['before', 'after']),
    // WRT-57: what grid_check lists (the record's count), before and after; null for a scan.
    toLookAt: { type: ['object', 'null'], properties: { before: { type: 'number' }, after: { type: 'number' } }, required: ['before', 'after'] },
    // WRT-57: each door that joins other rooms than before, one that no longer leads outside first.
    doors: listSchema(STRING),
    // BRF-1: the brief's lines, and the one reminder when a first plan has no brief beside it.
    brief: BRIEF_OUTPUT,
    reminder: NULLABLE_STRING,
    // BRF-6: the first layout from the brief, or null.
    layout: LAYOUT_OUTPUT,
    // HND-12: what a scan gave, or null for rooms text.
    scan: {
      type: ['object', 'null'],
      properties: {
        evidence: STRING,
        paired: listSchema(objectSchema({ wall: STRING, faces: listSchema(STRING), thickness: { type: 'number' } })),
        oneSided: listSchema(STRING),
        areas: listSchema(objectSchema({ id: STRING, name: STRING, area: { type: 'number' }, scanArea: { type: 'number' }, from: STRING, difference: { type: 'number' } })),
        assumed: listSchema(objectSchema({ text: STRING, parts: listSchema(objectSchema({ part: STRING, id: STRING })), value: NULLABLE_STRING })),
        leftOut: listSchema(STRING),
        match: objectSchema({ kept: { type: 'number' }, fresh: { type: 'number' }, gone: listSchema(objectSchema({ scanId: STRING, part: STRING, id: STRING })) }),
      },
      required: ['evidence', 'paired', 'oneSided', 'areas', 'assumed', 'leftOut', 'match'],
    },
    // CMD-43: what a drawing gave, or null for rooms text.
    drawing: {
      type: ['object', 'null'],
      properties: {
        roomsFile: STRING,
        format: STRING,
        unit: STRING,
        layers: listSchema(objectSchema({ layer: STRING, entities: NUMBER, readAs: STRING, why: STRING })),
        areas: listSchema(objectSchema({ id: STRING, name: STRING, area: NUMBER, drawn: NUMBER, stated: { type: ['number', 'null'] }, source: NULLABLE_STRING })),
        openings: listSchema(objectSchema({ id: STRING, kind: STRING, source: NULLABLE_STRING, written: STRING, wall: NULLABLE_STRING, off: { type: ['number', 'null'] } })),
        factName: STRING,
        assumed: listSchema(STRING),
        leftOut: listSchema(STRING),
      },
      required: ['roomsFile', 'format', 'unit', 'layers', 'areas', 'openings', 'factName', 'assumed', 'leftOut'],
    },
    // HND-11: each length taped on site against the plan as written; empty when it keeps none.
    taped: TAPED_OUTPUT,
    // WRT-46: the fixtures and furniture the file keeps, which rooms text does not write: where each stands now. Empty for a scan.
    itemsKept: listSchema(objectSchema({ id: STRING, kind: STRING, at: listSchema(NUMBER), floor: STRING, room: NULLABLE_STRING, worthALook: listSchema(STRING) })),
    // MSG-34: the language this write recorded as the plan's own, else null.
    language: NULLABLE_STRING,
    // CMD-54: true when the rooms text was only tried, and nothing was written.
    dryRun: { type: 'boolean' },
    // WRT-110: what the lines given with mode did, else null.
    patch: PATCH_OUTPUT,
  }),
  run(args, context) {
    const project = projectOf(context)
    const shape = args['layout'] as LayoutShape | undefined
    refuseWaysIn(args)
    try {
      const file = planFileOf(project, args['plan'])
      if (args['scan'] !== undefined) {
        const done = writeScanIntoProject(project, args['scan'] as string, file, { replace: args['replace'] === true })
        const c = done.conversion
        return {
          text: done.lines.join('\n').replace(/--replace/g, 'replace=true').replace(/grid check/g, 'grid_check'),
          data: {
            written: done.written,
            origin: done.origin,
            rooms: c.roomFacts.map((x) => ({ id: x.id, name: x.name, floor: x.floor, width: x.width, depth: x.depth, area: x.area, basis: x.basis })),
            walls: c.plan.walls.length,
            openings: c.plan.openings.length,
            guesses: [],
            warnings: [...c.warnings],
            verdict: done.verdict,
            drawingProblems: done.drawingProblems,
            toLookAt: null,
            doors: [],
            brief: done.brief,
            reminder: done.reminder,
            layout: null,
            drawing: null,
            taped: done.taped,
            itemsKept: [],
            language: null,
            dryRun: false,
            patch: null,
            scan: {
              evidence: done.evidence,
              paired: c.paired,
              oneSided: c.oneSided,
              areas: c.rooms.map((r) => ({ id: r.id, name: r.name, area: r.area, scanArea: r.scanArea, from: r.from, difference: r.difference })),
              assumed: c.assumed,
              leftOut: c.leftOut,
              match: c.match,
            },
          },
        }
      }
      if (args['from'] !== undefined) {
        const read = writeDrawingIntoProject(project, args['from'] as string, file, {
          replace: args['replace'] === true,
          brief: true,
          ...(args['layers'] === undefined ? {} : { layers: args['layers'] as string }),
          ...(args['units'] === undefined ? {} : { units: args['units'] as string }),
        })
        const done = read.done
        const r = done.result
        const g = read.reading
        return {
          text: read.lines.join('\n').replace(/--replace/g, 'replace=true'),
          data: {
            written: done.written,
            origin: done.origin,
            rooms: r.rooms.map((x) => ({ id: x.id, name: x.name, floor: x.floor, width: x.width, depth: x.depth, area: x.area, basis: x.basis })),
            walls: r.walls.length,
            openings: r.openings.length,
            guesses: [...r.guesses],
            warnings: r.warnings.map((w) => `${w.code}: ${w.message}`),
            verdict: done.verdict,
            drawingProblems: done.drawingProblems,
            toLookAt: done.toLookAt,
            doors: [...done.doors],
            brief: done.brief,
            reminder: done.reminder,
            layout: null,
            scan: null,
            drawing: {
              roomsFile: read.roomsFile,
              format: read.drawing.format,
              unit: read.drawing.unit.name,
              layers: read.drawing.layers.map((l) => ({ ...l })),
              areas: g.rooms.map((x) => ({ id: x.id, name: x.name, area: x.area, drawn: x.drawn, stated: x.stated, source: x.source })),
              openings: g.openings.map((o) => ({ ...o })),
              factName: g.factName,
              assumed: [...g.assumed],
              leftOut: [...g.leftOut],
            },
            taped: done.taped,
            itemsKept: done.itemsKept,
            language: null,
            dryRun: false,
            patch: null,
          },
        }
      }
      const options = { replace: args['replace'] === true, brief: true, dryRun: args['dry_run'] === true }
      const asked = { ...options, ...(args['arrangement'] === undefined ? {} : { arrangement: args['arrangement'] as Arrangement }), ...(args['floors'] === undefined ? {} : { floors: args['floors'] as number }), ...outlineAsked(args), ...(context.language === undefined ? {} : { language: context.language }) }
      // CMD-72: options are written into their own files; the answer is the first option's, with every option listed.
      const several = shape === undefined || args['options'] === undefined ? null : writeOptions(project, file, shape, args['options'] as number, { ...asked, made: { tool: 'grid_write_rooms', via: VIA_SERVER } })
      const laid = several !== null ? { ...several.first, layout: { ...several.first.layout, options: several.options }, lines: several.lines } : shape === undefined ? null : writeLayout(project, file, shape, asked)
      const given = args['roomsFile'] === undefined ? (args['rooms'] as string) : readRoomsFile(project, args['roomsFile'] as string)
      // WRT-110: with mode, the lines given merged into the plan's rooms text, which is then written whole.
      const mode = args['mode'] as PatchMode | undefined
      const patched = mode === undefined ? null : patchedRooms(project.exists(file) ? readPlan(context, args['plan']).loaded : null, given, mode)
      const text = patched?.text ?? given
      // MSG-34: the person's language, recorded when the plan states none: the one the call asks, else the one the rooms are named in.
      const recorded = laid === null ? languageToRecord(project, file, context.language, text) : null
      let written: WriteDone | undefined
      try {
        written = laid?.done ?? writeRoomsIntoProject(project, text, file, { ...options, ...(recorded === null ? {} : { language: recorded.language }), ...(args['decimal'] === undefined ? {} : { decimal: args['decimal'] as 'point' | 'comma' }) })
      } catch (error) {
        // WRT-110: a refusal of the text merged says where the lines given stand in it.
        if (patched !== null && error instanceof RoomsRefused) throw new RoomsRefused(error.code, patchWhere(patched, error.message, context.language ?? 'en'), error.problems.length > 1 ? [...error.problems, patchWhere(patched, '', context.language ?? 'en').trim()] : error.problems, error.line)
        throw error
      }
      const done = written
      const r = done.result
      const languageLine = recorded === null ? [] : [say(context.language ?? 'en', recorded.from === 'asked' ? 'write.language.asked' : 'write.language.names', { language: recorded.language })]
      return {
        text: [...(patched === null || mode === undefined ? [] : patchLines(patched, mode, context.language ?? 'en')), ...(laid?.lines ?? done.lines), ...onCircleLines(done.plan, context.language ?? 'en'), ...stepLines(done.plan, context.language ?? 'en'), ...languageLine].join('\n'),
        data: {
          written: done.written,
          origin: done.origin,
          rooms: r.rooms.map((x) => ({ id: x.id, name: x.name, floor: x.floor, width: x.width, depth: x.depth, area: x.area, basis: x.basis })),
          walls: r.walls.length,
          openings: r.openings.length,
          guesses: [...r.guesses],
          warnings: r.warnings.map((w) => `${w.code}: ${w.message}`),
          verdict: done.verdict,
          drawingProblems: done.drawingProblems,
          toLookAt: done.toLookAt,
          doors: [...done.doors],
          brief: done.brief,
          reminder: done.reminder,
          layout: laid === null ? null : { options: null, ...laid.layout },
          scan: null,
          drawing: null,
          taped: done.taped,
          itemsKept: done.itemsKept,
          language: recorded?.language ?? null,
          dryRun: done.dryRun,
          patch: patched === null || mode === undefined ? null : patchData(patched, mode),
        },
      }
    } catch (error) {
      if (error instanceof RoomsRefused) throw new ToolRefusal(error.problems.length > 1 ? `The rooms text was not written, and the plan is as it was. ${error.problems.length} problems:\n${error.problems.map((p) => `  ${p}`).join('\n')}` : error.message.replace(/--replace/g, 'replace=true').replace(/grid describe --as rooms/g, 'grid_describe as=rooms'), { cause: error })
      throw asRefusal(error)
    }
  },
}

/** A length for rooms text: metres, with no more than two decimals. */
function roomsLength(value: number): string {
  return String(Number(value.toFixed(2)))
}

/**
 * CMD-51: a line for each room written as a polygon whose corners lie on one circle, with the
 * circle that draws it round (`polygonsOnCircles`).
 */
function onCircleLines(plan: FloorPlan, language: Language): string[] {
  return polygonsOnCircles(plan).map((found) => {
    const across = roomsLength(2 * found.radius - found.thickness)
    const written = `circle ${across} at ${roomsLength(found.centre[0])},${roomsLength(found.centre[1])}`
    return say(language, 'rooms.room.polygonOnCircle', { room: found.room, corners: found.corners, written })
  })
}

/**
 * MSG-34: the language a write records as the plan's own, and why: the call's, else the one the
 * rooms text's room names are plainly in (`languageOfNames`). None when the plan states one
 * already (grid_set_plan changes it), or its file cannot be read.
 */
function languageToRecord(project: Project, file: string, asked: Language | undefined, text: string): { readonly language: Language; readonly from: 'asked' | 'names' } | null {
  if (project.exists(file)) {
    try {
      const display = (JSON.parse(project.readText(file, PLAN_FILE_MAX_BYTES).text) as { display?: { language?: unknown } }).display
      if (display?.language !== undefined) return null
    } catch {
      return null
    }
  }
  if (asked !== undefined) return asked === 'en' ? null : { language: asked, from: 'asked' }
  const names = [...text.matchAll(/^\s*room\s+\S+\s+"([^"\n]*)"/gm)].map((match) => match[1]!)
  const language = languageOfNames(names)
  return language === null ? null : { language, from: 'names' }
}

/**
 * CMD-156: grid_write_rooms as the default list offers it: no layout=tidy, no arrangement and no options. Their
 * text and arguments stay in `writeRoomsTool`, listed when the server is asked for the `layout` group; a call that
 * names layout=tidy here is refused, saying where the generators are.
 */
export const writeRoomsDefaultTool: GridTool = (() => {
  const { arrangement: _arrangement, options: _options, ...kept } = writeRoomsTool.args
  void _arrangement
  void _options
  return {
    ...writeRoomsTool,
    description: writeRoomsTool.description.replace(LAYOUT_TIDY_TEXT, 'In place of rooms, layout=sizes writes a first layout from the brief (grid_write_brief) keeping every size. ').replace(LAYOUT_BARS_TEXT, ''),
    // No closed list: layout=tidy reaches run, which refuses it with the layout group's sentence instead of a list of words.
    args: { ...kept, layout: { type: 'string', description: 'In place of rooms: a first layout from the brief beside the plan. sizes: every size kept.', examples: ['sizes'] } },
    run(args, context) {
      if (args['layout'] === 'tidy') throw new ToolRefusal(english(sentence('rooms.layoutGroup.tidy')), { code: 'call/usage' })
      if (args['layout'] !== undefined && args['layout'] !== 'sizes') throw new ToolRefusal('layout takes sizes.')
      return writeRoomsTool.run(args, context)
    },
  }
})()

export const WRITE_TOOLS: readonly GridTool[] = [exportTool, sheetTool, writeRoomsTool, changeOpeningTool, changeWallTool, changeTypeTool, moveSideTool, mirrorTool]
