# 2026-12-10: structure drawn for the engineer, never sized, and a lighting and sockets sheet (SHT-73)

## For people

- A wall may say it carries load (`"loadBearing": true`): the plans draw its cut hatched, apart
  from the partitions. A plan may draw its beams, the way each slab spans and its foundations in
  `structure`: beams as two dashed lines overhead, an arrow on each slab panel along the way it
  spans, and the foundations' outline dashed on the lowest floor. A grid line's beam is drawn
  dashed on the plan too. None of it is sized, loaded or worked out (SHT-73).
- The construction set has a structure sheet when the plan states any structure: each floor
  with its structural grid and the chain between the axes, the load-bearing walls, columns,
  beams, slab spans and foundations, and a note that the sizes and calculations are the
  engineer's. ISO numbers it S-01, the US template S-101 (SHT-73).
- A light switch, a socket and a data point can be placed as items (`switch`, `socket`,
  `data-point`), each with its own symbol. The construction set has a lighting and sockets sheet
  for each floor with a light or one of those on it, with a legend of the kinds placed and how
  many; positions only, no circuits (SHT-73).

## For agents

- The plan file takes `loadBearing` on a wall and a top-level `structure` with `beams`
  (`id`, `from`, `to`, optional `floor`, `width`), `spans` (`id`, `way`: `north-south`,
  `east-west` or degrees, optional `floor`, `rooms` or `outline`) and `foundations` (`id`,
  `outline`, optional `floor`) (C25, reopened). A span naming both `rooms` and `outline`, and a
  beam whose `from` is its `to`, are refused when the plan is read.
- Item kinds `switch`, `socket` and `data-point`, points as the lights are; "light switch",
  "outlet", "power point", "receptacle", "data socket" and "network point" are read as them.
  `item/unknown-kind`'s "needed" names them.
- `grid sheet` adds the families `services` (lighting and sockets) and `structure` to the
  construction set; a firm's `list` may name them. No new code in the record.
