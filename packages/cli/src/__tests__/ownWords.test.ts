/**
 * MSG-11: Grid's own sentences come from the message files (`packages/floorplan/src/messages`),
 * one per language, and nowhere else. This test reads every user-facing source file of the four
 * packages and counts the string literals that look like an English sentence: three or more
 * words in a row. A file not listed below must have none; a listed file must have exactly the
 * count it is listed with, so a new sentence fails the test and a moved one asks for its count
 * to come down. The list is what is left to move, by kind (`WHY`), and `reviews/MSG-11.md` lists
 * it for the owner.
 *
 * Move a sentence by giving it a key in `en.ts` and every other language's file and saying it
 * with `say` (`docs/languages.md`).
 */
import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative, resolve } from 'path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../../../..')
const PACKAGES = ['floorplan', 'rules', 'viewer', 'cli']

/** Why a file still holds English sentences. */
const WHY = {
  tools: "The tool server's tools: their descriptions and argument schemas are for the agent and stay in English by design (the agent retells the coded results in the person's language). grid_check, grid_describe, grid_view, grid_sheet, grid_areas and grid_schedule answer in the language asked for, else the plan's (MSG-34); the other tools' answers are not moved yet, and say so in the language.",
  agent: 'Written for the agent, not the person: the protocol, the argument checks, the retelling rules and the lookup prompt. English by design.',
  command: "The command line's help, usage and refusals of a mistyped command. Not moved yet.",
  developer: "For people who build or install Grid: the tolerance table's own descriptions (docs/tolerances.md), the sheet's coverage table, install and programming errors. English by design.",
  notWords: "Not words: CSS class names, a font and a workbook's XML.",
  provenance: "A figure's provenance as recorded: its document, edition, clause and what it measures, as data.",
  agentForm: "grid describe --for agent: a fixed format for agents, of tokens and ids. Its label is in the person's language.",
  notYet: 'Shown to the person, not moved yet: rooms text and its errors, the edit receipts, the measuring and quantity reports, the notes, export file texts, schema refusals and the other commands.',
} as const

