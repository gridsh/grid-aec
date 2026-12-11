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
- [Ways in](#ways-in)
- [Two floors on one page](#two-floors-on-one-page)
- [Two elevations on one ground line](#two-elevations-on-one-ground-line)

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
  `roof:all`, `site:plot`, `interior:kitchen:north`), `data-grid-plan` (the plan file's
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
```

From the tool server, `grid_part`, with the same arguments; its answer is the anchors and the
files written. `floor` and `frame` go with a plan only, `side` with an elevation, `section`
with a section, and `room` and `wall` with a room's wall.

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
