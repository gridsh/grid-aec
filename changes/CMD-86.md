# 2026-12-01: a plan compared with a DXF or IFC drawing (CMD-86)

## For people

- `grid diff --against <drawing.dxf|.ifc>` lists the rooms, walls and openings of the plan that
  differ from a drawing by more than a distance (`--within`, 0.02 m unless given), by their rooms
  ("the wall between Kitchen and Hall stands 0.10 m north of where the drawing has it"), and
  `--picture` draws the plan pale with the drawing over it in blue and each difference ringed and
  numbered. A survey checked against its plan, or a drafter's changed drawing, needs no script of
  its own (CMD-86).

## For agents

- New tool `grid_diff_drawing` (`plan`, `against`, `within`, `layers`, `units`, `floor`,
  `picture`), a reading tool right after `grid_diff`. Its data: `against` (`file`, `format`,
  `unit`), `within`, `floors` (each plan floor with the drawing's `storey` and `storeyName`),
  `agree`, `differences` (each `n`, `part` room, wall or opening, `status` differs, plan (only
  the plan has it) or drawing (only the drawing), `floor`, `id`, `source` (the DXF handle or IFC
  GlobalId), `at` (x, y), `by` (metres apart, or null) and `text`), `alike`, `counted`,
  `elsewhere` (nothing of the drawing lies where the plan has a part), `notes` and `picture`.
- `grid diff` takes `--against`, `--within`, `--layers` and `--units`; `--since`, `--to`,
  `--rooms` and `--show` are refused beside `--against`, and `--within`, `--layers` and `--units`
  without it. `--json` gives the same data as the tool.
- Three tolerances: `drawingApart` (0.02 m), `drawingLineShortest` (0.1 m) and `drawingSearch`
  (1 m).
- No new code in the record.
