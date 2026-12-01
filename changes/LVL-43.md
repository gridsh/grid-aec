# 2026-12-01: a raked floor, in rows (LVL-43)

## For people

- A room's floor can be raked in rows: a lecture hall, a small cinema, tiered seating. Give the
  room a `rake` with the wall the rows run along, how many rows, how deep each is and how much
  each stands above the one in front. The hall stays one room. The plan draws the front edge of
  each row that steps up, the section cuts the stepped
  floor, the 3D view and the GLB and OBJ files stand the rows, furniture on a row stands at its
  level, and the seat count gives each row with the seats on it and the seats its width has room
  for (LVL-43).

## For agents

- `rooms[].rake` (optional): `{ "front": <wall id>, "rows": <whole number>, "rowDepth": <m>,
  "rise": <m>, "start": <m, optional> }`. The rows run along `front`, one of the room's boundary
  walls, the first nearest it, after `start` metres of flat floor from its face. The first row
  stands on the room's floor (with its `floorOffset`), each row behind it one `rise` higher, and
  the floor behind the last row at the last row's level. Set it with `grid_set` (`set: { rake:
  {...} }`), take it off with `unset: ["rake"]`. A room without it reads as before.
- `grid_measure what=seats` adds a line per raked room and per row: the row's level above its
  storey's floor, its depth, its width, the seats on it (the furniture whose middle stands on it)
  and the seats its width has room for at Grid's 0.6 m a seat; the data gains `rakes` (`room`,
  `floor`, `front`, `rows` of `row`, `level`, `depth`, `width`, `seats`, `roomFor`, and the
  totals `seats` and `roomFor`), only when a room is raked.
- `buildFloorPlan` gives `rakeEdges` (`room`, `row`, `from`, `to`, `rise`), drawn as steps
  (`data-part="rake-step"`). `buildScene` gives `rakes` (`SceneRake`: `roomId`, `name`, `blocks` as a stair's), and an item
  on a row stands at the row's level; the section's `floor` part of a raked room holds the rows
  cut along the line. The GLB and OBJ name them `rake_<room id>`, in the GLB with the room's floors.
- New codes `room/rake-front` (`worth-a-look`): the rake's front is not a wall of the room, so
  its rows are not drawn; `room/rake-deep` (`worth-a-look`): the rows reach deeper into the room
  than it is from its front wall, and the rows past its back are not drawn.
- Rooms text has no words for a rake yet: `grid describe --as rooms` gives a raked room's floor as raw lines, which keep it.

## Codes

| `room/rake-front` | {thing} states a raked floor along a wall that is not its own | the id of one of the room's walls as the rake's front |
| `room/rake-deep` | {thing} has more rows than its depth holds | rows that fit in the room from its front wall |
