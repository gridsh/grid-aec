# 2026-12-11: drawing parts, one floor's plan as a part of a page composed elsewhere (SHT-79)

## For people

- `grid part` writes one floor of a plan as a drawing part for a page you compose yourself: an
  SVG of the drawing alone, its width, height and viewBox in millimetres from 0,0, black and
  white with the drafting table's pens and text, at any scale from 1:1 to 1:1000, turned 0, 90,
  180 or 270 degrees, with no title, scale bar, north point, frame or margin. Beside it,
  `<name>.part.json` gives the part's size, the transform from plan metres to its millimetres,
  where north points on the paper and where each layer falls: rooms, openings, grid lines,
  chains, section marks and levels. With the default frame, `floors`, the parts of two floors at
  one scale line up when placed at the same point. Room names, areas, levels, door and window
  marks, wall tags, room numbers, grids, dimension chains, section marks, furniture and its
  numbers are layers, each on or off (`docs/drawing-parts.md`).

## For agents

- New tool `grid_part` (in the `view` group) and library function `drawPart`: `kind` plan,
  `floor`, `scale` 1 to 1000, `turn`, `frame` (`floors` or `building`), `layers` and `out`, an
  `.svg` file. The answer is the anchors (`part`, `plan`, `scale`, `turn`, `size`, `frame`,
  `transform`, `north`, `layers`, `anchors`) and the two files written, `svg` and
  `anchorsFile`. No new codes.
