# 2026-12-01: describe groups doors, windows, columns and bays that repeat (CMD-95)

## For people

- A description says parts that repeat once: "60 doors 3 m wide to outside, S side at 4 m centres",
  "111 of 0.4 × 0.4 m on a grid of 37 by 3 at 6 × 5 m centres", and the parking bays by size,
  "By size: 120 of 2.5 × 5 m, 80 of 3.5 × 15 m". Four or more alike are grouped; fewer are listed
  one by one as before (CMD-95).

## For agents

- `grid_describe` (rooms and walls lengths, person and agent): openings of one room with the same
  type, width, side and what lies beyond, and openings of one wall with the same type, width and
  sides, come as `x<count> <type><width>><to> <side> [every <spacing>] ids <runs>` (a wall's
  `x<count> <type> w<width> from <offset> [every <spacing>] <rooms> ids <runs>`), the spacing given
  only when every gap between centres is equal, the ids as runs (`dock1-dock60`, at most twelve
  shown and `+<n> more`). Columns of one shape, size and room come as `x<count> <size> <room>
  grid <across>x<down> every <x>x<y> | row along <axis> every <m> | span @x,y..@x,y ids <runs>`.
  `BAYS` ends with `sizes <w>x<l> <count>, ...`, the most first. Four or more alike are grouped (the
  tolerance table's `describeGroupLeast`); fewer read as before. The person's form never shows an id.
- `grid_find` and `grid_fields` find any grouped part by its id.
- No new code in the record.
