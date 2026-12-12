# Drawing parts

Read this when you compose a page of your own, such as a presentation board, a sheet of several
floors or a report, and want one of Grid's drawings on it as a part: the drawing alone, at a true
scale, with the points you need to place it and to write next to it.

- [The contract](#the-contract)
- [Plan parts](#plan-parts)
- [The layers and their defaults](#the-layers-and-their-defaults)
- [The anchors](#the-anchors)
- [Elevations, sections and a room's walls](#elevations-sections-and-a-rooms-walls)
- [The roof plan and the site plan](#the-roof-plan-and-the-site-plan)
- [Types, details, door and window types, structure and setting out](#types-details-door-and-window-types-structure-and-setting-out)
- [Ways in](#ways-in)
- [Two floors on one page](#two-floors-on-one-page)
- [Two elevations on one ground line](#two-elevations-on-one-ground-line)
- [Door and window types in a row](#door-and-window-types-in-a-row)

## The contract

A part is an SVG file and, beside it, its anchors as JSON. `ground.svg` has `ground.part.json`.

- The SVG's `width` and `height` are in millimetres (`width="179.27mm"`), and its `viewBox`
  is in millimetres from 0,0 (`viewBox="0 0 179.27 289.99"`). A unit of the drawing is a
  millimetre on the paper, so a part placed at 1:1 on a page in millimetres is at its scale.
- It holds ink only: no title, scale bar, north point, frame, key or margin. The box round its
  ink is its size, so it can be placed edge to edge with other parts or with your own drawing.
- Pens and text sizes come from the drafting table: the pens for 1:N, and text at the heights
  a sheet prints them. The drawing is black and white.
- Its root group carries `data-grid-part` (`plan:ground`, `elevation:south`, `section:A`,
  `roof:all`, `site:plot`, `interior:kitchen:north`, `type:ext`, `detail:wall-base`,
  `opening-type:WT1`, `structure:ground`, `setting-out:ground`), `data-grid-plan` (the plan file's
  revision, `planRevision`: the first 12 hex digits of the SHA-256 of its text) and
  `data-grid-scale` (`50`). A page can tell from these which plan, floor and scale a part was
  drawn from, and whether the plan changed since.
- It uses only `svg`, `g`, `path`, `line`, `rect`, `circle`, `polygon`, `polyline` and `text`,
  with colours, widths, dashes and transforms written on the elements, so any SVG reader draws
  it, and Grid's own sheet renderer does.
- Each element of a layer carries that layer's class (below), so a page's own CSS can hide or
  restyle a layer.
- The same plan and the same request give the same bytes.

## Plan parts

`kind: plan` draws one floor's plan.

| Setting | What it takes | Left out |
|---|---|---|
| `floor` | the floor's id, name, level or a word of its name | the plan's first floor |
| `scale` | N of 1:N, any whole number from 1 to 1000; there is no pixel cap | required |
| `frame` | `floors`: the box round every floor's drawing, drawn with the same layers, so the parts of two floors at one scale and turn line up when placed at the same point; `building`: the box round this floor's own drawing | `floors` |
| `turn` | 0, 90, 180 or 270 degrees clockwise on the paper | 0 |
| `layers` | the layers that differ from their defaults (below) | the defaults |

The frame is the box round the ink the part draws: the floor's walls and what the layers asked
for put outside them, such as chains and grid bubbles. The site, the plot, the street and the
neighbours are never drawn and never set the frame: they belong to a site plan.

When a part is turned, room names, tags, levels and other words stay upright on the paper; a
chain's figures turn with their chain and read from the foot or the right of the paper.

## The layers and their defaults

| Layer | Default | What it draws | Class |
|---|---|---|---|
| walls, openings, swings | always | the walls cut, the doors and windows and their frames, the doors' swings | `grid-layer-walls`, `grid-layer-openings`, `grid-layer-swings` |
| `names` | on | each room's name | `grid-layer-names` |
| `areas` | off | each room's area, under where its name stands | `grid-layer-areas` |
| `levels` | `none` | `floor`: one level for the floor, in its largest room; `room`: each room's level | `grid-layer-levels` |
| `openingTags` | off | each door's and window's mark, as the door and window schedule lists it | `grid-layer-opening-tags` |
| `wallTags` | off | each wall segment's tag, as the take-off by wall lists it (`W01a`) | `grid-layer-wall-tags` |
| `roomNumbers` | off | each room's number in its box, as the room schedule lists it | `grid-layer-room-numbers` |
| `grids` | off | the structural grids, with their bubbles | `grid-layer-grids` |
| `chains` | none | dimension chains, a list of `{kind, side}`: `kind` is `overall`, `grids` or `openings`, and `side` is `n`, `e`, `s` or `w`, the plan's own top, right, bottom and left before it is turned | `grid-layer-chains` |
| `sections` | off | the plan's section marks; `true`, or each section's sheet by its name, such as `{"A": "A-301"}`, written under its letter at both heads | `grid-layer-sections` |
| `furniture` | on | the fixtures and furniture | `grid-layer-furniture` |
| `furnitureNumbers` | off | with `furniture` on, a number in a circle on each fixture and piece of furniture, one number for each kind, in the order the plan first places one | `grid-layer-furniture-numbers` |

The chains of one side are laid nearest the walls first, `openings` before `overall`, at the
spacing the drawing gives its own chains. Every layer off gives the walls, openings and swings alone; each layer
on adds its own elements and nothing else.

## The anchors

`<name>.part.json` holds:

| Field | What it is |
|---|---|
| `part`, `plan`, `scale`, `turn` | as on the SVG's root group, and the turn asked |
| `size` | `{width, height}` in mm |
| `frame` | `{minX, minY, maxX, maxY}`, the frame in plan metres |
| `transform` | `[a, b, c, d, e, f]`, from plan metres to part mm: `x_mm = a·x + c·y + e`, `y_mm = b·x + d·y + f`, the plan's y up and the paper's y down |
| `north` | the degrees clockwise from the top of the paper that north points, or `null` when the plan states none |
| `layers` | each layer as drawn, defaults filled in |
| `anchors` | where each layer falls, in part mm |

The anchors, each point `{x, y}` in mm from the part's top-left corner:

| Anchor | Holds |
|---|---|
| `rooms` | `id`, `name`, `label` (where its name stands, or would), `area` in m² |
| `openings` | `id`, `type`, `mark` (its schedule mark, or null), `box` (`{x, y, width, height}` round it in its wall) |
| `grids` | each grid line's `grid`, `name`, `from` and `to` (its two ends) and its `bubbles` |
| `chains` | each chain's `kind`, `side` and `figures`, each figure's `text` and `at` (where it stands) |
| `sections` | each mark's `name`, `sheet`, `heads` (where each head stands) and `looking` (the way it looks, a unit direction on the paper) |
| `levels` | each level's `text`, `at`, `room` and `level` in metres |
| `furniture` | each numbered item's `id`, `kind`, `number` and `at` |

`grids`, `chains`, `sections`, `levels` and `furniture` are there only when their layer is on.

At 1:50 a metre is 20 mm. A 9 × 14 m frame from 0,0 is a 180 × 280 mm part, and the plan point
(1, 2) falls at (20, 240) mm: 1 m from the west edge, and 12 m down from the top, y = 14 m.
Turned 90, the part is 280 × 180 mm and the same point falls at (40, 20) mm: the plan's west
edge is the paper's top and its south edge the paper's left.

## Elevations, sections and a room's walls

These parts stand upright on the paper: they are not turned, and their frame, `transform` and
anchors are in the drawing's own metres, x across it from its left end and y up from the
datum, as a plan part's are in plan metres.

| Kind | What it draws | Its subject |
|---|---|---|
| `elevation` | one side of the building, as the elevation sheet draws it | `side`: `n`, `e`, `s` or `w` (or `north` to `west`), the plan's top being north |
| `section` | a cut through the building, as the section sheet draws it | `section`: its name, as its marks carry it on the plans (`A`) |
| `interior` | one wall of a room seen from inside, up to the ceiling or the roof over it | `room` (its id, number or name) and `wall`: the way it looks out of the room (`n`, `ne`...) or its wall's id |

Their layers:

| Layer | Default | Kinds | What it draws | Class |
|---|---|---|---|---|
| the drawing | always | all | the faces, the cut, the doors and windows | `grid-layer-drawing` |
| `ground` | on | elevation, section | the ground line, and the paper under it | `grid-layer-ground` |
| `levels` | `none` | elevation, section | the floors', roofs' and ground's levels, at `left`, `right` or `both` ends of the building | `grid-layer-levels` |
| `grids` | off | elevation, section | the structural grid lines the side or the cut meets, their names in bubbles over the building | `grid-layer-grids` |
| `chains` | none | all | a list of `{kind, side}`: `kind` is `overall`, `grids`, `openings` or `heights`; `side` is `s` under the drawing, `n` over it, and `w` and `e` up its left and right ends | `grid-layer-chains` |
| `openingTags` | off | elevation, section | each door's and window's mark under it (over its head in a section), as the schedules list it | `grid-layer-opening-tags` |
| `openingMarks` | off | elevation | the hinge and opening-direction lines on the doors and windows | `grid-layer-opening-marks` |
| `materials` | on | all | the walls' materials and the roof's covering; in a section the cut's hatches and build-ups; on a room's wall its finishes, each band named | `grid-layer-materials` |
| `furniture` | on | interior | the fixtures and furniture against the wall | `grid-layer-furniture` |
| `caption` | off | all | the sentence under the drawing naming what it is | `grid-layer-caption` |
| `headroom` | off | section | under a sloped roof, each room's headroom bands | `grid-layer-headroom` |
| `buildUps` | off | section | each stated build-up the line cuts, named with its layers beside the building, a leader to it | `grid-layer-build-ups` |

`heights` measures up: the floor-to-floor heights where the levels differ, else the overall
height. With `levels` on both ends, each level's words are written twice and the part grows by
both their widths. A standing-seam roof's seams run down its slope, square to the eaves, on
the side where the eaves are; on a gable end only the roof's edge is seen.

Their anchors, in part mm:

| Anchor | Holds |
|---|---|
| `drawing` | the box of the drawing itself in the part, `{x, y, width, height}`, without what its layers draw beside it |
| `beyond` | how far the part reaches past that box on each side: `{left, right, top, bottom}` in mm |
| `ground` | `{y, from, to}`: the height of the ground line on the part and where it meets the drawing's two ends; null on a room's wall or with the ground off |
| `openings` | `id`, `type`, `mark` and `box`, of each door, window and opening seen or cut |
| `levels` | each level written: `text`, `value` in metres, `y` on the part, `ends` (the two ends of its datum line, across), `side` (`left` or `right`) and `at` (where its words stand) |
| `grids` | each grid line: `grid`, `name`, `x` across the part and its `bubble` |
| `chains` | each chain's `kind`, `side` and `figures`, each figure's `text` and `at` |
| `tags` | each opening tag: `id`, `tag` and `at` |
| `floors` | a section's floors cut: `floor`, `name`, `level`, `y`, and `from` and `to` across |
| `roofs` | a section's roofs cut: `floor`, `line` (`top`, `eaves` or `ridge`), `level`, `y`, `from`, `to` |
| `buildUps` | each build-up note: `id`, `name`, its `lines`, `at` and the `leader`'s point |
| `caption` | `{text, at}` |

`ground` and `openings` are always there; the others only when their layer is on, and `floors`
and `roofs` in every section.

## The roof plan and the site plan

`kind: roof` draws every roof seen from above, and `kind: site` the plot and what stands on it
and round it, framed to the plot. Both are in plan metres, as a plan part is, and turn 0, 90,
180 or 270.

| Kind | Layer | Default | What it draws | Class |
|---|---|---|---|---|
| roof | the roofs | always | each roof, its ridges, hips and valleys | `grid-layer-drawing` |
| roof | `walls` | on | the walls below, dashed | `grid-layer-walls` |
| roof | `falls` | on | an arrow down each slope with its pitch | `grid-layer-falls` |
| roof | `drainage` | on | the gutters and downpipes the plan states | `grid-layer-drainage` |
| roof | `dimensions` | off | the eaves' dimensions on the south and west | `grid-layer-dimensions` |
| site | the plot | always | the plot, the buildings and the streets | `grid-layer-drawing` |
| site | `neighbours` | on | the neighbours round the plot | `grid-layer-neighbours` |
| site | `setbacks` | on | the set-back lines, with their figures | `grid-layer-setbacks` |
| site | `names` | on | the buildings', streets' and neighbours' names | `grid-layer-names` |
| site | `dimensions` | off | the plot's sides with their lengths and bearings, and the ties from the building to the boundary | `grid-layer-dimensions` |
| site | `spotLevels` | off | the spot levels and the ways in | `grid-layer-spot-levels` |

A roof plan's anchors are its `roofs` (each `floor` and the `box` round it) and, with the falls
on, its `falls` (each `pitch` in degrees and `at`). A site plan's are its `plot` (the box round
it, or null when the plan states none) and its `buildings` (each `id` and `box`). A plan with
no roof stated, or with no plot and no neighbours, has none to draw, and says so.

## Types, details, door and window types, structure and setting out

The drawings the construction set draws on its type, detail, structure and setting-out sheets
come as parts too, each drawn by the same code as its sheet, so a part and its sheet never
differ.

| Kind | What it takes | What it draws | `data-grid-part` |
|---|---|---|---|
| `type` | `type`: a wall type's or a build-up's id; `walls:`, `floors:` or `roofs:` before it picks one | its layers in section, hatched as the plans hatch them, each named with its thickness in a column to its right, a leader to it | `type:ext` |
| `detail` | `junction`: `wall-base`, `eaves`, `window-head`, `window-sill` or `threshold` when the plan has one of that kind, else `<kind>:<wall build-up>`, and `:<what it meets>` after it | the junction drawn from the build-ups' layers, each named as a type's are, a door's or window's frame cut | `detail:wall-base` |
| `opening-type` | `type`: its type mark (`DT1`, `WT2`), its key in the schedule (`window:1.2x1.5`) or the id of a type the plan names | one door or window type as the door and window schedules group them, seen from outside: its frame, sashes and glass, its hinge lines, and its width under it and its sill and height up its right side | `opening-type:WT1` |
| `structure` | `floor`, `frame` and `turn` as a plan part | the floor for the engineer, as the structure sheet draws it: no furniture, the rooms named without their areas, the walls that carry load hatched, the columns, the beams overhead and the foundations dashed, the way each slab spans | `structure:ground` |
| `setting-out` | `floor`: the floor set out, the floor on the ground when left out | the setting-out drawing: the plot's boundary, the walls' centre lines, the building's outline, each outside wall's distance to the boundary, the origin and each numbered point | `setting-out:ground` |

A door or window type's mark is its kind's letter as the schedules write it, `T` and its number
in the door or the window schedule: `DT1` is the first door type, `WT1` the first window type.
It is drawn from the first opening of the type the schedules list, set in a wall of its wall's
thickness and seen from the face its wall looks out of (for a door between two rooms, the face
it does not open toward). The wall round it, its head and its sill are the elevation's to draw.

Types, details, door and window types and the setting-out stand upright and are not turned. A
structure plan frames and turns as a plan does.

| Kind | Layer | Default | What it draws | Class |
|---|---|---|---|---|
| type, detail | the layers | always | each layer's band, its hatch and the outline; a detail's frame, what is seen beyond and the sill | `grid-layer-drawing` |
| type, detail | `labels` | on | each layer's name and thickness, with its leader and dot | `grid-layer-labels` |
| opening-type | the door or window | always | its opening, frame, sashes and glass | `grid-layer-drawing` |
| opening-type | `openingMarks` | on | the hinge lines and the arrows of what opens | `grid-layer-opening-marks` |
| opening-type | `chains` | on, `true` or `false` | its width under it, its sill height from its floor and its height up its right side, and a fine floor line under a window | `grid-layer-chains` |
| structure | walls, openings, swings and the structure | always | as a plan's, and the structure | `grid-layer-walls`, `grid-layer-openings`, `grid-layer-swings`, `grid-layer-structure` |
| structure | `names`, `grids`, `chains` | on, on, none | as a plan's | as a plan's |
| setting-out | the outline | always | the building's outline | `grid-layer-drawing` |
| setting-out | `boundary` | on | the plot's boundary, chain-dotted | `grid-layer-boundary` |
| setting-out | `centreLines` | on | the walls' centre lines, dash-dotted | `grid-layer-centre-lines` |
| setting-out | `distances` | on | each outside wall's distance to the boundary it faces, ticked, with its figure | `grid-layer-distances` |
| setting-out | `origin` | on | the origin, with its E and N arrows | `grid-layer-origin` |
| setting-out | `points` | on | each numbered point's dot and its number | `grid-layer-points` |

Their transforms are from each drawing's own metres to part mm, y up:

- a wall type: x across the wall from its outside face, y up from the strip's foot (the strip is
  30 mm high at every scale); a floor's or a roof's type: x along it, y up from its top face,
  its layers below nought (the strip is 50 mm wide);
- a detail: the outside on the left, x across the wall from its outside face, y up from the
  floor's finished level (from the wall's top at the eaves, from the head or the sill at a
  window);
- a door or window type: x across from its left edge, y up from its floor, so its sill is at its
  sill height;
- a structure plan and the setting-out: plan metres, as a plan part.

Their anchors:

| Kind | Anchor | Holds |
|---|---|---|
| type | `group`, `source`, `id`, `name`, `total` | what it is a type of (`walls`, `floors` or `roofs`), whether it is a wall type or a build-up, and its thickness in metres |
| type | `strip` | the box round its layers |
| type, detail | `layers` | each layer in order: `of`, `material`, `kind`, `thickness` in metres, `label` as written, `band` (the box round it), `outline` (its corners, or a membrane's two ends), `leader` (where its name's leader starts, on the layer) and `text` (where its name stands, null with the labels off) |
| detail | `name`, `junction`, `wall`, `meets` | its name, its kind, the wall's build-up and what it meets |
| detail | `drawing`, `frames` | the box of the drawing without its labels, and each frame cut: its `box`, `leader` and `text` |
| opening-type | `mark`, `key`, `number`, `typeId`, `name`, `type`, `kind` | the type as the schedules give it |
| opening-type | `width`, `height`, `sills`, `count`, `marks`, `drawnFrom` | its size in metres, its openings' sills, how many are of it and their marks, and the opening it is drawn from |
| opening-type | `drawing`, `beyond` | the box of the door or window itself, and how far the part reaches past it on each side |
| opening-type | `chains` | with the chains on, the `width` chain (`s`) and the `heights` chain (`e`), each figure's `text` and `at` |
| structure | a plan's, and `structure` | `loadBearing` (the walls hatched, by id), `columns` and `foundations` (each `id` and `box`), `beams` and `spans` (each `id`, `from` and `to`) |
| setting-out | `floor`, `origin` | the floor set out, and where the origin stands |
| setting-out | `points` | each point's `number`, `e` and `n` in metres from the origin, whether it is a `corner`, its dot `at`, and where its number stands (`label`, null with the points off) |
| setting-out | `distances`, `boundary` | each distance's walls' `tags`, the boundary's `edge`, the `distance` in metres and its line's `from` and `to`; the boundary's corners, or null with no plot |

At 1:20 a metre is 50 mm: a window type 1.20 m wide and 1.50 m high is a 60 × 75 mm drawing,
and with its chains off that is the part. With them on, `beyond` says how far the chains reach
past it, and a page placing several types on one floor line hangs each from it by its
transform's `f`, its floor's height in the part. In mm figures (`display` in mm), its width
chain reads `1200`.

### The usual scales

Any whole N from 1 to 1000 draws. The scales a set uses for each:

| Kind | Usual scales | In the US template |
|---|---|---|
| type, detail | 1:5, 1:10, 1:20 | 1:12 (1" = 1'-0"), 1:24 (1/2" = 1'-0") |
| opening-type | 1:20, 1:50 | 1:24, 1:48 (1/4" = 1'-0") |
| structure | 1:50, 1:100 | 1:48, 1:96 (1/8" = 1'-0") |
| setting-out | 1:100, 1:200, 1:500 | 1:96, 1:192 |

A plan with no wall, floor or roof type, no junction made of build-ups, no door or window, or no
structure stated has none of that kind to draw, and says so.

## Ways in

From code, with `grid-aec`:

```ts
import { drawPart } from 'grid-aec'

const ground = drawPart(planText, { kind: 'plan', floor: 'ground', scale: 50, layers: { grids: true } })
if (ground.ok) {
  ground.svg // the SVG's text
  ground.anchors.size // { width, height } in mm
}
```

A refusal is returned, `{ ok: false, error }`, as every library function returns one. Pass the
plan's file text, not the object, for `data-grid-plan` to be the file's own revision.

From the command line, a reading command that writes only the part's two files:

```sh
grid part plan.json --kind plan --floor ground --scale 50 --turn 90 --frame building \
  --layers '{"grids":true,"chains":[{"kind":"overall","side":"s"}]}' --out ground.svg
```

A bare `--out` name goes into `exports/` beside the plan; a path is written where it says,
inside the project. `--json` prints the anchors and the two files' paths.

The other kinds take their subject in its own flag:

```sh
grid part plan.json --kind elevation --side s --scale 50 \
  --layers '{"levels":"both","grids":true,"chains":[{"kind":"overall","side":"s"}]}' --out south.svg
grid part plan.json --kind section --section A --scale 50 --layers '{"buildUps":true}' --out a-a.svg
grid part plan.json --kind interior --room kitchen --wall n --scale 20 --out kitchen-north.svg
grid part plan.json --kind roof --scale 100 --out roof.svg
grid part plan.json --kind site --scale 200 --out site.svg
grid part plan.json --kind type --type ext --scale 10 --out ext.svg
grid part plan.json --kind detail --junction wall-base --scale 5 --out wall-base.svg
grid part plan.json --kind opening-type --type WT1 --scale 20 --layers '{"chains":false}' --out wt1.svg
grid part plan.json --kind structure --floor ground --scale 100 --out structure.svg
grid part plan.json --kind setting-out --scale 200 --out setting-out.svg
```

From the tool server, `grid_part`, with the same arguments; its answer is the anchors and the
files written. `floor` goes with a plan, a structure plan and the setting-out, `frame` with a
plan and a structure plan, `side` with an elevation, `section` with a section, `room` and `wall`
with a room's wall, `type` with a type and a door or window type, and `junction` with a detail.

## Two floors on one page

Two floors of a townhouse, side by side on an A3 landscape page (420 × 297 mm), each with its
structural grid and an overall chain on the south side:

```ts
const layers = { grids: true, chains: [{ kind: 'overall', side: 's' }] }
const ground = drawPart(planText, { kind: 'plan', floor: 'ground', scale: 50, layers })
const first = drawPart(planText, { kind: 'plan', floor: 'first', scale: 50, layers })
```

With `frame: floors`, the default, both parts have one frame, so both are the same size here:
179.27 × 289.99 mm. Placed with 20 mm between them, centred on the page:

- across: 179.27 + 20 + 179.27 = 378.54 mm, so the ground floor's left edge is at
  (420 − 378.54) / 2 = 20.73 mm and the first floor's at 20.73 + 179.27 + 20 = 220 mm;
- down: (297 − 289.99) / 2 = 3.5 mm for both.

In the page's SVG, each part goes in as a group moved to its place, or as an image of its file:

```svg
<g transform="translate(20.73 3.5)"><!-- ground.svg's root group --></g>
<g transform="translate(220 3.5)"><!-- first.svg's root group --></g>
```

Because the two parts share their frame and are placed at the same height, every wall and grid
line the floors share falls at the same height on the page: grid line A of both is at
`3.5 + anchors.grids[A].from.y` mm. To title each drawing, write under it at
`3.5 + size.height + 6` mm; to put a north point by it, turn it by `north` degrees; to draw a
scale bar, a metre is `1000 / scale` mm.

## Two elevations on one ground line

The south and east elevations of a small house of three floors (a basement, a ground floor
6.4 × 3.2 m and a first floor over its west half), side by side on an A3 landscape page, each
with its levels at both ends, its structural grid and an overall chain under it:

```ts
const layers = { levels: 'both', grids: true, chains: [{ kind: 'overall', side: 's' }] }
const south = drawPart(planText, { kind: 'elevation', side: 's', scale: 50, layers })
const east = drawPart(planText, { kind: 'elevation', side: 'e', scale: 50, layers })
```

At 1:50 the south part is 220.03 × 184.51 mm and the east 156.03 × 184.51 mm, and the ground
line of each is at `anchors.ground.y` = 124.00 mm down it. Inside a 10 mm margin (400 × 277
mm), with 12 mm between them:

- across: 220.03 + 12 + 156.03 = 388.07 mm, so the south part's left edge is at
  (420 − 388.07) / 2 = 15.97 mm and the east part's at 15.97 + 220.03 + 12 = 248 mm;
- down: the most either reaches above its ground is 124.00 mm and below it 60.51 mm, so the
  ground line goes at 10 + (277 − 184.51) / 2 + 124.00 = 180.24 mm, and each part's top at
  180.24 − `ground.y` = 56.24 mm.

Placed so, the two ground lines fall on one line of the page, and so does every level the two
sides share. Had the house been too wide for 1:50, the next usual scale, 1:100, halves each
drawing but not its words: the levels' words are the same width at every scale.

## Door and window types in a row

A page of the plan's window types at 1:20, side by side on one floor line, 15 mm apart:

```ts
import { drawPart } from 'grid-aec'

const types = ['WT1', 'WT2', 'WT3'].map((type) => drawPart(planText, { kind: 'opening-type', type, scale: 20 }))
let x = 20
const floor = 200 // the floor line's height on the page, in mm
for (const part of types) {
  if (!part.ok) continue
  const [, , , , , f] = part.anchors.transform // the floor's height in the part
  // place part.svg with its top left at (x, floor - f), then write part.anchors.anchors.mark under it
  x += part.anchors.size.width + 15
}
```

Each part's `f` is how far its floor lies below its top, so placing it at `floor − f` puts every
type's floor on the same line, whatever its height or sill. A 1.20 × 1.50 m window on a 0.90 m
sill is 60 mm wide and 75 mm high at 1:20, its floor 120 mm below its head; its chains add their
reach, which `beyond` gives.
