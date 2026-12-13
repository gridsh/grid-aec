# The construction set

Read this when you want the plan as the set of drawings a builder, a permit office or another
consultant reads: numbered sheets, true to scale, black on white, in one PDF.

- [Making the set](#making-the-set)
- [What is in it, and in what order](#what-is-in-it-and-in-what-order)
- [The cover](#the-cover)
- [How the sections are drawn](#how-the-sections-are-drawn)
- [The site plan](#the-site-plan)
- [Setting out](#setting-out)
- [The roof plan](#the-roof-plan)
- [The title block](#the-title-block)
- [Revisions](#revisions)
- [Sheet numbers after an issue](#sheet-numbers-after-an-issue)
- [Templates: ISO and US](#templates-iso-and-us)
- [The settings, and which wins](#the-settings-and-which-wins)
- [Interior elevations](#interior-elevations)
- [How the drawings fill the sheets](#how-the-drawings-fill-the-sheets)
- [How it looks](#how-it-looks)
- [The same plan gives the same file](#the-same-plan-gives-the-same-file)

## Making the set

`grid sheet plan.json` with no `--layout`, or with `--set construction`, makes the construction set (SHT-66). It writes `exports/<name>-construction.pdf` beside the
plan, or the `.pdf` that `--out` names. The tool server's `grid_sheet` makes it with no `layout`,
or with `set: "construction"`, and answers with each sheet's number and title and a small picture
of each sheet.

The other sheets are still there when you ask for them: `--layout client` (a presentation),
`check`, `access`, `works`, `drawing` (one floor at a scale) and `options`.

## What is in it, and in what order

The set is made of families, each a kind of sheet, in a fixed order. Grid draws these now:

| Family | Sheets | ISO number | US number |
|---|---|---|---|
| Cover and index | the project, the author's design idea, what is assumed and still to decide, the notes, the areas by level and the key figures ([below](#the-cover)), the drawing index (every sheet that follows by its number, title, scale and revision), and the symbols and abbreviations the set uses | A-00 | A-000 |
| Site plan | the plot with each side's length and bearing, the set-backs drawn and dimensioned, the building tied to the boundary, the ways in, the spot levels and the neighbours in grey ([below](#the-site-plan)) | A-01 | A-001 |
| Setting-out | the building's outline on its plot with the origin, the numbered points and each outside wall's distance to the boundary, and the tables of the points and the distances ([below](#setting-out)) | A-01 | A-101 |
| Plans | a plan of each floor, lowest first: its three dimension chains on each side and each room's inside sizes, room names, numbers, areas and floor levels, door and window marks, the wall segments' tags, section and elevation marks, the furniture and fixtures, the walls hatched by their type at 1:50, and north ([below](#the-plans-at-150)) | A-02, A-03 … | A-102, A-103 … |
| Roof plan | every roof from above with its overhangs, ridges, hips and valleys, an arrow down each slope with its pitch, the gutters and downpipes, the eaves dimensions and the walls below dashed ([below](#the-roof-plan)) | on from the plans | A-1xx, after the plans |
| Lighting and sockets | each floor with a light, a switch, a socket or a data point on it, at the plans' scale, with a legend beside the title block: each of those kinds placed on the floor, its symbol, its name and how many | on from the plans | A-1xx, after the plans |
| Elevations | the four sides of the building at one scale, two or more to a sheet in rows on shared ground lines, each titled under it and with no caption sentence ([below](#how-the-drawings-fill-the-sheets)) | on from the plans | A-201 … |
| Sections | the cuts the plans mark: the plan's own `sections`, else those Grid chooses, one along each wing and one along the stair ([below](#the-sections-grid-chooses)), each part cut hatched by what it is made of ([below](#how-the-sections-are-drawn)), with no headroom lines | on | A-301 … |
| Interior elevations | every wall of each kitchen, bathroom, toilet and utility room seen from inside, one view a wall ([below](#interior-elevations)) | only when `sheets.list` names it | A-401 … |
| Wall, floor and roof types | each wall type the walls take, each build-up a wall names as its own, each slab's and each roof's, drawn to scale (1:10, else 1:20; 1" = 1'-0" on the US template): its layers hatched and named with their thicknesses, the total, and for a wall type the hatch the plans draw its walls with and its quantity from the take-off ([below](#types-and-details)) | on | A-501 … |
| Details | the wall base, the eaves, the window head and sill and the threshold, each drawn at 1:10 (else 1:20) from the build-ups' layers where the plan's parts meet ([below](#types-and-details)) | on | A-5xx, after the types |
| Structure | each floor drawn for the engineer: the structural grid with its axes and the chain between them, the walls that carry load hatched, the columns, the beams overhead dashed, the way each slab spans and the foundations dashed, with a note that the sizes and calculations are the engineer's | S-01 … | S-101 … |
| Schedules | the door and window schedule (mark, type, width, height, sill, the rooms either side, the floor) and the room schedule (number, name, use, floor, net area, height, and the totals; with each room's floor, walls, ceiling and skirting finishes when a room of the plan states one), each with a flat column on a plan that lists flats ([below](#what-the-schedules-say)) | on | A-601 … |
| Take-off | every wall segment by its tag: its centre line, height, gross area, the openings off it by their marks and each face's length and net area, then the totals by kind and by wall type ([below](#the-take-off-sheets)) | on | A-6xx, after the schedules |

Every family in the registry, `packages/cli/src/sheet/set/families.ts`, is drawn, but the interior
elevations: with no `sheets.list` the set leaves them out, and the plans carry no mark for them.
Naming `interior-elevations` in the list brings back both. A plan's own
drawings, in viewports, print with the family they name
([below](#the-plans-own-drawings-in-viewports)).
A family with nothing to draw prints no sheet, and a sheet
too full goes on over the next (a long schedule says "continued"). A family a sheet list names
that has nothing to draw for the plan (no structure stated, no lights or sockets placed) is said
in one line of the set's notes, not printed empty.

## The cover

The cover is what the person reads first (SHT-75). Down the left column, under the project's name:

1. **The idea**: `idea` in the words file beside the plan, up to 3 paragraphs, the design idea in
   the author's words.
2. **Assumed, please confirm**: the words file's `assumed` lines, then each wish the brief beside
   the plan marks `assumed` ([the brief](brief.md#what-the-brief-holds)) that none of those lines
   already says, in the brief's own words and figures (`"Bathroom" area assumed 4.5 m²`), once a
   wish and never with what was drawn. A line of the author's says a wish when it names the
   wish's room or subject and every figure it asks for.
3. **To be decided**: the `toDecide` lines, each an item to decide with the person or their
   architect.
4. **Notes**: the `notes` lines, general notes for the set.
5. **Areas by level**, in the right column under the symbols key: each floor's gross internal and net area and the totals, then the **key
   figures**: the gross internal and net area, the storeys and the height to the top of the roof.
   They are the figures `grid_areas` gives and the room schedule prints, in the set's units, never
   worked out again.
6. The drawing index under the words, and the symbols and abbreviations at the right, as above.

A heading whose list is empty is left out. The author's words are printed as written; what does
not fit goes on over the next cover page, under the same heading with "(continued)", and nothing
is cut. The index starts under them, or on the next cover page when too little is left.

```json
{
  "version": "1",
  "idea": ["A narrow house that turns its back to the lane and opens to the garden."],
  "assumed": ["Ceilings 2.50 m high on both floors"],
  "toDecide": ["Whether the study needs a door to the landing"],
  "notes": ["All sizes in metres; confirm every size on site."]
}
```

A set made with none of `idea`, `assumed` and `toDecide` (and no assumed wish in the brief) says
so in one line of its notes (`grid sheet` writes it on standard error, `grid_sheet` in its
`note`), naming the three fields. It is not a refusal and not a code: the set is made as asked.

## Structure and services

The structure sheet is drawn only when the plan states some structure: a wall with
`loadBearing`, a column, a structural grid, or a beam, slab span or foundation in `structure`
([the plan file](plan-file.md#structure-drawn-for-the-engineer)). It draws each floor without its
furniture and fittings, the rooms named without their areas, dimensioned overall and along the
grid. Beside the title block a note says what is drawn and that the sizes and calculations are
the engineer's. Nothing on it is sized or worked out: no member size, load or reinforcement is
written, and no code is named. The plans draw the same structure, so a load-bearing wall is
hatched on the plan of its floor too.

The lighting and sockets sheet is drawn only for a floor with a ceiling light, a pendant light, a
wall light, a switch, a socket or a data point on it, placed as items
([the plan file](plan-file.md#fixtures)). Every item of the floor is drawn where the plan places
it; the legend beside the title block lists only the kinds placed, each counted as the drawing
draws them. The sheet gives positions only: no circuit, rating or size, and a note says those are
the electrical designer's.

A firm can choose which families print and in what order with `list` in its standards file, and
a plan with `list` in its words file (see [below](#the-settings-and-which-wins)).

## Types and details

The types sheet is drawn when a wall takes a wall type, or a wall, a slab or a roof names a
build-up ([the plan file](plan-file.md#build-ups-layer-by-layer)). A wall type with a build-up is
drawn from the build-up's layers; one without is drawn as one layer of its material and
thickness. A wall's strip is drawn from its outside face in, its width the wall's thickness at
the sheet's scale: a 12.5 + 90 + 12.5 mm wall, 115 mm, is a strip 11.5 mm wide at 1:10. A slab's
and a roof's are stacked from the top down. Each layer is hatched as a section hatches it and
named with its thickness. A layer of no thickness (a membrane, or one thinner than the tenth of
a millimetre a set writes) is a heavy line, labelled by its material alone (`Vapour barrier`),
on a type as on a detail. A set prints no layer of 0 mm. Where two straight leaders would cross, every leader of the
column runs level from its layer to the drawing's edge first, so none crosses another. Under each type: its total, the
wall types a build-up is the build-up of, the floors whose slab or roof takes it, and for walls
the take-off's quantity (how many walls, their length, and their face on one side less the
openings, each wall's length times its height). Beside each wall type a swatch shows the hatch
the plans draw its walls with at 1:50 and larger, named by its material: the same function draws
both, so the legend and the plan cannot disagree. Both sheets, and a page of viewports at one
scale, carry a scale bar at the foot of the drawing.

The details sheet is drawn for each place the plan's parts meet where both sides state their
layers: an outside wall with a build-up on the lowest floor's slab (the wall base), under a
floor's roof (the eaves, at the roof's pitch and with its overhang), above and below a window
(the head and the sill, the frame stood where the window's set puts it, else in the middle of
the wall), and at an outside door (the threshold). Each is drawn once for each build-up that
meets another, with the number of walls it is found at. A note beside the title block says the
fixings, flashings, falls and sizes are the builder's and the engineer's: no product, size or
code is named.

On a metric plan (display in metres, centimetres, shaku or ken) the types and details sheets
write each layer's thickness and each detail's figures in millimetres, as build-ups are drawn,
and say so once in a line under their note: `Thicknesses and dimensions in mm`. Areas
stay the plan's, and a wall type's quantity gives its walls and face, its length left to the
take-off. A plan in feet and inches keeps inches on
both sheets, and a plan in millimetres needs no line. `grid ci` holds such a sheet to the unit it
states, and every other sheet to the plan's ([the checks](ci.md#the-sheets)).

## The plan's own drawings, in viewports

A plan may carry drawings of its own (C51), each a viewport in `viewports`: a frame `width` by
`height` in metres, a `scale`, a `title`, and `paths` (SVG path data in metres, y up, the frame's
lower left at 0,0, each with a pen `weight`: `cut`, `medium`, `fine` or `finest`, and `dashed` if
you say) and `notes` (text at a point). The set prints each with the family its `sheet` names
(`details` when it names none, or one the set does not have), after that family's own sheets, as
many as fit to a page, each under its title and its scale: a 100 mm line at 1:5 prints 20 mm
long. A line that runs past the frame is cut at its edge, and a note that starts outside it is
left off; `grid sheet` and `grid_sheet` say how many of each. A viewport too large for the paper
at its scale prints at the next usual scale that fits (1:100 on A3 for a 40 by 30 m frame does not
fit; 1:200 does), and the set's notes say which scale and why; only one that fits at none is left
out, and the notes say so. Grid checks only that the drawing
stays in its frame: what it draws is the plan's own.

```json
"viewports": [
  { "id": "gutter", "title": "Gutter at the eaves", "sheet": "details", "scale": 5,
    "width": 0.3, "height": 0.2,
    "paths": [{ "d": "M0.02 0.15 L0.02 0.05 A0.06 0.06 0 0 0 0.14 0.05 L0.14 0.15", "weight": "cut" }],
    "notes": [{ "at": [0.16, 0.16], "text": "Half-round gutter" }] }
]
```

## The sections Grid chooses

The sections are cut where the plan's `sections` say (C49, [the plan file](plan-file.md#section-cuts)),
in that order. A plan that states none gets Grid's own, lettered A, B, C in this order:

- one along each wing of the lowest floor, through the wing's largest room. A wing is a rectangle
  of the floor's outline, at least 2 m wide: the largest first, then each next largest that adds
  a fifth of the outline no wing covers yet, up to four. An L-shaped house has two wings, a
  plain rectangle one, and an outline whose sides do not run on the plan's axes is taken as one;
- one across the building through its largest room, when every cut so far runs one way, so a
  plain rectangle gets A along its longer side and B across it;
- one along the stair's longest flight, or along the longer side of a room used as stair, when
  the plan has one.

Each runs from a metre outside the building to a metre outside it on the other side, looking to
its left, and is moved off any wall that runs along it, so it never cuts along a wall. Two on one
line within half a metre are one, and one that misses the building is left out. Grid gives the
cuts it chose as the plan's `sections` hold them, to copy into the plan and move; once there,
they are the plan's own.

## How the sections are drawn

A section is drawn as a drafter draws one, never in a flat tone. Where the line cuts a wall, a
slab, a roof, a stair or a footing, the cut's outline is the heaviest of the set's four pens
(0.7 mm at 1:50, 0.5 mm at 1:100, 0.35 mm at 1:200), and inside it each part is white paper,
hatched:

- **At 1:50 and larger** (any scale drawn with the 1:50 pens, up to 1:70), each part in its
  layers. A wall, slab or roof that names a build-up ([the plan file](plan-file.md#build-ups-layer-by-layer))
  is drawn layer by layer, in the build-up's order (a wall's from its outside face in, a slab's
  and a roof's from the top down), each layer as thick as its share of the part. Each layer is
  hatched as the types sheet hatches it, by the same function: by its material, insulation in
  its close diagonal (1 mm apart), a cavity left open, a membrane a line. A 102 mm brick, 50 mm
  cavity, 100 mm insulation, 100 mm block and 13 mm plaster wall is five strips, 2.04, 1.0, 2.0,
  2.0 and 0.26 mm wide on paper at 1:50. A part with no build-up is drawn in Grid's typical
  layers, its solid parts hatched by what the part is made of (below), or as one piece when it has
  none (an inside wall).
- **At 1:100 and smaller**, each part as one piece, its layers merged as drafting merges them:
  outlined, and hatched by what it is made of. The same 365 mm wall is one strip 3.65 mm wide at
  1:100.

What a part is made of is read from the material its wall type or build-up names, in the person's
own words (its chief material: [the plan file](plan-file.md#build-ups-layer-by-layer)): brick,
block, stone or render is masonry, hatched diagonally; concrete is concrete, crossed; timber,
board or cladding is timber, diagonally at twice the spacing. A part whose material says none of
these is read from what it is: a partition is timber, any other wall masonry; a slab, a stair, a
ramp, a column, a beam and a footing concrete; a flat roof concrete and a sloped roof timber.

A hatch stops short of a room's name that runs over it, as a drafter leaves it clear. A glazed
wall or a rooflight is cut as glass: two thin lines along its faces, nothing filled.
What lies beyond the cut stays in the thinner pens and white, and a slab or roof the plan does not
state is drawn as the others are. The same rules draw the client sheet's sections.

## The site plan

The site plan is drawn when the plan states a plot (`site.boundary`, its things) or neighbours
round it (`context`). It holds:

- the boundary, chain-dotted, with each side's length and bearing written inside it along the
  side: `20.00 m, 90°00′`. The bearing is the way the side runs from its corner to the next, in
  degrees and minutes clockwise from north, by the north the plan states; a plan that states none
  is read with north up the sheet, and a note says so;
- the set-back lines the plan asks for (`site.setbacks`), with the person's figure along each and
  a dimension from its edge;
- the building's footprint, outlined, with its storeys and height, tied to the boundary by the
  setting-out's distances ([below](#the-distances-to-the-boundary)): each outside wall's outside
  face to the boundary line it faces, square to it;
- an arrow at each way in: each gate of the site, and the front door when the plan names one
  (`front`);
- the spot levels the plan gives the ground (`site.spotLevels`), each a cross with its level and
  its name;
- the street edges named, the site's things (fences, paths, paving, trees) as the plans draw
  them, and the neighbours in grey;
- under the drawing: its title, its scale, the notes, a scale bar and the north arrow.

The scale is 1:100, else 1:200, 1:250 or 1:500, the largest at which the set's paper holds the
site (on the US template 1" = 10', 20', 30' or 40'). A site too large for those is drawn at the next usual
scale that holds it, and a note says so. Nothing on it is worked out for it alone: the lengths and
bearings are the boundary's, the ties the setting-out's.

In the code, `sitePlanSheet(plan)` in `packages/floorplan/src/geometry/sitePlan.ts` gives the
sides, the ties, the ways in and the levels; `siteFamily` in `packages/cli/src/sheet/set/site.ts`
lays out the sheet.

## Setting out

The setting-out sheet is what a builder pegs the building out from: the building's outline on its
plot, the origin the coordinates are measured from, every numbered point with its E and N, and
each outside wall's distance to the boundary. The plans tag every wall segment, and the sheet
names its points by those tags.

Everything here is worked out from the plan each time it is asked for. None of it is stored in
the plan file, and none of it is a figure from a code: it is the plan's own geometry, given in
the form a builder sets out from.

### Wall tags

Every wall is cut into segments where another wall meets it or crosses it, and each segment gets
a tag: `W01`, `W02`, and with a letter, `W01a`, `W01b`, when the wall is cut.

- A wall is cut where another wall's end reaches it away from its own ends (a T), or where two
  walls cross (an X). Two walls that meet end to end, at a corner, cut neither.
- The outside walls come first, numbered clockwise round the building from its north-west
  corner, as the plan's north reads it (the top of the drawing when the plan states none). A
  building in several pieces is numbered piece by piece, from the north-west one.
- The other walls follow in the order the plan file lists them, so a wall added to the plan
  takes the next number and leaves every other tag as it was.
- A wall's segments are lettered along it: clockwise round the building on an outside wall, from
  its north-west end on any other.
- Each floor is numbered in its own block: the ground floor from `W01`, the next from `W101`, the
  next from `W201`. A floor of a hundred walls or more makes the blocks a thousand wide (`W001`,
  `W1001`).
- The tags begin with the first of `W`, `WT`, `WL`, `WS` and `WA` that no door, window or opening
  mark and no type id of the plan begins with, so a wall tag never reads as a mark. A plan whose
  windows are marked `W1`, `W2` tags its walls `WT01`, `WT02`; a plan whose openings are marked
  `D1` and `G1` keeps `W01`. When every one is taken the last, `WA`, is used.
- A plan of works tags each wall once, for every phase. A wall that stays keeps its tag, and its
  segments as they are once the works are done, on the existing plan, the demolition plan and the
  new plan alike; a new wall's tag is on the new plan only. A wall to be demolished gets a tag of
  its own, `X01`, `X02` (or the first of `X`, `XW`, `XT` and `XR` no mark begins with), numbered
  per floor in the same blocks, in the order the plan lists them, and lettered where the walls
  standing before the works cut it. A wall that a demolition leaves in pieces keeps its number, and
  each piece kept keeps its letter.
- Dividing lines (virtual walls) and railings have no tag.

A tag stays as long as its wall and the walls meeting it stay: moving a door, resizing a window
or renaming a room changes no tag. A wall that comes to meet another cuts it, so that wall's
tag gains letters (`W03` becomes `W03a` and `W03b`), and every other tag stays. A first window
marked `W1` moves every tag to `WT`: the letters change, the numbers stay. Grid's own ids never
show on a drawing. `grid ci` checks that no tag stands for two parts across the set and that no
wall tag begins with a mark's letters ([`sheet/tag-reused` and `sheet/tag-stem-clash`](ci.md)).

The floor plans drawn in the technical look, the drawing to build from (`grid_view`, the app's
technical view, and the plans of `grid sheet`), print each segment's tag in a small box by its
middle: outside the wall on an outside wall, beside it on any other. A box is never drawn over a
wall, a dimension line or its figure, a room's label, a door's swing, a door's or window's mark
or another tag: it slides along its segment, then steps further out, until it is clear. An
outside wall's tag with no clear place outside, between a window's dimension lines say, stands
inside the wall. A tag along a wall that runs up the
sheet is turned a quarter to read from the right, as the dimensions' figures are. Another look
shows the tags when its picture is asked for them (`show: { wallTags: true }`); the technical
look leaves them off when asked (`show: { wallTags: false }`).

### The origin and the axes

Coordinates are given as E and N, in metres, along the drawing's own axes: N up the sheet, E to
its right. They are not turned to the plan's true north: the plan's north arrow shows where that
is.

The origin is a corner of the plot's boundary (`site.boundary`): the one asked for by its number
(corner 1 is the boundary's first point), else the one furthest down and to the left of the
drawing, which the sheet names by the way it lies from the plot's middle ("corner 1 of the
boundary, its south-west corner"). A plan that states no boundary, or one that cannot be
measured, is set out from the building's own south-west outside corner, and the sheet says so.

The floor set out is the one on the ground.

### The points

The points are numbered from 1:

1. Every outside corner of the building: the corners of the outer edge of the floor's outline,
   clockwise from the north-west one, as the outside walls are tagged.
2. Then, tag by tag, each segment's two ends on its centre line, and on an outside wall its two
   ends on its outside face, where the face's corners are cut by the walls it meets.

A point that two things share is one point, listed with each thing it is: an outside corner is
also the end of two outside faces, and where an inside wall meets an outside one the centre lines
of three segments end at one point.

### The distances to the boundary

Each outside wall is measured from its outside face to the boundary line it faces: the edge its
outward side meets, from the middle of its face. The distance is the least of the face's points,
taken square to that line, which is what a tape held square off the boundary reads. A face
square to its line is measured from its middle. A face standing past the line has a negative
distance.

Coordinates are given to the millimetre (to an eighth of an inch on a plan in feet and inches),
the distances to the boundary as the plan's dimensions are. Two points closer than a tenth of a
millimetre are one point.

### The sheet

The sheet holds:

- a plan of the building's outline on its plot: the boundary chain-dotted, the outline in a heavy
  line, the walls' centre lines dash-dotted, the origin as a crossed circle with its E and N
  arrows, every numbered point (a filled dot on the outline, an open one on a centre line alone),
  and each outside wall's distance to the boundary as a line square to it, ticked at both ends,
  with its figure;
- a table of the points: number, E, N and what each is, by the tags of the segments it ends;
- a table of the outside walls' distances to the boundary;
- notes under the plan on where the origin is and what the points are.

The scale is 1:100, else 1:200, whichever fits the set's paper. A plot too large for either is
drawn at the next common scale that fits, and the notes say so. A table longer than the sheet
goes on over further sheets of the same family.

In the code, `settingOutSheets(loaded, request, options)` in
`packages/cli/src/sheet/set/settingOut.ts` gives the sheet's pages in the form of the drawing
sheets (`packages/cli/src/sheet/drawingSheet.ts`), and `settingOutFamily` is its family in the
set. On its own, outside the set, it takes the paper asked for, else the smallest of A3 to A0 the
plot fits, turned the way the plot fits best, under the drawing sheets' own title block.

### From code

The library (`import { wallTags, settingOut, wallTakeoff } from 'grid-aec'`, [Using Grid from code](from-code.md))
gives them as data:

- `wallTags(plan)`: `{ ok: true, tags }`, each tag with its wall's id (for the code that reads
  it; it never prints), its floor, its stretch of the wall (`from`, `to`, `length`), its centre
  line's ends and middle, and on an outside wall its outward side and its outside face's ends.
- `settingOut(plan, { floor, corner })`: `{ ok: true, settingOut }`, with the frame (its origin,
  the corner it is, whether it is the plot's), the boundary, the outline, every point with its E
  and N and what it is, and each outside wall's distance to the boundary with the points it is
  measured between.
- `wallTakeoff(plan, { floor })`: `{ ok: true, takeoff }`, every wall segment by its tag with its
  lengths, areas and openings, and the totals by kind and type ([wall by wall](areas.md#wall-by-wall)).

In the core the same are `wallTags`, `wallTagsOn(plan, floor)` and `settingOut` in
`packages/floorplan/src/geometry/wallTags.ts` and `settingOut.ts`.

## The roof plan

The roof plan is drawn when a floor of the plan states its roof (`roof`, [the plan
file](plan-file.md#sloped-roofs-and-ceilings)). A plan whose floors state none has no roof plan: the flat roof Grid
lays on walls with nothing above them is no roof the person drew. It holds every roof seen from
above, lowest first:

- the roof's outline with its overhang, its ridges heaviest, its hips and valleys lighter, a
  valley dashed, its eaves and verges, and its rooflights;
- on each sloped plane an arrow down its fall with its pitch: `30°`;
- the gutters and downpipes the roof's drainage states ([below](#roof-drainage));
- the eaves dimensions along the south and the west: the chain from the roof's edge to the walls'
  outside face, across the walls and on to the other edge, and beyond it the overall length. On a
  10.00 × 8.00 m house with a 0.60 m overhang they read 0.60, 10.00, 0.60 and 11.20 m, and 0.60,
  8.00, 0.60 and 9.20 m;
- the outside faces of the walls below, dashed;
- under the drawing: its title, its scale, the notes, a scale bar and the north arrow.

It is drawn at the plans' scale, else the next usual one the set's paper holds it at.

### Roof drainage

A floor's roof may state its drainage (C50):

```json
"roof": {
  "shape": "gable", "pitch": 35, "eaves": 2.7, "overhang": 0.3,
  "drainage": { "gutters": ["north", "south"], "downpipes": [[-0.1, -0.2], [10.1, -0.2]] }
}
```

`gutters` names the sides of the drawing (north up the drawing, as the plan's coordinates run)
whose eaves carry a gutter: a gutter runs along every eaves line of the roof that faces that side,
drawn as a narrow band outside it. A side with no eaves (a gable's end) carries none, and the
sheet says so. `downpipes` are points of the plan, each drawn as a circle where it is stated.
Both are optional, and a roof that states neither has no drainage drawn. They are drawn on the
roof plan only: no area, check or export reads them, and nothing is sized from them.

In the code, `roofPlan(plan)` gives the gutters, the downpipes and the walls below with the roof's
lines, and `roofDimensions` the eaves dimensions, in
`packages/floorplan/src/geometry/roofPlan.ts`; `roofFamily` in `packages/cli/src/sheet/set/roof.ts`
lays out the sheet.

## The title block

Every sheet has the same title block in its bottom-right corner: the project (the name, then the
site's name and address), the client and architect when the words file gives them, the sheet's
title, its scale (or NTS for a sheet not to scale), the date, the revision, the status, who drew
it and who checked it, and the sheet number, largest. The status is the one the settings give
(`For permit`, `For construction`), and `Draft` when none is given. A plan sheet also has a
north arrow when the plan states its north, and a scale bar.

## Revisions

A plan with issues carries them on every sheet (SHT-74). An issue is a git tag on a commit that
holds the plan, named as you name it (`rev-A`, `permit`), annotated or lightweight. Grid reads
the tags itself, from the project folder's own `.git`, and runs no `git`. The tags on the commits
along `HEAD`'s first parents are lettered A, B, C in the order of history; a tag on a commit
without the plan file is no issue. With no repository, or no tag, the plan's start markers
([versions by name](git.md#versions-by-name)) are the issues, lettered the same way, oldest first.

- **The revision table**, at the top of every sheet's title block: each issue's letter, its day
  (the day it was tagged where it was tagged; a lightweight tag's commit's day), its description
  (an annotated tag's message, else the commit's first line; a marker's note, else its name) and
  who issued it (the tagger, else the commit's author; a marker's `--who`).
- **The sheet's letter**, in the title block's revision and in the cover's index: the latest
  issue whose changes reached what that sheet draws. A sheet unchanged since A stays at A; the
  cover takes the latest letter of the sheets it lists.
- **Clouds** round what changed since the issue compared with, on every plan, elevation and
  section, each with its letter in a triangle at its top right corner. A schedule marks its
  changed rows with the letter, in a first column, `Rev.`.

What changed is read from what each drawing draws, not from the parts' ids: walls by their axes
and thickness, openings, fixtures, columns and stairs on a plan; faces and openings on an
elevation; the parts cut and the faces beyond on a section, along the same section lines for both
versions. A wall cut in two where another meets it is one run, so moving the wall that meets it
clouds that wall and not the run. Widening a bedroom by moving the wall between it and the
bathroom 0.30 m clouds that wall and its door on the ground floor plan, marks both rooms' rows
in the room schedule, and leaves the first floor plan at its letter with no cloud.

The plan drawn is the issue it is the plan of (the first of several tags that hold the same
plan). The clouds compare it with the last issue whose plan differs from it, and carry the
drawn issue's letter. A plan changed since its last issue, committed or not, is drawn with clouds
against that issue lettered with the next letter (C after A and B), and the table lists the
issues only. `grid sheet plan.json --since rev-A` (or `--since A`) compares with the issue named
instead; a name that is no issue is refused, naming the issues there are.

The same repository and the same date give the same bytes. In code, `revisionChanges(earlier,
later)` in the library gives what changed, drawing by drawing, as boxes in each drawing's own
metres and the schedules' row marks.

## Sheet numbers after an issue

Once a set is issued its sheet numbers hold (SHT-100), so anything outside the set that names a
sheet (a comment, an email, a submission) still points at the right drawing. With no issue yet,
the sheets are numbered in turn, as [the templates](#templates-iso-and-us) say.

- **A drawing stays on its number.** Grid makes the set of the last issue again, in memory, from
  the plan at that issue and the issues before it, and each sheet now takes the number of the
  sheet that held its drawings then. A drawing is known by what it is (a floor's plan, a side's
  elevation, a section's letter, a detail, a viewport), a sheet with no drawing (the cover, a
  schedule) by its family and title. Nothing is written beside the plan for this.
- **It keeps its paper** (SHT-101): the set is printed on the paper the issue was, unless a
  paper is stated now.
- **It keeps its scale.** The plans, the elevations, the sections and the interior elevations
  are printed at the scale they had at the issue, unless the plan's sheets, the words file or the
  firm's settings state one: then that scale is used, as with no issue. A drawing that no longer
  fits its sheet at its scale keeps both, and the drawings that do not fit go on an inserted
  sheet after it; a floor too large goes on over pages at the same scale. Only a drawing too large
  for a sheet of its own at its scale falls to the next usual scale, and the set's notes say so.
- **What is new takes an inserted number** after the sheet before it in its series: `A-301a`,
  then `A-301b` on the US template, `A-05a` on the ISO one, where every A sheet is one series. A
  family the issue had no sheet of, on the US template, is counted from its series' first number
  (`A-401`). A new drawing goes on a sheet of its own; it never joins a sheet it was not on.
- **A sheet whose drawings all went is withdrawn.** Its number is kept unused, and the cover's
  drawing index still lists it, with its title, `Withdrawn` for its scale and the letter of the
  revision it went at. The set's notes name the withdrawn sheets.

An issue is a git tag or, with none, a start marker ([Revisions](#revisions)). For a tag, the set
of the issue is made with the words file the tagged commit holds, so a sheet list changed since
(the interior elevations dropped from it) withdraws their sheets. A start marker keeps the plan
alone: its set is made with the words file as it is now.

The house of [the sample](samples/house.rooms) on A4, issued with sections A and B on `A-05` at
1:200:

| The change | The sections | The other sheets |
|---|---|---|
| a window moved | `A-05`, A and B at 1:200 | every number, title and scale kept |
| section C added | `A-05` A and B, `A-05a` C, all at 1:200 | every number kept |
| the house 1.2 m longer | `A-05` A, `A-05a` B, both at 1:200 | every number kept |
| the house 1.2 m longer, `--renumber` | `A-05`, A and B at 1:250 | numbered in turn |

`grid sheet plan.json --renumber` lays the set out afresh, as with no issue, for a person who
wants a clean set before the next issue; a note under the cover's notes says so, naming the issue
the numbers no longer follow. `grid issue` issues the set with its numbers held. `grid ci --since`
compares Grid's own set with the set of the version named ([After a change](ci.md#after-a-change)):
after an issue, a sheet split or added that leaves every number before it as it was finds no
`sheet/renumbered`.

## The client's changes

`grid diff rev-A rev-B --client` writes `exports/changes.pdf`: the changes between two issues in
plain words, for the client ([the command](commands.md#the-clients-changes---client-cmd-148)). It
is made of the set's own parts: the title block with the revision table, the plan pages of the
floors that changed, and the clouds of the revisions on them, each with its letter, the letter of
the issue the changes end at. Beside each cloud a numbered ring marks the part each change in the
list is about. Black on white, units as the plan shows them, the same bytes for the same
repository.

## Templates: ISO and US

| | ISO (`iso`, the default) | US (`us`) |
|---|---|---|
| Paper | A3, A2 or A1 landscape, chosen with the scale ([how](#how-the-drawings-fill-the-sheets)); any A size stated | ANSI B, C or D landscape, chosen the same way; ANSI A to E, ARCH A to E, Letter, Tabloid stated |
| Numbers | A-01, A-02 … by discipline | A-101 by discipline, series and sheet |
| Lengths | metres (`3.81 m`) | feet and inches (`12'-6"`) |
| Areas | square metres | square feet |
| Scales | 1:50, 1:100, 1:200 … | 1/4" = 1'-0", 1/8" = 1'-0" … |

A plan that states its own units (`display`) keeps them under either template.

## The settings, and which wins

The plan file may keep the set's settings in `sheets` (C47, [the plan file](plan-file.md#the-construction-sets-settings)):

```json
"sheets": {
  "template": "us",
  "paper": "ARCH D",
  "scales": { "plan": 48, "elevation": 96, "section": 48 },
  "north": true,
  "dimensions": { "overall": true, "rooms": true },
  "schedules": ["doors-windows", "rooms"],
  "status": "For permit",
  "drawnBy": "AB",
  "checkedBy": "CD"
}
```

Each field is taken from the first of these that states it:

1. the plan's own `sheets`;
2. `sheets` in the words file beside the plan, `<plan>.sheet.json`, which still reads, and which
   may also give `list`, the families this plan's set prints, in its order;
3. `sheets` in the firm's `firm-standards.json` ([a firm's own standards](firm-standards.md#the-firms-construction-set)), which may also give `list`, the families in the firm's order, and `language`;
4. the template's own.

A paper Grid does not print on is refused, naming the papers it does.

The list (SHT-75) is the words file's when it gives one, else the firm's, else every family Grid
draws in its order, but the interior elevations (SHT-87). It names families as the firm's list does (`cover`, `site`, `setting-out`,
`plans`, `roof`, `services`, `elevations`, `sections`, `interior-elevations`, `wall-types`,
`details`, `structure`, `schedules`, `take-off`), each once, and the set prints those and no other,
in the list's order. The cover and its index are always printed, first, even when a list leaves
them out. The plan file keeps no list: it is the words file's.

```json
{ "version": "1", "sheets": { "list": ["cover", "plans", "sections"] } }
```

## The composed set `grid ci` checks

When the set that ships is one you composed with `grid compose`, name it in the plan's words file,
`<plan>.sheet.json`, with `composed`: the PDF, relative to the project folder, with its
`<set>.parts.json` beside it.

```json
{ "version": "1", "composed": "exports/set.pdf" }
```

`grid ci` and `grid_ci` then check that set's pages against the plan (`pages/*`) and not Grid's own
construction set, as `grid ci --composed exports/set.pdf` does; the call's own `composed` wins over
the file's, and `--sheets own` or `--sheets both` say otherwise
([which set is checked](ci.md#which-set-is-checked)). The key names the PDF only: Grid's own set
(`grid sheet`) is drawn the same with it or without, byte for byte. It must end in `.pdf`.

## Interior elevations

Every room whose `use` is `kitchen`, `bathroom` (a shower room is one), `toilet` or `utility` gets
a view of each of its walls, seen square on from inside: one view a line of solid wall, from
north round clockwise, so a rectangular room has four. A side open to the next room (a virtual
wall, or none) is not drawn. Each view shows:

- the wall's outline as it stands under the room's real ceiling: over each point along the wall,
  the lowest of the room's own `height` (or the sloping ceiling it states), the underside of the
  roof over that point (as the sections cut it, dormers included) and the top of the wall. An
  eaves wall is drawn to the roof at its inside face, a gable along the roof's slopes up to its
  apex, a wall under a mono-pitch roof slopes, and a room under a flat ceiling or a ceiling below
  the roof is a rectangle, its storey's height high when it states none. Under a sloped roof a
  room that states no height is as high as the roof lets it be. A partition that stops short of
  the roof is drawn to its own top. What stands against the wall, its openings and its bands are
  cut to the outline;
- a glazed wall (a wall type that is `glazed`) as glass over all of its outline, in the window
  tone, with its mullions and transoms at its type's spacing (Grid's own when it states none, as
  the facades draw them), and no finish or band on it;
- each door, window and opening in the wall, at its sill and head;
- the fixtures and fitted items standing against the wall (a bath, a basin, a kitchen run, a wall
  unit), at their heights and sizes;
- the room's wall finish and its bands named (C24's `finishes`, [the plan file](plan-file.md#named-wall-door-and-window-types-and-finishes)); a room that states no wall
  finish has none written;
- the dimension chains up the wall's low end, its left when both ends stand as high (floor, sills,
  heads, bands, ceiling there), and under it (corners and openings); where the outline rises
  higher, one more from the floor to its highest point, beside that point. A gable 3.00 m wide
  inside under a 45° roof that meets its eaves walls at 2.40 m reads 2400 at its ends and 3900 at
  its apex. The levels of the floor and the ceiling (its highest point) stand on the right.

Each view is titled with its number, its room and the way the wall looks out of the room:
`3. Bathroom, south wall`. The plans carry the same numbers: in each room drawn, a small disc
with an arrow at each wall drawn and that view's number beside it; the cover's key explains the
mark. The mark is one size on the paper at every scale, about 11 mm across with its numbers
2.5 mm high. It stands in the room at the spot nearest the one under the room's name where it
is clear of the room's words, the tags, the door swings, the dimension lines and the walls. A room too small at
the plan's scale to hold it clear (a 2.00 × 1.50 m toilet at 1:200 is 10 × 7.5 mm on the paper)
keeps it inside, where it covers least.

The views are drawn at the largest of 1:20, 1:25 and 1:50 (on the US template 1/2", 3/8" and
1/4" to the foot) at which every room's views fit one sheet, and rooms share a sheet while they
fit. On A3 a 2.40 × 1.80 m bathroom's four walls fit at 1:50; on A1 at 1:20. A room too large for
a sheet at 1:50 gets a sheet a view. A set with no `list`, or a `list` that leaves out `interior-elevations`, leaves
out both the sheets and the marks on the plans.

## The plans at 1:50

SHT-68: a plan drawn at 1:50 is a working plan, as full as the one an architect builds from:

- three dimension chains outside each side: the openings nearest the wall, then the walls and
  the corners, then the overall. Each chain closes: its pieces add up to its overall, and the
  overall is the building's outside face to face. The sample house's are 8.30 m across and
  8.70 m deep;
- each room's inside sizes across it;
- each room's name 3.5 mm high, its number in its tag above the name and its area under it, and
  under those its finished floor level from the ground floor's: `±0.000`, and on the sample
  house's first floor `+2.850`;
- each door and window by its mark, as the schedule lists it, and each wall segment by its tag
  ([wall tags](#wall-tags));
- the section marks where the sections cut, each line broken where it would run through a room's
  name, an area, a tag or a figure (the lines' two ends, arrows and letters stay where they are),
  and an elevation mark outside each side of the building, a disc with an arrow pointing at the
  side and the side's letter;
- the furniture and the fixtures the plan places, the furniture with the finest pen;
- the walls hatched by the material of their type, as the key beside the plan lists them.

The plans at 1:100 and 1:200 carry the same, the hatching left out. How the set chooses their
scale and lays them on the sheet is [below](#how-the-drawings-fill-the-sheets).

Every view on a sheet has its scale written under its title and a scale bar beside it: the
plans, the lighting and sockets, the site plan, the roof plan, the setting-out and the structure
beside their north or title, each elevation, section and interior view beside its own scale under
its title.

## How the drawings fill the sheets

SHT-88: the set lays out its plans and its elevations and sections the way a person composing a
set would: the scale first, then the turn, then the paper filled.

- **Paper and scale together.** With no paper stated, the set chooses its paper with its scale
  (SHT-101). The scale comes first: 1:50 for the floor plans, the elevations and the sections (on
  the US template 1/4" = 1'-0"), as a working set draws them. The paper is the smallest of A3, A2
  and A1 (on the US template ANSI B, C and D) on which the largest of those drawings fits at
  1:50: every floor whole in the plans' one frame, upright or turned, and each elevation and
  section alone on a sheet with its title. Only when A1 does not hold them at 1:50 does the scale
  fall to 1:100, on the smallest of the three that holds them at 1:100, and so on. The whole set
  is printed on that one paper, the cover and schedules too. A scale `sheets.scales` states is
  the one its drawings are measured at; the elevations and sections are measured at the plans'
  scale, as they are laid out from it.
- **A stated paper wins.** `sheets.paper` (in the plan, the words file or the firm's settings)
  prints the set on that paper, at the largest scale it holds, as before. When it holds the plans
  only below 1:50, the set's notes say so: `The plans do not fit A3 at 1:50, so they are printed
  at 1:100.`
- **After an issue the paper holds.** Once a set is issued, the set after a change is printed on
  the paper the issue was, with its sheets and scales held ([Sheet numbers after an
  issue](#sheet-numbers-after-an-issue)); the paper is chosen afresh with `--renumber`, or when a
  paper is stated.

- **The plans share one frame.** Every floor is drawn at the same scale, in the same box: the
  box round every floor's drawing, its dimension chains and its marks at once. So a corner two
  floors share falls at the same place on both sheets, and a sheet laid over the next shows the
  walls above each other. The plot (its boundary, the things on it, the water and the lots) is
  the site plan's and never frames a floor plan: a house on a plot of 60 by 80 m prints its
  plans at the house's scale, not at 1:500.
- **Scale, then turn.** The plans take the largest usual scale (1:50, 1:100, 1:200, 1:500; on
  the US template 1/4", 1/8" … = 1'-0") at which that box fits the sheet's drawing area, upright
  or turned a quarter; upright when both fit at the same scale. Turned, the text still reads from
  the foot of the sheet and the north arrow turns with the plan. A scale `sheets.scales.plan`
  states is tried first; when the plans do not fit at it, they print at the next scale that
  fits, and the set's notes say so: `The plans do not fit A3 at 1:50, so they are printed at
  1:100.` A floor too large for the paper at every scale goes on over as many sheets as it takes,
  upright, at the scale stated, else 1:100.
- **Elevations and sections packed.** The four elevations print at one scale, two or more to a
  sheet: in rows, the elevations of a row on one ground line, each titled under it, the rows
  centred in the drawing area. Their scale is the one `sheets.scales.elevation` (or `section`)
  states, else the plans' usual scale or the one after it, the first at which they take no more
  than half as many sheets as there are drawings, rounded up; one a sheet only when one alone fits neither.
  A stated scale they do not fit falls to the next that does, with a note as the plans'.
- **Nothing past the frame.** Every drawing is drawn inside the drawing area: the paper inside
  the frame, 4 mm in from it, above the title block and 5 mm clear of it.

The plans' dimension chains and elevation marks stand at their distance from the walls in metres
(the first chain 0.6 m out, each next 0.5 m on, the elevation marks 1.2 m out), so the box a plan
takes is about 2.5 to 3.5 m larger than the building on each side. The sample house (8.30 by
8.70 m) takes a box of about 15.5 by 15.9 m: 310 by 318 mm at 1:50, which A3's drawing area
(392 by 215 mm) does not hold either way up and A2's (566 by 338 mm) does, so its set is printed on
A2 at 1:50. A building of 9 by 18 m prints on A1 at 1:50: its plans would fit A2 turned, but its
long elevations are 578 mm wide at 1:50, more than A2's 566. One of 40 by 30 m prints on A1 at 1:100.
With `sheets.paper` set to A3, the sample house's plans print at 1:100, and a building of 9 by 18 m
at 1:100, turned.

`grid ci` warns of a drawing sheet whose drawings cover less than 0.35 of its drawing area
(`sheet/sparse`), and of a set on a paper larger than one that holds every drawing at the scale it
is printed at (`sheet/paper-large`, [ci](ci.md)).

## What the schedules say

Every total a table prints that counts its rows counts them. The room schedule's total gives the
number of rows above it, and, where some of them are in no total area (outdoor space, a void, a
stair counted on the floor below), how many the area counts: `12 rooms, 11 in the area`. The door
and window schedule's counts its rows by type: `10 doors, 8 windows, 2 openings`. `grid ci` fails a
total that does not count its rows (`sheet/rows-miscounted`, [the sheets](ci.md#the-sheets)).

A room's height is its own: the height it states, else what Grid measures for it (`grid_measure`).
Under a roof its floor states, or a sloping ceiling it states, it is given from its lowest clear
height to its highest, `2.52 to 6.81 m`. Outdoor space (a deck, a terrace, a balcony, a court) has
none, and its cell is empty. `grid_schedule of=rooms` gives the same: `height` null for outdoor
space, and `heights` with `lowest` and `highest` under a slope (a `lowest height` column in the CSV).

On a plan that lists flats, each row of the room schedule and of the door and window schedule
names its flat, so two bedrooms on one floor never read alike; a room in no flat reads `Common
parts`. A door or window is its flat's when the rooms either side are in that flat, or one of
them is (a flat's front door). A room's number printed with its name on a plan is the number its
number box prints, the schedule's.

## The take-off sheets

The take-off follows the schedules: a sheet, or as many as it takes, of every wall segment by its
tag on the plans, floor by floor, each with its wall type, its height (its gross area over its
centre line: the height its top stands at under the roof, on average along a gable, never a
height the wall states past where the roof cuts it), its centre line, its gross
area, the openings off it by their marks and their areas, then a line for each face: the rooms it
faces (or outside), its length and its net area. The last sheet totals them by kind of wall and
by named wall type, under the rule they are measured by. The figures are those of
`grid_takeoff by=wall` ([wall by wall](areas.md#wall-by-wall)), so each one can be found on the
plans by the tag beside it. A plan with no wall prints no take-off sheet.

## The drafting standard

One table, `packages/floorplan/src/geometry/drafting.ts`, holds the drafting standard the sheets
and the technical look are drawn to.

| Pen | 1:50 | 1:100 | 1:200 | What it draws |
|---|---|---|---|---|
| Cut | 0.70 mm | 0.50 mm | 0.35 mm | walls and columns the plan cuts |
| Medium | 0.35 mm | 0.25 mm | 0.18 mm | doors, window frames, jambs, steps and edges in view |
| Fine | 0.25 mm | 0.18 mm | 0.13 mm | fixtures, the glass, stairs |
| Finest | 0.18 mm | 0.13 mm | 0.10 mm | furniture, dimensions, door swings and hatching |

A scale between those takes the pens of the nearest. Hatching is drawn from 1:50 up, 1.5 mm
apart on paper, each wall material with its own hatch in the key's order. Text is 2.5 mm high
for notes and figures, 3.5 mm for room names and 5 mm for titles, in one typeface, Source Sans 3
(Helvetica, Arial and then any sans-serif where it is missing).

## How it looks

Black lines on white paper, true to scale and vector throughout: no picture, no colour, no
shadow and no 3D view. One grey is kept for what lies beyond a cut and for what stands already
on a plan with phases. Walls cut by a plan are drawn white inside their black outline, and the
parts a section cuts white and hatched by what they are made of
([above](#how-the-sections-are-drawn)).

No sheet says what drew it: no label, no program's name, no id of the plan's parts (a room is
named, a door or window marked as in the schedule), and the PDF's metadata holds its title only.

A brief that says `renders: false` ([the brief](brief.md)) keeps every 3D picture out of the
other sheets too: the client sheet's cover has no 3D still and no saved 3D view is printed.

## The same plan gives the same file

The set depends on the plan, its settings, the words beside it and the date: the same plan and
the same date give the same bytes. The date is `--date`, else `SOURCE_DATE_EPOCH`, else today.