/** Each file that still holds English sentences, with how many and why. */
const ALLOWED: Readonly<Record<string, readonly [number, keyof typeof WHY]>> = {
  // CMD-73: the library's refusals of what a program passes it, read by the program's author.
  'packages/cli/src/api/change.ts': [1, 'developer'],
  // CMD-147: the library's refusals of a call made in code: no tool, a plan given twice, a path outside the folder in memory.
  'packages/cli/src/api/engine.ts': [2, 'developer'],
  'packages/cli/src/api/files.ts': [3, 'developer'],
  'packages/cli/src/api/index.ts': [4, 'developer'],
  'packages/cli/src/api/memoryProject.ts': [11, 'developer'],
  'packages/cli/src/api/read.ts': [3, 'developer'],
  'packages/cli/src/brief/answer.ts': [2, 'notYet'],
  // ARE-67: six more, the seats, desks and covers targets' refusals and figures.
  // ARE-69: fifteen more, the refusals of totals, scopes, the three figures and a change by place.
  // CMD-72: twenty-one more, a big brief's layout in bars and its options.
  // CNT-66: four more, the bed side and bed foot figures' names and measures.
  // ARE-98: one more, the refusal of a reach wish that is no object.
  // ARE-106: three more, the in-line wish's refusals.
  // ARE-119: nine more, the refusals of a room's fixtures, its door, its people and their ratios.
  // CMD-130: two more, the gross area figure's measure and its coefficient's refusal.
  // LVL-41: two more, the lift car figure's measure and its refusal with no depth.
  // ARE-122: three more, the whole plan's gross area figure's name and measure, and its tolerance's refusal.
  // SHT-42: one more, the clear_height figure's rule.
  // CMD-122: one more, a wish's document and drawn_otherwise refusal.
  'packages/cli/src/brief/brief.ts': [109, 'agent'],
  'packages/cli/src/brief/layout.ts': [36, 'notYet'],
  // CMD-119: the place and size-order wishes' refusals.
  'packages/cli/src/brief/relative.ts': [9, 'agent'],
  // CNT-27: one more, a shaft counted once in a count of rooms.
  // ARE-67: four more, the seats, desks and covers lines.
  // ARE-66: the corridor width wording now comes from the message files.
  // ARE-69: one fewer, the footprint that can't be measured now comes from the message files.
  // CMD-129: the target mix wish's refusals.
  'packages/cli/src/brief/lines.ts': [33, 'notYet'],
  'packages/cli/src/brief/mix.ts': [6, 'agent'],
  // CMD-72: a big brief's refusals and the rooms text's first line.
  'packages/cli/src/brief/wings.ts': [5, 'notYet'],
  // CMD-48: two more, the help and the refusal of --fail-on.
  'packages/cli/src/command/check.ts': [11, 'command'],
  'packages/cli/src/command/describe.ts': [2, 'command'],
  // CMD-32: one fewer, --floor no longer needs --picture.
  // CMD-44: three more, the help of --to, --who and --note.
  // CMD-86: five more, the help of --against, --within, --layers and --units and their refusals.
  // CMD-116: one more, the help of --plan.
  // CMD-81: two more, the help of --list and --replace.
  // CMD-151: five more, git's diff driver's help lines and refusals.
  'packages/cli/src/command/diff.ts': [22, 'command'],
  // SHT-10: one more, the refusal of --look dark for a file.
  // VEW-85: four more, the help of --site and --with-site and their refusals.
  // VEW-111: three more, the help of --from, --tilt and --distance.
  // VEW-111: the refusals of the camera options of grid draw --3d.
  // SHT-45: one fewer, the help of --colour now comes from the message files.
  // SHT-40: three more, the help of --state and its two refusals.
  // SHT-33: three more, a facade's --hide and --marks refused but for dimensions and openings, and both together.
  'packages/cli/src/command/draw.ts': [36, 'command'],
  'packages/cli/src/command/drawCamera.ts': [5, 'command'],
  'packages/cli/src/command/labelsArg.ts': [2, 'command'],
  'packages/cli/src/command/drawShow.ts': [4, 'command'],
  'packages/cli/src/command/edit.ts': [1, 'command'],
  // VEW-72: five more, the help of --scale, its refusals, --floor all with --out and a plan with nothing on any floor.
  // VEW-73: five more, the help of --no-roofs and --arc-segments and their refusals.
  // CNT-58: one more, sun refused for a format other than glb.
  // VEW-82: four more, the help of --doors and --walls and their refusals.
  // VEW-83: four more, the help of --what, --csv, --units and --decimal.
  // ARE-117: two more, the help of --walkable and its refusal.
  // VEW-103: three more, the help of --format map and the map's own options.
  // VEW-107: two more, the help of --colliders and its refusal.
  // SHT-29: four more, the help of --side, --section and --toward and the refusal of a PDF of the plan.
  // VEW-121: three more, --schema's help and its two refusals.
  // VEW-123: four more, the help of --redact and its refusals.
  // VEW-125: five more, the help of --profile and --seats and their refusals.
  // CMD-155: seven fewer, --scale's and --schema's refusals and the DXF's dimensions, floors and profile lines gone.
  'packages/cli/src/command/export.ts': [31, 'command'],
  // CMD-150: nine more, the help of --git and its two refusals, what .gitattributes and the drivers are for, the
  // attributes' note, the merge driver's name and what --git says in a project already.
  'packages/cli/src/command/init.ts': [24, 'command'],
  // MSG-39: one fewer, a word that is no language tag is answered, not refused.
  'packages/cli/src/command/language.ts': [1, 'command'],
  // CMD-98: grid batch's help and refusals.
  // CMD-43: three more, the --from refusals.
  // CMD-52: one more, the help of --tools.
  // VEW-83: three more, a table's refusals of options of the other kind and of no --what.
  // CMD-54: one more, the refusal of --dry-run beside --layout, --scan or --from.
  // CMD-60: one more, grid copy's summary.
  // CMD-68: ten more, the help of --http, --port, --host, --open-to-network and --projects and their refusals.
  // VEW-103: one more, grid seats's summary.
  // CMD-98: two more, grid batch's usage and summary.
  // CMD-116: one more, grid diff's refusal of a plan named twice.
  // CMD-81: one more, grid mark's --list and --replace.
  // CMD-149: 27 fewer, the command line keeps init, ci, check, areas, schedule, takeoff, diff, sheet, seats, preview and mcp.
  'packages/cli/src/command/main.ts': [55, 'command'],
  // CMD-149: the line each command that left the command line is refused with, and what it did.
  'packages/cli/src/command/moved.ts': [25, 'command'],
  // VEW-103: grid export --format map's refusals.
  // CMD-146: one more, the help of --detail on the commands that print a tool's answer.
  'packages/cli/src/command/options.ts': [10, 'command'],
  // CMD-85: one fewer, a base that names a base is read, and a chain that comes back is said from the message files.
  'packages/cli/src/command/plan.ts': [26, 'command'],
  // CMD-30: one more, the refusal of an invisible character.
  'packages/cli/src/command/planText.ts': [20, 'command'],
  // CMD-48: the reading commands' summaries, their --fail-on conditions and refusals.
  // QAR-22: two more, grid ci's summary and its --fail-on warn.
  // CMD-149: fifteen fewer, the commands that left the command line.
  // SHT-79: one more, grid part's summary.
  // SHT-90: one more, grid figures's summary.
  'packages/cli/src/command/read.ts': [23, 'command'],
  'packages/cli/src/command/scan.ts': [22, 'command'],
  'packages/cli/src/command/section.ts': [6, 'command'],
  // SHT-6: four more, the help of --scale, --paper, --floor and --room-sizes.
  // VEW-122: one more, the help of --view.
  // CMD-149: one more, the help of --detail on grid sheet.
  'packages/cli/src/command/sheet.ts': [15, 'command'],
  'packages/cli/src/command/tidy.ts': [1, 'command'],
  // WRT-57: one less, the count of problems now said from the messages.
  // CMD-30: one more, the refusal of a read-only plan.
  // LVL-21: two more, the file's stairs kept when the text writes none.
  // CMD-43: three more, the help of --from, --layers and --units.
  // WRT-75: one fewer, the refusal over a fit-out is in the message files now.
  // CNT-45: three more, the items the text's lines place and the kept ones that moved with their walls.
  // CNT-46: four more, the file's bays and ramps kept when the text writes none.
  // WRT-81: one fewer, the refusal over a plan with phases is in the message files now.
  // CMD-54: one more, the help of --dry-run.
  'packages/cli/src/command/write.ts': [37, 'command'],
  // ARE-18: one more, the agent's line for a way in across open sides.
  // LVL-57: one more, the agent key's slope clause, said only when a room has a sloping ceiling.
  'packages/cli/src/describe/card.ts': [16, 'agentForm'],
  'packages/cli/src/describe/facts.ts': [2, 'notYet'],
  'packages/cli/src/describe/walk.ts': [4, 'agentForm'],
  // CMD-7: three of its skill's paragraphs are in guide/paragraphs.ts now.
  // CMD-40: seven more, the package README's, which lists the resources and the pages.
  // CMD-145: one more, the package README's line on the pages that are not topics.
  'packages/cli/src/distribution/listing.ts': [85, 'developer'],
  'packages/cli/src/distribution/zip.ts': [1, 'developer'],
  // VEW-26: three more, the refusals of fit with distance and of fit=room with no room, and a room's outline.
  'packages/cli/src/draw/cameraAsk.ts': [15, 'agent'],
  'packages/cli/src/draw/canvas.ts': [1, 'developer'],
  'packages/cli/src/draw/drawPlan.ts': [2, 'developer'],
  // VEW-122: the floor views file's problems and a floor view's refusals in grid draw and grid sheet.
  'packages/cli/src/draw/floorViews.ts': [10, 'command'],
  'packages/cli/src/draw/drawStill.ts': [2, 'developer'],
  // VEW-62: the refusals of grid_view's out.
  'packages/cli/src/draw/pictureFiles.ts': [2, 'agent'],
  // CMD-43: a DXF or IFC drawing read into rooms text, its refusals, notes and answer, as the scan's are.
  'packages/cli/src/drawing/dxf.ts': [25, 'notYet'],
  'packages/cli/src/drawing/fromDrawing.ts': [20, 'notYet'],
  'packages/cli/src/drawing/ifc.ts': [11, 'notYet'],
  'packages/cli/src/drawing/step.ts': [11, 'notYet'],
  'packages/cli/src/drawing/toRooms.ts': [9, 'notYet'],
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/addOpening.ts': [3, 'notYet'],
  // WRT-73: the receipts and refusals of marking phases.
  'packages/cli/src/edit/phaseMarks.ts': [18, 'notYet'],
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/addRoom.ts': [6, 'notYet'],
  // WRT-18: the refusal of a side move that does not fit, and the move that does.
  // CNT-44: the fill's receipts and refusals.
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/fill.ts': [20, 'notYet'],
  // CNT-43: +1, the item at the size given.
  // CNT-61: two more, a list's receipt and an id an entry before it holds.
  'packages/cli/src/edit/place.ts': [14, 'notYet'],
  // WRT-38: seven more, the receipt and refusals of one wall's thickness.
  // WRT-59: one more, a plan with nothing to mirror or turn.
  // WRT-73: one more, a mirror's line when it keeps the north.
  // CMD-50: two fewer, a side named as rooms text names it is refused from the message files.
  // CNT-60: party walls and neighbours changed, their receipts and refusals.
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/context.ts': [7, 'notYet'],
  // MSG-37: one fewer, a figure said in the display units splits a literal.
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/edits.ts': [32, 'notYet'],
  // WRT-59: the notes an edit caused, opening its answer.
  'packages/cli/src/edit/caused.ts': [1, 'notYet'],
  'packages/cli/src/edit/merge.ts': [32, 'notYet'],
  // CMD-65: buildings, flats or rooms moved: the receipt and the refusals.
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/move.ts': [1, 'notYet'],
  // ARE-92: massing outlines reshaped, its receipt and refusals.
  'packages/cli/src/edit/outline.ts': [10, 'notYet'],
  'packages/cli/src/edit/types.ts': [18, 'notYet'],
  // CNT-78: a wall type on one stretch of a wall or one room's side: its receipts and refusals.
  'packages/cli/src/edit/wallStretch.ts': [16, 'notYet'],
  'packages/cli/src/edit/phases.ts': [8, 'notYet'],
  'packages/cli/src/edit/rename.ts': [5, 'notYet'],
  'packages/cli/src/edit/seat.ts': [5, 'notYet'],
  // CNT-65: seat rows laid out along a room's edge, their receipts and refusals.
  'packages/cli/src/edit/seatRows.ts': [29, 'notYet'],
  // CNT-41: the plot's and the site's things' receipts and refusals.
  // CNT-49: seven more, the ground on a slope set, said and refused.
  // VEW-88: eight more, the streets' names set, kept, dropped and refused.
  // VEW-91: fourteen more, a pond or lake added, moved, resized and removed, and its refusals.
  // LVL-30: five more, the breaklines' and pads' receipts and a level inside a pad not met.
  // ARE-95: the lots written, changed and taken out, and their refusals.
  // ARE-130: one more, a deck on piles or not, and piles in the resize refusal.
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/site.ts': [40, 'notYet'],
  'packages/cli/src/edit/lots.ts': [8, 'notYet'],
  // VEW-67: the trace image's receipts and refusals.
  'packages/cli/src/edit/trace.ts': [21, 'notYet'],
  // CNT-46: the bays' and the ramp's receipts and refusals.
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/parking.ts': [4, 'notYet'],
  'packages/cli/src/edit/split.ts': [19, 'notYet'],
  // WRT-101: a room cut from a corner, its receipts and refusals.
  'packages/cli/src/edit/cornerRoom.ts': [15, 'notYet'],
  // LVL-21: a stair's receipts and refusals.
  // LVL-35: fourteen more, a curved stair's and a stair kind's receipts, summary and refusals.
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/stairs.ts': [10, 'notYet'],
  // LVL-23: a building's receipts and refusals.
  'packages/cli/src/edit/buildings.ts': [9, 'notYet'],
  'packages/cli/src/edit/buildingEdits.ts': [31, 'notYet'],
  'packages/cli/src/edit/buildingParts.ts': [2, 'notYet'],
  // CNT-48: a typical room's usual fixtures set out in a room, its receipts and refusals.
  'packages/cli/src/edit/fixtureSets.ts': [10, 'notYet'],
  // CNT-61: rooms furnished with their usual sets, room by room, and its refusals.
  'packages/cli/src/edit/furnish.ts': [19, 'notYet'],
  // CNT-45: the items' receipts and refusals. CNT-47: two more, a row's receipt and its taken id.
  // CNT-52: one more, a point's receipt.
  // CNT-55: one more, how high an item hangs in its receipt.
  // CNT-70: lights put in every room or the rooms named, their receipt and refusals.
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/items.ts': [11, 'notYet'],
  'packages/cli/src/edit/lights.ts': [13, 'notYet'],
  // SHT-22: the receipts and refusals of placing writing on the drawing.
  'packages/cli/src/edit/annotate.ts': [7, 'notYet'],
  // CMD-99: the receipts and refusals of drawing a named flow.
  'packages/cli/src/edit/flows.ts': [23, 'notYet'],
  'packages/cli/src/edit/square.ts': [13, 'notYet'],
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/stretch.ts': [5, 'notYet'],
  // CMD-75: a zone marked in an open room, drawn anew or taken out, its answer and refusals.
  // CMD-79: zone lines across the plan, their answer and refusals.
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/cli/src/edit/zones.ts': [10, 'notYet'],
  'packages/cli/src/edit/zoneLines.ts': [11, 'notYet'],
  'packages/cli/src/export/projectExports.ts': [2, 'command'],
  // SHT-29: a side or a section's refusals of the options it does not take, and a file not written.
  'packages/cli/src/export/sideExport.ts': [10, 'command'],
  // VEW-83: a workbook's XML parts.
  'packages/cli/src/export/table.ts': [3, 'notWords'],
  // VEW-103: a robot map's YAML comments and its refusals of an origin and a size.
  'packages/cli/src/export/robotMap.ts': [4, 'notYet'],
  // ARE-73: one more, the refusal of a zone's width. SHT-83: one more, the refusal of sheets.smallestText,
  // in English as every other refusal of the firm's file is.
  'packages/cli/src/firm/standards.ts': [23, 'command'],
  // CMD-101: the figure packs: the answer of grid_measure what=figures, a pack file's refusals
  // and how a figure is named by its status, the packs folder's problems, and the invented samples' provenance.
  // CMD-30: one more, the refusal of a read-only file.
  // CMD-41: one more, a lock that is a folder.
  'packages/cli/src/fs/projectFiles.ts': [51, 'command'],
  // CNT-66: one fewer, the clear floor in front and at the sides said in one line.
  'packages/cli/src/library/answer.ts': [8, 'notYet'],
  'packages/cli/src/library/noPlan.ts': [1, 'notYet'],
  'packages/cli/src/library/office.ts': [6, 'notYet'],
  'packages/cli/src/fs/textEncoding.ts': [5, 'command'],
  // CMD-7: the guide for agents, its shared paragraphs and its two resources, written for the agent.
  // MSG-22: eighteen fewer, none moved: the uses table no longer nests a template in a template, which the count read as more.
  // CMD-40: the one-line descriptions of the documentation pages, as the tool server lists them.
  // VEW-73: one more, the 3D files page's.
  // VEW-80: two more, the plan-as-data page's.
  // CNT-64: two more, the page on using Grid from code's.
  // CMD-101: one more, the figure packs page's line.
  // CMD-90: two more, the sizes page's title and line.
  // QAR-12: one more, the architecture page's line.
  // CMD-145: one more, the room uses page's line.
  // CMD-150: one more, the git page's line. SHT-66 and QAR-22: four more, the construction set's and grid ci's pages.
  // SHT-79: one more, the drawing parts page's line.
  // SHT-82: two more, the composed sets page's title and line.
  'packages/cli/src/guide/docPages.ts': [38, 'agent'],
  // CNT-46: ten more, the car park's question.
  // CMD-63: eight more, the guide's section on structure and the site.
  // CMD-145: thirty-two fewer, the guide is one page now: the car park, site and raw-wall sections went, and the uses table is its own page.
  // CMD-150: one more, the git page in where to read more.
  // SHT-85: thirty-four more, the guide's "Your own set": its script, its two tables and the way to work.
  'packages/cli/src/guide/guide.ts': [126, 'agent'],
  // CMD-145: the topics of grid help and grid_help: the refusals and the lists.
  'packages/cli/src/guide/helpTopics.ts': [9, 'agent'],
  'packages/cli/src/guide/paragraphs.ts': [18, 'agent'],
  'packages/cli/src/guide/resources.ts': [3, 'agent'],
  // VEW-75: kind=eye's camera: where it stands and looks, its lens, tilt and perspective, and their refusals.
  // CNT-58: two more, toward by the compass once north is stated, or the drawing's top with none.
  'packages/cli/src/mcp/eyeAnswer.ts': [27, 'tools'],
  // VEW-124: kind=eye's words on the voids a room rises through, its rooflights and looking up.
  'packages/cli/src/mcp/eyeOverhead.ts': [4, 'tools'],
  // ARE-99: the free-floor route's, the walk along the walls' and the map of the ways' arguments and answers.
  // CMD-113: the corridors answer's refusals, lines and rule.
  'packages/cli/src/mcp/corridorsAnswer.ts': [7, 'tools'],
  'packages/cli/src/mcp/freeWalkAnswer.ts': [49, 'tools'],
  // SHT-33: grid_view's facade refusals of a mark but openings and of openings with no chains, and the line before its chains.
  'packages/cli/src/mcp/facadeChainAnswer.ts': [3, 'tools'],
  'packages/cli/src/mcp/projectTool.ts': [6, 'tools'],
  // CMD-71: nine more, the fields of the free wall and of a change of use.
  // VEW-96: one more, the preview's selection.
  // CMD-72: six more, a layout's arrangement, added rooms and the brief's lines met, missed and not printed.
  // CMD-74: one more, a door's across.
  // LVL-33: seven more, a module type's thicknesses, joint, areas each and its modules.
  // ARE-91: one more, the site's datums.
  // CNT-65: one more, the seats and their blocks.
  // WRT-97: two more, grid_record_taped's recorded and tolerance.
  // WRT-97: two more, grid_record_taped's fields.
  // CMD-75: two more, a zone and its desks and covers.
  // ARE-92: one more, the outlines' centre.
  // CMD-76: three more, the types that repeat.
  // CNT-67: three more, a fixture's set-out from the wall faces.
  // ARE-95: three more, the lots of a community and the houses on them.
  // ARE-97: one more, the description of headroomHeights.
  // ARE-111: one more, the description of a room's frontage in the room schedule.
  // ARE-116: one more, the description of the area table.
  // ARE-120: one more, grid_areas's grouped.
  // CMD-99: two more, the named flows and the doors they share.
  // WRT-107: five more, grid_mark_source's marks set, grid_mark_accessible's mark and its routes, and a taped
  // reading's corner and outside faces.
  // VEW-103: ten more, a robot map's fields.
  // CMD-86: eight more, what grid_diff_drawing answers.
  // CMD-133: three more, grid_marks' waiting, answered and cleared.
  // CMD-134: one more, a mark's ask.
  // CMD-131: three more, grid_read_back's readBack, notRead and unnamed.
  // CMD-155: five fewer, the read-back's readBack, notRead and unnamed, the DXF's dxfProfile and its sheets' fitsAt.
  // CMD-126: one more, columns as a count (grid_compare's options) or a list.
  // CMD-129: seven more, of=homes's fields.
  // CMD-94: three more, grid_count's thenBy, ratios and notNumbers.
  // CMD-132: one more, frenchAreas.
  // ARE-131: two more, grid_fit_on_site's tried and edges.
  // SHT-45: one more, the stacking diagram's field.
  // SHT-34: one more, a set of sections.
  // ARE-124: five more, the wall panels' corner, module, runs, sizes and runs off the module.
  // ARE-125: one more, an option's homes.
  // LVL-45: six more, a ramp's profile, its stretches and their fields.
  // CMD-124: two more, grid_sweep_rooms' variant and variants.
  // CMD-122: two more, a wish's document and drawn_otherwise.
  // VEW-123: one more, grid_export's redacted.
  // VEW-122: two more, grid_save_view's floorView and floorViews.
  // CMD-78: two more, the openings' compare and proposed.
  // CMD-116: one more, grid_diff's floorMotions.
  // CMD-79: four more, grid_zone_lines' answer fields.
  // CMD-120: three more, a turning ramp's edges, inner and outer.
  // CMD-89: one more, what mixChange holds.
  // CMD-96: two more, the floor the furniture takes and what was taken off.
  // CMD-97: two more, the descriptions of grossSureness and of sureness's reasons.
  // CNT-69: three more, the descriptions of grid_takeoff's hollows, coping and lining.
  // CNT-73: ten more, the fields of a run's units and its worktop's cut list.
  // ARE-124: four more, the wall panels' module, runs, sizes and runs off the module (its corner rule is in WRT-107's corner).
  // ARE-125: one more, an option's homes.
  // QAR-22: three more, grid_ci's fails, pass and warns.
  'packages/cli/src/mcp/outputFields.ts': [575, 'tools'],
  // ARE-67: eight more, the seats, desks and covers keys' help.
  // ARE-69: thirty more, the description and schema of totals, scopes, the three figures and add, remove and update.
  // CNT-66: two more, what the bed side and bed foot figures' values are.
  // ARE-98: three more, the reach wish's fields.
  // ARE-106: one more, the in-line wish's openings.
  // ARE-119: ten more, the schema of a room's fixtures, door to a room, people and the window sill.
  // CMD-130: two more, the gross area figure and its shared_coefficient.
  // CMD-128: three more, a bay target's floor and kind.
  // CMD-129: four more, the target mix's arguments.
  // LVL-41: three more, the lift car figure's value, depth and door.
  // ARE-122: three more, the brief's total area and where the difference goes.
  // SHT-42: one more, the clear_height figure's value.
  // CMD-122: two more, a wish's document and drawn_otherwise.
  // CMD-110: one more, the footprint's bound.
  // CMD-119: three more, the place and size-order wishes' fields.
  'packages/cli/src/mcp/briefTool.ts': [127, 'tools'],
  // CMD-91: grid_change_rooms, one change over many rooms.
  'packages/cli/src/mcp/batchTool.ts': [18, 'tools'],
  // CMD-44: five more, the descriptions of since, to, show, who and note and the change log.
  // CMD-82: two more, stage's description and its refusal beside since.
  // CMD-86: grid_diff_drawing, the plan against a DXF or IFC drawing.
  'packages/cli/src/mcp/diffTools.ts': [31, 'tools'],
  'packages/cli/src/mcp/drawingDiffTool.ts': [12, 'tools'],
  // ARE-60: two more, grid_rename_room's conditioned.
  // CNT-43: +7, grid_place_item's own figures and the width-and-depth refusal.
  // CNT-44: 23 more, grid_fill_room's help.
  // CMD-50: one more, grid_stretch's help on a building turned on the drawing.
  // CNT-61: six more, grid_place_item's list of entries and its refusals.
  // CNT-63: five more, items and item_kinds on the merge, split and rename and their help.
  // CMD-67: five more, the help of grid_add_room's outdoor arguments.
  // CMD-69: six more, the rename's change of use with the rooms knocked in, the ensuites and doors.
  // WRT-109: five more, grid_add_opening's count, every, margins and floors.
  // CMD-135: six more, split at a place along a curve and a room built along one.
  // WRT-101: six more, grid_split_room's corner help and its refusals.
  'packages/cli/src/mcp/editTools.ts': [181, 'tools'],
  // WRT-74: grid_set_facts, its help and its argument checks.
  'packages/cli/src/mcp/factsTool.ts': [13, 'tools'],
  // CNT-51: grid_set_finishes, its help and its argument checks.
  'packages/cli/src/mcp/finishesTool.ts': [23, 'tools'],
  // WRT-75: grid_start_fit_out, its help, its arguments and its refusals.
  'packages/cli/src/mcp/fitOutTool.ts': [13, 'tools'],
  // VEW-122: grid_save_view's floor view: its arguments, answer and refusals.
  'packages/cli/src/mcp/floorViewSave.ts': [15, 'tools'],
  // CMD-60: grid_copy_plan, its help, its arguments, its answer and its refusals.
  'packages/cli/src/mcp/copyTool.ts': [14, 'tools'],
  // CMD-124: grid_sweep_rooms, its description, arguments, refusals and answer lines.
  'packages/cli/src/mcp/sweepTool.ts': [22, 'tools'],
  // CMD-42: grid_set, its help and its argument checks.
  // WRT-79: two more, the roof argument and its refusal.
  // LVL-29: six more, the roofPart argument, its refusals and the overhang in the roof argument.
  // LVL-31: six more, roofOver's description and its refusals.
  // WRT-102: grid_rename_id, its description and arguments.
  'packages/cli/src/mcp/setTool.ts': [28, 'tools'],
  'packages/cli/src/mcp/renameIdTool.ts': [8, 'tools'],
  // ARE-14: grid_areas' outdoor_rules argument, its schema and its checks.
  // ARE-96: four more, the into and measured_to fields' descriptions and refusals.
  // CMD-133: two more, the page's mark and unmark.
  'packages/cli/src/mcp/previewTools.ts': [46, 'tools'],
  // CMD-133: grid_marks, its description, arguments, answers and refusals, and the page's mark argument.
  // CMD-134: three more, the page's ask argument and a request in grid_marks' description.
  'packages/cli/src/mcp/marksTool.ts': [22, 'tools'],
  // CMD-133: the marks in words for the agent, and the refusals of a mark, an id or an answer.
  // CMD-134: one more, what a request asks the agent to do.
  'packages/cli/src/personMarks/change.ts': [9, 'tools'],
  // CMD-134: a drag turned into a request, its words and refusals.
  'packages/cli/src/personMarks/ask.ts': [16, 'tools'],
  'packages/cli/src/personMarks/record.ts': [9, 'tools'],
  // CMD-7: its instructions' paragraphs are in guide/paragraphs.ts now.
  'packages/cli/src/mcp/protocol.ts': [14, 'agent'],
  // ARE-14: one more, grid_areas' description of the party walls, free floor and outdoor_rules.
  // CNT-19: one more, grid_takeoff's description of the parking bays and the ramps.
  // CNT-20: two more, the place tool and the library in the tools' descriptions.
  // ARE-18: two more, why a route's walked length is not given.
  // VEW-19: two more, grid_view's roof argument and its answer naming the stated roof.
  // WRT-43: three more, grid_view's refusal of a room in no view, saying why it was left out.
  // ARE-53: one more, the line of a measure that runs through a wall.
  // VEW-62: five more, grid_view's out argument, its description and its refusals.
  // ARE-60: one more, grid_areas' area under air.
  // WRT-74: one more, grid_fields' line on how facts are set.
  // CNT-45: five more, the kinds fixture and furniture, the items grid_view draws and of=fixtures.
  // CNT-49: one more, the facade's ground falling along the face.
  // VEW-74: nineteen more, grid_view's floor=all, crop of several parts, crop_box, margin and their refusals.
  // ARE-68: seven more, the lettable, people, as_written and frontage arguments and frontage's refusals.
  // CNT-51: four more, the take-off's and the finishes schedule's bands and faces.
  // CNT-52: two more, grid_schedule of=items' lines.
  // VEW-76: five more, grid_view's looks for people in its description, its look argument and its answer.
  // VEW-75: one more, kind=eye's at, look_at and perspective arguments and its refusal of from; its answer moved to eyeAnswer.ts.
  // VEW-78: one more, the eye view's room with no glazed door.
  // MSG-35: one more, the route measure's travel distance and nearest exit.
  // MSG-34: thirty-four fewer, grid_areas' and grid_schedule's lines in the message files.
  // ARE-73: one more, what=activity's per_kind and all arguments.
  // ARE-75: seven more, what the state argument means on grid_areas, grid_schedule, grid_find and grid_describe.
  // CNT-58: five more, grid_view's sun and the light the model is lit by.
  // ARE-77: one more, the buried slab's row of the take-off's spreadsheet.
  // ARE-78: one fewer, the refusal of a route between floors.
  // VEW-85: one more, grid_view's with_site.
  // VEW-87: twelve more, grid_view's format, width, scale and aspect, their refusals and the svg line.
  // SHT-27: one more, grid_view's line for the access marks.
  // ARE-81: six more, a route from a point or a farthest point: floor, start and their refusals.
  // VEW-91: two more, grid_measure's levels and its refusal.
  // WRT-90: one more, a site thing measured that cannot be drawn.
  // VEW-93: five more, grid_view's look=presentation, its two refusals and its answer's lines.
  // ARE-89: three more, grid_measure's vehicle and gap and the refusal of from without to for lanes.
  // CMD-74: four more, the through fields and across in grid_find's, grid_count's and grid_schedule's descriptions and across refused.
  // CMD-76: one more, grid_areas' by=type argument.
  // CMD-76: the types schedule's CSV head.
  // CNT-67: five more, grid_schedule's of=setout and of=fixtures words, and grid_view's setout mark and its line.
  // LVL-44: one more, the description of grid_areas' stairs.
  // ARE-97: two more, grid_areas' headroom argument and its refusal.
  // ARE-98: one more, grid_measure's table of routes.
  // ARE-106: one more, the refusal of a sightline with no opening.
  // ARE-108: four more, the descriptions of a flat type's keys and of the staff bedrooms.
  // ARE-110: one more, grid_describe's word on the brief's open and assumed lines.
  // ARE-113: one more, grid_measure's pointer to what=exits.
  // ARE-120: one more, grid_areas by kind or zone in its description.
  // CMD-101: one more, grid_measure what=figures's refusal of a name that is no sample pack.
  // VEW-99: one more, grid_view's colours refused without a fact to colour by.
  // VEW-105: two more, grid_view's paper and the longer paper_scale description.
  // VEW-113: two more, grid_view's wall argument and the refusal of an elevation with no room or wall.
  // WRT-110: eight more, grid_describe's floor and room with as=rooms, the refusal of room alone, and the flat
  // schedule's products and variants described.
  // CMD-130: one more, grid_areas' shared_coefficient.
  // CMD-94: five more, grid_count's then_by and per, their refusals and the text a sum did not add, less the colour lines moved to quantities/colourBy.ts.
  // CMD-132: one more, grid_areas' line on France's areas.
  // ARE-121: one more, grid_measure's targets for sight.
  // SHT-45: two more, grid_view's refusal of a section's or a facade's colour and a facade's line coloured by use.
  // MSG-49: one more, grid_describe's length=front.
  // VEW-116: one more, the labels switch on grid_view.
  // SHT-57: one more, grid_view's facade opening figures.
  // CMD-80: one more, grid_compare's description of the one brief.
  // CMD-80: grid_compare's one brief for every option: its argument, refusals and lines.
  // CMD-108: four more, grid_describe's floors and its refusals, grid_areas' floors with by=type.
  // LVL-55: fourteen more, grid_schedule of=lifts' argument, refusals and answer.
  // CNT-69: one more, the description of a hollow's water in grid_takeoff.
  // ARE-123: one more, grid_measure's against.
  // ARE-124: three more, grid_takeoff's for=panels, module and corner.
  // ARE-127: nine more, grid_measure's what=loop, deadends and carry, the length argument and their refusals.
  // ARE-135: two more, grid_areas' three options (exclude_under, outdoor_factor, share_common) less shared_coefficient.
  'packages/cli/src/mcp/readTools.ts': [530, 'tools'],
  'packages/cli/src/mcp/repeatsAnswer.ts': [1, 'tools'],
  'packages/cli/src/mcp/sharedBriefAnswer.ts': [16, 'tools'],
  // VEW-85: grid_view kind=site's answer.
  // VEW-88: one fewer, the street edges' line now names each street.
  // VEW-118: grid_view kind=roof's answer.
  'packages/cli/src/mcp/roofAnswer.ts': [22, 'tools'],
  'packages/cli/src/mcp/siteAnswer.ts': [21, 'tools'],
  // CMD-82: the stage argument, and the stages of the work set and listed.
  'packages/cli/src/mcp/stageArg.ts': [2, 'tools'],
  // SHT-45: grid_view kind=stack's answer.
  'packages/cli/src/mcp/stagesTools.ts': [53, 'tools'],
  'packages/cli/src/mcp/stackAnswer.ts': [15, 'tools'],
  // ARE-75: the state argument the reading tools share, and grid_view's demolition and proposed plans.
  'packages/cli/src/mcp/stateArg.ts': [2, 'tools'],
  // CMD-114: plan_json, the plan given as data to the reading tools, and its refusals.
  'packages/cli/src/mcp/planDataArg.ts': [9, 'tools'],
  // ARE-75: the head of the area table of the work as CSV.
  'packages/cli/src/mcp/phaseAreasAnswer.ts': [1, 'tools'],
  // WRT-110: grid_write_rooms's mode and its patch output, described.
  'packages/cli/src/mcp/patchRooms.ts': [4, 'tools'],
  // WRT-110: grid_start_homes, its arguments, refusals and answer.
  'packages/cli/src/mcp/startHomesTool.ts': [27, 'tools'],
  // ARE-73: grid_measure what=activity's per_kind argument and its refusals.
  'packages/cli/src/mcp/activityArg.ts': [7, 'tools'],
  // CNT-27: thirteen more, grid_count's rooms left out and its stairs argument, the schedule's rows in no total.
  // VEW-26: fourteen more, grid_view's fit and tile arguments, its answers saying what the picture was framed
  // to and that a long floor is drawn in pieces, and the refusals of a piece the floor does not have.
  // ARE-27: one more, grid_check's word on the brief's missed figures.
  // ARE-21: one more, the nearest way out and the others.
  'packages/cli/src/mcp/reportTool.ts': [30, 'tools'],
  // QAR-22: grid_ci's description and its findings' fields.
  // SHT-85: one more, the sentence pointing to grid_compose and grid_part.
  'packages/cli/src/mcp/ciTool.ts': [15, 'tools'],
  // SHT-82: grid_compose's description and its arguments' and answers' descriptions.
  // SHT-85: one more, the sentence pointing to grid_part and grid_ci.
  'packages/cli/src/mcp/composeTool.ts': [22, 'tools'],
  // CMD-153: grid_issue's description and its arguments' and answers' descriptions.
  'packages/cli/src/mcp/issueTool.ts': [13, 'tools'],
  // CMD-41: based_on's description and planRevision's.
  // CMD-44: one more, the description of who.
  'packages/cli/src/mcp/revisions.ts': [3, 'tools'],
  // ARE-107: the arguments and refusals of a route kept out of rooms and of compared routes.
  'packages/cli/src/mcp/routeAround.ts': [10, 'tools'],
  // ARE-132: the speed argument of a route across the site.
  'packages/cli/src/mcp/siteRouteAnswer.ts': [1, 'tools'],
  // VEW-89: one more, the line before a section's dimension chains.
  // ARE-98: the table of routes' arguments on grid_measure.
  // SHT-45: one more, the line on a section's rooms filled by use.
  // SHT-34: a set of sections' answer, its first line, and grid_view's cuts.
  'packages/cli/src/mcp/sectionAnswer.ts': [8, 'tools'],
  'packages/cli/src/mcp/routeTableAnswer.ts': [8, 'tools'],
  // VEW-113: grid_view kind=elevation's answer and refusals.
  'packages/cli/src/mcp/interiorAnswer.ts': [14, 'tools'],
  'packages/cli/src/mcp/sectionSetAnswer.ts': [4, 'tools'],
  'packages/cli/src/mcp/sectionSetArg.ts': [10, 'tools'],
  'packages/cli/src/mcp/seenTool.ts': [15, 'tools'],
  // CMD-118: the review notes tool's description, arguments and answers.
  'packages/cli/src/mcp/reviewTool.ts': [36, 'tools'],
  // CMD-38: two more, the rooms grammar resource's title and description.
  // MSG-34: one more, the refusal of a language that is no language tag.
  // MSG-39: one fewer, that refusal is gone.
  'packages/cli/src/mcp/serveTools.ts': [3, 'tools'],
  // CMD-38: the whole rooms grammar, by topic, for the agent.
  // WRT-74: one more, the example of a room line with its number and facts.
  // CNT-41: four more, the site's lines.
  // LVL-21: three more, the stairs' topic.
  // WRT-75: three more, the fit-out's topic; LVL-22: six more, the turned floors topic.
  // CNT-45: seven more, the items' topic.
  // CNT-46: eight more, the parking topic. CNT-47: three more, the rows topic and the item kinds.
  // SHT-22: eight more, the topic of writing on the drawing.
  // WRT-79: nine more, the roofs and columns topics and the plinth line.
  // WRT-81: eight more, the phases topic.
  // LVL-29: one more, the brise-soleil line in the roofs example.
  // WRT-94: twelve more, the topic of homes on several floors.
  // WRT-95: fourteen more, the topic of units inside units.
  // WRT-96: four more, the topic of rows of rooms.
  // WRT-97: nine more, the survey topic: taped lengths and walls placed by their face.
  // WRT-107: five more, the survey topic's mark, accessible and taped example lines.
  // WRT-116: three more, the free curves topic and its example lines.
  'packages/cli/src/mcp/roomsGrammar.ts': [202, 'tools'],
  // CNT-46: grid_place_bays and grid_add_ramp, their descriptions, arguments and refusals.
  // LVL-33: grid_place_modules's description, its arguments and the refusal of a count that is not whole.
  // LVL-35: one more, a ramp people walk up in grid_add_ramp's description.
  // LVL-45: two more, grid_add_ramp's profile and its refusal.
  // CMD-107: one more, use in grid_add_ramp.
  'packages/cli/src/mcp/parkingTools.ts': [55, 'tools'],
  'packages/cli/src/mcp/moduleTools.ts': [24, 'tools'],
  // VEW-103: grid_map, a robot map: its description, arguments, refusals and answer.
  'packages/cli/src/mcp/mapTool.ts': [32, 'tools'],
  // SHT-79: grid_part, a drawing part: its description, arguments, the layers' refusals and its answer's fields.
  // SHT-80: fifteen more, the other kinds' arguments, layers and refusals.
  // SHT-81: six more, the set's kinds, type and junction.
  // SHT-85: one more, the sentence pointing to grid_compose and grid_ci.
  'packages/cli/src/mcp/partTool.ts': [51, 'tools'],
  // SHT-90: grid_figures, the key figures: its description and its answer's fields.
  'packages/cli/src/mcp/figuresTool.ts': [17, 'tools'],
  // CNT-41: grid_set_site and grid_change_site, their descriptions, arguments and refusals.
  // CNT-49: ten more, the ground on a slope in grid_set_site's help, arguments and refusals.
  // CNT-50: two more, the site's address and its own name.
  // VEW-88: two more, street_names's help and its refusal.
  // VEW-91: seven more, a pond's or lake's arguments in grid_change_site.
  // WRT-90: two more, the rest of the ground's kinds and what measures them.
  // LVL-30: five more, the breaklines and pads arguments, their refusals and the tool's words on them.
  // ARE-89: two more, a lane's direction and vehicle.
  // ARE-90: eight more, the garden's levels in grid_change_site.
  // ARE-95: grid_lots and grid_set_lots, their arguments and refusals.
  // ARE-129: one fewer, north refused with the others in northArg.ts; the canopy's words.
  // ARE-130: one more, a deck's piles.
  'packages/cli/src/mcp/siteTools.ts': [86, 'tools'],
  'packages/cli/src/mcp/lotTools.ts': [41, 'tools'],
  // ARE-131: grid_fit_on_site, its arguments, its refusals and its picture's line.
  'packages/cli/src/mcp/siteFitTool.ts': [23, 'tools'],
  // CNT-60: grid_set_party_wall and grid_change_neighbour.
  // SHT-44: three more, the underpinning, base and footing arguments.
  'packages/cli/src/mcp/contextTools.ts': [32, 'tools'],
  // CNT-50: grid_set_plan, its description, arguments and refusals.
  // ARE-129: one fewer, north refused with the others in northArg.ts.
  'packages/cli/src/mcp/planTool.ts': [21, 'tools'],
  // ARE-129: north as a true-north bearing, its argument and its refusal.
  'packages/cli/src/mcp/northArg.ts': [2, 'tools'],
  // LVL-21: grid_add_stair and grid_change_stair, their descriptions, arguments and refusals.
  // LVL-35: four more, the kind, centre and sweep arguments and the descriptions' words for them.
  // WRT-97: grid_record_taped, its description, arguments and refusals.
  'packages/cli/src/mcp/stairTools.ts': [32, 'tools'],
  'packages/cli/src/mcp/tapedTool.ts': [22, 'tools'],
  // WRT-105: grid_group_flat, rooms already written grouped into a flat.
  'packages/cli/src/mcp/flatTool.ts': [13, 'tools'],
  // WRT-107: grid_mark_source, where values came from, its description, arguments and refusals.
  'packages/cli/src/mcp/markTool.ts': [16, 'tools'],
  // WRT-107: grid_mark_accessible, the rooms and routes that need to be accessible.
  'packages/cli/src/mcp/accessibleTool.ts': [16, 'tools'],
  // CMD-90: grid_write_sizes and grid_sizes, their descriptions, arguments, answers and refusals.
  // WRT-108: grid_add_extension, its description and arguments.
  'packages/cli/src/mcp/sizesTool.ts': [43, 'tools'],
  'packages/cli/src/mcp/extensionTool.ts': [21, 'tools'],
  // CNT-58: the sun's arguments, their help and refusals.
  'packages/cli/src/mcp/sunArgs.ts': [12, 'tools'],
  // ARE-105: what=capacity, its line in grid_measure's description, its arguments and refusals.
  // VEW-99: the person's colours for colour by a fact: their description, refusals and the answer's line.
  'packages/cli/src/mcp/capacityMeasure.ts': [11, 'tools'],
  // VEW-139: one more, the answer's line on the plan's own colours.
  'packages/cli/src/mcp/colourMap.ts': [7, 'tools'],
  // VEW-139: grid_set_colours, its description, arguments and refusal, and its change's receipts and refusals.
  'packages/cli/src/mcp/paletteTool.ts': [8, 'tools'],
  'packages/cli/src/edit/palettes.ts': [4, 'notYet'],
  // CMD-141: grid_set_buildups, its description and arguments, and its change's receipts and refusals.
  // SHT-70: two more each, grid_set_buildups' examples: its description and argument, and the receipts of the examples added and kept.
  'packages/cli/src/mcp/buildUpsTool.ts': [20, 'tools'],
  'packages/cli/src/edit/buildUps.ts': [28, 'notYet'],
  // LVL-23: grid_set_building, its description, arguments and answer.
  // CMD-91: one more, grid_add_storey on a plan with no building record.
  'packages/cli/src/mcp/buildingTools.ts': [56, 'tools'],
  // LVL-24: grid_set_levels, its description and arguments.
  'packages/cli/src/mcp/levelsTool.ts': [10, 'tools'],
  // ARE-91: grid_set_datums, its description, arguments and refusals.
  'packages/cli/src/mcp/datumsTool.ts': [11, 'tools'],
  'packages/cli/src/mcp/linkTools.ts': [13, 'tools'],
  // CMD-65: grid_move, its description, arguments and refusals.
  'packages/cli/src/mcp/moveTool.ts': [10, 'tools'],
  // WRT-96: grid_respace_row, its description, arguments and refusals.
  // ARE-92: grid_shape_outline, its description and arguments.
  // ARE-104: grid_set_door_state, its description and arguments.
  'packages/cli/src/mcp/roomRowTool.ts': [15, 'tools'],
  'packages/cli/src/mcp/outlineTool.ts': [11, 'tools'],
  'packages/cli/src/mcp/doorStateTool.ts': [7, 'tools'],
  // CNT-45: the item tools' help and refusals. CNT-47: twelve more, the row and side-clearance arguments. CNT-48: two more, a typical room's usual fixtures.
  // CNT-52: one more, the facts argument's help.
  // CNT-55: one more, the elevation argument's help.
  // CNT-61: eleven more, grid_furnish_rooms.
  // CNT-65: twenty-four more, grid_lay_seats.
  // CNT-68: four more, the shelves and double_sided arguments' help and refusals.
  // CNT-70: eight more, grid_add_item's lights in every room, its every_room and rooms and their refusals.
  // CNT-73: two more, grid_add_item's run argument and its line in the description.
  // CNT-77: five more, the deck's arguments' help and the steps_width refusal.
  // WRT-124: two more, the descriptions of corner and gap.
  'packages/cli/src/mcp/itemTools.ts': [125, 'tools'],
  // ARE-68: the lettable_uses, lettable_tenures and people arguments and the brief's people schema.
  'packages/cli/src/mcp/lettableArgs.ts': [7, 'tools'],
  // ARE-120: grid_areas's by argument.
  'packages/cli/src/mcp/areasByAnswer.ts': [2, 'tools'],
  // SHT-22: grid_annotate, its description, arguments and refusals.
  'packages/cli/src/mcp/annotateTool.ts': [23, 'tools'],
  // CMD-99: grid_draw_flow, its description, arguments and refusals.
  'packages/cli/src/mcp/flowTool.ts': [13, 'tools'],
  // VEW-67: the trace image's tool.
  'packages/cli/src/mcp/traceTool.ts': [26, 'tools'],
  // WRT-36: grid tidy on the tool server, its description, arguments, answer and refusals.
  'packages/cli/src/mcp/tidyTool.ts': [15, 'tools'],
  // VEW-83: a table written as a file: its refusals of floor all, out, state and an unknown tool.
  'packages/cli/src/mcp/tableExport.ts': [5, 'tools'],
  // MSG-24: grid_words, its description, arguments, answers, refusals and the hint other answers add.
  // MSG-39: two fewer, the hint other answers add moved to mcp/closingLine.ts.
  'packages/cli/src/mcp/wordsTool.ts': [29, 'tools'],
  // CMD-72: the options sheet's answer and refusal.
  'packages/cli/src/mcp/optionsSheetAnswer.ts': [3, 'tools'],
  // MSG-39: the two wordings of that hint, moved from wordsTool.ts.
  'packages/cli/src/mcp/closingLine.ts': [2, 'tools'],
  // MSG-33: one more, the head of a refusal that lists every fault of a call.
  // CNT-61: two more, an entry of a list argument refused.
  // SHT-38: one more, a scale argument's text that is too long.
  // CMD-146: one more, the description of the detail argument every tool takes.
  'packages/cli/src/mcp/toolkit.ts': [32, 'agent'],
  // CMD-39: the whole and page arguments every tool takes, and left_out in the output schemas.
  'packages/cli/src/mcp/budget.ts': [3, 'agent'],
  // MSG-34: the description of the language every tool takes.
  'packages/cli/src/mcp/answerLanguage.ts': [1, 'tools'],
  // WRT-73: the three phase tools, their arguments and refusals.
  // CMD-88: seven more, grid_rebuild_wall's description and arguments.
  'packages/cli/src/mcp/phaseTools.ts': [33, 'tools'],
  // CMD-44: grid_undo and grid_restore, their descriptions and argument schemas.
  'packages/cli/src/mcp/versionTools.ts': [13, 'tools'],
  // CMD-52: grid_help, its description, argument, answers and refusal; the tool groups and the refusals of --tools.
  // CMD-145: three more, the topic argument's words and its refusals.
  'packages/cli/src/mcp/helpTool.ts': [22, 'tools'],
  // CMD-129: of=homes's output schema and CSV columns.
  'packages/cli/src/mcp/homesAnswer.ts': [3, 'tools'],
  'packages/cli/src/mcp/toolGroups.ts': [8, 'tools'],
  // VEW-122: two more, a floor view in the description and the refusal of a camera view of its name.
  'packages/cli/src/mcp/viewTool.ts': [17, 'tools'],
  // CMD-75: grid_mark_zone's description, arguments and refusals.
  // CMD-79: grid_zone_lines's description, arguments and refusals.
  'packages/cli/src/mcp/zoneTool.ts': [19, 'tools'],
  'packages/cli/src/mcp/zoneLinesTool.ts': [24, 'tools'],
  // SHT-6: eight more, grid_sheet's layout drawing, its arguments and its refusals.
  // WRT-38: six more, grid_change_wall's description and arguments.
  // CMD-38: three more, roomsFile's description and refusal, and what rooms text writes.
  // SHT-20: two more.
  // VEW-62: one more, grid_sheet's pictures of the pages.
  // WRT-73: six more, the phase rules, the correction argument and its note, and keep_north.
  // VEW-64: one more, the floors an export holds.
  // CMD-43: six more, the from, layers and units arguments and their refusals.
  // VEW-72: three more, grid_export's scale and out and a file out cannot write.
  // VEW-73: three more, grid_export's 3D files and its roofs and arcSegments.
  // VEW-80: one more, grid_export's description of the geometry as data.
  // ARE-75: one more, grid_export's state.
  // CNT-58: two more, grid_export's sun and its refusal for another format.
  // VEW-82: three more, grid_export's glb for a game engine and its doors and walls.
  // VEW-83: nine more, grid_export's tables: what, units, decimal, their refusals and the answer.
  // CMD-54: three more, grid_write_rooms's dry_run, its description and its refusal.
  // SHT-27: one more, grid_sheet's layout access.
  // CMD-72: ten more, arrangement, floors and options on grid_write_rooms and layout options on grid_sheet.
  // CMD-72: two more, a layout's floors and the rooms an option could not keep, as counts.
  // ARE-93: three more, grid_change_opening's door on a hillside, onto_ground and front.
  // ARE-117: one more, grid_export's walkable.
  // VEW-102: one more, grid_export's description of what a glb says it holds.
  // VEW-102: the descriptions of a GLB's contents' fields in grid_export's answer.
  // VEW-103: three more, grid_export's format map and its refusals.
  // VEW-107: one more, grid_export's colliders.
  // CMD-91: two more, grid_change_opening's openings and floor.
  // WRT-110: two more, grid_write_rooms's mode and its refusal beside layout, scan or from.
  // VEW-119: one more, grid_change_opening's set.
  // SHT-32: one more, grid_sheet's layout works.
  // VEW-126: one more, grid_export's usdz.
  // CMD-135: five more, a wall curved by a bulge or moved round its centre.
  // SHT-30: two more, the spacing of a glazed wall's members on grid_change_type.
  // SHT-29: eight more, grid_export's side, cut and toward, its description and refusals.
  // SHT-38: two more, grid_sheet's refusals of a scale given as text.
  // SHT-64: two more, grid_sheet's include and its refusal.
  // VEW-116: one more, the labels switch on grid_sheet.
  // VEW-121: one more, grid_export's schema.
  // VEW-123: one more, grid_export's redact.
  // VEW-125: two more, grid_export's profile and seats.
  // WRT-100: one more, the dry run's closing line.
  // VEW-122: two more, grid_sheet's view and its refusal beside floor.
  // CMD-93: one more, grid_move_room_side's only.
  // CNT-78: nine more, grid_change_type's room, side, wall and stretch, their line in its description and their refusals.
  'packages/cli/src/mcp/writeTools.ts': [262, 'tools'],
  'packages/cli/src/mcp/glbContents.ts': [9, 'tools'],
  // WRT-100: dry_run's one description.
  'packages/cli/src/mcp/dryRun.ts': [1, 'tools'],
  'packages/cli/src/occupancy/occupancy.ts': [16, 'notYet'],
  // CMD-68: the tool server over HTTP: its refusals of an address, a request, a session or a project.
  'packages/cli/src/mcp/http.ts': [21, 'agent'],
  'packages/cli/src/preview/localServer.ts': [6, 'agent'],
  'packages/cli/src/preview/record.ts': [4, 'command'],
  // LVL-41: one fewer, the lift's car and doors now come from the message files.
  // CMD-107: two more, a ramp's note in the access answer.
  'packages/cli/src/quantities/access.ts': [48, 'notYet'],
  'packages/cli/src/quantities/areaRanges.ts': [1, 'notYet'],
  // ARE-135: the options' refusals of a number out of range, and the words of the one share of outdoor space.
  'packages/cli/src/quantities/areaOptions.ts': [4, 'notYet'],
  'packages/cli/src/quantities/areas.ts': [9, 'notYet'],
  // ARE-94: six, the refusals of a boundary edge named as a measure's target.
  // ARE-102: two fewer, the new floor's rule and words now come from the message files.
  // CMD-94: the colouring by a field grid_view and grid draw share, its ramp's line.
  // CMD-87: two more, the rule and the line of infill taken out of blocked-up openings.
  'packages/cli/src/quantities/boundaryEdge.ts': [6, 'notYet'],
  'packages/cli/src/quantities/change.ts': [27, 'notYet'],
  'packages/cli/src/quantities/colourBy.ts': [4, 'tools'],
  'packages/cli/src/quantities/compare.ts': [25, 'notYet'],
  // CNT-31: three more, the roof edges' rule and line and why a roof is left out.
  'packages/cli/src/quantities/estimate.ts': [42, 'notYet'],
  'packages/cli/src/quantities/finishes.ts': [2, 'notYet'],
  'packages/cli/src/quantities/facing.ts': [28, 'notYet'],
  'packages/cli/src/quantities/fitMargins.ts': [6, 'notYet'],
  // ARE-14: the free floor rule is one of the area measures now, in the message files.
  'packages/cli/src/quantities/fixtures.ts': [1, 'notYet'],
  // ARE-99: where a free-floor walk starts and ends, and why there is none, as data.
  'packages/cli/src/quantities/freeWalk.ts': [8, 'notYet'],
  // ARE-68: the refusals of a figure for who the building is for, in the call and the brief.
  'packages/cli/src/quantities/lettable.ts': [6, 'agent'],
  // MSG-34: two fewer, the storeys line in the message files.
  'packages/cli/src/quantities/limits.ts': [25, 'notYet'],
  'packages/cli/src/quantities/heightLimits.ts': [19, 'notYet'],
  'packages/cli/src/quantities/measure.ts': [3, 'notYet'],
  // ARE-61: four more, the room type, tenure, flat and flat type fields' descriptions for the agent.
  // CNT-45: seven more, the items' kinds and fields.
  // ARE-67: four more, the zone, seats, desks and covers fields.
  // CNT-51: five more, the finish fields.
  // VEW-80: eight more, the geometry fields' descriptions and the refusals of a test, a group and a sum of coordinates.
  // WRT-90: two more, the site thing's kind and bays fields.
  // ARE-87: three more, the opening kind, opening type and side fields.
  // CMD-74: nine more, the from room and into room fields, a field read through a door and its refusals.
  // CMD-76: one more, the repeat type field.
  // ARE-95: twelve more, the lot fields and the lot in the kind and area fields.
  // CMD-94: one more, the occupants field.
  // CNT-76: eight more, a floor's elevation, height above ground and freeboard fields.
  'packages/cli/src/quantities/query.ts': [95, 'tools'],
  'packages/cli/src/quantities/rates.ts': [36, 'notYet'],
  // ARE-67: the seat count's rule and its answer.
  // CNT-71: one more, the count of seating sets.
  'packages/cli/src/quantities/seats.ts': [5, 'notYet'],
  // CNT-27: one more, the CSV's column for the rows in no total.
  // MSG-34: four fewer, the CSV heads name their length unit.
  'packages/cli/src/quantities/schedule.ts': [12, 'notYet'],
  'packages/cli/src/quantities/roomFrontage.ts': [1, 'notYet'],
  // CNT-41: two more, what the coverage counts.
  // CNT-56: one fewer, the face lines now come from the message files.
  // WRT-90: one fewer, the things line now comes from the message files.
  'packages/cli/src/quantities/site.ts': [21, 'notYet'],
  // ARE-106: the sightline's refusals, for the agent.
  'packages/cli/src/quantities/sightline.ts': [4, 'agent'],
  'packages/cli/src/quantities/sun.ts': [20, 'notYet'],
  // CNT-58: the sun's path, the faces it is on, the shares in sun and the shadow plan.
  'packages/cli/src/quantities/sunPath.ts': [36, 'notYet'],
  'packages/cli/src/quantities/takeoff.ts': [11, 'notYet'],
  // CMD-96: one fewer, the rule under the indicators now comes from the message files.
  // ARE-125: the unit mix's CSV heading for area in square feet, as the flat schedule's.
  'packages/cli/src/quantities/use.ts': [31, 'notYet'],
  'packages/cli/src/quantities/unitMix.ts': [1, 'notYet'],
  'packages/cli/src/quantities/walked.ts': [3, 'notYet'],
  'packages/cli/src/report/draft.ts': [16, 'notYet'],
  // MSG-19: three more, the refusals of a seen file with a mark Grid could not read.
  'packages/cli/src/seen/marks.ts': [24, 'notYet'],
  // CMD-118: the review file's refusals and the refusals of a note or an answer.
  'packages/cli/src/review/notes.ts': [32, 'notYet'],
  // CNT-16: +1, the columns' place on the sheet ("drawn and tabled").
  // CNT-52: one more, an item's facts.
  // CNT-59: four more, another tool's identity of a wall, an opening, a room and a floor.
  // LVL-33: two more, the module types and the modules not on the sheet yet.
  // LVL-37: two more, the typical floors and unit types not on the sheet yet.
  // SHT-46: one fewer, the saved views are drawn on the client sheet.
  // CMD-124: a sweep's refusals of its rows and placeholders, answered to the agent.
  // VEW-139: one more, the plan's palettes not on the sheet.
  // CMD-138 and CNT-74: one more each, both counted (each took 38 -> 39 on its own).
  // QAR-23: one more, the plan's accepted design choices not on the sheet.
  'packages/cli/src/sheet/coverage.ts': [42, 'developer'],
  'packages/cli/src/sweep/template.ts': [12, 'agent'],
  // SHT-6: the refusal of a floor too large for the paper.
  'packages/cli/src/sheet/drawingSheet.ts': [3, 'command'],
  // CMD-72: the options sheet's own lines.
  'packages/cli/src/sheet/optionsSheet.ts': [5, 'notYet'],
  'packages/cli/src/sheet/fonts.ts': [1, 'developer'],
  // SHT-82: the names a composed page may give the faces Grid ships, such as "source sans pro".
  'packages/cli/src/sheet/compose/page.ts': [4, 'notWords'],
  // SHT-6: nine more, the drawing's refusals, its answer line and its file note.
  // CMD-90: one design in several sizes: the design's refusals, the sizes' write and the take-off's rows.
  // SHT-38: one more, the refusal of an imperial --scale that is no whole 1:N.
  // SHT-38: why an imperial scale is not taken.
  // SHT-64: two more, the include's refusals.
  // VEW-122: one more, the refusal of --view beside --floor.
  'packages/cli/src/sheet/sheetFile.ts': [23, 'command'],
  'packages/cli/src/sizes/design.ts': [27, 'notYet'],
  'packages/cli/src/sizes/table.ts': [4, 'notYet'],
  'packages/cli/src/sizes/write.ts': [20, 'notYet'],
  'packages/cli/src/sheet/usPapers.ts': [2, 'command'],
  // WRT-12: one more, the heading of the openings that moved with their wall or room.
  // CMD-32: one more, what a floor's change heading left out.
  // CMD-44: one fewer, the versions' names said from the message files.
  // CMD-82: the stage file's refusals and a stage's refusals against the plan.
  // CMD-86: the plan against a drawing, its lines and notes, and the refusal of within.
  'packages/cli/src/stages/file.ts': [18, 'agent'],
  'packages/cli/src/stages/model.ts': [4, 'agent'],
  'packages/cli/src/stages/read.ts': [4, 'agent'],
  'packages/cli/src/versions/against.ts': [27, 'notYet'],
  'packages/cli/src/versions/againstFile.ts': [1, 'notYet'],
  'packages/cli/src/versions/diff.ts': [10, 'notYet'],
  // CMD-44: three more, the refusals of an earlier commit not found and of git~N past the first.
  // CMD-150: one fewer, the plan's path looked up once; one more, an object that is not a file: one fewer in all.
  'packages/cli/src/versions/git.ts': [21, 'notYet'],
  // CMD-44: one fewer, the refusal of a marker past the limit: markers roll now.
  'packages/cli/src/versions/markers.ts': [18, 'notYet'],
  // CMD-44: the change log's, undo's and restore's answers and refusals, kept out of en.ts while
  // one more block of keys there takes the message key type past what the type checker compares.
  // CMD-57: thirteen more, the brief kept with a marker and how it changed.
  // CMD-83 and CMD-81: four more each. CMD-151: nine more, git's diff driver's sentences.
  'packages/cli/src/versions/words.ts': [72, 'notYet'],
  // CMD-151: git's own marker for a file with no newline at its end, written as git writes it.
  'packages/cli/src/versions/textDiff.ts': [1, 'notWords'],
  'packages/floorplan/src/geometry/areas.ts': [32, 'notYet'],
  'packages/floorplan/src/geometry/camera.ts': [1, 'agent'],
  'packages/floorplan/src/geometry/diff/building.ts': [28, 'notYet'],
  'packages/floorplan/src/geometry/diff/churn.ts': [2, 'notYet'],
  'packages/floorplan/src/geometry/diff/scope.ts': [1, 'notYet'],
  'packages/floorplan/src/geometry/diff/summary.ts': [6, 'notYet'],
  'packages/floorplan/src/geometry/diff/turn.ts': [7, 'notYet'],
  'packages/floorplan/src/geometry/diff/validity.ts': [1, 'notYet'],
  'packages/floorplan/src/geometry/envelope.ts': [4, 'notYet'],
  'packages/floorplan/src/geometry/handing.ts': [6, 'notYet'],
  'packages/floorplan/src/geometry/export/leftOut.ts': [2, 'notYet'],
  'packages/floorplan/src/geometry/export/obj.ts': [3, 'notYet'],
  // VEW-126: not words, the USD layer's own syntax (`uniform bool doubleSided`, `float inputs:opacity`).
  'packages/floorplan/src/geometry/export/usdz.ts': [7, 'notWords'],
  // VEW-97: the refusals of a GLB's origin and scale (command/export.ts 3, mcp/writeTools.ts 2).
  'packages/floorplan/src/geometry/export/placement.ts': [4, 'command'],
  'packages/floorplan/src/geometry/outline.ts': [1, 'notYet'],
  'packages/floorplan/src/geometry/rounding.ts': [1, 'developer'],
  'packages/floorplan/src/geometry/rules/doors.ts': [2, 'notYet'],
  'packages/floorplan/src/geometry/shell.ts': [2, 'notYet'],
  // CNT-16: +5, what the three column and grid entries decide.
  // SHT-10: five more pieces of the table's own descriptions (sillProjection, and the frame and glass entries).
  // CNT-19: four more, what bayOverlap and rampSlopeDiffers decide.
  // CNT-20: two more, its own tolerance entries.
  // HND-10: one more, the trace image's unscaled drawing scale (traceUnscaled).
  // ARE-25: six more, what corridorRasterAcross and corridorEndTurn decide.
  // CNT-36: seven more, what roomsFaceSkew and writtenParallel decide.
  // VEW-71: one more, the projected roof edge in elevation.
  // LVL-24: one more, a wall lower than storeyLowest set against its floor's height.
  // CMD-49: three more, curveSweep's description.
  // VEW-73: two more, what floorLift decides.
  // VEW-77: three more, what smoothRunTurn decides.
  // VEW-78: five more, what liningOnFace and liningOffset decide.
  // VEW-79: ten more, what curvePieceTurn, curveFit and radiusLineLongest decide.
  // CMD-51: four more, what polygonOnCircle and polygonOnCircleCorners decide.
  // MSG-34: two more, what languageNamesLeast decides.
  // ARE-71: one more, what lintelBearing decides.
  // ARE-72: eight more, what the four limits for a home's rooms decide.
  // CNT-55: three more, what itemRaised decides.
  // CNT-56: two more, what curveFit decides on the site.
  // ARE-73: two more, what itemOverlap and swingContact decide of an activity zone.
  // WRT-83: two more, what gridArcStep decides.
  // CNT-58: seventeen more, what the sun's figures decide.
  // VEW-82: four more, what wallPieceShortest, doorOpenAngle and cameraNear decide.
  // CNT-60: nine more, what the site's figures drawn in 3D decide. ARE-76: four more, the same-footprint share.
  // LVL-26: two more, what sameSpaceAlong decides.
  // ARE-77: three more, what buriedSlabAboveGround decides.
  // MSG-36: four more, what the limits of a note said once decide.
  // VEW-87: three more, what the limits of a view's size decide.
  // LVL-29: four more, what the roof overhang, roof part and brise-soleil figures decide.
  // ARE-81: three more, what the step along a room's sides for its farthest point decides.
  // WRT-88: two more, what a bay window's figures decide when its line states none.
  // VEW-91: three more, the descriptions of a water body's drawn depth and its steps.
  // WRT-90: four more, what siteThingUnder and siteThingPast decide.
  // VEW-93: four more, the presentation look's posts, shadow and tilt.
  // LVL-30: one more, what groundSplitsMost decides.
  // WRT-92: one more, roomsFaceSkew now also decides the stated thickness between angled faces.
  // ARE-89: two more, what the lanes' vehicle length and gap decide.
  // CMD-72: six more, what layoutWingRooms, layoutYard and layoutOptions decide.
  // LVL-33: four more, what moduleOverlap and moduleJointShort decide.
  // ARE-90: one more, what retainingWallDrawn decides.
  // LVL-36: three more, what roofWingsMost decides.
  // ARE-91: two more, what datumLevel decides.
  // LVL-35: three more, what stairGoingLeast decides.
  // LVL-35: nine more, what stairGoingLeast, ladderRung and escalatorTruss decide.
  // CNT-65: six more, what the seat rows' spacing, aisle and front distance decide.
  // CMD-76: three more, what repeatSame decides.
  // CNT-66: eleven more, what the clinical entries' clear zones decide.
  // CNT-71: four more, what seatAtTable decides.
  // CNT-67: two more, what setOutBacksOnto decides.
  // ARE-98: one more, routeTableMost.
  // ARE-99: five more, what walkProbe and walkSampleStep decide.
  // ARE-105: twelve more, what Grid's own prayer, seat and desk modules decide.
  // ARE-106: three more, what sightlineOverlap decides.
  // ARE-113: two more, what the large hall's area and seats decide.
  // ARE-117: two more, what walkableLift decides.
  // CMD-99: two more, what flowAtDoor decides.
  // WRT-106: five more, what underStairStrip and underStairShare decide.
  // VEW-101: two more, what rampDrawnThickness and bayLineDrawn decide.
  // WRT-107: two more, what tapedAngleAgree decides.
  // VEW-103: seven more, what the robot map's resolution, margin, cells and thresholds decide.
  // WRT-109: four more, what roofGlazingHead and roofGlazingStep decide.
  // VEW-109: two more, what a map's pixels per metre and margin decide.
  // VEW-113: two more, what interiorElevationReach decides.
  // CMD-88: three more, what rebuiltEnds decides.
  // WRT-114: four more, what rampArcStep decides.
  // WRT-115: four more, what roughWithin decides.
  // CMD-133: one more, what markReach decides.
  // CMD-134: one more, what askStep decides.
  // CMD-131: five more, what readBackMoved, readBackTurn and readBackParallel decide.
  // CMD-155: five fewer, those three gone with the read-back.
  // CMD-129: four more, homeOverShare's description.
  // ARE-121: five more, what the sight figures decide.
  // LVL-42: three more, what stackShift decides for split half-decks.
  // ARE-131: three more, what siteFitStep, siteFitPlaces and siteFitTurns decide.
  // ARE-132: one more, what walkingSpeed decides.
  // SHT-30: two more, what curtainMullion and curtainTransom decide.
  // SHT-43: four more, the reference set's drawing tolerances.
  // ARE-124: three more, what panelFit decides.
  // ARE-127: two more, what loopRoundLeast and carryTurnStep decide.
  // ARE-129: four more, frontageTurn's description and farFromOrigin's, against the plan's size.
  // LVL-45: seven more, what rampGradeChange, rampProfileRiseDiffers and rampProfileLengthDiffers decide.
  // LVL-48: three more, what stairStrideOff decides.
  // LVL-49: three more, what stairHeadroomLeast decides.
  // LVL-47: three more, what vaultPiecesRound, vaultPiecesUp and towerWallThickness decide.
  // SHT-63: two more, what a louvre's blade spacing and thickness decide.
  // CMD-125: fourteen more, what a ramp's checks against columns, walls, bays, openings and headroom decide.
  // SHT-62: thirteen more, what the section's build-up and footing sizes decide.
  // SHT-65: two more, what buildUpAgree decides.
  // VEW-118: three more, what roofPlanSameLine decides.
  // VEW-125: three more, what seatBlockGap decides.
  // CMD-109: six more, what pierNarrowest and headClearance decide.
  // SHT-54: one more, what ceilingBoard decides.
  // CMD-115: four more, what the aisle tolerances decide.
  // CMD-117: three more, what doorApproachReach decides.
  // CMD-89: six more, what compareResize and comparePlace decide.
  // CMD-95: four more, what describeGroupLeast and describeCentreEven decide.
  // CMD-93: two more, what cutPieceShortest decides.
  // LVL-57: one more, what ceilingSlopeSpread decides.
  // LVL-54: three more, what inclinedLiftTrack decides.
  // ARE-127: two more, what loopRoundLeast and carryTurnStep decide.
  // ARE-129: four more, frontageTurn's description and farFromOrigin's, against the plan's size.
  // CNT-77: nine more, what the deck's drawing sizes decide.
  // CNT-78: two more, what stretchShortest decides.
  // QAR-22: five more, what setArea and setLength decide.
  // QAR-23: five more, what setLength decides of a chain and chainDrawingsWallsMost.
  // MOD-2: twenty-five more, what the site things' drawing sizes decide.
  // QAR-24: three more, what sheetTextLeast and sheetTextTouch decide, moved here from sheet/checks (FIX-4).
  // MOD-3: eight more, what the railings' and glass walls' drawing sizes decide.
  // SHT-96: ten more, what walkHeadroom and eaveWalkStep decide and what headClearance now decides too.
  // SHT-84: fifteen more, what the seven figures a composed page's areas, levels and tables are read by decide.
  // SHT-89: sixteen more, what the seven figures a composed set is held whole and its pages filled by decide.
  // SHT-88: six more, what sheetSparseShare and sheetPaperRoom decide and what sheetTextLeast now decides too.
  // SHT-90: four more, what keyFigureGlassShare and pagesWordGapMost decide.
  'packages/floorplan/src/geometry/tolerances.ts': [901, 'developer'],
  'packages/floorplan/src/geometry/itemKinds.ts': [2, 'developer'],
  // CNT-52: the point kinds' words (fire alarm call point, first aid point, you are here).
  'packages/floorplan/src/geometry/pointKinds.ts': [3, 'notYet'],
  // CNT-52: one more, the label of the you are here entry.
  'packages/floorplan/src/library/builtIn.ts': [2, 'provenance'],
  // CNT-43: +2, a kind placed with no size and a typical room given figures.
  'packages/floorplan/src/library/index.ts': [6, 'notYet'],
  'packages/floorplan/src/geometry/use.ts': [9, 'notYet'],
  'packages/floorplan/src/geometry/vec2.ts': [2, 'developer'],
  'packages/floorplan/src/geometry/wall.ts': [2, 'developer'],
  'packages/floorplan/src/geometry/wallFaults.ts': [3, 'notYet'],
  'packages/floorplan/src/notes/notes.ts': [18, 'notYet'],
  'packages/floorplan/src/rooms/answer.ts': [6, 'notYet'],
  // WRT-14: four fewer, the floor line's refusals moved into the message files.
  // LVL-16: one fewer, the warning of ids changed on several floors moved into the message files.
  // WRT-51: two fewer, the sides facing one way moved into the message files.
  // WRT-55: nine fewer, the gap, touching, overlap and wall-line refusals moved too.
  // WRT-66: one fewer, the corner cut's refusal that does not fit moved too.
  // WRT-69: one fewer, the walls line's word it cannot read moved into the message files.
  // WRT-109: one fewer, a pattern line's refusal moved into the message files.
  'packages/floorplan/src/rooms/compile.ts': [100, 'notYet'],
  'packages/floorplan/src/rooms/layout.ts': [4, 'notYet'],
  // WRT-110: a home started from its kind and size: rooms text lines it writes, read as words.
  'packages/floorplan/src/rooms/starters.ts': [2, 'notYet'],
  // WRT-42: one fewer, the raw floor's comment line, now in the messages.
  // WRT-81: one more, a part read back in another phase.
  // WRT-109: one more, a window read back with its top on the roof.
  'packages/floorplan/src/rooms/read.ts': [24, 'notYet'],
  // CNT-46: the bay, bays and ramp lines' refusals, what they chose and their summaries.
  'packages/floorplan/src/rooms/parking.ts': [95, 'notYet'],
  // CNT-41: the site lines' refusals and notes, and north in words.
  // VEW-88: three more, a street line's name refused.
  'packages/floorplan/src/rooms/site.ts': [33, 'notYet'],
  // LVL-21: the stair lines' refusals, the stair's summary and the read-back's note.
  // WRT-123: fewer, the edits' refusals and warnings said from the messages.
  'packages/floorplan/src/rooms/stairs.ts': [35, 'notYet'],
  // CNT-45: the item lines' refusals and guesses. CNT-47: five more, the clear floor at a side.
  // CNT-55: two more, the refusals of an item line's above.
  'packages/floorplan/src/rooms/items.ts': [52, 'notYet'],
  // CNT-47: the row lines' refusals.
  'packages/floorplan/src/rooms/rows.ts': [18, 'notYet'],
  // SHT-22: the note and sketch lines' refusals, what they placed and the drawing's count by floor.
  'packages/floorplan/src/rooms/notes.ts': [33, 'notYet'],
  'packages/floorplan/src/rooms/words.ts': [4, 'notYet'],
  // MSG-46: what every plan-file property means, for the plan's JSON Schema, written for the agent that reads it.
  // and five more: a window's toRoof, and the shopfront riser and leaf place and a flat type's product and variant merged since.
  // VEW-119: one more, an opening's set.
  // LVL-41: five more, a room's liftCar and the lift car's width, depth, door and landingDoor.
  // LVL-43: six more, a room's rake and the rake's front, rows, rowDepth, rise and start.
  // ARE-133: eleven more, a wall's ellipse, spline and polyline and their fields.
  // SHT-30: two more, a glazed wall type's mullion and transom spacing.
  // SHT-36: two more, a floor's and a room's clear height.
  // SHT-42: six more, a floor's and a room's services zone and a grid set's beams (a beam's width too short to count).
  // SHT-44: three more, a wall's underpinning and a context shape's base and footing.
  // LVL-45: three more, a ramp's profile and its stretches' slope and length.
  // LVL-46: two more, the serves of a room used as a lift and of a stair.
  // LVL-47: seventeen more, a roof's vaults and towers and their fields.
  // SHT-63: sixteen more, the facade parts' properties.
  // SHT-63: nine more, the facade parts' properties.
  // VEW-139: three more, the plan's palettes, their field and their colours.
  // SHT-65: nine more, the build-ups, their layers and the parts that name them.
  // SHT-60: one more, a railing's guard.
  // SHT-61: four more, a dividing line's carried wall and its from, to and thickness.
  // CMD-106: one more, the version of Grid that wrote the plan.
  // CMD-107: one more, a ramp's use.
  // LVL-57: three more, a ceiling's slope and a mark's at and height.
  // CMD-139: one more, a wall's replaces.
  // CNT-69: five more, an item's hollow, its depth, water, coping and outline.
  // CNT-73: fourteen more, an item's run, its legs, units, worktop, plinth and cornice.
  // ARE-130: one more, a site thing's piles.
  // CNT-77: six more, a deck's figures, its joists, posts and steps' side and width.
  // LVL-53: four more, a room's spot levels, their point, level and label.
  // SHT-73: 18 more, the descriptions of loadBearing and the structure's beams, spans and foundations.
  // SHT-66: 15 more, the descriptions of the construction set's settings (sheets). SHT-69: 4 more, a roof's drainage.
  // QAR-23: four more, the descriptions of the accepted design choices (C48).
  // SHT-70: 13 more, the descriptions of the plan's own drawings in viewports (C51).
  // MOD-3: two more, the descriptions of a wall type's mullionWidth and mullionDepth.
  // SHT-71: five more, the descriptions of the plan's section cuts (C49).
  'packages/floorplan/src/types/planDescriptions.ts': [664, 'agent'],
  'packages/floorplan/src/scan/evidence.ts': [2, 'notYet'],
  'packages/floorplan/src/scan/roomModel.ts': [22, 'notYet'],
  'packages/floorplan/src/scan/toPlan.ts': [30, 'notYet'],
  // LVL-20: one more, the most dormers one roof lists, as the rooflights' is worded.
  // CNT-49: one more, ground sides that name no side.
  // CNT-59: one more, a guid that is not a GlobalId.
  // VEW-88: two more, a street name on an edge not on a street or named twice.
  // LVL-29: one more, the most parts one roof lists, as the dormers' is worded.
  // VEW-91: four more, a water body's schema refusals.
  // WRT-90: three more, the schema's refusals of a point thing, an other and bays off a car park.
  // LVL-30: four more, the refusals of a fall beside breaklines or pads, a pad with no area and crossing lines.
  // LVL-31: one more, a roof's over that names neither rooms nor an outline, or both.
  // ARE-91: one more, a second datum with one id.
  // LVL-37: three more, the typical floors' and unit types' refusals.
  // ARE-95: one more, a lot's id another of the site's things holds.
  // WRT-107: seven more, a taped height's, angle's and overall's refusals.
  // LVL-41: one more, a lift car whose door is wider than the car.
  // LVL-47: twelve more, the refusals of a dome's, a barrel vault's and a tower's fields.
  // SHT-63: eight more, a facade part's schema refusals and the most parts one floor lists.
  // VEW-139: two more, a palette's refusals (C38).
  // SHT-65: one more, a build-up layer's refusal.
  // LVL-57: two more, a sloping ceiling's marks at one point and in one line.
  // QAR-23: three more, an accepted choice's refusals (C48).
  // SHT-70: three more, a viewport's path data, path and note refusals (C51).
  'packages/floorplan/src/types/floorplan.ts': [133, 'notYet'],
  // SHT-70: the example build-ups' names ("Example: ..."), plan data an agent reads.
  'packages/floorplan/src/geometry/buildUps.ts': [2, 'agent'],
  'packages/floorplan/src/types/places.ts': [7, 'notYet'],
  // CMD-7: the plan JSON Schema's title, its description, and the error for a schema part it cannot write.
  'packages/floorplan/src/types/planSchema.ts': [3, 'developer'],
  // CMD-30: one more, the refusal of an invisible character.
  'packages/floorplan/src/types/planText.ts': [6, 'notYet'],
  // SHT-46: ten more, the refusals of the author, logo, brand colour, paper and views.
  // SHT-86: one more, the refusal of a composed set not named by its PDF.
  'packages/floorplan/src/types/sheet.ts': [38, 'notYet'],
  'packages/floorplan/src/types/units.ts': [7, 'notYet'],
  'packages/rules/src/result/plurals.ts': [6, 'developer'],
  // CMD-30: the atomic writer's refusal of a read-only file.
  'packages/rules/src/store/atomicWrite.ts': [1, 'notYet'],
  'packages/viewer/src/canvas2d/Canvas2D.tsx': [1, 'notWords'],
  // CMD-133: four more, the pens' words, a note with no words, the marks list and what the host is told.
  // CMD-134: two more, a drag on nothing that moves and what the host is told of a request.
  'packages/viewer/src/page/previewPage.ts': [11, 'notYet'],
  // VEW-110: a WebGL shader's source, read as three words.
  'packages/viewer/src/page/live3d.ts': [1, 'notWords'],
  'packages/viewer/src/picture/facade.ts': [2, 'developer'],
  // HND-10: one more, the refusal of a trace image given as anything but a data: address.
  'packages/viewer/src/picture/planSvg.ts': [4, 'developer'],
  'packages/viewer/src/picture/section.ts': [1, 'developer'],
  'packages/viewer/src/still/index.ts': [2, 'developer'],
}

