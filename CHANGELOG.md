# Changelog

What changed in Grid, for the people who use it. Agents have a changelog of their own, beside
the result contract in [docs/result-contract.md](docs/result-contract.md), which says what a
tool's answer holds and what may change in it. [RELEASING.md](RELEASING.md) says how a version
is cut.

A change people will notice writes its line, in plain words (what you can do now, or what works
differently), in its own file in [changes/](changes/README.md). The release step adds those
lines to "Unreleased", turns "Unreleased" into the release's section and records which versions
of the result record and the plan format it carries.

Every report Grid gives is labelled "General guidance, not your local rules". No release makes
Grid say that a plan complies with anything.

## Unreleased

## 0.1.1 (2026-12-06)

Result version 1, plan format version 1.

- Grid is listed in the official MCP Registry as `io.github.gridsh/grid-aec` (CMD-8).
- Grid's repository moved to `gridsh/grid-aec` on GitHub; the old address leads there.
  The registry name is `io.github.gridsh/grid-aec` from this release on (CMD-8).
- Claude Code, Codex and Cursor add Grid by the repository's name: its top now holds their
  marketplaces and the plugin they list, with Grid's tool server and its five skills. The lines
  are `/plugin marketplace add gridsh/grid-aec`, then `/plugin install grid@grid` (Claude
  Code), and `codex plugin marketplace add gridsh/grid-aec` (Codex) (CMD-8).
- The plugin has a manifest for Cursor too, `.cursor-plugin/plugin.json`, beside the ones for
  Claude Code and Codex (CMD-8).
- The README and `docs/from-code.md` say Grid is on npm as `grid-aec`, and no longer that it is
  not published (CMD-8).

## 0.1.0 (2026-12-05)

Result version 1, plan format version 1.

- The `LICENSE` file of the `grid-aec` package and of the bundle for Claude's desktop app now
  carries, after Grid's own licence, the licence text and copyright notice of every library built
  into Grid's command, such as three.js, React and zod. The bundle for Claude's desktop app also
  carries `canvas-licenses.txt`, the licences of every part inside the canvas that draws pictures
  and sheets (Skia, FreeType, ICU, libjpeg-turbo and about 130 Rust libraries), and `NOTICE`
  gives the credits FreeType and the Independent JPEG Group ask for (CMD-144).
- Grid's repository moved to `ongrid-labs/grid-aec` on GitHub. The plugin lines are now
  `/plugin marketplace add ongrid-labs/grid-aec` (Claude Code) and
  `codex plugin marketplace add ongrid-labs/grid-aec` (Codex) (CMD-8).
- Grid's npm package is `grid-aec`, the same name as its repository: agents start Grid with
  `npx -y grid-aec mcp`, and a program imports it with `import { checkPlan } from 'grid-aec'`.
  The commands are `grid` and `grid-aec`; `ongrid` is no longer one of them (CMD-8).
- A target mix of homes in the brief can name the document it came from and say why the drawing
  differs, as every other wish can (CMD-143).
- `grid sheet --include` says it is for a works sheet too: the works sheet already printed the
  revisions, the brief and the seen notes when asked, and its help and refusal named only the
  client, check and access sheets (CMD-143).
- `AGENTS.md` is short again: the names, a package map, the commands and the rules. The notes on
  each module, where it lives, what it holds and the test that holds it, moved word for word to
  a new page, `docs/architecture.md`, linked from the README (QAR-12).
- The pages in `docs/` and the README were read against the commands, tools and plan schema on
  main: sections whose text had landed under another heading are back in place, the command
  table lists every command (`grid write --from` and `grid tidy` among them) and the tool server's
  106 tools, and options that do not exist are no longer named (QAR-18).
- The first line of each command's help names every option it takes: `grid draw` gains
  `--labels`, `--units`, `--decimal`, `--state`, `--stack`, `--paper-scale`, `--paper` and
  `--frame`; `grid export` gains `usdz`, `--model-scale`, `--colliders` and `--date`; `grid sheet`
  gains `--layout works`, `--split` and `--date`; `grid write` `--decimal`; `grid mark` `--who` and
  `--note`; `grid diff` `--to`; `grid check` `--fail-on`; `grid serve` and `grid mcp`
  `--open-to-network`. `grid edit --help` names every verb. `grid preview --port` says 0 takes any
  free port, as it already did (QAR-19).
- `docs/tolerances.md` lists the arithmetic guards too, each with the figure Grid uses (QAR-19).
- On Windows, the files Grid says it wrote are named with `/` between folders, as on macOS and
  Linux (`Wrote exports/plan-areas.csv`). A path refused because it leads outside the project,
  given as a full path inside it, is named by its part inside the project, so the message no
  longer says where the project folder is on the disk. In the preview, quick clicks and
  shift-clicks reach Grid in the order they were made (QAR-21).
- A room placed along a rounded room's straight side, exactly as long as it, now shares that side
  in a plan the check passes when the radius is under twice the outside wall too. A 6 x 6 room
  rounded to 0.4 m is an example. Before, such a plan was refused for the curved wall's side
  crossing the wall between the rooms. A room even a little longer than the straight side is
  still refused (WRT-118).
- A room placed along a rounded room's straight side, exactly as long as it, now shares that side
  in a plan the check passes when the radius is at or below the outside wall's thickness too. A
  6 x 6 room rounded to 0.2 m with 0.2 m outside walls is an example. Before, some such plans were
  refused for the room's outline crossing itself. A room even a little longer than the straight
  side is still refused (WRT-119).
- A plan's build-ups now go through rooms text both ways: `grid describe --as rooms` writes each
  as a `buildup` line with its layers and the walls, slabs and roofs that name it, and that text
  written to another plan file gives them back. Before, a plan written from its own read-back lost
  them, and one written over the same file kept the list but lost each wall's and floor's
  reference to it (WRT-120).
- A plan's own colours for a field (the ones `grid_set_colours` keeps) now go through rooms text
  both ways: `grid describe --as rooms` writes each as a `colours` line, and that text written to
  another plan file gives them back. Before, a plan written from its own read-back into another
  file lost them (WRT-121).
- A plan's stages of the work and the walls that replace others now go through rooms text both
  ways: `grid describe --as rooms` writes each stage as a `stage` line and each pair as a
  `replace <old wall> with <new wall>` line, and that text written to another plan file gives them
  back. Before, a plan written from its own read-back lost its stages, and a wall naming the wall
  it replaces made the read-back give its whole floor in Grid's own terms (WRT-122).
- A floor left by stairs to floors you have not drawn is read that way on any floor of a plan, as long as the floors next to it (one up, one down) hold no rooms. Before, only a plan with a single floor was read so. The notice names the floor it measured.
- A ship's plan with no floor list now calls its floor "Deck", not "Ground floor". A floor you name keeps its name.
- The stages of the work are part of the plan now, not a file beside it: a copy of the plan
  carries them, the plan's history holds every change to them and undo takes one back. Stages
  kept beside a plan by an earlier version are still read, and move into the plan the next time
  they are set; the old file is left for you to delete (CMD-138).
- A new wall can say which wall it replaces (`replaces`). Grid then reads that pair as the work,
  rather than guessing from where the walls stand: in the same place it is a wall rebuilt, with the
  rooms on it kept; elsewhere the comparison of the work says the old wall is taken down and the
  new one replaces it, and the take-off lists both walls on lines of their own. The check says a `replaces` that names a wall it cannot replace (CMD-139).
- A porch, lanai or carport built along a curved wall can stand open on square posts: a post at
  each corner and as many evenly between as keep them no farther apart than the post spacing,
  measured along the curve, and the same up each side. They are drawn in plans, 3D views and
  exports like any other column.
- Say what the walls, floors and roofs are made of, layer by layer, and the agent writes it into
  the plan with a checked tool instead of editing the plan file: a name the plan does not have, or
  layers that do not add up to the wall's or slab's thickness, are refused with the reason, and
  nothing is changed (CMD-141).
- A room's ceiling can slope, with or without a roof over it: state two marks of its height (it
  rises steadily from one to the other) or three (the plane through them). The room's volume, its
  floor by headroom, its height, the section, the 3D view and the description all follow the
  slope; a stated room height becomes the flat top it stops at (LVL-57).
- A plan can now say what its walls, slabs and roofs are made of: named build-ups, each its
  layers in order with a material and a thickness. A wall names one (or takes its wall type's),
  and a floor names its slab's and its roof's. Sections draw those parts with their own layers
  instead of Grid's typical take, the take-off lists each build-up's area and every layer's
  volume, and the check says when a wall or a slab is not as thick as its build-up (SHT-65).
- Say once which colour each value of a field is drawn in, such as available green, reserved amber and sold red, and the plan keeps it: every plan picture coloured by that field uses those colours from then on, whoever draws it (VEW-139).
- A door or window line takes where its frame stands in the wall's depth: `window w1 in living
  south, centred, 1.2 wide, set inside` (also `middle`, `outside`, or `set 0.12`, that far in from
  the outside face). Reading a plan back as rooms text keeps it on the opening's line (WRT-116).
- An ellipse, smooth-curve or polyline wall has its own line: `wall oval ellipse centre 0,0 radii
  8 5 from 0 to 360`, `wall pod spline 20,0 24,1 25,5 22,8 20,0` or `wall bay polyline 8,5 5,5
  bulge 1 3,5 0,5`. Reading a plan back writes such walls with these words, and a closed oval is
  no longer left out of the reading as a wall of no length (WRT-116).
- A room whose straight side is placed against a curved room where its side curves (east of a
  round room, beside a rounded corner past its straight stretch, against a bowed side) is now
  refused with the curved room's straight stretch and a polygon that shares the curved wall,
  instead of writing a plan with crossed walls or slivers of floor no room holds (WRT-116).
- A room placed along a rounded room's straight side, exactly as long as it, now shares that side
  in a plan the check passes when the radius is at least twice the outside wall. Before, with a
  1 m radius, the plan was refused for a curved wall crossing the wall between the rooms. A room
  even a little longer than the straight side is refused, and the refusal now offers the whole
  straight side, no longer shortened by half an outside wall at each end (WRT-117).
- Ask whether a pool, a shed or an annex fits on the plot, and Grid says whether it does and
  where. It gives the distance to each edge of the boundary and to the house, each against your
  own set-backs, and draws the site plan with it in place and every distance dimensioned. A pool
  can have a deck all round it and a screen cage past the deck. A pool or shed already drawn on
  the site is measured against the set-backs too. The plan is never changed (ARE-131).
- "How far is the walk from the villa to the clubhouse?" is one question now: a route can end at
  one of the site's things (a pool, a courtyard, a clubhouse), at another building or at a room in
  it, and start from a room or a building. It is walked out of the door, along the site's paths,
  roads and steps, and in again, given in the plan's own units with a walking time. Two rooms of
  one building reached from each other only across the yard get a route too (ARE-132).
- A wall can be part of an ellipse, a smooth curve through points, or a CAD polyline with bulges.
  Grid follows it with tangent arcs within a millimetre of the true curve, so an oval hall measures
  as the ellipse does (not a few percent less, as four arcs round it did) and a free-form room is
  one wall, not a hundred arcs. Areas, lengths, take-off, plans, sections, elevations, 3D and every
  export read the curve (ARE-133).
- A plan drawing dimensions an ellipse wall by its two semi-axes from its centre, and a smooth-curve
  or polyline wall by its chord and its length along the curve. The arcs such a wall is followed by
  are no longer dimensioned or chained one by one (ARE-134).
- A plan written from rooms text now records the version of Grid that wrote it, so an area kept in a database can be traced to the release that measured it (CMD-106).
- A ramp can be marked for people (`pedestrian`) or for people and cars (`shared`). Routes and the
  way out go up and down it as they go up a stair, so the decks of a split-level car park, joined
  only by a ramp, are no longer said to have no way out. A ramp that is not marked stays a ramp for
  vehicles and joins nothing, as before.
- `grid describe --floor <floor>` now works with every length (line, rooms, walls), not only the
  walk, so one typical floor of a tall building is read without the rest. The description says
  which floors it covers (CMD-108).
- Grid now notes, as worth a look, a pier of wall narrower than 300 mm between two openings on one
  wall, and an opening whose head stands less than 150 mm under the top of its wall when a floor
  lies above. Widening a shopfront door and window until 50 mm of wall is left no longer passes in
  silence (CMD-109).
- A footprint wish can say "about 42 x 30, or less if it works": a plan drawn 37.8 x 30 now meets
  an at-most 42 x 30, where before it was missed and the line had to be explained away (CMD-110).
  The same for the footprint's area, and for at least.
- A route measured through a stair or lift room that is the only way to its end now says so, so a
  trolley route to a mezzanine aisle behind the stair is not read as one with a choice (CMD-111).
- The flats schedule gives each flat's terrace, balcony, garden and other outdoor space by kind and roofed or open, apart from its net area, and the CSV has an `outdoor m2` column (CMD-112).
- A plan with no flats now says how to make one: a `unit <name> flat "<type name>"` block in rooms text, placed with `repeat`, or the plan's `flats` list (CMD-112).
- Asking how wide each corridor is against a figure no longer means the whole accessibility
  answer: one short list gives each corridor's narrowest width from end to end and whether it is
  under your corridor width (CMD-113).
- An agent can ask Grid about a plan it holds in memory or reads from a database without saving
  it to a file first: the tools that read a plan take the plan itself, and answer as they answer
  the same plan saved as a file (CMD-114).
- Grid measures every aisle between rows of items in one go: racks in a data hall, shelving in a
  store or a library, benches in a lab. Each aisle comes with its narrowest point and what narrows
  it, whether the fronts or the backs of the items face it (between racks, a cold or a hot aisle),
  and the space at each end of each row, met or missed against your own figures (CMD-115).
- `grid diff` and `grid_diff` say a floor turned or moved whole as one line, and floors next to
  each other turned alike as one line together: a tower written again at another twist is
  `Floors "f01" to "f09" turned 1° to 9° counter-clockwise, 1° more each floor up, areas
  unchanged`, no longer every room "192.00 m² → 192.00 m²" and every wall turned. `grid diff`
  takes the plan with `--plan`, as `grid mark` does (CMD-116).
- The accessibility measurements now give, for each door, the clear floor straight out from each
  face and along the wall beside its latch edge, the face it swings towards named the pull side;
  each corridor's narrowest point with each door that swings into it open, and with all of them
  open at once; and the depth between two doors facing each other across a room, with and without
  the leaves that swing into it. Numbers only, as before (CMD-117).
- Several reviewers of one plan can keep numbered notes beside it, each with who raised it, its
  status, the rooms, walls or doors it is about and the version of the plan it was raised at.
  Replies and status changes are kept in the note's thread with who gave them, so it is always
  clear who said what, and each note says which of its parts changed since (CMD-118).
- The brief can hold where a room is from the way in, "the small bedroom at the very end on the
  left", and how big it is beside the others, "the living room is the largest room" or "the second
  bedroom smaller than the first". Each is met only when the drawing shows it, with the walk, the
  side and the areas that decide it; a room's words of place that no such wish covers are said to
  be not measured yet, so a room being there no longer reads as the whole wish (CMD-119).
- A ramp that climbs more than 40 % along its length is now named in the checks even when the plan
  states no slope, so a 72 % ramp no longer passes in silence; it is kept as drawn. A ramp that
  turns also gives the length and slope along its inner and outer edge, so the lanes of a helical
  ramp need no hand working (CMD-120).
- A floor drawn alone whose stair rooms lead to floors you have not drawn, such as one deck of a ship, is no longer told it has no door to the outside. The check says its way out goes on by the stairs and was not checked (CMD-121).
- `vessel` is a kind of building: `building vessel`, or `ship`, `boat`, `ferry`, `yacht`.
- A wish in the brief can name the document the person handed over (a listing, a brochure) and say
  why the drawing differs from it, so sizes read off a listing are no longer recorded as assumed (CMD-122).
- Ask which walls of a room are solid and what is behind them: each side of the room gives its
  doors and windows, the stretches of solid wall between them and the room behind it (a
  bathroom, a hall) or the outside, and each bed in the room says whether its head stands on a
  solid stretch, what is behind it and whether its foot faces a door (CMD-123).
- One layout tried at several sizes is one call: write its rooms text once with the values that
  change as `{{name}}`, give a table of values, and Grid writes a plan per row and one table of
  their totals (rooms, bedrooms, net and gross areas, net to gross, circulation share and what the
  check lists), also written as a CSV beside the plans (CMD-124).
- Grid's check now names a ramp between two floors that runs through a column or a wall, passes
  too low over a parking bay or too close under one, ends in a wall, stops short of or runs on
  past the doorway it meets, crosses an opening off its middle or wider than it, or ends where its
  floor has no room and is not at the ground (CMD-125).
- Comparing options now shows each option's openings by kind and by side of the building, its parking bays and its columns, so options that differ only in where their doors stand no longer look the same. Bedrooms are left out for a plan that is no home (CMD-126).
- A room named with a count of mats ("6 tatami room, to centre lines") is now counted the way it
  was written: to the middle of its walls when its name or the brief says centre lines or a
  module, and with the mat the plan states, so a textbook 6-mat room is no longer called 5.59 mats.
- The brief can hold a target for parking bays: in all, on one floor or of one kind (electric,
  accessible and so on), said met or missed by the bays drawn. The take-off now gives each
  floor's gross area per bay, so how many levels a bay target needs can be read off (CMD-128).
- `grid_schedule of=homes` counts every home once: the flats the plan lists, townhouses whose
  upper floors are in no flat, and villas and houses no flat holds. Each says whether it is a
  flat, a townhouse or a house (from the drawing, never a name), its bedrooms, type, building,
  net area and living area, grouped by kind, layout, type and building. A brief can now ask for
  a target mix of homes (`mix`: "30% two-bed", "12 townhouses"), each line met or missed (CMD-129).
- For a plan built in China, `grid_areas` gives each flat's unit floor area (its inside floor, its walls and its balconies' share) and its building area with its share of the common parts, by the names people there give them. The share is set by your shared-area coefficient, said as yours; with none, the common parts the plan draws are shared out and the answer says so. A balcony counts only by the share you state. The brief can hold a target gross area per flat, with your coefficient (CMD-130).
- A drafter's changes to the DXF or IFC Grid exported come back into the plan: `grid edit read-back --from plan.dxf` (or `grid_read_back`) matches each part by the id Grid wrote into the file and makes the drafter's moved walls, slid doors and windows, new opening sizes, moved or turned furniture, moved columns, renamed rooms and deleted doors, windows and items into Grid edits, undone in one step. What it does not read back is listed by part. `grid check` on such a file now says it is Grid's own export and points at the read-back (CMD-131).
- For a plan built in France, `grid_areas` gives the habitable area and the co-owned lot area of each flat and the floor area of each level, per level, per building and in all, each by its own measure and never one for another, each listing what it leaves out (stairs and their openings, floor under the lowest height, parking, plant rooms, cellars, rooms below the ground floor, the common parts). Grid holds none of the figures these measures turn on: the person gives the lowest height, the smallest lot and the common share, with where they come from, and a measure without its figures gives none and says which it needs (CMD-132).
- In Grid's preview you can now draw on the plan for the agent: pick Area, Line, Arrow or Note
  beside the 2D/3D buttons, type a few words if you like ("bigger here", "door here?") and draw
  on the 2D drawing. Each mark is kept beside the plan in `<plan>.marks.json`, never in the plan,
  shows the agent's answer under it, and is listed under the drawing, where you can take it out
  (CMD-133).
- In Grid's preview you can now pick Move and drag a wall, a door, a window, or a room by one of
  its sides. A ghost of the part follows the pointer; when you let go, the plan is not changed:
  the agent gets a request ("wall spine about 0.4 m east"), makes it with its usual tools and
  checks, and answers under the arrow with what changed or why it did not (CMD-134).
- A wall can be curved, curved again or made straight in one call: `grid_change_wall` with
  `bulge` curves a straight wall between its ends toward a room or the outside ("a curved glass
  front on reception, 1.5 m out"), and `bulge: 0` makes a curved wall straight (CMD-135).
- A curved wall can be made bigger or smaller round its own centre: `radius` or `offset` on
  `grid_change_wall` ("make the drum 2 m bigger"), the straight walls that end on it carried
  along their lines and the doors and windows kept in place (CMD-135).
- A room with a curved side can be split radially (`grid_split_room` with `at`), and a room built
  along a stretch of a curved wall (`grid_add_room` with `curve`), the curves cut where the new
  walls meet them (CMD-135).
- A terrace, balcony or deck can be built along a curved wall: `grid_add_room` with `curve` takes
  `outdoor`, `roofed` and `edge` (open, or a railing of a stated height) as it does on a straight
  side. The room is outdoor space, listed apart from the net and gross internal areas (CMD-136).
- A timber deck is an item now, `deck`: its width along its back, its depth to its front and its
  height the top of its boards above the ground. It is drawn in plan with its boards and its
  steps' treads, raised in 3D on its posts and, standing in the open, seen in the elevations,
  though it has no walls. `grid_measure what=deck` counts it as drawn: its board area and boards,
  its joists, its posts, each edge against the building or open, the open edges for a fascia and
  for a railing, and its steps' risers, treads and reach (CNT-77).
- A long partition can be glass beside one room and plasterboard beside the next:
  `grid_change_type` (and `grid edit type`) gives a wall type to one room's side, or to one
  stretch of a wall between the walls that meet it, and cuts the wall there (CNT-78).
- A floor written on top of a building, such as a sixth storey copied from the ground floor, now
  takes the building with it: the stair and the lift written through the old top floor rise
  through the new one, the stair goes on up with a flight to it, so its way out is checked, and
  the floor joins the building even when its floor line was written after the building's `end`
  (LVL-52).
- Writing the plan and `grid diff` say first when storeys were added or taken off: the building,
  its storeys, its height and its homes before and after (LVL-52).
- `grid_add_storey` no longer copies a wall that rises through the old top floor onto the new
  floor as well, since that wall now rises through it (LVL-52).
- A room's floor may slope: state spot levels on it (`spotLevels`, each a point and its level),
  and Grid takes the one even plane through them. A wet room falling 40 mm to its drain from a door
  at the corridor's level no longer gets a 40 mm step at the door, in the drawing, the access
  measure or the brief's step wish. The ceiling stays level, and `grid describe` says the fall and
  the room's height under the ceiling at its highest and lowest floor (LVL-53).
- A stair the plan states may be an `inclined-lift` (a car on a track up a slope, as on a hillside block) or a `stair-lift` (a chair on a rail along a stair) (`kind`). An inclined lift joins its two floors along its line on the slope: it is drawn in plan as its two rails and its car at its foot, cut in a section as a smooth track on the slope and built in 3D on its track; it is a lift, so it is never taken as a way out and never asked about its going. A stair-lift is a stair drawn with its rail along one side, and a stair in every other way (LVL-54).
- Lift rooms drawn on floor after floor, one over the other, are one lift: `grid describe` says each lift once by its name with the floors it serves (two shafts side by side were said as one run, and a stack of six rooms read as six lifts), and a brief that asks for a number of lifts is met by lifts, not by lift rooms, an inclined lift among them (LVL-54).
- A lift shaft drawn on a floor it passes without a door is no longer a room without a door: an
  express lift drawn through twenty floors says nothing on them. `grid_schedule of=lifts` gives
  the lifts' zoning table: each car's stops, the floors it passes and its travel, the banks, and
  the floors no passenger lift stops at (LVL-55).
- A loft written as a floor of its own, at a level inside the sloped roof of the floor below it (a
  cabin's sleeping loft inside its gable), is read as a loft under that roof: its walls and its
  rooms' ceilings are cut to the roof, the roof stays one whole roof over it, and the loft no longer
  stands out of the gable as a flat-roofed box in 3D, in sections, in elevations or in the exports.
  `grid check` says the floor is read so, with the ridge's height over the loft's floor, instead of
  calling it a part floor set back from the floor below. A floor inside such a roof that states a
  roof of its own, or has a wall past the roof's eaves, is not read so, and the check says why,
  naming the ridge (LVL-56).
- The plan file's JSON Schema now says what every property means, including what `at`, `length`
  and `turn` of a parking bay and the `run` of a ramp measure, so a program or an agent that reads
  it does not have to guess (MSG-46).
- Asking for furniture and fixture sizes no longer needs a plan: Grid's library and the office's library folder are listed before any room is drawn (MSG-47).
- The 3D files page has a section on how the plan's x and y become each format's axes, what an item's place, size and turn mean, and what a door's hinge and swing mean in the file (MSG-48).
- `grid describe --length front` says the home from its front door, for someone who knows it
  that way and reads no drawing: "Living, at the front, on the left. It is 5.78 m wide and
  4.77 m deep", what is in each room's front, back, left and right walls, and how you reach it,
  with no compass point and no coordinate (MSG-49).
- A check of a plan that states no place, and the brief's answer once a figure of the person's own is
  in it, now say that a firm's own minimum sizes can be kept in `firm-standards.json` beside the plan (MSG-50).
- Grid now has words in Japanese: ask for `ja` (`--lang ja`, or set `display.language` to `ja`) and the label, the room-use labels, the one floor's name (`1階`) and the words of drawings and sheets (the key, notes, facades and elevations, the title block, headings and schedules) come out in Japanese. Japanese words for a room's use (`台所`, `洋室`, `トイレ`) are read as that use. The file is a draft translation, not reviewed by a person; the sentences not yet translated are said in English.
- A plan written in French marks its doors `P1` and its windows `F1` in the schedules, on the drawings, on the sheet and in the exports; Spanish uses `P` and `V`, German `T` and `F`. English plans are unchanged (MSG-52).
- A client sheet of a plan with a site or several buildings now has a site plan page, the plot
  seen from above with every building on it, straight after the cover and ahead of the floors. `pages` in the sheet file
  sets any other order, such as `["site", "cover"]`.
- A section that cuts floors standing at different levels, with no stair or ramp stated between
  them, now says so in the list under the drawing, so a split-level house drawn as half levels
  with nothing between them no longer looks complete (SHT-56).
- An elevation's answer now says where each door and window is on the picture, how big it is, and
  how high its sill and head stand above the ground, so a window in an elevation can be pointed
  at or captioned (SHT-57).
- When a plan lists its flats, the client sheet's cover has a table of the flats with the common parts apart, a duplex's area on each level, and each floor page lists its rooms by flat with each flat's area on that floor. No figure adds a flat to the hall and the stair (SHT-58).
- A row of houses drawn on shared floors no longer reads as one block under one roof in
  elevation (SHT-59): each separating wall that meets a side and runs up every floor there is
  drawn as a party wall line up the facade and through the roof to its top, and where the top
  floor states a `parapet` the party wall rises past the roof by that much as an upstand. This
  holds for `grid draw --facade`, the sheet's elevation pages and the elevations a tool draws.
- Sections and elevations draw handrails, balustrades and guards (SHT-60). A railing may say its
  kind, `"guard": "rail"`, `"glass"` or `"solid"`, and is drawn as that guard at its height, no
  longer as a short wall. Where the plan states none but a floor is open to a drop (a gallery
  round a void, a stair's opening, a balcony's open side on an upper floor), Grid draws a 1 m rail
  of its own and the section says so. The plan file is not changed.
- A dividing line can carry a wall above a height (SHT-61): an arcade open below with a
  clerestory wall over it, a bulkhead between two open rooms. A nave rises above its aisles
  without a second floor faked over it: the section cuts the wall over the arches and the 3D view
  raises it, while the plan, the rooms and their areas read the line as open, as before. See
  "A dividing line that carries a wall above" in `docs/plan-file.md`.
- A section now draws what is inside and under its cut walls, slabs and roofs, instead of one
  solid each: cavity walls with their insulation, screed, insulation and a membrane in a slab on
  the ground, a flat roof's insulation with its falls, a sloped roof's covering along its slope,
  strip footings under the outside walls and ground beams under the inside ones, and a ceiling
  with its void under a room stated lower than its storey. The plan states no build-up, so these
  are Grid's typical take, listed under the drawing; layers too thin to read at the drawing's
  scale are left out (SHT-62).
- A floor can list the parts of its facade: a chimney stack through its roof, and on one side of
  its walls a fascia, a sign band, a pilaster, a stall riser or a louvre. The 3D view, the stills,
  the GLB and OBJ files, the elevations and the sections draw them, so a cottage gets its chimneys
  and a shopfront its fascia, piers, stall riser and louvres (SHT-63).
- Dormers are drawn in the 3D view, the GLB and OBJ files and the elevations, not only in
  sections. An elevation no longer lists them as left out.
- `grid sheet --include revisions,brief,seen` adds pages of the record kept beside the plan to a
  client, check or access sheet (SHT-64): a revision block with one row per start marker, oldest
  first, lettered A, B, C, each with its day, who set it and its note; the brief's lines against
  the drawing, met, missed, open or differing, with their counts; and the notes set aside as seen,
  each with who set it aside, the day and the reason. A sheet not asked prints none of it.
- `grid draw --labels rooms|units|none` and `grid sheet --labels` (a drawing) choose which rooms
  are labelled: every room (as before), each unit once by its name inside its largest room, or no
  room label at all. A crowded deck or a block of many flats now draws cleanly.
- On a building of more than one floor, each floor's plan picture and sheet page now gives the floor's finished floor level in its title ("First floor plan, floor level +3.200"), and each door in an outside wall carries a small mark with the level of the ground it opens onto, where the door states it, the site's slope gives it or it is the front door. A door with no known ground has no mark. A plan of one floor is titled as before (VEW-117).
- Grid draws the roof plan: every roof of the plan seen from above in one drawing, with its eaves, verges, ridges, hips and valleys, the steps between flat roofs, where a lower roof meets the walls above it, a flat roof's parapets, its rooflights and an arrow down each sloped plane with its pitch, and a key, a scale bar and the north arrow. Ask the agent for the roof plan (`grid_view kind=roof`).
- A door or window can say where it stands in the depth of its wall, flush inside, in the middle,
  flush outside or a depth from the outside face, so a deep reveal in a thick wall is drawn in the
  3D model, the plan and the facades, and the estimate gives the reveal linings outside and
  inside the frame apart (VEW-119).
- At 1:50 and larger, each wall material now has a hatch that reads apart from the others even on
  a thin wall: diagonal, crossed, squared, then closer and wider ones. The second material is no
  longer the first one's mirror image. The key lists only what the drawing shows: a hatched wall
  is keyed by its material, not also by a grey fill it is not drawn in, and a material only a low
  wall has is not keyed. The DXF now carries each wall's material hatch over its fill, as a
  pattern on its own layer, `GRID-WALLS-HATCH` (VEW-120).
- `grid export --format ifc --schema IFC4` writes an IFC4 model; left out, the file is IFC2X3 as before. Either one is now written in the plan's display length unit, as the DXF is: millimetres, centimetres, metres, or feet for a plan shown in feet and inches (areas in square feet when the plan shows them). Every wall, door, window, opening, room, fixture, column, massing floor and site is on a presentation layer named as the DXF's layer for it, from `dxf-layers.json` when the project has one, so the model lines up with a consultant's in the same layers and units. A broken `dxf-layers.json` now stops an IFC export as it stops a DXF one (VEW-121).
- Save a named view of one floor with only the annotations you choose and a turn, and draw or
  print it with `grid draw --view <name>` and `grid sheet --view <name>`: one "you are here" map
  per stair, each with its own marker and turned to its reader, text upright (VEW-122).
- `grid export --redact names,openings,doors,windows,facts,dimensions` writes a copy to share that
  leaves out what you name: the names (rooms become Room 1 and on, every part's id a plain word
  and a number, notes, labels, the address and the place left out), the doors and windows, your
  own facts and room numbers, or a DXF's dimension lines and room areas. The copy is written
  beside the whole export as `redacted.<format>` (or `<plan>-redacted.<format>` when names are
  kept), the plan file never changes, and one line says what the copy leaves out (VEW-123).
- An eye view standing in a room under a void, such as the hall at the bottom of an atrium, now keeps the floors over it and the roof: the atrium shows its whole height instead of one storey under an empty sky, the hall's ceiling is open under the void, you can look up it, and it is lit from the rooflights over it. A 3D view of such a room cuts the building at the top of the atrium, with the floors it rises through drawn solid (VEW-124).
- `grid export --format obj --profile acoustic` writes the model grouped by surface class (floor,
  riser, wall, ceiling, seating, opening, stair, column, furniture and structure), each part in
  its material from the plan's types and finishes, so it goes straight into an acoustic program
  or a renderer that reads groups as layers. A raised or sunk room's edge comes out as risers, and
  `--seats volumes` writes one seating volume per block of seats between the aisles in place of
  each seat (VEW-125).
- `grid export --format usdz` writes the plan as a USDZ, the file an iPhone or iPad opens in its
  AR view as it is: the same model as the GLB, in metres, with its materials named, and placed and
  sized with `--origin` and `--model-scale` (1:50 puts it on a table). No converting by hand
  (VEW-126).
- Placing fixtures, furniture, bays or modules, and the edits to rooms, walls and openings, can be
  tried first: the answer says what the change would do and measure, and no plan file, copy or
  change log entry is written (WRT-100).
- A room can be cut out of one corner of another room in one edit, such as a 1.2 x 1.5 m store in a hall's north-east corner, and the hall becomes an L (WRT-101).
- An id Grid refuses, or one that reads badly, can now be changed without rewriting the plan: a room's, wall's, opening's or item's id becomes the new one, and the rooms that list a wall, the doors in it, the flats that list a room, the front, notes and taped lengths all follow it. Grid refuses a new id that another part of the same kind already has (WRT-102).
- Rooms text and every edit read feet and inches as US drawings write them: `23'-7 1/2"`,
  `23'7-1/2"`, `23' 7 1/2"`, `7 1/2"` and `23'-7½"` are one length in a size, `at`, a polygon's
  points or a height, and `grid draw --section` takes its line's ends with their unit
  (`0,8'-6":30',8'-6"`) (WRT-103).
- A decimal comma in rooms text: `3,20 x 2,80` is read under `display m decimal comma` or with
  `grid write --decimal comma`, and refused with the fix otherwise (WRT-103).
- `overall living hall bed east-west 12.40` checks that a row of rooms and the walls between
  them add up to the overall taped across it, and names every size in the row when they do not
  (WRT-103).
- A door that swings both ways, such as a kitchen's door to the dining room, is a door kind of its
  own, `double-acting`: drawn with its leaf and swing on both sides of the wall, checked on both,
  and written in rooms text as `double-acting`, `double acting` or `two-way` (WRT-104).
- Rooms text reads `sliding double`, `double sliding` and `bypass` on a door or window as Grid's
  sliding kind, two leaves that slide past each other (a fusuma, a wardrobe, a patio door), instead
  of refusing them as two kinds (WRT-104).
- A wall all of glass is one line in rooms text: `glazed` on a wall line, or `edge glazed` on a
  room, makes a curtain wall or a glass partition, drawn in plan as glass and shown as glass in 3D,
  with no row of windows; a curved glass facade is one curved wall of glass (WRT-104).
- In rooms text the walls between two flats are separating walls (party walls), never inside
  walls, and the walls line gives them their own thickness: `walls outside 365mm separating 240mm
  inside 115mm`. Two flats placed side by side stand that far apart, so each flat's area to its
  party walls runs to the middle of a party wall as thick as you said. With no separating
  thickness the answer says the walls between flats took the inside walls' thickness, and how to
  give them theirs (WRT-105).
- A room named Patio, Courtyard, Terrace, Porch, Colonnade, Loggia or Balcony that its line leaves
  indoors is said in the write answer: it is drawn walled, roofed and in the floor area, and the
  answer gives the words that make it outdoor space (WRT-105).
- Rooms already written can be grouped into a flat: a `flat A1 "Flat A1" rooms living-a1 bed-a1`
  line in rooms text, or the new tool `grid_group_flat` on a plan already written. Each flat then
  has its area, to its party walls and with its outdoor space, in `grid_areas` (WRT-105).
- In rooms text, `rest` on a room line makes it the floor its other rooms leave: `room open "Open
  plan" office rest` is everything inside the box round the floor's rooms (or the outline its line
  gives, `20 x 12 at 0,0 rest`) less each room and the wall round it. A meeting room standing free
  in the middle is a hole in it, walled all round. No more working out a many-cornered polygon by
  hand round every enclosed room (WRT-106).
