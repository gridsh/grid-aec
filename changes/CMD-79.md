# 2026-12-01: zones drawn across the plan by lines, which split rooms and mark bulkheads (CMD-79)

## For people

- A long plan can be divided into zones by lines across it in one step, such as fire zones every
  40 m along a ship's deck: the rooms a line runs through are split on it with a door, the walls
  on the lines are marked bulkheads with their doors as fire doors, and every room is given its
  zone, so rooms and areas are counted by zone at once (CMD-79).

## For agents

- New tool `grid_zone_lines`: `zones` (each `id`, `name`, `from`, `to`), `axis` x or y, `floor`,
  `fact`, `fire_doors`, `rating`, `thickness`, `door_width`. It splits the rooms the lines run
  through, sets the facts `bulkhead` ("fz1 / fz2") and `fire rating` on the walls on the lines,
  `fire door` and `fire rating` on their doors, and `zone` and `zone name` on every room, so
  `grid_count by=zone` reads them. The answer carries `zoneLines` (`zones` with `rooms` and
  `area`, `between` with `walls` and `doors`, `split`, `notSplit`, `noZone`). Overlapping bands
  and a zone given twice are refused, writing nothing. No new code in the record.
