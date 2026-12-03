# 2026-12-01: roof and ceiling heights given from one datum (LVL-51)

## For people

- Eaves, ridge, a canopy's height and a room's ceiling height may be given from one datum for the
  whole building, as a survey gives them from the ground, as well as from each floor's own level.
  Grid takes the floor's level off each figure and says what it wrote (LVL-51).

## For agents

- `grid_set` takes `from`: `floor` (the default, as before) or `datum`. With `datum`, the eaves and
  ridge in `roof` (words, or `set.roof`), the height in `roofPart` and a room's `height` in `set`
  are metres above the plan's datum (0, the one a floor's `elevation` is measured from); the plan
  holds them above the floor's level, and the answer has one line for each figure converted. A
  height not above its floor's level, rooms on floors at different levels, a `height` of a wall or
  floor and a call with no height to read are refused, nothing written. No new code in the record.
