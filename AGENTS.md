# Working on Grid

Notes for agents and people changing this repository.

## Names

- Write "Grid" in sentences and `ongrid` in code.
- The commands will be `grid` and `ongrid`. They do the same thing.
- Internal packages use the `@ongrid/` scope. The scope is provisional. It appears in the
  package names under `packages/` and in imports between packages, and nowhere else.

## Layout

- `packages/floorplan`: the plan schema, geometry, validation and exporters. It stays pure: no
  React, no Three.js, no DOM and no network. Every tolerance and limit a check uses lives in one
  table, `src/geometry/tolerances.ts` (MSG-15), and is read through `tolerance()` or `limit()`;
  `src/geometry/__tests__/tolerances.test.ts` fails on a tolerance literal anywhere else in the
  geometry, validation or schema, and when the table in `docs/tolerances.md` no longer matches
  it. Its figures are Grid's own drawing checks and cite no document.
- `packages/floorplan/src/messages/` (MSG-11): Grid's own words, one file per language (`en.ts`, the
  source; `es.ts`, a draft translation, not reviewed), keyed by code with named placeholders, and
  `say`, which fills them with figures in the language's decimal mark and names as written.
  `uses.ts` holds the room uses with a label per language. A sentence Grid writes goes there and
  nowhere else: `packages/cli/src/__tests__/ownWords.test.ts` counts English sentences in every
  other source file against its list of what is left to move. See `docs/languages.md`.
- `packages/floorplan/src/geometry/areas.ts` (ARE-9): net, gross internal and gross external
  area per floor and per use, from the spaces and the worked-out outside walls. Every figure
  carries its rule from `MEASURES`, in Grid's own words; the table in `docs/areas.md` must match
  it, and no measuring standard is named anywhere but in a figure record (a test checks both).
  The CLI's `quantities/areas.ts` adds room sizes, free floor, circulation and each figure's state.
  `partyWalls.ts` (ARE-14) measures a flat, or the rooms in no flat, to the middle of its party walls.
- `packages/floorplan/src/geometry/arc.ts` (CNT-18): a curved wall (C21, `arc` in the schema):
  its curve worked out from its centre and sweep, its faults, and the stations straight pieces
  follow it by. Read a wall that may be curved through `wall.ts`: `wallLength`, `wallFrameAt`,
  `wallSegments` (its chords) and `wallSliceShape` (its faces as true arcs); `wallAxis` throws
  for a curved wall, so no code takes its chord for it.