- A cupboard under the stairs is one line: `room cupb "Cupboard" storage under stair` puts it under
  the high end of the straight stair laid in its room, its floor counted as its own, its walls
  sloping up under the flight, and the stair room above left whole (WRT-106).
- A chimney breast, a boxed riser or a pier is one line: `projection cb "Chimney breast" in front
  east, centred, 1.2 wide, 0.4 deep through first` stands it against the room's face. It is drawn,
  taken off the room's area and out of a corridor's clear width, and the wall behind it, a party
  wall too, stays one wall (WRT-106).
- A room, door or window line in rooms text can end with where its figures came from: `room bed
  "Bedroom" bedroom 3 x 4 east of living assumed`, or `door d1 ... 0.9 wide measured width within
  0.005`. A `mark` line marks any part by id, and the new `grid_mark_source` tool marks a plan
  already written. What is assumed is drawn dashed in the working look and listed by `grid check` to
  confirm, as it already was for marks written by hand (WRT-107).
- Rooms and ways that need to be accessible can be written: `accessible` at the end of a room line,
  `accessible bath bed1`, or `route accessible from bed1 to bath`, and the new
  `grid_mark_accessible` tool marks them on a plan already written, so `grid_measure what=access`
  measures them instead of every room (WRT-107).
- More of a site survey can be kept: a room's height (`taped kitchen height 2.45`), an angle at a
  corner (`taped kitchen angle sw 90`), a side along a wall's outside face, past every room on it
  (`taped kitchen south outside 12.4`), and an overall across two faces of one room or two (`taped
  overall kitchen west to living east outside 9.8`). Each keeps the unit it was written in, and every
  check sets it against the drawing (WRT-107).
- An extension across a side of the house is one request: `grid_add_extension` (`grid edit
  extend`) takes the side, the depth and, when it is not the full width between the party walls,
  the width. The party walls are carried out to the new end wall, the old wall is knocked through
  or kept, the new walls take their own thickness and the extension gets its own roof, with no new
  problem in the drawing. A width that does not fit says which end runs past and by how much
  (WRT-108).
- A serving hatch between two rooms, such as a reception's hatch onto its back office, is a window
  kind of its own, `hatch`: written `hatch h1 between reception and office, 2 from south, 1.2 wide,
  sill 0.9, head 1.5`, drawn with its jambs and its board and no glass, and no longer warned as a
  window between rooms (WRT-109).
- Doors, windows or openings repeated along a room's side are one line of rooms text, `pattern dock
  in wh south, 60 doors 3 x 3.2, margins 1`, or one call of `grid_add_opening` with `count` or
  `every`; the pattern follows its room's side when the walls are written again (WRT-109).
- A window's top can follow the roof: `height to roof` on a window line makes gable glazing from the
  floor to the ridge one window, drawn in 3D and in elevation in its true shape, its glazed area that
  shape's (WRT-109).
- A room can be added to a large plan, or one line of it changed, without the whole rooms text
  sent again: `grid_write_rooms` with `mode=append` adds the lines given and `mode=patch` also
  puts each line that names a part already there in place of its line, keeping every other line
  (WRT-110).
- `grid_describe as=rooms` reads one floor (`floor=`) or one room and the lines that name it
  (`room=`), and gives the rooms text line by line, never again as one long escaped string
  (WRT-110).
- One house type in several layouts is written once, as a flat type with variants (`variant 2bed`,
  `variant 3bed` inside the unit), placed as `villa.3bed`, and counted as one product with its
  variants in the flat schedule (WRT-110).
- A typical home can be started from its kind and size, such as a two-storey townhouse 20 ft wide
  with two bedrooms, two and a half bathrooms and a one-car garage at the front, and several in
  one call: each is written as rooms text beside its plan to change and write again (WRT-110).
- A modular building can be planned on its module grid in rooms text: `module 3.6 x 12` (with
  where it starts, how far it is turned and whether rooms measure to the walls' centre lines or the
  outer envelope), rooms sized in modules and placed on its crossings, their inside sizes worked out
  from the walls. Writing the plan counts the modules each room takes and, per floor, the modules
  used and empty, says a room whose side is off the grid, and draws the grid (WRT-111).
- A room can stand free inside another, away from its walls, such as a booth in an exhibition hall
  (`room b "Booth A1" - 3 x 3 in hall at 4,3`), and rows of numbered stands are laid out in one line
  with their aisles (`stands 3x3 row A 6 east at 4,3 aisle 3`). Each is a zone of the hall, so the
  hall stays one room for routes, labels and counts; the stands are counted per floor and the hall's
  circulation is its floor less its stands (WRT-111).
- A first layout from the brief can fill a stated outline: the brief's footprint, an outline given
  with the call (`3 x 12`, `70 m2`, `9 x 7 inside`) or the plot less its set-backs. A narrow
  townhouse of a fixed width, or a flat known only by its area, is laid out to fit, in one row
  through its depth, one row along a hall or two rows either side of it, and the answer lists each
  room's area asked and drawn. With a planning module (such as 0.91), every wall between rooms
  stands on the module's lines, and the hall is the fewest whole modules that leave it as wide as
  a hall Grid adds (WRT-112).
- A unit can be repeated along a line or a curve, each placement turned with it, and cut to an
  outline such as a hull that tapers: each cabin keeps its bath, doors, window and flat, its
  outside wall stands on the outline, and the answer lists each placement's area and which were
  cut (WRT-112).
- A first layout from the brief keeps the footprint it is given, its width east-west, also when
  the footprint is one side and an area. When one room is the main space (a shop's sales floor,
  at least as large as the other rooms together) and the brief names no corridor, every other room
  stands along it and opens off it, and no hall is added. A hall or spare room Grid adds is named
  in the plan's language (`Pasillo`), a room that must hold a turning circle (its own, the brief's
  figure, or an accessible toilet by its name) is never drawn narrower than it, and ids drop
  accents (`almacen`, not `almace-n`) (WRT-113).
- A shopfront is one door: a glazed screen holding its leaf where you say, with a stall riser and
  a transom (`door sf in shop south, centred, 6 wide, height 2.8, shopfront, part 1 x 2.2 at 1.5
  from west, riser 0.5, ...`). It is drawn as one frame in plan, elevation and 3D and counted once
  in every schedule (WRT-113).
- A room can wrap a curved neighbour: `room foyer "Foyer" reception wraps hall depth 12` is a band
  round the hall one wall off it, sharing its curved walls, kept to a sector with `from` and
  `sweep` or cut open by the rooms written before it; and a polygon's edge can follow a room with
  `follows <room>` between two points (WRT-113).
- A polygon room's corners can be rounded: `polygon 0,0 20,0 20,12 0,12 corners round 4` gives
  every corner an arc of 4 m, drawn and built as curved walls (WRT-114).
- A room can go round another, with a hole in it: `room plate "Floor plate" office 30 x 20 at 0,0
  around core` is the plate less the core and the wall round it. When a core is written inside a
  plate without it, the refusal now says to write `around core` (WRT-114).
- A curved or helical ramp is drawn as true arcs, its edges and middle line, with its up arrow; on
  each floor the turn nearest it is solid and the others dashed, so two levels' turns no longer
  draw as a sawtooth on top of each other. Write one by its centre, its two radii and its sweep:
  `ramp c from b1 to g, curved centre 42,10 radius 6 to 10, sweep 270, clockwise` (WRT-114).
- Sizes from a viewing can be written as they are: a `rough` line takes them as near, not exact.
  Small gaps and overlaps between rooms are taken into the rooms, a hall is stretched to reach
  the rooms off it, and a space no room fills becomes an unknown area instead of a refusal or a
  made-up room. The answer says every change: "'hall' drawn 7.40 m north-south, you said 5.50 m"
  (WRT-115).
- Rooms can be placed as a listing places them: `front of <room>`, `back of <room>`, `between
  <room> and <room>` and `off <room>` (WRT-115).
- A room can be written from its survey: a `survey` block with its sides in order, its diagonals
  and its angles. Grid places it by a best fit of every reading, says how far each reading is
  from the fit and where the readings fail to close, and keeps them as the room's taped lengths
  (WRT-115).
- A height limit in the brief is now checked against every building of the site, each met or
  missed with its margin ("0.90 m over", "2.35 m to spare"), so a second building as tall as the
  tallest is named too. The limit can say what it is measured from (a level, the road crown, or
  the average finished ground round each building) without changing the site's ground, and the
  limit is drawn dashed on elevations and sections (ARE-100).
- A walk through several rooms in a set order, such as a gallery visit or the rooms of a clinic in the order a patient is seen, is one measure now: the whole walked length, each leg's length, and a note of any leg that goes through a room before its turn (ARE-101).
- Costing a change now prices the slab and the roof of an extension, a new storey or an
  outbuilding, and their removal for a building taken down; a storey built on a roof strips the
  part of the old roof under it. A room made of old rooms knocked into one is priced as new floor
  only where a wall stood, unless it names a new floor finish (ARE-102).
- `grid_measure what=separation` says whether two zones of a building are kept apart except
  through a named room, such as a dirty side and a clean side through a decontamination lobby
  (ARE-103). It lists every door between the zones and every way from the one to the other that
  does not pass the room, fewest doors first, including a way out of one door and back in by
  another, or says there is none. A room's zone is its fact `zone` (`facts zone=dirty` in rooms
  text, or `grid_set_facts`); a door with the fact `one way`, naming the room it leads into, is
  passed in that direction only.
- A door can be marked locked, out of use or exit only, and in use again, without taking it out
  of the plan: close a stair for works by its doors and open it again later. Routes, the
  walk-through and the way-out check follow it, and a route says which doors it went round
  (ARE-104).
- Ask how many people can pray in a hall, how many seats fit on pews or how many desks fit a
  zone, and Grid counts the places a module fits on the room's floor, in rows facing a wall or a
  compass bearing, clear of fixtures and columns, row by row (ARE-105).
- Grid measures the straight line through a door, window or opening: what it passes, the wall it
  ends on, and how much of each door or window across from it overlaps and is seen straight
  through. A brief can keep one opening out of line with another, such as the front door and the
  balcony door, or ask for two in line (ARE-106).
- Ask for the way from one room to another that keeps out of a room, every room of a use or
  every room of a zone, or that keeps to the corridors, and see the way it would have taken
  otherwise; and ask for several routes at once with the rooms two or more of them pass through,
  such as where walk-ins cross the ambulance route (ARE-107).
- Grid counts a hotel's keys: one per flat the plan lists (a villa, a suite, a serviced flat),
  unless its flat type states another number, such as two for a suite with a lock-off room. The
  flat schedule gives the keys in all and per type, each type with its net and outdoor area, and
  the cover of a hotel's sheet leads with its keys (ARE-108).
- A bedroom named or typed as a staff or back-of-house room ("Staff accommodation", "BOH
  dormitory") is no guest's bedroom: it is left out of the flats' bedrooms and the sheet cover's
  bedrooms and guest rooms, and the flat schedule names it (ARE-108).
- Grid reads a length typed in shaku or ken (`9 shaku`, `3ken`, `9尺`, `3間`), and a plan can show
  its areas in tsubo, or in jo counted by a mat you name: kyoma, chukyoma, edoma, danchi, the
  1.62 m² property listings count a jo at, or a size of your own. Room labels, area answers and
  the sheet's area tables then read `6.0 jo` or `4.92 tsubo`; answers keep the square metres
  beside them (ARE-109).
- Asking what is still unsure now finds the answer when Grid only reads the plan: the description
  and the check say a brief is kept beside it, what it leaves open and which lines were assumed,
  for you to confirm (ARE-110).
- The room schedule can give each room's frontage: how much of its outline lies against each
  neighbouring room and how much faces the outside, for a unit schedule (ARE-111).
- A hall or a whole building for gathering that has a single door out no longer passes without a
  word: `grid_measure what=exits` says how many ways out each floor of an assembly building and
  each large hall has, the walk to them from the farthest point, and, with one way out, asks you
  to check the number of ways out against the code that applies where the building stands. Grid
  names no figure of any code (ARE-113).
- Ask for the volume of a room, a floor or the whole building and Grid gives it: each room's floor
  times the clear height over it, up to its ceiling or the underside of a flat or sloped roof,
  with the solid under a raised floor such as a stage taken off, and the rule it follows (ARE-114).
- A garden, yard or terrace where people gather in an emergency now counts as a way out: stand an
  assembly point in it and a door from a room into it ends a route to outside and counts in the
  way-out check, so a sleep room's nearest way out can be the garden door and not the far corridor
  exit (ARE-115).
- For a plan built in Germany, Austria or Switzerland, `grid_areas` gives the gross area to the outside face of the walls first, then the one to the inside face, where it gave the inside face alone, and leads with the area table people there quote: gross, construction, net room floor and its usable, technical and circulation parts by room use, per floor and in all, by the names people there give them, with the document those names come from named (ARE-116).
- Grid gives the floor a person can walk on: each room's floor joined to the next through the
  doors and openings a person passes, less the walls and the fixtures, furniture and columns
  standing on it, as polygons in metres for each floor, and as a mesh in the 3D model for a
  walk-through or a game engine (`grid export --format glb --walkable`). On a hall and a bedroom of
  3.0 m by 3.0 m with a door between them and a 2.0 m sofa, it is one piece of 16.38 m² (ARE-117).
- Grid's check now names a parking bay that reaches into a wall, stands on a column, stands in
  front of a door or a doorless opening, stands in a room that is not for parking, or stands
  outside the car park (ARE-118).
- Bays can be found and counted like the other parts of a plan, by their number, their kind and
  the room they stand in, and measured from: "the EV bays", "bays of each kind", "how far is bay
  12 from the stair door" (ARE-118).
- The brief can now hold how many fixtures each room has ("three WCs and three basins"), a door from each room to a named room or outdoor space ("a garden door from every group room"), the highest window sill for some rooms or uses, and how many people each room is for, with the area per person and one fixture per so many people. Each is measured against the drawing after every change (ARE-119).
- A building of mixed use is measured per kind: ask for the areas by kind of building (each floor's stated kind) or by zone (each room's zone fact) and each gets its net by use, gross internal and gross external area, with the shared stair, lift and plant rooms listed apart and shared out by a stated rule. A client sheet's cover tables the areas by kind when the floors state more than one (ARE-120).
- `grid_measure what=sight` says what a place sees: from a staff base, a desk or a point, each
  bed, room or zone named (or every item of a kind, such as every bed) with the share of it seen,
  whether it is seen whole from one point and from how much of the place, and the wall, door,
  window or column that hides the rest, with the count seen whole, in part and not at all, and a
  plan picture that shades the floor seen. Walls block sight, glazing does not, and a door only
  lets it through when its type is glazed (ARE-121).
- The brief keeps a total area as your own figure, `plan_gross_area`: about this gross internal or gross external area of the whole plan, within a tolerance. Its line says what you asked, what is drawn, how far short or over it is, and how much of the drawn floor goes to the walls, the circulation and floor no room claims beyond the rooms (ARE-122).
- Ask what falls short of your own figures and you get one list: each door, corridor or room that
  misses the brief, with its floor, what was measured, your figure, how far short it is and where
  it is on the drawing. The accessibility measurements and the brief now give the same verdict on
  every door and corridor (ARE-123).
- Ask for the wall panels of a timber-frame or panelised kit at your panel width: Grid lays every wall run in whole and cut panels by the corner rule you choose, marks each panel with its width, height and openings, names the walls off the module and gives the panel schedule as a spreadsheet (ARE-124).
- Ask for the mix of a self-storage building, a hotel, a serviced office or an exhibition hall and
  get it in the building's words: so many units, keys, suites or stands of each type, each type's
  share, its area in all and on average, and how many stand on each floor, as text or CSV. The
  units come from the plan's flats list, else from the rooms that state their type. Bedrooms are
  said only for homes: the flat schedule and the comparison of a plan that says it is not homes
  no longer say "0 bedrooms" (ARE-125).
- A plan of one flat now gets its area to the middle of its party walls without a flats list
  (ARE-126).
- `grid_measure what=loop` gives how long one lap of a ring of rooms is (a ward corridor round a
  staff base, a gallery round a courtyard), `what=deadends` how far each room's occupants walk
  before a second way out opens to them, with the walk to the nearest and the second way out, and
  `what=carry` whether a bed, a stretcher or a coffin of a given length and width gets through
  every door on its way, turned or sideways, with the longest that would. All are measures, with
  no code's figure set against them (ARE-127).
- When Grid finds no way from one room to another, it now says why: nothing joins them inside, they
  are in different buildings, or one room is reached only from outside. It names the door out of
  the first room and the door in to the second.
- A street front drawn as a run of short edges (a plot on a bend, a crescent) is one frontage:
  the site measure, the site limits and the check name it once, at its nearest edge, with its
  length along the run, instead of once per edge. A plan that gives the site's latitude and
  longitude without an origin is placed on the earth from (0, 0) in the IFC instead of losing
  them. North may be given as a true-north bearing, clockwise. A large plan drawn from the origin
  (a kilometre-long terminal) is no longer asked whether it has a unit error. A massing plan is
  told once that it is massing, and its floors are no longer listed as not checked for their kind
  of building. A tree's canopy is said everywhere to be its crown's width across, its diameter
  (ARE-129).
- A building that stands in a pond or lake now gets a note in the check, with how much of its
  footprint is in the water. A deck, jetty or terrace that is meant to stand over the water can be
  marked as standing on piles, and is then left alone (ARE-130).
- A vehicle lane is a thing of its own on the site, never a room between thin walls: a centre
  line with its width, one-way or two-way, and the length of the vehicle it queues; a stop line
  or lane line painted on the ground is a marking. `grid_measure what=lanes` gives each lane's
  length and how many vehicles it holds nose to tail, the lane metres and vehicles in all, and
  the way a vehicle drives from one lane to another, so a marshalling yard's or lorry park's
  queueing space is never counted by hand (ARE-89).
- A garden on a slope is drawn as it is built: each site thing may state its level (a sunken
  terrace, a deck, a lawn, a path) and the ground is cut or filled to it; steps and a ramp join
  two outdoor levels, with the steps' risers worked out as a stair's and the ramp's slope; a
  retaining wall states the ground either side and the ground steps down at it; a pool has a
  depth. The plan marks each spot level and level, the section draws the ground through them,
  names each site thing it crosses and draws a pool as a hollow, and a full-height gap in a low
  wall is a way through, no longer "too small for a person" (ARE-90).
- A plan can name the levels its site is designed against: the street's crown, your design flood
  level, the grade or any other level you work to, with your own names, in your own survey
  reference ("NAVD88") if you give one. Every floor's finished floor is said against each of
  them in the plan's own units, a floor below your flood level is noted, and the elevations draw
  each datum as a dashed line marked with its level and name. Grid never supplies a flood level
  (ARE-91).
- A building still in massing (floors with an outline and no walls) is drawn in 3D as solid
  blocks, storey by storey, and the 3D view and its stills frame every floor outline, so a site of
  massing alone is no longer an empty picture and a wide outline is no longer cut off. A new tool,
  `grid_shape_outline`, moves, turns and resizes the outlines of all a building's floors at once
  (ARE-92).
- A door can say the level of the ground it opens onto, so a hillside house entered from the
  street on its top floor, or a stepped block entered at its top and its bottom, has its street
  doors taken as ways out instead of doors in mid-air. The door named as the front door is where
  the walk-through, the access routes and the way-out check start, on whatever floor it is
  (ARE-93).
- Asking how far a villa, a room or a wall is from the beach, a fence, a pool or the plot's south
  edge now gives one figure, whatever floor the room is on. An edge of the plot is named by the way
  it faces ("the south edge") or by its number (ARE-94).
- A community of lots can be written in a call or two: each lot a shape on the site with its id,
  its status, type and view in your words and any fact of your own, and a house plan of the
  project placed on it by reference, turned or mirrored. Rows of equal lots along a road are set
  out in one go. Lots are never rooms: no walls, and no ground between them to fill. Each house's
  figures (storeys, bedrooms, net and gross internal area, footprint and the share of the lot it
  covers) roll up per lot and by status and type, and the site plan draws every lot with its name
  and status (ARE-95).
- A rule that counts part of a balcony or terrace can now be added to the gross areas instead of
  the net, and taken of the outdoor space's outline (its floor with the whole of each wall it
  lies on) instead of its floor inside the walls. A balcony of 5.32 m² inside its walls that is
  6.54 m² to its outline counts half of 6.54 m² when you ask for that. The share is still given
  beside the figure, never in it, and said as your rule (ARE-96).
- The area by headroom under a sloped ceiling can be asked at the height a person counts, such as
  1.80 m, and the answer says which heights it used.
- The walk from every bedroom to the lounge and the staff base, from each studio to its nearest
  kitchen, or from every room of a floor to the nearest way out is now one table from one call:
  from, to, how far it is walked, the narrowest door on the way and what it goes through, also as
  CSV and as a picture with each route drawn as an arrow with its length. Your own longest walk
  ("at most 45 m") is set against every row and said as your figure.
- The brief takes "every bedroom within 25 m walk of a staff base" (or of the nearest way out),
  and says after every change whether every room is, the longest walk and the rooms over it.
- A route can now be walked on the floor that is actually free: round racks, counters, columns
  and walls standing in a room, from or to any door, opening or point, by the shortest line, with
  the line itself, every doorway and every step on it. The nearest way out is the nearest by that
  walk. A step limit leaves out doorways a robot cannot climb. A room can be walked along its
  walls at an offset, the rooms and doors of a plan come as one map, and a plan picture can draw
  a route (ARE-99).
- A site of a few hundred buildings is measured in seconds: `grid_areas` and `grid_measure
  what=site` no longer take longer and longer as the floors grow. On a site of more than 12
  buildings, the site answer gives each building in one line (its area seen from above, the edge
  of the plot it comes nearest, its face nearest what stands in front of it and the building
  nearest it) instead of a line for every face and every pair of buildings (CMD-100).
- Keep a document's access or small-home figures (door and corridor widths, turning space, a step at a door, ceiling heights, exit doors), each with its edition and clause, in a figure pack beside the plan, and `grid measure figures` sets them against the plan, each said as "not yet checked" until a named person has checked it against the document; a small-home pack runs only where the plan's address names an area that adopted it (CMD-101).
- A route asked for a body of a given width, such as a wheelchair, no longer answers that it
  "gets through" into a stair as if the stair were a room. It says the way ends in a stair, or
  runs through one, and that a body this wide is followed on its floor only: the stair's width
  is not measured. A refuge mark standing in a room on the way, a stair's landing or any room,
  ends the route there, and the answer says so (CMD-102).
- "Which rooms get the sun" now lists the roof lights over each room, with their area against the
  room's floor, beside its windows. A room lit only from its roof no longer reads as having no
  light at all (CMD-103).
- Asking whether something fits a room now also tells you the space round it where it stands,
  on each side, the largest shape of the same proportions the room takes, and how wide each doorway
  on the way out is for something as wide as it (CMD-104).
- When a short wall stands free in a room, Grid now says a pier, a post or a column is a column
  (it takes its floor off the room itself), and keeps "a room marked inside" for a pod or a
  cupboard that is a room in its own right (CMD-105).
- A pressure cascade, or any figure that matters between two rooms, is read door by door without
  joining the rooms by hand: ask for each door the room it opens from, the room it opens into, the
  value on each side and the difference into less from, and find or count the doors by it ("the
  doors where the pressure steps up by less than 10"). The door schedule gives the same, door by
  door with its direction, in its text and its CSV (CMD-74). A door whose swing the plan does not
  state has no direction, and Grid does not guess one.
- The parts of one large open room, a lounge's bar, dining and window seats or an open office's
  quiet zone, can be marked as zones without drawing a wall: by their corners, or as a strip
  along one side of the room by its depth or its share of the floor. Each is measured, its seats
  and desks counted, coloured by its use and named on the drawing, while the room keeps its area
  and the totals count its floor once (CMD-75).
- Grid finds the rooms, flats and units that repeat and groups them into types the same in size,
  use, openings and finishes, named the same way every time, with how many of each are on each
  floor and where each one is: ask for module types or the studios by size per floor and get one
  answer, not one made up from room names (CMD-76).
- Wherever you name a room, its number works: "rename 2.04", "measure 2.04", "view cropped to
  2.04". A room's name works too when no other room has it. A number or name that fits several
  rooms is refused with the rooms listed as `2.04 Open office Marketing (r204)`, and one that
  fits none is refused with the nearest rooms listed the same way (CMD-77).
- The room schedule's CSV keeps the numbers the plan states in its `number` column and Grid's own
  running count in a `count` column beside it, so the two are no longer mixed in one column. A
  plan that states no room number has the schedule it had (CMD-77).
- The window and door table of a survey against a proposal comes in one call: each opening paired
  by where it stands, its existing and proposed size and sill, its hole area before and after,
  the change and whether it is kept, widened, narrowed, new, reopened, blocked or removed, with
  totals for each face of the building, each room and the whole plan, as text or CSV. The check
  sheet of a plan with phases ends with the same table (CMD-78).
- A long plan can be divided into zones by lines across it in one step, such as fire zones every
  40 m along a ship's deck: the rooms a line runs through are split on it with a door, the walls
  on the lines are marked bulkheads with their doors as fire doors, and every room is given its
  zone, so rooms and areas are counted by zone at once (CMD-79).
- Comparing options now holds them all to one brief: each wish is met or missed per option, each
  option has its count, and an option whose copy of the brief has drifted is named with the
  wishes it lacks and adds (CMD-80).
- `grid mark --list` says which markers a plan keeps, when each was set, who set it and why,
  without printing the plans they hold (CMD-81).
- `grid mark <name>` on a name the plan already has, `start` included, now stops and says when
  that marker was set and by whom, instead of replacing it. `grid mark <name> --replace` puts the
  plan as it is now in its place; another name keeps both.
- Work done in stages is one plan: name the stages in order with their days, say which stage
  builds a part and which takes it out, and read each stage on its own: its area, its
  drawings, what it builds and takes out, and what it changes. A part one stage builds and a
  later one takes out is temporary. The plan's existing, demolished and new parts are the first
  stage, so a second stage's work no longer mixes into the first's (CMD-82).
- The first time Grid changes a plan that already exists, it keeps the plan as it was just before
  as the marker `start`, so "what changed since we started" has an answer without anyone setting a
  marker first. A marker you set yourself is never replaced, and nothing rolls off to make room
  for it (CMD-83).
- `grid diff <proposal.json> --against <survey.json>` compares two plan files the way it compares a
  plan with a start marker: rooms paired by place, issues first, the verdict and each change, and
  the picture with `--picture`. Use it instead of `grid compare` when a survey and a proposal are two
  files (CMD-84).
- A fit-out can now change the shell it is fitted out in without touching the shell's file: widen
  or take out a base door, demolish or move a base wall, knock two base rooms into one. The change
  is written into the fit-out as its own work (the old door kept as demolished, the new one new),
  and the base plan stays exactly as the earlier phase left it (CMD-85).
- A base plan may be a fit-out on a base of its own, so phase 3 can stand on phase 2 on phase 1. A
  chain of bases that comes back to a plan in it is refused.
- The base's rooms are read into the fit-out as existing, so a fit-out states only the rooms it
  changes. A fit-out that states every base room, under the base's ids or its own, reads as before.
- `grid diff --against <drawing.dxf|.ifc>` lists the rooms, walls and openings of the plan that
  differ from a drawing by more than a distance (`--within`, 0.02 m unless given), by their rooms
  ("the wall between Kitchen and Hall stands 0.10 m north of where the drawing has it"), and
  `--picture` draws the plan pale with the drawing over it in blue and each difference ringed and
  numbered. A survey checked against its plan, or a drafter's changed drawing, needs no script of
  its own (CMD-86).
- A survey can record a window or door that was blocked up: the fact `blocked: true` on it (and
  `infill: recessed` when the filling is set back). It is drawn as the wall with a dashed outline
  in the plan and in elevation, counts as no glass and no way through, and is left out of the door
  and window schedules by type. On a plan with phases, reopening it with `grid_set_facts` is work:
  the change take-off counts its infill taken out and a new window, never a window demolished
  (CMD-87).
- A wall can be taken down and rebuilt in its place, thicker or like for like, in one step:
  `grid edit rebuild --wall w-rear --thickness 0.3`. It stands before and after the work, so the
  rooms on it stay existing, keep their ids and stay in every check and area; plans draw it new
  over its old faces, dashed; the comparison before and after the work says "taken down and
  rebuilt in its place, from 0.20 to 0.30 m thick"; and the take-off lists the wall taken down
  and the wall rebuilt by thickness, with no floor to make good where it stood (CMD-88). A plan
  that already holds a demolished wall and a new one in its place reads the same way, and so does
  a plan written from a before and an after where a wall only got thicker.
- Comparing two options now says what the mix gained and lost: how many lettable rooms of each
  type (the firm's room type, else the use and size) before and after, the rooms in all and the
  lettable area before and after, the same figures as the options table. A room of one name that
  changed a lot in size and stands somewhere else is listed as taken out and a new room, so small
  stores swapped for larger ones no longer read as stores that grew (CMD-89).
- A design made in several sizes is held once: one rooms text with `$width`, `$depth` or any
  other name where a figure changes with the size, the sizes with their figures, and the wall,
  door and window types every size shares, in `<name>.sizes.json` beside the plans. One call
  writes every size's plan from it, and one change to a type, such as the cabin window made
  1.4 m wide, reaches every size in one call, where before it was one change in each plan. Every
  write gives one take-off table across the sizes and what changed in each. A size changed by
  hand since the design wrote it is never written over unless you say so (CMD-90,
  `docs/sizes.md`).
- Many rooms change in one go: knocked into one, each split, a side of each moved, each given a
  new use or name, or numbered in turn (101, 102 ... from west to east), picked by id or by what
  they are, as a search picks them. Many doors or windows take the same change in one go too.
  Each such change is undone in one step (CMD-91).
- A change no longer repeats every line of the brief: it lists the lines it moved and the lines
  missed, and counts the rest (CMD-91).
- A floor can be added on top of any plan, laid out like one of its floors, not only on a plan
  that records its buildings (CMD-91).
- The picture of options side by side marks the rooms that moved, the rooms that serve another use
  than in the first option (a kitchen and a toilet that swapped places) and the rooms one option
  lacks, each in its own colour with a label, a caption under each option naming them, and one line
  over the sheet saying which options are compared with which and what the colours mean. Each
  option's letter has its own row above its drawing (CMD-92).
- The written comparison no longer lists a door or window whose size reads the same on both sides,
  or a door that opens into the same room as before, and no longer says "0 bedrooms, 0 beds" of an
  option with none (CMD-92).
- Moving one side of a room can now move only that room's part of a wall it shares with other
  rooms on the same side: the wall is cut where the room ends and the step is closed by the wall
  there, so the hall behind the kitchen's wall keeps its size (CMD-93).
- A plain side move that grows or shrinks other rooms along the same wall now names them (CMD-93).
- Two rooms of different sizes knock into one L-shaped room wherever they share part of a wall,
  and a merge refused because two rooms share no wall names only the rooms that really share one
  with the first (CMD-93).
- "Area per department per floor" and "square metres per seat" are one question: `grid_count`
  splits each group by a second field (`then_by`) and divides each sum by the group's total of
  another (`per`). A sum that meets text, such as a head count of "TBC", names it (CMD-94).
- How many people sit in each room, and on each floor, is the new field `occupants`, counted from
  the occupancy file beside the plan; no name leaves that file (CMD-94).
- A date written as 2026-05-01 is compared as a date: `moved in < 2026-06-01` (CMD-94).
- Two rooms that state the same number are a note of `grid check`, worth a look (CMD-94).
- `grid draw --colour department` colours the plan by any field or fact, as `grid_view` does, and
  `grid_view colour=finish` tints rooms by their floor finish, as `grid draw` does. A field of
  numbers is coloured on a ramp from light to dark, its key in value order (CMD-94).
- A description says parts that repeat once: "60 doors 3 m wide to outside, S side at 4 m centres",
  "111 of 0.4 × 0.4 m on a grid of 37 by 3 at 6 × 5 m centres", and the parking bays by size,
  "By size: 120 of 2.5 × 5 m, 80 of 3.5 × 15 m". Four or more alike are grouped; fewer are listed
  one by one as before (CMD-95).
- The free floor now takes off the furniture placed in the plan (sofas, tables, chairs, beds,
  desks) as well as the fixtures, so a furnished lounge no longer reads almost all free. The
  floor the furniture takes is given apart, with the free floor as it would be with the furniture
  left in, and the line names what was taken off, counted by kind. A rug takes none.
- Asking whether a 1.2 m way stays clear past the furniture now reads plainly: the answer names
  the fixtures, furniture and columns it kept clear of and never says the plan holds no furniture
  when it does (CMD-96).
- A room marked give-or-take (a `tolerance` on the whole room in the plan's `marks`) now has its
  area given as a range, and so do the gross areas when the thickness of the outside walls is
  marked assumed or give-or-take. Each range says why: which rooms and how many walls it rests on
  (CMD-97).
- `grid batch` reads one tool call per line from standard input and writes one answer per line, so a script or a CI job makes hundreds of calls with one start of Grid instead of one start each (CMD-98).
- Clean, dirty, staff, material and other named flows can be drawn through a building by naming
  the rooms and doors they pass (CMD-99). Grid finds the door between two rooms, draws the flow as
  an arrowed line through each room and door in a colour and dash of its own kind, and keys it on
  the drawing ("clean flow", "dirty flow"). `grid check` names every door that flows of different
  kinds pass through, so a clean and a dirty flow sharing a door are found without reading the
  drawing.
- A hall, a lecture room or a lounge is filled with rows of seats in one step: the rows follow a side of the room, a straight or curved wall, or curve round a point such as a stage, with the seat size, the spacing of the rows and the aisles you give, or Grid's own figures. The seats keep clear of doors, columns and what already stands in the room, and you are told how many there are in the room, on its floor and in the plan (CNT-65).
- The library holds a clinical bed (`clinical-bed`, also `hospital-bed`), a pendant or boom zone
  (`pendant`, also `pendant-zone`) and a clinical cot (`clinical-cot`), each keeping clear floor at both its
  sides and at its foot at Grid's own figures, so a ward or an intensive care unit is furnished
  by name and the check names whatever stands in a bed's clear floor (CNT-66).
- `grid_measure what=beds` gives every side of every bed in every bay in one call: the clear
  floor at its head, its left, its right and its foot, what bounds it, and whether it is short of
  your own figure from the brief (`bed_side_clear`, `bed_foot_clear`) or of the bed's own.
- You can ask where each fixture is to be set out from the walls, so a plumber or fitter can mark
  it on site: `grid_schedule of=setout` gives each room's fixtures with the centre line's distance
  from the nearer wall face at its side, the front's distance from the wall face behind it, the
  wall it backs onto and, for a shower or a bath, the outlet where Grid's symbol draws it (to be
  checked against the fitting's sheet). `grid draw --marks setout` and `grid_view marks setout`
  draw those dimensions on the plan, with each fixture's centre line. `grid_schedule of=fixtures`
  now gives each fixture and piece of furniture its place on the plan, its turn and the wall it
  backs onto (CNT-67).
- Runs of shelving: a new item kind, `shelving`, single or double sided, with how many shelves
  high it is. Grid totals the shelf metres for the plan, each floor, each room and each zone, so
  a library's or an archive's headline figure comes from the plan (CNT-68).
- An indoor pool, a tank set into the floor or a pit is now an item inside its room, with its outline, how deep it is, its water and its coping, never a sunken room drawn inside another. It cuts the slab, is drawn as a hollow with water in plan, section and 3D, is left out of the room's floor area (so a pool hall no longer counts its water as floor finish), and its water area and volume are in the take-off (CNT-69).
- Lights: a ceiling light, a pendant and a wall light, each drawn with a symbol of its own, keyed, raised in 3D and counted. A lamp, a light, a downlight, a chandelier or a sconce is read as one of them instead of being refused (CNT-70).
- `grid_add_item name=ceiling-light every_room=true` puts a light in every room in one call: a ceiling light or a pendant at each room's middle, hung from its ceiling; a wall light against the side you name. Outdoor spaces and rooms that have that light already are left out.
- A GLB export now carries each light as a light the engine shows (`KHR_lights_punctual`), so a house opened in a game engine or a renderer is lit; the IFC writes each as a light fixture.
- A chair or a stool drawn at a table, a desk or a counter now belongs to it, and the check reads
  them as one placement (CNT-71). Bar stools are no longer named as standing in their bar's clear
  floor, nor a work booth's chair in its desk's, and a chair tucked under its own table no longer
  "stands in" it. The clear floor the table, desk or counter keeps now starts at the outer edge of
  its seats on that side, so a wall or another piece in that outer floor is still named. A seat in
  another table's or another piece's clear floor, and two chairs in each other, are named as before.
- A garden's or a courtyard's things are items now, never walls: a `fountain`, a `pergola` (posts,
  beams along its length and slats across it), a `planter` and a `garden-bench`, placed by name
  with `grid_place_item` or `grid_add_item`, or by an `item` line of rooms text. Each is drawn in
  plan, raised in 3D and, standing in the open, seen in the elevations, and adds nothing to the
  walls a plan counts, measures, checks or exports (CNT-72).
- A kitchen run can turn its corners: an L or a U is one item, its corners joined, not two
  rectangles that overlap or leave a gap (CNT-73). It states its units along it by width
  (cupboards, drawers, a sink, a hob, a corner unit, an appliance's slot, a filler), its worktop's
  thickness, overhang and stock length, its plinth's height and the depth of the wall units a
  cornice runs along. It is drawn with a line between each two units and its sink and hob
  cut-outs, and raised in 3D a block a leg. `grid_schedule of=worktops` gives the cut list (each
  piece, which runs through each corner and which butts into it, the joints of a piece longer
  than its stock, each cut-out's place and size, the plinth and cornice lengths) and
  `of=units` the units with the length they fill. The take-off no longer runs skirting behind
  fitted units or floor finish under them.
- A fixture, a piece of furniture or a column may be marked existing, demolished or new, as a wall
  is: a refit's old bath is demolished and its replacement new. The old one is drawn dashed where it
  stood, and no measure, count or check of the building after the work includes it (CNT-74).
- The comparison of two versions, `grid diff`, lists each fixture and column added, removed, moved,
  resized, turned or changed in its facts, with the distance: "Toilet "wc1" moved 0.70 m" (CNT-74).
- The take-off for a change lists the fixtures and columns to be removed and the ones fitted
  (CNT-74).
- A room can be named after someone when you ask for it. Grid's own instructions no longer tell an
  assistant to refuse; they say the name goes into every export and sheet, and that the choice is
  yours.
- Floors can be listed and counted by their level: the finished floor level, the height over
  the ground and the freeboard over the flood level the site names (CNT-76). The site plan
  writes each building's ground floor level beside its storeys and height.
- A plan can hold volumetric modules, boxes made in a factory, each with its own walls, floor and
  ceiling: two side by side keep two walls and the joint between them is a gap, not one thick wall
  and not floor area. `grid_place_modules` places a row of them with a joint, stacked on the
  floors named; `grid_schedule of=modules` gives the module count and the schedule by type with
  each type's gross and net area; the IFC writes each module as one assembly of its parts
  (LVL-33).
- A stair can now curve: give it a centre and the angle it turns through (`arc` with `centre` and `sweep`, up to three whole turns), and Grid lays it out as one curved flight with its risers square to its walking line, draws its treads, break line and arrow in plan, cuts each tread in a section, builds each as a wedge in 3D and writes it to IFC as a curved or spiral stair. A spiral no longer has to be written as a run of short straight flights (LVL-35).
- A stair may be a `ladder` or an `escalator` (`kind`): laid out as a stair, joining its floors, a ladder drawn as its stiles and rungs and built of thin rungs in 3D, an escalator drawn between its handrails and standing on its truss in a section and in 3D. Neither is asked about its going (LVL-35).
- A stair whose treads are shallower on its walking line than Grid's own least drawn going (0.15 m, Grid's own size, not a code figure) is questioned: a ladder or an escalator drawn as a stair no longer passes without a word (LVL-35).
- A stated roof follows its walls. A round pavilion's hip roof is drawn, rising from the curved
  wall to a point over the middle, where it was dropped for Grid's flat roof without a word; an
  oval's roof is framed by its curves. A hip over any convex outline rises from every side of it. A
  gable or hip over an L, a T or a U is laid as wings: a hip closes with valleys at the inside
  corners, gables cross, and every wing's eaves meet its walls. The 3D view, the GLB, OBJ and IFC
  files, sections, elevations, the headroom figures and the take-off all read it. Separate blocks
  of one floor each get their own roof: a stated one rises from each block's walls, and Grid's own
  flat roof lies on each block's own walls, where it lay on the tallest wall of the whole floor. A
  stated roof that is not drawn is named by the check, with why (LVL-36).
- A plan can now say which floors are copies of one typical floor, or which rooms run through
  floors as one core, and which groups of rooms are one unit type placed several times, mirrored
  or not. A change made to one copy, a lift shaft moved, a door widened, a room split, a fixture
  moved, is made on every other copy where that part still stands the same, and the answer says
  which copies it reached and which it did not. One floor or one placement can differ on purpose
  (its own parts), and one unit can be taken out of one copied floor while the others keep it
  (LVL-37).
- Floors are named in ranges in floor order: `l04-l33`, `f1,f3,l10-l12` or `all`.
- A lift or stair core written once, as walls that rise through every floor, can now hold a door
  on each floor. A door can name its floor, and its sill is measured from that floor, so it keeps
  to its floor when the floors' heights change. An opening pattern on the core repeated on the
  floors above puts one door on each floor at that floor's level, where before every copy was
  refused as overlapping the first. Adding a door to a room on an upper floor of the core puts it
  on that room's floor, clear of the doors below it (LVL-38).
- A ramp end may state its own level, the ground there or a named point of the site's ground
  instead of taking its floor's level, so an entrance ramp from a footway 0.30 m above the ground
  floor is measured from the footway (9.2 %, not 8.4 %) and needs no floor written only to hold that
  level. A floor written only to hold a level is questioned and is never taken as the ground floor,
  so it no longer makes every real floor say that no stair joins it to the ground floor.
- Where a floor stands at an elevation that puts its slab inside the height of a storey below it,
  over that storey's rooms (a split-level house whose living floor sits half a level up over the
  garage), `grid check` says so: both floors, where the slab stands, and each room under it with
  the clear height left and the height it would otherwise have. A section draws those rooms up to
  the slab and labels them with what is left, not with their storey's or their own height, and
  says so under the drawing. Walls stated floor to floor, into the slab, are not said (LVL-40).
- A lift can state its car: its inside width and depth, its car door and its landing doors. The
  accessibility measurements say the car and its door on every way that rides the lift, and the
  landing door the way boards and leaves it by, with its clear width, in place of "Grid measures
  no lift car or its doors". The brief takes your own least lift car (`lift_car`), and every lift
  is set against it, met or missed. Grid holds no car size of its own (LVL-41).
- A building of staggered half-decks, such as a split-level car park or a split-level house,
  drawn as half floors (each half a floor of its own, a half level up from the other) no longer
  gets false notes. The stair and lift drawn as rooms on each half are lined up with those on the
  same half below, not with the other half beside them, so they join each deck to the deck under it
  and the way out of each deck is followed down its own stair. A wall or a column that rises
  `through` floors stands only on the halves it serves, never floating beside the other half, so
  that half is no longer said to be out of line. In rooms text, write one half's floors together,
  then the other half's, so a core written `through` the top of its half rises up that half only
  (LVL-42).
- A room's floor can be raked in rows: a lecture hall, a small cinema, tiered seating. Give the
  room a `rake` with the wall the rows run along, how many rows, how deep each is and how much
  each stands above the one in front. The hall stays one room. The plan draws the front edge of
  each row that steps up, the section cuts the stepped
  floor, the 3D view and the GLB and OBJ files stand the rows, furniture on a row stands at its
  level, and the seat count gives each row with the seats on it and the seats its width has room
  for (LVL-43).
- A stair whose rooms are in different flats is measured as two stairs. In a house with a flat on
  the ground floor and a duplex above, the common stair on the ground floor stays in the common
  parts and the duplex's own stair rooms are in the duplex's area, counted on the floor they rise
  from, instead of the whole stair counting once in the common parts. Stair rooms of one flat, or
  all in the common parts, still count once (LVL-44).
- A ramp can say how it climbs (LVL-45): its stretches from one end, each with its slope and its
  length, one of them left for Grid to work out. A 1 in 10 ramp with 1 in 20 transitions at each
  end is three stretches, and Grid says how long a run they need. The take-off and the
  description give each stretch's slope and length, and the check says when the stretches do not
  climb the floors' rise or need a longer or shorter run than the one drawn. Grid also questions a
  sharp change of grade along a ramp, the level floors at its ends included, past its own figure
  (8 percentage points): a steep ramp with no gentler stretch at its foot and its head is now
  questioned there.
- A lift or a stair can say which floors and places it serves, such as a bed lift down to the theatres, even when the plan does not draw them yet. The description says so, and a route to that place walks to the lift or stair that serves it (LVL-46).
- A roof can raise a dome or a barrel vault over a room: a dome with its rise, a drum under it and
  where it springs, a barrel vault with its springing, its crown and which way it runs. The roof is
  open under it, so the room rises into it. A mosque's dome, a station's vaulted hall and a
  church's crossing can now be drawn (LVL-47).
- A roof can have towers rising past it: a minaret round its middle, or a bell tower by its
  outline, to its top, with a pointed spire if wanted. A tower beside the building rises from the
  ground floor's level.
- The 3D view, the stills and the GLB and OBJ files draw them; a section cuts each true, a dome and
  a vault on their curves and a tower through its walls and cap, and shows them beyond the cut. The
  elevations, the IFC and the take-off do not show them yet.
- A dome that does not fit its room, a vault over a room the floor does not have or whose crown is
  no higher than its springing, and a tower lower than the roof are named by the check and left
  out.
- A stair that states its number of risers is questioned when twice its riser plus its going is far from the stride Grid chooses risers by (0.63 m, within 0.12 m, Grid's own size, not a code figure): a stair of 13 risers of 0.12 m no longer passes without a word (LVL-48).
- A stair whose walking line runs through the solid body of a wall of the floor it climbs from, with no door or opening where it passes, is questioned, and so is one that runs outside every room of the floors it joins, in open air (LVL-48).
- Each flight of a stair is now checked for headroom along its nosings: where a slab that is not open over it, or another stair's flight or landing, lies less than 2 m above a nosing (Grid's own size, not a code figure), the stair is questioned and what it runs into is named. A loft stair that starts over the main stair's top treads no longer passes without a word (LVL-49).
- A room can now be used as a `shaft` (a riser, a duct or a chase: `riser`, `duct` and `chase` are
  read as it). Grid holds a shaft to the one on the floor below, as it does a lift: a duct that
  stands 0.9 m off the one below, or whose side is off, is said, with which way and how far. A run
  that starts or ends on a floor is not.
- Eaves, ridge, a canopy's height and a room's ceiling height may be given from one datum for the
  whole building, as a survey gives them from the ground, as well as from each floor's own level.
  Grid takes the floor's level off each figure and says what it wrote (LVL-51).
- A plan in feet, or one that says it will be built in the United States, gets 3 ft × 6 ft 8 in
  doors, 4 ft windows on a 3 ft sill and 4 1/2 in inside walls wherever the person left the size
  out, its ground floor is the "First floor" and the skirting is a baseboard; the estimate's rate
  card offers the place's currency (USD in the United States, EUR in Germany) instead of an
  example in euros. Every other plan keeps Grid's metric sizes. These are Grid's own conventions,
  not rules (MSG-44).
- When a wall stops short of its corner, leaves a gap in a straight side or runs past its corner in
  a plan that is still as `grid write` made it, the check now says Grid made it itself. It is not an
  error in a survey, and walls drawn over it only add to it: change the rooms text and write it
  again (MSG-45).
- `grid export --side south` or `grid export --section 0,2.5:9,2.5` now writes that elevation or section as a file: `--format dxf` layered as the plan's DXF is (what is cut and its fill, what is seen, the ground, the words, what the section takes dashed, the dimension chains, an A3 sheet), or `--format pdf` or `svg`, one page at a true scale with a title block and a scale bar. No more cropping a picture to keep an elevation (SHT-29).
- A wall of a glazed type is now drawn on an elevation as glass, divided by mullions and transoms,
  not as a blank solid wall like brick. A wall type may state `mullionSpacing` and `transomSpacing`
  (metres); one that states none is drawn with members 1.5 m apart (SHT-30).
- The check sheet has a "Taped lengths" page after its first page: every length taped on site
  against the drawing, the ones that differ first, with the two figures and how far off the drawing
  is. The first page also says how many differ, so a sheet with no findings no longer reads as
  clean while a tape is out (SHT-31).
- A sheet of a plan with a trace image has a "Drawn from" page after the floor pages: the trace
  image beside the plan drawn from it, and the line that says how the image is placed (SHT-31).
- A plan with building work can now be printed as a builder's pack in one go (SHT-32).
  `grid sheet --layout works` writes a works sheet: the floor area before, after and gained; each
  floor drawn three times at one scale, as it stands, what is to be demolished and as it will be,
  each with its key and the floor's part of the work listed beside it; the elevations before and
  after; the quantities of the work in three lists (demolish, make good, new); the rooms before
  and after, the doors and windows that go and come, and notes. On a plan built in Spain, or
  written in Spanish, it draws demolition in yellow and new work in red, as Spanish works drawings
  do; elsewhere in black and grey. The client sheet of a plan with work now says on its cover that
  the plan holds building work and how much floor area the work gains.
- An elevation is dimensioned: `grid draw --facade` draws the building's overall width under the
  ground line and, up its left side, its levels (ground, floors, eaves, ridge or parapet) and its
  overall height. `--marks openings` adds each door's and window's sides, sill and head, and
  `--hide dimensions` leaves the chains off; both were refused for a facade before (SHT-33).
- A building's sections can be drawn as a set: each with its own letter and title, such as "Section B–B: Through the stair", and every line marked on the plan with its letter. `grid draw` takes `--section` more than once, each as `[<letter>[ <title>]=]x1,y1:x2,y2`; with `--marks section` it marks them all on the plan (SHT-34).
- An elevation draws each wall in the material its wall type names, as the plan already hatches
  it: brick as courses with staggered joints, blockwork and stone as larger coursed blocks, render
  as a stipple, cladding as close level boards, concrete as panel joints, and any other material
  with the plan's hatch. On the screen each also takes a light tone. A key under the elevation
  names each material drawn, so a brick house is no longer drawn with blank white walls (SHT-35).
- A floor or a room can state its clear height, `clearHeight`: the height free to use up to the
  underside of the structure over it, such as 12 m clear under a warehouse's 13.5 m eaves. The
  section dimensions it beside the eaves (or the underside over the storey when the floor states
  no roof), with the depth the structure takes between; `grid describe` says it, and the sheet's
  cover gives it in place of the tallest room's height (SHT-36).
- Elevations draw balconies as balconies (SHT-37). Each balcony above the ground floor shows the edge of the slab it stands on; a glass railing round it (one that says `"guard": "glass"`) is drawn as a glass balustrade, with a handrail, a base and posts, through which the sliding door behind it is seen whole; a balcony with open edges shows its slab; and a recessed balcony shows its slab across its open front with its back wall and door behind. A solid wall round a balcony is still drawn solid.
- `grid sheet --layout drawing` prints on Letter, Legal, Tabloid and ARCH A to ARCH E as well as
  A4 to A0, and takes imperial scales: `--scale 1/4"=1'-0"` (1:48), `1/8"=1'-0"`, `3/16"=1'-0"`,
  `1/2"=1'-0"` and the engineering `1"=20'`, written that way on the sheet. A plan in feet and
  inches is drawn, when nothing is asked, at an imperial scale on a US paper, with its scale bar
  in feet; so is the scale bar of the elevations and sections pages of its client and check
  sheets. A metric plan prints as before.
