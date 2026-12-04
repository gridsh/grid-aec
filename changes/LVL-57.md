# 2026-12-03: a sloping ceiling (LVL-57)

## For people

- A room's ceiling can slope, with or without a roof over it: state two marks of its height (it
  rises steadily from one to the other) or three (the plane through them). The room's volume, its
  floor by headroom, its height, the section, the 3D view and the description all follow the
  slope; a stated room height becomes the flat top it stops at (LVL-57).

## For agents

- Plan file (C36): a room's `ceiling.slope` is two or three marks `{ "at": [x, y], "height": m }`,
  heights from the room's floor. Two marks less than `ceilingSlopeSpread` apart, or three in one
  line, are refused by the schema ("has its first two marks at one point, which gives no slope",
  "has its three marks in one line, which gives no plane"). The room's `height`, when stated,
  caps the slope; the roof its floor states caps it too; the storey's clear height does not.
- `grid_measure what=volume`: a room under a sloping ceiling holds the air under the slope; its
  `lowest` and `highest` are read from it.
- `grid_measure what=room`: `height.from` is `ceiling` for a sloping ceiling, with
  `height.ceiling` (`lowest`, `highest`); `value` is the highest. Its text is
  `Height <lowest> to <highest>, under the sloping ceiling the room states.` The height rule
  gains a sentence for a sloping ceiling.
- `grid_areas`: a room under a sloping ceiling has its `headroom` bands, as one under a roof does,
  on any floor.
- `grid_view kind=section`: a room under a sloping ceiling gives `height` as its highest,
  `ceiling` (one line of `{ at, level }` points per stretch of its floor the cut crosses) and
  `headroom` along the line; the picture draws the line (`section-ceiling-slope`), in place of the flat ceiling boards a stated ceiling is drawn with (SHT-54).
- `grid_describe`: "Its ceiling slopes from <lowest> m to <highest> m over its floor."; the
  agent form adds `slope:<lowest>-<highest>` to the room's line.
- The 3D view draws the ceiling tilted, and wall finishes stop at it. The IFC writes a sloping
  ceiling's flat parts only, and `grid_takeoff`'s lowered zones leave out a zone's part the slope
  comes under.
- New tolerance row `ceilingSlopeSpread` (0.05 m).
- No new code in the record.
