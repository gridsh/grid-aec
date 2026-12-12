/**
 * CMD-7 (lab WR-11, F5, F7): the paragraphs Grid tells an agent in more than one place, written
 * once. The tool server's instructions (`INSTRUCTIONS`), the plugin's skill
 * (`distribution/listing.ts`), the guide for agents (`guide.ts`, `docs/agent-guide.md`, the
 * resource `grid://guide`) and the README's quick-start are made from these, and
 * `guide/__tests__/oneSource.test.ts` fails when one of them no longer carries a paragraph as
 * written here. `SHARED` says which carries which.
 *
 * Plain text, no markdown: the instructions are one line of text. Pure: no file, no network.
 */

/**
 * CMD-145: the library first. An agent that writes one Node script that imports `grid-aec` does
 * the work of 40 to 60 tool calls in one run, and the script is the record of what it did. The
 * guide opens with that script; the instructions and the skill open with this paragraph.
 */
export const LIBRARY_FIRST =
  'Prefer one Node script to many tool calls: import grid-aec, build with compileRooms and addOpening, check, measure and draw with checkPlan, planAreas and planToSvg.'

/** What Grid's tools do, and the one argument every tool takes. */
export const TOOLS_WORK_ON_PLANS =
  'Grid draws floor plans for any small space (a van, a cabin, a module, a container) as well as whole buildings, and gives a picture and the free-floor numbers in one or two calls: grid_view draws, grid_areas measures, and grid_export and grid_sheet make files, a whole-building 3D model (GLB) among them. Grid\'s tools read, measure, check, draw and change floor plans kept in plan files inside the project folder. Pass plan: the plan file, as a path inside that folder.'

/** BRF-1: the brief comes first, from the person's words. */
export const BRIEF_FIRST =
  'Before the first room, keep what the person asked for with grid_write_brief, from their own words, each wish given or assumed; every change then says which lines are met and which missed.'

/**
 * WRT-7: the person's units come from their words or their place, asked only when neither says,
 * and are recorded in the plan's `display`, which every drawing, figure and sheet follows. The plan
 * file stays in metres.
 */
export const UNITS_RULE =
  'Work in the person\'s units: settle them with the brief, from their words (12 ft, 1,800 sq ft, 4 m) or their place, and ask only when neither says. '
  + 'Record them with a display line in the rooms text (display ft-in, display m): Grid\'s drawings, figures and sheets follow it, and the plan file stays in metres. A length may carry its unit in one word (360cm, 12ft, 12\'6").'

/**
 * CMD-83: what an agent does before its first change to a plan, so "what changed" has an answer
 * from a fresh session. It comes after what a host shows first (MSG-32: that share is full); the
 * descriptions of grid_diff and grid_mark_start, always shown, say it too.
 */
export const BASELINE_FIRST =
  'Before the first change to a plan, check it has a version to compare with: Grid keeps the plan as it was as the marker start at the first change, unless a marker named start is there, and grid_diff with no since compares with it. since=first and since=last (or previous) name the plan before the first and the last change. To keep a version of your own, set a marker with grid_mark_start before the change; a marker is never replaced unasked.'

/**
 * CMD-154: who does what. Grid does not design and does not compose: Claude designs the building
 * and composes the set (its words, its drawings, its sheets), and Grid draws, checks and records.
 * SHT-85: the set in Claude's own layout is the way, made of Grid's parts, composed and checked
 * until clean; grid_sheet stays the quick set. The guide's "Your own set" gives the whole method.
 */
export const COMPOSE_AND_PRINT =
  'You design the building and compose the set; Grid draws, checks and records it, and picks no layout for you. Settle the design in the plan before any sheet. For a set in your own layout, draw every drawing with grid_part, place them on your own pages with tables from grid_schedule and figures from grid_areas, make the PDF with grid_compose, look at each page and fix the plan, and run grid_ci composed= until clean before handing over. For a quick set, grid_sheet prints Grid\'s own.'

/** WRT-1, WRT-2: rooms first is the main way to write a plan. */
export const ROOMS_FIRST =
  'Write a plan rooms first, the main way to write one: name the rooms with their inside sizes and neighbours, and the doors and windows by the rooms they join, and grid_write_rooms works out the walls.'