function sources(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      if (name === '__tests__' || name === 'test-support' || name === 'node_modules' || name === 'messages') continue
      out.push(...sources(path))
    } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(path)
  }
  return out
}

const LITERAL = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g
/** Three or more words in a row, the first maybe capitalised: an English sentence or a piece of one. */
const SENTENCE = /(?:^|[^A-Za-z0-9_./-])[A-Za-z][a-z']*(?: [a-z][a-z']*){2,}/

/** How many literals in a file's code look like an English sentence. Comments are left out. */
function englishSentences(text: string): number {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
  let count = 0
  for (const match of code.matchAll(LITERAL)) {
    const literal = (match[1] ?? match[2] ?? match[3] ?? '').replace(/\$\{[^}]*\}/g, ' X ')
    if (SENTENCE.test(literal)) count++
  }
  return count
}

describe("Grid's own sentences come from the message files (MSG-11)", () => {
  const files = PACKAGES.flatMap((name) => sources(join(ROOT, 'packages', name, 'src')))
  const counts = new Map(files.map((file) => [relative(ROOT, file).split('\\').join('/'), englishSentences(readFileSync(file, 'utf8'))] as const))

  it('reads the sources', () => {
    expect(files.length).toBeGreaterThan(200)
    expect(counts.has('packages/rules/src/result/catalogue.ts')).toBe(true)
  })

  it('finds an English sentence where one is written, and not in a key or a placeholder', () => {
    expect(englishSentences("const a = 'This plan has a door'")).toBe(1)
    expect(englishSentences('const a = `${room} has no door`')).toBe(1)
    expect(englishSentences("say('es', 'line.plan/not-json.says', { place: 'walls[2].thickness' })")).toBe(0)
    expect(englishSentences('// a comment that says a lot of words')).toBe(0)
  })

  it('holds no English sentence outside the message files but those listed, each by its exact count', () => {
    const wrong: string[] = []
    for (const [file, count] of counts) {
      const allowed = ALLOWED[file]?.[0] ?? 0
      if (count > allowed) wrong.push(`${file}: ${count} English sentences, ${allowed} allowed. Move the new ones into the message files (docs/languages.md).`)
      if (count < allowed) wrong.push(`${file}: ${count} English sentences, listed with ${allowed}. Lower its count here: it moved some.`)
    }
    for (const file of Object.keys(ALLOWED)) if (!counts.has(file)) wrong.push(`${file} is listed but is not a source file any more: take it off the list.`)
    expect(wrong).toEqual([])
  })

  it('says why each listed file still holds English, and how much of it is left to move', () => {
    const left = Object.values(ALLOWED).reduce((n, [count, why]) => (why === 'notYet' || why === 'command' ? n + count : n), 0)
    for (const [file, [count, why]] of Object.entries(ALLOWED)) {
      expect(WHY[why].length, file).toBeGreaterThan(0)
      expect(count, file).toBeGreaterThan(0)
    }
    // The ratchet: what is shown to the person and not moved yet only comes down. It was 913 when
    // MSG-11 landed; main's MSG-5, COD-3, CNT-8, CNT-9, BRF-1, BRF-5, LVL-6, WRT-8 and VEW-3 brought
    // 190 more of the kinds MSG-11 left for later, LVL-8 8, HND-1 14, BRF-3 and WRT-4 63, LVL-9
    // and CNT-17 65, COD-8 18, HND-11 3, the refusals of a taped length in the plan's schema, and
    // CNT-10, VEW-9, VEW-4 and WRT-7 55: the commands' new options, usage and refusals (describe 3,
    // main 6, plan 5, tidy 1, write 2, the preview record's 4), the change takeoff (18), the edits'
    // phase receipts (4), the areas' note after the work (2), the walked rule (1), diff by phase
    // (3), a rooms text size refusal (1) and the preview page (5); and HND-12 and BRF-4 113: the
    // phone scan's refusals and notes (floorplan scan/ 54, command/scan.ts 22), the site limits'
    // measures (29), the area rules for an outline (4), the outline's schema refusal (1) and the
    // commands' new options (main 2, write 1); and CNT-4 10: the flats in rooms text (1), the
    // schema (1), the area rules (1, and the CLI's 1), the flat schedule's rules (3) and the
    // commands' refusals (planText 1, write 2); and LVL-5 1: a moved stair's note (notes.ts); and
    // BRF-6 21: the first layout's refusals and answer (rooms/layout.ts 4, brief/layout.ts 12), the
    // alignment offered for a door in rooms text (1) and the commands' new option (main 3, write 1)
    // (reviews/MSG-11.md, "After merging main"); and CNT-14 33: a door's handing refused in rooms
    // (handing.ts 6), kinds and handing in rooms text (compile.ts 7, read.ts 2), the opening edits'
    // receipts (edits.ts 7), the IFC's kinds (5), the diff's change lines (building.ts 3, compare.ts
    // 1) and the opening schedule's new CSV columns (2) (reviews/CNT-14.md); and ARE-15 3: the
    // door and window types' rule and their CSV's two opens columns (schedule.ts) (reviews/ARE-15.md);
    // and CNT-6 1: a context shape's outline refusal in the schema (reviews/CNT-6.md);
    // and CNT-15 29: the type change's receipts and refusals (edit/types.ts 14), a knock-through's
    // finish refusal and receipts (merge.ts 2), the estimate's type and finish rules and lines
    // (estimate.ts 6), the finish and wall type rules (finishes.ts 2), the IFC's two type notes
    // (ifc.ts 2) and the schema's three blank-name refusals (floorplan.ts 3) (reviews/CNT-15.md);
    // and SHT-10 1: grid draw's refusal of --look dark for a file (draw.ts) (reviews/SHT-10.md);
    // and SHT-6 13: grid sheet's drawing options, refusals and answer (command/sheet.ts,
    // sheet/sheetFile.ts, sheet/drawingSheet.ts and main.ts together) (reviews/SHT-6.md);
    // and CNT-20 32: the place tool's receipts (edit/place.ts 11), the library's answer and its
    // rule (library/answer.ts 9), the office folder's problems (library/office.ts 6), the
    // library's refusals (library/index.ts 4), the schema's library mark (floorplan.ts 1) and
    // describe's furniture heading (1) (reviews/CNT-20.md).
    // and WRT-11 5: the verdict's room and opening counts (compare.ts).
    // and WRT-16 3: write's refusals of rooms text with no rooms and of floors it would drop,
    // and its line on the floors dropped (command/write.ts) (odd/tasks/WRT-16.md).
    // and WRT-15 4: the room edits' receipts in a plan with phases (edit/phases.ts).
    // describe's furniture heading (1) (reviews/CNT-20.md); and WRT-12 1: grid diff's heading for
    // the openings that moved with their wall or room (versions/diff.ts).
    // and MSG-19 3: the seen file's refusals (seen/marks.ts).
    // and WRT-28 3: the flats lines of a merge (edit/merge.ts) (odd/tasks/WRT-28.md).
    // and WRT-33 3: the merge's stale type and doubled door lines (edit/merge.ts, mcp/editTools.ts).
    // and WRT-50 1: the merge refuses rooms that meet in more than one outline (edit/merge.ts).
    // and CNT-27 2: a shaft counted once in the brief, the schedule CSV's column for rows in no total.
    // and CNT-31 3: the estimate's roof edges' rule and line, and why a roof is left out (estimate.ts).
    // and WRT-72 22: the add-opening change's receipts and refusals (edit/addOpening.ts) and its tool's help (mcp/editTools.ts).
    // and WRT-38 4: one wall's thickness, its receipt and refusals (edit/edits.ts).
    // and CNT-34 4: the estimate's gable lines and their rules (estimate.ts).
    // and ARE-44 3: the step line's floor-level and ground-step lines (brief/lines.ts).
    // and ARE-48 5: the keep-apart line's ways between the rooms (brief/lines.ts).
    // and ARE-56 1: the line's note that a room of the wish's use was taken for the name (brief/lines.ts).
    // and 3 more from the same merge (CMD-25, CNT-37 and CMD-26 each raised the cap on their own).
    // and CMD-35 2: diff's --out refusal and help line, and the drawing refusal's reason (the sheet
    // refusal for no layout is gone).
    // and SHT-20 2: printing a sheet at a stated scale and paper size (it used the cap's slack on its own).
    // and CNT-40 1, LVL-50 1: the estimate's plural words for the new room uses (quantities/estimate.ts).
    // and CMD-41 1: the refusal of a plan lock that is a folder (fs/projectFiles.ts).
    // and WRT-73 51: setting phases, its receipts and refusals (edit/phaseMarks.ts 18), its tools
    // (mcp/phaseTools.ts 26), the correction and keep_north words (mcp/writeTools.ts 6, edit/edits.ts 1).
    // and LVL-20 1: the most dormers one roof lists (types/floorplan.ts).
    // and CNT-41 116: the site lines in rooms text (rooms/site.ts 30), the site's changes
    // (edit/site.ts 35), their tools (mcp/siteTools.ts 45), the grammar's site topic (4) and what
    // the coverage counts (quantities/site.ts 2) (odd/tasks/CNT-41.md).
    // and LVL-21 87: the stair lines in rooms text (rooms/stairs.ts 39), the stairs' changes
    // (edit/stairs.ts 15), their tools (mcp/stairTools.ts 28), the grammar's stairs topic (3) and
    // the file's stairs kept by grid write (command/write.ts 2) (odd/tasks/LVL-21.md).
    // and CNT-43 10: an item placed at its own size or by its kind, its receipt, refusals and its
    // tool's help (edit/place.ts 1, library/index.ts 2, mcp/editTools.ts 7).
    // and CNT-44 28: the fill's receipts and refusals (edit/fill.ts).
    // and VEW-67 47: the trace image's change (edit/trace.ts 21) and its tool (mcp/traceTool.ts 26).
    // and CMD-43 82: a drawing read into rooms text (drawing/ 76) and write's --from (main 3, write 3).
    // and CNT-45 68: the item lines in rooms text (rooms/items.ts 45), the items' changes
    // (edit/items.ts 20) and grid write's items placed and moved (command/write.ts 3) (odd/tasks/CNT-45.md).
    // and CNT-46 173: the bay, bays and ramp lines in rooms text (rooms/parking.ts 95), the parking
    // changes (edit/parking.ts 10), their tools (mcp/parkingTools.ts 46; LVL-39 adds 3 and 5), the grammar's parking topic
    // (8), the guide's car park (10) and the file's bays and ramps kept by grid write
    // (command/write.ts 4) (odd/tasks/CNT-46.md).
    // and CNT-47 25: the row lines in rooms text (rooms/rows.ts 18), the clear floor at an item's
    // sides (rooms/items.ts 5) and a row's receipt and taken id (edit/items.ts 2) (odd/tasks/CNT-47.md).
    // and SHT-22 40: the note and sketch lines in rooms text (rooms/notes.ts 33) and placing them
    // (edit/annotate.ts 7) (odd/tasks/SHT-22.md).
    // and CNT-48 10: a typical room's usual fixtures set out in a room (edit/fixtureSets.ts).
    // and LVL-23 23: a building's changes (edit/buildings.ts 9) and its tool (mcp/buildingTools.ts 14).
    // and ARE-67 26: the seats, desks and covers counted and held to the brief (brief/brief.ts 6,
    // brief/lines.ts 4, mcp/briefTool.ts 8, quantities/query.ts 4, quantities/seats.ts 4) (odd/tasks/ARE-67.md).
    // and CMD-47 76: one building's changes (edit/buildingEdits.ts 31, edit/buildingParts.ts 2), their
    // tools (mcp/buildingTools.ts 40) and describe's building (mcp/readTools.ts 3) (odd/tasks/CMD-47.md).
    // and CNT-49 8: the ground on a slope set and said (edit/site.ts 7) and a refusal (types/floorplan.ts 1).
    // and CMD-48 36: the reading commands (command/read.ts 34) and grid check's --fail-on (command/check.ts 2).
    // and LVL-24 11: grid_set_levels (mcp/levelsTool.ts 10) and storeyLowest's wall (tolerances.ts 1) (odd/tasks/LVL-24.md).
    // and CNT-52 9: the point kinds' words and a label (geometry/pointKinds.ts 3, library/builtIn.ts 1), a
    // point's receipt (edit/items.ts 1), grid_add_item's facts (mcp/itemTools.ts 1), grid_schedule
    // of=items (mcp/readTools.ts 2) and an item's facts on the sheet (sheet/coverage.ts 1) (odd/tasks/CNT-52.md).
    // and CNT-55 7: what itemRaised decides (geometry/tolerances.ts 3), an item line's above (rooms/items.ts 2),
    // a hung item's receipt (edit/items.ts 1) and grid_add_item's elevation (mcp/itemTools.ts 1) (odd/tasks/CNT-55.md).
    // and CNT-59 1: a guid that is not a GlobalId (types/floorplan.ts 1), within the ceiling (odd/tasks/CNT-59.md).
    // and CNT-58 75: the sun's path and shadows (quantities/sunPath.ts 36, mcp/sunArgs.ts 12), grid_view's,
    // grid_export's and eye's sun and compass words (mcp/readTools.ts 5, mcp/writeTools.ts 2, mcp/eyeAnswer.ts 2,
    // command/export.ts 1) and what the sun's figures decide (geometry/tolerances.ts 17) (odd/tasks/CNT-58.md).
    // and CNT-60 62: party walls and neighbours changed (edit/context.ts 24), their tools
    // (mcp/contextTools.ts 29) and what the site's figures drawn in 3D decide (geometry/tolerances.ts 9) (odd/tasks/CNT-60.md).
    // and CMD-52 23: grid_help (mcp/helpTool.ts 15), the tool groups and --tools's refusals
    // (mcp/toolGroups.ts 7) and the help of --tools (command/main.ts 1) (odd/tasks/CMD-52.md).
    // and VEW-82 11: grid export's and grid_export's doors and walls (command/export.ts 4,
    // mcp/writeTools.ts 3) and what their figures decide (geometry/tolerances.ts 4) (odd/tasks/VEW-82.md).
    // and VEW-83 24: a table as a CSV or XLSX file (command/export.ts 4, command/main.ts 3, mcp/writeTools.ts 9,
    // mcp/tableExport.ts 5) and a workbook's XML (export/table.ts 3) (odd/tasks/VEW-83.md).
    // and ARE-76 5: the ground a building's height is measured from (mcp/buildingTools.ts 1) and
    // what the same-footprint share decides (geometry/tolerances.ts 4) (odd/tasks/ARE-76.md).
    // and CMD-53 4: the columns' and a standing part's room fields (quantities/query.ts 4) (odd/tasks/CMD-53.md).
    // and MSG-36 4: what the limits of a note said once decide (geometry/tolerances.ts 4) (odd/tasks/MSG-36.md).
    // and VEW-88 13: the streets' names in rooms text (rooms/site.ts 3), the schema (types/floorplan.ts 2) and
    // their receipts and refusals (edit/site.ts 8), within the ceiling (odd/tasks/VEW-88.md).
    // and WRT-88 3: what a bay window's cheek angle and pier decide (geometry/tolerances.ts 2) and its line in the
    // grammar (mcp/roomsGrammar.ts 1) (odd/tasks/WRT-88.md).
    // and WRT-89 5: the earth and wall tops topic of the grammar (mcp/roomsGrammar.ts 5), within the ceiling
    // (odd/tasks/WRT-89.md).
    // and WRT-90 2: the site things' schema refusals (types/floorplan.ts 3, less the site answer's things line 1),
    // within the ceiling (odd/tasks/WRT-90.md).
    // and LVL-30 15: breaklines and pads set and said (edit/site.ts 5, mcp/siteTools.ts 5), the schema's
    // refusals (types/floorplan.ts 4) and what groundSplitsMost decides (geometry/tolerances.ts 1),
    // within the ceiling (odd/tasks/LVL-30.md).
    // and CMD-60 1: grid copy's summary (command/main.ts 1) (odd/tasks/CMD-60.md).
    // and CMD-65 19: buildings, flats or rooms moved (edit/move.ts 9) and grid_move (mcp/moveTool.ts 10)
    // (odd/tasks/CMD-65.md).
    // and ARE-89 7: grid_measure what=lanes's arguments and refusal (mcp/readTools.ts 3), a lane's
    // direction and vehicle (mcp/siteTools.ts 2) and what their defaults decide (geometry/tolerances.ts 2),
    // within the ceiling (odd/tasks/ARE-89.md).
    // and CMD-72 50: a big brief's layout in bars, its options and the options sheet (brief/layout.ts 21,
    // brief/wings.ts 5, mcp/writeTools.ts 10, mcp/optionsSheetAnswer.ts 3, sheet/optionsSheet.ts 5,
    // geometry/tolerances.ts 6) (odd/tasks/CMD-72.md).
    // and LVL-33 29: grid_place_modules (mcp/moduleTools.ts 23), the sheet's coverage of modules
    // (sheet/coverage.ts 2) and what the module figures decide (geometry/tolerances.ts 4), within the
    // ceiling (odd/tasks/LVL-33.md).
    // and ARE-90 11: the garden's levels in grid_change_site (mcp/siteTools.ts 8), the schema's
    // refusals (types/floorplan.ts 2) and what retainingWallDrawn decides (geometry/tolerances.ts 1)
    // (odd/tasks/ARE-90.md).
    // and LVL-36 3: what roofWingsMost decides (geometry/tolerances.ts 3), within the ceiling (odd/tasks/LVL-36.md).
    // and ARE-91 1: a second datum with one id (types/floorplan.ts 1) (odd/tasks/ARE-91.md).
    // and LVL-35 15: a curved stair's and a stair kind's receipts, summary and refusals (edit/stairs.ts 15),
    // and LVL-35 14: a curved stair's and a stair kind's receipts, summary and refusals (edit/stairs.ts 14),
    // within the ceiling (odd/tasks/LVL-35.md).
    // and CNT-65 59: seat rows laid out along a room's edge (edit/seatRows.ts 29), grid_lay_seats
    // (mcp/itemTools.ts 24) and what their figures decide (geometry/tolerances.ts 6) (odd/tasks/CNT-65.md).
    // and WRT-97 31: grid_record_taped (mcp/tapedTool.ts 22) and the grammar's survey topic
    // (mcp/roomsGrammar.ts 9) (odd/tasks/WRT-97.md).
    // and WRT-97 33: grid_record_taped (mcp/tapedTool.ts 22) and its output fields
    // (mcp/outputFields.ts 2), and the grammar's survey topic (mcp/roomsGrammar.ts 9) (odd/tasks/WRT-97.md).
    // and CMD-75 35: a zone marked in an open room (edit/zones.ts), within the ceiling (odd/tasks/CMD-75.md).
    // and ARE-92 21: massing outlines reshaped (edit/outline.ts 10) and grid_shape_outline
    // (mcp/outlineTool.ts 11) (odd/tasks/ARE-92.md).
    // and ARE-93 3: grid_change_opening's onto_ground and front (mcp/writeTools.ts 3), within the ceiling
    // (odd/tasks/ARE-93.md).
    // and CMD-76 6: the types that repeat (mcp/readTools.ts 1, mcp/repeatsAnswer.ts 1, quantities/query.ts 1,
    // geometry/tolerances.ts 3), within the ceiling (odd/tasks/CMD-76.md).
    // and CNT-68 4: grid_add_item's shelves and double_sided (mcp/itemTools.ts 4), within the ceiling
    // (odd/tasks/CNT-68.md).
    // and CNT-67 10: grid_schedule of=setout and grid_view's setout mark (mcp/readTools.ts 5), what
    // setOutBacksOnto decides (geometry/tolerances.ts 2) and the set-out's output fields
    // (mcp/outputFields.ts 3), within the ceiling (odd/tasks/CNT-67.md).
    // and ARE-99 8: where a free-floor walk starts and ends and why there is none (quantities/freeWalk.ts 8),
    // within the ceiling (odd/tasks/ARE-99.md).
    // and ARE-100 18: a height limit per building from its datum (quantities/heightLimits.ts 19, quantities/limits.ts -1)
    // (odd/tasks/ARE-100.md).
    // and ARE-104 7: grid_set_door_state (mcp/doorStateTool.ts 7), within the ceiling (odd/tasks/ARE-104.md).
    // and ARE-117 5: grid_export's and grid export's walkable (mcp/writeTools.ts 1, command/export.ts 2) and
    // what walkableLift decides (geometry/tolerances.ts 2), within the ceiling (odd/tasks/ARE-117.md).
    // and ARE-120 3: grid_areas's by, its argument and its line in the description (mcp/areasByAnswer.ts 2,
    // mcp/readTools.ts 1), within the ceiling (odd/tasks/ARE-120.md).
    // and ARE-120 4: grid_areas's by, its argument, its line in the description and its output field
    // (mcp/areasByAnswer.ts 2, mcp/readTools.ts 1, mcp/outputFields.ts 1), within the ceiling (odd/tasks/ARE-120.md).
    // and CMD-101 68: the figure packs' answer, a pack file's refusals and the packs folder's problems
    // (figurePacks/answer.ts 15, figurePacks/pack.ts 48, figurePacks/read.ts 5), within the ceiling (odd/tasks/CMD-101.md).
    // and CMD-132 13: grid_areas's french_figures (mcp/frenchFiguresArg.ts 11), its line in the description and its
    // output field (mcp/readTools.ts 1, mcp/outputFields.ts 1), within the ceiling (odd/tasks/CMD-132.md).
    // and WRT-107 48: grid_mark_source (mcp/markTool.ts 16), grid_mark_accessible (mcp/accessibleTool.ts 16),
    // their output fields and a taped reading's (mcp/outputFields.ts 5), the survey topic (mcp/roomsGrammar.ts 5),
    // a taped reading's refusals (types/floorplan.ts 7) and what tapedAngleAgree decides (geometry/tolerances.ts 2)
    // (odd/tasks/WRT-107.md).
    // and VEW-103 53: a robot map, grid_map (mcp/mapTool.ts 32, mcp/writeTools.ts 3), grid export
    // and VEW-103 63: a robot map, grid_map (mcp/mapTool.ts 32, mcp/writeTools.ts 3, mcp/outputFields.ts 10), grid export
    // --format map (command/export.ts 3, command/main.ts 1, command/mapCommand.ts 3), the map's own
    // words (export/robotMap.ts 4) and what its figures decide (geometry/tolerances.ts 7) (odd/tasks/VEW-103.md).
    // and VEW-108 1: what footprintShare decides (geometry/tolerances.ts 1), within the ceiling (odd/tasks/VEW-108.md).
    // and VEW-109 2: what a map's pixels per metre and margin decide (geometry/tolerances.ts 2), within the ceiling (odd/tasks/VEW-109.md).
    // and CMD-86 34: the plan against a DXF or IFC drawing (versions/against.ts 27, againstFile.ts 1)
    // and grid diff's --against and its options (command/diff.ts 6) (odd/tasks/CMD-86.md).
    // and WRT-112 17: a first layout in an outline on a module, its refusals and answer (brief/layout.ts 3)
    // and grid_write_rooms's outline and module (mcp/writeTools.ts 3); the units along a path topic
    // (mcp/roomsGrammar.ts 9) and what repeatCurveSteps decides (geometry/tolerances.ts 2), within the ceiling (odd/tasks/WRT-112.md).
    // and CMD-133 41: the person's marks (mcp/marksTool.ts 19, personMarks/ 17, mcp/previewTools.ts 2,
    // viewer/page/previewPage.ts 4, geometry/tolerances.ts 1), within the ceiling (odd/tasks/CMD-133.md).
    // and CMD-134 23: a drag turned into a request (personMarks/ask.ts 16, personMarks/change.ts 1,
    // mcp/marksTool.ts 3, viewer/page/previewPage.ts 2, geometry/tolerances.ts 1) (odd/tasks/CMD-134.md).
    // and ARE-121 6: grid_measure what=sight's targets (mcp/readTools.ts 1) and what the sight figures decide
    // (geometry/tolerances.ts 5) (odd/tasks/ARE-121.md).
    // and LVL-41 0: the schema's car door (types/floorplan.ts 1), less the access answer's lift line
    // moved (quantities/access.ts 1) (odd/tasks/LVL-41.md).
    // and LVL-42 3: what stackShift decides for split half-decks (geometry/tolerances.ts 3), within the
    // ceiling (odd/tasks/LVL-42.md).
    // and WRT-108 21: grid_add_extension (mcp/extensionTool.ts 21), within the ceiling (odd/tasks/WRT-108.md).
    // and ARE-132 2: the speed argument (mcp/siteRouteAnswer.ts 1) and what walkingSpeed decides
    // (geometry/tolerances.ts 1), within the ceiling (odd/tasks/ARE-132.md).
    // and SHT-42 5: what beamWidth decides (geometry/tolerances.ts 3), the clear_height figure's rule
    // (brief/brief.ts 1) and its value (mcp/briefTool.ts 1), within the ceiling (odd/tasks/SHT-42.md).
    // and SHT-46 9: the sheet words' new refusals (types/sheet.ts 10, sheet/coverage.ts -1), within the ceiling (odd/tasks/SHT-46.md).
    // and LVL-47 15: the vaults' and towers' schema refusals (types/floorplan.ts 12) and what their
    // figures decide (geometry/tolerances.ts 3), within the ceiling (odd/tasks/LVL-47.md).
    // and SHT-38 6: an imperial scale's refusals (sheet/usPapers.ts 2, sheet/sheetFile.ts 1,
    // mcp/writeTools.ts 2, mcp/toolkit.ts 1), within the ceiling (odd/tasks/SHT-38.md).
    // and SHT-63 8: a facade part's schema refusals and the most parts one floor lists (types/floorplan.ts 8),
    // within the ceiling (odd/tasks/SHT-63.md).
    // and SHT-64 5: grid sheet's --include, its refusals and grid_sheet's include (command/sheet.ts 1,
    // sheet/sheetFile.ts 2, mcp/writeTools.ts 2), within the ceiling (odd/tasks/SHT-64.md).
    // and SHT-62 13: what the section's build-up and footing sizes decide (geometry/tolerances.ts 13), within the ceiling (odd/tasks/SHT-62.md).
    // and SHT-65 1: a build-up layer's refusal (types/floorplan.ts 1), within the ceiling (odd/tasks/SHT-65.md).
    // and CMD-141 44: grid_set_buildups (mcp/buildUpsTool.ts 18) and its change's receipts and refusals
    // (edit/buildUps.ts 26), within the ceiling (odd/tasks/CMD-141.md).
    // and SHT-37 6: what a balustrade's drawing sizes decide (geometry/tolerances.ts 6), within the
    // ceiling (odd/tasks/SHT-37.md).
    // and VEW-121 4: grid export's and grid_export's IFC schema (command/export.ts 3, mcp/writeTools.ts 1), within
    // the ceiling (odd/tasks/VEW-121.md).
    // and VEW-125 10: grid export's and grid_export's profile and seats (command/export.ts 5, mcp/writeTools.ts 2)
    // and what seatBlockGap decides (geometry/tolerances.ts 3), within the ceiling (odd/tasks/VEW-125.md).
    // and VEW-122 31: floor views (draw/floorViews.ts 10, mcp/floorViewSave.ts 15, mcp/viewTool.ts 2,
    // mcp/writeTools.ts 2, command/sheet.ts 1, sheet/sheetFile.ts 1, and the draw help's one sentence
    // grown in place), within the ceiling (odd/tasks/VEW-122.md).
    // and SHT-50 3: what facadeToneDepth decides (geometry/tolerances.ts 3), within the ceiling
    // (odd/tasks/SHT-50.md).
    // and WRT-101 15: a room cut from a corner (edit/cornerRoom.ts 15), which its card left uncounted here.
    // Merged together, VEW-121, VEW-123, VEW-125, VEW-122 and WRT-101 each fit alone but not with the others:
    // 3,077 (command/export.ts 52 -> 64, command/sheet.ts 10 -> 11, draw/floorViews.ts 10, edit/cornerRoom.ts 15,
    // sheet/sheetFile.ts 18 -> 19 over main's 3,038).
    // and SHT-40 3: draw's --state help and its two refusals (command/draw.ts 53 -> 56), and SHT-55 2: sheet.json's
    // page order refusals (types/sheet.ts 29 -> 31): 3,082 (odd/tasks/SHT-40.md, odd/tasks/SHT-55.md).
    // and CMD-115 4: what the aisle tolerances decide (geometry/tolerances.ts 4), within the ceiling
    // (odd/tasks/CMD-115.md).
    // and CMD-79 30: zone lines across the plan (edit/zoneLines.ts 11) and grid_zone_lines (mcp/zoneLinesTool.ts 19)
    // (odd/tasks/CMD-79.md).
    // and merged together, CMD-108 1 (command/describe.ts 10 -> 11), CMD-116 2 (command/diff.ts 22 -> 23, command/main.ts
    // 81 -> 82), CMD-83 3 (versions/words.ts 55 -> 59, versions/diff.ts 11 -> 10), CMD-79 11 (edit/zoneLines.ts) and CMD-107 2
    // (quantities/access.ts 48 -> 50): 3,101 (odd/tasks/CMD-108.md, CMD-116.md, CMD-83.md, CMD-79.md, CMD-107.md).
    // and CMD-118 32: the review file's refusals and those of a note or an answer (review/notes.ts 32): 3,133
    // (odd/tasks/CMD-118.md).
    // and merged together, CMD-81 7 (command/diff.ts 23 -> 25, command/main.ts 82 -> 83, versions/words.ts 59 -> 63),
    // CMD-85 -1 (command/plan.ts 27 -> 26) and CMD-87 2 (quantities/change.ts 20 -> 22): 3,141 (odd/tasks/CMD-81.md,
    // CMD-85.md, CMD-87.md).
    // and merged together, CNT-70 13: lights put in rooms (edit/lights.ts 13; grid_add_item's lights in mcp/itemTools.ts are
    // tools words, not counted here) and LVL-57 2: a sloping ceiling's refusals (types/floorplan.ts 118 -> 120): 3,156
    // (odd/tasks/CNT-70.md, odd/tasks/LVL-57.md).
    // and CMD-138 4: the stages' refusals in the plan's schema (types/floorplan.ts 120 -> 124): 3,160 (odd/tasks/CMD-138.md).
    // and merged together with it, CNT-69 1 (edit/items.ts 27 -> 28: the hollow's refusal) and CNT-74 7 (quantities/change.ts
    // 22 -> 27, geometry/diff/summary.ts 4 -> 6: the fixtures' and columns' work): 3,168 (odd/tasks/CNT-69.md, CNT-74.md).
    // and CNT-69 9: a pool, tank or pit through grid_add_item (mcp/itemTools.ts 5, edit/items.ts 1) and
    // what its lining drawn decides (geometry/tolerances.ts 3), within the ceiling (odd/tasks/CNT-69.md).
    // and ARE-125 1: the unit mix's CSV heading for area in square feet (quantities/unitMix.ts 1)
    // (odd/tasks/ARE-125.md).
    // and ARE-127 11: grid_measure's laps, dead ends and a body carried (mcp/readTools.ts 9) and what
    // loopRoundLeast and carryTurnStep decide (geometry/tolerances.ts 2), within the ceiling (odd/tasks/ARE-127.md).
    // and ARE-130 1: a resize's refusal that lists piles, and a deck said on piles or not (edit/site.ts 71 -> 72)
    // (odd/tasks/ARE-130.md).
    // ARE-125 and ARE-130, one each over main's 3,168: 3,170.
    // and CNT-78 16: a wall type on one stretch of a wall, its receipts and refusals (edit/wallStretch.ts 16): 3,186
    // (odd/tasks/CNT-78.md).
    // and SHT-33 3: 3,189, a facade's --hide and --marks refusals in grid draw (command/draw.ts 56 -> 59).
    // and QAR-22 2: 3,191, grid ci's summary and its --fail-on warn (command/read.ts 34 -> 36); its own
    // findings, check names and hook are said from the message files.
    // and CMD-150 8: grid init --git, its refusals and the lines on .gitattributes (command/init.ts 18 -> 27, versions/git.ts
    // 22 -> 21): 3,199.
    // and SHT-66 11: 3,210, the construction set's settings and their refusals (types/sheet.ts 31 -> 34,
    // sheet/sheetFile.ts 19 -> 23, firm/standards.ts 19 -> 22) and grid sheet's --set (command/sheet.ts 11 -> 12).
    // and CMD-151 14: 3,224, git's diff driver: its help and refusals (command/diff.ts 25 -> 30) and its
    // sentences (versions/words.ts 63 -> 72).
    // and SHT-74 1: 3,225, grid sheet's --since (command/sheet.ts 12 -> 13).
    // and QAR-26 3: what glassJoint decides (geometry/tolerances.ts 827 -> 830), within the ceiling.
    // and SHT-75 3: 3,228, the refusals of the cover's lists and the sheet file's list of sheets (types/sheet.ts 34 -> 37),
    // in English as every other refusal of the sheet words is.
    // and CMD-155 65 fewer: 3,163, the DXF and IFC writers gone (geometry/export/ifc.ts 36, geometry/export/dxfProfile.ts 17,
    // export/dxfProfile.ts 5, command/export.ts 38 -> 31).
    // and SHT-95 11: what outsideStepMost and edgeDropGuarded decide (geometry/tolerances.ts 840 -> 851), within the ceiling.
    // and SHT-96 10: what walkHeadroom and eaveWalkStep decide, and headClearance's head-at-roof (geometry/tolerances.ts 851 -> 861), within the ceiling.
    // and FIX-9 5: what pagesCaptionReach decides (geometry/tolerances.ts 898 -> 900) and the sides a chain stands on in an interior elevation's answer (mcp/interiorAnswer.ts 11 -> 14), within the ceiling.
    // and SHT-90 22: grid figures's summary (command/read.ts 22 -> 23), grid_figures (mcp/figuresTool.ts 17) and what keyFigureGlassShare
    // and pagesWordGapMost decide (geometry/tolerances.ts 900 -> 904), within the ceiling.
    // and SHT-92 -3: what chainThinWall decided, gone (geometry/tolerances.ts 904 -> 901).
    // and SHT-100 2: grid sheet's --renumber (command/sheet.ts 14 -> 15) and grid_sheet's renumber (mcp/writeTools.ts 261 -> 262), within the ceiling.
    expect(left).toBeLessThanOrEqual(3163)
  })

  it('keeps the moved parts at none: the result record, the checks, the report, the drawings and the sheet', () => {
    for (const file of [
      'packages/rules/src/result/catalogue.ts',
      'packages/rules/src/result/inspect.ts',
      'packages/rules/src/checks/messages.ts',
      'packages/rules/src/checks/coverage.ts',
      'packages/floorplan/src/geometry/validate.ts',
      'packages/floorplan/src/geometry/rules/messages.ts',
      'packages/floorplan/src/types/readParts.ts',
      'packages/viewer/src/picture/scene.ts',
      'packages/cli/src/sheet/pages.ts',
      // After merging main at e486ccba: LVL-9's section, its list of what it took and the plan's marks.
      'packages/floorplan/src/geometry/section.ts',
      'packages/viewer/src/picture/drawingMarks.ts',
      'packages/cli/src/draw/drawSection.ts',
      // After merging main at 4fe29edc: COD-8's firm standards, their lines and where each was measured.
      'packages/rules/src/result/firm.ts',
      'packages/cli/src/firm/measure.ts',
      // After merging main at 90a933b1: HND-11's taped lengths, their table and a GLB's origin note.
      'packages/floorplan/src/geometry/taped.ts',
      'packages/cli/src/taped/table.ts',
      'packages/floorplan/src/geometry/export/gltf.ts',
      // After merging main at fbe5160e: CNT-10's phases, a part that stands when its wall does not.
      'packages/floorplan/src/geometry/phases.ts',
      // After merging main at ed8b9f75: CNT-4's flats list and its faults.
      'packages/floorplan/src/geometry/flats.ts',
      // After merging main at cf8b8084: LVL-5's walls through floors and floors that line up.
      'packages/floorplan/src/geometry/through.ts',
      'packages/floorplan/src/geometry/stacking.ts'
    ]) {
      expect(counts.get(file), file).toBe(0)
    }
  })
})
