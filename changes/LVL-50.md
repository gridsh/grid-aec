# 2026-12-01: a riser or a duct that is out of line from floor to floor is said (LVL-50)

## For people

- A room can now be used as a `shaft` (a riser, a duct or a chase: `riser`, `duct` and `chase` are
  read as it). Grid holds a shaft to the one on the floor below, as it does a lift: a duct that
  stands 0.9 m off the one below, or whose side is off, is said, with which way and how far. A run
  that starts or ends on a floor is not.

## For agents

- New room use `shaft`. `grid_check` says `room/shaft-out-of-line` on the upper floor of a shaft
  room that lies over a shaft below but is moved from it by more than the stack shift (its `shift`
  as for `room/stair-shifted`, the sides that stand off for a shaft not moved as a whole), or that
  lies over none, when a shaft on the floor below is left unmatched, paired nearest first. A room
  marked `overhang: "meant"` is not said. The check is `stairs-line-up`, which now looks at shaft
  rooms. A shaft joins no floors and is never a way out.

## Codes

| `room/shaft-out-of-line` | The shaft "{name}" on "{floor}" is {0.90 m east} of "{room}" on "{floor}" below it: it stands from {(x, y) to (x, y)}, the one below from {(x, y) to (x, y)} | the shaft straight over the one on the floor below, or marked overhang "meant" where it is moved on purpose |