/** WRT-2: the plan file, not the rooms text, is the source of truth. */
export const SOURCE_OF_TRUTH =
  'The plan file is the source of truth; rooms text is a way of writing and reading it. To change a plan, read it back with grid_describe as=rooms, change the text and write it with grid_write_rooms. Each room\'s boundary is derived: never edit it by hand.'

/**
 * CMD-7 (lab WR-11): what every test model asked before its first plan: what to draw for a stair,
 * which word to use for an office or a toilet, whether a size is inside or outside, whether a
 * dividing line has a thickness, and what to do with an L-shaped room.
 */
export const FIRST_QUESTIONS =
  'A room\'s size is to the inside faces of its walls, unless its line says centre or outside. '
  + 'A stair is a room used as stair on every floor it joins, in the same place (through <top floor> writes it once); a lift is a room used as lift. '
  + 'A room\'s use is one of Grid\'s words: an office is office, a toilet or a WC is toilet, and the room\'s name keeps the person\'s own word. '
  + 'Where one open space has parts, such as a kitchen open to a living room, the line between them is a dividing line with no thickness: open on the room line, or a virtual wall. '
  + 'An L-shaped room is one room, written with polygon and its inside corners.'

/** CMD-7: where the whole guide and the plan's structure are, for an agent of the tool server. */
export const GUIDE_AND_SCHEMA =
  'grid://guide opens with that script: read it before a first plan. The plan\'s JSON Schema is grid://schema/plan.'

/**
 * What the guide, the server's instructions and the tools that write a plan, an export or a
 * sheet all say (HND-9). OBJ and GLB write each room's id, the sheet its name; the plan file
 * holds both.
 */
export const ROOM_NAMES_TRAVEL =
  'Room names and ids go into every export (OBJ, GLB) and sheet, and travel with the plan file: put a person\'s name in one only when the person asks, and then say so once. '
  + 'Who sits where belongs in the occupancy file beside the plan (plan.occupancy.json), which no export carries.'

/** How a report is retold: no verdict on the plan, only what the checks found and did not check (COD-9: Grid applies no code, so no label is carried). */
export const NO_VERDICT = 'When you retell what Grid said, never give a verdict on the plan, such as that it is allowed, signed off or up to code: say what the checks found and what they did not check. The checks are about the drawing (doors, stairs, passages, rooms with no way in), and the figures a firm sets against it are the firm\'s own, from its firm-standards file.'

/** Where a shared paragraph is carried. */
export type GuidePlace = 'instructions' | 'skill' | 'guide' | 'readme'

/**
 * Each shared paragraph, by name, with the places that carry it as written here, in the
 * instructions' order (MSG-32: what a host shows first comes first).
 */
export const SHARED: Readonly<Record<string, { readonly text: string; readonly in: readonly GuidePlace[] }>> = {
  LIBRARY_FIRST: { text: LIBRARY_FIRST, in: ['instructions', 'skill', 'guide'] },
  GUIDE_AND_SCHEMA: { text: GUIDE_AND_SCHEMA, in: ['instructions', 'skill'] },
  TOOLS_WORK_ON_PLANS: { text: TOOLS_WORK_ON_PLANS, in: ['instructions', 'guide'] },
  BRIEF_FIRST: { text: BRIEF_FIRST, in: ['instructions', 'guide'] },
  COMPOSE_AND_PRINT: { text: COMPOSE_AND_PRINT, in: ['instructions', 'guide'] },
  NO_VERDICT: { text: NO_VERDICT, in: ['instructions', 'skill', 'guide'] },
  ROOM_NAMES_TRAVEL: { text: ROOM_NAMES_TRAVEL, in: ['instructions', 'skill', 'guide'] },
  BASELINE_FIRST: { text: BASELINE_FIRST, in: ['instructions', 'skill'] },
  ROOMS_FIRST: { text: ROOMS_FIRST, in: ['instructions', 'skill', 'guide', 'readme'] },
  UNITS_RULE: { text: UNITS_RULE, in: ['instructions', 'skill', 'guide'] },
  SOURCE_OF_TRUTH: { text: SOURCE_OF_TRUTH, in: ['instructions', 'skill', 'guide'] },
  FIRST_QUESTIONS: { text: FIRST_QUESTIONS, in: ['instructions', 'skill', 'guide', 'readme'] },
}