- A facade or elevation now shows how each window and door opens: dashed hinge triangles on
  casements and door leaves, a zigzag on folding doors, arrows on sliding panels and pocket
  doors, and an upward arrow on roller and garage doors. Fixed windows stay plain (SHT-39).
- An elevation or a section of a plan with phases now shows the work. Before the work, the walls
  and openings to be demolished are dashed; after it, the new ones are toned and drawn heavier,
  and a section's cut walls are filled as the plan fills them. A key under the drawing names the
  state. `grid draw --facade` and `--section` take `--state before|after` to draw the building as
  it stands before the work (SHT-40).
- The sheet file now fills the title block: `client`, `architect`, `number`, `revision` with
  `revisionDate` and `phase` print in the drawing's title block and on a client sheet's elevations
  and sections pages, each labelled in the sheet's language. A German sheet says "Projekt",
  "Maßstab" and "Vorabzug" instead of "Project" and "Draft", and a plan that states its country
  has its dates written the way that place writes them (22.11.2026 in Germany) (SHT-41).
- A structural grid's lines can carry downstand beams (`beam` on a set of lines: depth, width,
  which lines and floors), and a floor or a room can keep a services zone (`servicesZone`) under
  the slab. A section cuts the beams on its line, sees those beyond, and dimensions each room's
  clear height under its lowest soffit beside the ceiling; a brief can ask for a `clear_height`,
  measured to the beams instead of the walls' height (SHT-42).
- Ten invented buildings (a gable house, a hip-roofed bungalow, a house over a basement, a
  mono-pitch studio, a glass-fronted office, a terrace, a double-height living room, a split-level
  house, a stepped block and a raised pavilion) are kept with a section and two elevations each.
  Every drawing is drawn as a sheet draws it and its SVG is checked, in order: a roof cut at its
  pitch, earth under the ground line, a sill and a head for each window, a fill for each material,
  cut lines heavier than seen ones, level marks apart, dimension chains that add up and a stated
  scale. `npm run scoreboard` prints how many of these hold, check by check (SHT-43).
- A section now cuts the neighbouring buildings its line crosses, from their basement (or the
  ground) up to their height, with a stated footing drawn dashed under them, and draws a party
  wall's underpinning as a part of its own and each party wall as shared. A neighbour's basement
  depth and footing depth, and a wall's underpinning, can now be stated. An elevation of a side
  that is all party wall says so (SHT-44).
- `grid draw --stack` draws the stacking diagram: every floor a band at its own level and
  floor-to-floor height, coloured by the kind of building, the zone or the room use
  (`--colour kind|zone|use`), labelled with its name, level, area and keys or units, with the lift
  banks beside it and one stack for each building. `--colour use` now goes with `--section` and
  `--facade`, filling the rooms cut and the faces by the use behind them (SHT-45).
- A client sheet now prints the plan's finishes with their quantities and its saved views, 2 to
  4 to a page with captions, and takes the author or studio, a logo, a brand colour, a
  disclaimer and a paper for portals and screens (A4 portrait or square) from the sheet words
  (SHT-46).
- A plan's structural grid now shows in its sections and elevations as well as on the plan: each
  grid line the section's cut crosses, or that runs square to an elevation's side, stands as a
  dashed chain the height of the drawing with its name in a circle above the building. Lines
  parallel to the drawing and the rings of a radial grid are left out, and so are grids that name
  only floors the drawing does not show (SHT-47).
- A section through a window no longer leaves an empty gap: the window is drawn with its glass, a frame at its sill and head, a sill that projects past the outside face and a head line. A cut door shows its leaf and head. A door or window seen on a wall beyond the cut is drawn as a leaf with its handle, or as glass, in its frame (SHT-48).
- An elevation of a building with a basement or a car park now shows the storeys and light wells
  under the ground as dashed lines, with the ramp that goes down, and marks every floor with its
  level on all four sides, not only where it has a face (SHT-49).
- Elevations show depth: a face set back from the front is drawn in greyer lines with a wash,
  more so the further back it stands, and an elevation at a paper scale (the sheet's elevations
  page) carries shadows under the eaves, below parapets, in door and window reveals and across a
  wall set back behind a nearer part, so an extension no longer reads as one flat wall with the
  house behind it (SHT-50).
- In a section, what is cut is drawn heaviest and what lies beyond it is drawn lighter the further back it stands, as an elevation already is, so a far wall and a door just behind the cut no longer look alike (SHT-51).
- A floor that states its height but whose walls stand lower, a kiosk with 3.0 m walls on a floor of
  3.5 m, has its roof on the walls in the 3D model, the sections and the elevations, not floating
  above them. A floor with another over it or on its level, a roof of its own or low walls keeps its stated height
  (SHT-52).
- A section through a rooflight now shows the roof open there, with a glazing line, on a sloped
  roof and on a flat one, instead of solid roof (SHT-53).
- A room that states a ceiling now shows it in its section, as the IFC writes it: the ceiling at its
  height, stepping down to each bulkhead and back up, with the space above it up to the top of the
  storey tinted and dashed. A bulkhead standing beyond the cut is seen as its face, between its
  height and the ceiling's. A kitchen with a 2.6 m ceiling and a 2.2 m bulkhead no longer loses
  both in its section (SHT-54).
- A stair the plan states is now in the DXF on both floors it joins, as the plan drawing shows it: on the floor it rises from, cut with a break line and the part above the cut dashed; on the floor it arrives on, whole; on both, its treads, its walking line and an arrow pointing up. Each part is on a layer of its own (`GRID-STAIRS`, `GRID-STAIR-TREADS`, `GRID-STAIR-WALKLINE`, `GRID-STAIR-ARROWS`, `GRID-STAIR-CUT`, and `GRID-STAIRS-ABOVE`, `GRID-STAIR-TREADS-ABOVE`, `GRID-STAIR-WALKLINE-ABOVE` dashed), so a drafter no longer draws it again (VEW-100).
- Lift shafts and voids are in the DXF too: a lift's outline and cross on `GRID-LIFT-SHAFTS` on every floor it serves, a void's outline and cross on `GRID-VOIDS`.
- A car park reads as one everywhere, not only on the floor plan: a section through a helix or a
  straight ramp cuts the ramp as a sloping slab from one floor's level to the other's and draws
  it past the cut; the 3D view and every still show each ramp and each bay's painted lines; the
  GLB and OBJ hold a ramp and a bay object each, the IFC an `IfcRamp` of ramp flights and each bay
  as an element with its number, and the DXF the bays and the ramps on layers of their own,
  `GRID-PARKING-BAYS` and `GRID-RAMPS` (VEW-101).
- A GLB export now carries a note of what is in it, in the file itself: its size in bytes, its unit
  (metres) and up axis, the plan's north, how far the plan was moved, how far the model reaches, how
  many walls, rooms, doors and the rest it holds, its materials and what it leaves out (VEW-102).
- `grid export --format map` writes the plan as a robot map: an occupancy grid a robot's navigation stack (ROS `map_server`, Nav2) loads as it is, a PGM or PNG image and its YAML per floor, every floor in one frame (the same origin, size and resolution). You choose the resolution (`--resolution`, 0.05 m when left out), the origin (`--origin x,y`), whether fixtures and furniture are obstacles (`--obstacles walls|fixtures`) and whether the doors are open, closed or as each door's `door state` says (`--doors`). Rooms you mark `keep out` are blocked (VEW-103).
- `grid occupancy`, which lists who sits where, is now `grid seats`; `grid occupancy` still works and does the same (VEW-103).
- In a plan with phases, a new door, window or opening made through an existing wall now draws
  the stretch of wall it takes out dashed, as to be demolished, and carries a small filled
  triangle beside the wall, away from a door's swing, which the key lists as "New opening in an
  existing wall" (red on screen, black on a technical drawing). A room to be demolished that no
  room stands on after the work, such as a shed taken down, is named where it stood: "Shed, to be
  demolished". In the DXF, new doors, windows and openings go on `GRID-DOORS-NEW`,
  `GRID-WINDOWS-NEW` and `GRID-OPENINGS-NEW`, and the stretch taken out of an existing wall is
  its outline on `GRID-WALLS-DEMOLISHED` (VEW-104).
- A floor plan can be drawn at 1:50, 1:100 or 1:200, and for a paper from A4 to A0: `grid draw --paper-scale 1:100 --paper A3`. It is laid out at that scale and drawn with that scale's line weights, not ones guessed from the picture's size, and carries its title with the scale, a scale bar and the north point under the drawing. Given only a paper, Grid takes the largest of the three scales that fits; a paper too small is refused, naming what fits. Grid says how many pixels to the inch to print it at so it measures true.
- In a GLB of the building, every door leaf a game engine or a renderer can move is a node of its own: a swinging leaf stands on its hinge, as before, and now says where the hinge is, the axis it turns about, the room it opens into and its angle; a sliding door's leaves and a pocket door's leaf are now nodes of their own too, standing at their foot, each saying the way it slides and how far. A pair's two leaves are two nodes. With doors open, a sliding door and a pocket door are written slid open as well (VEW-106).
- A GLB can now carry simple collider boxes for a game engine or a walk-through (VEW-107):
  `grid export --format glb --colliders` adds, on each floor, a box for each stretch of wall
  between its openings, the wall over and under each opening, each item and each leaf of a closed
  door. A doorway is open from the floor to its head, so a player walks through a door the engine
  opens, instead of a mesh collider on the whole model blocking every one.
- A floor of many small flats spread over a site, such as a resort of villas, is drawn as a site
  plan: each flat one footprint with its name and type, tinted by its type, with a key of the
  types, no room labels or room sizes inside the flats, and the overall sizes only. Its sheet is
  titled "Site plan". A picture zoomed onto one flat is still drawn room by room (VEW-108).
- A floor can be drawn as a game's or an app's minimap: rooms coloured by use, solid walls, no names or other text, on a transparent background, at the pixels per metre you choose. A bare form draws only the walls, solid black on white, for a map a program thresholds (VEW-109).
- Rooms can be kept secret on either map: each is drawn as solid wall, and its doors and windows as wall, so the map shows no trace of it (VEW-109).
- In Grid's preview the 3D model now moves at once: drag to turn it, use the wheel to zoom, right-drag to move it across, press Walk to stand in it at eye height and walk with the arrow keys or W, A, S and D, and pick a floor to cut the building there and look inside (All floors shows it whole). A click on the model selects the part it meets, as a click on the drawing does. A browser without WebGL shows the pictures as before.
- Developers can put Grid's viewer in their own page: `planViewer(plan)` from the `grid-aec` library writes one self-contained page with the plan's drawings and its 3D model, and tells the page it is in what was selected. `docs/tool-server.md` explains how to host the preview page in an app of your own, with a short bridge to any MCP client.
- `grid draw --3d` can now place its camera: `--from above` looks straight down on terraces and
  roofs, `--from south-west` stands on that corner, `--tilt` sets how steeply it looks down and
  `--distance` how far it stands, as the 3D view of the tool server does (VEW-111).
- A step inside a floor, such as a genkan 150 mm below its hall or a raised stage, now has a
  level mark beside its edge on the plan, and `grid describe` says it on both rooms' lines:
  "Its floor is 150 mm below Hall's." (VEW-112).
- Grid draws interior elevations: one wall of a room seen square on from inside, as designers draw for every kitchen and bathroom. Ask for "the kitchen's east wall" and you get the wall from floor to ceiling and corner to corner, with its doors and windows, the fixtures and furniture against it, its finish and any splashback or tiled band, and its dimensions.
- In an IFC of a plan with phases, walls, doors, windows and spaces now carry their status (new,
  existing or demolish) in the property set a BIM tool already filters by, beside Grid's own
  phase. A room to be demolished is written as a space too, so the building before the work can
  be read whole.
- The guide to the DXF lists all 36 layer categories with the layer Grid gives each, the phase,
  column and structural-grid ones included. `dxf-layers.json` can now also name the blocks and
  their attributes (`blocks`: a prefix for every block, the room tag's name and the tags of the
  room tag's and the openings' attributes), and start from a `preset` of layer and block names
  (`grid`, `plain` or `discipline`), so the CAD team does not rename them (VEW-115).
- A GLB can be written with its zero at the middle or corner of the ground floor, at the front door
  or at a point you name, and at a scale such as 1:50 or a factor, so a model for a table or a game
  scene lands where it is wanted (`--origin`, `--model-scale`).
- A stair now reads as one stair on both floors: the floor it rises from writes "UP" and its
  riser count by its foot, the floor it arrives on writes "DN" and the count, and that upper floor
  draws the edge of the opening the stair leaves in its slab with a guard line along every side
  but the one people step off (VEW-98).
