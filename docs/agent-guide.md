# The guide for agents

Read this before you write your first plan with Grid. It is one page: the order of work, a script, then rooms text, then where to read more. You design the building and compose the set; Grid draws, checks and records it. The script builds the plan, prints the construction set and checks it in one run, and it is the record of what you did. [from-code.md](from-code.md) says how to import Grid and [library.md](library.md) how to place a fixture, a piece of furniture or a typical room by name.

Prefer one Node script to many tool calls: import grid-aec, build with compileRooms and addOpening, check, measure and draw with checkPlan, planAreas and planToSvg.

## The order of work

You design the building and compose the set; Grid draws, checks and records it, and picks no layout for you. Settle the design in the plan before any sheet. For a set in your own layout, draw every drawing with grid_part, place them on your own pages with tables from grid_schedule and figures from grid_areas, make the PDF with grid_compose, look at each page and fix the plan, and run grid_ci composed= until clean before handing over. For a quick set, grid_sheet prints Grid's own.

1. Keep the brief with `grid_write_brief`: what the person asked for, each wish given or assumed.
2. Design it yourself. Grid does not design: no tool picks a layout for you. Choose the rooms, their sizes and neighbours, and say why.
3. Write the rooms text and check it (`checkPlan`, `grid_check`), until the design is settled in the plan.
4. List the sheets, each with its paper and scale. Choose the paper so the drawings fill it at the scale you want: a small building on a large sheet reads empty.
5. Draw every drawing as a part of the plan with `grid_part` and place the parts on your own pages ([below](#your-own-set)).
6. Render each page, look at it and fix the plan, round after round.
7. Make the PDF with `grid_compose` and run `grid ci --composed` (`grid_ci` with `composed`) until it is clean, before you hand anything over.
8. Retell what the checks found and what they did not check ([below](#retelling-what-grid-says)).

For a quick set in Grid's own layout, write the set's words in `<plan>.sheet.json` ([below](#the-sets-words-are-yours)), draw in viewports what Grid does not draw ([below](#your-own-drawings)), print it with `grid_sheet` (`planSheet` in code) and run `grid ci` (`ciPlan` in code). The script below does that.

## Start here: one script

This script builds a small cabin from rooms text, adds a second window, states an indicative site, writes the set's words, prints the construction set and runs the check `grid ci` runs. Save it as `plan.mjs` and run `node plan.mjs` in the project folder:

```js
import { mkdirSync as makeFolder, writeFileSync as save } from 'node:fs'
import { addOpening, ciPlan, compileRooms, planSheet } from 'grid-aec'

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
plot 14 x 20 at -4,-6
street south "Lake Road"
north up
site path approach 4,-6 4,-0.5 width 1.5 "Approach"
site other lake 0,9 10,9 10,14 0,14 "Lake"
`))
const plan = ok(addOpening(written.file, { room: 'living', side: 'north', type: 'window', width: 1.6 })).file

// The set's words are yours: the idea, what you assumed, what is left to decide.
const words = {
  version: '1',
  name: 'Lake cabin',
  idea: ['A small cabin that gives the living room the lake view and keeps the kitchen behind it.'],
  assumed: ['Indicative site, to be replaced by a survey.', 'North is up the drawing.'],
  toDecide: ['The frame, with an engineer.'],
  notes: ['Sizes are to the inside faces of the walls.'],
  sheets: { list: ['cover', 'site', 'plans'] },
}
const set = ok(await planSheet(plan, {}, { files: { 'plan.sheet.json': JSON.stringify(words) } }))
const check = ok(ciPlan(plan))

makeFolder('exports', { recursive: true })
save('plan.json', JSON.stringify(plan, null, 2))
save('plan.sheet.json', JSON.stringify(words, null, 2))
save(set.name, set.bytes)
console.log(`${set.text}\n${check.text}`)
```

It writes `plan.json`, `plan.sheet.json` and the set's PDF in `exports/`, and prints what the sheet call and the check say: the pages of the set, then `ci: pass` or `ci: fail (n)` with each finding. Each function takes a plan as the file holds it and answers `{ ok, ... }`; a change gives back `file`, the plan to pass on. `compileRooms` writes rooms text, `addRoom`, `addOpening`, `mergeRooms`, `splitRoom`, `moveRoomSide` and the other changes change a plan, `checkPlan` and `planAreas` read it, `planSheet` makes the set and `ciPlan` checks it. A script that needs an export runs `exportPlan`, or starts the tool server ([from-code.md](from-code.md#two-ways-in)).

## Your own set

A set in your own layout is made of Grid's drawings: each one a part of the plan (`grid_part`, `drawPart` in code; [drawing-parts.md](drawing-parts.md)), placed on SVG pages you write, made into one PDF with `grid compose` (`grid_compose`) and checked against the plan with `grid ci --composed` ([composed-sets.md](composed-sets.md)). Take schedules from `grid_schedule` and figures from `grid_areas`, never typed again. Write the cover's key figures (the footprint, the areas, the storeys, the heights, the pitch, the counts) from `grid_figures` (`keyFigures` in code), which `grid ci --composed` holds every line that names one to. This script lays out one A3 sheet of the sample house, [samples/house.json](samples/house.json): its two floors at 1:50 side by side, the south elevation under them and a strip down the right side. Put `house.json` in the project folder, save the script as `sheet.mjs`, run `node sheet.mjs`, then compose the pages and check them:

```js
import { mkdirSync as makeFolder, readFileSync as read, writeFileSync as save } from 'node:fs'
import { drawPart } from 'grid-aec'

const planText = read('house.json', 'utf8')
const draw = (request) => {
  const part = drawPart(planText, request)
  if (!part.ok) throw new Error(`${part.error.code}: ${part.error.message}`)
  return part
}
// A part goes on the page as an svg of its own size in the page's millimetres, so it prints at
// its scale; its title, under it, names the scale at the paper.
const place = (part, x, y, title) => {
  const { width, height } = part.anchors.size
  const svg = part.svg.replace(/^<svg[^>]*>/, `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`)
  return `${svg}\n<text x="${x}" y="${y + height + 7}" font-size="3.5">${title}</text>`
}

// A3 landscape, 420 x 297 mm: a 10 mm margin, and a strip 50 mm wide down the right side,
// which leaves 340 x 277 mm to draw on.
const ground = draw({ kind: 'plan', floor: 'ground', scale: 50, layers: { areas: true } })
const first = draw({ kind: 'plan', floor: 'first', scale: 50, layers: { areas: true } })
const south = draw({ kind: 'elevation', side: 's', scale: 100, layers: { levels: 'both' } })
const plan = ground.anchors.size
const page = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 420 297">',
  place(ground, 10, 10, 'Ground floor 1:50 at A3'),
  place(first, 350 - plan.width, 10, 'First floor 1:50 at A3'),
  place(south, 10 + (340 - south.anchors.size.width) / 2, plan.height + 24, 'South elevation 1:100 at A3'),
  '<g fill="none" stroke="#000" stroke-width="0.35"><rect x="360" y="10" width="50" height="277"/><line x1="360" y1="262" x2="410" y2="262"/></g>',
  '<text x="364" y="21" font-size="5">House</text>',
  '<text x="364" y="29" font-size="2.5">Plans and south elevation</text>',
  '<text x="364" y="35" font-size="2.5">Status: for comment</text>',
  '<text x="364" y="279" font-size="6">A-101</text>',
  '</svg>',
].join('\n')
makeFolder('sheets', { recursive: true })
save('sheets/01-plans.svg', page)
```

```sh
grid compose sheets --out exports/set.pdf
grid ci house.json --composed exports/set.pdf
```

The check names each fault with its page and its place in millimetres. The elevation is at 1:100 here because the two plans fill the sheet at 1:50; on the elevations' own sheet it is at 1:50.

The sheets a set holds:

| Sheet | Needed | Usual scale |
|---|---|---|
| Cover | always: the idea, a key drawing, what you assumed, what is left to decide, the areas (`grid_areas`), the drawing list | none, or 1:100 to 1:200 for its drawing |
| Site plan | always; a small building's roof plan on it | 1:100 to 1:500, the plot filling the sheet |
| Roof plan | its own sheet when the site plan cannot show the slopes, ridges and falls | 1:100 to 1:200 |
| Floor plan | one for each floor, loft, mezzanine and basement | 1:50 when the floor fits, else 1:100 |
| Sections | at least one long and one across, and one through each stair and each change of roof or level | as the plans |
| Elevations | every side, and every face of a court or set-back | as the sections |
| Structure | a frame, posts, a span over about 5 m, or timber over one storey | 1:100 |
| Details and build-ups | always: the eaves, the ridge, the wall's base, the main door's threshold | 1:10 or 1:5 |
| Opening types | more than about six types of door and window | 1:20 to 1:50 |
| Schedules | always: doors and windows, finishes; furniture when it is drawn (`grid_schedule`) | none |
| Interior elevations | rooms with fitted work, when asked | 1:20 to 1:50 |

The largest floor each paper holds at a scale, long side across:

| Paper | Drawing area | 1:50 | 1:100 |
|---|---|---|---|
| A3 | about 340 x 270 mm | 14 x 10 m | 28 x 21 m |
| A2 | about 510 x 395 mm | 22 x 17 m | 45 x 33 m |
| A1 | about 750 x 570 mm | 34 x 25 m | 69 x 51 m |

The way to work, in order:

1. Keep the brief (`grid_write_brief`): each wish, given or assumed.
2. Settle the design in the plan before any sheet: footprint, structural grid, floor levels, roof, rooms, stair, openings and build-ups. Fix what `grid_check` finds, in the plan.
3. Draw every drawing as a part of the one plan (`grid_part`). Type no size, level or position twice; what Grid does not draw (a detail, a north point, a scale bar), draw from the parts' anchors.
4. List the sheets before you draw, each with its paper and scale, from the tables above: one paper for the whole set, the smallest on which the plans fit at their scale, and the same strip on every sheet (project, sheet title and number, scale at the paper, date, status).
5. Compose each page, render it to a picture and look at it at full size. Fix what reads wrong (text over lines or text, crowded or empty sheets, drawings too small) and what the drawing shows is wrong in the design: in the plan, never only on the page, then draw the parts again. Expect about six rounds.
6. In the final round, read every figure against the other sheets and the plan: the levels of the floors, eaves and ridge; each opening's place, sill and head in plan, elevation, section and schedule; the stair; the flue; the roof's outline. Rewrite every note the design outgrew.
7. Make the PDF (`grid_compose`) and run `grid_ci` with `composed`; fix what it finds and run it again until it is clean.
8. Hand over one PDF, and say what you assumed and what Grid's checks did not look at.
9. After a change: lock what must not move (`grid_ci` with `lock`), change the plan, draw again the parts `pages/part-stale` names, and rewrite every sentence about what changed. Then check the new set against the one before with `grid_ci` `since_set`, the PDF you handed over: each drawing keeps its page, number and scale, and each changed page carries its new revision.

## The set's words are yours

The words of the set are written by you, in `<plan>.sheet.json` beside the plan (`house.json` reads `house.sheet.json`). Grid writes none in your place: the cover carries what you put here and the plan's name.

- `idea`: a few sentences, in paragraphs, on what the design is for and how it answers the brief.
- `assumed`: a list of short lines, every figure you chose that the person did not give (a size, a height, the north, a site). Written so the person can say yes or no to each: "Assumed, please confirm".
- `toDecide`: a list of short lines, what needs the person or an engineer (the frame, the finishes, the survey). "To be decided".
- `notes`: a list of short lines, what a reader of the set should know (how the sizes are measured, what is left out).
- `sheets.list`: the families to print, in order (`cover`, `site`, `plans`, `elevations`, `sections`, `schedules` and the others in [construction-set.md](construction-set.md#what-is-in-it-and-in-what-order)). A family left out is not printed.

## Your own drawings

What Grid does not draw, you draw: a framing principle with starting sizes for the engineer, a glazing elevation, a detail. On your own pages, draw it from the parts' anchors. In Grid's own set, put it in a viewport of the plan, on the family it belongs to ([construction-set.md](construction-set.md#the-plans-own-drawings-in-viewports)): a frame in metres, a scale, SVG path data and notes. The set prints it under its title and scale, and checks only that it stays in its frame. For example, a glazing elevation of the lake side, printed with the elevations:

```json
"viewports": [
  { "id": "lake-glazing", "title": "Glazing, lake side", "sheet": "elevations", "scale": 50,
    "width": 6.5, "height": 2.8,
    "paths": [{ "d": "M0 0 L6.5 0 L6.5 2.6 L0 2.6 Z M1 0.9 L5.5 0.9 L5.5 2.3 L1 2.3 Z", "weight": "medium" }],
    "notes": [{ "at": [1, 2.5], "text": "Fixed glazing, 4.5 x 1.4 m, assumed" }] }
]
```

## An indicative site

When the brief gives no plot, state an indicative one from the brief and say so. The script does it: a `plot` line, the `street` the building faces, `north`, and the site's things (`site path` for the approach, `site other` for the lake's edge), all in rooms text. A neighbour is a `context` shape in the plan file ([plan-file.md](plan-file.md#part-of-a-larger-building)), set by a tool or in the script; rooms text has no line for it. Every figure of it goes under `assumed` ("indicative site, to be replaced by a survey"), north too unless the person gave it. The site plan prints it as drawn from the brief, never as a survey.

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
- `grid_describe` with `as=rooms` (`describePlan` in code) reads any plan back as rooms text, which writes the same plan again.
- To change a plan: a function of the library for one change (`addRoom`, `addOpening`, `moveRoomSide`, `mergeRooms`), or read the plan back as rooms, change the text and write it again.
- To count columns and parking bays, call `grid takeoff` (`grid_takeoff`); never count them from the plan file.

## Or work with the tools

Grid draws floor plans for any small space (a van, a cabin, a module, a container) as well as whole buildings, and gives a picture and the free-floor numbers in one or two calls: grid_view draws, grid_areas measures, and grid_export and grid_sheet make files, a whole-building 3D model (GLB) among them. Grid's tools read, measure, check, draw and change floor plans kept in plan files inside the project folder. Pass plan: the plan file, as a path inside that folder.

The tools and the library do the same things: `grid_write_rooms` is `compileRooms` and `writeRooms`, `grid_check` is `checkPlan` (and `grid check`), `grid_describe` is `describePlan`, `grid_view` is `drawPlan`. The few commands that stay are in [commands](commands.md). `grid help <topic>` (and `grid_help` with `topic`) gives any page below, or one section of it as `page#section`.

## Retelling what Grid says

When you retell what Grid said, never give a verdict on the plan, such as that it is allowed, signed off or up to code: say what the checks found and what they did not check. The checks are about the drawing (doors, stairs, passages, rooms with no way in), and the figures a firm sets against it are the firm's own, from its firm-standards file.

Room names and ids go into every export (OBJ, GLB) and sheet, and travel with the plan file: put a person's name in one only when the person asks, and then say so once. Who sits where belongs in the occupancy file beside the plan (plan.occupancy.json), which no export carries.

## Where to read more

- [from-code.md](from-code.md) and [library.md](library.md): importing Grid in Node, the tool server from Python or Node, and the fixtures and typical rooms.
- [rooms-first.md](rooms-first.md): the whole rooms language: units, kinds of door and window, many of one room, floors copied.
- [recipes.md](recipes.md): start from a task, such as a flat for a listing, a house over three floors or a plot with a building on it.
- [plan-file.md](plan-file.md) and [conventions.md](conventions.md): every part a plan file may hold, its five conventions, and what each drawing check's code means.
- The plan's structure as a JSON Schema (draft-07): the resource `grid://schema/plan` and `plan.schema.json` beside the built command. Grid reads past a field it does not know and names it in a note; `checkPlan` checks what JSON Schema cannot say.
- [tool-server.md](tool-server.md) and [commands.md](commands.md): every tool and every command.
- [git.md](git.md): in a project kept in git, a version is a commit, a design alternative a branch, combining alternatives a merge, a proposal for the client's review a pull request, an issue a tag, who changed a wall and why is blame, and undoing a change a revert. The person never types git; you run it, and a commit holds the plan and the brief, never what Grid makes from them.
