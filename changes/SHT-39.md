# 2026-12-01: how windows and doors open in elevation (SHT-39)

## For people

- A facade or elevation now shows how each window and door opens: dashed hinge triangles on
  casements and door leaves, a zigzag on folding doors, arrows on sliding panels and pocket
  doors, and an upward arrow on roller and garage doors. Fixed windows stay plain (SHT-39).

## For agents

- `grid_view` and `grid_export` facade pictures draw an opening mark (`data-part="facade-opening-mark"`,
  `data-kind` hinge, fold, slide or lift) over each door and window that states its kind or, for a
  door, its hinge. The facade's openings carry the same marks as `marks`. No new code in the record.
