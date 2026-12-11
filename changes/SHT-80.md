# 2026-12-11: drawing parts of every kind: elevations, sections, the roof and site plans and a room's walls (SHT-80)

## For people

- `grid part` now draws, besides a floor's plan, an elevation of one side (`--kind elevation
  --side s`), a section by its name (`--kind section --section A`), the roof plan (`--kind
  roof`), the site plan framed to the plot (`--kind site`) and one wall of a room seen from
  inside (`--kind interior --room kitchen --wall n`), on the same contract: millimetres from
  0,0, ink only, any scale from 1:1 to 1:1000, and the anchors beside it. An elevation's or a
  section's layers are the ground line, levels at the left, right or both ends, grid lines with
  their bubbles, dimension chains (overall, grids, openings or heights, on any side), door and
  window tags, opening marks, materials and a caption; a section adds headroom bands and its
  build-ups named beside the building. The anchors say where the ground line, each level, grid
  line, opening and chain figure fall, and for a section each floor and roof line, so two
  elevations can stand on one ground line on a page (`docs/drawing-parts.md`).
- A standing-seam roof's seams now run down the slope, square to the eaves, on the eaves side
  of an elevation; on a gable end only the roof's edge is drawn. This changes the elevations of
  sheets and pictures with a standing-seam roof.
- `grid ci --composed` knows the new parts, and gives the command that draws a stale one again
  with its own subject (`--side`, `--section`, `--room` and `--wall`).

## For agents

- `grid_part` and `drawPart` take `kind` `elevation` (with `side`), `section` (with
  `section`), `roof`, `site` and `interior` (with `room` and `wall`). `floor` and `frame` go
  with `plan` only; elevations, sections and walls are not turned. Each kind has its own
  layers and anchors; the anchors of an elevation, a section or a wall are `drawing`, `beyond`,
  `ground`, `openings`, and `levels`, `grids`, `chains`, `tags`, `floors`, `roofs`, `buildUps`
  and `caption` when drawn. Parts are named `elevation:<side>`, `section:<name>`, `roof:all`,
  `site:plot` and `interior:<room>:<way>`. The library exports the new request, layer and
  anchor types. No new codes.