- `packages/floorplan/src/rooms/` (WRT-2): writing a plan rooms first and reading any plan back
  as rooms text. `compile.ts` works out the walls, their kinds, the room boundaries and the
  openings' places from rooms text (the language is in its header); `read.ts` reads a plan back
  and checks the reading by writing it again, so it loses nothing; `stamp.ts` keeps what the
  plan records about how it was written (`written`), the text itself included (WRT-87), which
  `read.ts` gives back while it still writes the plan; `language.ts` reads a display line's
  `language` words, which the compiler does not. The plan file is the source of truth and
  rooms text a way of writing and reading it. `fixtures/rooms/` holds the lab's eight buildings
  as rooms text with their originals; `rooms/__tests__/buildings.test.ts` holds them to it.
  `curves.ts` (WRT-78) writes curved rooms and sides (`circle`, `oval`, `arc`, `band`, `curve
  radius`) as outlines traced by pieces at fixed turns, and joins the walls on one curve into one
  curved wall once the walls are worked out. `bayWindows.ts` (WRT-88) puts a bay window line's
  curved or canted bay into a room's side, its walls named after it and its windows aimed at
  their facets or their places along the curve.
  `grids.ts` (WRT-83) writes the structural grids, straight or radial (`grid ... polar`), and
  `columns.ts` sets columns out on their crossings or in a ring once the grids are known.
  `roomRows.ts` (WRT-96) writes a row of rooms by count (`rooms` lines) as each room's own lines,
  and `respace.ts` gives a row a new count and says what it breaks (`grid_respace_row`,
  `packages/cli/src/mcp/roomRowTool.ts`). `taped.ts` (WRT-97) reads a survey's `taped` lines by a
  room's sides and corners and sets them on the plan as drawn, for rooms text and for
  `grid_record_taped` (`packages/cli/src/mcp/tapedTool.ts`, its change `edit/taped.ts`); `face` on
  a wall line writes that wall by its face, last, once every step has read its centre line.
  WRT-109: `hatches.ts` (a `hatch` line, a window of the hatch kind), `sidePatterns.ts` (opening
  patterns on a room's side, read back and placed by `grid_add_opening`'s `count` and `every`,
  `cli/src/edit/patternOpening.ts`) and `roofWindows.ts` (`height to roof`, the window's top on the
  roof, its shape in `geometry/roofOpenings.ts`).
  WRT-110: `patch.ts` (rooms text merged a line at a time, `grid_write_rooms mode=`, and read a
  floor or a room at a time, `cli/src/mcp/patchRooms.ts`), `variants.ts` (a unit's `variant` lines,
  flat types of one product) and `starters.ts` (a typical home from its kind and size,
  `grid_start_homes` in `cli/src/mcp/startHomesTool.ts`).
  WRT-111: `moduleGrid.ts` (the `module` line's planning module grid, rooms sized `<a> x <b> modules`
  and placed `at module <i>,<j>`, and the modules each room and floor takes, worked out on the plan
  as written) and `stands.ts` (rooms and rows of numbered stands standing free in a hall, added as
  its zones once the walls are worked out, and read back as their own room lines).
  WRT-112: `outlineLayout.ts` (a first layout from the brief filling a stated outline, the brief's
  footprint or the plot less its set-backs, on a planning module or none; `cli/src/brief/layout.ts`
  calls it) and `repeatAlong.ts` (a unit repeated along a line or curve, each room cut to an
  outline less its outside wall, its openings carried to the side as cut).
  WRT-113: `layoutMain.ts` (a first layout's main space, which every room opens off with no hall,
  the names of the rooms it adds in the plan's language, and a room's least side for a turning
  circle), `wraps.ts` (a room that `wraps` a neighbour, a band one wall off its outer edge, and a
  polygon edge that `follows` a room) and `shopfront.ts` (the door kind `shopfront` on a door line:
  its leaf's place, transom and stall riser; its parts in `geometry/openingParts.ts`).
  WRT-114: `corners.ts` (a polygon's corners rounded, `corners round <r>`, as curved walls),
  `holes.ts` (a room `around` others, a hole with its wall for each) and curved ramps in
  `parking.ts` (`curved`, `radius <inner> to <outer>`, `sweep`); `geometry/parking.ts`'s
  `rampCircle` reads a middle line on one circle as an arc, which the drawing gives as true arcs.
  WRT-115: `survey.ts` (a `survey ... end` block, a room placed by a least-squares fit of its
  sides, diagonals and angles, kept as its taped lengths with where they fail to close) and
  `rough.ts` (the `rough` line's reconciling of a floor's rectangles, halls stretched and unknown
  areas, run at the top of `emit`, and the `front|back of`, `between` and `off` placing).
  WRT-116: `openingSet.ts` (an opening's `set inside|middle|outside|<m>` on its line, read back),
  `freeCurveWalls.ts` (`wall <id> ellipse|spline|polyline ...`, C37 walls by their curve's words,
  read back with them) and `curvedNeighbours.ts` (`rooms/beside-curve`: a straight side against a
  curve, refused with the stretch and the `follows` polygon that shares it).
- `packages/floorplan/src/geometry/patterns.ts` (LVL-8): opening patterns (`patterns`, C12 in
  `types/floorplan.ts`) expanded into plain openings (`expandPatterns`, `withPatterns`). Every
  reader expands first (`loadPlan` unless read whole, `inspectPlan`, `exportPlan`, the pictures),
  so exporters and checks see plain openings only; the commands that write the plan keep the
  patterns. `facade.ts` works out a side of the building in elevation (`planFacade`) from the
  floors' outlines, levels, slabs and roofs; the viewer's `picture/facade.ts` only draws it.
- `packages/floorplan/src/scan/` (HND-12): a phone room scan read in, Apple's room model first.
  `roomModel.ts` reads the scan (its shape in Grid's words is in its header), `toPlan.ts` pairs
  each wall's two faces and writes the rooms through `compileRoomsText`, marking every part
  `scanned` and listing what it assumed, and `evidence.ts` is the scan kept beside the plan
  (`<plan>.scan.json`, written by `packages/cli/src/command/scan.ts`), keyed by the scan's ids,
  which a re-scan is matched to. Test scans are invented in `test-support/roomScan.ts`, never
  copied from a real scan or Apple's samples.
- A trace image under the plan (HND-10, C31): `packages/floorplan/src/geometry/trace.ts` works out
  its scale (from `calibration`, two points and a length, or `scale`), its floor, its corners and
  the one transform it is drawn with; `packages/cli/src/trace/traceImage.ts` reads the picture
  through the project's files (a `.png`, `.jpg` or `.jpeg`, checked by its header, or a PDF page's
  largest raster picture, `pdfImage.ts`, VEW-67) and says what became of it; the viewer's `planPicture` draws it, given as a `data:` address, over the rooms'
  fills and under every line, and reads no file. A path that is not a picture inside the project
  folder is never followed: `loadPlan` reads the plan without it and `grid check` says why (MSG-20).
- The site in 3D (CNT-60): `packages/floorplan/src/geometry/siteScene.ts` gives the site's
  things and the context shapes as plain blocks on the ground (neighbours, fences, paths, paving,
  trees, pools' water), `groundPlane.ts` cuts the ground to the plot and over the pools, and a
  party wall (`partyWall` in `scene3d.ts`) is drawn as a cut. The viewer's `canvas3d/Site3D.tsx`
  draws the blocks in the app and every still; a GLB of the whole building writes them in its
  `site` node (`toBuildingGlb`'s `site`).
- The sun (CNT-58): `packages/floorplan/src/astronomy/sunPosition.ts` works out where the sun is
  for a day, a time and a place (its series' coefficients are astronomy, not tolerances, so they
  live there and not in the tolerance table); `geometry/sunShade.ts` turns it onto the plan by its
  north, casts the shadows of the floors' outlines, the walls round outdoor space, fences and trees
  on level planes, gives each open space's share in sun and each building face's sun. The CLI's
  `quantities/sunPath.ts` words it for `grid_measure what=sun` with a date; `grid_view` and
  `grid_export` take `sun` (`mcp/sunArgs.ts`). Times are solar unless an offset is given.
- `packages/floorplan/src/geometry/items.ts` (CNT-12): the plan's fixtures (`items`, C6 in
  `types/floorplan.ts`): their footprints, symbols, rooms, the floor they take and their checks.
  CNT-11 decided fixtures first; CNT-20 added furniture (`FURNITURE_KINDS`), and every kind is one
  entry of the kinds registry (`itemKinds.ts`). A fixture is never a wall or a room.
- `packages/floorplan/src/geometry/partTypes.ts` (CNT-15): named wall, door and window types
  (`types`, C24 in `types/floorplan.ts`) and room finishes. `withTypes` fills each part from its
  type when the plan is read, records it in `typed` and `statedWall` and `statedOpening` leave it
  out of the file, so a reader reads the part and a change to the type reaches every part of it.
  The quantities by type and finish are the CLI's `quantities/finishes.ts`; the change is
  `edit/types.ts` (`grid_change_type`, `grid edit type`).
- `packages/floorplan/src/geometry/itemKinds.ts` (CNT-20): the one registry of the kinds of
  thing an item may be (`ITEM_KIND_DEFINITIONS`, `registerItemKind`): each kind's group (a fixture
  takes free floor, furniture none), word, agent text, plain symbol and own checks. Every reader
  of a kind (the drawing, the DXF and IFC, the counts and the check) goes through it, so a new kind
  is one entry; `__tests__/itemKinds.test.ts` holds a dummy kind to reaching all of them.
  `src/library/` (C30) is the library placed from by name: `builtIn.ts` Grid's own sizes and
  typical rooms, `index.ts` the lookup (the plan's own `library`, an office's files, Grid's) and
  placing; `withLibrary` in `types/floorplan.ts` fills an item from its entry, `statedItem` writes
  it back. The CLI reads the office's `library/` folder beside the plan (`src/library/office.ts`)
  and places with `grid_place_item` (`edit/place.ts`). See `docs/library.md`.
- `packages/floorplan/src/geometry/columns.ts` (CNT-16): the plan's columns (`columns`, C25), a
  thing of their own, never a wall, a room or a fixture: their footprints, the room each stands in,
  the floor it takes off that room's area (`roomColumnArea`, read by `roomFloorArea`), the floors it
  rises `through` and its checks. `structuralGrid.ts` works out a named grid's lines (`grids`) and
  the dimensions of their spacing; a grid is drawn only.
- `packages/floorplan/src/geometry/parking.ts` (CNT-19): parking bays (`bays`, C29), things of
  their own, never rooms: their footprints, each floor's count by number (`planBayCounts`) and
  their checks; and ramps (`ramps`) between two floors, laid out as stairs are (`planRamps`): the
  two levels in metres, the length along the middle line, the slope worked out beside the one the
  plan states. A ramp opens its upper floor's slab (`envelope.ts`). A swept-path check is not here.
- `packages/floorplan/src/geometry/modules.ts` (LVL-33): volumetric modules (`moduleTypes` and
  `modules`, C23 reopened), boxes made in a factory, never walls or rooms: each module's footprint,
  its six parts (four walls, floor, ceiling), its gross and net area, its checks (overlap, a joint
  narrower than its types state) and the schedule by type (`moduleSchedule`), which
  `grid_schedule of=modules` (`cli/src/mcp/moduleAnswer.ts`) words and the IFC writes as one
  assembly per module.
- Typical floors and unit types (LVL-37, `floorTypes` and `unitTypes` in the plan): the parts stay
  whole in the plan's lists and a type says which are copies of which. `geometry/linked.ts` finds a
  part's copies by where they stand (on a unit, carried box to box and mirrored), and
  `packages/cli/src/edit/linked.ts` makes every change written through `writeChange` on each copy,
  so no edit carries copies of its own; a patch marked `notCarried` is made where it says only.
  `grid_link` (`mcp/linkTools.ts`, its change `edit/linkTypes.ts`) names the types over floor ranges
  (`floorsInRange`: `l04-l33`), keeps parts as a copy's own and takes rooms out of some copies.
- `packages/floorplan/src/types/facts.ts` (CNT-9): facts of the person's own, in `properties` on
  walls, openings, rooms and floors (C9 in `types/floorplan.ts`), and a room's stated `number`. Grid
  checks nothing against a fact. A field that carries one is listed in `FACT_FIELDS`, and the
  sheet places it in `FACT_COVERAGE` (`packages/cli/src/sheet/coverage.ts`).
- `packages/floorplan/src/geometry/phases.ts` (CNT-10): a plan's phases, `existing`, `demolished`
  and `new` on walls, openings and rooms (C16 in `types/floorplan.ts`). `planInState` gives the
  building before or after the work; everything that measures or checks reads it after
  (`surveyPlan`, `planAreaFigures`, `checkLocalRules` and the like), `validatePlan` checks each
  state on its own, and the drawing and the exports read both, each part with its phase. A plan
  with no phase is read as before. `mergeBase` reads a fit-out's `base` plan in as existing; the
  command reads the base file in `command/plan.ts`, and `cli/src/edit/phases.ts` makes an edit of a
  plan with phases the work. CMD-85: a base may have a base (`command/plan.ts` follows the chain);
  a fit-out restates a base wall or opening by its id with a phase, `geometry/baseWork.ts` reads
  the base's rooms in unless replaced, and `cli/src/edit/baseWork.ts` writes an edit that reaches
  a base part into the fit-out as restated parts, never into the base. Rooms text writes a fit-out
  with its `base` line (WRT-75, `packages/floorplan/src/rooms/base.ts`): the rooms rest on the
  base walls their faces lie on, which are never written into the fit-out. Rooms text writes
  phases with `phase <word>` (WRT-81, `packages/floorplan/src/rooms/phases.ts`): the text is
  written before and after the work and the two made one plan, walls by what stands in each.
  ARE-75: the reading tools' `state` (`src/mcp/stateArg.ts`) reads the building before or after
  the work as a plan of that state alone (`planAsItStands`, `packages/cli/src/quantities/phaseState.ts`,
  kept with the frozen plan, never changing it), and `phaseAreas` there is `grid_areas state=both`'s
  area table of the work. CMD-88: `geometry/rebuilds.ts` reads a demolished wall and a new wall in
  its place as one wall rebuilt, so the rooms and doors on it stand in both states;
  `grid_rebuild_wall` (`cli/src/edit/rebuild.ts`, in `phaseTools.ts`) makes one.
  CMD-82: named, ordered stages of the work (`packages/cli/src/stages/`: `model.ts` each part's
  stages and `planAtStage`, the plan with one stage's work as its phases, `read.ts` a loaded plan
  at a stage). CMD-138: they are the plan's own `stages` (C39); `file.ts` reads the
  `<plan>.stages.json` an older Grid kept beside the plan, used only when the plan has none, and
  `grid_set_stages` moves its stages into the plan, leaving the file in place, no longer read. `grid_stages` and `grid_set_stages` (`src/mcp/stagesTools.ts`);
  the reading tools that take `state` take `stage` too (`src/mcp/stageArg.ts`'s `staged`, which
  `readPlan` applies through the call's context), and `grid_diff stage` compares one stage's work.
- A survey drawn from its own numbers (HND-11): a wall may be placed by a face (`face` in
  `types/floorplan.ts`); the reading moves it to its centre line and records `placedBy`, and
  `statedWall` writes the face back. Every change that moves a wall end goes through
  `wallWithEnds`, so no centre point lands in a file as a face. `geometry/taped.ts` sets the
  plan's `taped` lengths against the drawing; the CLI's `src/taped/table.ts` prints them after
  `grid check` and every change. `geometry/export/origin.ts` decides where an export writes a
  plan from: `site.origin` for a plan far from (0, 0), and the GLB keeps that offset in one node.
- `packages/rules`: the checks that apply a figure from a building code, and the figures,
  each with where it was read and how far it has been checked. See its `README.md` before
  adding or changing a rule. It also holds the front door, `inspectPlan` (MSG-1,
  `src/result/`): one call that never throws and returns one record, one list with one count,
  for `grid check` and `grid_check`. `docs/result-contract.md` is the record's contract, and a
  test fails when it and `src/result/catalogue.ts` list different codes. A new message code
  gets its one wording, what is needed and the fix in that catalogue, and its row of the code
  table and its entry for agents in the change's fragment, `changes/<ID>.md` (see Rules).
- A firm's own standards (COD-8): `firm-standards.json` beside the plan, read and checked in
  `packages/cli/src/firm/` (`standards.ts` the file, `measure.ts` the plan measured by CNT-13's
  indicators and ARE-9's net area) and worded in `packages/rules/src/result/firm.ts` as `firm/`
  findings under their own heading, never with a code's figures. `docs/firm-standards.md`.
- `packages/viewer`: the 2D and 3D views. It draws what the core gives it and never
  computes geometry of its own. A look (SHT-1, `src/picture/look.ts`) is a named set of values
  the one drawing function, `planScene`, applies to the same geometry: `working` for the screen
  and every picture an agent gets, `technical` for sheets and `grid draw`, black on white with
  line weights in millimetres on paper from a pen set chosen by scale (1:50, 1:100, 1:200).
  The maps for a program, `minimap` and `bare` (VEW-109, `src/picture/minimap.ts`), are drawn
  apart from `planScene`, with no text, at a set pixels per metre and with rooms left out as wall.
- `packages/cli`: the `grid` command (`ongrid` runs the same file): `init`, `write`, `edit`, `mark`, `diff`, `check`,
  `describe`, `draw`, `export`, `sheet`, `tidy`, `preview`, `serve` and `mcp`, in `src/command/`. `write`
  (WRT-2) writes a plan from rooms text, the main way to write one, or with `--scan` from a phone
  room scan (HND-12); `describe --as rooms` reads
  it back. `tidy` (MSG-12) lists the
  library's wall faults and makes the chosen fixes on the plan file as read. `describe` (VEW-5, `src/describe/`)
  prints the plan in three lengths, for a person (never an id) or an agent (`--for agent`), and
  walked room by room as its long form (VEW-9, `walk.ts`, `--length walk`); a route's walked
  length is `src/quantities/walked.ts`. A
  folder holding `grid.json` (`grid init` writes it) is a Grid project: there `check`,
  `describe`, `draw`, `export` and `sheet` read its `plan.json` when no plan is named. `check`
  (MSG-10) is short by default and whole with `--full`; `--seen <n>` sets a note aside as seen in
  `<plan>.seen.json` beside the plan (`src/seen/marks.ts`), keyed to the content of the parts the
  note is about, so a change to one of them makes it new again. A seen note is always listed. `npm run build` bundles it with esbuild into
  `packages/cli/dist/grid.mjs`, which is git-ignored. The `grid` and `ongrid` bins point to
  `bin/grid.mjs`, a committed launcher that runs it, because npm links bins at install time. Its end-to-end tests run that file as a
  child process; `npm test` builds it first. Every option is strict: an unknown, repeated or
  meaningless one is refused by name.
- `grid serve` (CMD-5, `packages/cli/src/mcp/`) is the tool server an agent uses: 80 tools named
  `grid_…`, in a fixed order (`grid_project` first, `projectTool.ts` (CMD-18); `grid_help` second (CMD-52, `helpTool.ts`); then reading tools by the requests they answer, the problem report
  last of them (CMD-13, `src/report/`, which sends nothing), then the preview and the preview
  page's own call (VEW-4, `previewTools.ts`), the
  export, the sheet, the start marker (WRT-8), the seen mark (MSG-10, `seenTool.ts`), the brief (BRF-1,
  `briefTool.ts`), Grid's words in the person's language (MSG-24, `wordsTool.ts`), the last change undone and an earlier version restored (CMD-44, `versionTools.ts`), and the tools that change the plan, tidy's fixes where walls meet (WRT-36,
  `tidyTool.ts`), a fit-out started on a base plan (WRT-75, `fitOutTool.ts`, its plan `edit/fitOut.ts`), a plan copied to a new option file (CMD-60, `copyTool.ts`, and `grid copy`), one design written in several sizes and read back with one take-off across them (CMD-90, `sizesTool.ts`, its design and writing in `src/sizes/`, see below), any other field of a part set by id (CMD-42, `setTool.ts`, its change `edit/set.ts`), facts of the person's own and a room's number (WRT-74, `factsTool.ts`, its change
  `edit/facts.ts`), lengths taped on site recorded (WRT-97, `tapedTool.ts`, its change `edit/taped.ts`), the finishes of many rooms, per wall face and in height bands (CNT-51, `finishesTool.ts`, its change `edit/finishes.ts`), zones drawn across the plan by lines that split rooms and mark bulkheads, every room given its zone as a fact (CMD-79, `zoneLinesTool.ts`, its change `edit/zoneLines.ts`), zones marked inside one open room by an outline or a strip, no wall drawn (CMD-75, `zoneTool.ts`, its change `edit/zones.ts`), a stair between two floors (LVL-21, `stairTools.ts`, its changes `edit/stairs.ts`,
  its rooms text line `packages/floorplan/src/rooms/stairs.ts`), the buildings of a site (LVL-23, `buildingTools.ts`, its change `edit/buildings.ts`) and one of them read back, written, added to, taken out and placed again (CMD-47, the changes in `edit/buildingEdits.ts`, its parts found by `edit/buildingParts.ts`), buildings, flats or rooms moved by an offset or to a line (CMD-65, `moveTool.ts`, its change `edit/move.ts`), a drafter's changes to an exported DXF or IFC read back by the ids Grid wrote into it (CMD-131, `readBackTool.ts`, its reading `src/readBack/`), massing floors' outlines moved, turned and resized on all a building's floors (ARE-92, `outlineTool.ts`, its change `edit/outline.ts`), the floors' floor-to-floor, written as their levels (LVL-24, `levelsTool.ts`, its change `edit/levels.ts`, the levels read in `packages/floorplan/src/geometry/floorToFloor.ts`), fixtures and furniture added against a wall,
  moved and taken out, and rooms furnished with their usual sets, and seat rows laid out along an edge (CNT-45, `itemTools.ts`, its changes `edit/items.ts`, CNT-61's `edit/furnish.ts`, CNT-65's `edit/seatRows.ts`, its rooms text line
  `packages/floorplan/src/rooms/items.ts`, which also moves an item with the wall it stands against), parking bays placed in rows and a ramp between two floors (CNT-46,
  `parkingTools.ts`, its changes `edit/parking.ts`, its rooms text lines `packages/floorplan/src/rooms/parking.ts`), a row of volumetric modules placed and stacked (LVL-33, `moduleTools.ts`, its change `edit/modules.ts`), the plot, north and the site's things (CNT-41, `siteTools.ts`, the changes in
  `src/edit/site.ts`, the lines in `packages/floorplan/src/rooms/site.ts`), the lots of a community with their facts and the house plan placed on each by reference, read back with the houses' figures rolled up (ARE-95, `lotTools.ts`, `grid_set_lots` and `grid_lots`, its change `edit/lots.ts`, its figures `quantities/lots.ts`, its geometry `packages/floorplan/src/geometry/lots.ts`), party walls by a room's side and the neighbours round the plan (CNT-60, `contextTools.ts`, its changes `edit/context.ts`), the plan's name, the site's name and address, its language, units, north and floor names in one call (CNT-50, `planTool.ts`, its change `edit/plan.ts`), the trace image set, placed, scaled and turned (VEW-67, `traceTool.ts`, its change `edit/trace.ts`), notes, tags, symbols, routes and sketch lines on the drawing (SHT-22, `annotateTool.ts`, its change `edit/annotate.ts`, the lines in `packages/floorplan/src/rooms/notes.ts`) and then the saved views last (VEW-3, `viewTool.ts`)).
  CMD-52: `tools/list` gives each tool short (`toolList.ts`, made mechanically from `toolDefinition`,
  so a new tool's text needs no edit there) and `grid_help` gives it whole; `--tools` lists only the
  groups named (`toolGroups.ts`, a tool not named there goes by its hint), and
  `__tests__/toolList.test.ts` holds each list under a ceiling in tokens.
  Every answer goes through `budget.ts` (CMD-39), which keeps it to about 20 KB and adds `whole`
  and, on the reading tools, `page` to every tool's arguments.
  Each is written once in `readTools.ts`, `writeTools.ts`, `roomRowTool.ts`, `previewTools.ts`, `reportTool.ts`, `seenTool.ts`, `briefTool.ts`, `wordsTool.ts`, `tidyTool.ts`, `fitOutTool.ts`, `copyTool.ts`, `setTool.ts`, `factsTool.ts`, `tapedTool.ts`, `finishesTool.ts`, `zoneLinesTool.ts`, `zoneTool.ts`, `stairTools.ts`, `levelsTool.ts`, `itemTools.ts`, `parkingTools.ts`, `siteTools.ts`, `lotTools.ts`, `contextTools.ts`, `planTool.ts`, `traceTool.ts`, `annotateTool.ts`, `versionTools.ts`, `mapTool.ts` (VEW-103, a robot map, an occupancy grid per floor in one frame, rasterised by `src/export/robotMap.ts`) or `viewTool.ts`; `toolkit.ts` turns its argument list into both the input schema and the
  check. The measuring is in `src/quantities/` (CNT-9's asking across parts by their fields and
  facts, for `grid_fields`, `grid_find` and `grid_count`, in `query.ts`), the changes in `src/edit/`, the views in
  `src/draw/views.ts`. A 3D picture is taken from one camera record (VEW-3,
  `packages/floorplan/src/geometry/camera.ts`): `src/draw/cameraAsk.ts` turns a call into it,
  and the app's 3D view and the stills open at it (`recordCamera` in `packages/viewer`). `src/mcp/__tests__/tools.test.ts` fails when a tool loses its prefix,
  title, hint, examples or output schema, or when the order changes; `replay/replay.test.ts`
  replays the lab's five Y conversations and holds the score. A description starts "Use this
  when…" and says when not to use the tool.
- The edits (WRT-3, `packages/cli/src/edit/`): one sentence of request is one call. `edits.ts`
  holds the patch every change makes and the opening and side moves; `merge.ts`, `split.ts`,
  `addRoom.ts`, `stretch.ts` and `rename.ts` the room edits; `convert.ts` (CMD-69) a room given another use with the rooms knocked in and the rooms and doors that serve only it, its steps made one patch by `sequence.ts`; `addOpening.ts` (WRT-72) a door or window added to the plan as it is, `extension.ts` (WRT-108, `grid_add_extension` in `src/mcp/extensionTool.ts`) an extension across a side of the building, its party walls carried out and its own roof, and `seat.ts` where openings go when
  walls change (an opening's `anchor`, else its place in the building). `phaseMarks.ts` (WRT-73,
  tools in `src/mcp/phaseTools.ts`) sets phases: the survey marked existing, parts by id or room,
  one plan from a before and an after; an edit given `correction` skips `phasedPatch`. The room edits are the
  tools in `src/mcp/editTools.ts` and the verbs of `grid edit` (`src/command/edit.ts`), made
  from the tools' own arguments. `edit/__tests__/requests.test.ts` replays the lab's six flat
  requests (WR-2) against the hand-made versions in `packages/floorplan/fixtures/edits/`.
  `batch.ts` (CMD-91) gives many rooms or openings, picked as `grid_find` picks, the same change
  in one patch, step by step through `thenPatch` (`grid_change_rooms`, `src/mcp/batchTool.ts`;
  `grid_change_opening` with `openings` or `where`).
- One design in several sizes (CMD-90, `packages/cli/src/sizes/`): `<name>.sizes.json` beside
  the plans holds one rooms text with `$name` for each figure that changes with the size, the
  sizes, the types they share and the parts that take them. `design.ts` reads and checks it,
  `write.ts` writes every size through `writeRoomsIntoProject` and gives it the design's types,
  refusing a size changed since the design wrote it, and `table.ts` is the take-off across plans
  and its difference. The sizes are ordinary plans: no plan names its design. See `docs/sizes.md`.
- The brief (BRF-1, `packages/cli/src/brief/`): what the person asked for, in `<plan>.brief.json`
  beside the plan. `brief.ts` reads and writes it (each wish with a level, a quote and `given` or
  `assumed`; the person's own figures under their heading, an unknown one refused with the known
  ones), `lines.ts` measures each wish against the plan by the same rules as `grid_areas` and
  `grid_measure` and writes it met or missed, never as a score, and `answer.ts` adds the lines to
  every change's answer and the one reminder on a first plan with no brief. `grid_write_brief`
  writes it; `docs/brief.md` is its page.
- Accessibility measurements (CNT-17, `packages/cli/src/quantities/access.ts`, `grid_measure
  what=access`): for the rooms and routes a plan marks (`accessible`, C14), or every room, each
  door's clear width, each corridor's narrowest point, turning space and the steps on the way in,
  from CNT-13's, LVL-3's, LVL-4's and LVL-7's measures. Numbers are set only against the brief's
  figures, said as "your figure", and a code's once `confirmedFigure` (`packages/rules`) gives
  one: a named person checked it. No line says a plan is accessible. `doorApproach.ts` (CMD-117)
  adds each door's clear floor on both faces and beside its latch edge, the corridors with each
  door that swings into them open, and the depth between two doors in series.
- Figure packs (CMD-101, `packages/cli/src/figurePacks/`, `grid_measure what=figures`): a
  document's access or small-home figures, each with its edition and clause, in
  `figure-packs/<pack>.json` beside the plan, set against the plan by CNT-17's measures and the
  room height, each "not yet checked" until a named person is listed in its `verifiedBy`. A pack
  runs only in its `places`, and with `adoptedIn` only where the plan's address names an area.
  Grid writes nothing to a pack; its two samples hold invented figures. `docs/figure-packs.md`.
- `grid diff` and `grid mark` (WRT-8, `packages/cli/src/versions/`, tools `grid_diff` and
  `grid_mark_start` in `src/mcp/diffTools.ts`): the plan against a start marker
  (`plan.markers.json` beside it, the latest `MARKERS_MAX`) or a commit, read from the
  project's own `.git` without running git (`git.ts`). CMD-44: every change to a plan file is
  logged in `plan.history.jsonl` beside it with the plan it replaced kept in `plan.checkpoints/`
  (`history.ts`, written by `guardedRun` in `src/mcp/revisions.ts` for the tool server and by
  `recorded` for `grid edit`, `grid write` and `grid tidy`); `named.ts` is the one reading of a
  version's name (`since`, `to`), `fields.ts` every field that changed, and `restore.ts` what
  `grid_undo` and `grid_restore` (`src/mcp/versionTools.ts`) put back. The comparison is the core's
  `compareBuildings` (`packages/floorplan/src/geometry/diff/building.ts`), which pairs by place
  first (`place.ts`); a floor turned or moved whole is one line (CMD-116, `floorMotion.ts`); the picture is the viewer's `comparisonPicture`.
  first (`place.ts`); the picture is the viewer's `comparisonPicture`.
- Review notes (CMD-118, `packages/cli/src/review/notes.ts`, tool `grid_review_notes` in
  `src/mcp/reviewTool.ts`): numbered notes in `<plan>.review.json` beside the plan, each with who
  raised it, its status and thread, the parts it is about (hashed as the seen marks hash theirs)
  and the revision, marker and logged change it was raised at. Never in the plan or an export.
- The preview (VEW-4): one viewer page, `packages/viewer/src/page/previewPage.ts`, that shows the
  plan in 2D (the viewer's SVG) and 3D (a still through the camera record) and draws only what the
  page's tool, `grid_preview_sync`, gives it. The tool server serves it as an MCP App resource
  (`ui://grid/preview`, `projectResources` in `serveTools.ts`); `grid preview`
  (`packages/cli/src/preview/localServer.ts`) serves it on 127.0.0.1 for hosts that show none.
  Page and agent share one record beside the plan, `<plan>.preview.json` (`src/preview/record.ts`):
  what is shown, the camera, what the person selected, the ids picked out and the room framed. A
  click on the 3D picture is met in the core (`pickInModel`, `geometry/pick.ts`).
  VEW-110: with WebGL the page draws the 3D itself (`page/live3d.ts`, a renderer of its own, no
  Three) from the core's `liveModel` (`geometry/export/live.ts`, the export meshes by plan id),
  sent once by `grid_preview_sync` with `model: true`; the library's `planViewer`
  (`packages/cli/src/api/viewer.ts`) writes the same page whole for a developer to embed.
- The person's marks (CMD-133, `packages/cli/src/personMarks/`): areas, lines, arrows and notes
  drawn with the preview page's pens, kept in `<plan>.marks.json` beside the plan (`record.ts`),
  never in it, each with the room and parts it touches (`touches.ts`, by `markReach`). The page
  draws them through `grid_preview_sync`'s `mark` and `unmark`; the agent reads, answers and
  clears them with `grid_marks` (`src/mcp/marksTool.ts`). CMD-134: the page's Move pen turns a
  drag of a wall, a room's side, a door or a window into a request on an arrow mark (`ask.ts`):
  the way the part can move, the distance rounded to `askStep` and the usual tool's call that
  would make it. The page never writes the plan.
- The library (CMD-73, `packages/cli/src/api/`): `import { compileRooms, checkPlan } from 'ongrid'`,
  each call in memory with no project folder (`loadPlanText` given no project) and a refusal
  returned as its error record. A change runs `writeChange`'s steps without the file
  (`api/change.ts`). `npm run build` bundles it into `dist/index.mjs` and writes its types whole,
  with no import of Grid's sources or `zod`, into `dist/index.d.ts` (`declarations.mjs`).
- `grid mcp` is the same server under the name agents start it by: `npx -y ongrid mcp` (CMD-9).
  `src/mcp/protocol.ts` answers both eras of the protocol: `initialize` for older clients, and
  for 2026-07-28 clients the version in each request's `_meta` and `server/discover`; a version
  it does not speak is refused with the ones it does. It keeps no state between lines.
  `grid mcp --http` (CMD-68, `src/mcp/http.ts`, on Node's own `http`) serves the same `handleLine`
  over streamable HTTP: a session per `initialize`, a project per session below `--projects`
  (checked by the resolver), 127.0.0.1 unless `--open-to-network`, Host and Origin checked, and
  each file an export or sheet wrote linked at a random `/files/<token>` (`writtenFiles`).
- `grid sheet` (VEW-7, `src/sheet/`) writes an A3 PDF of the plan: `pages.ts` decides what
  is on each page from existing code (`planAreas`, `floorElevations`, `planFacts`, `checkPlan`),
  `pdf.ts` lays it out, and the pictures come from `drawPlan` and `drawStill`. The sheet never
  draws or measures a part of its own. `coverage.ts` says what it does with each top-level part
  of `FloorPlan`; a part added to the schema fails the type check there until it is placed.
  `tapedSheet.ts` (SHT-31) is the check sheet's "Taped lengths" page, differing lengths first, and the first
  page's line about them; `drawnFrom.ts` is the "Drawn from" page, the trace image beside the plan.
  Its fonts, Source Serif 4 and Source Sans 3 (OFL 1.1), are in `packages/cli/fonts/`.
- Every way Grid is installed comes from one file, `packages/cli/src/distribution/listing.ts`:
  the npm package's manifest, the registry's `server.json`, the plugin folder for Claude Code
  and Codex with its marketplaces, the Cursor link, the set-up lines and the `.mcpb` manifest.
  `npm run pack:local --workspace ongrid` (`pack.mjs`, after a build) writes them all into
  `packages/cli/dist/release/` and publishes nothing; `src/distribution/__tests__/install.e2e.test.ts`
  installs each from the packed tarball, offline, in an empty folder and makes a call. The README's
  install section must match `installText()`: a test checks it. Publishing waits on CMD-8.
- `scoreboard/`: the lab's plans, damage sets and expected figures, and the runner behind
  `npm run scoreboard`. It prints five counts and fails when one is worse than
  `scoreboard/current.json`. Its `README.md` defines the counts. A feature branch does not
  edit `current.json`: it says which counts it moves, from what to what, in its review note.
  The person who merges it runs the scoreboard on `main` after the merge and stores the counts
  (`npm run scoreboard -- --write-current`) in their own commit.
- `docs/`: the documentation, one page per topic: `rooms-first.md`, `commands.md`,
  `tool-server.md`, `plan-file.md`, `tolerances.md` and `result-contract.md`. The root
  `README.md` is the front page: what Grid is, installing and running it, and a table of these
  pages. Agents are their first readers: each page opens with one line on when to read it, and
  its headings stay stable, because the README, other pages and tests point at them.
- A plan file is read one way (MSG-9): `src/fs/textEncoding.ts` turns its bytes into text
  (byte-order mark, UTF-16, strict UTF-8) and `src/command/planText.ts` limits and cleans its
  names, ids and lists before the schema. The tool server's arguments use the same character
  rule. A refusal names the part and the limit, never the text.
- Every file the command or the tool server reads or writes goes through
  `packages/cli/src/fs/projectFiles.ts`, which keeps it inside the project folder. Nothing else
  in `packages/cli` imports `fs`: `src/__tests__/fileAccess.test.ts` fails if it does. It
  writes through Grid's one atomic writer, `packages/rules/src/store/atomicWrite.ts`, which the
  rules store uses too. A path written inside a plan, such as its trace image
  (`referenceImage.path`), is resolved the same way, from the project folder, by `loadPlan`
  (CMD-15). `src/command/__tests__/everyPath.e2e.test.ts` hands every path a command or tool
  takes the lab's T-5 cases and a link out of the project; a new command or tool argument that
  takes a path fails it until its slot is listed there.

## Commands

```bash
npm install
npm run build
npm run typecheck
npm run lint
npm test
npm run scoreboard
```

Run the type check, the tests and the scoreboard before calling a change done.

## Rules

- Node 22, npm, TypeScript in strict mode.
- English in code, comments and docs.
- Conventional commits.
- A change people will notice, or a change to what a tool answers, writes its own changelog
  fragment, `changes/<ID>.md`: its line for people, its entry for the changelog for agents and
  any new code's row of the contract's code table (`changes/README.md` has the form). It does
  not edit `CHANGELOG.md` or the changelog for agents in `docs/result-contract.md`, so changes
  built at the same time do not conflict there. Versions are cut only by the release step in
  `RELEASING.md` (QAR-10, `scripts/release.mjs`), which writes the fragments into both
  changelogs and deletes them, writes every version, runs the gates and stops before publishing.
- A new convention in the header of `packages/floorplan/src/types/floorplan.ts` (C1, C2 and on)
  takes the number the change's brief gives it. Features built at the same time get theirs from
  whoever coordinates them, never by taking the next free one. A change made alone, whose brief
  names none, takes the next free number. `types/__tests__/conventions.test.ts` fails when two
  conventions share a number.
- Grid is licensed under Apache-2.0. See `LICENSE` and `NOTICE`.
- Every `package.json` has `"license": "Apache-2.0"` and keeps `"private": true` until
  publishing is approved. A test checks both.
- No dependency may be under a GPL, LGPL, AGPL, MPL or EPL licence. `npm run check:licenses`
  checks `package-lock.json`, and CI runs it. It also reads the parts list (`sbom.cdx.json`) a
  ready-built package ships beside its binary, and holds those parts to the same rule. The one
  exception is `ACCEPTED_BUNDLED` in `scripts/check-licenses.mjs`: parts under MPL-2.0 inside a
  permissively licensed package's binary, shipped unchanged and named in `NOTICE` with where
  their source is (today four, inside `@napi-rs/canvas`). The owner accepted them on
  2026-11-22, to be reviewed again before publishing (`RELEASING.md`). Adding a part to that
  list is the owner's decision, never an agent's.
- Never commit secrets, `.env` files, personal data or paths from your own machine.
- A feature documents itself in the `docs/` page for its topic, or in a new page with a row in
  the README's documentation table, and never by appending a section to `README.md`.

## Rules and standards

The checks in `packages/floorplan` are checks on the drawing and cite no document. The checks in
`packages/rules` apply figures from building codes. Keep what is stored here to facts and our
own words.

- A check may state a figure and say where it comes from: the document, its edition and the
  clause number.
- Never copy text from a standard, a code or a regulation into this repository. No sentences,
  tables, definitions or images of them. Describe a rule in your own words.
- Only cite a source you were allowed to read.
- Every figure records its document, edition, clause, where it applies, the day it was read
  and a status. A figure an AI found is `ai-found` until a named person has checked it
  against the document. An AI is never recorded as the one who verified a figure.
- A rule that holds only for some buildings or places runs only there, and says so.
- Do not add collections of rules gathered from a publisher's website.
- Every report keeps the label "General guidance, not your local rules". No message says a
  plan complies or is approved.
- A short quote that a rules lookup collects, with its address, is saved in the user's own
  project. It never belongs in this repository.
- Do not copy code from another project unless its licence allows it. When you do, say where
  it came from and under which licence. Copied code keeps its own licence and copyright
  notice: leave its header in place, and add the notice to `NOTICE` when its licence asks
  for that.
