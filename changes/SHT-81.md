# 2026-12-12: drawing parts of the set's types, details, door and window types, structure and setting out (SHT-81)

## For people

- `grid part` now draws, on the same contract as a plan part, a wall type or a build-up with
  its layers named (`--kind type --type ext`), a junction detail (`--kind detail --junction
  wall-base`), one door or window type as the schedules group them, seen from outside with its
  width and heights (`--kind opening-type --type WT1`), a floor's structure plan (`--kind
  structure --floor ground`) and the setting-out drawing with its numbered points (`--kind
  setting-out`). Each is drawn by the same code as its sheet in the construction set, so the
  part and the sheet never differ, and the set's pages are unchanged.
- A door or window type has a type mark, its kind's letter, `T` and its number in its
  schedule: `DT1`, `WT2`. Several types placed by their anchors stand on one floor line
  (`docs/drawing-parts.md`).
- A part's scale is any whole N from 1 to 1000. The docs give the usual scales for each kind:
  1:5, 1:10 and 1:20 for types and details, 1:20 and 1:50 for door and window types, 1:50 and
  1:100 for a structure plan, 1:100 to 1:500 for the setting-out.
- `grid ci --composed` knows the new parts, and gives the command that draws a stale one again
  with its own subject (`--type`, `--junction`, `--floor`).

## For agents

- `grid_part` and `drawPart` take `kind` `type` and `opening-type` (with `type`), `detail`
  (with `junction`), `structure` (with `floor`, `frame` and `turn`) and `setting-out` (with
  `floor`). Types, details, door and window types and the setting-out are not turned. Each kind
  has its own layers: `labels` for a type and a detail; `openingMarks` and `chains` (on or off)
  for a door or window type; a plan's `names`, `grids` and `chains` for a structure plan; and
  `boundary`, `centreLines`, `distances`, `origin` and `points` for the setting-out. The anchors
  give each layer's band, outline, leader and words, a door or window type's size, sills, marks
  and chain figures, the structure's columns, beams, spans and foundations, and each setting-out
  point's coordinates and distance. Parts are named `type:<id>`, `detail:<name>`,
  `opening-type:<mark>`, `structure:<floor>` and `setting-out:<floor>`. The library exports the
  new request, layer and anchor types. No new codes.
