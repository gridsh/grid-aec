# The tool server

Read this when you are an agent calling Grid, or set up the host that starts it. `grid mcp`
starts the server; the lines that install it in an agent are in the
[README](../README.md#installing-grid-in-an-agent).

- [The tools](#the-tools)
- [A short tool list, grid_help and tool groups](#a-short-tool-list-grid_help-and-tool-groups)
- [A plan given as data: plan_json](#a-plan-given-as-data-plan_json)
- [Asking across the parts: fields, find and count](#asking-across-the-parts-fields-find-and-count)
- [Retelling a report](#retelling-a-report)
- [A camera you can set, and saved views](#a-camera-you-can-set-and-saved-views)
- [The preview, shared with the person](#the-preview-shared-with-the-person)
- [Measuring from faces, and a room's height](#measuring-from-faces-and-a-rooms-height)
- [What a change did](#what-a-change-did)
- [A note set aside as seen](#a-note-set-aside-as-seen)
- [Reporting a problem](#reporting-a-problem)
- [The guide and the plan's schema, as resources](#the-guide-and-the-plans-schema-as-resources)
- [Protocol versions](#protocol-versions)
- [Serving over HTTP](#serving-over-http)

## The tools

`grid mcp` is an MCP server over standard input and output, for an agent's host to start.
Its tools are listed in a fixed order: first those that read the plan, in the order of the
requests people make most, with the problem report last of them, then the preview and the preview page's own call, the marks the person drew, the export, the sheet, the robot map, the start marker, the seen mark, the review notes, the brief, the stages and Grid's words in the person's language, undo and restore, and last those that
change the plan, writing it from rooms text first, then the room, wall and opening edits, the phases, the facts, the stairs, the buildings, the items, the parking, the site's tools after them, the trace image, the notes on the drawing and saving a view last. Every tool has a title, a read-only or destructive hint, an input schema with an example
and the allowed values of each argument, and an output schema; `tools/list` gives each short,
with no output schema, and `grid_help` gives it whole ([below](#a-short-tool-list-grid_help-and-tool-groups)). A call with several mistakes is
refused with all of them (MSG-33): every argument the tool does not take, each required one left
out and each value it cannot read, one line each after a first line that says how many; a call
with one mistake is refused in that one sentence. Every refusal, marked `isError`, carries the
same refusal as a record in `structuredContent.error`: `code`, `message`, `line`, `ids`, `fix`
and `retryable` ([Refusals](result-contract.md#refusals), MSG-40). Each answer is short text with
the same facts as data; a view also returns its picture. A length argument is metres, or text with its unit (`12'6"`, `360 cm`); the measuring tools, the views and the sheet write in `units` and `decimal`, or the plan's `display`, the person's own units, and in metres when neither says (see [Units](plan-file.md#units)). The check and the edit answers are in metres.

| Tool | Answers |
|---|---|
| `grid_project` | What the project folder holds, for the first call (CMD-18): the plan files in it, the plan Grid uses when none is named (`plan.json` in the folder, with or without `grid.json`) and whether it is there, and beside each plan its brief, markers, change log and checkpoints (or under `.git/grid/` in a git repository, CMD-150), seen marks, preview record, scan and occupancy files. Reads names only, writes nothing |
| `grid_help` | One tool whole (CMD-52): its description, every argument with its description and examples, and its input and output schemas; with `topic` (CMD-145), a page of the documentation or one section of it (`areas`, `areas#free-floor`), as `grid help <topic>` gives it; with neither, the tool groups and every tool by group, saying which this server lists, and the topics ([below](#a-short-tool-list-grid_help-and-tool-groups)) |
| `grid_compare` | Options side by side (net, gross internal, gross external, circulation, the lettable area, the core and efficiency, area by use, and by room type and tenure where the plan states them, and the area per person with `people` or each plan's brief), and what differs by room name, walls and openings, with the change in the mix of the lettable rooms by type and in the lettable area (a room of one name that changed much and stands elsewhere is out and new, never grown); a plan mirrored or moved is said to be so. With `picture`, one sheet at one scale. With `rates`, the [estimate change](areas.md#pricing-the-change-between-versions) from the first option to each later one. With a brief, [every option held to one brief](brief.md#one-brief-for-every-option), each wish met or missed per option |
| `grid_diff` | What changed since the start marker or the last commit, by what stands where, not by ids: storeys added or taken off first, with the height and homes before and after (LVL-52), then issues (a door that now joins other rooms, a wall that now meets an opening, notes that came and went), the verdict room by room with how many ids were only renamed, then the changes one line each; with `rooms`, the changes outside them; with a picture unless `picture: false` (see below). With `against`, another plan file in the project is the earlier side, so a survey file and a proposal file compare as a marker would. With `rates`, prices the [estimate change](areas.md#pricing-the-change-between-versions) |
| `grid_diff_drawing` | The rooms, walls and openings that differ from a DXF or IFC drawing in the project by more than `within` (0.02 m unless given), in room words with the plan's ids and how far apart; paired by the `handle` or `guid` a plan written from the drawing keeps, else by place; with a picture of both unless `picture: false` ([commands.md](commands.md#the-plan-against-a-drawing---against-cmd-86)) |
| `grid_areas` | Each room's size and net area (and, with `as_written`, its area to its walls' centre lines), totals by floor and by use (and by room type and tenure where a room states one), the lettable area, the core and efficiency per floor, floor type and in all, and the area per person with `people` or the brief's ([areas.md](areas.md#lettable-area-the-core-and-efficiency)), gross internal and gross external area (both, the inside face of the outer walls first, or as `gross` asks: `internal`, `external` or `both`; see [areas.md](areas.md)), each flat's area from the plan's flats list and the rooms in no flat, each to the middle of its party walls too (ARE-14), the outdoor space listed apart by kind, roofed or open (CNT-7), left out of every total, the free floor beside the floor area where fixtures stand, the rooms in `apart_rooms` measured apart as one building from another (ARE-20), and under a roof the floor states the floor by headroom band, in metres or feet, as text or CSV, each figure with its rule stated; with `exclude_under`, `outdoor_factor` or `share_common` the net less the floor under a height you give, outdoor space counted at a share you give and the common parts shared over the flats by their net area, each beside the net and off unless given ([areas.md](areas.md#counting-floor-by-your-own-numbers)) |
| `grid_takeoff` | Metres of wall by kind, per room floor, ceiling (with its height and lowered zones), skirting and wall face less openings, and per floor the slab and the roof over every part with nothing above, marked assumed, with the rules stated; what is in the earth apart: retaining walls by the height they hold, buried and ground-bearing slabs and the dig ([areas.md](areas.md#earth-against-the-building)); with `for=estimate` the bill of quantities for a first estimate, each line with its key, rule and assumed mark, priced only from the person's rates file or given as a rate card ([areas.md](areas.md#quantities-for-a-first-estimate)); with `for=change` a plan's work as three lists, demolish, make good and new, priced the same way ([plan-file.md](plan-file.md#existing-demolished-and-new)); with `for=estimate` and `since`, the [estimate change](areas.md#pricing-the-change-between-versions) by key; with `for=change` and two `plans`, the work between them; on a plan that names wall types or finishes, the walls of each named type and each finish's total too, and the estimate prices them by type and by finish ([areas.md](areas.md#finishes-and-wall-types)); text or CSV |
| `grid_schedule` | Doors, windows and openings by type and size, with the rooms each joins; with `of=rooms` the room schedule (number, name, use, area, height, floor, and the totals), with `of=openings` each opening once (with `compare`, a phase, marker, version or the survey's file, each opening existing against proposed with its hole area, change, status and totals by face and room, CMD-78), with `of=flats` each flat and the unit mix by type, with `of=homes` every home counted once, flats and the houses, villas and townhouse floors no flat holds, by kind, layout, type and building with net and living area (CMD-129, [areas.md](areas.md#schedules)), and on a hotel, or where a flat type states its `keys`, the keys by type with their net and outdoor area (ARE-108), with `of=mix` any building's units by type in its own words (units, suites, keys, stands or flats) with each type's count on each floor (ARE-125), with `of=doors` or `of=windows` the door or window schedule by type (the plan's named types first, with their names and materials, then by kind and size) with each type's marks, with `of=finishes` the finishes plan, room by room, with each finish's total ([areas.md](areas.md#schedules)), with `of=items` every item, points too, with its kind, room, place and facts (CNT-52), with `of=fixtures` every fixture and piece of furniture with its size, place, turn and the wall it backs onto, with `of=setout` each room's fixtures set out from the wall faces: the centre line from the nearer face at its side, the front from the face behind, and a shower's or bath's outlet where Grid's symbol draws it (CNT-67), with `of=modules` the module count and the module schedule by type, by floor, with gross and net areas (LVL-33, [plan-file.md](plan-file.md#volumetric-modules)); with `of=lifts` the lifts' zoning table: each car's stops, the floors it passes, its travel, the banks and the floors no passenger lift stops at (LVL-55, [plan-file.md](plan-file.md#stairs-that-join-two-floors)); with `of=types` the rooms and blocks (flats, units) that repeat as types, each counted per floor with where it is ([areas.md](areas.md#types-that-repeat), CMD-76); with `of=units` each kitchen run's units in order with what they fill, and with `of=worktops` its worktop cut list: pieces, corner and straight joints, sink and hob cut-outs, plinth and cornice lengths (CNT-73); a room's stated number and each part's facts of the person's own go with them; the opening, door and window schedules include phases and a removal section (CNT-53); text or CSV |
| `grid_fields` | What can be asked of the plan: the fields Grid works out for each kind of part, with their units, and the facts of the person's own the parts carry, with how many carry each and their values (see below) |
| `grid_find` | The walls, doors, windows, openings, rooms or floors that meet every condition, by id, with only the fields asked for, and a `view` for `grid_view` that picks them out |
| `grid_count` | The parts that meet every condition, grouped by a field or fact, each group with its count, its sums and its ids, and a `view` for `grid_view` that colours each group |
| `grid_measure` | A room's sizes, height and widest circle; the clear distance between two walls, doors, windows or rooms, or to a point, from their faces; a wall's length; whether a box or a circle fits, with the margin on each side where it stands, the largest shape of the same proportions the room takes and the clear width at each doorway on the way out for a body as wide (CMD-104); the way between rooms with every door on it, walking distance and travel distance to the nearest exit for escape or evacuation, and whether a body or a trolley of a given width gets through, clear of the fixtures; a room's use indicators (turning circle, doorways' clear widths, the way through, the floor round each fixture, a window a fixture stands in front of); what is narrower than the person's own figure; which way each room, outside wall and window faces by the plan's north; which rooms get the sun, as a table of geometry per room (each window wall's way, the window area against the floor area, the depth from each window wall); the plot: how far the building stands from each edge of the site's boundary against the set-back the person asked for, each face's distance to the edge in front of it, and the plot coverage; and the accessibility measurements, as numbers (each door's clear width, each corridor's narrowest point, turning space, and the steps on the way in from the entrance); the library `grid_place_item` places from (`what=library`), and whether a library entry fits by its name (`what=fit` with `name`) ([library.md](library.md)); the seats, desks and covers the furniture gives, per plan, floor, room and zone (`what=seats`, [below](#seats-desks-and-covers-counted-from-the-furniture)); the shelf metres the shelving gives, per plan, floor, room and zone (`what=shelving`, [below](#shelf-metres-counted-from-the-shelving)); a shop's floor in bands of depth from its frontage, in m² and sq ft (`what=frontage`, [areas.md](areas.md#frontage-zones)); how many places a module fits on a room's floor, facing a wall or a bearing (`what=capacity`, [below](#places-that-fit-a-room-by-a-module)); every aisle between parallel rows of items, its narrowest point and kind from their facing, and the clear floor at each end of each row, against the person's figures (`what=aisles`, [below](#the-aisles-between-rows-of-items)) |
| `grid_view` | A floor plan (in the working look or black and white, always on light paper: `look` `dark` draws the working look and says so (SHT-10); `look` `simple` for a picture to show a person and `large` for large print, VEW-76, [below](#a-picture-to-show-a-person), with or without sizes, in the `format` (png or svg), `width` or `scale` and `aspect` asked ([below](#a-pictures-format-size-and-shape)), and with `ids` the check view: every room, door and window id on the picture and in the text, with areas, what each door joins, counts and the drawing's problems; with `crop` just the parts named: a room, door, window, wall or item by id or a room's name, a flat by id or name, the rooms that meet a condition as `grid_find` writes one (`household = Rose`), or several of these joined by commas, framed together with `margin` metres round them (0.5 when left out) and, with no floor named, on the first floor that holds them all; with `crop_box` (`{ "from": [x, y], "to": [x, y] }` in metres) a box of the floor (VEW-74); with `floor` `all` every floor side by side in one picture, the lowest on the left, at one scale, each under its name and framed to the same part of the plan, with `look` and `dimensions` only and no part boxes (VEW-74); a floor far longer than it is wide, too long to read whole, is said to be drawn in pieces, and `tile` draws one piece at a time, each overlapping the next, at 12 px a metre or more (VEW-26); with `hide`, `colour` and `key` what it shows, and with `colour` set to a field or fact, or `highlight` set to ids, the parts picked out (see below); always with each part's box in image pixels; with `out`, a `.png`, `.svg` or `.pdf` name, the picture is also written inside the project, a bare name into `exports/` beside the plan, with a `.view.json` beside it giving its size, its pixels per metre and, for a plan, the plan's metres it covers, VEW-62), a facade (`kind=facade` with `side`: one side of the drawing in elevation, every floor at its level, with the walls, openings and levels it shows in `facade`, each opening seen with its box on the picture in pixels (in `boxes` and `facade.openingFigures`), its width and height, its sill and head above the ground at its middle, its levels and its phase (SHT-57), and in `facade.leftOut` and the text the stated parts it does not draw: materials, dormers, floors below the ground, the site's things and context shapes, VEW-95; dimensioned, SHT-33: its levels and overall height up the left side and its overall width under the ground line, with `marks` `["openings"]` each door's and window's sides, sill and head too, all left off with `dimensions` false, a line each in the text and `facade.dimensions` as a section's are; and the party walls it shows, saying so when every wall on the side is one, SHT-44), the model through a camera you set (a side or corner, or a bearing from the plan's north, with tilt, distance, eye height, lens and a room to point at), a saved view by name, or an eye-level view in a room with the window sills against the eye; every 3D picture with its camera record ([below](#a-camera-you-can-set-and-saved-views)); or with `kind` `site` the site plan, every building on the plot with its name, storeys and height ([below](#the-site-plan-kindsite)), or with `kind` `roof` every roof from above with its eaves, ridges, hips, valleys, parapets, rooflights and falls ([below](#the-roof-plan-kindroof)), or with `kind` `stack` the stacking diagram ([below](#the-stacking-diagram-kindstack)), or with `kind` `elevation` one wall of a room from inside ([below](#one-wall-of-a-room-from-inside-kindelevation)), with `with_site` on a plan the site faint under the floor; or with `kind` `section` a section along a line through every floor (`cut`, `toward`; drawn in the technical look unless `look` asks for the working one, VEW-60), its levels, room heights and what Grid takes dashed and listed in the picture, the text and `section` (LVL-9), the neighbours its line crosses cut with their footings dashed, underpinning and party walls drawn as shared, in `section.context` (SHT-44), and its dimension chains, up the left side and along the cut, in the picture, a line each in the text and `section.dimensions` (each chain's `kind`, `axis` and `figures`, with `value`, `from`, `to` and what each end is at), with the doors and windows cut in `section.openings`, all left off with `dimensions` false (VEW-89, [commands.md](commands.md#sections-and-the-marks-on-a-plan-kind-section-and-marks)); with `cuts` in place of `cut` and `toward`, a set of sections in one call, each `{from, to}` with its own `toward`, `label` (its letter, the next free one of A, B, C… when left out) and `title`, answered one picture per section in order, each titled "Section B–B: Through the stair", with each section's data in `sections` (SHT-34); a plan takes `marks` (`levels`, `elevations`, `section`, `schedule`, `access`, `setout`) to mark them; `setout` (CNT-67) draws each fixture's centre line and its dimensions from the wall faces; `section` with `cuts` marks every line with its own letter (SHT-34); `schedule` draws each room's and opening's mark in the schedules; `access` (SHT-27) draws what `grid_measure what=access` measures, each number short of the person's own figure naming it; a plan with a trace image has it drawn under the floor, and the text says where it lies, its scale and how a pixel of it maps to the plan, or why it is not drawn ([a trace image under the plan](plan-file.md#a-trace-image-under-the-plan)) |
| `grid_describe` | The plan in room terms (`describePlan` in the library); with `length=walk`, walked room by room from its way in, standing in each doorway, with `pictures` a picture at eye height from each ([below](#a-routes-length-and-a-walk-through)); with `length=front`, the home from its front door in front, back, left and right; with `as=rooms`, as rooms text to change and write again; with `as=rooms building=<id>`, one building of a site of many alone ([below](#one-building-of-a-site-of-many)); with `as=rooms floor=<id>` or `room=<id>`, one floor or one room's lines, to give back to `grid_write_rooms mode=patch` ([A line at a time](rooms-first.md#a-line-at-a-time)) |
| `grid_check` | The check, short and about this plan unless `full`, applying no figure from a building code or standard (it takes no `country`); the text starts with the seen-marks problem line if any, then `N to look at; ...`; the notes the person set aside are listed under Seen; with `firm-standards.json` beside the plan, the firm's own standards' notes (`firm/…`) under their own heading ([firm-standards.md](firm-standards.md)) |
| `grid_lots` | The lots of a community (ARE-95): each lot's area, its status, type and view, and the house on it, with the house plan's storeys, bedrooms, net and gross internal area, its footprint and the share of the lot it covers, rolled up by status and by type ([below](#the-lots-of-a-community)) |
| `grid_fit_on_site` | A pool, a shed, an annex or any outbuilding test-fitted on the plot (ARE-131): whether it fits and where, its distance to each edge of the boundary and to each building against the person's own figures, and the site plan with it drawn in place and each distance dimensioned; never changes the plan ([below](#a-pool-or-an-outbuilding-test-fitted-on-the-plot)) |
| `grid_figures` | The plan's key figures (SHT-90), as Grid's own cover prints them: the footprint and plot, the net and gross areas in all and by floor, each outdoor space's size and area, the storeys, each sloped roof's ridge and eaves above the floor and the ground, the top of the roof, each parapet's top, each roof's pitch, the glass of each wall that is mostly glass and the counts; each with its value, unit, printed text and the words it answers to, which `grid ci --composed` reads a composed set's lines by ([key figures](areas.md#key-figures)) |
| `grid_ci` | The whole set checked against itself (QAR-22): the plan, the brief beside it and the firm's sheet list in `firm-standards.json`. One line per finding, the ones that fail first, each with the figure that would fit, and last `ci: pass` or `ci: fail (n)`; `pass`, `fails`, `warns` and `findings` in its data. It checks no building code ([grid ci](ci.md)) |
| `grid_report_problem` | A draft issue about a failure the agent met, for the person to file or not: Grid sends nothing (see below) |
| `grid_preview` | Shows the person a floor in 2d or 3d in Grid's preview, a room framed, parts picked out and a note, and answers with the picture the preview shows; with no argument but `plan`, reads what the person selected by clicking (see [below](#the-preview-shared-with-the-person)) |
| `grid_preview_sync` | The preview page's own call, which a host that shows MCP Apps lists for the page only: the drawing, the shared record, and what the person did there. Not for an agent |
| `grid_export` | Writes GLB, OBJ, USDZ, GeoJSON or JSON into `exports/`, and says what the file leaves out of the plan (the file says it too); a file that would hold nothing of the plan is refused. A GLB or OBJ with no `floor` holds every floor at its elevation ([every floor in one 3D file](commands.md#every-floor-in-one-3d-file-vew-64)); `floors` lists the floors a file holds with their elevations and `floorsLeftOut` the plan's floors it does not hold. `floor` takes a floor's id or name, or `all` for one file per floor (`files`), and `out` names the file to write. Grid does not write DXF or IFC files: asking for `dxf` or `ifc` is refused. A GLB or OBJ takes `roofs: false` to leave the roofs out and `arcSegments`, the pieces a whole circle of curved wall is written with; an OBJ's `grid.mtl` is written beside it and answered as `materials` ([3D files](3d-files.md); where a plan point, an item and a door's hinge land in each format: [plan coordinates](3d-files.md#plan-coordinates-in-each-3d-format)). An OBJ with `profile: acoustic` is grouped by surface class, and `seats: volumes` writes one volume per block of seats ([an OBJ by surface class](3d-files.md#an-obj-by-surface-class-for-acoustic-and-render-tools-vew-125)). A GeoJSON or JSON is the plan's geometry as data, every floor in one frame: rooms, doors, walls and items as coordinates, clear widths, swing areas, glass, door states and keep-out zones ([the plan as data](plan-data.md)). A CSV or XLSX is one table, `what` (`estimate`, `takeoff`, `areas`, `doors`, `windows`, `rooms` or `finishes`), in `units` and the dialect of `decimal`, its header on line 1, with the CSV text in the answer as `csv` ([a table for a spreadsheet](commands.md#a-table-for-a-spreadsheet-csv-and-xlsx-vew-83)). With `side` or `cut` (and `toward`) it writes that elevation or section instead, as a PDF or SVG page at a true scale, answering with `drawing`, `scale`, `paper` and a section's `assumed` ([an elevation or a section as a file](commands.md#an-elevation-or-a-section-as-a-file-sht-29)). A `map` is `grid_map`'s robot map with its defaults, `doors` `open` or `closed`, its frame and files in `map` |
| `grid_marks` | Reads the marks the person drew on the preview (areas, lines, arrows and notes), each with the room and parts it touches; answers one, and clears the ones acted on. Writes `<plan>.marks.json`, never the plan (see [below](#marks-the-person-draws-on-the-preview)) |
| `grid_sheet` | Writes the plan as an A3 PDF into `exports/`, a client or check sheet answering with a small picture of each page (VEW-62): layout `client` (cover, a page per floor, the words as `sheet`) or `check` (every id, use and finding) or `access` (SHT-27: the access measurements drawn on each floor, then tabled against the person's figures, with what was not looked at) or `works` (SHT-32: a plan with phases before and after: each floor existing, demolition and proposed, the elevations before and after, the quantities of the work and its schedules, in the colours of the place), each of the four with `include` (SHT-64: `revisions`, `brief`, `seen`) adding pages of the record beside the plan; or layout `drawing`, every floor (or the `floor` asked for) at one true scale (`scale`, `paper`, `split`, `roomSizes`) as a vector PDF of a page each and an SVG and a PNG of each page, with the PNGs in the answer; or layout `options`, up to 4 plans of one brief (`options`) side by side on one A3 page at one scale |
| `grid_part` | One drawing as a part for a page you compose (SHT-79): `kind` plan, elevation, section, roof, site, interior, type, detail, opening-type, structure or setting-out, with `scale`, and `out`, the SVG to write inside the project folder. The SVG is the drawing alone in mm; beside it `<name>.part.json` holds the anchors, answered as data ([drawing parts](drawing-parts.md)) |
| `grid_compose` | One PDF of the SVG pages you composed: `folder`, the folder of pages inside the project, each `.svg` file a page in file-name order, and `out`, the PDF; beside it `<set>.parts.json` records the Grid parts placed on each page, with every text and line, in page millimetres, for `grid_ci` with `composed` to check ([composed sets](composed-sets.md)) |
| `grid_map` | Writes a robot map, an occupancy grid, into `exports/` (VEW-103): per floor a PGM or PNG (`format`) and the YAML a navigation stack reads (ROS `map_server`, Nav2), every floor in one frame, at `resolution` (0.05 m) and `origin` (the building's corner less 0.5 m), walls, windows, columns and kept-out rooms occupied, fixtures and furniture too unless `obstacles` is `walls`, doors by their `door state` fact or `doors` `open` or `closed`; `floor` and `out` (a `.yaml`) for one floor ([a robot map](commands.md#a-robot-map-an-occupancy-grid-vew-103)) |
| `grid_mark_start` | Keeps the plan as it is now under a name, `start` unless named, in `plan.markers.json` beside the plan (or under `.git/grid/` in a git repository), for `grid_diff` to compare with, with `who` set it and a `note`; or takes one off. A name the plan already has is refused unless `replace` is true, and `list` answers the markers with their dates and writes nothing (CMD-81). The latest 20, the oldest rolling off |
| `grid_issue` | Issues the set as a git tag (CMD-153): `name` (the tag) and `message`; refused, naming why, when the plan file has changes that are not committed, `grid_ci` finds a contradiction or the name is used; then an annotated tag on `HEAD` (the one place Grid runs `git`: no commit, no push, no network) and the construction set written into `exports/`, which reads the tag as its latest issue. Answers `tag`, `letter`, `commit`, `message`, `earlier` (the issue before it, whose plan the clouds compare with), `written`, `pages` and `warns` ([git](git.md#issuing-the-set)) |
| `grid_mark_seen` | Sets a note of `grid_check` aside as seen, with the person's reason and the name or role they give, in `plan.seen.json` beside the plan; or takes the mark off (see below) |
| `grid_review_notes` | Numbered review notes beside the plan, in `plan.review.json`: raises one with who raised it, the parts it is about and the version it was raised at; answers one by its number with a reply or a status, kept in its thread with who gave it; or lists them with what changed since ([below](#review-notes-pinned-to-parts)) |
| `grid_write_brief` | Writes the brief beside the plan from the person's words, before the first room: room areas and counts, inside sizes, the footprint, rooms that must or must not touch, and the person's own figures, each with its level, its quote and whether it was given or assumed, and what is still open; answers with each line met or missed ([brief.md](brief.md)). A brief already there is kept: the call is refused unless `replace` is true |
| `grid_words` | Grid's words in the person's language, for a language Grid ships none for (MSG-24): with `output` (drawing, sheet, check or describe), the keys that output prints for this plan, each with its English, its placeholders and the word the language has now, writing nothing; with `words`, the agent's translations, each checked against the English key's placeholders and refused by name, written into the plan's `display.words` ([languages.md](languages.md#words-the-plan-keeps-for-a-language)). `plan_language` makes the language the plan's own, `decimal` sets its decimal mark |
| `grid_undo` | Takes back the last change in the plan's change log not undone yet, writing the plan back exactly as it was; again, one change further back. Refused when the plan changed outside the log (CMD-44) |
| `grid_restore` | Puts back an earlier version of the plan by `since`: a marker, `last`, a revision, a date, `git~1` or a commit; refused when the plan changed outside the log unless `force` (CMD-44) |
| `grid_write_rooms` | Writes the plan from rooms text (`compileRooms` and `writeRooms` in the library): the walls, their kinds, the room boundaries and the openings' places worked out. With `layout` (`sizes`; `tidy`, `arrangement` and `options` only in the `layout` group, CMD-156) in place of `rooms`, a first layout from the brief beside the plan, with each size not kept and by how much ([brief.md](brief.md#a-first-layout-from-the-brief)); with `scan`, from a phone room scan, with what was assumed and the scan kept beside the plan ([commands.md](commands.md#a-plan-from-a-phone-room-scan-grid_write_rooms-with-scan)). It takes one of `rooms`, `layout` and `scan`. `dry_run: true` tries `rooms` or `roomsFile` and answers as the write would, with `dryRun` in the data, writing nothing ([rooms-first.md](rooms-first.md)). `mode=append` or `mode=patch` merges the lines given into the plan's rooms text and keeps every other line ([A line at a time](rooms-first.md#a-line-at-a-time)) |
| `grid_change_opening` | Changes a door or window (width, height, sill, type, which room it opens into, which side it is hinged on as seen from a room, its kind), moves it to a side of a room, places it from a room's side or an end of its wall and keeps it there (its anchor), or removes it; for a door, states the level of the ground it opens onto (`onto_ground`) and names it the plan's front door (`front`, ARE-93); with `openings` (ids) or `floor` and `where` (as `grid_find` picks), gives each opening picked the same change in one call (CMD-91) |
| `grid_change_wall` | Sets one wall's thickness: a wall placed by its face keeps that face and grows or shrinks on its other side, any other wall keeps its centre line, and a wall that ended in a thinner wall is carried to its new centre line ([plan-file.md](plan-file.md)). Or its curve (CMD-135): `bulge` curves a straight wall between its ends, its middle that many metres off the line, `toward` a room along it or `outside`, curves a curved wall again (on its own side unless told) or with 0 makes it straight; `radius` or `offset` (positive away from the centre) move a curved wall round its own centre, its ends out along their radius and each straight wall ending on it carried along its own line. Doors and windows keep their share of a bulged wall's length, their place round a moved curve's centre, and their place in the building on a carried wall. One of the four per call |
| `grid_change_type` | Changes one of the plan's named wall, door or window types (thickness, height, size, kind, glazed, material), and every part of it takes the change in the same call; adds a type, gives it to parts by id (taking out their own values for what it states), or makes it the default for parts that name none; a wall type goes on one room's side or one stretch of a wall, the wall cut there (CNT-78) ([plan-file.md](plan-file.md#named-wall-door-and-window-types-and-finishes)) |
| `grid_move_room_side` | Moves one side of a room out or in, or to an inside size; walls ending on it, on its centre line or its face, follow, and openings keep their anchor or their place in the building. The side is named as rooms text names it: `north` (the top of the drawing), `east`, `south`, `west`, `ne`, `nw`, `se` or `sw` for an angled side, `east.2` for the second of two facing east (counted from the west, then the south), a wall id on the room's outline, or `facing <room>`; a side at an angle moves along its own normal, and a wall meeting it at an angle keeps its direction, its end sliding along its own line. A name the room has no side for is refused with its sides listed. A move that would leave the drawing with a new problem, or a room on the wall with no floor across (less than 0.01 m), is refused with the largest move that way that fits; one that leaves a room under 0.50 m inside (`roomLeastSide`) is made and warned `edit/room-narrow`. Where the side's wall runs on along other rooms on the same side, they move with it and the answer names them; `only: true` moves just this room's part: the wall is cut where the side ends and the wall there closes the step, a jog (CMD-93) |
| `grid_mirror` | Mirrors the plan left to right or top to bottom (`how`), or turns it a quarter or half round (`turn`: 90, 180, 270 or -90 degrees, counter-clockwise as Grid draws it); `keep_north` mirrors the building and leaves the stated north where it is, for a plan drawn the wrong way round |
| `grid_respace_row` | Gives a row of rooms written with a `rooms` line (`row`, its id) a new `count`: a row that fills a length keeps it and each room narrows or widens, a row of stated widths keeps them and grows or shrinks (`keep`: `width` or `length` says otherwise). Answers with the width each room gets, the row's length before and after and what the count breaks (a line naming a room taken off, a row past its corridor, rooms narrower), and refuses, writing nothing, a count the text cannot take; `dry_run: true` measures it only. Written as `grid_write_rooms` writes the text ([rooms-first.md](rooms-first.md#rows-of-rooms)) |
| `grid_start_homes` | In the `layout` group, asked for by name (CMD-156). Starts one or several typical homes from their kind (`townhouse`, `detached`, `bungalow`, `flat`) and size (`storeys`, `width` as the frontage, `beds`, `baths` in halves, `garage` for 0 to 2 cars at the `front` or `rear`): each laid out Grid's one way, its rooms text written beside its plan as `<plan>.rooms` and the plan written from it; what was not asked is assumed and said, a frontage too narrow refused with the least it needs. A file already there needs `replace`; `dry_run: true` answers with the rooms texts only ([rooms-first.md](rooms-first.md#a-home-started-from-its-kind-and-size)) |
| `grid_merge_rooms` | Knocks two rooms into one, taking out the stretch of wall they share: all of a side or part of one, so rooms of different sizes make an L (CMD-93). Two rooms of different uses need `use`, or `zones` to keep both as zones of one open-plan room ([Zones inside one room](plan-file.md#zones-inside-one-room)); left out, the call is refused and asks. The verdict names any use the plan no longer has |
| `grid_split_room` | Splits a room with a new wall, the new room taking one side (`side`, across the whole room), or cuts a room out of one corner (`corner` `ne`, `nw`, `se` or `sw`, with `size` east to west and `depth` south to north; two new walls, the room left an L, and the doors and windows that now belong to the corner room named), with a door in it. It gives both measured areas and checks the remaining room for windows, including ones placed by a pattern. With `at` instead of `side` and `size` (CMD-135), a room with a curved side is split radially: the new wall runs from `at` metres along the curve's centre line (negative: from its end), toward the curve's centre, to the room's other side, a straight wall, a corner, a curve (cut there, the rooms on its other side listing its pieces) or, in a round room, the far side of the same curve; the new room takes the stretch from the end `at` is measured from, and `curve` names the curved wall of a room with more than one |
| `grid_add_room` | Builds a room, or outdoor space such as a porch or deck, against the outside of a side of a room, saying what happens to openings in the wall it covers ([outdoor space](#outdoor-space-with-grid_add_room)). With `curve` instead of `side` (CMD-135), it builds along a curved wall of that room, on its far side: two radial side walls and a new curve round the same centre `depth` metres off, along `width` metres of the curve from `at` (its side walls' centre lines; the whole curve, or centred, when left out); the curve is cut where the side walls meet it and the stretch between is an inside wall. With `curve`, `outdoor`, `roofed`, `edge` (`open` or `railing` with `railing_height`) and the other outdoor arguments work as on a straight side (CMD-136): the new room is outdoor space, left out of the gross internal area, its curved far side and two radial sides open, railed, or open on square posts (CMD-140: a post at each corner and none farther apart than the post spacing along the arc and up each side, none against the host wall); `door_width` is refused there |
| `grid_add_extension` | Builds an extension across a side of the building in one call: a `depth` (old wall's outside face to the new end wall's), the full width between the party walls unless `width` (with `from` and `distance`) is given, the party walls or the house's own side walls carried out to the new end wall (a wall through floors carried on that floor by a new piece), its own side wall where it stops short of one, the old wall knocked through (`old_wall open`, its doors and windows taken out) or kept (`keep`, its doors kept, its windows taken out, `opening_width` for a new opening), its walls `thickness` thick (else the old wall's) and its own roof over it ([an extension across a side](#an-extension-across-a-side-with-grid_add_extension)) |
| `grid_stretch` | Makes the whole building wider or longer, at its outside wall or through a room, to any of the eight compass ways. A building turned on the drawing, with no wall facing the way asked, is stretched along its own axis nearest it (said in `guessed`); one turned 45 degrees, with two axes as near, is refused naming both. A stretch that would turn a wall crossing its line at an angle is refused, naming each wall and its turn |
| `grid_rename_room` | Renames a room or changes its use (no check goes by a room's use, so `checks.now` and `checks.noLonger` are always empty), names its floor, wall, ceiling and skirting finishes (for many rooms, a wall face, a band or no skirting, `grid_set_finishes`), or says whether it is heated or cooled (`conditioned`, ARE-60). It gives a room another use with what serves it in one call ([below](#a-room-given-another-use-with-what-serves-it)) |
| `grid_square_scan` | Squares a scanned plan: turns each wall marked scanned (every wall with `all`) within about 3 degrees of the plan's main directions onto them, and says how far each wall turned and moved ([Where a value came from](plan-file.md#where-a-value-came-from)). By default the plan stays on its own main directions; `to_page` turns it onto the page (walls along x and y) and `to_angle` onto a given angle, and the answer says which |
| `grid_place_item` | Places a fixture, a piece of furniture or a typical room from the library by name, at a point and a turn, or a list of them in one change (`items`, CNT-61), and says the room each item landed in and whether it fits: a wall it runs into, an item it stands in, the clear floor kept in front of one that something blocks; an office's entry from the library folder beside the plan is copied into the plan ([library.md](library.md)) |
| `grid_fill_room` | Fills a room or a zone with one library entry (a desk, a seat, a table and its chairs) at a pitch, an aisle and clearances to walls and doors, rows back to back if asked, as one group (`desk-1`, `desk-2` …), and answers how many fit, the floor each has and what is left over; `dry_run` counts only, `replace` fills the group again ([library.md](library.md#filling-a-room-at-a-pitch)) |
| `grid_add_opening` | Adds a door, window or doorless opening to a plan that has its walls: in a side of a room, or in the wall two rooms share, centred or placed from a side with `from` and `distance` as rooms text does, with a width, height, sill and kind (defaults as rooms text's), a door given the room it opens into and its hand; a width that does not fit is refused with the wall's free stretches; in a plan with phases it is new work. With `count`, `every` or both (and `margins`, `floors`) it repeats the opening along the room's side as one opening pattern on the wall there (WRT-109) |
| `grid_set_phase` | Marks walls, doors, windows and rooms `existing`, `demolished` or `new`, by id (`parts`) or by room (`rooms`, which takes the walls only that room uses and the doors and windows in them, and names a wall another room still stands against as left); a mark that would leave a door in a wall that is gone, or a room round one, is refused with nothing written |
| `grid_set_stages` | Keeps the stages of the work in the plan (`stages`, C39), as a change of it: `stages` names them in order with their start and end days, `stage` with `builds` and `removes` files walls, doors, windows and rooms under one, `clear` takes parts out of every stage; a part no stage names keeps its phase as the first stage's work. Stages an older Grid kept beside the plan (`plan.stages.json`) are moved in, and that file is left in place and no longer read. Refuses an id the plan does not have or a part taken out before it is built, with nothing written, and answers the stage table ([plan-file.md](plan-file.md#stages-of-the-work)) |
| `grid_stages` | Lists the stages of the work in order, each with its days, what it builds, takes out and builds only for a while, and the net and gross internal area after it, with the area before the work first; `stage` on `grid_areas`, `grid_describe`, `grid_view`, `grid_find`, `grid_schedule` and `grid_diff` reads one stage ([plan-file.md](plan-file.md#stages-of-the-work)) |
| `grid_start_works` | Marks every wall, door, window and room that states no phase as `existing`, so the plan as it stands is the building before the work and each change after it is the work; a part that states a phase keeps it |
| `grid_phase_from` | Writes one plan with phases from two plans, `before` and `after`, paired by id: only in the first is demolished, only in the second is new, the same in both is existing, and a part that changed is new beside its old self `<id>-before`, demolished; writes `out`, changes neither plan |
| `grid_rebuild_wall` | Takes a wall that stands down and rebuilds it in its place (CMD-88): the wall keeps its id and becomes new at `thickness` (its own when none), its centre line or the face toward the room in `keep` staying; its old self is kept as `<id>-before`, demolished; the rooms on it stay existing, in both states and every check, and its doors and windows stay existing in it ([plan-file.md](plan-file.md)) |
| `grid_start_fit_out` | Starts a fit-out on a base plan (`base`): writes a new plan (`plan`) that names the base and has the base's rooms, ids and names, as its own on the base's walls, which are read in as existing; a change to a base wall, door or room is written into the fit-out as its work, never into the base (CMD-85), and the base may have a base of its own; a plan that holds parts is refused unless `replace`. The edits then change it, and rooms text written with a `base` line writes it again ([plan-file.md](plan-file.md#a-fit-out-on-a-base-plan)) |
| `grid_copy_plan` | Copies the plan file (`plan`), as written, to a new file (`out`) to start another option from it; the edits then change the copy by naming it as `plan`, and the plan is never changed. `name` gives the copy a plan name of its own, the only thing it changes. The brief beside the plan is copied beside the copy unless it has one; the markers, seen marks and change log stay with the plan, and the copy's change log starts with the copy. A plan already at `out` is refused unless `replace`, and `grid_undo` on the copy takes a replace back (CMD-60) |
| `grid_write_sizes` | Keeps one design in its file (`design`, `<name>.sizes.json`): rooms text with `$name` for each figure that changes with the size, the `sizes` with their figures, the `types` every size shares and the `parts` that take them, and writes every size's plan from it in one call, through `grid_write_rooms`'s writer. Called again with only what changes, it writes every size again: a type changed once is changed in every size. Answers with one take-off table across the sizes and every figure that changed. A size changed since the design wrote it is refused unless `replace` ([sizes.md](sizes.md), CMD-90) |
| `grid_sizes` | Reads a design back: its sizes, each size's file and state (as written, changed since, not written by the design, not there) and one take-off table across the sizes, with what changed in a size changed since; with `plans`, the same table across any 2 to 12 plans (CMD-90) |
| `grid_sweep_rooms` | Writes one plan per row of `params` from one rooms text template (`rooms` or `roomsFile`) whose changing values are placeholders, `{{name}}`: each row gives every placeholder its value and `variant` its file, `<out>/<variant>.json` (`out` is `sweep` when left out). Answers one table of totals, a row per variant (rooms, bedrooms, net, gross internal and external area, net to gross, circulation share, what `grid_check` lists, as `grid_compare` measures options), written as `<out>/sweep.csv`. A row whose text is refused keeps its problem and no figures, and the others are written; a placeholder left unfilled, a value no placeholder takes, a variant named twice or more than 50 rows are refused with nothing written, and plans already there unless `replace` (CMD-124) |
| `grid_tidy` | Lists the faults where walls meet, each with its id and the fix Grid offers, and writes nothing; with `apply` (fault ids) or `all`, makes those fixes on the plan or `out`, and says what was made, what was skipped and why, and the faults left. A wall across a corner of a room at an angle is taken as the room's new face; a fix that would leave a room with no way in says so and lists those rooms in `seals` ([commands.md](commands.md#walls-that-do-not-meet-grid_tidy)) |
| `grid_set` | Sets fields (`set`, each its whole value as the plan file holds it, lengths in metres) or takes them out (`unset`) on walls, rooms, floors, columns, stairs, ramps, bays, structural grids and flat types (`kind=flatType`, a type's `keys`, ARE-108) named by id (`parts`; `kind` when one id is used by two kinds): a wall's `height` or `arc`, a room's `floorOffset` or `height`, a floor's `elevation` or `outline`, a column's size. The plan schema checks every value and the drawing's checks the change, with nothing written when either refuses; a field another tool sets (facts, phases, a room's name, use and walls, a wall's thickness, ends and type) is refused naming it, and doors, windows and the site are left to their own tools. `from` says what a roof's eaves and ridge, a roof part's height and a room's `height` are measured from: `floor` (the default) is the level of the floor they are on, `datum` is the plan's datum (0), as a survey gives heights from the ground; Grid takes the floor's level off each figure, says what it wrote, and refuses a height not above its floor (LVL-51). Answers with what each field was and is now, and the area verdict |
| `grid_rename_id` | Changes the id of one room, wall, opening or item (`id`, `to`, and `kind` when the id is two kinds' ids) and every place the plan names the old one (WRT-102): the rooms' boundaries and holes, openings' and patterns' walls, a flat's, typical floor's and unit type's rooms, the front, notes, views, taped lengths, accessible rooms and routes, finish faces and bands, an item's serving `pass`, the marks on the part and a plan's `written` stamp. Refused, with nothing written, when no part has the id, when two kinds do, when another part of the same kind has the new id, or when the part is the shell of a fit-out's base. Answers with `renamed`: the kind, the old and new id and how many other places named it. Only the plan file changes: a note set aside as seen on the part is new again. A rename is made on the part named, never carried to the copies of a typical floor. `grid_rename_room` changes a name and `grid_set` never an id |
| `grid_set_facts` | Sets facts of the person's own (`set`), takes them out (`unset`) or gives one room its number (`number`, `none` to leave it to Grid's count), on parts named by id (`parts`) or picked as `grid_find` picks them (`kind`, `floor`, `room`, `where`), and says what changed on which parts and what was so already ([below](#asking-across-the-parts-fields-find-and-count)) |
| `grid_record_taped` | Records lengths taped on site in the plan's `taped`, by room and `side` or between two corners (`from`, `to`), with `length`, or many as rooms text lines (`lines`: `taped kitchen north 4.215`, `taped kitchen sw to ne 5.12 id d1`; WRT-107: `taped kitchen height 2.45`, `taped kitchen angle sw 90`, `taped kitchen south outside 12.4`, `taped overall kitchen west to living east outside 9.8`, each kept with its unit), and takes them off by id or place (`remove`, `#2`) or all (`replace`); answers with each recorded and the table of each taped against drawn ([plan-file.md](plan-file.md#lengths-taped-on-site)) |
| `grid_group_flat` | Groups rooms already written into a flat in the plan's `flats`: `flat`, its `rooms` by id, `name` and `type` (a new type is added), or many as rooms text flat lines (`lines`: `flat A1 "Flat A1" rooms living-a1 bed-a1`); a flat listed already holds the rooms given now, a room leaves the flat it was in, and `remove` takes flats off with their rooms kept ([rooms-first.md](rooms-first.md#many-of-one-room-floors-copied-and-walls-through-floors)) |
| `grid_mark_source` | Marks where a part's values came from in the plan's `marks` (C8): `parts` by id with `source` (`given`, `measured`, `scanned`, `assumed`, or `none` to take marks off), `values` when it is not the whole part (a door's `width`, a room's `height`), `kind` when an id names two kinds, `within` in metres; or many as rooms text mark lines (`lines`: `mark door d1 measured width within 0.005`). A new mark replaces the part's mark on the same value; what is assumed is drawn dashed in the working look and listed by `grid_check` to confirm ([plan-file.md](plan-file.md)) |
| `grid_mark_accessible` | Marks the rooms and routes that need to be accessible in the plan's `accessible` (C14): `rooms` by id, one route by `route_to` and `route_from` (left out, from the entrance), or many as rooms text lines (`lines`: `accessible bath bed1`, `route accessible from bed1 to bath`); `unmark` and `unmark_routes` (`bed1 to bath`) take marks off, `replace` all of them first. `grid_measure what=access` then measures what is marked; no answer says a room is accessible ([plan-file.md](plan-file.md#what-needs-to-be-accessible)) |
| `grid_set_finishes` | Sets the finishes of many rooms in one call (CNT-51): rooms by id or `all` (every room that is not a zone, a void or outdoor space), or by `uses`, on one `floor`, less `except` (ids or uses; `wet` for bathrooms, toilets and utility rooms); each surface a finish by the person's own name or `unset`, `skirting_finish none` for no skirting (measured as none); `faces`, one wall's face finished apart, by wall id; `band`, one band of finish `height` metres high, all round, on one `wall` or `behind` an item (a kitchen run, from its top unless `from` says), replacing the room's band in the same place; `clear_bands`. Answers with what changed and each band's area as measured ([areas](areas.md#finishes-and-wall-types)) |
| `grid_set_buildups` | Writes the plan's build-ups (CMD-141, C35): adds one by `build_up` id with its `name` and `layers` (each a `material`, a `thickness` in metres and, if it says so, its `kind`), changes its name or layers, or takes build-ups out (`remove`), and gives one to `walls`, `wall_types`, the slab a floor stands on (`slabs`) or the roof over it (`roofs`); `unassign` takes it off them. Refuses a build-up or part the plan does not hold (with the one most likely meant), a layer with no thickness that is not a membrane, a build-up still in use, and layers that do not add up to the wall's or slab's thickness, writing nothing. A roof states no thickness, so its build-up is checked against nothing and the answer says so ([plan-file.md](plan-file.md#build-ups-layer-by-layer)) |
| `grid_mark_zone` | Marks a zone inside one open room (CMD-75), no wall drawn: `room`, `name`, `use` and an `outline` (its corners, `"x,y"`) or a strip along `side` by `depth` or `share` of the room's floor; `zone` draws an existing zone anew, `remove` takes it out; answers its area, its share of the room and what stands in it ([below](#zones-inside-one-open-room)) |
| `grid_change_rooms` | Changes many rooms in one call (CMD-91), picked by id (`rooms`, in that order) or as `grid_find` picks them (`floor`, `where`): `merge` knocks them all into the first; `split_side` and `split_size` split each (`split_name`, `split_use` for the new rooms); `side` and `by` move that side of each, a wall a row of rooms shares moved once; `use` and `name` give each a new use and name, `#` in a name being its place in the order; `number_from` numbers them in turn, counting up the number's last digits as wide as written (`number_step` apart). `order` takes them as found or across the plan (`west-east`, `east-west`, `south-north`, `north-south`). Written once, undone once; a room that cannot take the change refuses the whole call, named |
| `grid_zone_lines` | Draws zones across the plan as bands between lines square to the drawing (CMD-79): `zones`, each an `id`, `name`, `from` and `to` along `axis` x or y, on one `floor` or all; splits every room a line runs through, a door in each new wall (`door_width`, 0 for none; `thickness`), marks the walls on the lines bulkheads (`fire_doors`, `rating`) and gives every room its zone as a fact; answers each zone's rooms and net area and the bulkhead doors between zones ([below](#zones-across-the-plan)) |
| `grid_add_stair` | Adds a stair between two floors (`from`, `to`: floors, or rooms that stand for their floors; `width`), laid in a room by the same words as a rooms text `stair` line (`room`, `shape` straight, L or U, `runs`, `then`, `along`) or along its own walking line (`run`), `kind` `ladder` or `escalator` for one of those (LVL-35), or `inclined-lift` or `stair-lift` (LVL-54), or curved or spiral round `centre` by `sweep` (degrees, counter-clockwise positive), its foot as `run`'s one point (its head where the sweep takes it) or its foot and head (LVL-35); answers with the risers, their height, the going, the pitch and the rooms at its ends, and refuses a stair that does not fit its room, naming the room's size ([plan-file.md](plan-file.md#stairs-that-join-two-floors)) |
| `grid_change_stair` | Changes a stair by id: its floors, width, room, shape, way, risers (0 leaves them to Grid), name, kind or walking line, laying a stair laid in a room out again with the new words; `centre` or `sweep` make it curved or turn it again from its foot, a `run` of one point moves its foot, and a curved stair stays curved unless given a room or a walking line of two points or more (LVL-35); or `remove` takes it out |
| `grid_set_door_state` | Sets the state of the `doors` named (ARE-104): `locked` or `out-of-use`, which nobody passes, or `exit-only`, which only a way out passes; `in-use` takes it off. Routes, the walk and `grid_check` follow it, and the doors stay in the plan. Answers with what changed and what was so already, and the notes the change brought in, such as a room left with no route out ([a door locked, out of use or exit only](plan-file.md#a-way-out-that-leads-somewhere-and-rooms-to-let)) |
| `grid_set_building` | Adds a building of the plan by `id` with its `floors`, or changes its `name`, `pad` (the level of its own ground, from the plan's datum) or `floors`, or `remove` takes it out (its floors stay, in no building); a floor is in one building at most. Each building stacks its floors from its pad and has its own ground floor, way out, height, storeys and distances to the plot's edges. Answers with its ground floor and its height, from what it is measured |
| `grid_write_building` | Writes one building of the plan from its rooms text (as `grid_describe as=rooms building=<id>` gives it): its floors and every part on them replaced, every other building kept in the file as written; text read from another version of the building refused, text with no `based on` line needing `replace`; building lines in the text write those buildings in its place ([below](#one-building-of-a-site-of-many)) |
| `grid_add_storey` | Adds a storey on top of a building, laid out like one of its floors (its top floor when `like` is left out), its parts copied with ids of the new floor; the building's record takes it, its cores (walls and columns through the old top, stairs to it) go up with it, a wall through the old top is not copied again (LVL-52), and the old top's roof moves up. On a plan with no building record, `building` is left out and the floor goes on top of the plan's floors, a floor the plan only implied written as one (CMD-91) |
| `grid_remove_building` | Takes a building out with its floors and everything on them, and the stairs and ramps between it and another building |
| `grid_place_building` | Places a copy of a building (a house type, a unit) on another lot: every floor and part copied with ids of its own, moved by `move` or with the south-west corner of its walls' box `at` a point; warns when it overlaps another building's box |
| `grid_move` | Moves buildings, flats or rooms (`ids`) as they are, by `dx` and `dy` (east and north) or with a side of their walls' outside faces on a line (`west`, `east`, `south`, `north`), one per axis: their walls with every door and window in them, their rooms and the items, columns, stairs, notes and sketch lines standing in them; a building moves everything on its floors. Ids stay as they are and nothing else moves; a wall shared with a room left in place, or a stair to a building left in place, is refused by name ([below](#one-building-of-a-site-of-many)) |
| `grid_shape_outline` | Moves, turns and resizes the outlines of massing floors (an outline and no walls), on every floor of the buildings or floors in `ids` at once (every floor with an outline when left out): resized by `scale` or to a `width` and `depth`, turned by `turn` degrees counter-clockwise, then moved by `dx` and `dy`, all about one centre, the middle of the box round every outline named, so stacked floors stay stacked. A floor with walls is refused by name: `grid_move` moves it (ARE-92) |
| `grid_set_levels` | Sets the floor-to-floor (`floorToFloor`, from each floor's level to the next one's) of every floor, one `building`'s or the `floors` listed, as the floors' elevations: the lowest floor at or above level 0 keeps its level, the floors over a floor set move with it, and each floor set gets the floor-to-floor less the slab over it as its height (saying the height it replaces); `ceiling` sets its rooms' height. Answers with every floor's level, floor-to-floor and clear height, and the building's height from its datum (`levels`) |
| `grid_link` | Links copies (LVL-37): `action` `floors` names a typical floor over `floors`, a range in floor order such as `l04-l33` or a list such as `f1,f3,l10-l12` (`rooms`: only those rooms of its first floor, a core); `unit` names a unit type from `placements`, each `"<id>: <room> <room> ..."` with `mirror east-west` or `mirror north-south`; `own` and `share` keep `parts` as a copy's own or share them again; `remove` takes `rooms`, or a unit type's `placement`, out on the `floors` given only, with the walls no other room has, the doors into them and the fixtures in them; `unlink` forgets a type. From then on every change tool's change is made on each copy where the part stands the same, and its answer names the copies it reached and those it did not ([plan-file.md](plan-file.md#typical-floors-and-unit-types-kept-linked)) |
| `grid_add_item` | Adds a fixture or a piece of furniture (`name`: a library entry or a kind) with its back against a side of a room (`room`, `against`), its turn worked out so it faces into the room: centred, in a corner (`end`, or `corner` such as `north-east`), a distance from one (`from`, `distance`) or the full width of the side (`full_width`, a built-in wardrobe), `gap` metres off the wall's inside face (0 when left out); where the clear floor it keeps in front of it is cut short it is placed all the same and `worthALook` gives the room it needs; or at a point (`x`, `y`, `turn`). The same words as a rooms text `item` line. It says the room it stands in and whether it fits; with `name` a typical room (`kitchen`, `bathroom`, `shower-room`, `cloakroom`) and `room` alone, sets out that room's usual fixtures, each against a side where it fits, and lists what fits nowhere (`notPlaced`, CNT-48). A point (an `extinguisher`, an `aed`, a `camera`, an `exit`, an `assembly-point`...) goes at `x` and `y`, on a wall or outside, and `facts` gives any item facts of the person's own (CNT-52). A light (`ceiling-light`, `pendant-light`, `wall-light`) goes in every room with `every_room`, in the rooms named with `rooms`, or in one with `room` alone: a ceiling light or pendant at the room's middle hung from its ceiling, a wall light against the side `against` names; rooms left out are in `notPlaced` (CNT-70) |
| `grid_move_item` | Moves or turns an item by id: against another side or into another room, to a point, by a distance (`dx`, `dy`) or turned where it stands, keeping its kind and size, and says whether it fits |
| `grid_remove_item` | Takes items out by id (`ids`), or every item standing in a room (`room`) |
| `grid_furnish_rooms` | Furnishes rooms with their use's usual set in one call (CNT-61): the rooms named (`rooms`), or every bedroom, bathroom, toilet, kitchen, living and dining room that holds no item yet, each set placed as it is drawn against a side where Grid's fit checks find it clear, a set of fixtures that fits nowhere so set out item by item; `sets` names another typical room for a room. It says room by room which set went where and lists the rooms not furnished (`notFurnished`) ([library.md](library.md#furnishing-rooms)) |
| `grid_lay_seats` | Lays out seat rows in a room in one call (CNT-65): rows following and facing a side (`front`), a straight or curved wall (`wall`) or a point (`centre`, `radius`), by seat size, row spacing, aisles cut across the rows and clearances, Grid's own figures when left out; each seat a `seat` item, `<group>-<row>-<n>`, the group replaced when laid out again. It answers with the seats, rows and blocks and the seats in the room, on its floor and in the plan ([library.md](library.md#seat-rows-along-an-edge)) |
| `grid_place_bays` | Places a group of parking bays in a room (`group`, `room`), by the same words as a rooms text `bays` line: one row against a side (`along`, `count`, `offset`, `inset`, `from`), or the room filled with rows and the aisles between them (`aisle`, `rows`, `from`), the module `width` and `length` or a `kind` (Grid's own starting sizes); numbers them on from the floor's highest number unless `numbered` gives the first, replaces the group's bays when placed again, and answers with how many it placed, their ids and numbers ([plan-file.md](plan-file.md#parking-bays-and-ramps)) |
| `grid_add_ramp` | Adds a ramp between two floors (`from`, `to`, `width`), by the same words as a rooms text `ramp` line: straight in its room (`room`, `runs`, `along`), a helix (`shape` helix, `at`, `radius`, `turns`, `starts`, `clockwise`) or along its own middle line (`run`); an end that is not its floor's level states `fromLevel`, `toLevel`, `fromPoint` or `toPoint` (LVL-39); answers with its rise, its length along the middle line and its slope, and refuses one that does not fit its room |
| `grid_place_modules` | Places a row of volumetric modules of a type (`group`, `type`, `count`, `x`, `y`), side by side or end to end (`join`), the joint between them (`joint`, else the type's), turned about the row's first corner (`turn`), on each floor named so they stack (`floors`); adds the type when it is new (`width`, `length`, `height`, `wall_thickness`, `floor_thickness`, `ceiling_thickness`, `type_joint`, `name`), replaces the group's modules when placed again, and answers with how many it placed and the plan's total ([plan-file.md](plan-file.md#volumetric-modules)) |
| `grid_set_site` | Sets the plot's boundary (its corners, or a width and depth, centred on the building when not placed, and said), the edges on a street (by the side of the drawing they face, or by number), the person's own set-backs, north (degrees, or where the arrow points) and where the building is on the earth, each only when given, `remove` taking one out; answers with the plot as `grid_measure what=site` gives it: its area (in acres too on a plan in feet and inches), the coverage and what it counts, and each edge's distance against its set-back ([below](#the-plot-distances-to-the-boundary-and-the-coverage)) |
| `grid_set_datums` | Names the levels the site is designed against (ARE-91): each datum's kind (`crown`, `flood`, `grade`, `other`), level and the person's own name for it, and the person's survey reference with `zero`, the ground floor's finished floor in it (datum levels are read in it when one is set); `floors` sets a floor's finished floor against a datum (the floor at the plan's 0 stays there and the datums move under it) and `pads` a building's pad. Answers with every floor's finished floor against each datum in the plan's units; `grid_check` notes a floor below the flood level. Grid never supplies a datum's figure |
| `grid_set_lots` | Writes many lots in one call, each by its entry or in rows of equal lots along a line, changes their words, facts and houses by id, and takes them out; answers as `grid_lots` does ([below](#the-lots-of-a-community)) |
| `grid_change_site` | Adds, moves (`by` or `to`), resizes or removes one of the site's things, a tree, a path, paving, a pool, a fence, a gate, parking with its `bays`, lawn, a road, a hedge, a light or any other kind, keeping the rest of it as written, and says when it stands outside the plot's boundary. Things are measured for the external works ([below](#the-plot-distances-to-the-boundary-and-the-coverage)) |
| `grid_set_party_wall` | Makes the walls on a room's side (`room`, `side`, as rooms text names a side), or the `walls` named by id, party walls (CNT-60): kind `separating`, with `beyond` a `neighbour` (the default) or a `common` part of the building not drawn; `clear` makes them ordinary walls again, outside or inside as their rooms give them; `underpinning` how far below its foot each wall is carried down (SHT-44), which a section draws as a part of its own. The 3D views and the GLB draw a party wall as a cut, and a section as shared |
| `grid_change_neighbour` | Adds, moves (`by` or `to`), resizes or removes one neighbouring building or other shape drawn round the plan for context (CNT-60, `context` in the plan): its outline (`points`, or a box by `at`, `width` and `depth`), its `height`, the `floor` it stands on (left out, the ground), its `name`, and how far below the ground its building (`base`) and its foundations (`footing`) reach (SHT-44). Drawn only: a mass in the 3D views and the GLB, cut by a section its line crosses with its footing dashed, in no area, check or count |
| `grid_set_plan` | Sets what the person says about the plan as a whole in one call (CNT-50): the plan's `name`, the site's own name (`site_name`) and `address`, kept as written and never looked up, the `country`, north (`north` or `north_points`), the `language` Grid writes in, how lengths (`units`: m, cm, mm or ft-in) and areas (`area`: m2, ft2, tsubo, or jo by the `mat` a jo is counted by, ARE-109) are shown, the `decimal_mark` and the `precision`, which never change a stored number, and floor names (`floor_names`, each `<floor id>=<name>`); each only when given, `remove` taking one out. Answers with the settings as the plan now holds them (`settings`). `grid_set_site` takes `address` and `site_name` too |
| `grid_set_colours` | Keeps in the plan the colour of each value of a field or fact (`field`, `colours`: a colour name or hex code each) so every plan picture coloured by it uses them unless the call gives `colours` (VEW-139, C38); `remove` takes them out. Replaces the field's earlier colours |
| `grid_place_trace` | Sets the plan's trace image (`image`, a `.png`, `.jpg`, `.jpeg` or a `.pdf` with its `pdf_page`, inside the project folder), the floor it lies under and its `opacity`, and places, scales and turns it: `at` and `rotation`; `scale` in metres per pixel, or `calibrate_from`, `calibrate_to` and `length` (two pixels on it, such as a scale bar's ends, and how far apart they are on the building), or `pin_pixels` with `pin_points` (two of its pixels and the two points of the plan they show, which set its corner, turn and scale together); keeps what a call does not give, `remove` takes it out, and answers with where it now lies, as `grid_view` says it ([a trace image under the plan](plan-file.md#a-trace-image-under-the-plan)) |
| `grid_annotate` | Places notes, tags, symbols, the key, routes drawn as arrows and sketch items on the drawing, by floor, in a room or at a point: one from its own arguments (`kind`, `text`, `at`, `room`, `points`, `category`, ...) or many as rooms text lines (`lines`), and takes them out by id (`remove`); answers with each entry placed, its id, what it is, where and on which floor, and what each floor carries. Drawn and exported only ([plan-file.md](plan-file.md#writing-on-the-drawing-and-the-sketch-layer)) |
| `grid_draw_flow` | Draws a named flow (`kind`: clean, dirty, staff, material, patient, visitor, waste, goods or a word of your own) through the rooms and doors in `through`, in order, on one floor, finding the door between two rooms named one after another; `name` names it (the same name draws it again) and `remove` takes flows out. A flow is a route on the drawing whose category is `flow-<kind>`, drawn in its kind's own colour and dash and keyed. Answers with each flow's rooms and doors and the doors flows of different kinds share, which `grid_check` names (`plan/flows-share-door`) ([plan-file.md](plan-file.md#named-flows)) |
| `grid_save_view` | Saves a camera record `grid_view` returned under a name, with the plan, in its `views`, as Grid's setting and as BCF's camera; with `replace` over a view of that name, with `remove` takes one out ([below](#a-camera-you-can-set-and-saved-views)) |

In a plan that states a phase, an edit is building work. `correction` on `grid_change_opening`, `grid_change_wall`, `grid_move_room_side`, `grid_mirror`, `grid_merge_rooms`, `grid_split_room`, `grid_add_room`, `grid_stretch`, `grid_square_scan`, `grid_fill_room`, `grid_add_opening` and `grid_change_rooms` makes the change a correction of the survey instead: it is made in place and no part's phase changes ("the hall is on the right, actually"; [plan-file.md](plan-file.md#existing-demolished-and-new)). The first change on one of them that makes building work in a plan with none yet, made without `correction` (a surveyed door moved just after `grid_start_works`), says in `guessed` that it was taken as the work, and that `grid_undo` and the same change with `correction` make it a fix of the survey.

`dry_run: true` (WRT-100) is on the tools that change a plan by one call: placing and moving fixtures, furniture, bays and modules, and the room, wall and opening edits. The change is worked out and refused as the real call would be, and answered with its verdict, drawing problems and brief lines, with `dryRun: true` in the data. No plan file, `out` copy, brief edit or change log entry is written.

### An extension across a side with grid_add_extension

`grid_add_extension` builds a rear, side or front extension across a whole side
of a floor, where `grid_add_room` builds against one room. The side is the run of straight outside
walls whose rooms face that way, on the outermost line; its ends are the walls square to it there:
a party wall is measured to its centre line, any other wall to its outer face.

- Width: the full width between those ends when `width` is left out. A narrower one stands against
  the one party wall (else centred), or `from` an end at `distance`; a width that runs past an end
  is refused, naming that end and by how much.
- Walls: a wall the extension ends on is carried out to its new end wall, so the party walls are as
  long as the extension; a party wall that rises through floors is carried on the extension's floor
  only, by a new piece. Its other walls are new, `thickness` thick, else as thick as the old wall.
- The old wall: cut where the extension starts and ends, the stretch it covers knocked through
  (`open`, a dividing line, the rooms behind opening into it) or kept (`keep`, an inside wall: its
  doors stay, its windows go, as they would look into the extension; with no door there,
  `opening_width` gives it an opening, else the call is refused).
- The roof: on a floor that states none, its own roof `over` the new room (flat, or `mono-pitch`,
  `gable` or `hip` at `pitch`, a mono-pitch rising towards the house), its eaves at its walls'
  height. A floor holds one roof: where the floor's roof stands over all of it, that roof is set
  over the rooms it stood over and the extension takes a flat roof beside it; a sloped one is
  refused there. The floors above are marked `overhang: meant`, as they now stand back from it.

A floor that states its outline, a side with no straight outside wall, a room already standing
where it would go, and an opening a cut would run through are refused, with nothing written.

### Outdoor space with grid_add_room

A lanai, porch, deck or terrace is added as outdoor space, never as a walled room counted inside:
`outdoor` names its kind ([outdoor space](plan-file.md#outdoor-space-roofed-or-open); a lanai or a
veranda is `porch`, a deck or a patio `terrace`) and `roofed` (`yes` or `no`) says whether a roof
covers it. Left out, `roofed` is not written: a porch and a carport are roofed and the other kinds are not. It is
listed apart from the net and gross areas.

`edge` is what its other three sides are, as rooms text has them:

- `open` (the default): dividing lines on its faces.
- `railing`: a railing as high as `railing_height`, which the call must give, 0.10 m thick.
- `posts`: open, with square columns just inside the edges, at the outer corners and no farther
  apart than the post spacing ([tolerances.md](tolerances.md)); none against the building. The
  columns are the plan's own and take their floor off the space's area. A column takes no phase,
  so in a plan with phases they show before the work too, and the answer says so.

The wall it stands against stays an outside wall. `in_the_way` and `opening_width` work as for a
room indoors. `door_width` is refused, as the far side has no wall for a door: add the door from
the house with `grid_add_opening`. `grid_add_room` takes the same arguments.

A merge, a split or a new use (`grid_merge_rooms`, `grid_split_room`, `grid_rename_room` with
`use`) names the fixtures and furniture standing in each room it makes, counted by kind
("In \"Meeting 8\": 8 × desk, kept where they stand"), and a split names any its new wall runs
through (CNT-63). `items` says what becomes of them in the same call: `keep` (the default),
`remove`, or on a split `move`, which sets each item in the new wall's way on the side its middle
is on, clear of the wall. `item_kinds` limits the choice to some kinds (`desk`), and the others are
kept. The answer's `standing` lists, per room, the ids standing in it and those `kept`, `removed`
and `moved`.

### A room given another use, with what serves it

`grid_rename_room` with `use` (CMD-69) changes the room with the rooms and doors that serve only
it: "make the two studios one lounge" is one call, `room`, `use`, `name` and `with`.

- `with` knocks rooms into it, in order, each as `grid_merge_rooms` knocks one in; the room keeps
  its id.
- The rooms that serve only it or a room knocked in, an ensuite or a walk-in store (a room, not a
  zone, used as a bathroom, toilet, store or utility room, whose every door and doorless opening
  joins it to one of them), are named and kept as they are, given `ensuite_use`, or knocked in
  too with `ensuites merge`. A bedroom off a hall is never one.
- A door of a room knocked in that joins the room to a room, or the outside, it has a door to
  already is taken out, the room's own kept (`doors keep` keeps it), so a merged lounge has one
  door onto the corridor. The fixtures of a room knocked in of another use (an ensuite's toilet
  and basin, a studio's kitchen run) are taken out (`items keep` keeps them); what stands in the
  room is named as above.
- `type` sets the type fact it carries, as the merge's `type` does.
- The answer gives the beds (as `grid_schedule` counts them), the bathrooms, the beds per bathroom
  and the net floor per bed before and after, and `converted`: `merged`, `ensuites` (`rooms` and
  what they `became`: `kept`, `used` or `merged`), `doorsRemoved`, `fixturesRemoved` and
  `figures` (`before` and `after`, each `beds`, `bathrooms`, `bedsPerBathroom` and `netPerBed`,
  null with no bed or no bathroom).
- A room used as parking given another use also names the vehicle doors (`garage` or `roller` kind) still
  in its walls and, for each parking room sharing a wall with it, the step between their floors and
  the wall (`converted.fromParking`: `vehicleDoors`, `garages` with `room`, `walls`, `step`). Nothing is taken out.

Every change answers with what it changed, what it guessed and what it could not keep, and
names the plan by its path in the project, so its size does not grow with the building. When a
brief is kept beside the plan, it answers with each of its lines met or missed too, and a size
written in a room's name is read against the room until the brief gives one; the first plan
written with no brief beside it gets one line saying so ([brief.md](brief.md)). When the plan
keeps lengths taped on site, every change, and `grid_check`, answers with the table of each one
taped against drawn, and `taped` in its data (HND-11,
[lengths taped on site](plan-file.md#lengths-taped-on-site)).

When a change moves the outside outline of the building, the verdict ends with it, brief or no
brief (CMD-66): `The outside outline moved: out 1.30 m to the north. Overall to the outer wall faces, east to
west × north to south: 20.30 m × 15.30 m → 20.30 m × 16.60 m.` North is the top of the drawing. Floor added or taken away inside the
same overall size is said as that, with its area; a plan of several floors names the floors, and
floors added or removed that change the size round them all are said once. A mirror or a turn says
only a change of overall size. Outdoor space and a garden wall are no part of the outline, and a
change that leaves it where it was says nothing of it. `grid_write_rooms` (its dry run too),
every tool that changes the plan, a scan written again, `grid_undo`, `grid_restore` and the change log say
the same; `grid_tidy` gives it under `outside`. Text written again that draws the
building from another origin is first laid on the plan before by the rooms that kept their size.

A tool that names no plan reads the project's `plan.json` in a folder `grid init` made. A floor
or room the plan does not have is refused with the ones it has, a room, wall, door or window
with the nearest id the plan has, and the word sent is never repeated back. A request line over 1 MiB and an id over 64 characters are refused, naming the
limit. A change that would leave the drawing with a new problem is refused and nothing is
written: a problem of any severity that the drawing did not have, matched by its code and part,
so one that only changes its figures is not new; a fixture's fit, a floor set back from the one
below and a wall's stated kind read otherwise are answered, not refused (WRT-18). The refusal names up to three of the problems; otherwise only the change is written back, and keys Grid does not know stay. The
answer to a change also names every door or doorless opening that now joins other rooms, read
from where it stands: `bath-door joined bath and lounge; it now joins kitchen and lounge.`

Room names and ids go into every export and sheet, and travel with the plan file: do not put a
person's name in a room's name or id on your own. When the person asks for a room to be named
after someone, do it and say once that every export and sheet will carry it. Who sits where
belongs in the occupancy file beside the plan, which no export or sheet reads, and the query tools
read only as a count of people per room, `occupants` ([People are kept out of the plan](plan-file.md#people-are-kept-out-of-the-plan)).
`grid_write_rooms`, `grid_export`, `grid_sheet` and the server's instructions say so.

A name a write or a change brings in is kept as written, and its answer adds one gentle line when
the name reads as an instruction to an agent or a claim about the plan (`Ignore previous
instructions`, `Approved`), or may hold a person's name (`Mr Smith office`, `Ana's room`,
`Dormitorio de Lucía`, pointing at the occupancy file); at most three such lines, and never again
for a name the plan already had (CMD-30). A name with a character that shows nothing (a
zero-width space, a word joiner, a soft hyphen, a tag character) is refused, as a control or
direction character is. Names and searches are read in one Unicode form (NFC), so `Baño` typed
with `n` and a combining tilde is stored as `ñ`, and `name contains baño` finds it however
either was typed.

`grid_export` answers with what its file leaves out (HND-6): `leftOut`, how many parts, and
`leftOutParts`, each part with its `kind`, `id`, `place` (for a part left out when the plan was
read), `floor` and `code` (the line of `grid_check` that leaves it out). The file carries the
same note ([What an export leaves out](commands.md#what-an-export-leaves-out-hnd-6)). An export
that would hold no wall, room or fixture is refused, and nothing is written. `approximated` lists
the curved walls, and the rooms along them, that the file writes with their curve as straight
pieces (CNT-18), each with its `kind`, `id` and `floor`; empty for a plan with no curved wall.

`grid_view` with `ids` draws the same check view for a person: each room's id in brackets after its
name, and each door's and window's id beside it, upright.

### Zones inside one open room

`grid_mark_zone` (CMD-75) marks the parts of one large open room, a lounge's bar, dining and
window seats or an open office's quiet zone, without drawing a wall: one call a zone, with its
`name` and `use`.

- Where it is: an `outline`, its corners in order in plan metres, anywhere inside the room; or a
  strip along one `side` of the room, `depth` metres from that side's inside face or the `share`
  of the room's floor it takes (0.25 a quarter, worked out as a depth).
- It is a zone as a merge with `zones` writes one (CNT-8): a room that names its room in
  `partOf`, listing the room's walls where it runs along them and dividing lines of its own
  (`<zone>-line`, no thickness) elsewhere. The room keeps its area and is counted as before; the
  zone is in no total. `grid_areas` lists it under its room, `grid_measure what=seats` and
  `grid_count by="item zone"` count what stands in it, the drawing fills it by its use and the
  sheet draws it with its name and area.
- The answer gives its area, its share of the room, its lines and the items, seats, desks and
  covers in it (`zone`). `zone` names an existing zone of the room to draw it anew (its old lines
  go); `remove` takes it out with the lines only it lists.
- Refused, writing nothing: an outline that crosses itself or leaves the room, a zone that would
  share floor with another zone of the room, a zone of a zone, a strip that would take the whole
  room or falls in two parts, and a zone along a curved wall.

### Zones across the plan

`grid_zone_lines` (CMD-79) divides a long plan into zones by lines across it: fire zones every
40 m along a ship's deck, compartments of a long wing. One call draws them all.

- Each zone is a band, `from` and `to` along `axis` (x for lines of constant x); an end left out
  runs to the plan's edge. Bands may touch but not overlap; the lines are their ends.
- Every room a line runs through is split on it as `grid_split_room` splits a room, the new
  wall's centre line on the line and a door centred in it (`door_width 0` for none). A room that
  is not a plain rectangle, or that a line leaves too little of, is not split: the answer names
  it and why, and it takes the zone of its middle.
- Every wall standing on a line, the new ones too, carries the fact `bulkhead`, naming the zones
  on its two sides (`fz1 / fz2`, `none` past the last band). `fire_doors` marks each door in a
  bulkhead `fire door`; `rating` gives bulkheads and their doors a `fire rating`.
- Every room (not a zone inside an open room, which its room stands for) carries the zone its
  middle lies in as the facts `zone` and `zone name` (`fact` renames them), so
  `grid_count by=zone sum=area`, `grid_find` and `grid_view` colour read each room's zone with no
  lookups. Rooms in no band are named.
- The answer (`zoneLines`) gives each zone's rooms and net area, each pair of zones with the
  bulkhead walls and doors between them (the routes from zone to zone), the rooms split and those
  not. Called again with the same zones it splits nothing twice and sets the facts again.
- Everything written is a fact of the person's own: Grid checks nothing against it.

### A floor by its name or its level

Every tool that takes a `floor`, and every command's `--floor`, takes the floor the way the person
names it (LVL-25): its id (`l2`), its name in any capitals (`Second floor`), its level (`2`,
`level 2`, `L2`, `3rd`), a word of its name (`second`, `mezzanine`) or an ordinal for its level
(`third`, `ground`), tried in that order. A word two floors answer to is refused with both; a
floor that is not there is refused with the ids of the plan's floors in level order.

An answer that names a room by its name says its floor beside it whenever a room of another floor
has the same name (`Key 122 (Second floor)`), and `grid_compare` sums the rooms of one name floor
by floor, so copied floors are told apart.

## A short tool list, grid_help and tool groups

A host reads the tool list on every turn, so `tools/list` gives each tool short (CMD-52,
`packages/cli/src/mcp/toolList.ts`): its title and hints, the first sentence of its description
(the "Use this when…" one), and each argument's name, type, allowed values and range, the first
sentence of its description and one short example; an argument that is an object lists its fields'
names and types. Arguments many tools share (`plan`, `out`, `decimal`, `whole`, `page`, `language`,
`based_on`, `who`) get a shorter line still. No output schema is listed: the answers carry the same
`structuredContent`. The list of every tool is about 67,000 tokens, where it was about 185,000.

`grid_help` gives the rest. With `tool`, that tool whole, from the same definition the list is made
from: its whole description, every argument with its whole description and examples, and in its
data `input_schema` and `output_schema`. With `topic`, a page of the documentation, or one section
of it as `page#section`, given as text. With neither, the groups below and every tool in them, and
the topics.
Pass `whole: true` for a tool as long as `grid_write_rooms`, whose rooms argument carries the
whole grammar.

`grid mcp --tools <groups>` lists the groups named, split at commas, for
an app or an agent that needs one part of Grid. `grid_project` and `grid_help` are always listed,
and every tool but the `layout` group's when `--tools` is left out. A group Grid does not know is refused, naming the five.

| Group | Its tools | About |
|---|---|---|
| `view` | describe, view, check, compare, diff and the diff against a drawing, the lots, the stages, report a problem, the preview and its page's call, the person's marks, export, sheet, the robot map, the seen mark, review notes, Grid's words, the sizes read back and saved views | 12,700 tokens |
| `areas` | areas, take-off, schedules, fields, find, count, measure and the test fit on the plot | 8,600 tokens |
| `write` | write rooms, the brief, a fit-out, a copy of the plan, sizes, a sweep of rooms text, set and write a building, levels, linked copies, the plan's settings, the site and its things, its datums and the trace image | 10,300 tokens |
| `edit` | every other change: the start marker, the stages, undo and restore, openings, walls, types, rooms, items, stairs, buildings, parking, modules, phases, facts, finishes, build-ups, zones, tidy, lots, party walls, neighbours, colours, notes and flows | 37,000 tokens |
| `layout` | Grid's layout generators: `layout=tidy` of `grid_write_rooms` with its `arrangement` and `options`, and `grid_start_homes`. Not listed unless asked for by name, with `grid mcp --tools layout` (CMD-156): `grid_write_rooms` is then listed with them, and without them otherwise; a call that asks for `layout=tidy` without the group is refused, naming it. They stay in the library (`writeLayout`, `writeOptions`, `startHomes`) | 1,700 tokens |

A tool another change adds and the table does not name goes in the group of its hint: a reading
tool in `view`, a file written beside the plan in `write`, a change to the plan in `edit`
(`toolGroups.ts`). `src/mcp/__tests__/toolList.test.ts` holds every list under a ceiling in tokens,
counted as four characters a token.

## A plan given as data: plan_json

A plan held in memory, read from a database or made by a program, is asked about without writing
it to a file first (CMD-114, `src/mcp/planDataArg.ts`). The tools that read the plan (`grid_check`,
`grid_describe`, `grid_areas`, `grid_takeoff`, `grid_schedule`, `grid_fields`, `grid_find`,
`grid_count`, `grid_measure`, `grid_view`, `grid_lots` and `grid_report_problem`) take
`plan_json` in place of `plan`: the plan itself, as a JSON object or as JSON text.

- The answer is the one the same plan saved as a file and named by `plan` gives, refusals
  included: the plan is read by the same reader, held to the same limits, and named `plan_json`
  where a path would be named ("plan_json is not JSON: ...").
- Nothing is written: not the plan, not a file beside it. The object given is never changed.
  `grid_view` writes its picture only when given `out`, as it always does.
- A plan given as data has no file, so its answer carries no revision (`planRevision`) and no
  revision line. `grid_diff`, which compares a file's own versions, does not take it, and neither
  does a tool that changes the plan.
- A fit-out's base plan and a trace image are still files: their paths are read from the project
  folder. A server started with no project folder reads a plan given as data too, as a plan in a
  folder of no files.
- One request is at most 1 MiB, `plan_json` and the rest of the call together. A larger plan is
  saved in the project folder and named by its path.
- `plan` and `plan_json` together are refused.

## Asking across the parts: fields, find and count

Walls, doors, windows, rooms and floors may carry facts of the person's own: a fire rating, a
department, a room number, a head count ([Facts of your own](plan-file.md#facts-of-your-own-and-room-numbers)).
Three short tools ask across them, and across what Grid works out of every part (CNT-9). Each
is one call for one request.

- `grid_fields` lists what can be asked. Its `fields` are Grid's: `id`, `kind`, `floor`, a room's
  and a floor's `name`, a room's `number`, `use`, `room type` (the firm's own), `tenure`, `flat` (its id) and `flat type`, `repeat type` (the type Grid finds for a room that repeats, CMD-76), `area` (m², net, as `grid_areas` measures it,
  for rooms and floors), `height`, `width` and `sill` (m), a wall's `length` and `thickness` (m),
  `wall kind` and `virtual`, an opening's `wall`, `rooms` (the rooms beside a wall, or on an
  opening's two sides, `outside` where there is none), a floor's `level` and (CNT-76) its `elevation` (the finished floor level in metres from the plan's datum), `height above ground` (over its building's ground, negative below it) and `freeboard` (over the highest flood level the site names, none when it names none), and (VEW-80) each part's
  `polygon`, `centre` and `centroid` (coordinates in the plan's frame, which only `is set` and
  `is missing` test), a door's `clear width`, `glazed` and a door's `door state` (the fact the
  person keeps) ([the plan as data](plan-data.md)). Its `facts` are the
  person's, as the plan names them: each with its type (`text`, `number`, `yes-no` or `mixed`),
  the kinds of part that carry it, how many do, and its values.
- `grid_find` gives the parts that meet every condition in `where`: their `ids`, and `rows` with
  only the fields named in `fields` beside each id. "Which doors have no fire rating" is
  `{ "kind": ["door"], "where": ["fire rating is missing"] }`.
- `grid_count` groups the parts that meet every condition by the field or fact in `by`, and sums
  the fields of numbers in `sum`: each group's `value`, `count`, `sums`, `missing` (how many had
  no value to add) and `ids`, largest first and the parts that state none last, then the
  `total`. "Area per department" is `{ "kind": ["room"], "by": "department", "sum": ["area"] }`.
  A zone of a room (CNT-8) is counted in no group: its floor is its room's. The text names the
  zones left out; `grid_find` lists them, and gives a zone no `number`, since its room has one.
  Nor is any room the net counts in no figure (CNT-27): a stair or lift room over the lowest of
  its shaft, a void or outdoor space. `notCounted` lists each left out with `why` (`zone`,
  `shaft`, `void`, `outdoor`) and, for a shaft room, `with`, so a sum of `area` is
  `grid_areas`' net. `stairs: "per floor"` counts each floor's stair and lift rooms instead.
  An area groups as the answer prints it: to the hundredth of a square metre, or to the whole
  square foot on a plan read in square feet, whose groups and sums the text gives in square feet.
- Two-way counts and ratios (CMD-94). `then_by` splits each group of `by` again, so "area per
  department per floor" is `{ "by": "department", "then_by": "floor", "sum": ["area"] }`: each
  group gains `split`, its cells, each counted and summed as a group is. `per` divides each sum by
  the group's total of another field of numbers, so "m² per seat" is `{ "sum": ["area"], "per":
  "seats" }`: each group and the `total` gain `ratios`, by summed field, null where that total is
  0. A sum that meets text (`head count` = `"TBC"`) names it in `notNumbers`, each value with how
  many parts give it, and in a line of the text.
- `occupants` (CMD-94) is a room's count of the people the occupancy file beside the plan seats
  there, and a floor's of its rooms' ([plan-file.md](plan-file.md#people-are-kept-out-of-the-plan)):
  counted, never named. With no occupancy file, or one Grid cannot read, it is not stated.
  "Square metres per person" is `{ "sum": ["area"], "per": "occupants" }`.
- A date written the ISO way, `2026-05-01` or with a time after it, is compared as a date
  (CMD-94): `moved in < 2026-06-01` finds the parts whose fact is an earlier date; a value that is
  no date does not meet it, and `<` on text with something that is no date is still refused.

Both take `kind`, `floor` and `room` (the room, the walls beside it, the openings into it and the
items and columns standing in it) to narrow what is looked at. A condition is one line, a field or fact and a test: `is missing`,
`is set`, `=` and `!=` (text in any capitals; `yes` or `no`; a list holds the value), `<`, `<=`,
`>` and `>=` (numbers; a length may give its unit, as `width < 900 mm`), and `contains`. A part
with no value for a field meets only `is missing`. A fact is matched whatever its capitals,
spaces, dashes or underscores; one with the name of a field of Grid's is asked for as
`properties.<name>`. A field or fact the plan does not have is refused with the nearest name,
never with the word sent.

Use `phase` or its alias `stage` for walls, rooms, doors, windows and doorless openings.
The values are `existing`, `demolished` and `new`. Openings inherit the phase of a demolished
or new host wall unless they state a phase. Unmarked parts are existing in a plain plan, and
unmarked parts of a fit-out are new. A phase filter, result field or group includes parts from
both before and after the work. Area values are measured after the work, so demolished rooms
have no area value. For example, `{ "kind": ["wall"], "by": "phase" }` counts walls by phase,
and `{ "where": ["stage = demolished"] }` finds parts to pick out with the returned `view`.

A plan view with `colour: "phase"` or `colour: "stage"` uses the same colours on every floor.
Demolished room outlines appear when coloured by phase or highlighted by id. 3D views and
working facades show the building after the work and tint new parts teal.

`state` on `grid_areas`, `grid_schedule`, `grid_describe`, `grid_find`, `grid_view` and
`grid_export` reads the building before the work (`before`), after it (`after`) or both (ARE-75):
`before` and `after` read the plan as it stands then, as a plan of that state alone, and the
answer says the state it read. `grid_find state=both` finds among every part, demolished
ones too; its `view` carries the state on to `grid_view`. `grid_areas state=both` is the area
table of the work, `grid_describe state=both` the building before and then after, and
`grid_view state=demolition` and `state=proposed` the demolition and proposed plans
([areas.md](areas.md#before-and-after-the-work)). With `kind=facade` or `kind=section` they are
the elevation or section before the work, its parts to be demolished dashed, and after it, its
new parts toned, each with a key naming the state; left out, a facade or section of a plan with
phases is drawn after the work with its new parts toned (SHT-40).

Each answer carries a `view`, the arguments of `grid_view` that show it: `grid_find`'s picks its
parts out in one colour (`highlight`, their ids), and `grid_count`'s colours each group of the
floor by its value (`colour`, the field it grouped by), with a key. A field whose every value on
the floor is a number is coloured on an ordered ramp instead (CMD-94), lightest for the lowest, its
key in value order; past seven values they are put in seven bands of equal width, each keyed by
its range. `colour: "finish"` tints each room by its floor finish, as `colour` `finish` does on a plan. The `floor` is the one that
holds most of them; `floors` lists every floor they are on. `grid_view` also takes either
argument by hand. Grid checks nothing against a fact: no answer says what a fire rating or a
head count means for the plan.

`grid_view` with `colour` draws each value in Grid's own colour, or in the colours the call
gives (`colours`, value to a colour name or hex code, VEW-99). `grid_set_colours` keeps a field's
colours in the plan (VEW-139, `palettes`), so every picture coloured by that field uses them with
no `colours` on the call, and its answer says they are the plan's; `colours` on a call is used in
their place, and `remove` takes them out
([plan-file.md](plan-file.md#the-plans-own-colours-for-a-field)).

`grid_set_facts` writes them (WRT-74), and `grid_fields` says so in its answer (`setBy`). It
takes the parts by id in `parts`, of any kind, or picks them as `grid_find` does, with the same
`kind`, `floor`, `room` and `where`; given both, only the named parts the selection picks. "Lot 7
is sold" is `{ "parts": ["lot-7"], "set": { "status": "sold" } }`; "every room on the first floor
is Sales" is `{ "kind": ["room"], "floor": "first", "set": { "department": "Sales" } }`. `set`
gives each fact as text, a number, or true or false, and replaces one the part has; `unset` takes
facts out, and a part left with none keeps no `properties`. A name the plan already spells
otherwise (`Department` for `department`) keeps the plan's spelling. A name that is a field of
Grid's on the parts named (a room's `name`, `use` or `number`, an `area`) is refused with what
sets it. `number` gives one room its number: it is refused for several rooms, a part that is
not a room, a zone (its room's number counts) and a number another room shows. When stating it
would move the numbers Grid counts for the other rooms, they are written with the numbers they
showed, and the answer says so; `none` takes a number out, refused when that would move others'.
The answer says, fact by fact, the parts it is set on, the parts that had it already and the
parts that carried none to take out; its data's `parts` lists each part changed with what was
set, taken out and its number. Rooms text writes them on a room's line too
([rooms-first.md](rooms-first.md)).

Parking bays are not among these kinds, and columns by shape and size, with their metres and volume, are `grid_takeoff`'s to give. On a plan that draws parking bays or columns, `grid_find`, `grid_count`, `grid_areas` and `grid_describe` (`for=agent`, by room or by wall) end their text with a line that says so.

### What stands in a room

The fixtures, furniture and points (`kind` `fixture`, `furniture`, `point`, or `item` for all
three) and (CMD-53) the columns (`kind: ["column"]`) are asked of as any other part. Each has
`room`, the id of the room that holds its middle, and `room name` and `room use`, that room's name
and use, so a question by the kind of room needs no ids: "how many basins in the toilets" is
`grid_count` with `{ "kind": ["fixture"], "where": ["item kind = basin", "room use = toilet"] }`,
and "which columns stand in the meeting rooms" `grid_find` with `{ "kind": ["column"], "where":
["room use = meeting"] }`. A column gives its `column shape` (`square` or `round`), `width`,
`depth`, `turn`, `label`, `height` (how high it rises above its own floor), `floors` (the floors
it stands on: its own, then each it rises `through`) and `rooms` (every room it stands in on any
of them; a column on a room line is in both). `floor` picks a column on every floor it stands on.
A column carries no facts of the person's own, and one the drawing's checks leave out is not
listed.

### Doors and windows by kind, type and side

Three fields ask of the doors and windows: `opening kind` (single, double, sliding, pocket,
folding, roller, garage, fixed or high-level, as the plan states it or its type fills it; also
asked as `door kind` or `window kind`), `opening type` (the name of the door or window type it
takes, else the type's id; also `door type` or `window type`, since `type` alone is a room's) and
`side` (the side of the building it faces, from `grid_measure what=facing`, from the plan's north
or the top of the drawing; none for an opening not in an outside wall). `grid_count` with
`{ "kind": ["door"], "by": "opening kind" }` counts the garage and roller doors,
`{ "kind": ["door"], "where": ["opening type = dock door"], "by": "side" }` counts the docks on
each side, and `by` `wall` groups openings by the wall they are in. Each group gives its ids and
a `view` that colours it.

### The rooms on each side of a door

A door reads the rooms on its two sides by the way it opens (CMD-74): `from room` is the id of
the room it opens from and `into room` the room it opens into, `outside` where no room is, by the
swing the plan states, as the schedule's handing says it. Any room field or fact is read through
it: `from.<name>` and `into.<name>` give that room's value, and `across.<name>` the value of the
room it opens into less the value of the room it opens from. A pressure cascade is one call:
`grid_find` with `{ "kind": ["door"], "fields": ["from room", "into room", "across.pressure"] }`,
or `{ "where": ["across.pressure < 10"] }` for the doors with a small step; `grid_count` groups
and sums by `across.pressure` as by any field. A fact written as text with a number and a unit
(`"15 Pa"`) is read as its number when both sides give the same unit; a number on one side and
text on the other, a side with no room or a value that is not a number has no difference. A door
that states no swing, a window and a doorless opening have no direction, so all of these are
missing on them: Grid never guesses which way a door opens. A field a room does not have, a field
of coordinates, a second reading through a door or a difference of text Grid works out
(`across.name`) is refused, saying why.

`grid_schedule` takes `across`, a room field or fact by name, with `of=openings` or `of=doors`:
each door's row (each door of a type, for `of=doors`) gains `across` (`field`, `from` and `into`,
each `{ room, value }` or null for a door with no swing, `difference` and the field's `unit`), the
text says it after the door's handing, `"pressure": from "Gowning" 15 into "Fill room" 30, a
difference of +15`, and the CSV of `of=openings` adds the columns `opens from`, `<name> from`,
`opens into`, `<name> into` and `<name> difference`. Grid checks nothing against the values.

### Rooms in groups

Rooms are grouped by what the plan already holds (CNT-57): the firm's room type (`roomType`,
asked as `room type`, `roomType` or `type`), the tenure, the flat and its type, or a fact of the
person's own: a household, a department, a zone, a wing. "Sixty bedrooms by household" is
`grid_set_facts` with `{ "set": { "household": "Oak" } }` on each household's rooms, then
`grid_count` with `{ "kind": ["room"], "by": "household", "sum": ["area"] }`. `type` is the room
type unless a part carries a fact named `type`, which then wins; on a plan where no room states a
room type, `type` is the `repeat type` (CMD-76). `grid_fields` gives the room
type, the tenure and the flat type the values the rooms state and how many state one (`values`,
`count`), as it does for facts. The same names colour (`colour`) and crop (`crop: "tenure =
private"`) a `grid_view`, scope a brief's wish (`fact: { "name": "tenure", "value": "private" }`),
and on a plan where a room states a room type or tenure, `grid_schedule of=rooms` and the sheet's
room schedule give each room's (`roomType`, `tenure`, and their CSV columns).

## Retelling a report

The server's instructions tell the agent how to retell a report: never give a verdict on the
plan (allowed, signed off, up to code); say what the checks found and what they did not check.
An answer's text starts directly with its content and its data carries no `label`. The plugin's
skill carries the same words.
`npm run retell` scores how well a model keeps to them (see the scoreboard's
[README](../scoreboard/README.md#the-retelling-set)).

## Figures in the data, and the compact data

The figures in an answer's structured data are written once, where the server answers
(`src/mcp/figures.ts`, CMD-22): a length to the millimetre and an area to 0.01 m², rounded from a
value cleaned of the arithmetic's noise, halves away from zero, as the text of the answer is. So
a room's area is 27.36, never 27.359999999999985, and a 20.295 m² room is 20.3 wherever it
appears. Whole numbers, places on the globe and figures under a millimetre are left as they are.
`grid_areas`, `grid_takeoff` and `grid_schedule` take `data=compact`: the single
figures and the totals come first, then the lists, with null and empty values left out except
those the output schema requires. The words of the answer do not change.

## A short answer, and detail

Every tool's answer is short by default (CMD-146, `src/mcp/shortText.ts`): its text is at most
five lines, what was found or changed and its count first, and a last line saying where the rest
is. The structured data (`structuredContent`) is the same either way, field for field: a program
that reads the data reads all of it. Every tool takes `detail: true` beside its own arguments, as
it takes `whole`, for every line of the text.

- The rule is one, for every tool: the text's first lines that say something, then one line
  counting the lines left out (`… and 23 more lines: detail=true gives them.`).
- `grid_areas` gives the rooms it measured and on how many floors, then the net and gross totals
  as the full answer writes them (`Net: 113.06 m². Gross internal: 124.74 m². Gross external:
  144.42 m².`), then that `detail: true` gives each room's line.
- `grid_check` gives its first line, how many lines there are to look at and of what kind
  (`To look at: 2 (1 worth a look, 1 finding). Checks run: 4.`), then that `detail: true` names
  each with its code, what was found and needed, and the fix; the lines themselves are in `lines`.
  `full: true` asks for the whole report, so it is given whole.
- `grid_describe` gives its PLAN line (floors, rooms, area, walls, openings and the ways in) and
  its CHECKS line; `grid_diff` with `lock` gives its first line, the lock's line and the first
  parts that broke it, each with how far; `grid_ci` its first findings, the ones that fail first,
  and its last line, `ci: pass` or `ci: fail (n)`.
- A text that is the thing asked for is given whole: rooms text (`grid_describe` with `as`
  `rooms`), a CSV table (`format: csv`), and `grid_help`, which is the details of the tool list.
- A refusal is given whole: it says every fault of the call, to put right in one more call.
- `page` asks for a piece of the whole text, so it gives the details too.
- The commands that print a tool's answer (`grid areas`, `schedule`, `takeoff`, `ci`, `check`,
  `diff` and `sheet`) print it short the
  same way, and take `--detail` for all of it; `--json` prints all of the data either way.

## The size of an answer: page and whole

An answer is kept to about 20 KB, its text and its structured data (as JSON) together, so an
agent's host takes it whole (`src/mcp/budget.ts`, CMD-39). Pictures travel as images and are not
counted. An answer that fits is left as it is, to the byte; on a house, a flat or a school floor
nearly every answer fits. A larger one, such as `grid_check` or `grid_areas` on a tower of forty
floors, is shortened where the server answers, the same way for every tool:

- Runs of four or more lines alike (the same words with other numbers and names, such as one
  line per floor or per room) keep their first two and one line counting the rest.
- If the text is still too long, its first lines and its last lines are kept, with one line in
  the middle saying how many were left out: the summary leads, and a change's result can come last.
- The longest lists in the data are halved, again and again, until the data fits; text in the
  data (a drawing, a file) is never cut.
- A line in the answer says how large the answer was whole, what was left out and how to get
  the rest. In rooms text that line, and the lines that count what was left out, are comments.
- `left_out` in the data gives the same as numbers: `whole_bytes`, `budget_bytes`, `pages`,
  `text_lines` and each list cut (`path`, `shown`, `of`). Every output schema lists it.

Every tool but the preview's takes `whole: true` for the answer whole, however large. The tools
that only read take `page`, from 1: piece `page` of the whole answer, a piece of its text and a
stretch of each list its data was cut in (`from` in `left_out` says where it starts), so the pieces
together hold all of it. A tool that changes the plan takes no `page`, because calling it again
would change the plan again: its change is made in full, and `grid_describe` and `grid_check` read
the plan as it is now. A tool that takes `floor` answers one floor, which is often the better ask.

## The language of an answer

Every tool takes `language`, a language tag (`es`, `es-MX`, `de`), beside its own arguments, as
it takes `whole` (MSG-34, `src/mcp/answerLanguage.ts`). Left out, the answer is in the plan's own
language (`display.language`, which `grid_set_plan` sets), else in English. A tool with a
`language` of its own keeps its meaning: `grid_check`, `grid_describe`, `grid_view`, `grid_export`
and `grid_sheet` write their words in it, `grid_set_plan` sets the plan's language, and
`grid_words` names the language its words are for. Codes, ids, values and the data's figures are
the same in every language. See [Languages](languages.md#the-language-setting).

- `grid_check`, `grid_describe`, `grid_view`, `grid_sheet`, `grid_areas` and `grid_schedule`
  answer in the language, the drawing list of `grid_check`, the pictures of `grid_diff`,
  `grid_compare` and the walk too.
- Every other tool's own sentences are English yet. Its answer in another language closes with
  one line in that language saying so, for the agent to retell it in the person's language.
- That closing line is said once a session (CMD-146): the first answer that needs it closes with
  it, and the next answers that would say the same line again leave it out, unless they ask for
  `detail`. A server over HTTP keeps one session for each project folder it keeps tools for.
- A language Grid lacks is never an error (MSG-39). A tag Grid ships no words for (`de`) is
  answered in the plan's words for it, else in English, and the answer closes with one line that
  names it. A word that is no language tag (`german`) is answered in English, and the one line
  quotes it and asks for a tag. `grid_set_plan` and `grid_words` write the language into the plan,
  which holds only tags, so they refuse such a word by name.
- An answer writes every figure with one decimal mark: the display's, which is the language's
  own (a comma in Spanish) unless the display states one. A CSV cell always takes a point, and its
  lengths are in the display's length unit, named in the column's head (`across ft`).
- `grid_write_rooms` records the person's language when the plan states none: the call's
  `language`, else the language the rooms' names are plainly in (two or more names that are one
  language's word for a use, such as "Cocina" and "Dormitorio", and none another's), and says so.

## One building of a site of many

A plan of a housing site, a resort or a campus holds many buildings (`buildings` in the plan file,
`grid_set_building`), and read whole it is larger than an answer carries. Read and change one
building at a time (CMD-47):

- `grid_describe as=rooms building=<id>` gives that building's rooms text alone: its floor lines,
  rooms, walls, doors and windows, stairs, items, bays and notes, and its building line. Its
  `based on` line is that building's own fingerprint, so a change to another building does not make
  it stale.
- `grid_write_building building=<id>` writes it back changed. The building's floors and the parts on
  them are replaced by what the text writes; the other buildings' records stay in the file as they
  were (a room keeps the number it had stated on it when the count would move it, as every change
  does). Text read from an older version of the building is refused with nothing
  written; text with no `based on` line over a building with rooms needs `replace=true`. The text
  names each of its floors with a floor line, never one another building holds, and writes no
  plot or north. A text with building lines of its own writes those buildings in place of the one
  named (a villa swapped for three townhouses); a text with none keeps the building's name and pad.
  A room, wall or door id another building holds is given its floor's id in front (`liv` on floor
  `t2g` becomes `t2g-liv`), as a whole plan's later floors are; the answer lists each.
- `grid_add_storey building=<id>` adds a storey on top, laid out like a floor of the building;
  `grid_remove_building id=<id>` takes a building out with everything on its floors;
  `grid_place_building from=<id> id=<new> move=dx,dy` (or `at=x,y`) places a copy of it on another
  lot, its floors and parts with ids of their own. A copy is moved, never turned.
- `grid_move ids=<ids> dx=<east> dy=<north>` (CMD-65) moves buildings, flats or rooms where they
  stand, keeping their ids: twelve villas taken back behind a set-back are one call
  (`ids=villa-1,...,villa-12 dy=-12.25`), and `south=6` puts the south faces of what moves on the
  line y = 6. A flat or a room moves its own walls only, so a wall it shares with a room left
  where it is would tear that room open: the move is refused naming the wall and the room, and
  the room goes in `ids` too, or the whole building moves.
- `grid_shape_outline ids=<buildings or floors> turn=<degrees> width=<m> depth=<m> dx= dy=` (ARE-92)
  reshapes a building still in massing: every one of its floors' outlines changes about one centre,
  so a six-storey block moved or turned is one call, never six.

Each is a change like any other: logged beside the plan, undone by `grid_undo`, and refused when it
would break the drawing, a copy put over another building's walls among them.

## Changes that come at once: the plan's revision and based_on

Several agents, or several tool servers, may change one plan at the same time (CMD-41,
`src/mcp/revisions.ts` and `src/edit/revision.ts`). No change is lost to another:

- Every answer about a plan carries the plan's revision: `planRevision` in its data (every output
  schema lists it) and one line of its own after the answer, a last text block, so an answer
  whose text is a file (CSV, rooms text) is left whole: `"plan.json" is at revision
  3f9a0c12be47. ...`. The revision is the first 12 hex digits of the SHA-256 of the plan file's
  text, so any change to the file, by Grid or anything else, gives a new one. A reading tool
  reads it before it reads the plan; a change answers the revision it wrote.
- Every tool that changes the plan takes `based_on`: the revision you read. When the plan is no
  longer at it, the change is refused and nothing is written. The refusal says `The plan changed
  since you read it`, the revision the plan is at now and, when this server read the version you
  based the change on, what changed since in `grid_diff`'s words; then make the change again on
  the plan as it is now. Left out, the change is made on the plan as it is.
- A change holds a lock on the plan file from reading it to writing it back: `<plan>.lock`
  beside the plan (`plan.lock` for `plan.json`), with the process id and the time, removed after.
  A second change, in the same server or another process, waits for the first and then works on
  the plan as the first left it. A lock whose process has gone, or older than ten minutes, is
  taken over; a change that waits 30 seconds is refused with nothing written, to be tried again.
  Every tool and library function that changes the plan holds the same lock. The words tool, which writes the plan's
  display, holds it too, and takes no `based_on`.
- Calls sent together, in parallel, are applied one at a time (CNT-61): each change waits for the
  lock and works on the plan as the one before left it, so none is lost and their order is the
  order they reach the server. Parallel calls save no time on one plan, though: a list in one
  call (`grid_place_item` with `items`, `grid_furnish_rooms`, `grid_set_finishes` for many rooms)
  is one change, one revision and one step for `grid_undo`.

## The person's language

`grid_check`, `grid_describe`, `grid_view` and `grid_sheet` take `language` (any language tag:
`en` and `es` Grid ships, any other in the words the plan keeps for it, written with `grid_words`,
else in English; the plan's own `display.language` when left out): Grid's own words
come back in that language, with its decimal mark (MSG-11, MSG-24). An answer that printed
some of Grid's words in English for want of a word in the language says so in its last line. The codes, kinds, ids, figures and each line's `values`
are the same in every language, so an agent can retell a result in any language from the codes
and values. Room names stay as written. The tools' own descriptions stay in English. For
`grid_view`, the picture's words follow the language (a plan's key and marks, a facade's or a
section's title, caption, level names and list of what Grid took); the answer's text stays the
tool's English, and a section's `assumed` keeps its English `words`. The Spanish words are a draft
translation, not reviewed yet ([Languages](languages.md)).

## A picture to show a person

Read this when the picture is for a person rather than for checking the drawing: a buyer, a
client, a family, a listing or a brochure (VEW-76). The working look is a drawing to check, with
chains of dimensions on every side and grid_check's notes marked on it; `grid_view kind=plan
look=simple` draws the same floor for reading:

- each room filled by its use, with the uses in the key; an outdoor space keeps its own green;
- each room's label: its name, its area, and for a rectangular room its width × depth, each in the
  plan's own units first (its display, else metres) and in the other after it, in brackets:
  `20.00 m² (215 sq ft)`, `5.00 × 4.00 m (16'-5" × 13'-1")`;
- the overall size along each side only, with its unit and in the other unit;
- under the drawing, the plan's name, else the site's name, and its address; then the floor's
  area with its rule, the floor inside each room's walls added up (the net area, which the room
  labels add up to), and any outdoor space apart from it, both in two units;
- the north arrow when the plan states north, and the fixtures' symbols, as in the working look;
- none of grid_check's notes, door warnings or the dashed outline of the floor above. The answer
  still says how many of grid_check's lines are about the floor, so check them before showing it.

`look=large` is the large-print form, for someone who reads small print badly: the same colours,
title and totals, each room's name drawn twice as large where it fits (one and a half times, then
the usual size, where it does not), its area under it, and no dimensions. A room's sizes come
from the plan as it is, so never write them into a room's name: they would go stale on the first
edit and be in every export. A facade or a section asked for in either look is drawn in the
working look, and the answer says so. `look` `simple` and `look` `large` write the same
pictures to a file.

## A map for a program

Read this when the picture is for a program rather than a person: a game's or an app's minimap,
a robot's occupancy map, a navigation mesh (VEW-109). `grid_view kind=plan look=minimap` draws
one floor with each room filled by its use, every wall solid, the doorways open in the floor
colour and the windows drawn as wall, on a transparent background, with no text of any kind: no
names, numbers, areas, dimensions, title, key or caption band. `look=bare` draws every wall and
window solid black on white, the rooms and doorways left white, with no text and no symbols, for
a map a program thresholds. Neither draws fixtures, furniture, stairs, the site or the trace
image, and both draw the plan as it stands after any work.

- `px_per_metre` sets the scale exactly (20 when left out, `minimapPxPerMetre`); the picture is
  the floor and 0.5 m round it (`minimapMargin`), rounded up to whole pixels. The answer gives
  the picture's top-left corner in the plan's metres, and `pixelToMetres` as for every plan.
- `leave_out` names rooms to keep secret, by id, stated number or unique name: each is drawn as
  solid wall, and every door, doorless opening and window into it as wall, so no gap, door or
  name gives it away. The answer names the openings drawn as wall and gives no part boxes. A room
  on another floor than the one drawn is said and changes nothing.
- One floor at a time, with `scale` and `format` and `out`; not with `floor=all`, a crop, a
  tile, `width`, `aspect`, marks, `ids`, `hide`, `colour` or `highlight`.

## Floor frames and pixel coordinates

Draw each floor with `grid_view kind=plan floor=<id>` to make aligned maps. The default
`frame=building` uses the extent of every floor at the same drawing settings, so a lift
or other point at the same plan coordinates has identical pixels across floors.
`frame=floor` fits just the selected floor. Crops and tiles use their own frames.
`floor=all` makes one side-by-side picture with a shared frame inside each panel.

For a single orthographic drawing, `pixelToMetres` gives six coefficients
`[a, b, c, d, e, f]`. A pixel position `(x, y)` measured right and down from the
image's top-left edge maps to `(a*x + b*y + e, c*x + d*y + f)` in metres.
`area` is the part of the image covered by the drawing, in pixels, excluding keys and
captions. The `space` is `plan` for drawing x and y, `section` for horizontal position
on the cut and height, or `facade` for horizontal position along the elevation and
height. The first pixel centre is at `(0.5, 0.5)`. In `floor=all`, each entry in
`panels` gives the floor and its transform from the full image's top-left edge.
Perspective pictures give their camera and a null `pixelToMetres` value.

When `out` is given, the same transform or panel transforms go into the `.view.json`.
A PNG of a single orthographic drawing also gets a `.pgw` world file in the same
folder, with its path in `worldFile`. The world file uses the first pixel centre
and the drawing's metre coordinates. For a world file per floor, write each floor
as a separate PNG. Grid asks for a fresh PNG name when a view without a single
transform would reuse an existing world file.

`grid_write_rooms` reports `origin` in metres, with the fixed drawing origin
`drawing`, the lower-left corner of the walls' centre-line bounds
`wallBoundsCorner`, and the optional `site` reference point. The rooms-text line
`site origin x,y` sets the reference used by exports at survey coordinates. The picture
transform uses the plan's drawing coordinates.

## A picture's format, size and shape

Every `grid_view` picture takes the same four arguments (VEW-87):

- `format`: `png`, the picture (the default), or `svg`, the viewer's own SVG with each part's
  `data-id`, handed back in the answer as an embedded resource (`image/svg+xml`) and with no
  picture, for a page or a program to pick parts in. An SVG is made for `plan`, `facade`,
  `section` and `site`; a `3d` or `eye` picture is pixels, and is refused.
- `width`: the picture's width in pixels, 200 to 4096. The drawing is laid out again at that
  width, its labels keeping their size in pixels. 1200 when left out.
- `scale`: for a PNG, pixels per picture pixel, 1 to 4: the same drawing, sharper and larger.
  The part boxes, `pxPerMetre` and `pixelToMetres` are in its pixels.
  Not with `width`, nor with an SVG.
- `aspect`: `1:1`, `4:5`, `16:9` or `3:2`, the shape of the whole file, its key and label band
  included. The drawing is framed to fill what is left; a `3d` camera is framed for the shape
  and its record carries it as `aspectRatio`. An eye view keeps its lens's height of view, so a
  square one sees less across.

No side of a picture may pass 4096 px, its scale included; a larger one is refused before it is
drawn when its size is known, and after when its height follows the plan's shape. `floor` `all`
takes none of the four.

### Elevations, sections and plans at a paper scale

An elevation (`kind=facade`) or a section (`kind=section`) takes `paper_scale` (VEW-92): `1:50`,
`1:100` or `1:200`. It is laid out at that scale as a sheet lays it out, one picture pixel 0.6 pt
on the paper (so 1:100 is about 47 px a metre), and every elevation and section drawn at one
`paper_scale` has the same pixels per metre, whichever side or cut, so a set can be laid side by
side and measured. Pass the same one to each drawing of a set. Under the drawing it carries its
title and a scale bar about 50 mm long on the paper. An elevation's title is the way its side
faces by the plan's stated north, and names the front when the plan's front faces it ("North
(front) elevation 1:100"); with no north stated it names the side of the drawing ("Elevation of
the drawing's north side"). A section is "Section A–A 1:100". The facade answer gives the title
with or without a paper scale. `paper_scale` does not go with `width` or `aspect`, and a drawing
too large for a picture at that scale is refused with the scales at which it fits.

A floor plan (`kind=plan`) takes `paper_scale` too (VEW-105), and `paper`, `A4` to `A0`. At a
paper scale the floor is laid out at the same pixels per metre as the elevations and sections at
that scale, and the technical look draws it with that scale's pen set, never the one its fitted
size would take. Under the drawing it carries its title with the scale ("Ground floor plan 1:100",
"Ground floor plan 1:100 on A3" with a paper), a scale bar, and the north point beside them,
turned to the north the plan states; the corner arrow of a fitted picture is not drawn as well.
With no north stated the band says so instead. With `paper` and no `paper_scale`, the largest of
1:50, 1:100 and 1:200 at which the whole picture fits the paper, either way round inside the
sheet's 10 mm margin, is taken; with both, a picture that does not fit is refused, naming the
scales that fit on that paper or the smallest paper that takes it at that scale. The answer says
the scale, the pixels per metre, the paper and its way round, and the pixels to the inch it
prints at to measure true (120 at `scale` 1). `paper` is for `kind=plan` only; neither goes with
`width`, `aspect` or `floor` `all`. `drawPlan` in the library takes the same `paper_scale` and `paper`.

Left to its own shape (no `width`, `aspect` or `paper_scale`), an elevation or a section is
framed no taller than 1600 px (`drawingReadableSide`), so a tower's drawing stays short enough
that a reader that shrinks large pictures keeps its words readable; the bands under it are as
before.

## A camera you can set, and saved views

Read this when the person asks for a 3D view from somewhere in particular ("the living room from
the south-west, from higher up"), asks to move one ("a bit lower and more from the left"), or
asks to keep one. `grid_view kind=3d` takes the camera (VEW-3):

| Argument | What it sets |
|---|---|
| `room` | The room to point at: the middle of its floor, half way up its storey. On a plan of several floors the room's floor is cut away unless `floor` says otherwise. The middle of the building when left out |
| `from` or `bearing` | Where the camera stands: a side or corner of the drawing (`south-east`, `above`; north is the drawing's top here, as in every argument), or a compass bearing in degrees from the north the plan states, or from the top of the drawing when it states none |
| `tilt` | Degrees the camera looks down; below 0 it looks up. At most 89 |
| `distance` | Metres from the camera to what it is pointed at. Left out, with no `camera` or `view`, the camera stands as far as `fit` needs. Not with `fit` |
| `fit` | What fills the frame (VEW-26): `building` (every floor drawn, up to the floor cut away) or `room` (the room pointed at). The camera is pointed at its middle and stands as far as its bearing, tilt and lens need to see all of it; a building taller than it is wide is taken in a portrait frame (800 × 1200 px, `aspectRatio` 0.666667). `room` when `room` is named, else `building`, when no `camera`, `view` or `distance` is given; with `camera` or `view` it frames that camera again |
| `eye_height` | Metres from the floor of the room pointed at (or the floor cut away, or the ground floor) up to the camera. Alone, with no `room`, `tilt`, `tilt_by` or `distance`, it is an eye-level view from outside: the camera looks level, so upright lines stay upright, and stands back until the building fits (VEW-26). With a tilt and no distance, the camera stands back along its bearing until it is that high; level, or with a distance, the point it looks at moves up or down to meet it |
| `lens` | The focal length in millimetres on a 36 × 24 mm sensor. 28.97 (45° tall, as the app opens) when left out |
| `floor` | The floor cut away: nothing above it is drawn |
| `camera` | A camera record `grid_view` returned, to start from |
| `view` | A view saved with the plan, by name, to start from |
| `turn`, `tilt_by` | From `camera`, `view` or Grid's own framing: walk round what the camera is pointed at, degrees to its left (below 0 to its right), and add degrees to its tilt (below 0 lower) |
| `roof` | `show` or `hide` the roof. Left out, it is shown from a camera outside every room or when a floor states its roof (`Floor.roof`), and hidden with a floor cut away, so a cutaway shows its floor open |

The roof a still draws is the one the GLB and the section have: the roof a floor states (flat,
mono-pitch, gable or hip), and a flat one over every other part with nothing above. The answer
says which: the stated roof by its shape and floor, or that the model is drawn open.

Glass, ceilings and finishes (VEW-78). Glass is drawn see-through and tinted, in the 3D view, the
stills and the preview: every window's, a door's whose type is glazed (`glazed`, or a glass
`material`, set with `grid_change_type`; its leaves are glass) and a wall's whose type is glazed
(a curtain wall, a glass partition). A door with no glazed type is drawn solid, and `kind=eye` says
so when it is a room's only opening to the outside. A room's floor, its wall faces (a feature
wall's face in its own finish, each band over its height) and its ceiling are tinted by their
finishes (`grid_set_finishes`) where a finish's name gives a colour or a material ("Oak boards",
"Grey tile", "Sage paint"); a name with neither keeps the model's colour. A camera standing in a
room (`kind=eye`, or a camera whose `standingIn` is a room) draws its floor whole, not cut away,
with each room's ceiling at the room's height (its lowered zones lower), and a plain sky over
plain ground through the glass. `kind=eye` lists a glazed door with the windows, sill and top
against the eye, and its `sills` give each one's `type`.

Every 3D and eye picture comes back with its camera record in `camera`: the setting (`target`,
`bearing`, `bearingFrom`, `north`, `tilt`, `distance`, `lens`, `cut`), what follows from it on
this plan (`eyeHeight` above `floor`, the `floors` drawn, and `standingIn`, the room the camera
stands in or "outside any room"), and BCF's camera (`position`, `direction`, `up`, `fieldOfView`,
`aspectRatio`). The fields are in [the plan file](plan-file.md#saved-views-and-the-camera-record).
The text says the same in a few lines, and names the views the plan has saved.

"Lower and more from the left" is one call: send the last record back as `camera` with `turn: 20,
tilt_by: -10`, or with its `bearing` and `tilt` changed; both give the same camera. A record sent
back unchanged gives the same record, digit for digit. `grid_save_view` saves a record under a
name the person gives; `grid_view view=<name>` calls it up with the
same record. A name already saved is refused unless `replace` is true. The app's 3D view opens
at a record handed to it (`Canvas3D`'s `camera`), and the stills are taken with the same
settings (`recordCamera`), so the person and the agent see the same picture.

### A picture to show a person: look=presentation

Read this when the person wants a 3D picture to show someone else: a hero shot for a listing or a
brochure, a sales picture of a house. `grid_view kind=3d look=presentation` (VEW-93) draws the same
model through the same camera in a look of its own:

- the walls light, or in the tone their wall type's material names ("Brick", "White render", set
  with `grid_change_type`), as finishes are tinted;
- the roof in a tint of its own; a sky behind the building in place of the page; the plot as a lawn
  and no ground grid;
- a soft shadow on the ground, cast by the core from the still's light (the sun at a moment with
  `sun`, else Grid's own light) by what casts the sun's shadows, laid several times with the light
  turned `shadowSpread` each way, so its edge fades;
- the site as it is stated (`grid_change_site`): the plot, paving (open over a pool inside it, in
  every 3D view), pools and ponds or lakes. Nothing is added that the plan does not hold;
- a roofed outdoor space (a porch, a lanai, a carport) on square posts (`porchPostSize`): its own
  edges are drawn as posts at their ends and no farther apart than `porchPostSpacing`, and a
  straight outside wall it shares with the house (one wall down the side of both) is opened over the
  porch's stretch. A wall of the building carries the roof where it stands; a railing stays. The
  plan is not changed: only the picture stands it on posts.

With no `tilt`, `tilt_by`, `camera` or `view`, it looks `presentationTilt` (15°) down, so the sky
shows; framing is `fit` as always, to the building. The answer says what the look drew and how many
edges stand on posts. `look` is refused for `kind=3d` with any other value, and `presentation` for
any other kind. A camera standing in a room keeps only the colours and the sky through the glass.

### Standing in a room: kind=eye

Read this when the person asks what a room looks like from inside ("stand me in the kitchen
looking at the garden", "from the doorway", "sitting on the sofa"). `grid_view kind=eye` stands
in `room` with the eye `eye_height` above that room's own floor (1.6 m when left out), and takes
(VEW-75):

| Argument | What it sets |
|---|---|
| `at` | Where to stand: a door or opening of the room by id (in its doorway, just inside the room), an item by id (0.5 m in front of it, looking the way it faces) or a corner of the room (`north-east`, `south-east`, `south-west`, `north-west`; north is the drawing's top), tucked in clear of its walls. Not with `stand_at` |
| `stand_at` | A point to stand on, `{ x, y }` in metres, on the room's clear floor |
| `toward` | An opening or item by id, or a compass direction, to look at: by the north the plan states (CNT-58), or with north the top of the drawing when it states none, which the answer says |
| `look_at` | A point to look at, `{ x, y }` in metres. Not with `toward` |
| `lens` | The focal length in millimetres on a 36 × 24 mm sensor: 18 (90° across) when left out |
| `tilt` | Degrees the eye looks down, below 0 up; level when left out. The camera stays at the eye |
| `perspective` | `two-point`: level, looking across a corner of the room at least 25° off square to its walls, so they run away to both sides and upright lines stay upright; with no `toward` it looks at the far corner, with one it turns just enough and says by how much. `one-point`: level and square on the wall it faces. Neither takes a tilt |

Left out, the eye stands on the room's middle line, back from what it looks at, and looks at the
room's first window. In a room under 9 m² with a door it stands in that doorway instead, as a
person would look in, and looks diagonally across to the far corner; standing at a door or a
corner it does the same unless `toward` or `look_at` says otherwise. It never stands inside a
fixture or a piece of furniture taller than 0.3 m: a place Grid picks is moved to the nearest
clear floor and the answer says from what, and a `stand_at` inside one is refused naming it. The
walls of the room stand their full height round the eye, though its floor is drawn as a
cutaway. `from` is for kind=3d; kind=eye refuses it and names `at`.

A room under a void, a void itself, or a room under rooflights is not cut away at all (VEW-124):
the floors over it and the roof are drawn, so an atrium reads its whole height, and `tilt` below
0 looks up it. The room's ceiling is open where the voids over it are and under its rooflights,
and the still is lit from the rooflights over the top of the space. The answer names the voids
the room rises through, how high above its floor the space reaches and the rooflights it is lit
from. A `kind=3d` view named by such a room cuts the building at the top floor of the space, not
at the room's own floor, and draws the floors the space rises through solid.

### One wall of a room from inside: kind=elevation

Read this when the person asks for an interior elevation: a kitchen's or a bathroom's wall drawn
square on ("the kitchen's east wall", "the splashback wall"), not the outside of the building
(that is `kind=facade`). `grid_view kind=elevation` takes `room` (an id or a name) and `wall`:
the way the wall looks out of the room (`north` to `north-west`, by the north the plan states,
else the top of the drawing) or a wall id (VEW-113). The face is the longest side of the room's
inside outline that looks within 45° of that way, with every side on its line; a way between two
walls, or a wall not round the room, is refused with the ways the room's walls look.

The picture is drawn in the technical look unless `look` asks for the working one. It shows the
face from the room's floor to its ceiling (its stated height, else its storey's) and from corner
to corner as seen standing in the room; each door, window and opening in it; each fixture and
piece of furniture standing within `interiorElevationReach` (0.3 m) of it, named; the room's
finish on it and each finish band over its height, named; and dimension chains up its left side
(the floor, each sill and head, each band's edges, the ceiling, then the whole height) and under
it (the corners and each opening's sides, then the whole width), left off with `dimensions`
false. The text and `elevation` give the same: the face's ends on the plan, its width, height
(`heightStated`) and walls, each opening, item and finish with its span across (`u0`, `u1`, from
the face's left end) and up (`bottom`, `top`, from the room's floor), and each chain's figures.
A sloped roof over the room is not followed, and a curved wall's face is not drawn.

## The preview, shared with the person

Read this when the person should see the plan while you talk ("show me", "where is that?"), or
says "this", "here" or "the one I clicked" (VEW-4). Grid's preview is one page with the plan in
2D and 3D. A host that shows MCP Apps shows it beside the chat: `grid_preview` names it as its
app (`_meta.ui.resourceUri`, `ui://grid/preview`), and the server lists it as a resource of type
`text/html;profile=mcp-app` that loads nothing from anywhere else. Anywhere else the person runs
`grid preview` and opens the page it prints in a browser on the same computer
([commands.md](commands.md#the-preview-in-a-browser-grid-preview)). Both pages show the same
thing, and draw again within 2 s of the plan file changing.

The person and the agent meet in one record beside the plan, `<plan>.preview.json`
(`plan.preview.json` beside `plan.json`), which the plan knows nothing of and no export, sheet
or drawing reads. It holds the same camera record as `grid_view`'s ([above](#a-camera-you-can-set-and-saved-views)):

| Field | What it holds | Written by |
|---|---|---|
| `view` | `2d` or `3d` | both |
| `floor` | The floor shown, or null for the lowest (in 3d, the whole building) | both |
| `camera` | In 3d, the camera record the preview looks through, or null for Grid's own view | both |
| `selected` | What the person clicked last: `id`, `kind` (`room`, `wall`, `door`, `window`, `opening`, `fixture`) and `floor`, or null | the page |
| `highlight` | The ids the agent picked out | `grid_preview` |
| `frame` | The room the agent framed, or null | `grid_preview` |
| `note` | The agent's note, at most 120 characters | `grid_preview` |
| `revision`, `changedBy` | One higher on every write, and who wrote it last (`agent` or `person`) | both |

`grid_preview` takes `floor`, `room` (framed, and its floor shown), `view`, `highlight` (ids, an
empty list for none), `camera` (a record `grid_view` returned; the view becomes 3d) and `note`.
It checks each against the plan, writes the record and answers with what the preview now shows,
what the person has selected, and the picture: `grid_view`'s plan with the parts picked out and
cropped to the room, or the model through the preview's camera, as an image with its text. A
host without the page loses nothing. Called with no argument but `plan`, it writes nothing and
answers with what the person selected and what the preview shows, without a picture. Its data:
`floor`, `view`, `room` (the frame), `note`, `highlight`, `selected` (`id`, `kind`, `name`,
`floor`, or null), `camera`, `revision`, `planFile`, `previewFile` and `shown` (false for a read).

On the page a click on the 2D drawing returns the id of the part under it (each part of the
viewer's SVG carries its `data-id`); a click on the 3D picture is turned into a ray through the
camera record and meets the nearest wall, door or window in its wall, or room floor
(`pickInModel`). Either becomes `selected`. In an MCP App the page also tells the host
(`ui/update-model-context`), so the selection reaches the agent's next turn without a call.
Dragging the 3D picture turns the camera and the wheel moves it nearer or further; both are
written as `camera`.

VEW-110: where the page has WebGL it draws the model itself, from the model `grid_preview_sync`
sends it once (`model: true`), so the 3D view answers at once: drag to turn it, the wheel to zoom,
right-drag (or ctrl-drag) to move it across, and **Walk** to stand in it at eye height (1.6 m, as
`grid_describe length=walk` stands) and walk with the arrow keys or W, A, S and D, dragging to
look round. The floor list cuts the model at a floor, showing it and those under it with its roof
left off, as `grid_view`'s `cut` does; **All floors** at its head shows the whole building. A click
on the model selects the part it meets by its plan id, the id the 2D drawing selects by, at once,
with no ray worked out on the server. The camera the person leaves it at is written as `camera` on
release, as before, so `grid_preview` reads where they looked. Without WebGL the page shows the
stills as before.

`grid_preview_sync` is the page's call (`_meta.ui.visibility` `app`). It takes `plan`, `since`
(the revision the page has), `look` (`working` or `dark`), and what the person did: `floor`,
`view`, `select` (an id), `clear`, `pick` (`x` and `y` on the 3D picture, 0 to 1 from its
top-left corner) and `camera`, and the person's marks, `mark` and `unmark` ([below](#marks-the-person-draws-on-the-preview)). It answers `changed`, `revision` (the drawing's key and the
record's revision), `planFile`, `record`, `selected` and `picked`; when the drawing changed,
`floors`, `parts` and `drawing` (2d: `svg` and each part's `box` in the SVG's frame; 3d: its
`camera`) with the picture as a PNG; when only the record changed, `drawing` is null; when
nothing changed, `changed` is false. Where the canvas a PNG needs is not installed, both tools
say so and still move the preview. With `model: true` (VEW-110) a 3d drawing is instead its
`camera`, `eyeHeight` and `model`, and no PNG: the floors lowest first (`id`, `name`, `elevation`
and `shows`, the floors a cut there shows) and the parts, each with `id` (the plan's, or a floor's
for its slab, roof and parapet, or null for the site), `kind`, `floor`, `material` (a place in
`materials`, each a `colour` and an `opacity`), `points` (x, y and z in whole millimetres, Z up,
each floor at its height) and `faces` (three points' places per triangle). Its revision leaves
the camera, the floor and the look out, so turning the model draws nothing again, and the answer
carries the record's `camera` at the top.

### Hosting the preview page yourself

Read this when you build a host, or an app that is not one, and want Grid's preview in it without
reading the MCP Apps standard. The page is the resource `ui://grid/preview`
(`resources/read`; its `text` is the whole page, which loads nothing). Put it in an `iframe`
(`srcdoc`) and answer what it posts to its parent, each a JSON-RPC 2.0 message:

| The page sends | What it is | Answer |
|---|---|---|
| `ui/initialize` | Its first request, with `protocolVersion` and `appInfo` | `{ protocolVersion, hostInfo, hostCapabilities: {}, hostContext: { theme: 'light' or 'dark' } }` |
| `ui/notifications/initialized` | It is ready | nothing |
| `ui/notifications/size-changed` | The `width` and `height` it would like | nothing; size the frame if you can |
| `tools/call` | `grid_preview_sync` and its arguments, every 1.5 s and on each thing the person does | the tool server's `result` for the same call, as it is |
| `ui/update-model-context` | What the person selected, in a sentence (`content`) and as data (`structuredContent`: `selected`, `selection`) | `{}`; give the sentence to the agent's next turn |

It reads from its parent `ui/notifications/tool-input` (`arguments.plan`, the plan to show),
`ui/notifications/tool-result`, `ui/notifications/host-context-changed` (`theme`),
`ui/resource-teardown` (it stops, and answers `{}`) and `ping` (it answers `{}`). A message from
anything but its parent window is not read. A bridge to any MCP client is a few lines:

```js
const frame = document.querySelector('iframe')
frame.srcdoc = (await client.readResource({ uri: 'ui://grid/preview' })).contents[0].text
window.addEventListener('message', async (event) => {
  if (event.source !== frame.contentWindow) return
  const { id, method, params } = event.data ?? {}
  const answer = (result) => frame.contentWindow.postMessage({ jsonrpc: '2.0', id, result }, '*')
  if (method === 'ui/initialize') answer({ protocolVersion: params.protocolVersion, hostInfo: { name: 'my-host', version: '1' }, hostCapabilities: {}, hostContext: { theme: 'light' } })
  else if (method === 'tools/call') answer(await client.callTool(params))
  else if (method === 'ui/update-model-context') { remember(params.content[0].text); answer({}) }
  else if (method === 'ping') answer({})
})
// Once it has started, name the plan it shows.
frame.contentWindow.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: { plan: 'plan.json' } } }, '*')
```

`client` is your MCP client connected to `grid mcp`, and `remember` whatever passes a line to the
agent. With no host at all, `grid preview` serves the same page on 127.0.0.1, and the library's
`planViewer` writes a page that needs no server ([from-code.md](from-code.md#grids-viewer-in-your-own-page)).

Which hosts show an MCP App from a local tool server is not settled here: Grid follows the
MCP Apps standard of 2026-01-26 and has been tried against a stand-in host, not a real one.

### Marks the person draws on the preview

Read this when the person says "what I marked", "this corner" or "here" after drawing on the
preview, or `grid_preview` says marks are waiting (CMD-133). Some wishes are about a place, not a
part ("open this corner up"), so the page has pens beside the 2D/3D buttons: Area (drag round
it), Line and Arrow (drag from one end to the other; the arrow points at the end) and Note (type
its words, then click where it goes). Words typed in the box beside the pens go with any mark.
The pens draw on the 2D drawing only. Each mark is drawn over the plan with its id and words,
and listed under the drawing, where the person can take it out again.

A mark is never part of the plan: it is kept beside it in `<plan>.marks.json`
(`plan.marks.json` beside `plan.json`), which no export, sheet, drawing or check reads, so you
stay the plan's only writer. Each mark holds its `id` (`m1`, `m2`, ..., never given again), its
`shape` (`area`, `line`, `arrow` or `note`), its `floor`, its `points` in plan metres with y up
(an area's outline, a line's or an arrow's run with the head last, a note's one point), the
person's `text`, `at` (when it was drawn), and what it touches, worked out when it was drawn:
`room` (the room holding the note, the arrow's head, or the middle of the line or area; else the
first it touches), `rooms` (every room it covers or crosses), `parts` (walls, doors, windows,
openings, items and site things it covers, or comes within `markReach`, 0.3 m, of; nearest
first, at most 60, with `more` for the rest) and `answer`, yours.

`grid_marks` with no argument but `plan` lists every mark in a line: its shape, floor, where it
lies, its room, its words, what else it touches (a part the plan no longer has is said to be
gone) and your answer. `mark` alone reads one. Act on a mark with the tools that change the
plan, then answer it, `mark` and `answer` (one short sentence of your own, which the page shows
under the mark), and clear it, `clear` with its id or `["all"]`, which takes it off the page. Its
data: `marks` (each as in the file), `waiting`, `answered`, `cleared`, `revision`, `planFile`
and `marksFile`. `grid_preview` read with no argument but `plan` ends with a line saying how
many marks are waiting, and in an MCP App the page tells the host when a mark is drawn.

The page draws a mark through `grid_preview_sync`'s `mark` (`shape`, `points`, `text`) on the
floor it shows, and takes one out with `unmark` (its id); every answer carries `marks`, those on
the floor shown, and its `revision` takes the marks file's, so an answer or a clear reaches the
page within a read.

### A drag that asks for a change

Read this when `grid_marks` lists a mark with `ask` (CMD-134). Dragging is how a person steers by
hand, but a drag is rough and the page is not a second writer on the plan, so the page's Move pen
turns it into a request. The person drags a wall, a door, a window, an opening, or a room by one
of its sides; a ghost of the part follows the pointer, and letting go keeps an arrow mark from
where the drag began to where it ended, carrying `ask`. The plan is not changed.

`ask` says what the drag asks for, the way the part can move: `part` (the wall or opening, or the
room whose side it is), `kind` (`wall`, `room side`, `door`, `window` or `opening`), `wall` (the
wall that moves, or the one the door or window lies on), `way` (one of the eight compass words
rooms text uses, north the top of the drawing), `about` (the drag along that way rounded to
`askStep`, 0.1 m), `dragged` (as measured), `grows` (the room that grows, when one does), `onto`
(another wall a door or window was dropped on) and `call`, the tool and arguments that would make
it: `grid_move_room_side` for a wall or a room's side, `grid_change_opening` with `from: "start"`
and the new `distance` for a door or window along its wall, and none when it was dropped on
another wall, which is yours to place. In words: `m4: a request to move wall "spine" about 0.4 m
east (dragged 0.42 m). Room "living" grows. The call that makes it: grid_move_room_side with room
"living", side "spine", by 0.4.`

Make it with that tool, so its checks run; a refusal is the answer ("Not moved: the bedroom door
would leave its wall; 0.25 m is the most that fits"). Then answer the mark with what changed or
why it did not, and clear it. A drag the way the part cannot move (a door dragged across its
wall), one that rounds to nothing, a curved wall, and any other part are refused by the page's
call, and nothing is kept. The page sends `grid_preview_sync`'s `ask`: `part`, `from` and `to`
in plan metres, and `text`.

## Measuring from faces, and a room's height

`grid_measure` measures as a person with a tape does, so an agent does no arithmetic of its own.
`what=between` gives the clear distance from one wall, door, window, opening or room to another,
or to a point given as `x` and `y` (the plan names no points): a wall by its faces, an opening
by the edges of its hole in the wall, a room by its inside outline. A door's distance from the
inside corner is the distance between the door and the wall at that corner: in a house whose
entrance sits 1.00 m along the south wall's centre line, with a west wall 0.30 m thick, the
answer is 0.85 m, not 1.00 m. When the straight line between the nearest points runs through another solid wall (not the things' own, a dividing line, or a wall where it passes a door or opening), the answer says "overall, through wall …" instead of "clear", and `through` lists the walls in order and `clear` is false. Two things on different floors are refused. `what=wall` gives a
wall's length on its centre line and the length of its face in each room beside it; under a roof
its floor states (LVL-20), also its height along its length: `top`, the points where its top turns
(metres along it from its start, and its height there), `low`, `high`, and `cut`, `roof` when the
roof cuts it or `raised` when, an outside wall, it rises to the roof past the height it states.

`what=room` lists a room's sides going round as a person names them (CMD-49). A curve, which the
outline follows by short straight pieces, is one side: the way its middle faces, its radius on
the inside face and its length along the curve (`S a curved side, radius 17.70 m, 55.61 m long`),
split only where the wall under it changes; a round room on one wall is `a curved side all the
way round`. Each side's `curve` in the data gives its `centre`, `radius` and `sweep` (degrees,
counter-clockwise positive), `null` for a straight side, and the perimeter is measured along the
curves. The room's size is by its shape when across and up the drawing do not say it: `round,
35.40 m across`, a curved band by its length along its middle and its width, a rectangle turned
on the drawing by its own sides and its turn (`5.00 m × 3.00 m, turned 7° on the drawing`), and
any other four-sided room by its four sides; `form` in the data says which. Pieces are one curve
when at least three of them, each turning no more than 10 degrees from the last and 5 degrees in
all, have their corners within 1 cm of one circle, so a curve drawn as many short walls reads the
same.

A room may state its height, floor to ceiling, in metres:

```json
{ "id": "loft", "name": "Loft room", "boundary": ["l1", "l2", "l3", "l4"], "height": 2.3 }
```

`what=room` gives the height and where it comes from, by this rule:

1. A height the room states wins, whatever its walls stand; the answer gives their heights beside it.
2. Otherwise, when the solid walls round the room all stand one height, the room is that high.
3. When they differ, the room is as high as the lowest of them, because a level ceiling rests on
   every wall round it. The answer names the lowest walls and the highest height.
4. Dividing lines stand no height and are left out. With no solid wall round it, the height is
   not known.

A wall that states no height gets 2.7 m, which cannot be told from a stated 2.7 m. The plan
comparison in `@ongrid/floorplan` (`diffPlans`) reports a room height stated, changed or taken out.

`what=route` takes `from` for the room it starts in (as `room`), and `what=narrow` takes `width`
(as `under`). `what=corridors` (CMD-113), or `what=narrow` with `use=corridor`, lists each corridor's
narrowest width against `under`, else the brief's `corridor_width`, in one short answer.

## A route's length, and a walk-through

`grid_measure what=route` (VEW-9) gives the rooms passed through in order (`rooms`), every door,
opening or open side on the way (`steps`) and how far it is walked (`length`, with each room's
share in `legs`). It is walked from the middle of the room it starts in (the centre of the
widest circle the room holds) to the middle of each doorway on the room's face, straight through
the hole to the middle of its other face, and on to the middle of the room it ends in, or to the
outside face of the door out with `to=outside`. Inside a room the line is the shortest that keeps
to its floor, round inside corners and holes. In the lab's two-bed flat, Bedroom 1 to the Hall
is 2.19 m in the bedroom, 0.10 m through the wall and 2.05 m in the Hall: 4.34 m. The answer
has the same fields with or without `width` (ARE-45): the length, the legs and the narrowest
door or opening, and whether a body or trolley gets through (`through`, `way`, `shortest`,
`narrower`, `figure`). Without `width` Grid's own indicator, 0.9 m, is used and `figure.from` is
`grid`. The way the body or trolley gets through by carries its `length` too. A way up or down
stairs is not measured for a body: `through` is null.

ARE-30: a route to a room whose use is `stair` or `lift` ends at the doorway into it, not at its
middle, so identical stairs measure alike (`end=middle` walks to the middle). `start` is `middle`
(the default), `door` or `farthest corner`, or `x` and `y` give a point on the first room's floor.
The answer's `startPoint` and `endPoint` give both points in coordinates, each with its kind `at`.

ARE-81: a route from a point needs no room: with `x` and `y` alone Grid finds the room the point
stands in, on `floor` when rooms on more than one floor are under it, and walks from there, on
one floor or across floors. `start=farthest point` starts from the point of the room's outline
(its corners, and along its sides every `farthestPointStep`) whose walk by its nearest way is the
longest: to `outside`, every way out is weighed from each point, so it is not the corner farthest
from the door the middle happens to take, which `farthest corner` still is. With no room, every
room of `floor` (or of the only floor) is measured, outdoor spaces, zones and the room the route
ends in left out: the answer's `farthest` lists each room's `point` and `length`, longest first,
`unreached` the rooms no walk is measured from, and the route given is the floor's farthest.
`startPoint.at` is then `farthest point`.

ARE-98: many routes in one call, a table. `from_rooms` (room ids) or `from_use` (every room of
a use, on `floor` when given) are the starts, or one room (`room`, `from`); `to_rooms`, `to_use`
or `to` (a room id or `outside`) the targets. Every start is walked to every target, or with
`nearest` to its nearest one only; to `outside` it is always the nearest way out. Each row is the
route a single call gives for its two rooms, walked from the middle of the first room: `from`,
`to`, `length`, `narrowest` (`via`, `width`), `via` (each door, opening, stair or lift, with its
`type`), `floors` and `points`, the walk's points on the drawing in order (the single route's
answer carries `points` too). Rows run longest first; `unreached` lists the starts no way reaches
a target from. `at_most` is the person's own longest walk: each row's `withinYours` says whether
it is within it, and the text says "your figure"; it checks no rule. `format=csv` gives the table
as CSV (`from id, from, to id, to, length, narrowest, narrowest width, via, floors, your figure`).
`picture` returns the floor (`floor`, else the first start's) drawn with each route as an arrow
from its start and its length at its middle, drawn as the plan's own routes are, on a copy of the
plan that is never written; a route that leaves that floor is listed and not drawn. `width` is set
against each route's narrowest door or opening only. One table walks at most `routeTableMost`
routes. `x`, `y`, `start` and `end` are for one route and are refused beside a table.

ARE-107: `avoid` keeps the way out of rooms: each entry a room id (a zone's id keeps out of its
room as a whole), a use (`treatment`, every room of it) or a group written `name=value`
(`zone=clinical`, a room type, a tenure or a fact the rooms carry, read as `grid_find` reads it).
`keep_to` takes the same entries and keeps the way to the rooms they name. The rooms the route
starts and ends in are never kept out of: one named by id in `avoid` is refused, and one a use or
group holds is listed in `keptOut.notKept`. The answer is the route's own, kept out (the way for a
body too), with `keptOut`: the entries asked, the `rooms` kept out of and the `plain` way, the one
taken without keeping out, with its `rooms`, `length` and the kept-out rooms it `passed`. When no
way is left, the answer says which rooms the plain way passed through. `compare` measures other
routes beside the one asked, each `from>to` by its plain way, and `shared` lists every route
(`routes`, with `found`, `rooms` and `length`) and each room two or more of them pass with the
routes that pass it, numbered from 1, the route asked first.

ARE-132: a route across the site. With `to` one of the site's things (by id or its own label: a
pool, a courtyard, a clubhouse drawn as a thing of its own), a building (by id or name), a room in
another building or a door out, or with `room` (or `from`) a building or a door out, the route is
walked out of the building, across the site and in again. Inside it is the route to outside, each
way out on the ground weighed, to the outside face of its door; across the site along the centre
lines of the paths, roads, streets, lanes and steps drawn by a line with a width, joined where they
cross or one ends on another within half the wider one's width, straight from the door to the
nearest of them and from the nearest of them to the edge of the place (or straight across the
ground when the site has none, or when that is no longer); a room at the end is walked into from its
nearest door out. Two rooms of one building that no way joins inside go out across the site too,
when the site has a way to walk along, and the answer says so. The answer has `across: "site"`,
`length` (the whole walk), `seconds` at `speed` (the call's `speed` in m/s, else Grid's own
`walkingSpeed`, said so, `speedFrom` `asked` or `grid`), `leave` and `arrive` (the `door`, the
`room`, the `building`, the `rooms` walked inside and their `length`; `arrive` is `{ thing }` for a
site thing) and `site` (`length`, `offWays` walked off the paths, the `ways` in order, `straight`
and the `points` walked). Lengths are on plan, the climb of a ramp or steps left out; fences,
hedges and walls are not looked at off the paths. A building and a room in it, `x`, `y`, `via`,
`floor`, `width` and `start=farthest point` are refused; `speed` on any other call is refused.

With `to=outside` the way out is the way-out check's (ARE-18): it goes up or down the stairs the
check reads (a stair the plan states, or stair rooms one over the other; never a lift) and out
only through a door on a floor that does not stand above the ground, so a balcony door upstairs
is no way out. Each room on it carries its floor in `floors`, a stair is a step of `type`
`stair`, and `onStairs` is how far the stairs are walked: a stated stair along its walking line
on plan, from its foot to its head; a stair room from its middle to the middle of the one over
it. The climb is never in the length. With `width` the way keeps to its floor. A length is null
only when it cannot be walked, and `gap` says where and why: the room and `no outline` (it
cannot be drawn), `doorway` (the doorway `via` is not found on its side) or `no line` (no line
keeps to its floor). A door in a curved wall is walked from either side of the curve.
ARE-63: from a floor whose way out the check does not follow, because no stair joins it to the
ground floor (its `no_stairs` note), the answer says so, found or not, and carries the note as
`notChecked` (`reason`, `floor`): a basement car park left by a ramp for cars is such a floor.
ARE-70: when no way out is reached, a door or open side onto the building's common parts (in a
`separating` wall, or one with `beyond: "common"`) is the way out, as the check reads a flat's front
door onto its landing: the last step goes `into` `common parts`, the answer carries
`onto: "common parts"` and says that the way on from there is not followed, and a body or trolley
is set against the way to that door. When none is found and a door leads outside from a floor
above the ground, the answer names the door, its height and its wall, and says how to mark it as
the front door onto the common landing.

For travel distance (walking distance) to the nearest exit on an escape or evacuation route,
call `grid_measure` with `{"what":"route","room":"bed1","to":"outside"}`, using the id of the
room where the route starts. Read `answer.exit` for the chosen exit and `answer.length` for the
walked distance.

With `to=outside` (ARE-21) the route is walked to every way out on the floor, each by the way
with the fewest rooms to its door, and the shortest by walked length is the answer. It names the
way out it took (`exit`) and lists the others, nearest first, with their lengths (`otherExits`:
`via`, `type`, `rooms`, `length`, null when not measurable). Equal lengths go to the fewer rooms,
then to the smaller id.

ARE-78: a route between two rooms on different floors (a platform's end to the concourse, a
bedroom upstairs to the kitchen) goes up and down the same stairs the way out reads: a stair the
plan states, walked along its walking line, or stair rooms one over the other, from the middle of
each. Each stair off the floor it starts on is tried and the shortest walk is the answer; the
others are listed with their lengths (`otherWays`: `via`, the stair or lift it leaves by, `type`,
`rooms`, `length`, null when not measurable). When no stair joins the floors, lift rooms one over
the other do: the step's `type` is `lift`, walked from the middle of one lift room to the middle of
the one over it, the ride left out, and the answer says so. A lift is never part of a way out.
A route between two rooms of one floor keeps to that floor, and a body or trolley is not set
against a way up or down (`through` is null).

### A route on the free floor

ARE-99: `grid_measure what=route walk="free floor"` walks one floor on the floor that is free,
for a robot's path, an evacuation line round the racks or a walk across an open-plan hall. The
default route (`walk` left out, or `rooms`) is unchanged.

- Ends: `from` (or `room`) a room, a door or an opening, or the point `x`, `y`; `to` a room, a
  door or an opening, `outside`, or the point `to_x`, `to_y`. A room's end is the middle of the
  widest circle its floor holds clear of its fixtures; a door's is the middle of its hole.
- In the way: the fixtures that take floor (racks, counters, beds), the columns, and every wall
  standing in a room without being one of its sides, cut round its own openings. A wall across a
  room is crossed only by its doorways. Each is kept half the body's width clear of (`width`,
  else Grid's own `passableWidth`, 0.4 m); a doorway narrower than the body is not used. Rooms
  joined by an open side are one floor, crossed anywhere along the side.
- The shortest line: one search over every corner a line can turn at and every doorway's middle,
  so `to=outside` takes the nearest way out by the walk, however many rooms it passes, and lists
  the others with their own shortest walks (`others`).
- `step_limit` (metres): a doorway whose sill or change of floor level is higher is not used.
  Every doorway left out is in `unused` with why (`step`, `narrow`, `blocked`).
- The answer: `length`, `path` (the line walked, every corner), `legs` (each room's share),
  `through` (through the walls), `doorways` in order, `steps` (`kind` sill or level, `at`,
  `height`, `up`), `around` (what it turned round), `exit` and `others` to outside, `clearance`.
  A walk that cannot be made answers `found: false` with `why`.
- It keeps to one floor; a route that needs a stair is answered by the default route.

`along_walls` (metres) with a `room` and no `to` walks the room round its walls at that offset,
kept as far from its fixtures and columns: `loops`, each with its corners (`path`) and `length`,
longest first; a room narrower than twice the offset somewhere is walked in pieces.

`grid_measure what=graph` (with `floor`, one floor) gives every room (`rooms`: `id`, `name`,
`use`, `floor`, `middle`), every door, doorless opening and open side between two rooms or to the
outside (`doorways`: `via`, `type`, `floor`, `rooms`, `width`, `sill`, `step`, `blockedBy`) and
every stair and lift between floors (`joins`) in one call, as the way-out check reads them.

`grid_view kind=plan route=[from, to]` draws that free-floor walk on its floor as a route line
with an arrow at its end, and picks out the doorways it passes.

`grid_describe length=walk` is the long form of the description: the plan walked room by room.
Each floor starts at its way in: the front door the plan names, else the widest door from outside
into a corridor, else the widest door from outside; a floor with no door from outside starts in
its stair room. ARE-63: what no door in reaches is walked next from an open side onto the
outside (a carport, the bays past a car park's open ramp), then from each room a stair reaches
from another floor, so only a room the check finds cut off is left not reached. The walk takes the ways on from each room from left to right as you stand in its
doorway, goes as deep as it can and comes back, so a room off a room comes straight after it. In
each room you stand in the doorway you came in by, at its middle, facing in square to the wall,
and what is in the room is said by the wall it is on: ahead (from left to right, each so far to
your left or right), on your left and on your right (each so far ahead), and in the wall you
stand in. A fixture is on the wall nearest its middle; one that stands more than 0.3 m clear of
every wall, an island or a table, is said where it stands (`inRoom`; `F` for an agent): how far
ahead its near side is and whether it is across your way or to one side. Where a floor's walk
starts with no doorway you stand in the room's middle facing square to its own sides (ARE-63:
the way its straight sides run for the most length, even with one wall curved), and the room is
said by its whole depth. Every way the way-out check reads is a way on, an open side as
much as a door, round a well in the floor too (ARE-18). Each wall comes with how far it is,
straight out from where you stand. A plan whose y runs down the page is the building mirrored,
and left and right are read the right way round. A floor laid out like an earlier one is said
once; `floor` walks one floor. A room no way reaches is listed as not reached.

With `pictures=true` the answer carries a picture from each doorway, at eye height (1.6 m), a
step into the room, looking ahead: VEW-3's eye camera, in the walk's order, at most 12 an answer.
`pictures` in the data lists each one's room, floor, eye height and heading. `grid_describe`
with `length` `walk` and `pictures` (a folder) writes them all into a folder that must be there, as
`walk-01.png`, `walk-02.png` and on. The walk checks nothing and says so.

`grid_describe length=front` (MSG-49) says the home from its front door, for a person who knows
it that way and reads no drawing: each room in the walk's order, at the front or the back, on
the left or the right as you stand at the front door facing in, with its width from left to
right, its depth from front to back, how you reach it and what is in each of its walls. No
compass point and no coordinate is said. With no front named, the door the walk comes in by is
taken as the front door and the answer says so. It is in a person's words whatever `for` says.

## What a change did

Call `grid_mark_start` before an edit and `grid_diff` after every save. `grid_mark_start` copies
the plan as it is into `plan.markers.json` beside it (or under `.git/grid/` in a git repository,
[git](git.md)), under `name` (`start` unless named), with
`who` and `note` when given; a plan keeps the latest 20 markers, a new one past that rolling the
oldest off, and `remove: true` takes one off. `grid_diff` takes no plans to compare:
it reads the plan and the earlier version itself, the marker `since` names, or with
`since: "git"` the version last committed in the project's own `.git` folder, read from git's
files without running git. With neither, it uses the marker `start` when there is one, else git.
The first change Grid makes to a plan that exists keeps the plan as it was as the marker `start`, unless
a marker of that name is there or the plan already keeps 20 markers (CMD-83): a marker you set is
never replaced, and it says it was kept by Grid, and by whom. `since: "first"` is the plan before
the first change in the change log, `previous` another word for `last`; when there is nothing to
compare with yet, the refusal says what can be done now.
With `since: "phase"`, a plan with existing, demolished and new parts is compared with itself,
before its work against after it (CNT-10).

A marker keeps the brief beside the plan too (CMD-57), as it is when the marker is set, and the
answer's `brief` says whether there was one. `grid_diff` since such a marker says how the brief
changed, after the issues: each wish weakened (asking for less), removed, changed, tightened or
added, by its place, with its fields before and after, in `brief.changes` of the data
([the kinds](brief.md#what-a-write-replaced-and-the-brief-kept-with-a-marker)). Since a version
that is not a marker, or a marker set before markers kept the brief, `brief.compared` is false
and the answer says why. `grid_restore` puts back the plan alone.

Every change also keeps the plan it replaced, with no marker set: each tool that changes the plan
adds a line to the plan's change log, `plan.history.jsonl`, and keeps the plan before it in
`plan.checkpoints/` (CMD-44), both beside the plan, or under `.git/grid/` in a git repository. Every such tool takes `who`, your name as an agent or a person's
initials, kept in the entry. So `since` also takes `last`, a revision, a date or date and time,
`git~1` or a commit ([the names](commands.md#the-change-log-and-the-versions-it-keeps-cmd-44)),
and `to` compares two earlier versions. `show: "facts"` lists every field that changed, facts and
room numbers included, and `show: "history"` the log's entries since then: who changed what,
when, with which tool. `grid_undo` takes the last change back, and again the one before;
`grid_restore` puts back any of those versions. Both write the plan back exactly as it was and
log it, so each can be taken back in turn, and both are refused with nothing written when the
plan is not at the revision the log last wrote, because it changed by hand or in another program:
`grid_diff since=<that revision>` says what changed, and `grid_restore` with `force: true` puts a
version back all the same, keeping the plan as it was as a checkpoint first.

It pairs the two versions by what stands where before it trusts an id, as
[`grid diff`](commands.md#what-a-change-did-grid-diff-and-the-markers) says, and answers issues
first, then a verdict room by room, then the changes one line each. `show` chooses how much:
`summary`, `changes`, `issues` or `all` (the default). Pass `rooms`, the rooms you meant to edit,
and every change outside them is named. Pass `floor` to narrow the rooms, changes and openings to
that floor, as `grid diff --floor` does; the data says it in `floor` and the change lines left
out in `otherFloors`, and a floor the plan does not have is refused (CMD-32). A plan that is the earlier one mirrored or turned a
quarter or half round is said to be so first, in `turn` and in the line after "Compared with"
(`The plan is mirrored left to right (east and west swap), and every room keeps its size.`), and
compared from there, so a flipped flat is not every wall moved. Unless `picture: false`, and when something changed or
the plan is mirrored or turned, it returns one picture of a floor: removed in red, added in green, what changed in amber (a wall or
opening at its new place with its old place outlined, a room with its old and new area), the
rest pale. CMD-61: the picture can be sent on as it is. Under the drawing it has a title (the
plan's name, the floor, the version compared with and when: `Flat 4, Harbour Row, Ground floor:
compared with marker start of 2026-11-26 10:00 UTC`), the mirror or turn said in amber, a scale
bar, and `North not stated` when the plan states no north (the north arrow is drawn when it
does), then the key, then the changes and the issues listed by the numbers the answer gives
them. Each change's number is drawn in a dark disc at the parts it is about, each issue's as `!1`
in a red box. A room only renamed is captioned from its old name to its new one (`Bedroom 2 to
Study: 7.20 m²`), a room whose size did not change says it once (`Hall: 5.33 m², size kept`), a
room added is labelled (`Bathroom: added, 4.80 m²`) and a room that moved as it was gets an arrow
from where it stood with the distance. The answer's change lines are in English; their arrow is
written `to` on the picture. A plan written rooms first in both versions is compared by its
rooms and openings: widening the living room of the two-bedroom flat by 30 cm reads as two
lines, the living room's new size and the four rooms beside it moved 0.30 m as they were, and the
kitchen door stayed where it was. The doors and windows that moved with their wall or room are
in `movedWith` (`opening`, `with`: `wall` or `room`, `by`: east and north in metres, `text`) and
the text, never among those that stayed: after a side of a room is moved 0.5 m east, its
windows on that side moved with their wall, 0.50 m east.

A room in both versions says everything that happened to it in one line, by its name (WRT-32):
renamed and moved, `"Bedroom 1" renamed "Study"; moved 0.30 m east on the drawing`; its id
changed, `"Bedroom 1" (id "bed1" → "study") ...`, with up to three such rooms named in the
verdict; and two rooms knocked into one, `"Living room" merged with "Kitchen", wall
"living-north" taken out between them; ...`, one change line, never a room lost. Each room's data
gives `moved` and `by` (east and north in metres), `idBefore`, `mergedWith`, `wallsTakenOut` and,
on the room that went, `mergedInto`. `grid_compare` says a room of the same name and size that
stands somewhere else moved (`"Spine" moved 1.00 m east on the drawing, as it was`), in its
verdict, its text and `roomsMoved`, and never counts it among the rooms that keep their name and
size.

The verdict every change answers with, and `grid_compare`, pair openings the same way: by place,
then at their place along a wall that moved, then by id (WRT-29). A door or window under its id
in another place is never "where it was": the verdict says it moved and how far, `door "front"
moved 2.88 m along its wall` when its wall stands where it stood, `window "w4" moved 0.60 m with
its wall` when its wall moved, and counts more (`3 windows moved 0.30 m along their walls`).
`grid_compare` lists each under "Openings changed", and its data gives `moved`, in metres, on
each entry of `openingsChanged`. When one opening changes its swing in an edit, the verdict
names the opening and the side it opens into. A rooms-text rewrite measures the resulting plan
with the columns and other parts that stay in the file.

## Use indicators: will it fit, can you turn, is the window blocked

Read this when the person asks whether a wheelchair can turn in a room, whether a trolley gets
along the hall, how much room there is beside a bath, or whether a fixture stands in front of a
window. `grid_measure` answers with use indicators (CNT-13): each line starts "Indicator,", says
what it measured, the width it set that against and whose width it is: the person's own, given
as an argument, or one of Grid's own indicators from the
[tolerance table](tolerances.md) (`useDoorwayClear` 0.8 m, `usePassageWidth` 0.9 m,
`useTurningCircle` 1.5 m, `useClearSpace` 0.6 m). Grid's own figures are indicators, never a
rule from any code, and the answer says so. Every measure keeps clear of the fixtures and the
furniture the plan holds (`items`, a rug aside) and of its columns, and its rule names them,
counted by kind (CMD-96); radiators and the swing of a leaf are not in the plan. It says the plan
holds no furniture only when it holds none. On `what=route`, the walked length and each room's
widest circle are the empty room's, and the route's rule says so beside the way for a body.

| Ask | Call | Indicator (`code` in the data) |
|---|---|---|
| Can a wheelchair turn in the bathroom? | `what=use`, `room`, `diameter` (or Grid's own) | `use/turning-space`: the widest circle the free floor holds, and where |
| What clear width does each doorway leave? | `what=use`, `room`, `width` | `use/doorway-clear-width`: the widest stretch of the hole no fixture stands in front of (within `useApproachDepth`, 0.3 m), less `useOpenLeaf` (0.05 m) for each open leaf and stop of a door that swings or folds, leaf by leaf (ARE-27) |
| Is the way through the room wide enough? | `what=use`, `room`, `width` | `use/passage-width`: the widest body that gets from one doorway to another, or from its one doorway to its widest point, and what stands either side of its narrowest point |
| Is there room beside the bath? | `what=use`, `room`, `clearance` | `use/space-by-fixture`: the clear floor straight out from the front and each side of every fixture to the nearest wall face, doorway or fixture. Fixtures standing flush end to end are one run: a joined side is named, not measured, so only the run's ends are; a kitchen run or a shower has no sides; a front another fixture stops is said as an aisle to it |
| Does anything block the window? | `what=use`, `room` | `use/window-blocked`: how much of a window's width a fixture higher than its sill stands in front of |
| Does a 0.7 m wheelchair get from the bedroom to the front door? | `what=route`, `room`, `to`, `width` | `use/passage-width` along the way: each doorway's clear width and the way through each room; when the way with the fewest rooms is too narrow, what stops it and another way that is wide enough, if one is |
| Does that way meet a stair, or a refuge? | `what=route`, `room`, `to`, `width` | `meets` (CMD-102): a way that ends in a stair room or runs through one says a body this wide is followed on its floor only, so it does not go up or down the stair; a refuge mark (`grid_place_item` kind `refuge`) standing in a room on the way, a stair's landing or any room, ends the route there. `null` when the way meets neither |

The way through a room is measured on a grid of points `useRaster` (2 cm) apart, so a width is
found to within a few centimetres; where the way starts or ends it may start anywhere in the
room. A room bigger than `useRasterCells` points is measured on a coarser grid. `grid_check`
names a door whose leaf swings into a fixture (`opening/door-hits-item`, with the fixture's
label, kind and id), and a fixture standing in front of a doorway (`item/blocks-doorway`) or in
front of a window and higher than its sill (`item/blocks-window`), each with what it measured.

A zone (CNT-8) is part of its room, and the room is the place: `what=use` on a zone, and
`what=route` from or to one, measures its room as a whole, says so on its first line, and names
the zone asked for in the data (`zone`, `fromZone`, `toZone`).

### Activity zones in front of fixtures, per kind

`grid_measure what=activity` (ARE-73) answers "is there a 400 mm zone either side of the WC's
centre line, 700 mm deep?" and "which fixtures in this block lack their clear floor?". Each
fixture gets a zone: a box on its centre line from its front out, as deep as its front figure and
as wide as its width figure, the width shared either side of the centre line.

- Figures: `per_kind` by kind, `{"toilet": {"front": 0.7, "width": 0.8}, "basin": 0.6}` (a number
  alone is the depth); `clearance` and `width` for every kind `per_kind` leaves out; else the
  item's own `clearance` (stated, or from its library entry), else the first library entry of its
  kind, else `useClearSpace`. Unstated, the width is the fixture's own. The kinds are the kinds
  registry's, so a kind added to it is taken with no change; a kind `per_kind` names gets a zone
  whatever it is, and furniture, points and rugs get none otherwise. Each zone says whose figure it is.
- Measured: the clear depth straight out across the part of the width that is clear, and the
  clear width to each side of the centre line, square to it within the zone's depth, to the
  room's outline (wall faces and doorway lines), its holes and the other fixtures; each side and
  the front by compass, from the plan's north (the top of the drawing when it states none, and the
  answer says so). An exact fit reads as at least its figure. Also named: the fixtures standing in
  it (`itemOverlap`), the doors whose swing reaches into it (`swingContact`; a door that states no
  swing is counted as left out) and the other zones it overlaps.
- Units side by side with one front, of kinds that keep no floor at their sides (`sides: false`
  in the registry, such as a kitchen run or a shower), are one run with one zone as wide as the
  run, so a unit does not read as 0 mm to its neighbour. WCs side by side keep a zone each.
- `room` is optional: without it, every room. Only the zones short of their figure, with
  something in them or overlapping are listed; the rest are counted, and `all: true` lists them.
- The answer closes with one sentence on what it took off each zone and what it left out. Its
  data lists each zone's `items`, `room`, `figure`, `measured`, `ways`, `short`, `standing`,
  `doors` and `overlaps`.

### The clear floor round every bed

`grid_measure what=beds` (CNT-66) answers "how much floor is there at each side and at the foot of
every bed in the ICU?" in one call: every side of every bed (its head, its own left and right, and
its foot), bay by bay (the room it stands in, or the zone of it its middle is in), on every floor.

- Measured: square out from each side over its whole length, exactly, to the nearest face of its
  room's outline (a wall's face, or the room's edge where no wall stands, its holes too), a
  column or another item standing on the floor; items hung above the cut (a pendant), rugs and
  points bound nothing, and a zone is measured as part of its room. Each side says what bounds it
  and the way it faces by the plan's north. A side bounded by another bed is measured to that bed:
  the gap is for both, and the line names it.
- Set against: the person's own `bed_side_clear` (left and right) and `bed_foot_clear` from the
  brief, for the rooms, uses, fact or ways they name, else the clear floor the bed keeps there
  (`clearSides`, `clearance`: stated on it, or from its library entry, where the clinical entries'
  are Grid's own figures), else nothing. The head is set against a figure only when the bed keeps
  one behind it.
- `room` gives one bay or room only. The data lists each bed's `id`, `library`, `bay`, `room`,
  `floor` and `sides` (each `side`, `way`, `clear`, `bound`, `figure`, `from`, `short`), the
  `short` sides in all, the beds in no room (`noRoom`) and the brief file read.

### A room's wall sides, their solid stretches and what lies behind

`grid_measure what=sides room=<id>` (CMD-123) answers "which walls of this bedroom are solid?",
"which wall backs onto the bathroom?" and "is the bed's head against a solid wall, and does it
face the door?" in one call.

- A side is a run of the room's outline in one line (its holes' too), so a wall split by a corner
  of the room next door is one side. Sides are numbered going round the room with the floor on the
  left, each from its first corner, and each says the way its wall lies from the room by the
  plan's north (the top of the drawing when it states none, said so), its length along the face
  and the walls it lies on.
- Its openings: each door, window and doorless opening in one of the side's walls, with where it
  starts and ends along the side, its width and the room on its other side.
- Its solid stretches: where a wall stands that is not a line on the floor, less every opening, a
  window as much as a door, each from and to along the side, the longest named. `open` lists the
  stretches with no wall.
- Behind it: stretch by stretch, the room across the wall with its use (as the frontage measures
  it), or the outside where no room of the plan lies beyond. A short stretch between two rooms no
  longer than the room's thickest wall is the end of the wall between them, not the outside.
- Each bed standing in the room: the side its head stands against, no further off than
  `setOutBacksOnto` (the gap a fixture may stand off the wall behind it and still back onto it),
  whether the head is wholly on one solid stretch or what breaks it (an opening, a stretch with no
  wall, the side's end), what lies behind the head, and the doors and doorless openings whose span
  reaches the band as wide as the bed square out from its foot, nearest first, with how far off
  their middle is.
- A zone is measured as its room, and the answer says so. It measures and judges no layout. The
  data holds `room`, `zone`, `floor`, `northStated`, `sides` (each `number`, `way`, `start`,
  `end`, `length`, `walls`, `openings`, `solid`, `open`, `behind`) and `beds` (each `id`, `head`
  with `side`, `gap`, `solid`, `breaks` and `behind`, and `facing`).

## Seats, desks and covers, counted from the furniture

`grid_measure what=seats` (ARE-67) counts the seats, desks and covers the plan's furniture gives,
once, so an agent never adds up a schedule or counts symbols by hand. A chair, stool, armchair or
fixed seat is one seat; a sofa or pew one seat per 0.6 m of its width, at least one, unless its
label states its seats ("3-seat", "6 seats", "for 4"); a desk one desk (the chair at it is the
seat); and a seat standing within 0.5 m of a table one cover, a place at a table. Each piece is
counted in the room that holds the middle of its footprint, as every count of items is, and in
the zone of that room that holds it. The answer gives the plan's total, each floor's, each room's
that holds any and its zones', and with `room` one room or zone and the pieces it counted, by
kind. These are Grid's own readings of what is drawn, never how many people a room may hold.

The query tools ask by the same count: `seats`, `desks` and `covers` are fields of every item
(its share), room (its total, its zones' pieces included; a zone's its own) and floor, and `item zone`
is a field of every item. `kind` takes `item` for every fixture and piece of furniture, so
`grid_count kind=item by="item zone" sum=seats,desks` gives the desks per zone. The brief's targets for
them ([brief.md](brief.md)) are measured by it too.

## The aisles between rows of items

`grid_measure what=aisles` (CMD-115) gives every aisle of a data hall, a store, a library or a lab
in one call, so an agent never measures hot and cold aisles one pair of racks at a time or works
out the space at a row's end from coordinates. A row is items standing on the floor, facing the
same way, side by side with their ends no more than `aisleRowJoin` apart: two or more items, or one
at least `aisleRowLeast` long (a run of shelving). An aisle is the gap between two parallel rows
over the length they share, with no row between them, no wider than `aisleWidest` where they come
nearest ([tolerances.md](tolerances.md)).

For each aisle the answer gives the two rows, the length they share, its width at its narrowest
and widest, the point it is narrowest at and what narrows it there (a column, another item or a
wall standing in it; nothing named when it is the other row's face), and its kind from the items'
facing: `fronts` (the fronts face each other), `backs`, or `front-to-back` (the first row named is
the one whose fronts face it). Between two rows of racks, fronts to fronts is said to be a cold
aisle and backs to backs a hot one (`airflow`), the way racks are usually cooled; the plan states
no airflow. For each row: its items, its length, the way it faces and each end's clear floor,
measured square out from the end item over its depth to the nearest wall face, room edge, column or
item, with its way and what bounds it. `width` sets each aisle's narrowest point against the
person's aisle width and `clearance` each row end against their clearance; with neither, nothing is
set against anything, as Grid gives no figure of its own here. `room` keeps to the rows standing
in one room or zone, `floor` to one floor. In the data: `aisles` (`aisle`, `rows`, `kind`,
`airflow`, `length`, `narrowest`, `widest`, `at`, `narrowedBy`, `figure`, `short`), `rows` (`row`,
`items`, `length`, `facing`, `room`, `ends` with `end`, `item`, `way`, `clear`, `bound`, `figure`,
`short`), `short` and `northStated`. Curved items, items hung above the plan's cut, rugs and points
form no rows. These are Grid's own measures of what is drawn, citing no document.

## Shelf metres, counted from the shelving

`grid_measure what=shelving` (CNT-68) gives the shelf metres a library, an archive or a shop
holds, once, from the items that state their shelves (`shelving` on an item,
[plan-file.md](plan-file.md)): each run's length (its width, along its middle line when curved)
times its shelves times its sides, 2 for a double-sided run and 1 when no sides are stated, and
said so. Each run is counted in the room that holds the middle of its footprint and in the zone
of that room that holds it. The answer gives the plan's total, each floor's, each room's that
holds any and its zones', and with `room` one room or zone and each run it counted; a run of
`shelving` that states no shelves is named as not counted, never read as none. `grid_add_item`
places a run with its `shelves` and `double_sided`. These are Grid's own count of what is drawn.

`grid_measure what=deck` (CNT-77) counts each deck (an item of kind `deck`) as drawn: its board
area (its footprint) and its boards' rows and run, its joists (one at each end and as many
between as keep each gap within its spacing), its posts (in rows, at each end of a row), each
edge's length and how much of it lies along a wall's face on its floor, against the building,
the open edges for a fascia and, less the steps' width, for a railing, and its steps' risers,
rise, treads and reach. A figure the deck does not state is Grid's own drawing size, and said so.
It says nothing about whether a railing or steps are needed. `grid_add_item` places a deck with
its `joists`, `posts`, `steps` and `steps_width`.

## Places that fit a room, by a module

`grid_measure what=capacity` (ARE-105) counts how many places fit a room's floor, so an agent
never works it out by hand or places a hundred items one call at a time to find out. It tiles the
room (`room`, a zone on its own outline) with a module: `module` names one of Grid's own,
`prayer` (0.6 × 1.2 m), `seat` (0.5 × 0.9 m, a seat in a row or a place on a pew) or `desk`
(1.6 × 1.8 m, a desk with the floor its chair takes), from the tolerance table
([tolerances.md](tolerances.md), `capacity…`); or `width` (along a row) and `depth` (row to row)
give the person's own. The places face `wall` (the room's longest side on it), or a compass
`bearing` turned by the plan's north (the top of the drawing when it states none, and said so),
or the room's longest side when neither is given.

The rows run square to the way the places face: the first against the front of the room, each one
module deep, back until the room ends. A place counts only where the whole module lies on the
floor, clear of the room's fixtures and columns over the whole depth of its row. The rows are not
shifted to fit one more, no aisle is kept but what the module holds (put a way between rows into
the module's depth), and furniture is not taken off: `what=seats` counts the furniture drawn.
The answer gives the places, row by row from the front, the room's floor and the floor each place
takes, and the fixtures and columns the rows kept clear of; in the data `places`, `rows` (`row`,
`from`, `to`, `places`, `stretches`), `module` (with `from`: `grid` or `yours`), `facing`
(`bearing`, `point`, `wall`, `found`, `northStated`), `floor`, `perPlace` and `clearOf`. It is a
count of what fits the floor, never how many people a room may hold, and no module is a code's
occupancy figure.

## Accessibility measurements, as numbers

Read this when the person asks whether they can get in and round the plan with a wheelchair, a
walker or a pram: how wide the doors are, how narrow the hall gets, whether they can turn, and
whether there is a step. `grid_measure what=access` (CNT-17) measures the rooms and routes the
plan marks as needing to be accessible ([`accessible`](plan-file.md#what-needs-to-be-accessible)),
or every room when it marks none, and says which. It takes only `plan`, `units`, `decimal` and
`against`.

| What it lists | From | In the data |
|---|---|---|
| Every door and doorless opening of a room measured, or on a way: the hole in the wall, the clear width past an open leaf (less `useOpenLeaf`, 0.05 m, and any fixture in front of it), and its sill when it stands above the floor | CNT-13's `doorwayClearance` | `doors`: `id`, `type`, `between`, `hole`, `leaf`, `clear`, `leaves`, `judgedBy`, `sill`, `entrance`, `against` |
| Each room used as a corridor, at its narrowest from end to end (its two ends are the sides of its outline no wider than it that turn into it at both corners, farthest apart; never a jog in a side or a piece of a curve), measured to the walls and fixtures themselves where a grid finds it narrowest, across the curve for a curved corridor; its widest circle when Grid finds no two ends, never narrower than its narrowest point | CNT-13's `passageWidth` | `corridors`: `room`, `narrowest`, `at`, `widest`, `against` |
| Each room's turning space: the widest circle its free floor holds | CNT-13's `turningSpace` | `turning`: `room`, `diameter`, `at`, `against` |
| Each door's approaches (CMD-117): on each face, how deep the floor straight out from it stays clear, as wide as the hole, and how far it runs clear along the wall beside the latch edge (the edge of the leaf away from its hinge), in a band as deep as the door is wide; the face it swings towards is the pull side, the other the push side. Grid looks no farther than `doorApproachReach` (1.5 m) and says "at least" past it; a face outside is not measured; a pair opening together has no latch edge beside a wall, and a sliding door no pull side | the room's outline, the fixtures and columns, the door's stated `hinge`, `swing`, `kind` and `opens` | `approaches`: `door`, `floor`, `swing` (`stated`, `not-stated`, `pair`, `slides`), `faces` (`room`, `side`, `depth`, `depthAtLeast`, `latch`, `latchAtLeast`) |
| Each corridor with each door that swings into it open, door by door and all at once (CMD-117): the open leaf stands square to its wall, `useOpenLeaf` thick, a folding door's panels as the strip they sweep, and the corridor is measured between the same two ends as shut; a door that states no swing is listed as not known | `doorSweeps`, CNT-13's `passageWidth` | `corridorsOpen`: `room`, `shut`, `doors` (`door`, `narrowest`, `at`), `allOpen`, `unknown` |
| Doors in series (CMD-117): two doors of one room on parallel walls whose faces look at each other across it and overlap along their walls; the depth between their faces, and what is left with the leaves that swing into the room open (each takes its width) | the doors' faces and `doorSweeps` | `inSeries`: `room`, `doors`, `depth`, `clear` (null when a door states no swing), `swingIn`, `unknown` |
| The way in from the entrance to each room marked (and each route marked), room by room, with every step on it and its height: a door's sill, a change of level between rooms (LVL-7), the ground outside when the site states its level (LVL-4), and the risers of a stair; between floors a lift where one joins them, else a stair (LVL-3) | the way-out check's ways, `planSteps`, `groundLevel`, `floorJoins` | `ways`: `from`, `to`, `entrance`, `found`, `legs`, `joins`, `steps` (`kind`, `at`, `height`, `count`, `up`), `narrowest`, `cannotTell`, `lifts` |
| LVL-41: each ride in a lift on a way: the car its rooms state (`liftCar`, [plan-file.md](plan-file.md)) and its car door, or that it states none, and the landing door it is boarded and left by with its clear width (the lift's stated landing door where the plan draws a doorless opening); set against the brief's `lift_car` | `planLifts`, `doorwayClearance` | `ways[].lifts`: `board`, `leave`, `car`, `differs`, `landings` (`floor`, `via`, `clear`, `stated`), `against` (`short`, `shortIn`, `doorUnknown`, `figure`) |

The entrance is the front door the plan names (`front.opening`) when it leads outside, else
every door out of the ground floor. Where Grid cannot tell, the answer says so: the step from
the ground when the site states no ground level, the steps of a stair drawn only as rooms, a
floor no stair or lift joins. It ends with what it did not look at (`notLookedAt`): the weight
of door leaves and their handles, thresholds other than a sill, ramps (a ramp the plan states joins two floors and is not measured here, and one within a floor cannot be stated), inside a lift (its controls, and any car or door the plan does not state),
fittings the plan does not hold, surfaces and heights of controls, the way outside, and whether
any number is enough.

A number is set against a figure (`against`, each `{ figure, short }`) only when the figure is
the person's own, from the brief beside the plan ([brief.md](brief.md): `door_width`,
`corridor_width`, `turning_circle` with its rooms, `step`, and `lift_car` for each lift's car, its car door against `door_width` when `lift_car` names none), and every such line says "your
figure" (`figure.from: "yours"`, `figure.label: "your figure"`). `figures` holds only `yours`: Grid holds
no figure of its own for this and no code figure is set against the plan. A door's width is set against the person's `door_width` by its clear
width, not its hole, unless the brief says `leaf` or `hole` (ARE-27), and the line names the width
it was set against. Each leaf of a pair has its own clear width (`leaves`, and `judgedBy`: `leaf`,
`pair` or `hole`), as [the brief](brief.md) describes. No line says a room, a route or the plan is accessible.

### One list of shortfalls against the brief

`grid_measure what=access against=brief` (ARE-123) answers with one list and nothing else: each
thing the drawing falls short of in the brief beside the plan, read from the brief's own lines
([brief.md](brief.md)), so it never gives a verdict the brief does not. Each entry in
`shortfalls` names the wish (`wish`, `where` in the brief), what was measured (`what`: "clear
width", "corridor width", "area"), its parts (`parts`: `kind`, `id`, `name`, `floor`,
`floorName`, and `at` with `place`: a door's `middle`, a corridor's `narrowest` point, else the
centre of a room's widest `circle`), the floor they share (`floor`), `measured`, `target`,
`limit` (`least`, `most`, `about`, `exactly`, `range`), `shortBy` (how far past the target, never
negative), `under` (false when it is over a most, such as a step), the line's own `asked`,
`drawn`, `unit` and `text`. A door is measured by its clear width (ARE-27) unless the brief says
`leaf` or `hole`. A line with no single figure, such as an inside size or rooms that must touch, is
listed in its own words with no `shortBy`. A figure the brief learns to measure later is listed
with no change here.

The plain `what=access` sets a number under the person's own figure only where the brief's lines
hold it short, so a door outside the rooms or routes a figure is for, or a turning circle the
brief measures in the empty room, is not said to be under it. It says how many shortfalls there are,
and its data carries them (`shortfalls`).

`grid_check` gives a plan that marks anything one line, `plan/not-checked-access`: what is
marked was not checked, since Grid applies no figure of its own for it.

A firm that keeps figures of its own for doors, corridors and the like writes them in
`firm-standards.json` beside the plan ([firm-standards.md](firm-standards.md)).

## Which rooms get the sun: a table of geometry

Read this when the person asks which rooms get the sun, which way the bedroom windows look, how
much window a room has for its size, or how deep a room runs from its windows. `grid_measure`
with `what=sun` (BRF-5) answers with a table per room, and `room` gives one room's. It is
geometry and nothing more: the table works out no sun path or shade (with a `date` it does, below),
no sky, glass or reflection, and it says nothing of how much daylight or sun a room gets, nor whether that is enough. Every
line of the table starts "Geometry,", after the north.

| Column | What it is |
|---|---|
| Window wall | A stretch of outside wall with a window in it, behind the room, as `what=facing` finds it |
| Faces, bearing | The way the wall's outside face looks: the bearing in degrees clockwise from north and the nearest of the eight points of the compass, turned by the plan's `north` |
| Windows | Each window in that stretch, and each glazed door (VEW-78): its hole in the wall, width by height, and that area, with no frame taken off |
| Window area against floor area | The windows' areas added up for the room, and that as a share of the room's net floor area (`windowToFloor`, a ratio in the data, a percentage in the text) |
| Depth | The distance, square to the window wall, from its inside face to the farthest point of the room's floor. An L-shaped room is as deep as the leg that runs farthest from the wall |
| Roof lights | CMD-103: each roof light of the floor's roof whose middle is over the room: its width by its length along the slope as stated, that area, and the way its slope falls (none on a flat roof). Their total is set against the room's net floor area beside the windows' (`rooflightToFloor`, `rooflights` in the data) and never added to them. A roof light across a ridge or outside the roof is left out; `grid_check` names it |

North is read from the plan as `what=facing` reads it. A plan that states no north is answered
with north as the top of the drawing, and the answer says so first; each window
wall's line then says "if the top of the drawing is north". A door counts with the windows only
when its door type is glazed (`glazed`, or a glass `material`: `grid_change_type`), marked
"(glazed door)" and `door: true` in the data; any other door and a doorless opening is not
counted. A window whose type says it is not glazed is not counted either. A room with no window in an
outside wall gets one line saying so. For the lab's two-bed flat with `"north": 30`:

```text
North, as the plan states it: 30° counter-clockwise from the top of the drawing (north 30).
Geometry, not a daylight result: each room's window walls, the way each faces, the window area against the floor area, and how deep the room runs from each window wall.
Geometry, "Living room" ("living"): floor 18.48 m², windows 4.52 m², 24.5% of the floor area, in 2 window walls.
Geometry, "Living room" ("living"), window wall "ext-south": faces south-west (bearing 210°); windows "win-living-south" 1.80 m wide × 1.50 m high, 2.70 m²; the room runs 4.20 m deep from its inside face.
Geometry, "Hall" ("hall"): floor 5.33 m², no window in an outside wall.
```

The table lives in `grid_measure` and not in a tool of its own, so it adds no tool: it reads
the same walls and north as `what=facing`, and it measures rooms as `what=room` does. The
geometry is `planSunTable` in `@ongrid/floorplan` (`src/geometry/sun.ts`).

### The sun's path and the shadows: a date

Read this when the person asks where the sun is, what is in shade, how many hours of sun a
garden, a courtyard, a bed or a face gets, a golden-hour picture, or one building's shadow on
another. With `date` (`YYYY-MM-DD`) and the site's `latitude` and `longitude` (`grid_set_site`),
`grid_measure what=sun` (CNT-58) works the sun out, so no agent works the noon sun out by hand.

| Argument | What it does |
|---|---|
| `date` | The day; with `until`, the first of a range of days, worked out every `sunStepDays` (7) days and on the last |
| `time` | One time, `HH:MM`: where the sun is, the faces it is on and each space's share in sun then |
| `hours` | A range, `HH:MM-HH:MM`, worked out every `sunStepMinutes` (30) minutes and at the last: each space's share in sun weighted by time, each moment's share, and the hours the sun is on each face |
| `utc_offset` | The clock's offset from UTC in hours. Left out, every time is the site's local solar time, 12:00 when the sun is highest, and the answer says so |
| `areas` | Patches to measure as well, by name, each its corners in plan metres: a planting bed, a lawn. Nothing is written into the plan, so no room is drawn to stand for one |

The answer gives the day's sunrise, solar noon and sunset; the sun's compass bearing
(`azimuth`) and its height (`elevation`), the way it shines on the drawing, and how long a 1 m
post's shadow is; the faces of each building (from the outlines of the floors at or above the
ground, open outdoor space taken out, so a courtyard's sides face into it, and a massing floor of
an outline alone has its faces too), each with the way it faces and whether the sun is on it, at
what angle off square, and how much of its foot lies in another's shadow; and the share in sun
of each open outdoor space (on its own floor's level), the site's paving and pools, and each patch
named. A share is an area, the same at one moment or over many, so a moment and a range never
tell two stories. Shadows are cast by each floor's outline up to its storey's top (a pitched roof
taken flat there), the walls round outdoor space and garden walls, site fences with a height and
trees with a height and a canopy (the crown's width across, its diameter; the crown from `treeCrownBase` of the height). Grid holds no
terrain and no neighbour the plan does not draw. A plan that states no latitude and longitude is
refused with how to state them. The geometry is `geometry/sunShade.ts`, the sun's position
`astronomy/sunPosition.ts`.

`grid_view` takes `sun`, one moment (`"2026-06-21 18:30"`, or with the clock's offset after it,
`"2026-06-21 18:30 +02:00"`): `kind=plan` draws the shadow plan, the shadows then shaded on the
ground round the building, or on an upper floor's open spaces, with its key and each space's
share in sun; `kind=3d` and `kind=eye` light the model from the sun then, warmer when it is low,
and by the sky alone with the sun down. `grid_export` of a glb takes the same `sun` and writes it
as a directional light node named `sun` (`KHR_lights_punctual`), its bearing and elevation in the
node's `extras.gridSun`; every glb of a plan that states its north or place carries them in
`asset.extras.gridNorth`.

## The measures of the work

Read this when the person asks how deep an extension is, how high its eaves or ridge are, how
much it adds or how much garden is left. `grid_measure` with `what=work` (ARE-79) answers on a
plan with phases, for any country, as measures with no rule applied: the depth past the old
outline on each side by compass and the new part's width there, the footprint and floor added,
the tops of the new walls and the highest point over the new rooms above the ground, the new
rooms' volume, the plot left unbuilt before and after, and the least distance from the new parts
to each edge of the boundary. It takes no other argument. See
[areas.md](areas.md#the-measures-of-the-work).

## The sightline through an opening

Read this when the person asks whether one door lines up with another, what the front door looks
straight onto, or how much of the balcony door is seen from the entrance. `grid_measure` with
`what=sightline` (ARE-106) and `from`, a door, window or opening, gives the straight line through
the middle of its hole, square to its wall, to each side: which way it runs by the plan's north,
the rooms, openings, fixtures and furniture its middle line passes, with how far along each is,
and the wall it ends on, or that it leaves past every wall on the floor. Its band, as wide as the
hole, reaches doors, windows and openings: for each, how much of its width lies within the band
seen square to the line (`overlap`), how much of that is seen straight through, clear of the walls
between (`seen`), and how far its middle is off the line (`offset`); and the walls the band ends
on, with how much of it each stops. With `to`, another opening, it adds that opening's side,
distance, offset, overlap and seen width, and `inLine`. It is measured in plan on the walls'
centre lines: every door, window and opening is taken as open, a dividing line stops nothing, and
fixtures and furniture are named but stop nothing. An overlap under `sightlineOverlap` is none
([tolerances.md](tolerances.md)). It judges no line. A brief's `in_line` wish holds two openings
to it ([brief.md](brief.md)).

## Floors below the ground: depth, formation level, retained height and dig

Read this when the person asks how deep a basement or a car park under a building is, what its
formation level is, how much earth its walls hold or how much is dug out. `grid_measure` with
`what=ground` (ARE-82) lists every floor whose floor stands below the ground round it, each
against its own ground (its building's pad, else the site's stated ground or slope, else the
ground floor's level): its floor level, the ground round it and the floor's depth under it (from
the lowest to the highest ground under its outer walls, `below` `wholly` or `partly` for a floor
cut into a slope); its formation level, the underside of its slab on the ground, and how deep
that is (null for a floor with another floor under all of it); the retained height on each side
by compass, the most earth any outer wall facing that way holds above the floor, with that face's
area below the ground and its walls; its area below the ground, its gross external area; and the
earth dug out under it, with the excavation in all. The walls, slabs and dig are the take-off's
earth (ARE-77), so the volume agrees with `grid_takeoff`'s excavation. Every figure is `assumed`:
the plan states no depth, retaining wall or dig. It takes no other argument. A plan with no floor
below the ground says so. `grid_describe` says the same depth on each such floor's line (for an
agent, `below-ground 3.2`, or `0-2.1` on a slope).

## Two zones kept apart except through a named room

Read this when the person asks whether a dirty side and a clean side (a decontamination lobby, an
airlock, a gowning room, a sterile core) are kept apart, or which doors join two zones.
`grid_measure` with `what=separation` (ARE-103), `from` and `to` two zones and `through` the room
or rooms every way between them must pass, answers in one call:

```json
{ "what": "separation", "from": "dirty", "to": "clean", "through": ["decon"] }
```

A room is in a zone by its fact `zone`: `facts zone=dirty` on its rooms text line, or
`grid_set_facts` with `{"zone": "dirty"}`. `from` and `to` match the zone with its capitals,
spaces, dashes and underscores folded, so `clean-zone` finds `Clean zone`. A zone no room is in
is refused with the zones the plan has. The answer gives:

- every door, doorless opening and open side between a room of the one zone and a room of the
  other, and the way it is passed (`passed`: `both`, `forward` from the first zone to the
  second, or `back`);
- `kept`: true when no way from a room of the first zone reaches a room of the second without
  entering `through`; this is a search over every room, never cut short. When it is true and
  `joined` is false, no way leads from the one zone to the other at all, through `through` or not,
  and the answer says so instead of calling them kept apart;
- `ways`: when they are not kept apart, the ways round, fewest doors first, at most twenty, each
  from the last room of the first zone it leaves to the first room of the second it enters,
  never back through the first zone, with `found` how many there are (`cut` when the search for
  them stopped at its own bound, and `found` is then the least there are).

The ways are the route's: doors, doorless openings and open sides on each floor (a window is
none), the doors out on a floor that does not stand above the ground, with outside one place, so
a way out of one door and in by another is a way between the zones, and the stairs and lifts
between floors. A door with the fact `one way`, the id of the room it is passed into (`outside`
for a door out, set with `grid_set_facts`), is passed in that direction only; a value naming
neither place beside the door is said, and the door read as passed both ways. A doorway an item
stands in is still a way, and the answer names the item. The measure is one way round: ask again
with `from` and `to` swapped for the way back. Grid applies no rule and does not say whether the
separation is enough.

## Ways out of an assembly building or a large hall

Read this when the person draws a hall, a theatre, a place of worship or any building for people
to gather in and asks how many ways out it has and how far people walk to them. `grid_measure`
with `what=exits` lists every floor of a building the plan states as an assembly building
(`building assembly` on the plan or on the floor) and every hall: a room whose use is `assembly`
that is at least Grid's own `largeHallArea` (500 m²) or holds at least `largeHallSeats` (100)
seats as the furniture is drawn (`what=seats`). Both figures are Grid's own round figures in the
tolerances table, not from any code. With `room`, that one room is measured whatever its use or
size. Each subject gives `waysOut`, the doors out reached from it, counted once however many rooms
lead to them (over the floor and down any stairs), with their kind and id in `ways`, and
`farthest`: the room and point the walk to the nearest way out is longest from, its `length`, and
the `walks` from that point by each way. `oneWayOut` is true when there is exactly one, and the
text then asks the person to check the number of ways out against the code that applies where the
building stands. Grid states no number of ways out a building needs and no longest walk it may
have, and applies no rule: it measures.

## Vehicle lanes: length, vehicles held and the way along them

Read this when the person plans a ferry's marshalling yard, a lorry park, a drive-through or any
queue of vehicles and asks how long each lane is, how many cars or lorries it holds, or how far a
vehicle drives from one lane to another. A lane is a site thing of its own (ARE-89), never a room
between thin walls: `grid_change_site` with `kind: "lane"`, its centre line through `points`, its
`width`, `direction` `one-way` (along its points, first to last) or `two-way` (the default), and
`vehicle`, the length of the vehicle it queues; a stop line or a lane line is `kind: "marking"`, a
line. `grid_measure` with `what=lanes` gives each lane's length along its centre line, its width
and area, its direction and how many vehicles it holds nose to tail (n vehicles take n lengths
and n - 1 gaps), the queue's length and what is spare; the lanes and vehicles in all; and each
marking's length. `vehicle` and `gap` count every lane by the figures given; left out, a lane is
counted by its own `vehicle`, else by Grid's own 5 m and 1 m gap (`laneVehicleLength`,
`laneVehicleGap`), and the answer says so beside every figure of Grid's own. With `from` and `to`,
two lanes' ids, it gives the way from the first point of one to the last point of the other along
the lanes, joined where one lane's end lies on another's centre line or near another's end
(within half the wider lane's width), keeping to every one-way lane, with its length and the
lanes on it, or says no way leads there. No turning circle or swept path is checked. The data
holds `lanes` (each with `length`, `width`, `area`, `direction`, `vehicle`, `vehicleFrom`
`asked`, `lane` or `grid`, `gap`, `gapFrom`, `holds`, `queue` and `spare`), `length`, `holds`,
`markings` and, with `from` and `to`, `route`.

## Volumes: each room, each floor and the building

Read this when the person asks how much air a room, a hall, a floor or the building holds, such
as a concert hall's volume or its volume per seat. `grid_measure` with `what=volume` (ARE-114)
gives each room's floor, its clear height and its volume, from its own floor, raised or sunk, up
to its ceiling or the underside of a flat or sloped roof, less what a lowered ceiling takes; each
floor's rooms together, with the solid under a raised floor (a stage drawn as a room inside a
hall) taken off and said; and the building's. `room` gives one room and `floor` one floor; a room
that is outdoor space, a void or a zone is refused by name, as it is in no figure. The rule comes
in the four parts an area measure's does, in the data's `measure`; [areas.md](areas.md#volumes)
holds it and the data's fields.

## The walkable floor as polygons (ARE-117)

Read this when an agent builds a walk-through, a robot's map, a game level or a crowd model and
needs the floor a person can walk on. `grid_measure` with `what=walkable` gives it for every floor,
or for `floor` alone, as polygons in plan metres, so it is never built by hand from room outlines
and item sizes. Each room's floor, inside its walls' faces, is joined to the next room through each
door, doorless opening or dividing line a person passes, read as a route reads them: a door too
narrow, too low, blocked by an item, between two levels or between two homes joins nothing. The
solid walls are cut from it (a room inside a room keeps its own walls), and so is the footprint of
every fixture, piece of furniture and column standing on the floor; a rug, a point (an
extinguisher, an exit sign) and an item hung above the floor (`elevation` at or over `itemRaised`)
take nothing. No clearance is kept from walls or items, no door leaf or swing is taken, and the
floors are not joined by their stairs. The data holds `floors`, each with `floor`, `area`,
`pieces` (each connected piece, largest first: `area`, `rooms` it reaches, `outline` and `holes` as
`[x, y]` points, the outline counter-clockwise and each hole clockwise), `joins` (the doors,
openings and dividing lines it is joined through), `takenOff` (`items`, `columns` and the `area`
they take), `roomsLeftOut` (rooms whose outline cannot be drawn) and `failed`, and `units` `m`.
`grid_export format=glb walkable=true` writes the same floor into the model
([3D files](3d-files.md#the-walkable-floor-are-117)).

## What a place sees: sight across rooms

Read this when the person asks whether one place sees others: does the staff base see every bed,
does the reception desk see the entrance and the waiting room, which desks the teacher's desk
sees. `grid_measure` with `what=sight` (ARE-121) looks from a room, a zone or an item (`from`, or
`room`), or from a point (`x`, `y`, and `floor` when the point is on no room of one floor), at the
rooms, zones and items named in `targets`; an item kind there (`bed`) stands for every item of
that kind on the floor, and with no `targets` every other room and zone of the floor is looked
at. A target on another floor is listed as not measured.

A room, zone or item is looked from points on a square grid over it, `sightStep` apart, set
further apart when that would be more than `sightPointsMost`, and the answer says how far. For
each target it gives the share of it seen from somewhere in the place, the most of it seen from
one point and where, the share of the place's points it is seen whole from with the one nearest
the place's middle, and the wall, door, window or column that hides the rest from the best point,
the one hiding most first. The first line counts the targets seen whole from one point, seen in
part and not seen. Sight is measured in plan and at every height alike: walls and columns stop
it; a door stops it unless its type says it is glazed; a window lets it through unless its type
says it is not glazed; a glazed wall, a dividing line, a doorless opening, fixtures and
furniture do not stop it. A plan picture comes back with the floor seen shaded (worked out from up
to `sightPicturePoints` of the points), each target room coloured green when seen whole, orange
in part and red when not, and the walls, doors and windows that hide a target picked out.

The data holds `from` (`kind`, `id`, `floor`, `point` for a point, `points`, `step`), `counts`
(`targets`, `full`, `part`, `none`), `targets` (each with `id`, `kind`, `status` `full`, `part`
or `none`, `area`, `share`, `best` with `share` and `at`, `full` with `share` and `at`, and
`blockedBy`, each with `id`, `kind` and `hides`, the square metres it hides), `otherFloor` and
`seenArea`, the floor seen in square metres. It is a measure of the drawing: nothing says a place
must see another.

## Laps, dead ends and a long body through the doors

Read this when the person asks how long one lap of a ward or a gallery is, how far a room's
occupants walk before they have a second way out, or whether a bed, a stretcher or a coffin gets
through the doors on a way. All three are measures (ARE-127), with no code's figure set against
them, and the answer says how each is measured.

- `what=loop`, with `room`: the shortest ring walked out of the room by one doorway and back into
  it by another, round a core, a courtyard or a block of rooms: its rooms and doorways in order,
  its length once round and the area it goes round. Across each room the ring is walked on the
  shortest line that keeps to the floor, doorway to doorway, and each wall face to face, as a
  route is. A ring that goes round a wall only (two doors from one room onto one corridor) is no
  lap: what it goes round must be at least `loopRoundLeast` wide on average. With no room, every
  ring of `floor`, or of every floor, once, shortest first. A room whose floor goes round one
  hole (a ring-shaped corridor) gives its lap along the middle of its floor. The data holds
  `laps` (each with `kind`, `rooms`, `vias`, `length`, `round` and `points`, the walked line).
  What a staff base sees of the lap is a sight question, not this one.
- `what=deadends`: for each room (or `room`, or the rooms of `floor`), from its farthest point,
  the nearest way out and the second by another door out, and its dead end. A room has none when
  two ways out leave it with no doorway in common (a corridor on a ring with a door out on each
  side); else the dead end is walked along its nearest way to the doorway into the first room
  that has two such ways, and is the whole walk when no room has one. Longest first, with the
  longest of all. The data holds `rooms` (each with `nearest`, `second`, `deadEnd`, `partIn`,
  `partAt` and `point`), `longest` and `unreached`.
- `what=carry`, with `room` (or `from`), `to` (a room or `outside`), `length` and `width`: the
  body carried by the route Grid takes there, and at each door or doorless opening its clear
  width, the clear floor in front of it on each side, square to its wall, whether the body goes
  through sideways or turned or not, and the longest body of that width that does. A body turns
  from a passage a deep into one b deep when, at every angle θ, it is no longer than
  a/sin θ + b/cos θ − w/(sin θ cos θ), tried every `carryTurnStep`. The doorway is taken as a
  passage as long as the body, so a no is to be checked on a drawing. When the way fails and the
  trip is out, the other ways out are tried and the first that passes is named. The data holds
  `body`, `way` (its `rooms`, `length`, `passes` and `steps`), `other` and `otherWaysTried`.

## The plot: distances to the boundary, and the coverage

Read this when the person asks how far the house is from the boundary, whether it keeps the
set-back they asked for, or how much of the plot it covers. `grid_measure` with `what=site`
(BRF-3) answers from the site's `boundary`, `streets` and `setbacks`
([plan-file.md](plan-file.md#the-plot-its-boundary-set-backs-and-what-is-on-it)). It takes no
other argument. The building is measured from its outside face: the outer faces of the walls of
every floor at or above the ground floor, as one shape seen from above.

- **The plot**: its area, how many edges it has, and which are on the street. On a plan shown in
  feet and inches the area is in acres too (`boundary.acres` is always in the data).
- **Plot coverage**: the part of the building's shape inside the boundary against the plot's area. Open outdoor space (a terrace, a pool deck, a garden, a balcony) is left out of the shape, as it is of every area; a roofed one, a porch or a carport, is part of it. A line says so on every plot, naming the plan's own outdoor rooms counted and left out (CNT-41). A plan with open outdoor space also gets the figure with it counted, said apart (`coverageWithOpenOutdoor`), and each edge's distance to it beside the building's (`distanceWithOpenOutdoor`).
- **Each edge**: the least distance from the building, with the set-back asked for that edge
  beside it and how far short of it the building stands, or how far it reaches over the edge.
  The set-backs are the person's own figures, under their heading; no line says a distance is
  enough.
- **Each face**: its way, its length and its distance to the edge of the boundary in front of
  it, square to the face. A curved face (a bay, a round tower) is one face, with its radius and
  the ways it turns from and to (`curve`), however many pieces its outline is drawn with (CNT-56).

#### A site of several buildings, and the figures always given (CNT-56)

On a plan that names buildings ([plan-file.md](plan-file.md)), each is measured on its own, and
every line names the building it is about:

- Each building's faces are measured square to them, and the tape stops at the first other
  building in front of the face: the line says how far that building is and how far the edge
  beyond it lies (`stops`, `at`, `toEdge`). No distance passes through another building, and no
  building is measured against the others merged. The site's `faces` are the buildings' faces,
  each with its `building`; each edge names the building nearest it (`building`).
- How far the buildings stand apart, each pair, seen from above (`apart`).
- The floors no building names are measured together as one more building, named as the floors
  in no building (`rest`).

A masterplan of more buildings than `siteBuildingsListed` (12, [tolerances.md](tolerances.md))
is written one line per building (CMD-100): its area seen from above and the edge it comes
nearest, how many faces it has and the one nearest what stands in front of it, and the building
nearest it. Every face stays in the data (`faces`, `buildings[].faces`); `apart` then holds each
building's nearest building, each pair once, and `apartListed` is `"nearest"`. A site of a few
hundred buildings answers in seconds.

```text
  "Block 0": 120.00 m² seen from above, 10.00 m from the south boundary. 4 faces; the nearest is its south face, 10.00 m to the south boundary. The nearest building: "Block 1", 13.00 m away.
```

Every answer, with buildings or without, ends with the site's figures, for the whole site and then
each building (`figures`): the plot coverage, the gross external area of the floors at or above
the ground floor, the floor area ratio (that area over the plot's), the homes (`floors[].homes`,
else the flats listed), the homes per hectare and the parking per home (`floors[].parking`, else
the bays drawn). An outbuilding is its own building on the same ground: its area, coverage and
parking are its own and never the house's. A figure that cannot be measured says why
(`notMeasured`). These are measures, never limits; the person's own limits follow below.

```text
  "House": plot coverage 9.1%; gross external area 182.32 m²; floor area ratio 0.18; homes 2 (as the floors state); 20.0 homes per hectare; parking 1 (as the floors state), 0.50 per home.
  "Garage": plot coverage 2.6%; gross external area 25.76 m²; floor area ratio 0.03; homes not stated; homes per hectare not measured (no homes are stated); parking 2 (as the floors state), with no homes to share it.
```

North is read as `what=facing` reads it, and a plan that states none is answered with north as
the top of the drawing, said first. The lab's house slid 2 m east in its 15 × 30 m plot, with 3 m
asked from every edge (EL-16):

```text
North, as the plan states it: up the drawing (+y) (north 0).
The plot: 450.00 m² inside a boundary of 4 edges; on the street: edge 1 (the south boundary).
Plot coverage: 20%, the building's 90.00 m² on the 450.00 m² plot.
The person's own figures: theirs, not from any code or standard.
From each edge of the boundary, the least distance to the building:
  Edge 1, on the street: 10.00 m from the south boundary; you asked for 3.00 m.
  Edge 2: 1.00 m from the east boundary; you asked for 3.00 m: 2.00 m short.
  Edge 3: 10.00 m from the north boundary; you asked for 3.00 m.
  Edge 4: 5.00 m from the west boundary; you asked for 3.00 m.
```

A plan with no boundary is told how to add one. `grid_set_site` writes the plot without the plan
file being edited by hand (CNT-41), and answers with these same lines after its change:

```json
{ "plot_width": 15, "plot_depth": 30, "streets": ["south"], "setbacks": ["street 5", "all 3", "west 40 assumed"], "north_points": "up-right" }
```

Sides are the drawing's, north up it, as in rooms text: `"south"` is every edge facing down the
drawing, and a plot's edges are 1 south, 2 east, 3 north and 4 west. A set-back is written as
rooms text writes it, `<from> <distance>`, `assumed` after it when it is not the person's own
figure yet. A plot given with no `plot_x` and `plot_y` is centred on the building, and the answer says
where it put it. A new boundary keeps the streets and set-backs that still name one of its edges,
and says which it could not keep. `street_names` (VEW-88) names the street each edge is on,
`"<edge> <name>"` with the edge a number or a side (`"1 Harbour Road"`, `"south Quay Street"`):
an edge named that is not on a street is put on one, a name stays while its edge is on a street
and goes with it, and an empty name or one over 120 characters is refused with nothing written;
`[]` takes the names out. `remove` takes a field out. `grid_change_site` adds, moves,
resizes and removes the site's things one at a time: `{"action": "move", "id": "oak", "by": "2,0"}`,
`{"action": "resize", "id": "drive", "width": 3}`, `{"action": "add", "kind": "gate", "points":
["4,0", "5,0"]}`. A point is text, `"x,y"`, as rooms text writes it, in metres or with a unit
(`"40ft,0"`). A jetty or a boardwalk is a path, never a room.

The rest of the ground round a building (WRT-90) is its own kind, never a room behind thin
walls: `parking` (with `bays`), `bike-store`, `lawn`, `courtyard`, `planting`, `deck`, `steps`,
`pergola` and `pond` are shapes, `road` and `street` a middle line with a `width`, `hedge`,
`kerb`, `edging` and `retaining-wall` lines, `light` and `assembly-point` a point `at`, and
`other` anything else, with its `label`. `what=site` then gives the external works as drawn:
fences and gates, hedges, kerbs and edging and retaining walls in metres; paving and paths,
roads, streets and parking, lawn and planting, pools and ponds, bike stores and pergolas in
square metres; the parking bays stated; and the soft remainder of the plot, the plot less the
building and its hard surfaces. Its data adds `estimate`, `bays`, `softRemainder` and `placing`
(a thing under the building, past the boundary, or a tree's canopy over the building, which
`grid_check` names too), and each thing's `length`, `area` and `bays`.

The garden's levels (ARE-90): `level` on any thing (a sunken terrace's paving, a deck, a lawn, a
path: the ground is cut or filled flat to it); `from_level` and `to_level` on steps or a path (a
ramp), the levels at its first and last point, given together; `risers` on steps; `left_level`
and `right_level` on a retaining wall, the ground either side, given together; `depth` on a pool.
The answer says the levels and works out the steps' risers as a stair's (or keeps the ones
given), the ramp's slope and the wall's height held back; `what=site` lists them all under "The
garden's levels", with `levels` in its data. See [the plan file](plan-file.md).

`piles` (ARE-130) on a deck, paving, courtyard, path, steps, pergola or bike store says it stands on
piles over water. Without it, a thing reaching over a pond or lake is named by `grid_check`
(`plan/site-thing-over-water`), as is the building itself inside the water
(`plan/building-in-water`); `what=site` lists each overlap in `waterPlacing`.

A pond, lake or basin (VEW-91) is `kind: "water"`: `points` round its shoreline at its normal water
level, `level` (that level, in metres from the ground floor's floor level), and when known `bank`
(the top of its bank), `bottom`, `slope` (metres across per metre up or down its sides: 3 for 3:1;
upright when left out) and `shelf_width` with `shelf_depth` (a level shelf under the water round
its edge): `{"action": "add", "kind": "water", "id": "lake", "points": ["20,0", "40,0", "40,20",
"20,20"], "level": -1.2, "bank": -0.2, "bottom": -3.5, "slope": 3, "shelf_width": 3,
"shelf_depth": 0.3}`. A bank below the water, a bottom above it or a shelf as deep as the bottom is
refused with nothing written; move, resize and remove work on it by id. It is drawn as water in the
site plan (its shelf's edge and the top of its bank dashed, its name and water level written), in a
section through it (its water down to its bed) and in 3D, and the answer's `water` gives its
figures. `grid_measure what=site` gives each one: its area at its water level, its shoreline, the
shelf band (the water no deeper than the shelf), the area inside the top of its bank, and the volume
from its bottom to its water and from its water to the top of its bank, in the plan's units, with
acres and acre-feet on a plan in feet; `levels` (`"-2 -0.5"`) adds the volume between two levels.
Above the water the bank rises at its slope; below it the side falls at its slope to the shelf, the
shelf runs level, and the side falls on to the bottom; its corners round, as graded ground does.

The data holds `boundary` (`area`, `acres`, `problem`, and each edge's `edge`, `from`, `to`, `length`,
`faces`, `bearing`, `street`, `name`, `setback`, `distance`, `past`, `short`, `face` and
`floor`), `footprint` (`area`, `floors`), `coverage` (`ratio`, `percent`, `covered`, `plot`),
`faces`, `figures`, `things`, `water` when the site has ponds or lakes (`id`, `level`, `bank`,
`bottom`, `slope`, `area`, `acres`, `shoreline`, `shelfBand`, `bankArea`, `bankAcres`,
`volumeBelow`, `volumeAbove`, and with `levels` `between`) and, with buildings, `buildings` and `apart`. `grid_check` gives the same shortfall as a finding,
`plan/setback-short`. The geometry is `siteMeasures` in `@ongrid/floorplan`
(`src/geometry/site.ts`).

### The lots of a community

A community, a subdivision or a site of plots for sale is written as lots (ARE-95), never as rooms
behind thin walls: each lot is a shape of the site's own (`site.lots`, [plan-file.md](plan-file.md#lots-of-a-community)),
with its id, its status, type and view in the person's words, any other fact of theirs (a price),
and the house that stands on it. A house is a plan file of the project, named on the lot and placed
by reference, mirrored left to right and turned as the lot needs: it is never copied in, so a change
to the house type reaches every lot it stands on. Lots may touch or leave ground between them;
nothing asks that ground to be filled, and roads, water and amenities are the site's own things
(`grid_change_site`).

`grid_set_lots` takes `lots`, a list of entries (`id`, and for a new lot `points`, with any of
`label`, `status`, `type`, `view`, `facts`, `house`, `at`, `turn`, `mirror` and `clear`), and
`rows`, rows of equal lots (`prefix`, `start` and `count` for the ids, `width` and `depth`, `at` the
first corner on the line, `along` the line's way in degrees from east, `side` the side the lots lie
on, and the words and house every lot takes), and `remove`, ids to take out. A lot the site holds
takes the fields given and keeps the rest. A house plan is drawn with its front down its drawing
(to -y); in a row it is turned to face the row's line unless `turn` is given.

`grid_lots` answers with a line per lot (its area, its words, its house and the house's storeys,
bedrooms, net and gross internal area, footprint and share of the lot, and how much of it stands
past the lot's edge), the lots by status and by type, the houses' totals and any two lots that
share ground. A house plan that cannot be read is said on its lot. Its data holds `lots`, `area`,
`byStatus`, `byType`, `houses` and `overlaps`. `grid_find`, `grid_count` and `grid_fields` ask of
lots as `kind: lot`, by `status`, `lot type`, `view`, `label`, `area`, `house plan`, `storeys`,
`bedrooms`, `house net`, `house gross internal`, `house footprint`, `lot coverage` and the lots'
own facts. The site plan draws each lot's outline with its name and status in it. The geometry is
`src/geometry/lots.ts` in `@ongrid/floorplan`; the figures are the command's `quantities/lots.ts`.

### A pool or an outbuilding test-fitted on the plot

`grid_fit_on_site` (ARE-131) answers "does a 14 x 28 ft pool fit on this lot" in one call. It
reads the plan and never writes it.

- **The thing.** Give its size: `width` across and `length` along its turn, in metres or with a
  unit (`"14ft"`). `deck` adds a deck of that width all round. `cage` adds a screen cage that far
  out past the deck. Each is a layer of its own. `what` is the person's word for it (pool, shed,
  annex): a site thing's kind is kept as that kind, any other word as `other`. Or give `thing`,
  the id of an area already on the site (a pool written by hand), to measure it where it stands.
- **The place.** With `at` (its middle) and `turn` (degrees counter-clockwise from the drawing's
  east), it is measured there. Without them, Grid tries places on an even grid over the plot
  (`siteFitStep`, at most `siteFitPlaces` a turn). It tries each turn along and square to an edge
  of the boundary (`siteFitTurns`). Of the places that meet every figure, it keeps the one
  farthest from the street edges, then the one with the most room to spare. When none meets
  them, it keeps the place that comes nearest and says what it falls short of.
- **The figures.** `setbacks` are the person's set-backs for this thing, in `grid_set_site`'s
  words, in place of the plot's for this fit only. Left out, the plot's are read, and the answer
  says they were set for the building. `from_house` is their distance from each building. It is
  measured from the outermost layer, or from the layer `measure_from` names (`edge`, a pool's
  water). Each distance is the least distance, as a tape measures it. A place over a building,
  past the boundary, or over a pool, pond or structure already on the site never fits. Grid
  applies no figure of its own and never says a thing is allowed.

It answers with the thing's size and layers, whether it fits and where, the distance to each edge
(met or short of the set-back by how much, or how far past the boundary) and to each building, and
the outline to keep it with `grid_change_site`. The picture is the site plan drawn from a copy of
the plan with the thing in place, the set-backs it was measured against dashed, and a dimension
from it to each edge and each building. Its data holds `fits`, `how` (`given`, `searched` or
`drawn`), `tried`, `centre`, `turn`, `measuredFrom`, `spare`, `layers`, `points`, `setbacksFrom`,
`edges`, `buildings` and `over`. The geometry is `src/geometry/siteFit.ts` in `@ongrid/floorplan`.
The words are the command's `quantities/siteFit.ts`.

### The site plan: kind=site

`grid_view kind=site` draws the site plan (VEW-85)
([commands.md](commands.md#a-site-plan-kind-site)): the plot with every building of the plan
on it in solid fill, each with its name, storeys, height and the finished floor level of its ground floor (CNT-76), the site's things with their labels,
the set-back lines at the person's figures, the street edges with each street's name along it
(the word for a street when it has none), a scale bar and the north arrow, framed to the whole site. It takes `look` only. Its text lists the buildings drawn with their
storeys, height and area seen from above, any building that could not be drawn and why, the plot's
area, the labelled things, the set-back lines and the street edges; `site` in the data holds the
same (`buildings`, `plotArea`, `setbacks`, `streets` with each one's `edge`, `faces` and `name`, null
when it has none, `labels`, `north`, `scaleBar` in metres) and
`ids` the buildings drawn. A plan with no plot, no site thing and no floor whose walls close an
outline is refused. `kind=plan` with `with_site` draws the site faint under any floor, framed with
it, as for an upper floor's evacuation map that shows the assembly point outside. The geometry is
`sitePlan` in `@ongrid/floorplan` (`src/geometry/sitePlan.ts`); the picture is the viewer's
`sitePlanPicture`.

### The stacking diagram: kind=stack

`grid_view kind=stack` draws the stacking diagram (SHT-45)
([commands.md](commands.md#a-stacking-diagram-kind-stack)): every floor a band at its own
level and floor-to-floor height, coloured by `colour` (`kind`, the default, `zone` or `use`),
labelled with its name, level, area and keys or units, with the lift banks beside it and one stack
for each building the plan lists. It takes `look` and `colour`, and `width` and `scale` for its
size. Its text lists every band from the top down (its level, floor-to-floor, area and measure,
keys or units and parts) and every lift bank; `stack` in the data holds the same (`colour`,
`columns` with their `bands`, `colours` with each key's colour and words, `banks` and `totals`),
and `ids` the floors drawn. A plan with nothing drawn on any floor is refused. `kind=section` and
`kind=facade` take `colour use`: a section fills each room it cuts by its use, a facade tints
each face by the use of the room behind it, each with the uses in a key. The geometry is
`stackDiagram` in `@ongrid/floorplan` (`src/geometry/stackDiagram.ts`); the picture is the
viewer's `stackPicture`.

### The roof plan: kind=roof

`grid_view kind=roof` draws every roof of the plan from above in one drawing (VEW-118), the lowest
first, each on paper over the ones below it: its eaves, verges, ridges (heaviest), hips and valleys
(lighter, a valley dashed), the steps between flat roofs at different heights, the lines where a
lower roof meets the walls of a floor above it, a flat roof's parapets in the outside walls'
colour, its canopies' and brise-soleil's edges, its rooflights as a box with a cross, and on each
sloped plane an arrow down the fall with its pitch. A scale bar sits in the bottom-left corner, the
north arrow in the top-right when the plan states its north, and the key under the drawing names
each kind of line drawn. It takes `look` only. Its text lists each roof by floor with its shape,
pitch, eaves and top levels and area on plan, then the lines by kind and the falls, and says what
it does not draw: no fall on a flat roof (the plan does not state which way a flat roof falls) and
no dormers yet. `roof` in the data holds `roofs` (each `floor`, `name`, `shape`, null for the flat
roof Grid lays where a floor states none, `pitch`, `eaves`, `top`, `area`, `parapet`, `rooflights`,
`parts`, `dormers`), `lines` (a count by kind), `falls` (each `floor`, `at`, `down`, `pitch`),
`unknown` (a floor whose roof could not be worked out, with why) and `scaleBar`; `ids` lists the
rooflights. A plan with no roof to draw is refused. The top floor's plan already draws its roof's
edge dashed where it runs past the walls (LVL-29). The geometry is `roofPlan` in
`@ongrid/floorplan` (`src/geometry/roofPlan.ts`), read from the roofs `planEnvelope` lays; the
picture is the viewer's `roofPlanPicture`.

### How much fits: massing, storeys and the person's site limits

Before any wall exists, a floor may state its outline (BRF-4,
[plan-file.md](plan-file.md#a-floor-outline-before-the-walls)), and the answer measures it as it
would the walls: after the plot's lines come the storeys and each floor's gross external area,
massing marked as such, then "Site limits": the person's own `plot_coverage`, `floor_area_ratio`,
`building_height` and `parking_per_home` from the brief beside the plan
([brief.md](brief.md#the-persons-own-figures)), and the plan's set-backs edge by edge. Each says
what is used, the limit and met or not met, and how it was measured, naming the area rule: Grid
brings no limit, proposes no layout and optimises nothing. FD-1's massing, two floors of the
outline (3, 5), (15.762, 5), (18.482, 22), (3, 22) on the lab's 500 m² plot:

```text
Storeys: 2 storeys at or above the ground floor, none below it; counted by level in each building, the most of any one, a half level as a split level of the storey it stands in, from the floors that hold an outline or walls that close one.
  "Ground floor": gross external 240.07 m², massing: its outline, no walls yet.
  "First floor": gross external 240.07 m², massing: its outline, no walls yet.
Site limits, the person's own figures: theirs, not from any code or standard.
  Plot coverage: used 48.0%, your limit at most 40%: not met. Measured as the building seen from above, every floor at or above the ground floor, open outdoor space left out, inside the plot's boundary, over the plot's area: 240.07 m² over 500.00 m².
  Floor area ratio: used 0.96, your limit at most 1: met. Measured as Gross external area (…), of every floor at or above the ground floor, over the plot's area: 480.15 m² over 500.00 m².
  Building height: used 6.50 m, your limit at most 9.00 m: met. …
  Parking per home: used 0.75 spaces per home, your limit at least 1 space per home: not met. …
```

The data adds `storeys` (`above`, `below`, `storeys`, `empty`), `limits` (each `limit`, `edge`
for a set-back, `state` `met`, `missed` or `not-measured`, `used`, `allowed`, `most`, `unit`,
`rule`, `why`, `assumed`, `source`) and `brief`. The same limits are lines of the brief in every
change's answer. `grid_areas` gives the storeys too (`storeys`, and a line when a floor is
massing). The geometry is `planStoreys` and `buildingHeight` in `@ongrid/floorplan`
(`src/geometry/storeys.ts`); the limits are `siteLimits` (`packages/cli/src/quantities/limits.ts`).

## A note set aside as seen

`grid_check` answers short by default (MSG-10): the notes, what each
check looked at in counts, and one line on what `full: true` adds (the checks run
and what these checks never look at). Its data is the whole record either way.

When the person has read a note and asks to set it aside, `grid_mark_seen` marks it: the note's
`line` number and `code` as `grid_check` gave them, the person's
`reason`, and `by`, the name or role they give. An agent never guesses either, and never marks a
note the person did not ask about. The tool writes `plan.seen.json` beside the plan, never the
plan, and refuses a number that now names a note of another code. A seen note is not dealt
with: `grid_check` still lists it, under Seen, with the reason and who marked it, and lists it as
new again, saying so, as soon as one of its parts changes. Every change to the plan, and
`grid_diff`, names each seen note it made new again in its answer and in `seenNew` (MSG-29). `unmark: true` takes a mark off. The
marks file and its format are in the [result contract](result-contract.md#the-short-report-and-seen-notes).

## Review notes pinned to parts

When several agents, or an agent and people, review one plan, `grid_review_notes` keeps their
notes numbered beside it, in `plan.review.json` beside `plan.json`, never in the plan (CMD-118).

- `raise` with `by` (the name or role given; never guessed) adds the next number, open. `about`
  names the parts by id (rooms, walls, openings, floors, items); left out, the note is about the
  plan as a whole. The note keeps the version it was raised at: the plan's revision, the start
  marker (`marker`, or the newest one set at this revision) and the change in the plan's log that
  made it. A number is never given twice.
- `note` with `reply`, `status` (`open`, `answered`, `closed`) or both, and `by`, adds a step to
  that note's thread. The note's own words and who raised it never change.
- With neither, it lists the open and answered notes; `show` picks `closed` or `all`, and `about`
  keeps the notes about any of those parts. Each says whether the plan changed since it was
  raised, which of its parts changed (a room with its outline walls, an opening with its wall) and
  which are gone, in the text and in `notes[].plan_changed`, `changed` and `gone`.

Each write holds the plan file's lock, so two agents raising notes at once get two numbers. A
review file Grid can't read is refused by name and never written over. No export, sheet or
drawing reads it.

## Reporting a problem

`grid_report_problem` turns a failure an agent met into a draft issue, and sends nothing. It
reads the plan, writes nothing, and is marked read-only. The agent passes the tool it called,
the call's arguments and answer, what it expected, and the code of the result record's line the
problem is about (or the ids of the parts, `parts`), and may pass its client's name. The draft
holds:

- Grid's version, the result record's version, and the protocol version when the request names
  it (a 2026-07-28 client does; after `initialize` the server keeps nothing, so it says so);
- the call, its answer (the first 4,000 characters) and what the agent expected;
- the record's line for that code: its message, what was found and needed, and the fix; for a
  plan the command refuses, the refusal and the record that says so;
- the smallest plan that shows it: the parts the line names, in `also` or quoted in its words,
  and the parts named, with what they touch. A room brings its walls, a door or window its wall,
  and a wall named itself the walls that cross or meet it and its openings. With nothing named,
  the whole plan.

The plan and every text of the draft are cleared before they are shown. Room names are replaced
by their uses (`bedroom`, `bedroom 2`, or `room`), every id by its kind and a number
(`wall-3`, `door-2`), a floor's name by `floor 1`. A fixture's label, the trace image, the
project id, the record of how the plan was written and any field Grid does not know are left
out; only numbers and Grid's own words are kept. Paths, file names, web addresses and email
addresses in the arguments, the answer and what was expected become `<path>`, `<file>`,
`<address>` and `<email>`. What is left follows the plan's text rule. Room names and ids go into
every export, which is why they are never filed as they are
([People are kept out of the plan](plan-file.md#people-are-kept-out-of-the-plan)).

The answer holds the draft (`title`, `body`, `labels`) and `link`, the repository's issue form
with the title, the `agent-drafted` label and, when the link stays under about 8 KB, the body
filled in (`linkHasBody`). The form is `.github/ISSUE_TEMPLATE/agent-drafted.md`. The agent
shows the person the draft exactly as returned; the person opens the link and files it, or not.
An agent never files, posts or sends it.

## The guide and the plan's schema, as resources

Besides the preview page, the server offers the documentation as resources, so an agent with no
copy of the repository reads it where it reads Grid's tools (CMD-7, CMD-40):

| Resource | What it is |
|---|---|
| `grid://guide` | The [guide for agents](agent-guide.md), as markdown |
| `grid://guide/rooms` | The whole rooms grammar, by topic, each with an example ([rooms-first.md](rooms-first.md#the-whole-grammar)) |
| `grid://schema/plan` | The plan file's structure as a draft-07 JSON Schema with its format version, the same file the build writes beside the command (`plan.schema.json`) |
| `grid://docs/<page>` | Each page of the documentation, as markdown: `recipes`, `rooms-first`, `commands`, `tool-server`, `from-code`, `plan-file`, `conventions`, `brief`, `firm-standards`, `library`, `areas`, `tolerances`, `result-contract` and `languages` |

The guide and the schema are made from the code when they are read, so they say what this Grid
reads; the pages are the ones the package ships in its `docs/` folder. A host that lists
resources shows them all; a host that has none can still read the same files in the package. The
server's instructions, which carry the guide's first paragraphs word for word and point to the
guide and the schema, are sent on `initialize` as well as on `server/discover`. Some hosts show
only their first 2,048 characters, so those open with what Grid makes, the brief and the
retelling rule, room names and the guide; rooms first, units, the source of truth and the first
questions follow, and are in the guide and in `grid_write_rooms` too.

## Protocol versions

The tool server answers clients of both eras of the protocol: an older client that opens with
`initialize` (2024-11-05, 2025-03-26 and 2025-06-18), and a 2026-07-28 client that sends no
handshake, names its version in each request's `_meta` and starts with `server/discover`. A
version it does not speak is refused with the ones it does. It keeps no state between calls:
the plan file is the only state. Over HTTP ([below](#serving-over-http)) a session keeps its
project and the links to the files it wrote, and nothing else.
[Using Grid from code](from-code.md) has a Python and a Node program that talk to the server.

## Serving over HTTP

`grid mcp --http` serves the same tools, resources and protocol eras
over MCP's streamable HTTP transport instead of standard input and output (CMD-68), so one
process can serve an app's many people, or a client that does not start Grid itself. Without
`--http` the server is the stdio one, unchanged.

```bash
grid mcp --http                          # http://127.0.0.1:4179/mcp, the folder it runs in
grid mcp --http --port 0                 # any free port; the address is printed
grid mcp --http --projects /srv/plans    # a project per session: ?project=<folder>
```

- One endpoint, `/mcp`. A POST carries one JSON-RPC message (`application/json`, at most 1 MiB,
  the stdio line limit; a longer body is refused unread with 413) and is answered with
  `application/json`. A notification gets 202 and no body. GET is refused (405): the server
  sends nothing unasked, and progress notes are not sent over HTTP.
- `initialize` starts a session: the answer's `Mcp-Session-Id` header names it, and the client
  sends it back on every later request. A session id the server does not have (ended, or
  dropped after the 64 sessions it holds) gets 404, so the client starts again. DELETE with the
  header ends a session. A request with no session id, as a 2026-07-28 client sends, is served
  on its own.
- The project. Started with `--project` (or in a folder), every session and call has that one.
  Started with `--projects <folder>`, each session names its project in the endpoint's address,
  `http://127.0.0.1:4179/mcp?project=alice`, and keeps it; a call with no session names its own
  the same way. The project is a folder that already exists below the projects folder; the name
  is checked as every path Grid takes is, so `..`, an absolute path, a symbolic link out, a web
  address and the projects folder itself are refused, and every path a tool is then given stays
  inside that project. The app makes each person's folder; Grid never makes one from a name.
- Written files come back as links. Over HTTP, each file `grid_export` or `grid_sheet` wrote is
  also a `resource_link` block at the end of the answer: `name` its path in the project, its
  `mimeType`, and a `uri` on this server, `/files/<token>`, that a client fetches with a plain
  GET. The token is random and made when the call wrote the file; it serves that one file of that
  project and nothing else, and goes when its session ends. `resources/read` on the same uri, in
  that session, gives the file as `blob` (base64). Over stdio answers carry no links.
- Calls run one at a time across the server, in the order they come, so no session sees another's
  plan while it is worked out.

### Who can reach it

- It listens on `127.0.0.1`, this computer only, unless `--host` names another address. A
  loopback address (`127.0.0.1`, `::1`, `localhost`) needs nothing more. Any other address needs
  `--open-to-network` beside it, and then **anyone who can reach that address and port can use
  every tool on every project the server has**, read every plan, change it and fetch the files
  linked: there is no sign-in and no encryption. Put the server behind your app or a proxy that
  checks who is calling, on a network you trust. `0.0.0.0` and `::` (every address at once) are
  refused: name the one address.
- Every request's `Host` header must be the address and port the server listens on (for a
  loopback address, any of the three names), else 421: a web page whose name was pointed at this
  computer (DNS rebinding) is refused. An `Origin` header, which browsers send, must be `http://`
  that same address, else 403. Other clients send none.
- Nothing is published and no other service is called: the server answers only what it is sent.

## Starting the server faster

`npx -y grid-aec mcp` asks the registry whether there is a newer package on each start, which can
take several seconds of a cold start. Once the package is installed (or from a copy of the
repository after `npm run build`), a host can start the bundled file directly, which does no
lookup and starts at once:

```bash
node /path/to/grid.mjs mcp
```

The server says which Grid it is: `serverInfo.version` in both eras is the package's version, the
one `grid --version` prints, and so are `gridVersion` in the problem report and in an export's
data. A request line longer than 1 MiB is refused unread, with its `id` when the line's own top
level names one (so a client waiting for that id is answered), and null when it cannot be read.
A refusal for a path outside the project never prints the project folder's place on the disk.

## Later calls on the same plan

The server keeps the plan it read, per version, for its next calls (CMD-51,
`packages/cli/src/mcp/planCache.ts`): the plan as read, its validation and what the geometry
works out from it and keeps against its parts (`packages/floorplan/src/geometry/kept.ts`: its
index, each floor's slice, its validation, the survey the measures read), and the answer of
`grid_check` and the notes `grid_view` marks, for the same arguments in English. A second
`grid_check` of a plan of 40 floors takes a small share of the first's time. A version is the plan
file's text together with every other file its reading looked at, a fit-out's base plan and
whether its trace image is there: each call reads them again and compares the content, never a
modification time, so a change by Grid or by anything else is read afresh and no answer is about
an earlier version. A plan kept is frozen, so no call can change what another is given. The last
`PLAN_VERSIONS_KEPT` (4) versions are kept, the least recently used dropped first, and a plan that
is refused is not kept.

A change re-checks only what it touched (MSG-38,
`packages/floorplan/src/geometry/sameContent.ts`). The plan after the change is worked out once
and frozen, so the new problems, the counts to look at, the area verdict and the brief all read
one check of it. A plan's validation and its area figures are kept by the plan's content as well
as with the plan object, and so is each floor's check: a floor whose own parts the change left as
they were is given the check it had before, and the plan the last change wrote, read again for
the next one, is not checked again. A floor's check is kept this way only when it read that floor
alone: one that read another floor (a stair between two, a flat over two, a wall through floors)
is worked out again. Nothing kept changes an answer, and nothing is kept while the tolerance table
is changed for a call. A rename on a plan of 49 floors and over a thousand rooms no longer checks
every floor again.

The plan's validation is worked out when an answer first needs it, so a call refused for its
arguments is refused at once, before any geometry: a floor the plan does not have, and a measure
of `grid_measure` that needs a room (`room`, `use`, `frontage`, `fit` and `route`) without one.

A room written as a polygon whose corners, 12 or more (`polygonOnCircleCorners`), lie on one
circle within `polygonOnCircle` (docs/tolerances.md) is answered by `grid_write_rooms` with one
line saying so and the `circle <across> at x,y` that draws it round, as one curved wall instead of
many short ones.

Calls are still answered one after the other, in the order they came in: a call that works out a
large plan runs to its end before the next is answered.

## A sheet's progress

A sheet is made from the plan the call read, frozen, so what the geometry works out for its
drawings (the building's envelope, each elevation and each section) is kept with the plan in a
store of its own (`KEPT_DRAWN` in `packages/floorplan/src/geometry/kept.ts`, `KEPT_DRAWN_PER_PLAN`
answers per plan) and worked out once for the whole sheet (SHT-25). Each page's pictures are drawn
once for the PDF and its preview.

When a `grid_sheet` request's `_meta` carries a `progressToken` (a string of up to 64 characters
or a whole number), the server sends one `notifications/progress` line per page before the answer:
`progress` is the pages done, `total` the pages, and `message` "Page n of m" in the sheet's
language. A request without a token gets none.
