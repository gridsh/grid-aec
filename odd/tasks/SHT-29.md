# SHT-29: a section or an elevation exported as DXF, PDF and SVG

## Outcome

A person who wants an elevation or a section to keep, print or go on drawing gets it as a file,
the way a floor plan is exported, with no picture cropped and no command run through a shell:

- `grid export --side north|east|south|west` writes that side of the building in elevation, and
  `grid export --section x1,y1:x2,y2 [--toward left|right]` the section along that line, each as
  `--format dxf`, `pdf` or `svg`. The tool server's `grid_export` takes the same as `side`, `cut`
  and `toward`, with the formats `dxf`, `pdf` and `svg`.
- The DXF is layered as the plan's DXF is, in the same document (AutoCAD 2013's, metres or the
  plan's unit, the office's `dxf-layers.json` read), on layers of their own: what is cut
  (`GRID-CUT`, its outline, and `GRID-CUT-FILL`, its solid fill), what is seen beyond the cut or on
  the face (`GRID-SEEN`), the ground line (`GRID-GROUND`), the words (`GRID-SIDE-TEXT`: level marks,
  room names and the title), what the section takes that the plan does not state, dashed
  (`GRID-ASSUMED`), and the dimension chains as dimension entities (`GRID-DIMENSIONS`). It has an A3
  layout at the largest standard scale the drawing fits at, or the scale asked for, and the label.
  What lies behind a nearer face is left out, as the picture hides it, so no hidden line is drawn.
- The PDF and the SVG are one page at a true scale (1:50, 1:100, 1:200 ... or the scale asked
  for), on the smallest paper it fits, with a title block, a scale bar, the notes of what the
  section took and the label, drawn from the viewer's own picture in the technical look, every
  line and letter vector.
- The answer names the file, the drawing, its scale and paper, and for a section what it took
  that the plan does not state.

## Design

- `packages/floorplan/src/geometry/export/sideDxf.ts` (new, pure): a section (`planSection`,
  `sectionChains`) or a facade (`planFacade`) turned into the things a DXF draws, in the drawing's
  own frame (x across, y up, in metres from the datum): the cut's joined outline and each part's
  fill (named by its wall, column, room or floor id in the `GRID` extended data), the glazed walls
  and items cut as outlines, the faces beyond or on the facade with their openings and roof lines,
  each clipped by what stands nearer (nearest first, against the union of what is already drawn),
  the ground line, level marks and room names, the assumed parts dashed, and the dimension chains
  set out from the building at paper distances for the scale.
- `packages/floorplan/src/geometry/export/dxf.ts`: one new entry, `toDxfDrawing`, that writes a
  list of such things as the same document the plan's DXF is (its header, tables, blocks,
  objects, a sheet), choosing the scale as `dxfSheets` does. The dimension placing is split so a
  section's chains use it as the plan's do. No change to what a plan's DXF holds.
- `dxfProfile.ts`: six new categories, `cut`, `cut-fill`, `seen`, `ground`, `side-text` and
  `assumed`, with neutral pens (cut 0.5, its fill solid colour 8, seen 0.18, ground 0.7, text
  0.18, assumed 0.18 dashed). An office's profile may name them as any other.
- `packages/cli/src/export/sideExport.ts` (new): reads and checks the request (`--side`, or
  `--section` and `--toward`, against the formats and the plan-only options), names the file
  (`<plan>-north-elevation.dxf`, `<plan>-section.pdf`), and makes it: the DXF through the core,
  the PDF and the SVG as one page laid out here from the viewer's `facadePicture` and
  `sectionPicture` at the scale, with the sheet's `titleBlock`, `scaleBarNodes` and `drawVector`.
- `command/export.ts` and `command/main.ts`: the three options and the hand-over to the new
  module, nothing else. `mcp/writeTools.ts`: `grid_export` takes `side`, `cut`, `toward` and the
  formats `pdf` and `svg`, and answers with `drawing`, `scale` and `paper`.
- Words: the drawing's title and the answer's lines in `messages/en.ts` (and the draft `es.ts`).

Decisions: no new convention in the plan file (the section line is given, not stored). A side
drawing is exported whole, every floor at its level: `floor`, `state`, the 3D and table options
are refused beside it. PDF and SVG are for a side or a section only: the plan as a PDF stays
`grid sheet`. The DXF draws no earth hatch, only the ground line, so the file stays light to
work in.

## Done

- `packages/floorplan/src/geometry/export/__tests__/sideDxf.test.ts`: a section's and an
  elevation's DXF read back with no structural problem; their layers are the six new ones plus the
  dimensions, label, sheet and viewport; the cut has an outline and a fill named by wall id; a
  section's chains are dimension entities; a face hidden behind a nearer one adds no line; the
  scale stated is the sheet's; an office's profile renames the layers.
- `packages/cli/src/export/__tests__/sideExport.test.ts`: `grid export --side south --format
  dxf|pdf|svg` and `--section ... --format pdf` write the files with their names; a PDF and an SVG
  hold the title, the scale and the label; refusals of pdf with no side, side with a cut, side
  with floor, and an unknown side.
- `grid_export` with side and cut answers with the file, drawing, scale and paper.
- `npm run typecheck`, `npm run lint`, `npm run build`, the floorplan export and cli export and
  mcp tests, ownWords and the contract test, and `npm run scoreboard` (no count worse).
