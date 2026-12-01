# 2026-12-01: an elevation or a section exported as DXF, PDF and SVG (SHT-29)

## For people

- `grid export --side south` or `grid export --section 0,2.5:9,2.5` now writes that elevation or section as a file: `--format dxf` layered as the plan's DXF is (what is cut and its fill, what is seen, the ground, the words, what the section takes dashed, the dimension chains, an A3 sheet), or `--format pdf` or `svg`, one page at a true scale with a title block and a scale bar. No more cropping a picture to keep an elevation (SHT-29).

## For agents

- `grid_export` takes `side` (north, east, south or west) or `cut` (`{ from, to }`, with `toward`) and writes that elevation or section instead of the plan, as `dxf`, `pdf` or `svg` (two new formats, for a side or a section only), into `exports/<plan>-south-elevation.<ext>` or `exports/<plan>-section.<ext>`. Its answer adds `drawing` (the title), `scale`, `paper` and, for a section, `assumed` (what it takes that the plan does not state). The DXF's new layers are `GRID-CUT`, `GRID-CUT-FILL`, `GRID-SEEN`, `GRID-GROUND`, `GRID-SIDE-TEXT` and `GRID-ASSUMED`, and `dxf-layers.json` takes the categories `cut`, `cut-fill`, `seen`, `ground`, `side-text` and `assumed`. `floor`, `state`, `roofs`, `arcSegments`, `doors`, `walls` and `sun` are refused beside `side` or `cut`, and `pdf` or `svg` with neither. No new code in the record.
