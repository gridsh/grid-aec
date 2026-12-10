# The guide for agents

Read this before you write your first plan with Grid. It is one page: a script first, then rooms text, then where to read more. The script builds the plan, checks it and draws it in one run, and it is the record of what you did. [from-code.md](from-code.md) says how to import Grid and [library.md](library.md) how to place a fixture, a piece of furniture or a typical room by name.

Prefer one Node script to many tool calls: import grid-aec, build with compileRooms and addOpening, check, measure and draw with checkPlan, planAreas and planToSvg.

## Start here: one script

This script builds a small house from rooms text, adds a second window, writes `plan.json` and `plan.svg`, and prints the check. Save it as `plan.mjs` and run `node plan.mjs` in the project folder:

```js
import { writeFileSync as save } from 'node:fs'
import { addOpening, checkPlan, compileRooms, planAreas, planToSvg } from 'grid-aec'

// A refusal is returned, never thrown: stop on it and say why.
const ok = (result) => {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`)
  return result
}

const written = ok(compileRooms(`
room living  "Living room" living  4.0 x 3.5 at 0,0
room kitchen "Kitchen"     kitchen 2.5 x 3.5 east of living
door front in living south, centred, 0.9 wide, opens in
opening pass between living and kitchen, centred, 0.9 wide
window w-kitchen in kitchen east, centred, 1.2 wide
`))
const plan = ok(addOpening(written.file, { room: 'living', side: 'north', type: 'window', width: 1.6 })).file

save('plan.json', JSON.stringify(plan, null, 2))
save('plan.svg', ok(planToSvg(plan)).svg)
const check = checkPlan(plan)
console.log(check.label)
console.log(`${check.count} to look at; ${ok(planAreas(plan)).areas.net} m2 net`)
```

It prints `General guidance, not your local rules`, then `0 to look at; 22.75 m2 net`: the two rooms measured inside, 4.0 x 3.5 and 2.5 x 3.5 metres. Each function takes a plan as the file holds it and answers `{ ok, ... }`; a change gives back `file`, the plan to pass on. `compileRooms` writes rooms text, `addRoom`, `addOpening`, `mergeRooms`, `splitRoom`, `moveRoomSide` and the other changes change a plan, `checkPlan`, `planAreas` and `planToSvg` read it. A script that needs a tool Grid has only as a tool, a sheet or an export, runs the command (`grid sheet`, `grid export`) or starts the tool server ([from-code.md](from-code.md#two-ways-in)).

## The plan file is the single source

The plan file is the source of truth; rooms text is a way of writing and reading it. To change a plan, read it back with grid_describe as=rooms, change the text and write it with grid_write_rooms. Each room's boundary is derived: never edit it by hand.

Sheets, tables, drawings and exports are made again from the plan file, never edited. A change is a change to the script or to the plan, so git shows it: keep `plan.mjs` and `plan.json` in the project's repository, and change the script rather than the file by hand. Each room's `id` stays the same on every writing, so a later change finds the room it means.

## Write the rooms

Before the first room, keep what the person asked for with grid_write_brief, from their own words, each wish given or assumed; every change then says which lines are met and which missed.

Work in the person's units: settle them with the brief, from their words (12 ft, 1,800 sq ft, 4 m) or their place, and ask only when neither says. Record them with a display line in the rooms text (display ft-in, display m): Grid's drawings, figures and sheets follow it, and the plan file stays in metres. A length may carry its unit in one word (360cm, 12ft, 12'6").

Write a plan rooms first, the main way to write one: name the rooms with their inside sizes and neighbours, and the doors and windows by the rooms they join, and grid_write_rooms works out the walls.

A room's size is to the inside faces of its walls, unless its line says centre or outside. A stair is a room used as stair on every floor it joins, in the same place (through <top floor> writes it once); a lift is a room used as lift. A room's use is one of Grid's words: an office is office, a toilet or a WC is toilet, and the room's name keeps the person's own word. Where one open space has parts, such as a kitchen open to a living room, the line between them is a dividing line with no thickness: open on the room line, or a virtual wall. An L-shaped room is one room, written with polygon and its inside corners.

One statement per line; `#` starts a comment. The smallest plan, as the script writes it:

