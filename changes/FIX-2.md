# 2026-12-10: a floor's texture the same whatever order its room lists its walls in (FIX-2)

## For people

- A GLB or USDZ is the same file whatever order a room lists its walls in: the floor's texture no
  longer shifts by a hair with that order (FIX-2).

## For agents

- `grid export` to GLB or USDZ writes the same bytes for two plans that differ only in the order a
  room lists its walls, where the room's outline starts at the same corner: a floor's texture
  coordinates are worked out from its corners on the grid of `samePoint` (1e-9 m). No new code in
  the record.