- A plan picture coloured by a fact (a lot's status, a department) can use the colours you choose for each value, such as available green, reserved amber and sold red, and the key says so in your words (VEW-99).
- A unit in rooms text may place and repeat other units, so a group of rooms that repeats a room
  of its own is written once: a care home's household is a hall with a row of bedrooms on each
  side, the bedroom is a unit of its own, and the household is placed four times, mirrored where it
  faces the other way. Four households of fifteen bedrooms is about twenty lines (WRT-95).
- A row of rooms is one line of rooms text: `rooms cub 20 "Cubicle {n}" - * x 3 north of corridor
  fill corridor door to corridor 0.9 wide` writes twenty cubicles along the corridor, each as wide
  as the corridor's length allows with the walls between, each with its door. A width in place of
  `*` gives each room that width; `runs` says which way the row goes, `open to <room>` leaves each
  room open to it. The plan reads back as that line (WRT-96).
- `grid_respace_row` raises or lowers a row's count in one call and says the width each room gets,
  the row's length before and after, and what the new count breaks, writing nothing when the text
  is refused (WRT-96).
- What was taped on site is written with the rooms: `taped kitchen north 4.215` for a side,
  `taped kitchen sw to ne 5.12` for a diagonal, any corner to any corner (`north.2/east to sw`),
  each with its own tolerance (`within 0.01`) and id if wanted. Grid sets each against the drawing
  after every run, as it already did for taped lengths in the plan file (WRT-97).
- A wall placed by the face the tape ran along says so on its wall line, `wall kitchen north face`
  or `wall between kitchen and hall face hall`: the plan file keeps that face, so a thickness
  changed later grows away from the room (WRT-97).
- `grid_record_taped` records taped lengths in a plan already written, by the same words, and takes
  them off by id or by place. The read-back writes both again as rooms text (WRT-97).
- Squaring a scanned plan used to leave the whole plan on its own main directions, so a plan read
  off a tilted photo could be squared and still sit a few degrees off the page. It can now be
  turned onto the page, or onto an angle you give, and the answer says which it did (WRT-98).
- Renaming a garage to a room people use, a home gym say, now names the garage or roller doors
  still in its walls, the step from the garage slab beside it and the wall to that garage, and says
  the room counts in the living area under air now. Nothing is taken out for you (WRT-99).
- A take-off now gives each room's free wall: the length of its wall faces with no door, window
  or opening, which skirting could not say (it counted a window as wall). Ask for a margin to keep
  clear at every opening and corner (ARE-86).
- Ask how many garage, sliding or roller doors a plan has, how many doors take a named type, or
  how many openings face each side of the building, and colour them by the same words: six
  garage doors are one count, sixty dock doors of one type are one group, and the docks on each
  side are one count by side (ARE-87).
- A parking bay can say what it is for: standard, EV, accessible, parent and child, motorcycle,
  compact or van. The drawing marks each kind but standard with a short letter mark under the
  bay's number, and the take-off and the description count each floor's bays by kind.
- Adding a lanai, porch, deck or terrace now makes outdoor space, roofed or open, with open
  edges, a railing or posts. It is no longer a walled room counted in the areas inside (CMD-67).
- `grid mcp --http` serves Grid's tool server over MCP's streamable HTTP at
  `http://127.0.0.1:4179/mcp` (`--port` for another port), so one process can serve many people:
  with `--projects <folder>` each session works on its own project folder inside it, named as
  `?project=<folder>`. It listens on this computer only unless `--host` and `--open-to-network`
  say otherwise, refuses requests addressed to another name or sent from another site's page,
  and over stdio nothing changes (CMD-68).
- A room can be made something else in one change, with the rooms that serve it: "make the two
  studios one lounge" knocks the second studio into the first, and the ensuites are kept, given
  a use of their own or knocked in too. A door that came with a room knocked in, into a room the
  lounge already has a door to, is taken out, and so are the fixtures of a room knocked in of
  another use; each is named. The answer gives the beds, the bathrooms, the beds per bathroom
  and the floor per bed before and after (CMD-69).
- A DXF is written in the units the plan is shown in: a millimetre plan opens in millimetres (a 12 m wall is 12000), a centimetre plan in centimetres, a feet and inches plan in inches, and its dimensions read in the same unit (`12000`, `39'-4 1/2"`), so nothing has to be scaled after opening it. `dxf-layers.json` takes `"units"` (`mm`, `cm`, `m`, `in`, `ft-in`) to choose another. A plan with no stated unit is still written in metres (CMD-70).
- The tool server tells an agent what every field of an answer is and what unit a number is in,
  so figures are no longer guessed to be feet when the plan shows feet and inches (CMD-71).
- A brief of more than ten rooms, up to 200, now gets a first layout instead of a refusal: rooms
  in bars along corridors, as rows, wings round a central hall or a court, over several floors
  when asked. Several options of one brief can be written at once, each into its own file with
  the brief and its met and missed lines, and printed side by side on one A3 page at one scale,
  with floors alike drawn once and the site's name and address in the title block (CMD-72).
- A program on Node imports Grid, `import { compileRooms, checkPlan } from 'grid-aec'`, and calls it
  in memory, with no process to start and no file: rooms text written as a plan, the check, the
  areas, a floor drawn as SVG, the room and opening changes and the plan's JSON Schema. Its types
  come with it and need nothing else installed. See "Importing Grid in Node" in
  docs/from-code.md (CMD-73).
- A wall of a tenancy can say what lies beyond it is the host building (`beyond: "host"`): its
  door leads into the host's corridor, lobby or stair, which are not drawn. The floor is no
  longer called unchecked for want of a stair, and the answers say the door was taken as one.
- A plan of one floor on an upper level, such as a survey of a third-floor ward, is read as one
  floor of an existing building. Grid no longer says a level is missing below it.
- Grid now writes in French: ask for `fr` (or set `display.language` to `fr`) and the label, the room-use labels, the ground floor's name and the sheet's own words (headings, schedules, notes, the access page, the drawing's key and facades) come out in French, with a decimal comma. The file is a draft translation, not reviewed by a person; the sentences not yet translated are said in English, as before, never in Spanish.
- Grid now writes in German as well as English and Spanish (MSG-42). `--lang de`, `language de` on
  `grid_view`, `grid_check` and the other tools, and `display language de` in rooms text are taken,
  and Grid says the ground floor and every room use in German (Erdgeschoss, Schlafzimmer, Küche,
  Bad). The German is a draft translation no person has reviewed, and a first slice: the label, the
  list joins, how a finding names a wall, room or opening, the checks' titles and a door's size.
  Everything else is still said in English until it is translated.
- A plan or a command set to Chinese (`zh`) now gets the label, the drawing's key and notes and the
  sheet's title block in Simplified Chinese. This is a first draft, in part and not reviewed by a
  person; every other sentence is still in English.
- When a language has no words, the one line the answer closes with now names the languages Grid
  has words for (English, Spanish, and Chinese as a draft), as well as the way to give your own.
- `grid sheet --layout drawing --floor <id>` now prints that floor alone on one page, as large as
  the paper allows at the scale: your words for the floor from the sheet file and the drawing's
  key stand in the foot beside the title block, with the notes on the plan kept and no list of
  room areas. A six-storey building no longer needs a sheet of every floor to read one floor with
  its words.
- An elevation now says which parts the plan states that the drawing leaves out (materials, dormers, floors below the ground, the site's things and the shapes round the plan), so a picture is not taken for the whole building (VEW-95).
- In Grid's preview, in 2D and in 3D, a shift-click adds a wall, room, door, window or fixture to what you have selected, and a second shift-click takes it out again. The agent is told every selected part on its next turn, so you can point at several parts and say "make these bigger". Selecting never changes the plan.
- Asking which way a wall faces now gives its bearing in degrees in the answer, for every outside wall, and for one wall of your choice, inside or outside.
- A townhouse, a maisonette or a duplex is one unit in rooms text: `unit th flat "Townhouse"
  "House {n}" floors 2`, its ground storey's rooms, a `storey 2` line and the upper storey's
  rooms, with the stair written once and `through top`. Placed or repeated on the ground floor,
  each upper storey stands on the next floor written, over its own house, so a row of houses keeps
  one pitch and the same party walls upstairs as downstairs, and every house is one home whose
  bedrooms and area count both floors (WRT-94).
- Grid counts the beds in a plan: each bed drawn is one bed, and a bedroom with no bed drawn holds
  one. The flat schedule gives each flat's beds, and the unit mix each type's beds and the beds of
  all flats, with the area per bed (ARE-83).
- The area answers and the comparison of options give the area per bed, and the support area per
  bed (the net of the rooms that hold no bed), with no figure given, from the beds counted once
  the plan draws a bed. The
  comparison says each option's beds beside its bedrooms (ARE-83).
- A home whose only way in leads into its bathroom or a bedroom, and a room you can only reach
  by walking through a bedroom, a bathroom or a toilet, such as a kitchen whose only door a split
  gave to a bedroom, are now asked about after the check, and the change that made one says so at
  once. An en-suite or a wardrobe off a bedroom is not asked about (ARE-84).
- When a plan does not say what kind of building it is, and a bedroom, living or dining room is
  named as no home's room is (a bed bay, an ICU, an isolation room, a ward), Grid now asks what
  the building is. Until it is stated, no home figure is applied: room sizes and escape openings
  are not checked and nothing is asked about homes. Saying `building home` reads it as a home
  again (ARE-85).
- `grid copy --out option-b.json` copies the plan, as written, to a new file to start another
  option from it, and leaves the plan as it is; `grid edit <verb> option-b.json` then changes the
  copy. `--name` gives the copy a plan name of its own, and the brief beside the plan goes with
  it. `grid edit copy` does the same (CMD-60).
- The picture of what changed can now be sent on as it is: it has a title with the plan's name, the floor and the version it is compared with and when, a scale bar and the north (or "North not stated"); the changes and issues are numbered on the drawing and listed under it with the answer's numbers; a renamed room reads from its old name to its new one, a room added is labelled, a room moved gets an arrow and its distance, and a plan mirrored or turned is drawn and said so instead of looking like no change (CMD-61).
- The DXF now says which part of your plan each thing draws: walls, rooms, doors, windows,
  fixtures and the rest carry their Grid id, as extended data under the name `GRID`. After you
  change the plan and export again, what you did not change keeps its DXF handle, so the two files
  can be compared or merged. A joined wall outline gets a new handle when an edit changes which
  walls make it (CMD-62).
- An agent asking how many columns or parking bays a plan has is now sent to the quantities tool, which counts both, and the guide for agents has a section on structure and the site (CMD-63).
- Fixing a surveyed plan after it was marked as it stands, without saying it is a correction,
  made the fix building work: a door moved along its wall became a new door with its old self
  kept, to be demolished. The first such change now says that it was taken as the work, and that
  undoing it and making it again as a correction fixes the survey instead, with every phase kept
  (CMD-64).
- `grid edit move` and the tool `grid_move` move buildings, flats or rooms where they stand, by a
  distance east and north or with a side of their walls on a line, with every door, window, item,
  column, stair and note that goes with them. Ids stay as they are and nothing else in the plan
  moves, so twelve villas taken back behind a set-back are one change instead of every room
  retyped (CMD-65).
- When a change makes the building bigger or smaller outside, or changes its outline, the answer now says so, with the sides that moved and the overall size before and after, whether or not a brief is kept beside the plan (CMD-66).
- Knocking two furnished offices into a meeting room, splitting a furnished room or giving one
  another use now says what furniture and fixtures stand in the rooms it makes ("8 × desk"), and
  can take them out in the same request, or only some kinds of them. A split says which items its
  new wall would run through, and can set them clear of it (CNT-63).
- A new page, "Using Grid from code" (`docs/from-code.md`), for anyone writing a program that uses
  Grid: a short Python and a short Node program for the tool server, the protocol versions, the
  commands that answer in JSON and their exit codes, what a failure looks like, how to get many
  answers quickly and the licence in brief (CNT-64).
- The site can state the ground's shape: breaklines, a line with its level at each point (the top
  and toe of a bank, a kerb, a lake bed's edge), and level pads, an area cut or filled flat (a house
  pad on a hillside, a terrace). With the spot levels they make one surface that bends along every
  breakline and lies flat on every pad, and the sections, the elevations, the 3D views, the GLB's
  ground and the ground-floor rule all read it, so a house on its pad stands on the ground and a
  section across a bank has a corner at its top and its toe (LVL-30).
- A floor's roof can stand over part of the floor: only the part with nothing above it, a list of
  rooms, or an outline. A mono-pitch roof over a single-storey extension at the back of a
  two-storey house now rises across the extension alone, and nothing of it shows under the first
  floor: the house's walls and rooms keep their own heights. Where the rest of the floor has
  nothing above it either, Grid lays its flat roof there beside the stated one. The 3D view, the
  GLB, OBJ and IFC files, sections, elevations, the headroom figures and the take-off all read it
  (LVL-31).
- Changing a large plan is faster: a change works the plan after it out once, keeps the check
  of every floor it did not touch, and does not check the plan before it again when the last
  change already did. A rename on a block of 49 floors and over a thousand rooms re-checks one
  floor instead of the whole building, several times over. The answers are the same, word for
  word (MSG-38).
- Asking for a language Grid has no words in no longer fails: the answer comes in English, or in
  the words your plan keeps for that language, with one line saying so and naming the language.
  This holds for a language tag (`de`) and for a word that is no tag (`german`), in every tool
  that reads or changes a plan and in `grid check`, `describe`, `draw` and `sheet` (MSG-39).
- A program that drives Grid reads why a call was refused without parsing the sentence: every
  refusal of the tool server carries a record beside its text, and `grid <command> --json` prints
  it on standard output when the command is refused, where it printed nothing before (MSG-40).
- Elevations and sections can be drawn at a stated scale, 1:50, 1:100 or 1:200, so every drawing
  of a set prints at the same size a metre; each carries its title, such as "North (front)
  elevation 1:100", and a scale bar. The sheet writes each elevation's title under it. A tower's
  elevation or section is framed shorter, so its words stay readable (VEW-92).
- A 3D picture of the outside of a building can now be drawn to show someone: light walls, or the
  colour of their material (brick, white render), a tinted roof, a sky, a soft shadow on the
  ground, the plot, paving, pool and lake the site holds, and a porch, lanai or carport standing on
  posts instead of drawn as a closed box (VEW-93).
- In every 3D view, paving with a pool inside it is open over the pool, so its water shows.
- On a plan drawing, a side's walls chain is read from the building's outermost face on that
  side alone, so its figures add up to the overall size with no slivers from walls further in.
  A room set back from that face, such as a bath behind a narrower entrance, gets a second
  walls chain of its own outside the first, which adds up to the overall size as well (VEW-94).
- The ground round a building is written as the site's own things, never as rooms behind thin
  walls: parking with its bays, a bike store, lawn, a courtyard, a planting bed, a deck, steps, a
  pergola, a pond, a road and a street with their widths, a hedge, a kerb, edging, a retaining
  wall, a lighting point and an assembly point. A thing of a kind Grid does not know is kept, as
  "other" with its word as its label, instead of being dropped from the drawing. Rooms text takes
  the garden's everyday words (garden, patio, drive, bed, car-park, jetty, lamp) and `fence`,
  `hedge`, `garden` and `lawn` lines with no `site` in front. The site's answer now gives the
  external works for an estimate (fences in metres, paving and paths in square metres, kerbs, the
  parking bays) and the soft remainder of the plot, and the check names a thing under the
  building, past the boundary, or a tree's canopy over the building (WRT-90).
- Stretching a plan, moving a side of a room and splitting a room now work on plans with curved
  walls: a bay, an apse or a round pavilion that lies wholly on one side of the change moves
  whole with it, or stays as it is, instead of the edit being refused. "Make the house 30 cm
  deeper" works with a bay on the front (WRT-91).
- A wing at an angle is written square, as a unit, and turned: `place wing as a at 0,0 turn 30`
  (clockwise with the word, about a point with `about x,y`), or a whole row turned with `turn` on
  its `repeat` line. Its doors, windows and wall lines name its sides as the unit is written, and
  its walls come out as they do square, at any angle. `repeat hut 8 along arc radius 20 as h1`
  puts units round a circle, each facing the centre, for a crescent of houses or modules in one
  line. Polygon rooms turned by a script, their corners rounded to the centimetre, get the wall
  thickness the text states between them rather than one a few millimetres off it (WRT-92).
- A basement, a car park under a building or a house cut into a slope is measured for what is
  buried: the walls below the ground are retaining walls, listed by the height of earth they
  hold, and no longer outside face to render; the slab over a basement reaching out under the
  garden is a buried slab with the soil over it, not a roof; every slab resting on the ground,
  on whichever floor, is a ground-bearing slab, not an upper floor; and the dig is given in
  cubic metres. The inside face of a wall with earth behind it is its own line, not plaster
  (ARE-77).
- A route from a room on one floor to a room on another now goes up and down the plan's stairs
  and gives the walked length, where it used to be refused. With several stairs it takes the one
  that makes the walk shortest and lists the others; when no stair joins the floors it goes by a
  lift and says so (ARE-78).
- `grid_measure what=work` gives the numbers a question about an extension turns on, for any country, as measures with no rule applied: how far the new parts reach past the old outline on each side and how wide they are, the floor and footprint they add, the tops of their walls and the highest point over them above the ground, their volume, the plot left unbuilt before and after, and how far they are from each edge of the boundary (ARE-79).
- `grid_areas` gives the figures people quote where the plan will be built: for Spain the useful area and the built area without and with the shared parts, flat by flat; for the US the living area under air above the ground, so a heated basement is not in the headline (ARE-79).
- Grid's check now names a column standing in a door or a window, such as a perimeter column
  drawn through the glass, and a partition drawn on through a column (ARE-80).
- The clearance measures keep clear of the columns as they keep clear of the fixtures: a column
  or a boxed riser in a corridor narrows its narrowest point to what is left beside it, and no
  turning circle is centred on it (ARE-80).
- A walking distance can now start from any point you give, without naming its room, and from
  the farthest point of a room or of a whole floor to its nearest way out (or to a room such as a
  stair), weighing every way out from each point, so the longest walk on a floor is measured, not
  worked out by hand as a straight line.
- A basement, a car park under a building or a floor cut into a slope is measured against the
  ground round it in one answer: how deep its floor is, its formation level and how deep that
  is, the earth its walls hold on each side, its area below the ground and the earth dug out
  under it, with the excavation in all, so no depth table is worked out by hand. `grid describe`
  says a floor is below the ground and how deep (ARE-82).
- A GLB or OBJ from Grid now carries your finishes and types (CMD-55). Each wall, door and window
  type and each room finish is a named material (`walltype_brick`, `doortype_oak`,
  `finish_Oak_boards`), coloured from its name as the 3D view tints it. A room's floor is drawn in
  its floor finish, each finished wall face is lined in its finish, and every room has a ceiling,
  in its ceiling finish when it names one. Glazed wall types, glazed doors and windows' glass are
  glass, seen through. An OBJ's `grid.mtl` holds every one of them.
- An IFC now holds the finishes: each space's floor, wall, ceiling and skirting finishes in
  `Pset_SpaceCommon`, and every finish, feature wall and band in `Grid_Finishes`. A ceiling is made
  of its finish, and glazed walls and glazed doors' leaves are styled as glass.
- A plan of massing, floors drawn as an outline and a height before any wall, now exports in every format. Before, `grid export` refused it with "Nothing to export" (CMD-56).
- The DXF draws the site on the ground floor: the plot's boundary, the set-back lines, paving, paths, fences and gates, pools and trees, each on a layer of its own. Each massing floor is its outline at its floor level, as high as its storey, so a CAD program shows it as a block.
- The IFC's site carries the plot's boundary, each building of the plan is a building of its own, and each massing floor is a block on its storey, with its area, height and volume.
- A file that holds none of the site's things (the IFC, the OBJ, a GLB of one floor) says which it left out, and that the DXF draws them.
- A marker now keeps the brief beside the plan as well as the plan, and `grid diff` since that marker lists how the brief changed: each wish weakened (a must made a should, a smallest figure lowered, a largest raised, a figure taken out), removed, changed, tightened or added, the weakened and removed first. Writing a brief over the one kept, whole or one wish at a time, says what it replaced and weakened, and the answer holds the old brief to put it back (CMD-57).
- A café's, a shop's or a bar's counter, a built-in bench and any other built-in joinery are now items of their own, straight or curved, with their length, height and stools. A curved bar is drawn, raised in 3D, exported and checked as the curve it is, never as a wall, so it no longer faults the room it stands in. A pass bench standing in the opening between a kitchen and a dining room no longer blocks its own pass (CNT-62).
- A room marked as a void no longer has a floor in the 3D view or in the GLB and OBJ files, so an
  atrium or a double-height hall is open to the floor below, as its slab already was (LVL-27).
- A room's floor in 3D is now cut where its storey's slab is open: over a stair's flights and
  landings, over a stair room or a lift shaft on the floor below, and over a ramp. A stair room
  over the one below has no floor of its own, so nothing covers the stair well (LVL-27).
- Rooms text writes a void: `void` on a room line, after its use or as its use (`room atrium
  "Hall void" void 6 x 8 at 0,0`), makes an atrium, a double-height space, a stair well or a pole
  drop open to the floor below, with no floor, no area and no door needed. It is open to the rooms
  it touches and to the room it is placed beside, with no wall, unless a wall line puts a railing
  or a wall there (LVL-28).
- A void on the lowest floor, or one that also says `outdoor`, `floor <m>` or `conditioned`, is
  refused with what to change, and `grid describe --as rooms` writes `void` on the room's line
  (LVL-28).
- A roof can run past its walls: `overhang 0.6` on a rooms text roof line, all round, or
  `overhang north 0.3 south 0.9` side by side. A pitched roof's slopes carry on over the overhang,
  so its eaves come down lower at the edge, and the overhang stops where a floor above stands. The
  3D view, the GLB and OBJ files, the floor plan (a dashed line past the walls), elevations and
  sections all show it, and the take-off's roof area includes it (LVL-29).
- A roof can have parts on its sides: `canopy entrance south depth 1.2 height 2.4 width 3` is a
  level canopy out from the south walls, and `brise-soleil shade west depth 0.8 height 2.6
  blades 6` a row of sun-shading blades. Each runs the whole side unless its width says, and is
  drawn with the roof in the same views. They are not roof area.
- An elevation of a pitched roof that states its overhang draws that overhang instead of its fixed
  0.3 m.
- A note that is the same on many rooms, doors or floors is said once, with the parts or floors
  listed as runs ("the same on 35 floors: "l00", "l04" to "l37""). A mistake repeated along a row
  of units or on copied floors is one problem when rooms text is refused, like changes on many
  floors are one line of `grid diff`, and ids renamed by one pattern are said as that pattern
  (MSG-36).
- On a plan you read in millimetres, centimetres or feet and inches, writing rooms text and the
  common edits now answer in those units, as the drawing and the areas already did: a room reads
  `27'-7" x 30'-10", 849.9 sq ft (78.96 m²)`, an interior wall `4 1/2"`, a door `813 mm`, and an
  edit says `window "w1" width 3'-11" → 3'-3"` and `net 931 sq ft (86.46 m²) → 930 sq ft
  (86.37 m²)` (MSG-37). A plan in metres answers word for word as before.
- A length that falls on a half is rounded one way, up, wherever it is shown: two walls of the
  same thickness no longer read 4" and 5", and 0.5005 m reads 501 mm.
- The access measurements can now be handed on (SHT-27). `grid draw --marks access` draws on the
  floor plan each way in and each marked route, each room's turning circle, each door's clear
  width and sill, and each step on a way with its height; a number short of your own figure from
  the brief says so in its tag ("0.50 m clear, under your 0.80 m"). `grid sheet --layout access`
  prints an access sheet: your figures with your own words, a drawing per floor with those marks
  and its doors, the corridors and turning spaces, the ways in with their steps, and what Grid did
  not look at. Neither says a room or the building is accessible.
- A section's and an elevation's level marks stand just beside the building, however far the
  section line runs past it, each on a thin datum line back to what it marks, and levels close
  together are staggered instead of printed over each other (VEW-84).
- A split level's halves are each marked beside their own half (VEW-84).
- An elevation marks the ground, a sloped roof's eaves and ridge, a flat roof's top and a
  parapet's top as well as each floor; a section also marks the top of a parapet it cuts (VEW-84).
- Grid draws a site plan: `grid draw --site`. It shows the plot with every building on it, not
  only the lowest floor's, each in solid fill with its name, storeys and height written on it,
  the site's things with the labels you gave them, your set-back lines, the street edges, a scale
  bar and the north arrow, framed to the whole site. `grid draw --with-site` draws the site faint
  under any floor, so an upper floor's evacuation map can show the assembly point outside (VEW-85).
- A plan can give the ground's level at points of the site, spot levels: one at each corner of the building, or a line of them down a street or across a terrace, two lines a few centimetres apart for a step. `grid_set_site spot_levels` takes them as `"x,y level"`. The ground then passes through every level instead of one even slope, and every check reads it at each wall (VEW-86).
- Sections and elevations draw that ground as its true profile: the ground line bends at each level and steps where the ground steps, the earth hatch follows it, and the lower floors of a house stepped down a hill show on the low side instead of being cut off at one level. A plan without spot levels draws exactly as before.
- A view can be asked as an SVG, at a width or a scale up to 4K, and in the shape a post or a
  slide needs: square, 4:5, 16:9 or 3:2, the whole file that shape (VEW-87).
- A plot's street edges can carry the street's name: say "the front is on Harbour Road" and the
  site plan (`grid draw --site`) writes the name along that edge, outside the plot, in place of
  the plain word Street. Rooms text writes it as `street south "Harbour Road"` (VEW-88).
- A section now carries dimension chains: up its left side the detail (each floor's level, the
  sill and head of every door and window cut, each floor's clear height), floor to floor and the
  overall height from the ground to the ridge, parapet or roof; under it the walls cut along the
  line and the overall length. `grid draw --section ... --hide dimensions` leaves them off
  (VEW-89).
- Sections and elevations now draw the plan's columns. A column the section line crosses is cut
  solid with the walls and slabs, from its floor up to the underside of the slab or flat roof over
  it, and a column through floors is cut once, whole; a column beyond the line is drawn seen. An
  elevation shows the columns that stand clear of the walls, such as a porch's or an open ground
  floor's, and leaves out those the walls hide. Sheets draw the same sections and elevations
  (VEW-90).
- A pond or lake can stand on the site with its normal water level, the top of its bank, a shelf
  under the water and the slope of its sides. Grid draws it as water on the site plan, in a
  section through it and in 3D, and measures it: its area, its shoreline, the shelf band, the
  area inside the top of its bank and its volume, in your units, with acres and acre-feet on a plan
  in feet. No lake has to be drawn as a room again (VEW-91).
- `grid describe --as rooms` gives back the rooms text a plan was written from, units, repeats,
  copied floors, rooms through floors, comments and your own lengths (`1400` under `display mm
  numbers mm`) as you wrote them, while that text still writes the plan; only its `based on` line
  is new. A hotel floor written in 17 lines reads back in 18, not 74 (WRT-87).
- What a tool placed since (an item, a column, a stair, a note) is added at the end of that text
  as its own lines, so a change after a tool's edit is one line, not the whole plan again (WRT-87).
- A display line may name the plan's language (`display mm language es`, or `display language
  es`): `grid write` sets it, and the read-back writes it, so the language and the plan name stay
  with a plan written to another file (WRT-87).
- What no rooms text holds (part types, the trace image, facts on walls and openings) is named in
  a comment line at the top of every read-back, so writing it to a new file drops nothing unseen
  (WRT-87).
- A bay window is one line of rooms text: `bay in living south, 2.4 wide, 0.9 deep, curved,
  windows 3` bows the living room's south side out into an arc with three windows along it, and
  `canted` makes a front and two cheeks at 45 degrees (or `canted 60`) with a window in each.
  `1.2 from west` places it along the side; without it the bay is centred (WRT-88).
- Rooms text can say that a wall holds earth back (`retaining`), and Grid works out how much
  from the ground or the raised garden behind it: the take-off lists it with the retaining walls,
  the section marks it, and a tall wall holding a hillside no longer lifts its storey or is asked
  about as taller than it. A wall's top can slope (`height 3 to 1`) or be given as a level
  (`top 0 to -2.5`), followed by the section, elevations, 3D and take-off. A ramp or cutting can be
  marked `open above`: no roof or slab over it, and dug out of the earth in section (WRT-89).
- Grid deducts the full opening from gross floor area when a column crosses a void. The
  take-off gives the open edge's guard length in CSV and omits ceiling details for a void
  (ARE-64).
- A window or door flagged as below ground is left out of the escape check,
  including when a light well in front of it is too shallow. If this leaves the
  room without an escape opening, the escape finding points to the below-ground
  notes. The check can still count an opening cleared by a deep enough light
  well or a ramp (ARE-65).
- The brief gives each corridor's narrowest width and where it occurs, including corridors
  that meet the requested width (ARE-66).
- Grid counts the seats, desks and covers your furniture gives, for the whole plan, each floor,
  each room and each zone, with the rule each piece was read by: a chair is one seat, a sofa one
  per 0.6 m of its width unless its label says, a desk one desk, a seat at a table one cover. The
  brief takes your targets for them, for a room, a zone, the rooms of a use or the whole plan, and
  says each is met or missed with the count beside it. A wish for numbered rooms ("Phone booths",
  six of them) now finds "Phone booth 1" to "Phone booth 6", or the rooms of that room type (ARE-67).
- Grid gives the lettable area, the floor a tenant or buyer has the use of, apart from net to
  gross: a room is lettable by the tenure it states, else by its use (not a stair, lift, plant
  room, corridor or parking), or by the uses and tenures you choose. Beside it come the core
  (stair, lift and plant rooms) with its share of each floor plate, and the efficiency, lettable
  over gross internal, per floor, per floor type and in all, in the area answers and when plans
  are compared. Net to gross now says it holds the core and corridors (ARE-68).
- Say who the building is for, pupils, covers, keys, beds, capacity or desks, in the call or in
  the brief, and the areas come per one: gross internal per pupil, net per key, per cover. With
  none, the covers and desks counted from the furniture are used (ARE-68).
- A shop's floor in bands of depth from its frontage, A, B, C and the rest, in m² and sq ft, at
  6.1 m (20 ft) or the depth you give; and a room's area to its walls' centre lines, the size it
  was written at, beside its net area (ARE-68).
- Say "about 30,000 m² of offices" in the brief and it is measured once, the offices' net area
  together, not office by office. A wish may be for the rooms on one floor or of one department,
  for a room with its en-suite, and for a round room or courtyard by its diameter (ARE-69).
- When many rooms miss a wish the same way, the brief says it once, naming the rooms, instead of
  a line for each (ARE-69).
- Your own door, corridor, turning, step and ceiling figures can be for some rooms, uses, a
  department or the way between two rooms, so a bed-sized door on the ward route no longer misses
  every door in the building. Three more figures of your own: efficiency, homes and storeys. The
  footprint can be measured inside the outside walls (ARE-69).
- Add, remove or change one wish of the brief without writing it all again (ARE-69).
- A flat drawn on its own up in a building leaves by its front door onto the common landing: when that door is in a party wall or a wall to the common parts, `grid check` follows every room to it and no longer says that no stair joins the floor to the ground, and the route to outside ends there. A front door in a wall that marks nothing, read as a door out high above the ground, now comes with how to mark it (ARE-70).
- The cost of a plan's work prices a new door, window or doorless opening in a wall that stays
  as the work of cutting it: the hole taken out, by the wall's kind and thickness, the reveals
  round it (a knock-through's too) and a lintel over it, marked assumed. A 2.4 m knock-through
  in a 300 mm wall is no longer one "new opening" line (ARE-71).
- A home with no bathroom, no kitchen or no way in is now asked about after the check, and the
  brief offers those rooms as Grid's assumption to confirm with the person (ARE-72).
- A bedroom of half a square metre, a living room one metre wide or a bedroom set to the living
  room use is asked about after the check, with no place or country needed (ARE-72).
- Ask for the clear floor in front of fixtures as a box on each one's centre line, per kind,
  such as a WC's 700 mm deep and 400 mm either side of its centre line: Grid gives the clear depth
  and the clear width to each side, by compass, what stands in the zone, the doors that swing into
  it and the zones it overlaps. A kitchen run of several units reads as one run, not as units with
  0 mm between them. Without a room it measures every room, and lists only the zones that fall
  short unless you ask for all. A firm's standard for the floor in front of a fixture can give a
  width too, and its kinds are any fixture kind Grid holds (ARE-73).
- Compare quantities before and after a change and price the difference with the same rates (ARE-74).
- Measure, schedule, describe, find and export the building as it stands before the work, as it
  will be after it, or both; get an area table of existing, proposed and change by room and use;
  and draw the demolition plan and the proposed plan by name (ARE-75).
- A row of houses stepping up a street, each named as a building, is measured house by house from
  the ground under it: six identical houses are each as high as the next, not higher the further
  up the street they stand. On a sloping site each building is measured from the lowest ground
  under its own walls (ARE-76).
- Storeys are counted per building, and a half level, or a mezzanine, standing inside the height
  of the storey under it is a split level of that storey: six two-storey split-level houses are two
  storeys each, with two split levels, never 24 storeys (ARE-76).
- A floor's floor to floor runs to the next floor over the same footprint, so a split-level house
  reads 2.8 m storey to storey, not 1.4 m to the half level beside it. The client sheet's cover
  gives the same figures: the floors of one building, the floor to floor between its storeys and
  each building's height to the roof from its own ground (ARE-76).
- A rooms-text rewrite measures the plan with the columns it keeps. A split checks patterned
  windows before reporting window loss, and an edit that changes one door's swing names the
  door and where it now opens (CMD-46).
- On a plan of many buildings (a housing site, a resort, a campus), an agent reads and changes one building at a time and never has to read the whole plan: it reads the building back as rooms text of its own, writes it back changed while every other building stays in the file as it was, adds a storey on top of it like one of its floors (the stair and the roof going up with it), takes it out with everything on its floors, or places a copy of it on another lot. A villa swapped for three townhouses is one call (CMD-47).
- New commands `grid areas`, `grid schedule`, `grid takeoff`, `grid measure <what>`, `grid count`, `grid find`, `grid fields`, `grid compare <plan> <plan>...` and `grid brief`, each running the tool server's reading tool of that name (`grid brief` reads the brief beside the plan and writes nothing) with the tool's own arguments as options. `--json` prints exactly the tool's structured answer, `--csv` a table where there is one (`grid areas --format csv` works too), and `--fail-on` exits 3 after printing the answer when it holds a condition, so CI can stop on it: `grid find --kind door --where "width < 0.8" --fail-on found`, `grid measure narrow --under 0.8 --fail-on short`, `grid brief --fail-on missed`. `grid check` takes `--fail-on problems` and `--fail-on notes` (a note not set aside as seen) and otherwise still exits 0 (CMD-48).
- Measuring a round room, a band or a room with a bowed side now lists each curve as one side, with its radius and its length along the curve, instead of the dozens of short straight pieces the curve is drawn by. A round room is described as round and its width across, a curved band by its length along its middle and its width, and a room turned on the drawing by its own sides and its turn, not by the box round it (CMD-49).
- Moving a side of a room now takes the side the way rooms text names it: `ne`, `se` and the other diagonals for an angled side such as a chamfer, `east.2` when two sides face east, a wall's id, or "facing" a room beside it. A side at an angle moves along its own line out of the room, and the walls that meet it keep their direction, so the corners keep their angles. Stretching a building turned on the drawing runs along the building's own axis instead of pulling one corner out, and a stretch that would bend a room out of shape is refused, naming the walls (CMD-50).
- The tool server keeps the plan it read, and what it worked out from it, until the plan changes: a second check, a measure or a picture of the same version of a large plan comes back in a fraction of the time, and a call with a floor the plan does not have, or a measure that needs a room without one, is refused at once. Any change to the plan file, its base plan or its trace image, by Grid or anything else, is read afresh. A room written as a polygon whose many corners lie on one circle is answered with how to write it as a circle, so it becomes one curved wall instead of many short ones (CMD-51).
- Grid costs an agent far less to keep connected: the tool list its host reads on every turn is about a fifth of what it was (about 39,000 tokens where it was about 185,000), and `grid mcp --tools view,areas,write,edit` lists only the groups an app needs, `view` alone about 7,900 tokens. The detail the list leaves out is one call away, in the new `grid_help` (CMD-52).
- `grid_find` and `grid_count` now ask about the plan's columns, and about any fixture, piece of
  furniture, point or column by the name or use of the room it stands in: "how many basins in the
  toilets" and "which columns stand in the meeting rooms" are each one question (CMD-53).
- `grid write <plan.rooms> --dry-run` tries the rooms text against the plan and answers as the
  write would, writing nothing, so learning the grammar or checking a change leaves no scratch
  plan in the folder (CMD-54).
- A plan on a slope can say where the ground is round the building: at its sides (`ground north 0 south -4.6`), as a fall (`ground slope 30% toward south`), or along edges of the plot, a street that falls along its edge (`ground edge 1 0 to -3`). `grid_set_site` takes the same as `ground_north` … `ground_west`, `slope` and `toward`, and `ground_edges`. Grid takes the one even slope that fits them, and says how far it is off any level it cannot meet (CNT-49).
- Every check and picture then reads the ground at the wall in question: a bedroom window dug into the hill is named as below the ground while the walk-out garden door is not; a terrace door over the falling garden is named as above the ground and is not a way out, while each door along a falling street is read against the street in front of it; a walk-out lower floor is a ground floor, in the footprint and the storey count; the height is measured from the lowest ground round the building; the facades and sections draw the ground as a sloped line and the 3D view tilts it. A plan with one ground level reads exactly as before.
- A plan keeps the site's address and its own name ("Harbour House") as you write them, so they live in the plan and not in someone's notes. Grid never looks an address up or checks it against a map. Rooms text writes them as `site address "12 Harbour Road, Bristol"` and `site name "Harbour House"`, and reading the plan back keeps them (CNT-50).
- `grid describe` says the site's name and address, a sheet with no name of its own is named after the site, the address goes under the cover's title and after the project in the title blocks, and the band under a drawing shows it beside the plan's title.
- The finishes of a whole plan are set the way a person says them: oak floors in every room but
  the wet rooms, a tiled splashback 600 high behind the kitchen run, tiles to 1.2 m all round the
  shower room, one feature wall, no skirting in the plant room. A band and a feature wall are
  measured on their own and taken off the room's wall finish, so a splashback is priced as the
  splashback, not the kitchen's whole wall face; a room with no skirting is measured with none
  (CNT-51).
- Points: an extinguisher, a defibrillator (AED), a fire alarm call point, a first aid point, a sensor, a desk point, a game's spawn point and a camera, and a fire and wayfinding set (you are here, a hose reel, a fire door's mark, an exit, a refuge and an assembly point), each drawn with a symbol of its own. Place one with `item fe1 extinguisher at 2,3` in rooms text or `grid_add_item name=extinguisher x=2 y=3`. A point can sit on a wall or outside the building without a warning (CNT-52).
- A drawing that shows points has a key with one entry for each kind, drawn with its symbol. A tag with words is listed in the key by its number, and the notes stay under the notes.
- Any item can carry facts of your own, such as an extinguisher's type and service date. They are written into the DXF and the IFC, and `grid_schedule of=items` lists every item with its place and facts.
- The opening, door and window schedules show each opening's phase and list removals in a
  **To be removed** section in both text and CSV (CNT-53).
- Find, count and colour parts by phase, and see new work in 3D and working facades (CNT-54).
- More fixtures: a bidet, a urinal, a vanity unit, a double basin, a towel radiator and a shower screen; a kitchen sink, a hob, an oven, a fridge (and a fridge-freezer), a tall unit and a wall unit; and a commercial kitchen's range, fryer, prep table, dishwasher and hood, which are drawn with their label in the plan and the DXF. Each has its own symbol and a plain size in Grid's library (CNT-55).
- A kind can be written in plain words, as a room's use can: `WC`, `loo` and `lavatory` are a toilet, `tub` a bath, `washbasin` a basin, `fridge-freezer` a fridge. A word Grid does not know is named with the kind it most likely means.
- An item can hang above the floor: `elevation` (`above 1.45` in rooms text) is the height of its underside. A wall unit floats over the kitchen run instead of standing on the floor, a wall-hung WC floats 0.2 m up, and the 3D view, the section and the IFC show them there. An item hung 1 m or more up is drawn dashed over what stands under it, takes no floor and keeps no one from their clear floor.
- WCs, basins, showers, baths, sinks and the other sanitary fixtures go into the IFC as flow terminals with a sanitary type, no longer as furniture.
- Measuring the site of several buildings now measures each one on its own: a face's distance runs
  square to it and stops at the first other building in front of it, every line names the
  building, the buildings are measured apart, and a curved face is given once. Every site answer
  now gives the coverage, gross external area, floor area ratio, homes, homes per hectare and
  parking per home, for the whole site and each building (CNT-56).
- Rooms can be counted, listed, coloured, cropped, scheduled and briefed by the group they belong
  to: the firm's room type (asked as `type` too), the tenure, or a household, department or zone
  written as a fact of your own. The room schedule and the sheet give each room's room type and
  tenure, and on a plan read in square feet, a count by area groups and prints in square feet
  (CNT-57).
- Grid works out where the sun is for a date and time at the site's latitude and longitude, the
  shadows the plan's floors, walls, fences and trees cast, the share of each garden, courtyard,
  terrace or planting bed in sun, and the hours of sun on each face of each building. A plan
  picture can show the shadows at a moment, a 3D picture is lit from the sun then, and a GLB can
  carry the sun as a light and the plan's north (CNT-58).
- In a view from inside a room, "toward south-west" now means the compass south-west once the
  plan states its north (CNT-58).
- A plan written from a consultant's IFC model keeps each wall's, door's, window's, space's and storey's own GlobalId, name and tag, and the IFC and DXF Grid exports give them back, so the consultant's tools see the same elements, not new ones. Grid's ids do not change (CNT-59).
- Building a room against a surveyed wall, or merging two rooms across part of one, keeps the wall's id and GlobalId on its longest piece; before, the wall was retired and every piece was a new wall.
- A wall shared with next door can be marked a party wall by the room's side ("the hall's west
  wall is a party wall"), and the buildings round the plan added with their heights. The 3D
  views, every 3D picture and a GLB of the whole building now show the site: the ground at the
  site's level cut to the plot, the neighbours, fences, gates, paths, paving, trees, and a pool
  sunk into the ground with its water; a party wall is drawn as a cut, and a shape standing on an
  upper floor stands up there (CNT-60).
- Furnishing a house is one request: every bedroom, bathroom, toilet, kitchen, living room and
  dining room gets its usual set of furniture or fixtures, each placed where Grid's checks find it
  clear of the walls, the doors and the other items, and Grid says which rooms it could not
  furnish and why. Two new typical rooms, a living room and a dining room. Several items can also
  be placed at their points in one change (CNT-61).
- A building's floors can be given their floor-to-floor, the distance from one floor level to the
  next, once for every floor or floor by floor, and Grid stacks them by it: a forty-storey tower at
  3.9 m floor to floor is 156 m high, with no elevation added up by hand. Each floor's walls meet
  the slab over it, and the rooms' ceiling height can be set in the same step. Writing a plan of
  more than one level now lists each floor's level and floor-to-floor, and the building's height
  with what it is measured from (LVL-24).
- `grid check` warns when a floor's height, which is its clear height, runs with the slab over it
  past the floor over it (a floor-to-floor written as the height), and when walls a storey high
  state another height than their floor, saying which won (LVL-24).
- Rooms text numbers a floor's rooms by its level: `{level}` in a label or a name
  (`repeat guest 6 east as {level}01 ...`) gives 101 to 106 on the first floor, and every copy of
  the floor numbers its own (201 to 206 on the second), with the rooms', doors' and flats' names
  to match. A label that is also a room's id is no longer refused (LVL-25).
- Every floor a tool or a command takes can be named the way people say it: "Second floor", "2",
  "level 2" or "third". A room whose name is on several floors is named with its floor in the
  answers, and comparing plans sums each floor's rooms of a name on their own (LVL-25).
- In rooms text a room's `height` now sets the walls it bounds: a cinema, a nave or a fly tower
  taller than its storey has walls as high as itself, a duct or a low store lower than its storey
  stops its walls at its height, and a wall between two rooms stands as high as the taller. Every
  other wall keeps the storey's height, the storey keeps its own (the floor above is not lifted),
  the flat roof steps up over the taller room and the room has its ceiling at its height. A room
  that would rise into a room of a floor written above it is refused with both lines (LVL-26).
- `walltype 0.05 partition height 2.5` gives every wall of that thickness that height, and a room
  line's `walls 0.05 partition height 2.5` gives the walls that room adds that height: booths and
  low screens in a tall hall (LVL-26).
- `grid describe` says the floor level and height of each room whose height or floor is its own
  (LVL-26).
- `grid check` warns when a wall of one floor rises past a floor above it where a wall of that
  floor stands in the same place, so one wall is counted on two floors (LVL-26).
- A call or a rooms text with several mistakes is now refused with all of them at once, so they
  can be put right in one go: rooms text lists every independent line problem (sizes, units,
  unknown rooms, overlaps), a tool lists every missing, unknown or unreadable argument, and the
  brief names every fault of a wish and keeps the rest of the brief when it holds a field it
  does not take (MSG-33).
- Set the plan's language once (`grid_set_plan language es`) and every tool answers in it: the
  floor areas and the schedules in Spanish, each figure with a decimal comma, and the change
  picture of `grid_diff` with its key and its labels in Spanish too. A tool whose own sentences are
  not translated yet says so in one line, in your language (MSG-34).
- No answer writes some figures with a comma and others with a point any more, and an estimate's
  sums use the plan's decimal mark.
- The CSV tables of the floor areas and the schedules give their lengths in the units the plan is
  read in (feet for a plan in feet and inches), named in each column's head.
- Writing a plan rooms first with the rooms named in Spanish ("Cocina", "Dormitorio") makes Spanish
  the plan's language, unless it has one already.
- The tool guide shows how to measure walking distance to the nearest exit (MSG-35).
- Client and check sheets are made several times faster on a large building (SHT-25): the
  building's envelope, each elevation and each section are worked out once per sheet instead of
  for every drawing that needs them, each page's pictures are drawn once for the PDF and its
  preview, and a row of a long table that fits its line is measured once. A still and a plan
  picture are drawn faster too. The pages, pictures and bytes are the same as before.
- A sheet in Spanish now says every sentence in Spanish: the area rules under each table, the
  schedules' rules, the limits of the checks and the kind of building a finding's figure was read
  for (SHT-26). No sheet names a tool, an argument or a command any more. A sheet in square metres
  prints no square feet (the room schedule's total gives the room count alone), the rounding note
  says lengths "as the plan shows them" when they are not in metres, and the opening schedule's
  rule names the unit its sizes are in. A sheet made from the clock is dated today where you are,
  not the UTC day, so one made just after midnight is no longer dated yesterday.
- A DXF of a plan with several floors holds every floor unless you name one: side by side in model space, each on a paper layout named after the floor. `grid export --floor all` writes one file per floor, and `--floor` takes a floor's name as well as its id; a file of one floor is named after that floor (`house-first-floor.dxf`), not its place in the list (VEW-72).
- Each DXF sheet shows the plan at the largest standard scale it fits on A3 (1:100, 1:200, 1:500 or 1:1000), or at `--scale`, and says so, with the scale it would fit at, when a floor does not fit (VEW-72).
- Door and window blocks are one schedule type each, so windows of different heights no longer share a block, and each carries its MARK, TYPE, WIDTH, HEIGHT and SILL. The mark is the schedules' (`D1`, `W1`), and the IFC tags its doors and windows with the same marks (VEW-72).
- A door's hand is said one way in the schedule, the DXF and the IFC: the side its hinges are on, seen from the side it opens toward. DXF door blocks end in `-RH` or `-LH`, and the IFC door styles say "right hand" or "left hand" (VEW-72).
- A GLB from `grid export` now renders well in a game engine, a renderer or a headset as it is: flat normals, texture coordinates in metres, and a material named for each kind of part (wall, floor, door, frame, glass, slab, roof, stair, column, item). An OBJ names the same materials and comes with `grid.mtl` beside it. Room floors stand 5 mm above the slab, so the two no longer flicker. `--no-roofs` leaves the roofs out, and `--arc-segments 32` writes a round wall with 32 pieces for a lighter model. `docs/3d-files.md` gives the axes (OBJ Z up, GLB Y up), the units and how every node and object is named (VEW-73).
- Ask to see every floor and you get one picture: each floor side by side, the lowest on the left, at one scale, under its name, and lined up on the same part of the plan (VEW-74).
- A cropped plan can now frame several rooms at once, a whole flat, a group of rooms that share a fact (such as one household of a care home) or a box of the floor, with some space round it, so a room is no longer drawn edge to edge. A crop of rooms upstairs draws that floor without naming it (VEW-74).
- A view from inside a room can now stand in a doorway, in front of a piece of furniture or in a
  corner, look at a fixture or any point, use any lens and tilt up or down, and keep upright
  lines upright in a one-point or two-point perspective. The camera no longer stands inside a
  kitchen run or other fixture, a small room is seen from its doorway looking diagonally across,
  and the room's walls are drawn full height around the eye instead of cut below it (VEW-75).
- A plan picture for a buyer, a client or a family: ask for the simple look and each room is coloured by its use, labelled with its name, its width × depth and its area in metres and in feet and inches, with only the overall sizes round the outside, the title or address and the floor's total area under it, and none of the check's notes. The garden stays green (VEW-76).
- A large-print form of it draws each room's name large, with its area, and no dimensions, for someone who reads small print badly (VEW-76).
- A window on a curved wall follows it: its gap, its lines in plan and the wall over and under it
  bow with the wall, and in 3D its frame and glass are split into facets inside the wall's faces,
  so a wide window in a bay or a pavilion no longer draws a flat slab across it. A door's leaf
  stays straight between its edges (VEW-77).
- A door or window may run on past the end of its wall onto the next one when the two carry on
  as one smooth run (no corner, no third wall at the joint, the same thickness and height), so a
  0.9 m door fits on an outline of many short curved walls and a window can cross where two arcs
  of an oval meet. On a whole round wall an opening may straddle the point where the circle
  starts (VEW-77).
- The 3D view, the stills and the preview draw glass see-through and tinted: every window, a door
  whose type is glazed (a glazed sliding door's leaves are glass) and a glazed wall. A view taken
  standing in a room shows the room's ceiling at its height instead of empty background, its walls
  at full height, and a plain sky through the glass. Floors, wall faces, feature walls, bands and
  ceilings are tinted by their finishes where the finish's name gives a colour or material, such
  as "Oak boards", "Grey tile" or "Sage paint" (VEW-78).
- A curved plan is dimensioned as a drawing of curves: each circle a curved wall lies on gets one radius, `R 6.00`, from its centre (marked with a cross) to the face that looks at it, and each curve that is not a whole circle its chord once, never one figure per straight piece of the curve. A round room written as many short straight walls gets the same, and no overall size for each piece. On screen, on sheets, in `grid draw` and in the DXF, where the radius is a radial dimension. In a facade and a section a curved wall is one face, its silhouette, so a drum is no longer drawn fluted and a bay no longer as overlapping boxes (VEW-79).
- `grid export --format geojson` or `--format json` writes the plan's geometry as data a program reads as it is: every floor in one frame (the plan's x and y in metres), each room with its outline, holes, a point on its floor, its centroid and its net area; each door, window and opening with its centre, its directions, its hole, its width and clear width, the rooms on each side, its sill, kind, hinge and swing, the room it opens into and the floor its leaves sweep; each wall's solid runs and centre line; each item's footprint; and every part's facts. A door's state (`door state`: open, closed, automatic or held open) and a keep-out zone (`keep out`) are facts you keep, and the file writes them. `docs/plan-data.md` is the file's contract (VEW-80).
- Floor pictures share one building frame by default. Grid writes a world file beside each PNG of a single plan, elevation or section, and the write answer reports the drawing origin (VEW-81).
- A GLB from Grid now opens in a game engine or a renderer ready to use (VEW-82). Every part's
  node carries what the plan says of it in its extras: its id, kind and floor, the rooms it stands
  in or between, and the use, finishes, type and your own facts when the plan has them. Each
  floor's parts are grouped by kind (walls, rooms, doors, windows ...). A door's leaf turns on its
  hinge. `--doors open` writes the doors open for a render, `--doors gaps` leaves the leaves out
  for a level to walk through, and `--doors markers` writes an empty marker in each door's place
  for the engine's own door. `--walls rooms` writes each straight wall as a piece for each room
  beside it, named by its rooms, instead of one mesh as long as the building. Your saved views
  are cameras in the file.
- `grid export --csv areas` (or `--format csv|xlsx --what estimate|takeoff|areas|doors|windows|rooms|finishes`)
  writes one of the plan's tables as a file for a spreadsheet, into `exports/` as
  `<plan>-<what>.csv` or `.xlsx`; `--out` keeps an earlier revision. Every CSV Grid writes now has
  its header on line 1 and the label in its last row. With a decimal comma the fields are split by
  semicolons and numbers written with a comma, lengths in the units asked for; a CSV starts with a
  byte-order mark; an estimate's amounts are rounded to the currency (VEW-83).
- Rooms text writes curved rooms in a few words: `circle 12 at x,y` (or `circle radius 6`), `oval 60 x 36 at x,y`, a round end on a side of a room (`arc 180 east of nave`), a band between two radii round a centre (`band 6.1 to 10 from 0 sweep 180 at x,y`) and a bowed side (`wall hall east curve radius 18`, `inward` to bow it in). Grid works out true curved walls, one where two rooms share a curve, and doors and windows go on them like on any other wall (WRT-78).
- Rooms text writes a floor's roof in one line, `roof gable pitch 45 eaves 2.7` (flat, gable, hip or mono-pitch, its pitch or ridge, `ridge runs east-west`, `high north`), its roof lights over a room (`rooflight r1 over kitchen, 1.2 x 0.8`), the plan's columns (`column c1 round 0.5 at 6,4`) and grids of them (`columns c 0.4 at 6,5, count 4 x 3, every 6 x 8`), and the plinth a building stands on (`plinth 0.6`, the same as `ground -0.6`). Reading a plan back as rooms text gives these lines again, with no JSON (WRT-79).
- A toilet over a store between a bedroom and a living room (or a WC and a cleaner's store between two offices) is written when the sizes run to the walls' centre lines (`sizes centre`) or outside faces (`sizes outside`), not refused with a gap "along 0.20 m" or "along 0.50 m". Written to the inside faces it already was, and the tests now hold that in every direction (WRT-80).
- Rooms text writes a renovation: `phase existing`, `phase demolished` or `phase new` on a room, door, window, opening, `place` or `repeat` line, or alone on a line for the lines after it (`phase existing` at the top marks a survey). Grid works out the walls before and after the work: a wall that stands in both is existing, one only before is to be demolished, one only after is new, and a door into a demolished room goes with it. `phase <word>` on a wall line marks that wall. Reading a plan with phases back as rooms text gives these words again instead of raw lines, and `grid write` takes that text over the plan (WRT-81).
- A curved wall written raw in rooms text may be given by its two ends and a point on the curve,
  its ends and a radius with the side it bows to, or a bulge as CAD drawings store it; Grid works
  out its centre and sweep and says them. `from` and `to` are read as `start` and `end` (WRT-82).
- When a curved wall's end lies on its circle but its sweep goes the wrong way round (or is given
  in radians), the check names the sweep that reaches the end, ready to copy (WRT-82).
- `grid write` and `grid_write_rooms` list the drawing's new problems by code and part, after
  their count (WRT-82).
- Rooms text writes the plan's structural grids, `grid G1 x 4@7.5 y 3@6` (names, a turn and the floors it is drawn on optional) and radial ones, `grid P polar at 15,10 rings 5.9 9 rays 0 to 315 every 45`, drawn with their rays, rings as arcs or whole circles, names and ring spacing. Columns stand at every crossing (`columns c 0.4 on grid G1`), at one (`column at grid 7/B 0.4`) or evenly round a circle (`columns ring 8 radius 5.9 round 0.2`, round the radial grid when no centre is written). A column with no floor stands on the floor at level 0 instead of being left out. `module 1.2` sets a planning module, so rooms and points are written in modules (`5mod x 4mod`). Reading a plan back as rooms text writes its grids as grid lines (WRT-83).
- Splitting a room no longer copies the facts that count something, such as seats or a head
  count, to the new room: the room keeps them, so a 30-seat office split in two still adds up to
  30 seats. Facts that describe the place, such as a department or a cost centre, are still
  copied. Merging two rooms adds up the numbers both carry, and says so (WRT-84).
- A fit-out on a base plan now shows and measures the whole shell: the base's columns and structural grid, its stairs and its fixtures (a chimney breast, a WC kept) are drawn, counted and exported with the fit-out, and the columns take their floor off the fit-out's rooms. A floor the fit-out lists keeps the base's levels, slab, outline and roof where it says none. They stay the base's: nothing is written into the fit-out, and moving or taking out one of them is refused, as a base wall is (WRT-85).
- `grid diff` names a wall, door or window type added, removed or changed, with its figures and
  the parts that take it, and each part that takes another type says which it was and which it is
  (WRT-86).
- A room whose finishes changed is a changed room in `grid diff`, surface by surface, instead of
  "Changes: none" (WRT-86).
- A curved wall that changed gives its radius, bulge and sweep before and after, and the picture
  draws its old curve outlined under the new one instead of the wall as unchanged (WRT-86).
- A balcony marked as outdoor space beside a curved corner of an outside wall gives no note that
  the wall has rooms on both its sides; a test now holds it (ARE-57).
- When a check left parts unlooked at for more than one reason, its line in the short report
  counts each reason on its own ("not looked at 23, by reason: 1, could not be drawn; 22, the plan
  states no ground level for the site"), so one part that could not be drawn is no longer read as
  every part left out (ARE-58).
- A plan that states where it will be built now gets the gross area usual there without being told again; saying a country still overrides it.
- Grid now gives a home's living area under air, the rooms that are heated or cooled measured to the outside face of their walls with the garage left out, and its total under roof, garage and roofed porches in. A plan built in the US leads with them in `grid areas`, on the client sheet's cover and when options are compared. Mark a room heated or not with `conditioned` or `unconditioned` on its rooms text line, or with `grid edit rename --conditioned yes|no`; unstated, a parking room is not under air and every other room is (ARE-60).
- A room's own type ("B2 double bedroom"), its tenure and the flat it is in can now be counted,
  totalled and searched, so "how many of each type" and "how much private floor against common"
  are one question. The areas and the comparison show the net floor by room type and by tenure
  on a plan where a room states one (ARE-61).
- Rooms text writes where the ground outside is in a line of its own: `ground -0.15` for a floor 15 cm above the ground, `ground 0` for one at it, or the distance and its way, `ground 0.15 below`. The sections, the facades, the 3D ground and the check of doors and windows below the ground read it, `grid describe --as rooms` writes it back the same way, and wherever Grid says a plan states no ground level it now says how to state it (ARE-62).
- The walk through a plan now reaches every room the way-out check reaches: a carport or the
  bays past a car park's open ramp are walked from their open side, and a wing reached only by
  its own stair from upstairs from that stair. A long room with one curved wall is said by its
  own sides (a 3 m stair is 3 m across, however it is entered). A flat whose front door opens
  onto a landing the plan does not draw is described as entered from the building's common
  parts. A route out of a floor no stair joins to the ground floor says that the check does not
  follow that floor's way out either (ARE-63).
- `grid diff` names rooms in its issues by the names you gave them, as its verdict and changes
  already did: a door that now joins other rooms reads `joined "Bedroom 1" and "Hall"`, no
  longer `joined "bed1" and "hall"`, and so do a room that no longer closes and a room that may
  only have changed its id (CMD-34).
- `grid init .` ends with `Next: grid check`, not `cd . && grid check`.
- `grid sheet` with no `--layout` writes the client sheet.
- A drawing refused for not fitting its paper says how much room the paper leaves for it after
  its margins and title block, next to the drawing's size.
- `grid diff --out <file.png>` writes the comparison's picture, as `grid draw` and `grid sheet`
  take `--out`. `--picture` still works.
- `grid mark` takes the plan after the marker's name, like `grid check` and `grid diff` do: `grid mark before plan.json`. `--plan` still works.
- `grid edit opening --help` says `--sill` is a window's sill and a door's threshold, so `--sill 0` is the way to take a door's step away (CMD-37).
- `grid diff` lists an opening that stayed where it was, or moved with its wall or room, once (CMD-37).
- `docs/rooms-first.md` has every line rooms text takes, by topic, with an example each: floors with their elevation, copies and rooms through floors, polygons, curved walls, raw parts, outdoor rooms, heights, open sides, roofs and repeated units (CMD-38).
- On a large plan (a tower of forty floors, a building of a thousand rooms) Grid's tool answers no
  longer run to hundreds of kilobytes that an agent's host refuses: each is kept to about 20 KB
  and says what it left out and how to get the rest (CMD-39).
- The npm package now carries the documentation (`docs/`), and its README says what each page is
  and how an agent reads it, instead of pointing at the repository (CMD-40).
- A new page, `docs/recipes.md`, starts the four things people ask for first: a flat for a
  property listing, a house over three floors, a shop with zones, and a plot with a building on
  it (CMD-40).
- The rooms page and the tool-server page no longer send a reader to a source file; the tool
  server's page says a ramp between two floors can be stated (CMD-40).
- Two agents, or two Grid tool servers, changing one plan at the same time no longer lose a change: each change waits for the other and works on the plan as it left it. An agent can also say which revision of the plan it read, and a change is refused, with what changed since, when the plan moved on (CMD-41).
- A follow-up change no other tool makes, such as raising a terrace, the height of some walls or
  the level a floor stands at, is one call now, on any host, instead of an edit of the plan file
  by hand: each value is checked against the plan's format and the drawing before anything is
  written, and the answer says what each field was and is now (CMD-42).
- `grid write --from survey.dxf` (or a `.ifc`) reads a drawing into rooms text beside the plan
  (`<plan>.rooms`) and writes the plan from it: the rooms from their outlines, an IFC's spaces or
  the regions the wall faces close round, their names, the doors and windows by the gaps they
  stand in, and an IFC's storeys with their elevations. The answer says how each layer was read
  (`--layers` reads one otherwise), what was assumed, and each room's area against the drawing;
  `--units` sets a DXF that states no unit. Every room, wall and opening keeps its DXF handle or
  IFC GlobalId as the fact `handle` or `guid`. Check the rooms text, change a line and write it
  again with `grid write` (CMD-43).
- Every change Grid makes to a plan now keeps the plan it replaced and a line in the plan's change log beside it (`plan.history.jsonl`, with the replaced plans in `plan.checkpoints/`): when, who, with which tool and what changed, facts and room numbers included. An agent can take the last change back with `grid_undo`, step by step, or put back any earlier version with `grid_restore`: a marker, the plan before the last change, a revision, a date and time or a commit. Neither overwrites a change made by hand or in another program without saying so. `grid diff` compares with any of those versions, and two earlier versions with each other (`--to`); `--show facts` lists every field that changed and `--show history` the log. A change of facts or numbers alone no longer reads as "Changes: none". A plan keeps its latest 20 markers, the oldest rolling off instead of a sixth being refused, and a marker keeps who set it and a note (CMD-44).
- A change written to another file (`--out`, `out`, a fit-out's plan) is refused, and nothing is
  written, when that file is `grid.json`, a file Grid keeps beside a plan (now also the
  occupancy figures, `<plan>.occupancy.json`, and the sheet's words, `<plan>.sheet.json`) or
  `firm-standards.json`, or when it is there already and holds no walls, rooms or openings, such
  as `tsconfig.json`. A new file, or another plan, is written as before (CMD-45).
- A plan with nothing in it to draw is no longer drawn as a blank page at hundreds of thousands
  of pixels a metre: `grid draw` refuses it with one line. `grid check` still says it is empty.
- A line of fixtures standing against each other, such as a cooking line, is now read as one run:
  only the two ends of the run are held to clear floor at their sides, and a kitchen run or a
  shower is never asked for side clearance. Where two runs face each other, the floor between
  them is said as an aisle (CNT-37).
- A door or window that names no type and states every size the default type would give (width,
  height, and the sill for a window) is no longer counted as one of the default type, so a small
  loft window is not listed as a 900 x 1200 window in a schedule (CNT-39).
- A room can now be a platform, concourse, ticket hall, check-in, security or gate; a ward, an
  operating theatre or an anteroom; a gallery, auditorium, stage, foyer, library, cafe or bar; a
  break-out, print, comms, phone booth, focus, wellbeing or training room; a lab, a cleanroom, a
  cell or a food-prep area. Area by use groups them, and each has a name in English and Spanish and
  its own colour in the drawing. Old words such as parlour and box room are read as the use they
  mean, and the word you wrote stays the room's name.
- A building can be a block of flats, a transport, culture, lab or custody building. Writing the
  kind as a plain word (hospital, apartments, airport, museum, prison) is read as the kind instead
  of refused. The checks read for homes cover flats.
- A floor below ground is no longer said to overhang the floor above or to sit back from the floors
  under it.
- The plot, its streets and set-backs, north and the site's trees, paths, pools, fences and gates no longer need the plan file edited by hand. Rooms text writes them in lines of their own (`plot 12 x 25`, `street south`, `setback street 5`, `setback all 2`, `north 135`, `north 30 clockwise`, `north up-left`, `site origin 0,0`, `site location 31.23,121.47`, `site tree oak at 3,4 canopy 5`, `site path drive 0,0 0,10 width 1.2`), `grid describe --as rooms` reads them back, and `grid write` keeps the parts of the site a text does not write. The plot's answer gives its area in acres too on a plan in feet and inches, and says which outdoor space the coverage counts (roofed porches and carports) and leaves out (open decks and terraces) (CNT-41).
- A plan can be furnished: an armchair, a stool, a desk, a rug and a plant are kinds of item now,
  beside the bed, table, chair, sofa and storage, and the library has Grid's own sizes for a
  sofa, an armchair, a coffee, side, bedside and dining table, a chair, a stool and a bar stool,
  single, double and king beds, a wardrobe, drawers, a TV unit, two desks, two rugs and a plant.
  Desks, armchairs and stools are counted as themselves, so a fit-out counts its desks and a
  restaurant its seats.
- Every fixture and piece of furniture now stands in the 3D view, the stills and eye views, the
  OBJ and the GLB as a few plain blocks, on the floor of its room: a table on four legs, a sofa
  with its back and arms, a plant in its pot.
- A rug lies on the floor: a sofa or a table may stand on it, and it closes no doorway, narrows
  no way through and stands in no one's clear floor.
- The library holds child-size things: a child's WC, a low basin, a cot, a nap cot, a changing
  table and coat rails at adult and child height. `grid edit place` takes an item's own
  `--width`, `--depth`, `--height`, `--clearance` and `--label`, and places a thing the library
  has no entry for by its kind with its size (CNT-43).
- "How many desks fit in the hot-desk zone?" is one call, or one command (`grid edit fill --room hot-desks --name desk --pitch 1.6 --aisle 1.2 --dry-run`). Grid repeats one library entry, a desk, a seat or a table with its chairs, over a room or a zone at your pitch, aisle and clearances to the walls and doors, rows back to back if you ask, clear of the columns and what is already there, and says how many fit, how they are set out, the floor each has and what is left over. A dry run only counts; `--replace` tries another pitch in one more call. The library has two new sets for cafés and meeting rooms, `table-4-chairs` and `table-6-chairs` (CNT-44).
- Rooms text writes fixtures and furniture in `item` lines: `item tub "Bath 1700" bath 1.7 x 0.7 in
  bathroom against north, at west` stands the bath against the north wall in the west corner,
  turned to face into the room; `full width` makes a built-in wardrobe the length of a wall, and
  `at x,y turn 90` places an item by its middle. `grid describe --as rooms` writes them back, and
  `raw item` takes Grid's own JSON (CNT-45).
- The tool server adds `grid_add_item`, `grid_move_item` and `grid_remove_item`, so an agent can
  put, move, turn and take out a fixture or a sofa without editing the plan file (CNT-45).
- A fixture or a piece of furniture against a wall now moves with that wall when a room side is
  moved, a wall is made thicker or the plan is written again from rooms text (CNT-45).
- `grid_find` and `grid_count` find and count fixtures and furniture, `grid_view` lists the items
  it draws with their boxes, and `grid_schedule of=fixtures` lists them; a phone scan brings in its
  furniture and appliances, and keeps whether each door was seen open (CNT-45).
- A car park no longer needs its bays and ramps written into the plan file by hand. Rooms text fills a room with rows of bays and the aisles between them (`bays b1 in deck fill, 2.5 x 5, aisle 6, numbered B1-01`), lays one row against a wall (`bays g in deck along north, accessible, count 4`), writes one bay (`bay p1 at 2,3, 2.5 x 5`), and a ramp between two floors, straight in its room (`ramp r1 from b1 to ground in deck, 4 wide, straight, runs east along north`), along its own middle line, or as a helix (`ramp h from b1 to ground in spiral, 3.5 wide, helix, turns 1`). `raw bay {...}` and `raw ramp {...}` take the plan file's own JSON. A kind word (`car`, `small`, `accessible`, `motorcycle`) gives Grid's own starting size, not a code's. The bays and ramps are the plan's own, so the drawing, the bay counts, the takeoff, the slab openings and the slope check show them. `grid describe --as rooms` writes them back as rows, helices and ramps in their rooms, and `grid write` keeps the file's bays and ramps when the text writes none, and says so (CNT-46).
- Grid holds equipment as items, never as walls: a rack, a generator, a pump, a tank, a fixed
  seat, a pew, an altar, a fume cupboard, a lab bench, a safety shower, a kennel, an exam table
  and a clinical sink, each drawn in 2D and 3D with a plain size in Grid's library, and
  `equipment` for any other thing, a box of the size and height it is given, called by its label.
  Equipment takes the floor it stands on and is counted by its kind (CNT-47).
- Rooms text lays one item out many times in a `row` line: `row r rack in hall against north,
  repeat 20, 10 rows every 2.4` writes 200 racks, `r-1-1` to `r-10-20`. `grid describe --as
  rooms` writes such a run of items back as one row line (CNT-47).
- An item keeps clear floor behind it and at its sides as well as in front: `clear back 0.6`,
  `clear left 0.9` in an item line, and Grid says when a wall or another item stands in it
  (CNT-47).
- A section now cuts the fixtures and furniture its line crosses and shows those beyond it, as
  the plain blocks the 3D view stands them up as: a kitchen cut through its island shows the
  island, and the run against the far wall behind it. A cut item is drawn in paper with a light
  outline, apart from the walls' solid cut (CNT-48).
- Every fixture and piece of furniture is in the GLB and the OBJ as its own object, `item_<id>`,
  on its own floor, or the file's note names it as left out; an item whose kind's blocks all
  stand above its height stands as its plain box instead of vanishing (CNT-48).
- A room's usual fixtures are one call: `grid_add_item` with `kitchen`, `bathroom`,
  `shower-room` or `cloakroom` and a room sets out each fixture against a side of that room where
  it fits, a smaller one where the usual size does not (a shower for a bath), and says what fits
  nowhere. The library gains the typical rooms `kitchen` and `shower-room` (CNT-48).
- A stair or a lift written once with `through <floor>` up to a roof floor is now entered there: on
  a floor where no door is written into it, it takes up its doors from the floor it is written on,
  in the same place, into the room of that floor its wall is shared with, such as the roof terrace.
  So the terrace and the lift on the roof are no longer said to have no door, and the roof is
  joined to the ground floor by the stair (LVL-19). A floor that writes its own door into the stair
  keeps it and gets none, and a door whose place faces the outside up there is not carried.
- A section through a floor that states a sloped roof (mono-pitch, gable or hip) cuts the roof
  along its slopes, from the eaves to the ridge, and the walls under it up to the roof: a loft is
  no longer drawn as a box with a flat slab at its eaves and its gable walls standing above it.
  The picture marks the eaves and the ridge, and draws each room's headroom bands (1.5 m and
  2.2 m, Grid's own) where the room has that much height (LVL-20).
- A roof can list box and gable dormers (`floors[].roof.dormers`): sections draw them and the
  headroom counts the floor under them. The 3D model, elevations, exports and take-off do not show
  them yet, and `grid check` says so.
- An outside wall (stated `exterior`) under a roof its floor states rises to meet the roof whatever
  height it states, in the 3D model, the IFC, the take-off and the checks as in the drawings: a
  gable end is closed by default, and a mono-pitch extension's walls no longer stop short of their
  roof. A wall on the outside that is not stated exterior keeps its height, and `grid check` names
  the gap over it.
- `grid_measure what=wall` gives a wall's height along its length under such a roof.
- A stair no longer needs the plan file edited by hand. Rooms text writes one in a line of its own, laid in a room (`stair st from ground to first in hall, 1 wide, U, runs north`, or `straight` and `L`, with `then west`, `along east` and `risers 16`) or along its own walking line (`..., 0.9 wide, run 1,1 1,4.5`), and `raw stair {...}` takes the plan file's own JSON. The stair is the plan's own, so the drawing's treads and break line, the sections, the 3D model, the IFC export and the way-out check show it. `grid describe --as rooms` reads every stair back as a line, and `grid write` keeps the file's stairs when the text writes none, and says so (LVL-21).
- In rooms text, `copy <floor>` can turn, move and scale the floor it copies:
  `copy f00 with openings turn 15 about 4,4 move 0.5,0 scale 0.95`. The rooms keep their areas
  (or are scaled), the walls keep their thickness, and doors and windows stay on the same sides
  of the same rooms. A room that rises `through` floors stays where it is (LVL-22).
- `repeat floors 39 from f00 with openings turn 2 rise 3.4` writes a 40-storey tower twisting 2°
  a floor in one line: `f01` to `f39`, each turned, moved and scaled once more than the one below
  and 3.4 m higher. The plan file holds every floor written out, with the same ids every time.
- A site of several buildings (a housing estate, a campus, a row of terrace houses up a street) no longer needs its buildings added by hand to the plan file. Rooms text writes `building row-a "Row A" pad 2.5ft`, then the floor lines that are that building's own, up to `end` or the next building line; or `building row-a floors ag a1` names floors written anywhere. Each building counts its levels from its own ground floor and stacks its floors from its `pad`, the level of its own ground. `grid describe --as rooms` reads every building back as a line, and `grid write` keeps the file's buildings when the text writes none (LVL-23).
- Each building is read on its own ground: its own ground floor, so its way out is checked; a door to the outside opens in mid-air only above its own ground; a floor with no stair names its own building's ground floor; its height is measured from its own pad (or the site's ground, or its ground floor) and its storeys are its own, so two identical rows on different pads are the same height and six two-storey houses are six of two storeys. The site measures give each building's footprint and the edge of the plot it comes nearest, and the IFC export writes one building for each, holding its own storeys. A plan that names no building reads exactly as before.
- The walk no longer says a table standing metres into a room is "in the wall you stand in".
  An item against an inner wall that faces back at you, such as a step in the outline, is said
  as standing clear of the walls, with how far ahead and to which side (MSG-31).
- An agent whose host shows only the opening of Grid's instructions now still reads what Grid
  makes, that the brief comes first, how to retell a report with its label, and that room names
  travel with every export (MSG-32).
- In a sheet PDF, search, copy and screen readers now get the characters you wrote. Characters such as 小, 方 and 面 used to come out as look-alike Kangxi radicals (⼩, ⽅, ⾯) (SHT-19).
- `grid sheet --scale 1:100 --paper A3` now draws every floor of the building, one page each, all at 1:100 on A3, each with its scale bar and north arrow, in one PDF, with an SVG and a PNG of each page (`-page-1`, `-page-2`). `--floor` still draws one floor alone. A floor too large for the paper is refused by its name, with a paper and a scale that fit and the number of pages `--split` would take; `--split` cuts it into parts at the scale, one to a page, each saying which part it is, with a dashed line where the next part continues (SHT-20).
- A client sheet's cover leads with the figures the building is judged by: a station's platforms
  and gates, a hospital's beds and operating theatres, a shed's loading doors and the clear height
  of its tallest room, a concert hall's seats and the clear height of its hall, a block of flats'
  homes and bedrooms. It never says "0 bedrooms" of a building with no reason to have any, and a
  mezzanine or a terrace inside a taller storey no longer gives the floor to floor. The cover adds
  the height to the roof, the gross external area and, with a site boundary, the floor area ratio,
  prints six figures at most (the rest in one line) and says its rounding rule once (SHT-21).
- Rooms alike on a client floor are one row: sixty bedrooms of one size are "60 × Bedroom", with
  the area of each and their sum.
- Alike floors are printed once, as a typical floor naming the floors it stands for, followed by an
  area schedule by floor and by use: a tower of forty alike floors is a few pages, not forty.
- Writing on the drawing no longer needs the plan file edited by hand. Rooms text places notes, tags, symbols, the key and the sketch in lines of their own, by floor, in a room or at a point: `tag "You are here" at 3,4`, `tag "FE" in kitchen`, `symbol entrance at 2,-0.5 "Way out"`, `key`, `sketch shape garden 0,-1 8,-1 8,-6 0,-6`, and `route exit 2,5 2,1 6,1`, the way out drawn as a line with an arrowhead at its end. `on <floor>` names the floor (a line under a `floor` line is on that floor), `id <id>` names the entry. The drawing, the sheet and the DXF export show them as they show every note and sketch. `grid describe --as rooms` reads them back as these lines, and `grid write` keeps the file's when the text writes none (SHT-22).
- `grid sheet` now follows the floor plans with an elevations page, every side of the building, and a sections page, sections A and B, all at one true scale on A3 with a scale bar and a title block. The section lines are marked on every floor plan of the sheet (SHT-23).
- Grid refuses approval and accessibility claims in quoted headlines and introductions. The cover gives access shortfalls priority over long introductions (SHT-24).
- A section drawn through the tool server is now black on white with lines in millimetres, as
  `grid draw --section` already drew it, instead of the working look with near-black wall fills.
  Ask for `look` working to get the old picture (VEW-60).
- A facade (`grid draw --facade`, the sheet) draws a gable end whole, from the eaves up to the
  verge, under a sloped roof a floor states. Before, a loft whose walls state 2.60 m drew a line
  across the gable at 2.60 m, the edge of nothing, and left the triangle above it empty (VEW-61).
- A view the agent draws can be saved as a file in the project: a PNG, SVG or PDF, with a small
  `.view.json` beside it giving its size and, for a plan, the part of the plan it covers
  (VEW-62).
- A client or check sheet now comes with a small picture of each page, so the agent looks at it
  before handing it over (VEW-62).
- A facade now draws each window as it is built instead of one thin rectangle: its frame, a sash
  for each part that opens, its glass in a tone of its own with the bars where two panes meet, a
  sill under it and a head over it. The window's kind decides its panes: a fixed window one, a pair
  two with a bar between, a casement that opens in part beside a fixed pane, a sliding window two
  sashes passing. A kind given by the window's type is drawn too. The sill and head are Grid's own
  drawing sizes (0.05 m and 0.15 m deep): the plan holds none (VEW-63).
- `grid export --format glb` and `--format obj` with no `--floor` now write the whole building:
  every floor, with its slab, roof and parapet, each at its elevation, as the 3D view stacks them.
  The GLB holds one root node, `building`, with a child node per floor named by the floor's id and
  raised to its elevation, so a 3D program shows the floors as a tree. The OBJ writes every point
  at its height in the building and opens each floor with a comment naming it. Naming a floor
  still gives that floor alone, now at its elevation too, so files of single floors land where
  they belong. For a plan of several floors the command says which floors the file holds and
  which it does not. A DXF still holds one floor, the ground floor when none is named (VEW-64).
- A section now draws the earth under the ground line, hatched, down to a metre under the lowest
  thing it cuts below the ground. A basement, a car park's levels or a sunken room is dug into it,
  from the outside face of its walls and the underside of its slab, so it no longer hangs in white
  space; the earth lies over a basement that reaches under the garden. The ground line and the
  earth run to the edges of the drawing instead of stopping 1 m past the building (VEW-65).
- The 3D view, `grid draw --3d` and every still now lay the ground at the level the site states
  (`site.ground`), else at the ground floor's floor, and draw it as a surface: basements, a car
  park's levels and a slab under the garden show through it faded, as buried, instead of standing
  in the open like more storeys on the grid. The ground is cut away over the building, and a floor
  below the ground shown as a cutaway is drawn whole under the grid's lines (VEW-66).
- `grid edit trace` sets the trace image under the plan and lines it up: the picture, the floor
  it lies under and how strongly it is drawn; where its corner lies and its turn; and its scale,
  stated, read from a scale bar (its two ends and the length marked on it) or any two points of
  known distance, or set together with its place and turn by pinning two of its pixels to two
  points of the plan. No hand-editing of the plan file (VEW-67).
- A page of a PDF can be traced: a scanned sheet's picture is drawn under the plan, from the
  page the plan names. A page drawn only in lines, as a CAD program exports one, is said not to
  be drawn, with how to trace it (VEW-67).
- The preview's 2D drawing now shows the trace image under the plan too (VEW-67).
- Plan pictures fit names and areas inside the room they describe. Repeated names carry their room numbers, and tight rooms can use a number with a key under the picture (VEW-68).
- In a section, the risers of a stair lying beyond the cut are drawn each at its own place and height, so a flight seen at an angle steps up and away. A section along a stair no longer draws a line from the floor at its foot up to its top, which with the edge of the floor above closed off the room under the stair as a box (VEW-69).
- A picture of a refurbishment with several floors now says how many of the parts to be
  demolished are on the floor shown, names them, and says which floors hold the others (VEW-70).
- Elevations draw pitched roofs projecting beyond the walls, with the covering, verge and gutter following the eaves (VEW-71).
- A room drawn as a polygon in rooms text stands where its points say. `at x,y`, a side or a
  corner written on the same line is refused, where `at` moved the room by that much and a side or
  corner was dropped, both without a word. For `at`, the refusal gives the points moved, ready to
  write (WRT-63).
- `grid diff` says a note that `grid check` gives once for several rooms, such as rooms with no
  door, as one issue when rooms join or leave it: "Note room/no-door changed (now also "Meeting";
  "Office 2" and "Office 3" no longer)". Before, merging two of those rooms printed the whole note
  twice, once as new and once as gone, and counted two issues (WRT-64).
- A door between two rooms written `opens out` or `opens in` is refused, because neither room
  is the outside, and the refusal now says how the words are most often meant: `opens out` is out
  of the smaller room (a toilet or a store opens out into the room beside it), `opens in` into
  it, and for two rooms the same size the room named second. That way is offered first. A door
  between two raw rooms, or a raw room and another room, was written opening into the room named
  second without a word; it is refused the same way now (WRT-65).
- A room cut from a corner (`inside <room> corner <c>`) may now be exactly as wide or as deep as
  the room it is cut from: a cupboard under a stair as wide as the stair, a sleeping loft across
  the whole width of a cabin. It is written as a strip with one dividing wall, or a dividing line
  with `open`. A size that with its wall comes to the whole side takes the whole side, and the
  answer says so. A cut that does not fit is refused with the sizes that do (WRT-66).
- When rooms placed by hand leave a gap that Grid makes a wall thicker than the walls line's
  inside walls, the answer now says how much thicker it is, how much floor is in the wall rather
  than in a room, and the size of either room that closes the gap. A wall between two indoor
  rooms that is as thick as the outside walls is said too, where it used to pass without a word
  (WRT-67).
- A `raw` line written with capitals, such as `Raw stair {...}`, is now refused for its kind,
  naming `raw stair`, the kinds raw takes and where a stair goes, never as a word rooms text does
  not know. `Raw wall {...}` is refused offering `raw wall`, as rooms text is read in small
  letters (WRT-68).
- Rooms text says what is wrong with a floor line. `floor g 0` says the 0 stands where the
  floor's name goes, that a name is written in quotes, and offers `floor g level 0`; a quoted name
  written after the settings is offered back right after the id; and `slab` with nothing after it
  says it takes `slab <m>`, the thickness of the floor it stands on. A walls, doors or windows line
  that ends on one of its own words says that word needs its value, where it said the word was
  not understood, and `slab` on a walls line says it is written on the floor line (WRT-69).
- A plan whose walls, doors or windows take their type from the plan's default types can be read
  back as rooms text (`grid describe --as rooms`) and written again (`grid write`) without every
  part gaining that type as its own. The file names a type only on the parts that named one, and
  leaves to the default type what it gives, so a later change of the default still reaches every
  part it types. It used to name the default on every wall and window, so changing the default
  no longer reached them (WRT-70).
- Writing rooms text made of `raw` lines (such as the read-back of a plan rooms text cannot give
  back) answers with the floors, rooms and inside area written, and says on the count that the
  rooms were written raw: "2 floors, 5 rooms (all written raw); …", or "(1 written raw)" when some
  were. An earlier build answered "0 floors, 0 rooms" for such a text (WRT-71).
- `grid edit add-opening` puts a door, window or doorless opening in a side of a room
  (`--room bath --side north`) or in the wall two rooms share (`--room hall --between living`),
  centred or placed from a side (`--from west --distance 0.25`), with `--width`, `--height`,
  `--sill` and `--kind`. A door can say the room it opens into and its hand. It adds only that
  opening, so it works over a plan with phases (the opening is new work) and over parts written
  by hand, where writing the whole plan again from rooms text is refused (WRT-72).
- A renovation no longer starts with editing the file: Grid marks the plan as it stands as
  existing, so every change after it is the work; marks walls, doors, windows and rooms as
  existing, demolished or new, by id or by room; and writes one plan with phases from two plans,
  the building as it stands and as it will be. `grid edit start-works`, `phase` and
  `phase-from` do the same from the command line.
- To fix a survey without making building work ("the hall is on the right, actually", "you
  missed a window"), pass `--correction` to the edit. `grid edit mirror --how left-right --keep-north` mirrors a plan
  drawn the wrong way round and leaves its north where it was (WRT-73).
- What the person says about the parts of a plan can be recorded now, without editing the plan
  file by hand: a department, a status, a zone, a head count, a room number. Rooms text writes
  them on a room's line, `number "2.03"`, `dept "ED"` and `facts department=Sales capacity=4`,
  and `grid describe --as rooms` writes them back there, so a plan read back and written again
  shows them (WRT-74).
- A fit-out can be written and started now, not only read: rooms text takes a first line
  `base shell.json`, and its rooms rest on the walls of that base plan their faces lie on, so the
  shell is never drawn twice. `grid write` writes the fit-out with only its own walls, rooms,
  doors and windows; `grid describe --as rooms` reads it back with its `base` line; and
  `grid edit fit-out --base shell.json` starts one with the base's rooms as its own (WRT-75).
- Terraces, balconies and other outdoor rooms now have open edges by default. Rooms text can add railings and parapets, or open a side of a room or unit. Plan drawings distinguish outdoor fills, open edges, railings and low walls (WRT-76).
- State a thicker wall between rooms to draw it at its real width. Scans can
  also join two measured faces up to 1.8 m apart into one wall (WRT-77).
- A room marked as a void, open to the floor below, is no longer counted as floor. It adds nothing to the net, gross internal or gross external area of its floor, to the floor, ceiling or skirting of the take-off, or to the "inside in all" of a write's summary. A cabin of 18 m² with a loft void no longer reads 36 m² gross internal. The void is still listed with its size, and its open edge is given as a guard length in the take-off.
- A brief's `corridor_width` is now judged at each corridor's narrowest point from end to end, the
  same figure the accessibility measure gives, so a corridor that is narrow along most of its
  length is no longer met because one end is wide (ARE-17).
- The way out of a room upstairs or in a basement now goes down or up the stairs to a door on the
  ground, as the way-out check reads it, with its walked length; a balcony door upstairs is no
  longer taken as the way out. A door in a curved wall is walked from either side. When a walked
  length cannot be given, the answer names the room and why. The walk-through goes into every
  room an open side joins, a well in the floor too; from a room's middle it faces square to the
  room and gives its whole size; and an island or a table clear of the walls is said where it
  stands ("its near side 1.4 m ahead, across your way"). `grid describe` says a door leads in
  from outside whenever the check reads it as a way out, and an open side to the outside is a
  way in (ARE-18).
- When the plan states the ground level, a bedroom's window or door in an outside wall that lies
  below the ground is no longer counted as a way to escape. A bedroom whose only outside openings
  lie below the ground is reported as having no window or door to escape through, and the line says
  why and points to the note on each opening. An opening with a light well or other outdoor space
  drawn in front of it is still counted (ARE-19).
- Gross external area is never below gross internal, nor gross internal below the net, without a
  word: a figure the drawing puts out of order is marked not proven, with why. A courtyard marked
  as outdoor space inside the walls is now out of the gross internal area too, also behind an open
  arcade, and `grid_areas` can measure one building apart from the one built against it
  (`apart_rooms`) (ARE-20).
- A route to the outside is now walked to every way out and takes the nearest, where it used to
  take the first it met, which could be a door many metres further. The answer names the way out
  it took and lists the others with their lengths (ARE-21).
- A lift shaft drawn as a room on floor after floor, one over the other, now counts once in net
  area, on the floor it rises from, as a stair does. A tall building's net area and net to gross
  figure no longer hold the shaft on every floor (ARE-22).
- The walk now says each room's width and depth as the room is drawn, also when you come in through a wall that is not square to the room (ARE-23).
- The plot coverage is now the enclosed building over the plot: open outdoor space, such as a
  terrace, a pool deck, a garden or a balcony, is left out of it, as it is of every area, and a
  roofed one such as a porch still counts. A plan that has open outdoor space also gets the figure
  with it counted, said apart, and each set-back distance is given to the enclosed building with the
  distance to the open outdoor space beside it (ARE-24).
- A corridor's narrowest point is measured to its walls and fixtures themselves: a corridor
  whose walls stand 1.80 m apart measures 1.80 m, not 1.78 m, and is no longer set under a
  1.80 m figure of yours. A curved corridor measures across its curve, a jog in a side or a
  piece of a curve is never taken for an end, and a long corridor is measured in a fraction of
  a second (ARE-25).
- A room's turning circle, free floor and the other measures that depend on fixtures now say which
  fixtures they left out and why. A toilet with no height used to leave its room reading as holding
  no fixtures, with a clear turning circle; the answer now names the toilet and its missing height
  (ARE-26).
- A door is now judged the same way by the brief, the accessibility measurements, a firm's door standard and `grid check`: by its clear width, leaf by leaf, unless the brief says the figure is for the leaf or the hole. Each leaf of a double door has its own clear width, a sliding, pocket, roller or garage door keeps its whole opening, and `grid check` lists the figures of your brief the drawing misses. A firm's figure now carries the firm's own note on where it comes from (ARE-27).
- A dividing line between two rooms is no longer taken as a way outside where it runs on beside one room only, into the wall it meets or past the end of a narrower room. A ring of corridors round a courtyard joined at its corners by dividing lines, with no door out, now says it has no way out, and a stand in the middle of a hall no longer finds the outside a few metres away along a line. Rooms text now ends each dividing line where its two rooms stop sharing an edge. The route out from a floor that nothing joins to the ground floor says there is no way out from that floor, and why (ARE-28).
- A room named as outside (a terrace, a garage, a lanai, a playground) is now the outside to the
  building, as outdoor space is: the walls round it face outside, and its floor is in no net,
  gross internal or gross external area. Before, it was left out of the net and gross internal
  figures but counted in the gross external one, and its walls still counted as inside. The
  summary of a write says "N m² inside, plus M m² outdoor or void", so the total is not read as
  the whole footprint.
- A route to a stair or a lift is now walked to its door, not to the middle of the room, so two
  identical stairs measure the same from the same place and the nearest stair no longer flips on
  the room's shape. A route can start at the room's middle, the door it leaves by, its farthest
  corner or a point you give, and the answer says both points.
- A taped length that cannot be read (a negative or zero length, a side with no wall, one corner
  alone) is left out with its own line, and every other taped length is still set against the
  drawing in the table (ARE-31).
- A corridor carried through an opening as wide as the corridor, or a bay whose mouth is one opening, no longer gets "ends on another wall inside one of its openings" notes on the check, the drawing and the sheet. A wall whose centre line meets the other wall at a jamb, within 1 mm, makes that jamb, so a row of identical blocks gets the same answer for every block (ARE-32).
- A brief can ask for "at least 4 toilet rooms" or "at most 2 kitchens" with `count_at_least` and
  `count_at_most`, and the line says "asked at least 4, drawn 6". `at_least` and `at_most` stay
  square metres, and a small whole number there on the rooms of a use, with no unit in the quote,
  is refused instead of being read as m² (ARE-33).
- A room whose inside faces form a rectangle keeps its size across by up, even when one of its sides runs partly along an outside wall and partly along an inside wall of another thickness. In a plan in feet (outside 6 in, inside 4.5 in, say), such rooms were drawn with a step a twentieth of a millimetre deep, lost their W x D in `grid describe` and the areas, and were read back as a polygon (ARE-34).
- A stair room that lies only partly over the stair room below it, as the half flights of a
  split-level house step aside level by level, now loses from the net area only the floor that
  lies over that open stair; the rest of it, a landing or its own half flight, counts on the level
  it serves, and the answer says how much was taken off. A level whose 7.22 m² stair room overlaps
  the one below by 1.1 × 3.8 m now loses 4.18 m², not all of it. A stair room wholly over the one
  below is still counted once, on the floor the stair rises from (ARE-35).
- A door that opens onto a terrace, porch or other outdoor space that reaches the street is now
  read as the way in, so the walk through a restaurant or house starts there and the access
  measures take it as the entrance, not a service door straight into the kitchen. A front the
  plan names is honoured the same way (ARE-36).
- A door or window onto a light well, an area, a cutting or the foot of a ramp is no longer named
  as below the ground. If the light well you drew has its floor above the opening's foot, the note
  names that light well so you can lower it (ARE-37).
- A brief wish for rooms by name, such as three "Consult" rooms, now counts "Consult 1",
  "Consult 2" and the like, and the line says which rooms it counted by name (ARE-38).
- Gross internal area no longer leaves out a wall that was built as an outside wall but now has
  rooms on both faces, such as the old end wall of a building after an extension (ARE-39). Its
  floor counts; the wall keeps its kind.
- A yard, courtyard or terrace that no door, opening or open side reaches is now said to have no
  door, as a room is (ARE-40).
- A floor with no way out now says so for each room that has a door, not only for the floor: none
  of them has a route out (ARE-40).
- Lengths taped on site are now set against the building as it stands, not as the work will make it, so `grid check` and the answer of every change show the same table (ARE-41).
- When one floor's gross area cannot be worked out, Grid now gives the total of the other floors
  and names every floor it left out, with why, instead of only saying the total is not known
  (ARE-42).
- A flat that opens onto the common stair or landing only through plain openings or open sides,
  with no door anywhere on its way in, now gets a note in `grid check`: it has no front door
  that could be shut (ARE-43). A flat with one real door, or one joined by a stair, is not noted.
- A brief figure for "step" now looks at every step on the way in, as the access measure does:
  a door's sill, a raised floor between two rooms and, when the plan states the ground, the step
  from the ground up to the entrance floor. Drawing the doors flush no longer closes the line
  while a floor is still raised (ARE-44).
- The route measure now always gives how far a route is walked, each room's share, the narrowest door and whether a body or trolley gets through, with or without a width (Grid's own 0.9 m indicator when none is given), so a length and a width check no longer come in separate answers (ARE-45).
- A door or opening that a fixture or a piece of furniture leaves no clear width in is now treated as
  closed. A kitchen run across a bedroom's only door no longer lets the walk or a route enter the
  room, and the check lists the room as one no route reaches until the item is moved.
- A step, sill or tolerance under 0.1 m is written to three decimals in metres (a 15 mm step reads
  0.015 m, not 0.01 m), and a figure you gave in the brief is written back exactly as you gave it
  (ARE-47).
- A brief wish that two rooms not touch now reads the doors and open gaps between them, not only
  a shared wall: two waiting rooms that both open into a reception by doorless gaps are missed,
  "joined through "Reception" by two open gaps" (ARE-48).
- Writing a plan that records what stands (every part existing, taped lengths kept, or only measured or scanned marks) no longer asks for a brief (ARE-49).
- A door too narrow to pass now gets one note, the check's, instead of that and a question saying it still counts as a way through (ARE-50).
- A ground floor whose only doors to the outside cannot be passed is no longer said to have no door to the outside: the note says its doors cannot be passed, and each has a note of its own.
- With no place stated, the report says "No place is stated, so no code figure was applied" and no longer mentions the US figures.
- Walls lower than a door (railings, parapets, balustrades) no longer set what the typical wall of a floor is, so a floor of tall walls with many low rails is not flagged for its tall walls. A floor that states its height holds its walls to that height.
- The take-off's ramp lines write each unit once ("3.00 m up over 35.75 m") and name the floors a
  ramp joins by name, not by id (ARE-51).
- A brief with one wrong line (a wish said by the person with no quote, a number out of range)
  now keeps the lines that are right, and says which line was left out and why, instead of
  refusing the whole brief (ARE-52).
- A distance between two walls, doors, windows or rooms is no longer called "clear" when the
  straight line between them goes through another wall: the answer says "overall, through wall …"
  and names the walls (ARE-53).
- When the phases leave a room out of the areas, the answer now says so: it names the room, the wall it
  stands without, and the pattern that fixes it (rooms knocked into one are both demolished, the room they
  become is new), instead of only "could not be measured" (ARE-54).
- The take-off of a plan fitted out in a base plan lists its own partitions, doors and finishes
  only: no slab, no roof and none of the shell's outside walls. A mid-floor office is no longer
  given a ground slab, a roof and the shell's wall (ARE-55).
- A brief wish for a room with a name and a use ("Utility", used as utility) is now met by a room
  drawn under another name, such as "Utility / laundry". The line says which room it took, so you
  can confirm it is the one (ARE-56).
- The first thing an agent reads from Grid now says that Grid draws floor plans for any small
  space (a van, a cabin, a module, a container) as well as whole buildings, with a picture and
  the free-floor numbers in one or two calls, and makes a whole-building 3D model (CMD-16).
- A host that checks Grid's answers against the schema the tool listed no longer refuses
  `grid_check` with a country, or `grid_schedule` for rooms, openings, flats, doors, windows or
  finishes, so an agent keeps using them (CMD-17).
- With no plan named, `grid` and the tool server now use `plan.json` in the folder they run in,
  whether or not the folder holds `grid.json`, for reading and for writing. When that file is not
  there, the refusal names the folder and the file it looked for and what to do (CMD-18).
- A new tool, `grid_project`, lists what the folder holds: its plans, the plan used by default, and
  the files kept beside each (CMD-18).
- `grid_write_brief` no longer writes over a brief that is already there unless `replace` is true.
- Grid makes the folders a file needs when it writes it, inside the project folder, for example
  `grid draw --out pictures/plan.svg`. When it can't, it says so in one line (CMD-19).
- Handing Grid a DXF, DWG, IFC, PDF, PNG or JPEG file where it wants a plan now says what the file
  is and that Grid does not read it yet, with what to do instead (write the rooms as rooms text,
  or lay a picture under a plan as a trace), instead of a fault about JSON or UTF-8 (CMD-20).
- A room, wall or opening id Grid does not know is now answered with the five ids nearest it,
  not the plan's first thirty rooms. An id with a floor prefix the plan's rooms do not carry
  (`f3-room-310` for `room-310`) finds the room it hides (CMD-21).
- The figures an agent copies from Grid's structured answers match the text: a room of 27.36 m²
  is no longer 27.359999999999985, a depth is 3.1 and not 3.0999999999999996, and a 20.295 m²
  room is 20.3 in every place it appears (CMD-22). Areas, the take-off and the schedule can also
  be asked for as compact data, with the totals first.
- A pitched roof the plan holds is no longer described as flat: the tool text and the answers of
  the 3d and facade views name the roof each floor states (a hip, a gable, a mono-pitch roof, with
  its pitch), and say a flat roof is taken only where the plan states none (CMD-23).
- Every place an id is typed reads it by one rule: rooms text, every tool, `grid edit` and
  `grid diff --rooms`. An id one of them takes, all take, and `grid diff --rooms baño` reaches the
  room rooms text wrote as `bano` (CMD-24).
- Rooms text that writes an id with letters that have no plain form (`客厅`) is refused with a
  plain id to write instead, made from what the part is (`living` for a living room), and the
  line that keeps the name in quotes: `room living "客厅"`.
- A plan whose file holds such ids, written before ids were plain or by hand, reads back as rooms
  text with plain ids in their place and every name as written (`grid describe --as rooms`), and
  that text writes back over the plan, so the plan gets ids every tool takes without its file
  being changed by hand.
- `grid draw` with a PNG (`--png`, `--3d`, `--view`, a facade or a section as a PNG) and no `--out`
  is refused when the output is a terminal, and says to name a file with `--out`. Nothing is
  printed. Sent to a file or another program it writes the picture as before (CMD-25).
- An IFC reads a name with an emoji or another character beyond the basic range as typed
  (written as one code point, not two halves).
- The IFC project and building carry the plan's own name, not the file's name; the doors and
  windows carry their id as their tag and a door or window property set.
- `grid export --format ifc --date 2026-01-31`, or `SOURCE_DATE_EPOCH` set, writes the same bytes
  every time.
- A sketch arc that goes all the way round is a circle in the DXF, and a door or window block on a
  curved wall is named by its stated width.
- `grid draw --out site.png` writes a PNG without `--png`; the ending of the file names the format
  when no format flag does. `--png` or `--3d` with a `.svg` file is refused by name (CMD-27).
- The guide for agents no longer says an unknown room use is only noted. It says rooms text
  refuses the word on its line and lists the uses it takes, and that `other` or `-` is the way
  out; only a plan file reads it with no use and a note (CMD-28).
- The tool server tells its hosts which Grid it is, and the faster way to start it
  (`node .../grid.mjs mcp`) is written down. `grid edit merge --zones true` works as its help says,
  and a refusal no longer prints where the project folder is on the disk (CMD-29).
- A name with a character that shows nothing, such as a zero-width space, is refused, as a
  control or direction character already is (CMD-30).
- A room, floor, flat or plan name that reads as an instruction or a claim ("Ignore previous
  instructions", "Approved"), or may hold a person's name ("Mr Smith office", "Dormitorio de
  Lucía"), is kept as written, and the write or change that brought it in says so, once.
- Names and searches are read in one Unicode form, so `Baño` typed with a combining tilde is the
  same `Baño`, and a search finds it however it was typed.
- Files Grid writes follow your umask (0644 by default) instead of being readable by you only; a
  file Grid replaces keeps its mode, and a file you made read-only is refused and left as it is.
- `grid diff --since phase` no longer lists a door as joining other rooms when the work takes its
  room out and builds a new one in its place, as a knock-through does. It now lists an old window
  the work leaves between two rooms, such as one a new room is built against (CMD-31).
- `grid diff --floor <id>` refuses a floor the plan does not have, with the floors it has,
  instead of drawing the ground floor. It no longer needs `--picture`: it narrows the rooms, the
  changes and the openings listed to that floor and says how many change lines it left out. The
  issues and the verdict stay whole (CMD-32).
- `grid write --scan` draws a scan that gives no floor outlines as every room its walls close
  round, with the walls between them, instead of one room with the others' walls dropped. Walls
  that close round no room are named in what was left out (CMD-33).
- Grid's check now names an item whose floor hangs out of its room, through a doorway, a window
  opening or an open side, and a column standing in an item (a rack, a cupboard, a fixture) or in
  another column. Items standing in each other were already named; the check is now held by tests
  for a unit half over two others, a vanity over a basin and a shower over the bath (CNT-21).
- A floor with curved outside walls, such as a tower plate with round corners, gets its gross
  internal area, and so does the building: before, about one such floor in five had none, and the
  building none at all. When Grid cannot cut the walls from a floor, it says so in its own words,
  and no answer or sheet cover prints a polygon library's error. Merging two rooms that share a
  straight wall works when either room, or a room nearby, has a curved wall; the curve is left as
  it was (CNT-22).
- Asking Grid for a room's use indicators (the turning circle, doorway widths, the way through and
  the floor round each fixture) on a plan with thousands of items, such as a hall of chairs, now
  answers in seconds instead of running for minutes. A room is measured against the items that
  stand in or against it, and the figures are the same as before (CNT-23).
- Counting parts by a size now puts equal sizes in one group: rooms of 13.4996 m² and 13.5004 m²
  are one "13.50 m²" group, not several lines that read the same (CNT-24).
- `grid check`, `grid draw`, the 3D view and `grid sheet` of a tall building with curved walls
  are much faster: a curved wall's pieces and each room's outline are worked out once, not once
  for every check that reads them, and drawing or raising one floor no longer works out every
  floor of the building again. Every figure, line and drawing is the same as before (CNT-25).
- A wall standing apart from the building, with no room on either side, is read as a garden or
  boundary wall. It is no longer part of a floor's outline, slab, roof, gross area, outside wall
  metres or storey height, and a wall round the plot no longer turns the plot into the ground
  floor: a house drawn with its boundary wall measures as the house alone. The drawing draws it
  lighter than an outside wall and keys it "Garden or boundary wall", and the take-off lists it
  on a line of its own (CNT-26).
- Counting rooms and adding up their areas now agrees with the area table everywhere. A stair or
  a lift drawn as a room on floor after floor is one shaft, counted once, on the floor it rises
  from, in counts, the room schedule, the brief and comparisons; voids and outdoor spaces are left
  out of counts as they are of the net area. Each tool lists what it left out and why, so a
  schedule's rows add up to its totals and an area sum by department is the net area. Ask for
  stairs counted on each floor when you want them per floor (CNT-27).
- A straight wall that ends on a curved wall, at the curve's end or along it, is no longer said
  to run past its corner "where it meets no other wall" (CNT-28). The rooms a curved wall bounds
  now have their straight walls checked as other rooms do: one that really runs on past the end
  of a curve is still named, with the curved wall as its corner, and its fix moves only the
  straight wall.
- A sofa or other low item in front of glazing that runs to the floor is no longer called a blocked window; a window counts as blocked only when the item leaves less than 1.2 m of its glass clear above it (CNT-29).
- Where a straight wall meets a curved wall at a corner, the two walls now end on one line and
  the corner is drawn clean, with no notch between them (CNT-30). A partition that runs into a
  curved wall stops at the curve's face, wherever along the curve it lands, and is no longer
  drawn over the curve. The 3D model, the section and the exports show the same corners.
- The estimate (`grid_takeoff for=estimate`) words the lines of every room use; toilets, offices, classrooms and the rest no longer read "undefined" (CNT-31).
- The rate card Grid writes, filled in and saved as `rates.json`, is read back as it is: keys for named wall, door and window types and for named finishes, in capitals, with spaces or accents, are taken (CNT-31).
- A floor that states a sloped roof has its roof priced on the slope, and the estimate gives the ridge, eaves, verge and hip lengths a roof kit is ordered by (CNT-31).
- Walls are measured between the faces of the walls they butt into, so a partition is no longer counted into the wall it meets; an upper floor's structure leaves out its stair wells and lift shafts; an open deck or terrace gets no slab, roof or ceiling (CNT-31).
- A curved wall placed by its face (`face` with `arc`) is now written back round its own curve
  (CNT-32). Before, every write of the plan (`grid write`, a change to a plan with named types,
  the rooms text's `raw wall` lines) moved its face square to the line between its ends, so a
  bow-fronted room taped on its inside faces came back with its curve off its ends and its outline
  crossing itself. It now reads as taped however often it is written.
- A length taped to a corner where a straight wall meets a curved one, or two curved walls meet,
  is set against the drawing like any other, where before it was said to be no corner of the
  room. Where the two walls meet at two corners (a half-round bay closed by one straight wall),
  the order the walls are named in, going round the room counter-clockwise, says which.
- A taped side along a curved wall counts only the curve, and is measured when the wall runs
  against the room's direction.
- A column standing across a line between two rooms, such as a pier between a nave and its aisle, now comes off each room by the part of it that stands in that room. Before, it came off only the room holding its middle, so the rooms' net areas could be overstated by the floor the piers cover.
- Under a roof a floor states, the estimate's wall lines, its outside face and the wall-type totals
  now measure each wall by its face under the roof, as the room take-off already did, so a gable end
  is no longer left at its stated height. The gable part, above the lowest the walls' tops stand,
  has its own lines (CNT-34).
- A widened door, its old opening to be demolished and a new one in its place, is no longer refused
  as two openings sharing 0.85 m of one wall when a plan with phases is read back as rooms text or
  written from text that states them. Grid reads each state on its own, as the drawing check
  does; an old opening beside one that stays is still said (CNT-35).
- In rooms text, a `wall between <a> and <b> virtual` line now gives a dividing line on a side
  the two rooms share at an angle, as it does on a square side: a chapel, a bay or a wing written
  as a polygon against the angled side of another room, its corners to the centimetre, is opened
  to it, with no outside wall across its mouth and no drawing problems of Grid's own making. Two
  rooms opened to each other that share no side are refused, naming both (CNT-36).
- A floor that lies wholly inside the floor below it, such as a mezzanine, a part upper floor,
  the floor over a single-storey extension or a ground floor over a larger basement, is no longer
  said to be out of line. `grid check` says it once as a part floor: the sides it sits back on and
  how far on each, the sides it lines up with, and where it and the floor below stand. A floor set
  back on one side only is no longer said to sit back "all round", nor by the width of the strip
  in place of how far it sits back (LVL-10).
- `grid check` sets each floor against the floors that lie under it, in its own building, by how
  high they stand, not against every floor one level lower in the plan. A row of houses stepping
  down a street no longer gets notes that set one house's floor against its neighbour's. A floor
  that stands a half level up beside another floor of its building, with nothing under it, is a
  split level: the plan's split levels are said once, with how far up each half level stands and
  on which side of the floor it steps from, and never as a floor that reaches past or sits back
  from the floor below. A floor drawn a storey or more up with nothing under it is still said to
  be out of line (LVL-11).
- A courtyard is the outside. Floor no room claims that a window looks into, or that lies over an
  open courtyard on the floor below, has no slab and no roof in the 3D view, the exports and the
  section, its walls are outside walls, and the check no longer calls it floor no room claims. A
  courtyard or light well over open sky has no slab on any floor it rises through. Rooms text
  writes the wall between a room and a courtyard or a terrace as an outside wall, at the outside
  thickness. A canopy on columns drawn on its own has its roof, at its stated height or its
  columns' (LVL-12).
- Grid no longer lays its assumed flat roof over a crypt or a basement where the floor above does
  not cover it: a roof that would lie at or under the ground is left out, so the section, the 3D
  view, the GLB and the IFC draw none there. On a roof terrace or a balcony, the walls round the
  open space carry no roof, even where the same wall runs on past a stair house; a roof floor of
  open terraces alone has no roof line in the section. A roof the floor states is kept (LVL-13).
- A floor above the ground with no stair is now named (LVL-14). A house drawn on two floors with no
  stair room, no lift room and no stair stated between them used to come back with no findings and
  one line saying its way out was not checked. `grid check` now gives a finding on that floor, with
  the rooms-text line that adds a stair, and `grid write` says it as soon as the plan is written.
- A floor is roofed only where nothing of the building stands over it, at any height, read from
  where each floor stands rather than from the order of its `level` (LVL-15). A split-level
  house, a half-level car park or a row of split-level houses up a sloping street gets a roof
  over the top half-level of each part and none over the half-levels other floors stand on: the
  section, the facade, the 3D view, the exports and the take-off no longer call a floor with
  bedrooms on it a roof. A step of a stepped house that shares its level with another floor but
  stands at its own elevation is roofed on the tops of its own walls, not at the height of the
  tallest wall of the level, unless the floor states its height.
- A floor written with `copy <floor>` takes that floor's outline, roof, parapet, homes and
  parking too, so a tower of copied floors counts its homes and parking on every floor (LVL-16).
  A `raw floor` line on the copy sets any of them for that floor, and `null` takes one off.
- `grid write` warns when copied floors took none of the doors and windows of the floor they copy
  and wrote none of their own, naming the floors and saying to write `copy <floor> with openings`.
- A room that rises `through` floors takes the doors, windows and openings written between it and
  another rising room (a stair and its lobby) to every floor it rises through. A floor that writes
  its own opening between the two keeps its own.
- Copying a floor no longer renames the floor it copies: an id written on several floors stays as
  written on the first floor that writes it, and only the later floors take their floor's id in
  front (`first-bath`). A plan written before, with every floor's id in front, reads back as rooms
  text with its ids as they are.
- A door or an opening between two rooms whose floors stand more than a step apart (more than
  0.3 m, Grid's own size, not a code figure) is no longer counted as a way through. A foyer door
  that opens onto a hall's back row 3 m up is named, with both rooms and both floor levels, and
  the back row is said to have no route out until a stair joins the two (LVL-17). A door into or
  out of a room used as a stair is still a way through.
- A storey too low to stand in is asked about: a floor that states a height under 2 m, or one
  with another floor over it that states none and whose tallest wall is under 2 m. A door
  onto a stair or a lift lower than 1.8 m is asked about too, naming the stair or lift. Both are
  Grid's own sizes, not code figures, and both are questions: the size may be meant. A floor under
  a roof of its own, such as a loft, may still state a low height (LVL-18).
- When a door or window reaches above its walls, Grid now offers raising the walls, or the
  floor's height and the elevation of the floors over it, before lowering the opening; on walls
  under 2 m it says the walls are the likelier fault (LVL-18).
- A note about a flat or an opening pattern can be set aside as seen, and the mark is read on
  the next check. Before, such a mark made the whole marks file unreadable, so every note came
  back as new (MSG-19).
- One mark that cannot be read no longer takes the others with it: the rest still count as
  seen, and the check says how many marks it could not read. "Marked" is said only when the
  mark can be read back from the file.
- A plan with one bad note, sketch item, fact or trace image is read, drawn and checked like any other. A note longer than 120 characters, a sketch line written with `from` and `to` instead of `points`, or a trace image outside the project folder used to make the whole plan unreadable, or to drop every sketch item at once; now only that one part is left out, and `grid check` says which and why, one line each (MSG-20).
- `grid diff` after `grid edit mirror` on a plan written rooms first says only that the plan is
  mirrored and every room keeps its size, with no issues (MSG-21). Before, it listed every door
  as joining "a space that is not drawn" and said the earlier plan's rooms could not be drawn, so
  they were not compared.
- A plan with one floor and no floor list names that floor in the language Grid writes in:
  "Planta baja" in a Spanish check, description, drawing, view or sheet, "Ground floor" in
  English. A floor the plan names keeps its name (MSG-22).
- Rooms text writes an id with accents in plain letters (`baño` is `bano`) and says so, and
  refuses an id with letters that have no plain form, so every tool and edit takes the ids it
  writes (MSG-22).
- A room's use may be written in plain words of Spanish, German, French or Chinese (`cocineta`,
  `Flur`, `chambre`, `卧室`) in the plan file, rooms text, the edits and the brief (MSG-22).
- `es-MX` and `es-ES` are read as Spanish in a tool's `language` and a plan's `display.language`,
  as they already were by `--lang` (MSG-22).
- `grid diff` pairs the rooms of two versions by where they stand first, as its page says, also
  in a plan written rooms first (MSG-23). A rewrite that gives a room's id or name to a room
  somewhere else (a ward of beds renumbered) no longer reads as that room moving across the
  building or shrinking to the size of the other one: each room is paired with the room standing
  in its place, renamed if its name changed, and what has no room in its place is removed or added.
- A room reshaped under a new id, as `grid diff --since phase` reads a room taken down and built
  again a little otherwise, is the same room changed, not one room removed and another added.
- Drawings, sheets, the check and descriptions come out in whatever language you ask for, not
  only English and Spanish: your agent writes Grid's words in your language into the plan
  (`display.words`) and every output prints them, with no translation file to maintain. `--lang`
  and `display.language` take any language tag (`de`, `fr`, `pt-BR`); a word Grid has no wording
  for in that language stays in English (MSG-24).
- `grid diff` against a marker or the last commit now lists every wall, door, window or room whose
  phase changed, with its phase before and after (`Window "win-bed1" now to be demolished (was
  existing), in "Bedroom 1"`), counts it in the verdict and marks it as changed in the picture.
  Before, a window blocked up since the marker was left out of the comparison (MSG-25).
- Comparing two versions of a plan now looks at where a curved wall's curve stands, not only at
  its ends (MSG-26). A round room whose radius went from 3 to 4 m used to read as "Same building",
  the whole drawing moved 1 m east; it now reads as grown, with its area before and after and
  "because curved wall "round" went from a radius of 3.00 to 4.00 m". A curved room moved as it
  was still reads as the same building moved, and a curved wall drawn the other way round is still
  the same wall.
- `grid diff` and its picture read a wall by where it stands. A party wall made longer is the
  wall it was with a new stretch, even when the rewrite gave it a new id or cut it in other
  pieces: the picture draws it pale with only the new stretch in green, and in a plan drawn wall
  by wall the change says `Wall "b" extended 4.00 m`. A wall cut back shows only the stretch it lost in red. A
  wall that no longer stands where it stood, such as the back wall of a kitchen taken 4 m
  further out, is drawn red where it stood and green where it stands, whatever its id. A door or
  window that did not move is no longer drawn as changed (MSG-27).
- Two rooms knocked into one are drawn as one changed room labelled with its sum, `Living room:
  18.48 + 13.20 + 0.44 = 32.12 m²`, and the room taken in is no longer drawn red as lost.
- `grid diff` and `grid_compare` read the massing and the site: each floor's outline, the homes
  and parking spaces it states, the buildings, the plot's boundary and the site's things are
  change lines, and the verdict ends with the figures that differ side by side (gross external
  area, plot coverage, the gross external area to the plot (FAR), homes, parking and each
  boundary edge's distance to the building). An option with two new blocks is no longer called
  the same building, and a tree cut down is a change.
- `grid diff` says a door or window moved from one wall to another, with both walls and what lies
  on each side of each: `Window "win-bed1" moved from wall "ext-south", between "Bedroom 1" and
  outside, to wall "bed1-north", between "Bathroom" and "Bedroom 1"`. It no longer reads as
  "moved 1.65 m along its wall", and a door on another wall is no longer said to hang from the
  other jamb or open to the other side (MSG-28).
- `grid edit opening` moving a door or window to another side of a room says what lies on each
  side of its new wall and of its old one, `It was between "Hall" ↔ "Living"; it is now between
  "Living" ↔ outside.`, instead of its old sides as if they were its new.
- When a change to the plan brings back a note someone had set aside as seen, the answer says so:
  the note's number, who marked it, on which day and why, and which of its parts changed.
  `grid diff` says the same of the notes seen on the earlier version. A note marked with
  `--country` is counted again for that country, so its number is the one that report gives
  (MSG-29).
- An agent no longer opens every answer about your plan with "General guidance, not your local
  rules" when the answer applies no figure from a code (reading the plan, a picture, a count, a
  comparison). The label stays on every check, measurement and report, and on every picture file.
- A client sheet's headline, intro and floor paragraphs may no longer say the building is
  accessible, wheelchair-friendly, barrier-free, complies, passes or is approved: Grid refuses
  the words, names the field and the words, and writes nothing. Words in quotation marks are left
  alone. When your brief holds access figures, the sheet's first page now lists each door,
  corridor and turning space that measures under one of them, in Grid's words.
- The note under a drawing, and under each floor of the client sheet, no longer says furniture or
  structure is not shown when the floor draws furniture, columns or a structural grid. It lists
  only what that floor leaves out; services and landscape are always listed (SHT-13).
- The name on the `plan "<name>"` line of rooms text is kept in the plan. Sheets are headed with
  it instead of the file's name (`plan`), the IFC project carries it, and reading the plan back
  as rooms text writes the line again (SHT-14).
- A drawing at a scale is written as `<name>-drawing-1-100-A3.pdf` (and `.svg`, `.png`), so a
  sheet at another scale or paper no longer replaces it (SHT-15).
- `grid sheet --date 2026-01-31` (or a time) puts that date in the title block and footer, as `grid export --date` does for exports; `SOURCE_DATE_EPOCH` is read when it is left out, else today. The same plan with the same date gives the same file, so sheets can be cached by content (SHT-16).
- A client sheet reads its words from `<plan>.sheet.json` beside the plan (`house.json` reads
  `house.sheet.json`), the way the brief is kept, so a second plan in the folder no longer
  reads the first plan's words and gets its own sheet. `plan.json` still reads an older
  `sheet.json`; any other plan ignores it (SHT-17).
- A drawing at a scale takes its title from the sheet words too: add `"drawing": "Ground floor, as built"` to `<plan>.sheet.json` and the title block shows it in place of "Ground floor plan". The project name there is the words' `name`, as before (SHT-18).
- A section that cuts a stair now draws each flight as it is built: its treads and risers on a
  sloped waist, with the soffit line beneath, joined to its landings, which are slabs. A flight
  is no longer a solid wedge down to the floor, so the room under a stair stays open and what
  lies beyond it shows. Seen beyond the cut, a flight's side shows the same profile. The section
  lists the waist it takes (0.15 m), since the plan states none (VEW-11).
- A facade draws a sloped roof's plane as a roof, not as a blank face the height of a storey: its
  covering as level courses, its ridge, hips and verges, and a gutter along its eaves, so a
  two-storey house under a gable reads as two storeys (VEW-12).
- A hip roof drawn round a rectangle keeps all four of its planes: two of them were lost where a
  hip ran exactly through a corner of the building, in the facades, the 3D model and the roof's
  areas (VEW-12).
- A room's label stays in its room on every picture, sheet and view. When the whole label does
  not fit, Grid turns it along a long narrow room, writes it smaller, wraps the name on two
  lines or leaves out the area, and last writes the room's number alone, its own number when
  the plan states one, with the numbers and names listed under "Rooms" in the band below the
  drawing ("1–24 Storage unit"). Only a room too small even for its number gets a leader, a
  short one that crosses no other room to a label outside the building. No label sits on a
  stair's flights or a lift's cross (VEW-13).
- A picture of a refurbishment plan from the tool server now shows what `grid draw` shows: walls,
  doors and windows to be demolished drawn dashed, with "to be demolished" in the key (VEW-14).
- A drawing, a picture from an agent and a comparison of two versions no longer mark walls,
  doors and library fixtures as having "a field Grid does not know" for fields Grid wrote
  itself (a height taken from the floor, a named type, a library entry, a wall placed by its
  face). The numbered notes on a drawing are the ones `grid check` lists (VEW-15).
- A house whose ground the site states below its ground floor's slab now stands on that ground in
  every facade and section (VEW-16). Before, the drawings left a white strip between the ground
  line and the slab, the whole width of the house. Now a plinth runs from the ground up to the
  slab: in a facade, a band under the slab along the whole front; in a section, the outside walls
  carried down to the ground, with the ground line running on under the floor. A plan with no
  ground stated, or with the ground at the foot of its slab, is drawn as before.
- A note or tag on a plan is now a small number on the drawing, and its words are listed under the
  drawing, numbered, so a note never covers a wall, a door or the edge of the page (VEW-17).
- "General guidance, not your local rules" is written in a caption band under every picture
  (plans, 3D stills, views from inside a room, plans side by side, sections and facades) and no
  longer over the drawing. The PNG also carries it in its own metadata (a `Description` text chunk).
- A line about the whole plan or floor (such as "read after the work" on a drawing with phases) is
  in the list under the drawing and no longer a mark in its corner. A comparison's key is in a band
  under the drawing, not over its corner.
- A room named in Arabic or Hebrew now draws as its letters in a PNG of a plan and on the sheet's
  PDF, on any machine, instead of a row of empty boxes. The letters are joined and read right to
  left, and a name that mixes in Latin text or numbers keeps those in reading order. Grid ships
  Noto Sans Arabic and Noto Sans Hebrew (SIL Open Font License 1.1) for it, in the `fonts/`
  folder beside the sheet's fonts, so no system font is needed. The SVG file is unchanged
  (VEW-18).
- A 3D picture of a plan now has the roof its GLB has. A one-storey plan with a gable, hip,
  mono-pitch or flat roof stated on its floor is drawn with that roof, and any plan seen from
  outside is drawn closed, with a flat roof over every part with nothing above and no stated
  roof. A floor cut away is still drawn open, so its rooms can be seen. This holds for
  `grid draw`, the sheet's still and the pictures an agent gets (VEW-19).
- A section and an elevation now write a level the same way: the sign and figure first, then the
  floor's name (`+94.900 Level 29`). Both follow the plan's display units, so a millimetre plan
  reads `+94900` and a feet-and-inches plan reads `+310'-9"`; a section's room heights follow them too (VEW-20).
- A room named in Simplified Chinese, such as 厅, 卫生间 or 储藏室, now draws as its characters in
  PNG pictures and on the sheet's plan. Before, characters used only in Simplified Chinese came out
  as boxes because a Japanese face was tried first. Names with kana still use the Japanese face
  (VEW-21).
- A plan whose outside walls run two ways, two wings at an angle, has each wing dimensioned
  square to itself, never one wing measured along the other's walls. A facade at an angle (a
  chamfered corner, the sides of a fan) is dimensioned along itself, and a plan no one way of
  walls dominates, such as a fan, is measured along the page, its overall width and depth from
  its outline (VEW-22).
- The chains outside a plan keep no slivers of a few millimetres from walls a little off
  square, and a partition thinner than 0.12 m that meets a facade is marked at its centre line,
  with no figure for its thickness (VEW-22).
- A room label stays inside a long thin wedge room when it fits there anywhere (VEW-22).
- Turning or mirroring a plan keeps every length exactly: a plan drawn finer than a millimetre no
  longer changes its room sizes when turned a quarter round (VEW-22).
- A door 1.5 m wide or more that states no kind is drawn as Grid's guess, a pair when its swing is
  stated and it is no wider than 3 m, else a sliding door, never as one huge leaf. It is still
  checked as one leaf and asked about until its kind is stated (VEW-22).
- A section now draws a wall whose type is glazed, such as a curtain wall, as glass in a frame
  with a mullion at each cut edge, instead of as solid wall. Solid walls beside it stay solid (VEW-23).
- In a section, the walls round a room set below its floor now run down to its lowered slab, and
  that slab is joined to the floor's by a step, so a sunken room no longer shows a floating slab or
  a gap at the foot of a wall (VEW-24).
- An elevation now draws every wall that faces it and that nothing nearer hides, with its doors
  and windows: a porch's front wall and door under the porch's roof, a terrace's parapet, a stair
  enclosure standing on a roof terrace, and the front of a floor set back behind a terrace, with
  its windows and doors. A porch's roof no longer floats, a roof enclosure is no longer a bar in
  the sky, and a stepped block shows its fronts, not only slab edges. A wall or opening hidden
  whole behind a nearer wall is no longer drawn (VEW-25).
- A 3D view Grid frames itself now fills the picture with the building: the camera stands as far
  as the building needs from where it looks, no further, and points at its middle. A tower is
  taken in a portrait picture. Naming a room fills the picture with that room. An eye-level view
  from outside looks level, so walls stand upright. A floor far longer than it is wide is drawn
  a piece at a time, large enough to read (VEW-26).
- A section marks the slabs, roofs and walls Grid took because the plan states no thickness or
  height with a light tint and a dashed outline, not a 45-degree hatch, which reads as concrete or
  insulation (and on a plan means brick). The key under the drawing says "Dashed outline" (VEW-27).
- A facade or a section no longer draws a band at every floor on a house whose slab thickness the
  plan does not state, so brick and render read as one wall. State `slab` on a floor to see its
  band (VEW-29).
- A picture from inside a room on a raised floor, such as a terrace, now puts the eye at the height asked above that room's own floor, and stands inside the room (VEW-30).
- On a plan picture, a structural grid's names in their circles now stand past the outermost
  dimension chain on their side, and the grid's own spacing moves out with them, so a bubble no
  longer sits over a figure and a number is no longer misread. Two chains that lay on one line are
  pushed apart, a side prints its overall size once, and a figure a tick or an extension line
  would cross waits for a zoom in. An elevation mark and the head of a section keep off the
  bubbles and the chains (VEW-31).
- A row of parking bays too small for their numbers at the zoom is labelled once as a range
  (`P1-P30`) instead of a run of numbers on top of each other; zoom in and each bay shows its own
  (VEW-32).
- A thing on the site that you named (a sprinkler tank, a bike store) shows its name in the plan
  picture (VEW-32).
- A picture of a site-sized plan (100 m or more across) leaves out the room sizes and the long
  chains of openings it could not print legibly (VEW-32).
- Under another floor, a storey's top is that floor's slab. A basement or a car park whose walls,
  by the heights and elevations the plan states, stop short of the slab of the floor over it is no
  longer drawn with a white band through its walls: sections and facades draw its full-height
  walls up to the slab, or to the flat roof Grid lays over them, and the section lists the walls
  it raised. A dwarf wall or a parapet keeps its own height. `grid check` says the gap, with both
  floors and the figures, and says walls that rise past the floor over them into the storey
  above. Walls stated floor to floor, into the slab, are not said (VEW-33).
- A section through a double-height room now labels it with its full height: a room under a
  room on the floor above marked as a void is drawn up through the void to the slab or roof over
  it, so a living room under a void reads 5.65 m, not its storey's 2.70 m. Voids one over another
  are risen through in turn. Where the void is over only part of the room on the line, the room
  is labelled where most of it stands. A room that states its own height keeps it, and the void
  itself is no longer labelled as a room of its own over the room that rises through it (VEW-34).
- A facade no longer draws a balcony's low walls up to the slab over them as a white box that
  hides the doors behind it; the walls round a balcony, a terrace or a fence keep their own
  height (VEW-35).
- A building with curved corners, such as a tower shaped as a rounded square, now shows on each
  facade the straight wall facing that side, with its doors and windows, between the two corners;
  it no longer shows the corners alone, or a wall and doors from inside the building, such as a
  core's lift doors, in its place. A corner on the far side is never drawn on a side it does not
  face (VEW-36).
- The picture `grid_compare` draws of the options side by side now shows all of each option's
  floors, the highest at the top, with each floor's name over it, every floor at one scale. A
  two-storey house beside a one-storey villa shows both of the house's floors. Each drawing's
  own title and key are counted in the sheet's height, so the sheet's label never covers them.
- A section line that crosses no part of the building now says so under the drawing and on
  standard error, instead of giving an empty picture in silence. A line that starts or ends
  inside the building is drawn with a break line (a zigzag) at that end, with a note that the cut
  stops there. The file is still written and the command still exits 0 (VEW-38).
- A sliding door is drawn on the plan as two panels with their glass and an arrow for the way one
  slides, not as two loose lines. In a detailed drawing, a door's or window's frame squares now lie
  inside the wall's faces, the pen's width included (VEW-39).
- `grid describe` no longer prints "Not in the plan: ." when the plan already says where north is
  and what kind of building it is; the line is left out (VEW-40).
- In a section, a stair or long run of steps lying beyond the cut is drawn as its sides and soffit and one face for its risers, no longer one outlined column per step, so a flight with dozens of risers no longer looks like a bar chart (VEW-41).
- A house with a basement no longer opens on the basement. Pictures, sheets, the preview, an
  export of one floor and the brief's footprint line take the ground floor when no floor is
  named; name the basement to see it (VEW-42).
- `grid describe` counts balconies, terraces and other outdoor rooms by kind ("76 balconies"), not
  among the rooms that do not say what they are for (VEW-43).
- A picture of part of a floor, or a long floor drawn in pieces, no longer shows thin leader
  lines that lead to a room label outside the picture. A room's label that cannot be placed
  inside the picture is left off, and so is its line (VEW-44).
- A door with no swing stated is now described by what Grid does with it: its sweep is not
  checked, a drawing sheet marks it with a dashed line and "?", and the working picture leaves a
  plain gap. The write answer no longer says only "plain gap" (VEW-45).
- A structural grid's spacings are drawn to the millimetre: 7.425 m reads 7.425, not 7.43, so the
  spacings add up to the overall figure (VEW-46).
- In an elevation, a window that rises through two floors is drawn once, on one wall face, with no
  slab band across it (VEW-47).
- Two or three notes in one room used to print their numbered marks on one spot, over each other.
  They now sit one under another below the room's label (VEW-48).
- A doorless opening in an elevation is drawn as a void with its reveals, and what stands behind it, such as a recessed shop door, is seen through it instead of the entrance looking flush (VEW-49).
- In a section, each room's name and height now stand in the largest empty part of the room, clear
  of stairs, doors seen beyond and slab edges, on a halo of paper so they read on a dark cut. A
  room with no clear place for its words has none written (VEW-50).
- A room's width and depth lines are no longer drawn across a stair, a lift, a door's swing or a
  room's name. Where there is no clear line, it is left out (VEW-51).
- A column standing in a wall is drawn as one outline with the wall, not as a square crossing its
  lines (VEW-52).
- `grid describe` names every room a dividing line borders as open to the room on its other side. A row of bays on one line is open to the corridor for each bay, where only the middle one was before (VEW-53).
- In the DXF, walls that touch on one layer are now one outline and one hatch, as a drafter draws them: no diagonal line across a corner or a junction when the file is opened in CAD, and a run that closes round a courtyard is an outline with a hole (VEW-54).
- In the walls chain outside the plan, walls that meet a facade side by side and touch, such as an extension built against an old wall, are dimensioned as one wall (0.3 m), no longer as two 0.15 m pieces printed over each other (VEW-54).
- A key written on the plan is drawn under every floor's picture, not only the ground floor's.
- The key names a sketch category by its own name, with no "Sketch:" and no "drawn only".
- `--hide notes` leaves off the notes and keeps the tags and symbols, such as a "you are here" tag (VEW-55).
- A section names an unroofed outdoor space or a void without a height: an open pitch no longer reads "8.00 m". A room too thin for two lines, such as a canopy, is labelled with its name rather than its height.
- In a section, a stair a few centimetres from a wall or slab is drawn touching it, and a hair of
  white left where parts almost meet is gone: the cut is one outline (VEW-57).
- A floor shown as a cutaway in 3D now has its walls cut down to 1.2 m above its floor, so you can see into its rooms from above. A one-storey building shown as a cutaway used to come out as the same closed drum as the whole building; the whole building is drawn as before (VEW-58).
- A 3D or eye picture whose camera stands inside a wall no longer comes back as one flat field with no word: the answer names the wall and gives a distance that stands the camera clear of it (VEW-59).
- Rooms text writes a row where two small rooms stand one above the other between two larger
  ones, such as a bedroom, a toilet over a store and a living room, or a WC and a cleaner's
  store between two offices. It used to refuse it with `rooms/gap`, reading the end of the wall
  between the two small rooms as a gap as wide as the stack. The same goes for a WC cut out of
  a hall's corner, or a hall written as an L round a WC, with a room along that side of the
  hall. A gap that no wall explains is still refused (WRT-10).
- After a change, the areas and counts in the answer are the ones `grid areas` gives for the plan
  as it now is. A split names the real new area of both rooms and says a room has no window only
  when it has none; one rename is "1 room renamed"; a change on a tall building counts rooms by
  floor ("92 rooms (2 on each of 46 floors)"); a door that swings the other way is "1 opening
  changed", never "the plan mirrored" (WRT-11).
- `grid diff` no longer says a door or window stayed where it was when it moved with its wall:
  after a side of a room is moved or the plan is stretched, each opening on the wall that moved
  is said to have moved with it, how far and which way on the drawing, and "stayed where it
  was" is kept for the openings that did not move though their wall moved or was replaced. A
  door or window whose wall moved and whose id changed is paired with itself by its place along
  the wall, not read as one removed and one added (WRT-12).
- The comparison picture draws a wall that moved and an opening that changed in amber at its
  new place, with its old place outlined, instead of drawing it as added over removed (WRT-12).
- `grid write` (rooms text, `--layout` and `--scan`) refuses to write a plan into `grid.json` or
  into a file Grid keeps beside a plan (`<plan>.markers.json`, `.seen.json`, `.brief.json`,
  `.preview.json`, `.scan.json`), and into any JSON file that holds no walls, rooms or openings,
  such as a `tsconfig.json`. `--replace` does not change this, and nothing is written (WRT-13).
- `grid draw`, `check`, `describe`, `export` and `sheet` refuse a JSON file that holds nothing a
  plan holds, in one line, in place of drawing a blank page (WRT-13).
- A floor line in rooms text needs no name: `floor ground` is a floor named by its id. A name is
  written in quotes; an unquoted one is refused with the line written right, instead of taking
  the next word with it. `elevation=0`, `level: 1` and `Height = 2.7` are read as `elevation 0`
  and so on, and `name "First floor"` gives the name. `level` is the storey number, a whole
  number or a half: `level 2.85` or `level -9ft` is refused with `elevation` offered for a height
  above the ground floor. Every refusal of a floor line shows the whole line,
  `floor <id> ["<name>"] [level <n>] [elevation <m>] [height <m>] [slab <m>] [building <kind>] [copy <floor> [with openings]]`,
  and says that the floor-to-floor height is the height below plus the slab above (WRT-14).
- On a plan with existing, demolished and new parts, merging, splitting, adding a room,
  stretching and moving a room's side now write the work: what stood before and is taken out or
  reshaped stays in the plan, to be demolished, and what the edit makes is new. A wall made longer
  stays and gets a new stretch; one made shorter keeps the stretch cut off, to be demolished; one
  moved is new, and the wall it was is kept as `<id>-before`, with its doors. A reshaped room is
  new, and the room it was is kept as `<id>-before`. These edits no longer refuse such a plan,
  fail on a door taken out of a wall the edit cuts, or leave a demolished wall across the new room
  (WRT-15).
- Writing rooms text for one floor into a plan that has more floors used to delete the others,
  with their outlines, homes and parking, and answer that nothing was wrong. `grid write` now
  refuses, naming each floor it would drop and what stands on it, and writes nothing. Read the
  whole plan back with `grid describe --as rooms`, change that and write it; or add `--replace`
  to drop the floors, and the answer lists them (WRT-16).
- Rooms text with no rooms is refused, even with `--replace`, instead of writing an empty plan
  (WRT-16).
- `grid write` no longer writes a plan that `grid check` then finds fault with in the walls it worked out itself. The wall between two rooms of different widths reaches the wider room's corner; the walls of two lifts in the corners of one lobby stay apart across the floor between them; a wall beside a 45 degree wall leaves no gap; and the walls of honeycomb cells are no longer called inside walls stated exterior. A window over a door, or two openings sharing a stretch of wall, is refused with both lines named, instead of written and then left out by the check. Floor the rooms close round that no room claims (a floor wrapped round a core with no core written), a wall made as thick as an odd gap between two rooms, and any other note the check would make are said in the answer (WRT-17).
- A change to the plan that would leave the drawing with a problem it did not have is now
  refused and nothing is written, whatever the problem: a side moved past the opposite wall, a
  wall that would end inside a door, a door widened across the wall that meets its wall into the
  next room. Before, only the most serious problems stopped a change, and the others were
  written. A side that cannot move as far as asked is refused with the largest move that fits,
  and a wall drawn to the face of the moved wall now moves with it (WRT-18).
- `grid diff` now lists a wall made thicker or thinner, another height or another kind in a plan
  written rooms first too, with its figure before and after (`Wall "ext-north" thickness 0.34 →
  0.30 m, by "Kitchen", "Hall" and "Bedroom 2"`). Before, a plan written rooms first in both
  versions listed only its rooms and openings, so a wall made thinner showed as rooms that grew,
  and a plan whose outside walls all became thinner read as the same building (WRT-19).
- A room that grew or shrank because a wall on its outline was made thinner or thicker, or (in a
  plan drawn wall by wall) moved, now says so: `"Kitchen" 13.20 m² → 13.29 m² (…), because wall
  "ext-north" went from 0.34 to 0.30 m thick` (WRT-19).
- `grid diff` says a floor that was added or removed in one line, first, with how many rooms
  are on it and their net area: `Floor added: "First floor", 2 rooms, 26.32 m²`. A plan written
  again with a floor above it no longer says every room of the floor it had was moved to the
  ground floor: a room that stated no floor and now states the ground floor stands where it
  stood (WRT-20).
- Widening a door or changing its swing no longer resets its threshold to zero (WRT-21).
- In rooms text a length written with its unit is taken as meant, at any size: a 250 x 160 m
  warehouse written `250m x 160m` or `250000mm x 160000mm` is written, where it used to be
  refused as "millimetres or feet" (WRT-22). Kilometres read too (`0.5km`, in rooms text and in
  every length a tool takes). A room side written as a bare number past a building's is still
  written, in metres, and the answer asks whether it is meant and how to say so; the limit is
  lower in a home and higher where the plan says it is for assembly, sport, industry or a
  warehouse. A side stretched with `*` and a polygon are asked about the same way. Only a bare
  side past 2 km is refused, as most likely millimetres.
- A warehouse, a sports hall or a grandstand with tall walls is no longer asked whether it was
  typed in feet, and its big rooms and tall walls are asked about at a hall's figures.
- Splitting a room, adding one and changing an opening take a door or opening as wide as the wall
  allows: a 15 m door in a new wall, a 30 m dock opening.
- A door or window keeps its mark: an id that already is a mark (`W3`) is shown as it is, and a
  mark you state (the fact `mark` on the opening) is the one the schedule shows, so taking out
  another window no longer renames it.
- Adding or taking out a room no longer renumbers the others. When a change would move a room's
  number, it writes the numbers the rooms had, so the schedule and the IFC space names hold.
- Stretching a plan (`grid_stretch`, `grid edit stretch`) now moves everything beyond its line
  with the walls, not the walls alone: columns, parking bays, stairs and ramps beyond it move, a
  structural grid square to the stretch moves its lines beyond it and its spacing across the line
  grows by the distance, the site's fences, paths and trees beyond it move (one across it gets
  longer), and an opening pattern on a wall that grows keeps its doors or windows where they stood,
  at their pitch. Stretching a warehouse one 24 m bay to the east now takes its columns, bays and
  grid with it. What stays behind is named with why: a stair or ramp across the line, a grid
  turned across the stretch or drawn on a floor that was not stretched (its lines no longer reach
  the walls that moved), and the plot's boundary (WRT-24).
- A floor that stands at another height, or has another level, height or slab, is now a change
  with its old and new figures. `grid write` of a mezzanine moved from 13.75 m to 4.25 m no
  longer answers "the same building as the plan before": it says `… but floor "Mezzanine" moved
  down 9.50 m: elevation 13.75 m → 4.25 m.` `grid diff` says the floor first, in its verdict too,
  instead of counting it as a "wall or opening change". A floor that states no elevation and
  moved because a storey under it got taller says where it stands now (WRT-25).
- Making a room deeper no longer fails when a wall continues in line with that side past the room; the wall that meets the side follows and the in-line wall stays (WRT-26).
- In rooms text a `raw wall` or `raw room` with no `"floor"` is now on the floor of the floor
  line above it, as a room line is, where it used to land on an unstated ground floor and the
  check then found walls on an unknown floor and rooms overlapping the floor below (WRT-27). A
  raw part that names a floor the text does not write, or a raw opening written under one floor
  in a wall of another, is refused with its line.
- The answer to a write counts and measures the parts written raw with the rest: text that is
  all raw lines answers with its floors, rooms and inside area, not "0 floors, 0 rooms; 0.00 m²
  inside", and a line says how many walls, rooms and openings were written raw.
- Merging two rooms no longer leaves the room that is gone in its flat: the merged room is in the
  flat, and a room split in two puts the new room in the same flat (WRT-28).
- A door or window that moved is said to have moved, and how far, in the answer of every change,
  of `grid write` and in `grid_compare`: `door "front" moved 2.88 m along its wall`, `window "w4"
  moved 0.60 m with its wall`, `14 windows moved 0.60 m with their walls`. Before, a door moved
  along its wall was answered "the same building ... every opening where it was", and a window
  that moved with its wall was not named (WRT-29).
- Splitting an outdoor room, such as an open courtyard, now marks the new part outdoor and open
  or roofed like the room, so it no longer counts as floor inside the building (WRT-30).
- Rooms text writes the wall between a room and a garden, a terrace, a balcony or a porch as the
  building's outside wall at the outside thickness, also when the outdoor space is placed beside
  a placed or repeated unit of rooms, or cut out of a room's corner, and also when the outdoor
  space gives its own thinner `walls` (its railing or fence). A window from a room onto outdoor
  space is no longer said to be in an inside wall. Rooms placed by hand that leave the inside
  thickness there are said once, with the `wall between` line that keeps it if it is meant
  (WRT-31).
- `grid diff` says everything that happened to a room in one line, by its name: a room renamed
  and moved says `"Bedroom 1" renamed "Study"; moved 0.30 m east on the drawing`, not only that
  it was renamed (WRT-32). In a plan written rooms first, a room whose id changed is still the same
  room, even when it moved, and its id change is named. Two rooms knocked into one read as a merge
  with the wall taken out (`"Living room" merged with "Kitchen", wall "living-north" taken out
  between them; 18.48 m² → 32.12 m² ...`), not as a room lost.
- `grid_compare` says a room that kept its name and size but stands somewhere else moved, how far
  and which way (`"Spine" moved 1.00 m east on the drawing, as it was`), and no longer counts it
  among the rooms that keep their name and size; so does the verdict of every change.
- Knocking two rooms into one now says when the merged room keeps a type of the person's own (a
  fact such as `unit type: 1.5x3`) that the new size may no longer fit, and takes `type` to give it
  its own. When the merged room has two doors on one wall, the answer names them and says how to
  take one out; nothing is removed unasked (WRT-33).