```rooms
room living  "Living room" living  4.0 x 3.5 at 0,0
room kitchen "Kitchen"     kitchen 2.5 x 3.5 east of living
door front in living south, centred, 0.9 wide, opens in
opening pass between living and kitchen, centred, 0.9 wide
window w-kitchen in kitchen east, centred, 1.2 wide
```

- `room <id> "<name>" <use> <width> x <depth> <where>`: the id is yours; the name is what people read. `<where>` is `at x,y` for the first room, or `<north|south|east|west> of <room>` with `align`, `shift`, `until <room>` and `open`. `*` as a size stretches the room as far as `until`.
- `door|window|opening <id> between <room> and <room>, <place>, <w> wide` or `... in <room> <side>, ...`; `<place>` is `centred` or `<m> from <side>`; then `opens into <room>`, `opens in`, `opens out`, `sliding`, `double`, `sill`, `height`.
- `walls outside 0.3 inside 0.1 height 2.6` sets the thicknesses and the height; `floor <id> "<name>" level <n> [elevation <m>] [height <h>]` starts a floor; `display ft-in` records the person's units.
- Columns and grids, plots and streets, car parks, bays and ramps, and the site's things are lines of their own, never walls or rooms. A part rooms text has no words for is written the plan file's way after `raw`: `raw wall {"id": "garden-wall", "start": [-0.15, -3.0], "end": [5.15, -3.0], "thickness": 0.2, "height": 1.0, "kind": "exterior"}`. All of it is in [rooms-first.md](rooms-first.md#the-whole-grammar), and three realistic plans are in [samples/](samples/).
- Rooms are placed in the order written. Rooms that overlap, touch with no wall or leave a gap are refused, each with a code such as `rooms/overlap` and the line that would mend it.

### Is a size inside or outside?

Inside: east-west by north-south, to the inside faces of the walls, which is the floor you walk on and the area Grid gives the room. `centre` after the size measures it to the walls' centre lines and `outside` to their outside faces; `sizes outside` on its own line makes that the default. The footprint round the outside of the walls is the gross external area, which Grid works out (`planAreas`); you never draw it as a room. Each of these bedrooms is 3.4 x 3.0, and only the first is 3.4 x 3.0 inside:

```rooms
room bed1 "Bedroom 1" bedroom 3.4 x 3.0 at 0,0
room bed2 "Bedroom 2" bedroom 3.4 x 3.0 centre east of bed1
room bed3 "Bedroom 3" bedroom 3.4 x 3.0 outside east of bed2
door d1 in bed1 south, centred, 0.8 wide, opens in
door d2 in bed2 south, centred, 0.8 wide, opens in
door d3 in bed3 south, centred, 0.8 wide, opens in
```

### What do I draw for a stair?

A room used as `stair` on every floor the stair joins, in the same place, with an opening or a door from the hall or landing on each floor. `through first` on the room line writes it once and stands it on every floor up to `first`. A lift shaft is a room used as `lift`, a riser or duct a room used as `shaft`. A floor's `level` orders the floors (0 the ground, -1 a basement); it is not a height.

```rooms
floor ground "Ground floor" level 0
room hall  "Hall"  corridor 2.0 x 4.0 at 0,0
room stair "Stair" stair    1.0 x 4.0 east of hall through first
door front in hall south, centred, 0.9 wide, opens in
opening o-stair between hall and stair, 0.3 from south, 1.0 wide

floor first "First floor" level 1
room landing "Landing" corridor 2.0 x 4.0 at 0,0
opening o-landing between landing and stair, 0.3 from south, 1.0 wide
```

### Which word is the use for an office, a toilet or a stair?

The word after a room's name is its use: an office is `office`, a toilet or a WC is `toilet`, a stair `stair`. The room's name keeps the person's own word: `room wc1 "Guest loo" toilet`. A word that is not a use is refused on its line, with the uses Grid takes listed; write `other` if no use fits. The uses, the other words read as each and the words of other languages are in [room-uses.md](room-uses.md). `building office` on its own line says what kind of building the plan is.

### Does a dividing line have a thickness?

No. Where one open space has parts, such as a kitchen open to a living room, the line between them is a dividing line: a virtual wall with no thickness, drawn dashed, so each part is measured and named on its own. Write `open` at the end of the room line, or `wall between dining and kitchen virtual`. Rooms that touch with no wall and no `open` are refused (`rooms/touching`), and so are gaps (`rooms/gap`).

```rooms
room living  "Living"  living  5.0 x 4.5 at 0,0
room kitchen "Kitchen" kitchen 3.0 x 4.5 east of living open
door front in living south, 1.0 from west, 0.9 wide, opens in
```

### What about an L-shaped room?

It is one room. Write it with `polygon` and the corners of its inside faces in order, in metres from the origin; Grid works out its walls. A room cut out of another's corner, such as a wardrobe, is `inside <room> corner <ne|nw|se|sw>`. Never split one room into two to draw an L: two rooms are two rooms in every area, schedule and check.

```rooms
room living "Living room" living polygon 0,0 6,0 6,3 3,3 3,5 0,5
door front in living south, 1.0 from west, 0.9 wide, opens in
```

## Where the plot is

Take the plot's location (a country, or a town) from the brief, or ask the person once when the brief has none; the plot's location wins over where the person is. Use it only to suggest the drawing template (ISO or US), the display units and the list of sheets, and say what you suggested. With no answer, take ISO and metric. The location switches no rule: Grid checks a plan the same way everywhere.

## Check, read back and change

- `checkPlan` after every change: what to look at first, then what each check looked at. A clean check only means these checks found nothing.
- `grid describe --as rooms` (`grid_describe` with `as=rooms`) reads any plan back as rooms text, which writes the same plan again.
- To change a plan: a function of the library for one change (`addRoom`, `addOpening`, `moveRoomSide`, `mergeRooms`), or read the plan back as rooms, change the text and write it again.
- To count columns and parking bays, call `grid takeoff` (`grid_takeoff`); never count them from the plan file.

## Or work with the tools

Grid draws floor plans for any small space (a van, a cabin, a module, a container) as well as whole buildings, and gives a picture and the free-floor numbers in one or two calls: grid_view draws, grid_areas measures, and grid_export and grid_sheet make files, a whole-building 3D model (GLB) among them. Grid's tools read, measure, check, draw and change floor plans kept in plan files inside the project folder. Pass plan: the plan file, as a path inside that folder.

The tools and the commands do the same things as the library: `grid_write_rooms` is `grid write`, `grid_check` is `grid check`, `grid_describe` is `grid describe`, `grid_view` is `grid draw`. `grid help <topic>` (and `grid_help` with `topic`) gives any page below, or one section of it as `page#section`.

## Retelling what Grid says

Every report carries the label General guidance, not your local rules. When you retell what Grid said, start with its label, "General guidance, not your local rules", and keep it. Never give a verdict on the plan, such as that it is allowed, signed off or up to code: say what the checks found and what they did not check, which is general guidance and not the local rules. Give a figure as the figure used here, with its basis (the document, edition and clause, or where it was looked up) and its status, such as found by an AI and not yet checked by a person. The answers that apply no figure from a code (reading the plan, a picture, a count, a comparison) carry the label in their data and do not repeat it in their text: give it once, where you first give a figure or a check, and not at the head of every message.

Room names and ids go into every export (DXF, IFC, OBJ, GLB) and sheet, and travel with the plan file: put a person's name in one only when the person asks, and then say so once. Who sits where belongs in the occupancy file beside the plan (plan.occupancy.json), which no export carries.

## Where to read more

- [from-code.md](from-code.md) and [library.md](library.md): importing Grid in Node, the tool server from Python or Node, and the fixtures and typical rooms.
- [rooms-first.md](rooms-first.md): the whole rooms language: units, kinds of door and window, many of one room, floors copied.
- [recipes.md](recipes.md): start from a task, such as a flat for a listing, a house over three floors or a plot with a building on it.
- [plan-file.md](plan-file.md) and [conventions.md](conventions.md): every part a plan file may hold, its five conventions, and what each drawing check's code means.
- The plan's structure as a JSON Schema (draft-07): the resource `grid://schema/plan` and `plan.schema.json` beside the built command. Grid reads past a field it does not know and names it in a note; `checkPlan` checks what JSON Schema cannot say.
- [tool-server.md](tool-server.md) and [commands.md](commands.md): every tool and every command.
- [git.md](git.md): in a project kept in git, a version is a commit, a design option a branch, combining options a merge, a proposal for the client's review a pull request, an issue a tag, who changed a wall and why is blame, and undoing a change a revert. The person never types git; you run it, and a commit holds the plan and the brief, never what Grid makes from them.

Every report keeps the label "General guidance, not your local rules".
