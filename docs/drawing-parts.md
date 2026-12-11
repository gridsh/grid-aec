# Drawing parts

Read this when you compose a page of your own, such as a presentation board, a sheet of several
floors or a report, and want one of Grid's drawings on it as a part: the drawing alone, at a true
scale, with the points you need to place it and to write next to it.

- [The contract](#the-contract)
- [Plan parts](#plan-parts)
- [The layers and their defaults](#the-layers-and-their-defaults)
- [The anchors](#the-anchors)
- [Ways in](#ways-in)
- [Two floors on one page](#two-floors-on-one-page)

## The contract

A part is an SVG file and, beside it, its anchors as JSON. `ground.svg` has `ground.part.json`.

- The SVG's `width` and `height` are in millimetres (`width="179.27mm"`), and its `viewBox`
  is in millimetres from 0,0 (`viewBox="0 0 179.27 289.99"`). A unit of the drawing is a
  millimetre on the paper, so a part placed at 1:1 on a page in millimetres is at its scale.
- It holds ink only: no title, scale bar, north point, frame, key or margin. The box round its
  ink is its size, so it can be placed edge to edge with other parts or with your own drawing.
- Pens and text sizes come from the drafting table: the pens for 1:N, and text at the heights
  a sheet prints them. The drawing is black and white.
- Its root group carries `data-grid-part` (`plan:ground`), `data-grid-plan` (the plan file's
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

From the tool server, `grid_part`, with the same arguments; its answer is the anchors and the
files written.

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