- In rooms text with a `display` line that is not metres, a number with no unit is no longer drawn in metres without a word. Add `numbers ft` (or `numbers mm`, `numbers cm`, `numbers m`) to the display line and every plain number is read in that unit: under `display ft-in numbers ft`, an 18 x 20 family room is 18 ft by 20 ft. Without it, a plain number is refused with the number written with its unit and the word to add. In a text read in feet, `12-6` is refused rather than drawn as 6: write `12'6"` or `12ft6in`, or `(12-6)` for the difference (WRT-34).
- A word a room line does not take, such as `level 0.6` for a terrace that stands higher, is
  refused with every word a room line takes, `floor <m>` (the room's floor above or below its
  storey's) and `height <m>` (its own ceiling) among them, and the word most likely meant with its
  value: "Did you mean 'floor 0.6'?". A slip (`hieght 3`) is answered the same way (WRT-35).
- `grid tidy` reads a wall drawn across a room's corner at an angle (a chamfered corner, a corner entrance) as the room's new face: its fix takes the corner outside, ends the walls it meets on it, keeps the door on it and moves the doors and windows on the corner onto it, instead of making the corner a room of its own (WRT-36).
- A split that would leave a part of the room with no way in says so in its fix (WRT-36).
- Adding a building that shares no wall with the others, such as a pump house beside a shed,
  no longer renames the walls Grid works out for the others, so an opening pattern on one of
  them keeps placing its openings. The building written first keeps its wall names, and each
  other one puts its first room's id in its own (`ext-pump-south`) (WRT-37).
- A survey drawn by the faces the tape ran along stays as taped through Grid's changes: moving a
  side of a room carries every wall that ends on it, so none is left short, and a change's answer
  (areas, taped lengths, the brief) is what `grid check` gives on the written file. `grid edit
  wall --wall <id> --thickness <m>` sets one wall's thickness; a wall placed by its face keeps that
  face (WRT-38).
- Rooms text with thick outside walls (masonry of 1.5 m or more, a 3 m front) now gets walls that meet at every corner, as thin walls do. A room open to the next one where the outside turns a corner no longer gets a sliver of wall in its outline, so `grid check` no longer says it does not match its space (WRT-39).
- `grid describe --as rooms` writes on its walls line only a height the walls state themselves. A wall that rises to its floor's roof is no longer given the roof's ridge as its height, so writing the read-back again changes no wall, and a floor beside a roofed one is no longer written in Grid's own terms for it (WRT-40).
- In rooms text, a `wall between <a> and <b> virtual` line written after the rooms now places them against each other, as `open` on the room line does, so each keeps the inside size written for it and every reading gives the same area as the write answer. This holds for a unit or a repeated row placed beside the room it is opened to, and for a unit's own rooms (WRT-41).
- `grid describe --as rooms` gives a floor back as room lines even when rooms text cannot write one of its openings as it is: that opening alone comes as a `raw opening`, with a comment line above it saying which opening and why, and the floor's rooms, walls and other openings stay rooms text. An opening on a room side that a stair or lift in the room's corner splits in two is placed on the stretch it is in, so a deck of cabins round a stair lobby reads back as room lines instead of a thousand raw ones. A floor still given in Grid's own terms names, in its comment line, the wall or room that stops rooms text (WRT-42).
- A room with no name is no longer left out of every drawing, measure and export. A room whose
  name is missing, or is not text, is read with its id as its name, and `grid check` says so once
  for that room. A room with a blank name is labelled on the drawing with its id, and the
  measuring answers (the schedule, the take-off, the finishes, the accessibility measurements and
  the others) call it by its id instead of `""` (WRT-43).
- What `grid describe --as rooms` gives back, `grid write` takes, copied floors included. A pair of doors as wide as its corridor (6 ft on 6 ft) stays a door line on every copied floor instead of being refused; a plan drawn in feet with 4.5 in walls reads back with its walls where they are; a row of houses whose kitchens open to their living rooms reads back as rooms text; and a floor after one that comes in Grid's own terms keeps its ids. The writer no longer writes a wall with no length, so a row of flats whose bedroom wing is wider than its living wing is written instead of refused by its own check, and writing rooms text over a plan that holds such a wall no longer ends with Grid saying something went wrong inside it (WRT-44).
- In rooms text, a door, window or opening line may name a room written raw: `door d1 between west and east` goes in the one wall the two rooms share, and `door d2 in round south` in the one wall of the room that looks south, curved walls too, measured `centred` or from the wall's own ends. When the line does not say which wall, it is refused with the room's name, why, the room's walls and the raw opening line to write instead. Doors and windows on a floor whose rooms are all written raw used to be dropped without a word, and a line naming a raw room beside rooms Grid worked out was refused as naming no room (WRT-45).
- Writing a plan again from rooms text keeps its fixtures and furniture where they stood, as it
  always did, and now says so: how many it kept, each one with the room it stands in now, and,
  at once, any the new walls run into or leave in no room. The count of problems in the drawing
  after the write now counts those items too. A refusal of an id that is taken names the part
  holding it and where it is, such as `bed "bed-1" at (1.90, 1.50) in room "Bedroom"` (WRT-46).
- Rooms text written on a grid with sizes to the walls' centre lines (`12 x 10.8 centre at 12,0`)
  gets the inside walls its `walls` line gives, 0.1 m say, where it used to write every inside
  wall as thick as the outside ones. A room sized to centre lines or outside faces and placed by
  its corner is placed by the corner its size measures to, so the walls' centre lines lie on the
  grid the corners are written on. A second `walls` line no longer rewrites the floors written
  before it, and a floor whose own height differs from the walls line's says which one its walls
  took (WRT-47).
- Rooms text no longer drops what it does not read. A `raw wall` with `bulge`, `spline` or `ellipse` is refused with how a curve is written (`"arc"`), where a straight wall used to be written; a raw room's `facts` are pointed to `"properties"`; a window's `inset` and any other field the plan file does not have are named with the fields that part has. A `raw floor` with no floor line above it now gives its roof or parapet to the ground floor, where it used to vanish. `raw door`, `raw stair`, `raw column`, `raw fixture` and `raw site` are told where that part goes. `plan north 0` is refused instead of naming the plan "north", and a wall line naming a room that does not exist is refused instead of doing nothing (WRT-48).
- Splitting a room gives the new room the use of the room it came from, unless you name another, and the answer says so (WRT-49).
- Knocking two rooms into one no longer stops when they share more than one wall (after an earlier knock-through, or when one room wraps round a corner of the other). Every shared stretch is taken out in the one call, and with open-plan zones each gets its dividing line. When the two rooms state a counted fact differently (28 desks and 40), the answer names the value the merged room kept and the one it did not.
- A door, window or opening written `in <room> <side>` on a room with more than one side facing
  that way (a room with a corner cut out, an L) no longer goes silently into the longest one.
  Grid refuses the line, names each side (`east.1`, `east.2`) with its length and what lies
  beyond it, and gives the line written each way that works. In a unit placed many times, the
  one side onto the corridor or the outside is taken, so a cabin's door reaches the corridor
  instead of its own bathroom. Two rooms that share more than one wall are offered the full
  `in <room> <side>` lines the same way (WRT-51).
- In rooms text, a room or unit placed beside a unit of several rooms now goes against the rooms it is opened to by a `virtual` line, even when the unit's other rooms have walls: an open lab beside a bay of a lab and a write-up room, or a corridor south of a row of such bays, keeps the size written for it, and the bays keep theirs. Bays sized to centre lines (`sizes centre`) keep their module across opened labs, repeats included: a bay written 3.3 m wide is 3.3 m between centre lines, every one of them (WRT-52).
- A room cut out of a corner of another (`inside hall corner nw`) closes that corner with its own walls in a corner against a neighbouring room as in one against the outside walls, however small it is. A shelf recess or a duct in a hall's corner beside the living room no longer warns that the hall and the living room leave a gap, or gives them a wall as thick as the recess, and a small one no longer writes a plan whose rooms are not enclosed (WRT-53).
- Turning a doorless opening into a door and saying which way it opens and which side it hangs
  on now takes one request, not three (WRT-54).
- Rooms text gets what a line says, or a refusal that says what is wrong and how to write it
  (WRT-55). A room placed or sized twice on one line is refused, never read by its last words.
  `until <room>` stops at the near face of the room it names when that room is in the way, and
  `until near <room>` always does. A `*` along the room it is placed beside takes that room's
  extent. `repeat ... w=* fill <length>` works out the width so the row is that long, and a row
  that runs past the corridor it is placed beside is said once. Two rooms sized to their outside
  faces placed one beside the other add up, and rooms of a unit sized to centre lines keep the
  inside wall between them. A repeat label keeps its leading zeros (`001`, `002`). A window in a
  side partly against another room goes in the outside stretch. Doors may carry a name. `open`
  says which room it opened to, takes `open <room>`, and opens a room cut out of a corner to its
  host. A `wall between` line stands a wall between rooms placed touching. Refusals for a gap,
  rooms touching or overlapping, `outdoor` as a use, a floor named on a room line, a door between
  two rooms that `opens in` or `out`, and an unknown word on a wall line give only advice that
  applies, with sizes or lines that write.
- Two polygon rooms whose facing sides are up to 5 degrees out of parallel, and no further apart than a wall all along what they share, now get one wall between them, as a phone scan read in does. A surveyed 115 mm partition between two rooms drawn slightly askew is one 115 mm wall along the middle line between them, no longer two outside walls laid over each other, and a curved band of rooms written as facets that do not line up with the band beside it gets walls between its rooms only. The rooms keep their corners as written, and the answer says which rooms' sides are out of parallel and how far a wall's face is off them (WRT-56).
- A store or other room carved in the corner of a hall, beside the front door, no longer ends
  with the door quietly leading into the store. When the door's side is refused for not saying
  which of its walls is meant, Grid no longer offers only the line that would put the door in
  the store's wall: it says the side onto the outside is too short for it. A rooms text written
  over a plan names each door that now joins other rooms, a door that no longer leads outside
  first, and counts what `grid check` will list, routes out and all, beside the drawing
  problems ("To look at: 0 → 2, of them problems in the drawing 0 → 0") (WRT-57).
- `grid edit rename --use gym` is read as `sport`, as rooms text reads it, and the answer now says
  so: Read "gym" as the use sport. This holds for every edit that takes a use.
- An edit is no longer refused because one part or fact of the plan cannot be read. It goes on, the
  file keeps that part as written, and the answer says what was left out. Mirroring or turning the
  whole plan is still refused in that case, naming the parts.
- The answer to an edit opens with the new notes it caused, the plot boundary's first.
- A wall split along one side (for heights or kinds) moves with the side.
- Renaming a room renames it in the brief's wishes too, so they are not read as missed.
- Mirroring or turning a plan of massing (floor outlines, no walls) turns the outlines.
- Making a wall type the default needs its kind.
- Making a type the default now says how many walls, doors or windows take it, and when none do,
  says why and offers the other wall kind.
- A first layout from the brief (`grid write --layout`, `grid_write_rooms layout=…`) no longer
  draws a room asked for by its area alone as a thin strip beside deep rooms. No side of it is
  under 1.2 m (or its own square's side, for a room smaller than that), and with `sizes` it is at
  most twice as long as it is wide: a half bath of 2.8 m² beside rooms 4 m deep is drawn
  1.2 x 2.33 m, not 0.71 x 3.96 m. With `tidy` such a room is as deep as its row, so it is drawn
  larger than asked and named under "Sizes not kept" (WRT-61).
- A room drawn as a polygon in rooms text takes its points with units, as a size does:
  `polygon 0,0 40ft,0 40ft,25ft 0,25ft`. A point Grid cannot read is refused naming its word,
  where it was refused before as a polygon of fewer than three points (WRT-62).
- A guide for agents, `docs/agent-guide.md`: rooms first, then the raw-wall form for what rooms
  text cannot say, then the answers to what every test model asked before its first plan (what to
  draw for a stair, the use word for an office or a toilet, whether a size is inside or outside,
  whether a dividing line has a thickness, and L-shaped rooms). The tool server serves it as
  `grid://guide`, and the package carries it as `guide.md` (CMD-7).
- The plan file's five conventions written out, each with a drawing, with the later ones in a
  table: `docs/conventions.md` (CMD-7).
- Three sample plans in `docs/samples/`, a flat, a two-storey house and an open-plan home, as rooms
  text and as plan files; every check looks at each of them (CMD-7).
- The plan's structure as a JSON Schema (draft-07, format version 1), made from the code on every
  build: `plan.schema.json` beside the command and in the package, and `grid://schema/plan` on the
  tool server (CMD-7).
- A five-step quick-start at the top of the README (CMD-7).
- `grid_areas` gives each flat's area to the middle of its party walls beside its net area, to the
  inside face of the outer walls or to their outside face as the gross areas are, with the rule
  said in Grid's own words: on the lab's four-flat floor 72.95 m² for a one-bedroom flat of
  68.27 m² net (ARE-14). A balcony or another outdoor space is left out of every total, and the
  answer now says so; when you state a rule that counts part of it, such as half of each balcony,
  the share it counts is given beside the net and never in it, said as your rule. Where fixtures
  stand, the free floor is given beside the floor area for each room, zone, flat and floor and in
  all: a shop of 60 m² with 15 m² of counters and shelving has 45 m² free.
- The door schedule and the window schedule a supplier needs: `grid_schedule` with `of=doors` or
  `of=windows` groups them into types by kind and size, each type with its count and the marks of
  its openings. Every room and opening now has a mark (the room's number; `D1`, `W1`, `O1`), and
  `grid draw --marks schedule` (`grid_view` with `marks schedule`) draws it beside its part, so
  each mark on the drawing has one row in the schedules. The check sheet draws the marks on its
  floor pages, lists the openings by mark and adds a page of the door and window types. The unit
  mix gives the bedrooms of each flat type (ARE-15).
- A plan can hold named wall, door and window types (`types`): a wall type's name, thickness,
  height, kind, whether it is glazed and its material; a door or window type's name, size, kind
  and material. Walls and openings name their type and take what they leave out, so "make every
  partition 120 mm" is one change: `grid_change_type` (`grid edit type`), which also adds a type,
  gives it to walls or openings and makes it the default an office keeps as its template. The IFC
  names each wall, door and window type after the plan's and writes its material, and "Not
  stated" where none is given, in place of a material named after the wall's kind. Rooms and
  zones can name their floor, wall, ceiling and skirting finishes (`grid_rename_room`); the
  finishes plan (`grid_schedule of=finishes`), the take-off and the estimate measure them from
  the same rows, and a kitchen kept as a zone after a knock-through keeps its tiled floor. The
  door and window schedules list the plan's named types first (CNT-15).
- A plan can hold columns as things of their own, square or round, instead of very short walls
  (CNT-16). Each comes off the net area of the room it stands in, and the area says so: an open
  office with three columns measures what it measures by hand. Columns are drawn cut through, as
  walls are, and export as columns: IfcColumn in the IFC, a layer of their own in the DXF, a solid
  each in the OBJ and the GLB, on the sheet, in the take-off and in the description. A column can
  rise through several floors as a wall can. A plan can also name a structural grid: its lines
  are drawn with their names (1, 2, 3 and A, B, C unless you name them) and their spacing
  dimensioned, on screen, on the sheet and in the DXF.
- A plan can hold parking bays and ramps as things of their own (CNT-19), instead of bays drawn as
  rooms closed by dividing lines and a ramp as a flat room with its slope in its name. Each bay has
  its size and its number, and each floor counts its bays by number. A ramp joins two floors and
  Grid works out its slope from their levels and its length, in percent and as "1 in n", beside the
  slope the plan states, and says when the two differ. A ramp opens the slab of the floor above it.
  Bays are drawn with their numbers and ramps with an arrow pointing up and their slope, on screen,
  on the sheet and in `grid draw`; `grid_takeoff` and `grid describe` give the counts and the
  slopes. Whether a car can turn in is a swept-path check Grid does not make.
- Grid has a small library of plain fixtures and furniture with real sizes, and typical rooms
  made of them: a WC, basins, showers, baths, kitchen runs, single and double beds, side tables,
  desks, dining tables, chairs, sofas, a wardrobe and drawers, and a bathroom, a cloakroom and
  single and double bedrooms. Each size is Grid's own, not a code figure, and each item keeps
  the clear floor in front of it it needs. "Will a double bed and two side tables fit" is now
  answered the same way every time: `grid_place_item` (`grid edit place`) puts an entry in the
  plan by name and says whether it fits, and `grid_measure what=fit name=double-bed` tries its
  size. An office keeps its own entries, such as its standard bathroom, in a `library` folder
  beside the plan; one placed from there is copied into the plan, so the plan reads the same
  without the folder (CNT-20).
- Beds, tables, chairs, sofas and storage are kinds of item now, drawn with their own plain
  symbols. They are counted and measured as fixtures are, and take no free floor: they can be
  moved.
- The DXF writes each fixture and piece of furniture as a block, as it does doors and windows:
  one block per library entry or kind and size, so a CAD program can count them and swap one
  for all.
- Grid's checks now say when two items stand in each other and when something stands in the
  clear floor an item keeps in front of it.
- A plan can say it is part of a larger building (CNT-6). Mark a party wall, or a wall to a
  shared landing, `separating`, and say what lies `beyond` a wall where nothing is drawn: the
  outside, a common part or a neighbour. A flat entered from a landing no longer gets a note that
  its door "leads to a space that is not drawn"; a door cut through to another flat is named and
  never counted as a way out; an open side of a stand is no longer a door. A floor can say what
  lies above and below it, so a fourth-floor flat gets no roof and no ground slab in the
  take-off. A plan can name several buildings, each with its own floors, areas and height, and
  draw its neighbours as context shapes, which add nothing to any area. A separating wall counts
  to its middle in the gross external area.
- A room can be marked as outdoor space: a garden, a courtyard, a terrace, a balcony, a light
  well, a porch, a carport or another, roofed or open (CNT-7). It is drawn and measured, and listed
  apart: a house of 76.34 m² with its garden drawn round it now totals 76.34 m², not 436 m². A
  garden or a courtyard is no longer told it has no door or no way out, the house's walls beside
  it read as outside walls, and a fence or a parapet round it no longer counts as building or sets
  the storey's height. The 3D view, the GLB, the OBJ and the IFC put a roof over a porch or a
  carport and none over an open terrace, and keep the outdoor and roofed marks. Rooms text writes
  it as `outdoor terrace`, with `roofed` or `unroofed`.
- A scan, photo or sketch can be traced over: the plan's `referenceImage` now says which floor it
  lies under, where its top-left corner lies (`at`), its turn (`rotation`) and its scale, stated
  (`scale`) or set from two points on it and the known length between them (`calibration`).
  `grid draw` and the pictures an agent gets draw it under the plan, over the rooms' fills and
  under every line, and say where it lies and at what scale, or why it is not drawn (HND-10).
- A trace image must be a `.png`, `.jpg` or `.jpeg` inside the project folder: a plan naming
  anything else (a script, a page, another kind of file) is refused, as one naming a path out of
  the folder already was (HND-10).
- A way out must lead somewhere real (MSG-17). A door onto a courtyard closed in on every side is
  no longer a way out unless a gate or a passage leads on from it: an infill house whose only door
  opens into a closed courtyard now gets "no door to the outside", with the courtyard door named.
  A room to let whose only way out goes through another let's room is named, whether a country is
  stated or not: mark the hall or the stair `common`, and each let's room `private`, or list the
  lets as flats. A door to the outside above the ground is now listed as not checked: it is not a
  way out, and where it leads (a balcony, an outside stair) is not looked at.
- Drawings read more clearly (SHT-10). Outside, inside and partition walls are each drawn their
  own way: on screen near-black, mid grey and lighter grey; in the technical look three tones
  inside the black outline, a partition with a lighter pen. A window above the plan's cut (its
  sill at 1.2 m or higher, or a high-level window) is drawn dashed. In the technical look at 1:50
  and larger, each wall whose type names a material is hatched, one hatch per material and listed
  in the key, and doors and windows get their frames, a window two panes of glass and its sills.
  `grid draw --colour finish` tints each room by its floor finish, and a drawing tinted by use or
  finish, or hatched by material, now always carries its key. Every look's text and lines are held
  to a contrast ratio (4.5 to 1 for text, 3 to 1 for lines and marks), so some soft greys, the
  dividing lines and the warning colour are a little darker. A file is always on light paper,
  whatever the screen's theme: `grid draw --look dark` is refused, and only the preview page's own
  drawing follows a dark page.
- `grid sheet --scale 1:100 --paper A4` writes one floor as a drawing to print and measure (SHT-6):
  a vector PDF, an SVG and a PNG, at a true scale on A4 to A0, in the technical look with walls
  joined, dimensions along the walls and room sizes (`--room-sizes off` leaves them out), with a
  scale bar, a caption, the north arrow, a title block (project, drawing, scale, date, status) and
  the label "General guidance, not your local rules". Text is sized in millimetres on the paper.
  Printed at 100%, a 10 m wall at 1:100 measures 100 mm. Left out, the scale and paper are the
  largest scale and smallest paper the floor fits; a floor too large for the paper is refused
  with what fits. It runs the same on Linux, macOS and Windows.

- Doors and windows have kinds now (CNT-14): a door may be single, double, sliding, pocket, folding, roller or garage, and a window single, double, sliding, fixed or high-level, with the part of it that opens. Each is drawn with its usual symbol on the plan, the sheet and the DXF, and in 3D, the OBJ, the GLB and the IFC with its frame, its leaves hung from the face of the wall it opens toward and its glass. The door-swing check knows them: a sliding or roller door sweeps nothing. Say a door's handing as you would ("opens into the hall, hinged on the left as seen from the bedroom") in `grid_change_opening` or rooms text. `grid check` lists the doors with no swing stated as not checked, and asks about a wide door with no kind; the schedules and the IFC types carry the kind.

- A wall can be curved (CNT-18): give it an `arc`, its centre and the angle it turns through, and a round room, a bay or a stair tower is one wall with the right area, within a few hundredths of a percent. Doors and windows sit along the curve, straight across their hole; the drawing, the 3D view, the checks, the areas and the routes follow it. The DXF writes its faces as true arcs and the IFC its axis; where a file writes a curve as straight pieces, `grid export` and the file both say so. The room edits and rooms text keep to straight walls and say so when asked to change a curved one.
- Grid speaks Spanish: `--lang es` on `grid check`, `grid describe`, `grid draw` and `grid sheet`, `language` on the tools, or `"display": { "language": "es" }` in the plan, gives the report, the drawing and the sheet in Spanish with a decimal comma. A room's use may be written in Spanish (`dormitorio`); room names stay as written. Every note carries its figures as data (`values`). The Spanish is a draft translation, not reviewed yet (MSG-11).

- From a list of rooms and sizes to a first layout: with the rooms in the brief, `grid write --layout tidy` (or `layout=tidy` for `grid_write_rooms`) packs them in two rows along a hall, in a rectangle, writes the walls as rooms text and says each size it could not keep and by how much ("missed (must): "Bathroom" inside asked 1.7 x 2, drawn 1.70 x 3.10 m: 1.87 m² more."); `--layout sizes` keeps every size and lets the outline step. It places no doors or windows yet. A door written between two rooms that do not touch is refused with the line that would make them touch ("With line 3 written '… align east', they share a wall."). A wall height the rooms text does not state is no longer written into the plan file as Grid's default (BRF-6).

- A plan can say which rooms make each flat, in `flats`, and state each kind of flat once, in `flatTypes`. A flat may hold rooms on two floors (a duplex). `grid_areas` gives each flat's area from that list, never from the rooms' names, and the common parts apart: on the lab's four-flat floor, 68.27 m² and 99.23 m². `grid_schedule of=flats` lists the flats and the mix by type (how many of each, how many mirrored), and the room schedule says each room's flat. Each flat's outline is drawn on its plan, the check set ends with the flat schedule, and the IFC holds each flat as a zone of its spaces. In rooms text a unit can be a flat type (`unit one flat "One bedroom" "Flat {n}"`), so a flat type placed many times, mirrored, writes the flats too. `grid check` names a room in two flats, a room or a type a flat names that the plan does not have (CNT-4).

- A phone room scan becomes a plan: `grid write --scan room.json` (or `scan` for `grid_write_rooms`) reads Apple's room model, as an iPhone or iPad with a depth sensor saves a room it captured, and pairs each wall's two faces into one wall as thick as the gap between them. A wall seen from one side is taken as an outside wall of Grid's usual 0.2 m, grown away from the room, and marked assumed; doors and windows go on the walls the scan names; a toilet and a bath become fixtures. Every room keeps the scan's area (its floor outline, or what its wall faces enclose). The answer lists everything assumed, to confirm with the person, and the scan is kept beside the plan as `plan.scan.json`, keyed by its own ids, so a re-scan keeps the plan's ids for the parts it finds again (HND-12).

- Massing before walls: a floor can state its outline (`outline`), and with its level, height and kind of building it gives the floor's gross area, its slab and roof, its storey, the plot coverage and the distances to the boundary before any wall is drawn. With walls inside it, floor inside the outline that no room claims is said as such, and walls that reach past the outline are named. Floors can state how many homes and parking spaces they hold. The brief takes your own site limits (plot coverage, floor area ratio with the area measure it is set by, building height, parking per home), and `grid_measure what=site` reports each, with the plot's set-backs, as used, your limit, and met or not, naming how it was measured. Grid brings no limit of its own and suggests no layout; shadow pictures are not part of it (BRF-4)

- A wall can rise through the floors above its own: `through` names the highest floor it reaches, and it is one wall on each of them, so one edit moves it on all of them and the rooms of each floor list it. A window in it may pass from one floor to the next: the lab's stair window from 0.9 to 5.4 m is accepted as one window, drawn on both floors' plans, raised once in 3D, the OBJ, the glTF and the IFC, and open through the slab in a section. `grid check` says where a floor's outline overhangs or sits back from the floor below, and where a stair room or a lift shaft is moved from the one below, with the side, by how much and where; mark a floor or room `"overhang": "meant"` when that is on purpose. A window or door that cannot be drawn is now called a window or a door, not "doors or windows" (LVL-5).

- See the plan while the agent works, and point at it: Grid's preview shows the plan in 2D and 3D beside the chat in a host that shows MCP Apps, and `grid preview` serves the same page in your browser elsewhere. It draws again within 2 s of the plan changing. Click a room, wall, door or window, on the drawing or the model, and the agent can read what you selected; the agent can pick parts out and frame a room in your view. Every picture still comes back as an image with its text where the page is not shown (VEW-4)

- Ask how far it is from one room to another: `grid_measure what=route` now gives the rooms and doors passed in order and the length walked, from the middle of one room through the middle of each doorway to the middle of the other, or to the door out, round inside corners (Bedroom 1 to the Hall in the lab's flat: 4.34 m). `grid describe --length walk` (and `grid_describe length=walk`) walks the plan room by room from its way in: in each doorway, what is ahead, on your left, on your right and beside you, and how far; `--pictures <folder>` adds a picture at eye height from each doorway (VEW-9)

- A plan can hold a refurbishment: each wall, door, window and room may be `existing`, `demolished` or `new`. The drawing shows what is to be demolished dashed and what is new filled, with a key, in every look; areas, sizes and checks are of the building after the work and say so; a widened door is its old opening and a new one in the same place; `grid diff --since phase` lists what the work demolishes and builds; `grid_takeoff for=change` costs it as three lists, demolish, make good and new, from your own rates; the DXF puts each wall on its phase's layer and the IFC gives each element its phase. A fit-out can name the plan of the shell it stands in, `base`: the shell's walls and openings are drawn as existing and are read-only, so an edit that would touch them is refused (CNT-10).

- Work in your own units. Rooms text takes lengths as you say them, `14ft x 12'6"`, `360cm` or `3600mm`, as well as plain metres, and a `display ft-in` line (or `mm`, `cm`, `m`, with a decimal comma if you like) keeps your units with the plan: the drawings, the figures and now the PDF sheet are written in them. The agent is asked to take your units from what you say, and to ask only when it cannot tell. The plan file stays in metres (WRT-7).
- The README now says what Grid is for: a floor-plan toolkit built for AI agents, for anyone to use.
- A survey can be drawn from its own numbers (HND-11). A wall may be placed by a face (`"face": "left"` or `"right"`), with its thickness left out: a thickness guessed later grows away from the room, so guessing the outside walls 8 cm thicker no longer changes an inside size. A plan keeps what was taped on site in `taped`, a room's side along a wall or a diagonal between two corners, and `grid check`, `grid_check` and every change print each one taped against drawn, naming the ones that differ (`room/taped-differs`). A plan kept at survey coordinates states a point near the building as `site.origin`: the far-from-origin warning measures from it, the IFC is written from it, and the GLB holds the model near zero in one node moved by that offset, every point within 1 mm of the plan.
- A firm can keep its own standards, such as corridors at least 1.5 m, doors 850 mm clear or offices at least 9 m², in `firm-standards.json` beside its plans. `grid check` and `grid_check` measure the plan for each, as the use indicators and the room areas are measured, and list every part short of the firm's figure under its own heading, "The firm's own standards", apart from the code figures: the firm's own figures, not from any code and not tied to a place. The plugin for Claude Code and Codex carries four more skills as plain text a firm can copy and own: the firm's standards, a room programme, an option table and dimensioning a plan (COD-8).
- A plan can mark the rooms and routes that need to be accessible (`accessible`), and `grid_measure what=access` measures them as numbers: every door's hole and its clear width past the open leaf, each corridor at its narrowest, each room's turning space, and the way in from the entrance with every step on it and its height (a door's sill, a change of level, the ground when the site states it, the risers of a stair; a lift between floors where there is one). It says where it cannot tell and what it did not look at, and sets the numbers only against your own figures from the brief, each said as "your figure"; no code figure is used until a named person has confirmed it. `grid check` says the marked rooms and routes were not checked (CNT-17)

- Draw a section: `grid draw --section x1,y1:x2,y2` (and `grid_view` with `kind` `section`) cuts every floor along a line and looks to one side of it. What it cuts is solid under a heavy outline and joined into one shape, the ground line runs past the building, what lies beyond is lighter, and each floor's level and each room's height are marked. Slabs and roofs the plan does not state are hatched, and everything Grid took is listed under the drawing. `--marks levels,elevations,section` adds floor levels, elevation marks and the section's line to a floor plan (LVL-9).
- Write a room type once and place it many times: rooms text's `repeat` places a unit in a row from where its line says, with settings for the two end rooms, so the lab's twelve-room hotel floor is 17 lines. A floor line can copy another floor (`floor l4 "Fourth floor" level 4 copy l3`), and `through <floor>` stands a room such as a stair core on the floors above its own, walls and all. `grid edit mirror --turn 90` (or `turn` for `grid_mirror`) turns the plan a quarter or half round. `grid diff` says first when the plan is the earlier one mirrored or turned, and whether every room kept its size, instead of listing every wall as moved (WRT-4). A mirror swings the doors of an opening pattern with the rest, and `grid write` says when the walls it writes leave a pattern the plan keeps without its wall.

- A plan's site can hold the plot: its boundary, which edges are on a street, the set-backs you asked for (from every edge, the street edges or one edge, your own figures and never a code's), and what is on the ground: fences, gates, paths, paving, trees and pools (BRF-3). `grid check` says when the building stands nearer an edge than you asked ("The building is 1.00 m from the east boundary; you asked for 3.00 m") or reaches over it; `grid_measure what=site` gives the distance from each edge and each face of the building to the boundary and the plot coverage ("20%, the building's 90.00 m² on the 450.00 m² plot"). The plot and its things are drawn on the ground floor's plan in their own style, and add no wall, no area, no note and no storey height.
- The DXF opens in metres, in AutoCAD 2013's version, and "Baño" reads as "Baño" in every program, not as a code. A drafter can go on working in it: doors and windows are blocks that can be counted and swapped, walls are joined outlines with a fill, the sizes are real dimensions, every room has a tag with its number, name and area, and an A3 layout shows the plan at 1:100 with the text sized for it. An office names its own layers, colours, line weights, line types and scale once, in `dxf-layers.json` in the project folder (HND-1).
- `grid draw --facade north` (or `east`, `south`, `west`), and `grid_view` with `kind=facade`, draw one side of the building in elevation from the model: every floor at its level, the walls facing that side with their doors and windows, slab and roof edges, the ground line heaviest and faces set back drawn lighter, in the same looks and pen weights as the plan. A plan can state a facade's rhythm once, as an opening pattern in `patterns`: one opening with a count or a spacing and margins, repeated on the floors above if asked; it is read, checked, drawn and exported as the plain openings it places, and a pattern that does not fit says so (LVL-8).
- A 3D view can be asked for the way a person describes it: from a bearing or a side or corner, looking down so many degrees, from so far or with the eye so high, at a room, with a lens in millimetres, and moved with "a bit lower and more from the left" in one step. Every 3D picture comes with its camera, which says whether it stands in a room or outside any room. A view can be saved by name with the plan (`grid_save_view`) and called up again, the same, by an agent (`grid_view view=…`), by you (`grid draw --view …`) or in the app's 3D view; it is stored as Grid's setting and as the camera the open BCF format writes (VEW-3).
- "Which rooms get the sun" has an answer as a table: `grid_measure what=sun` gives each room's window walls, the way each faces (a bearing and a point of the compass, by the plan's north or, said first, the top of the drawing), the window area against the floor area, and how deep the room runs from each window wall. It is geometry, not a daylight result, and says so on every line (BRF-5).

- A floor can state its roof: flat, mono-pitch, gable or hip, with an eaves height and a pitch or a ridge height (LVL-6). Its walls are cut to the roof, so an attic's gables are gables in the 3D view, the OBJ, the glTF and the IFC, and a door or window whose top would stand above the roof is refused with the height that fits. `grid_areas` gives each attic room's floor with at least 1.5 m and at least 2.2 m of headroom, Grid's own bands; the IFC holds the volume under the roof, in its bodies and in the base quantities of its walls, spaces and roof slab; rooflights are windows in the roof. Dormers are not supported yet, and the plan says so.
- Keep what the person asked for beside the plan, in `plan.brief.json`: room areas and counts, inside sizes, the footprint, rooms that must or must not touch, and their own figures such as a door width, each with how much it matters (must, should, avoid), their words, and whether they said it or the agent assumed it. The agent writes it in one call, `grid_write_brief`, before the first room. After every change Grid says each line met or missed, as "asked 4.5, drawn 11.93 m²", never as a score; until the brief gives a room a size, a size in its name ("6 tatami", "12 m²") is checked against the room. The first plan written with no brief gets one line saying so (BRF-1).
- `grid diff` (and the tool `grid_diff`) says what a change did, by what stands where in the building rather than by ids: issues first, then room by room, then each change, with a picture in three colours. The same building under new ids reads as no change, with how many ids were renamed. It compares with a start marker set by `grid mark` (or `grid_mark_start`), kept in `plan.markers.json` beside the plan, so no git is needed, or with the last commit in the project's own `.git` (WRT-8).

- The plan says where it will be built, in `site.country` (`US`, `USA`, `United States`, `Spain`…), and `grid check` reads it on its own; `--country` (or `country` for `grid_check`) names another place for one check and takes the same names. With no place stated, room sizes and escape openings are no longer checked against the US figures: the report says so on its first line, with how many lines the US figures would have given. A place Grid does not know is refused, and the report names a place only by Grid's own name for it (COD-3).
- Walls, doors, windows, rooms and floors can carry facts of your own in `properties` (a fire rating, a department, a head count), and a room its number. They are kept through edits and `grid tidy`, listed in the schedules, and written into the IFC (a `Grid_Properties` set) and the DXF (layer `GRID-FACTS`). Three tools ask across them: `grid_fields`, `grid_find` and `grid_count`, and `grid_view` picks out or colours their answers (CNT-9).
- A plan can say where its values came from, given, measured, scanned or assumed, and how sure each is, in its `marks`. What was assumed is drawn dashed and listed under "To confirm" in `grid check`; areas from scanned walls say "from a scan, about ± x%"; `grid edit square` (`grid_square_scan`) squares a scan and says how far each wall moved. A wall that states no height is now described as "height not stated", and Grid no longer writes 2.7 m into a file that left it out (WRT-6).
- Fixtures are obstacles now (CNT-13). A door that swings into one names it ("Door "d1" hits "Table 2" (kitchen run "table-2") when it opens"), and `grid check` says when a fixture stands in front of a doorway or in front of a window above its sill. `grid_measure what=use` gives a room's use indicators: can a wheelchair turn, the clear width each doorway leaves, the way through, the floor in front of and beside each fixture and a blocked window; `what=route` with a `width` says whether a body or a trolley that wide gets through. Each says what it measured and against which width, yours or Grid's own indicator, never a rule.
- `grid check` and `grid_check` are short by default and about your plan: what to look at, the figures those notes used, and what each check looked at. `--full` (or `full` for the tool) gives the whole report. A note you have looked at can be set aside as seen, with why and who (`grid check --seen 3 --reason … --by …`, or `grid_mark_seen`): it stays listed under Seen, in `plan.seen.json` beside the plan, and comes back as new when its part of the plan changes (MSG-10).
- Lengths may be typed in feet and inches, millimetres or centimetres, or with a decimal comma, and are stored in metres. A plan's `display` (or `--units` and `--decimal`) shows areas, dimensions and schedules in the person's units: `12'-6"`, a sill of `48"`, `2860` (WRT-7).
- The IFC file arrives with its data: each room carries its number, its use and its net area with the rule it follows; walls, spaces, slabs, roofs, ceilings, doors and windows carry base quantities; walls are typed by kind and thickness with a material, doors and windows by size. Slabs and roofs Grid works out are marked assumed, and a plan at survey coordinates is written near the origin (HND-2).

Grid has not been released yet. The first release will hold:

- Every floor has a slab from its outline, open over its stairs, lift shafts and voids, and every
  part with nothing above has a flat roof, with a parapet when the floor states one: in the 3D
  view, the OBJ, glTF and IFC files, and `grid_takeoff`, whose slab and roof lines are marked
  assumed. A room can carry a ceiling with lowered zones, and the site a ground level: a door or
  window below it is named.
- `grid write` writes a plan from rooms text, with each room's size and neighbours, and works
  out the walls; `grid describe --as rooms` reads any plan back the same way.
- `grid check` gives one list of what to look at in a plan, with one count: parts that cannot
  be drawn, parts very likely wrong, what the checks found, and what they could not check.
- Every report, `grid_check` and the check sheet list what the checks never look at, ceiling
  height and which walls carry load among them.
- "General guidance, not your local rules" comes first in every report, list and tool answer,
  and is on every drawing and in every DXF, IFC, GLB and OBJ file. No line says a plan passes,
  complies or is approved, and a figure is given as the figure used here, with where it comes
  from and how far a person has checked it.
- `grid tidy` lists the walls that do not meet and makes the fixes you choose.
- Every note and pass that used a figure says which kind of building the figure was read for:
  today, homes.
- A plan can say what kind of building it is (a home, an office, a shop, a school…), and a floor
  can say otherwise for itself, such as a shop under flats. The home figures then run only where
  it is a home, or where the plan does not say, and the report says in plain words which checks
  did not apply to an office or a shop. Rooms have 27 uses, from office and classroom to plant
  and parking; a plain word such as "WC" or "staff room" is read as its use, and the person's
  own word stays the room's name. A room can say who it is for (private, shared, common or
  commercial) and carry the firm's own room type.
- `grid describe`, `grid draw`, `grid export` and `grid sheet` describe a plan, draw it, export
  it and lay it out as an A3 sheet in PDF.
- `grid init` makes a folder a Grid project, where the commands read its `plan.json`.
- An agent that meets a problem in Grid can draft an issue about it with `grid_report_problem`:
  the plan cut down and cleared of names and paths. Grid sends nothing; you decide whether to
  file it.
- Every pull request is checked on GitHub, on Linux and on Windows: the type check, the lint,
  the tests, the licence check and the scoreboard.
- Who sits where is kept in a file of its own beside the plan, `plan.occupancy.json`, linked to
  its rooms and desks. No export or sheet carries it; `grid occupancy` lists it by room.
- `grid serve`, or `grid mcp`, is the tool server an agent uses, with 30 tools.
- A room schedule (number, name, use, area, height, floor, with the totals of each floor and of
  all floors) and a door and window schedule that lists each opening once with the two rooms it
  joins, as text, as CSV for a spreadsheet, and as tables at the end of the check sheet.
- Quantities for a first estimate: floor finishes and wall faces by room use, ceilings,
  skirting, reveals, walls by kind and thickness, the outside face, doors and windows by size,
  and the slab, upper floors and roof worked out from the outlines and marked assumed, each line
  with its rule. A cost comes only from your own rates file beside the plan, which must name its
  currency; without one you get a rate card to fill in, and lines with no rate or a rate in the
  wrong unit are listed, never filled.
- Plans can hold several floors at their levels, steps inside a floor, rooms inside rooms and
  rooms with holes, such as a courtyard.
- A plan can say where north is, which way its y runs, which side is its front and where it
  sits. The drawing then shows a north arrow, the IFC file states that north (and no north for
  a plan that states none), and an agent can ask which rooms face east.
- The door-swing check stays quick on a floor of thousands of rooms, and the 2D view checks
  only the floor it shows.
- `grid check` says where an opening does not fit: a door or window that runs into a wall meeting
  its wall, a wall that ends inside a window, an opening as long as its wall, a door on a dividing
  line, and a window between two rooms (perhaps a borrowed light). `grid_split_room` will not end
  a new wall inside a door or window, and says the nearest size that is clear.
