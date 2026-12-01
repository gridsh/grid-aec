# LVL-43: a raked floor, in rows

## Outcome

A room can have a raked, tiered floor: a lecture hall, a small cinema, a chapel gallery, the
seating of a library's reading steps. Today an agent that wants one draws a room per row and
raises each by hand with its `floorOffset`, so twelve rows are twelve rooms, twelve walls of
dividing lines and twelve offsets, and the hall is no longer one room.

When this is done, a room states its rake in one field:

```json
"rake": { "front": "w-stage", "rows": 12, "rowDepth": 0.9, "rise": 0.15 }
```

- `front`: a wall of the room's boundary; the rows run along it, the first row nearest it.
- `rows`, `rowDepth`, `rise`: how many rows, how deep each is and how much each stands above the
  one in front, in metres.
- `start` (optional): the flat floor between the front wall's face and the first row, in metres.

The first row stands on the room's floor (its `floorOffset`, if any); each row behind it stands
one `rise` higher; the floor behind the last row stays at the last row's level. The room stays
one room: it is measured, named, numbered and checked as one.

- The section cuts the stepped floor: a solid stair of rows from the room's floor up.
- The 3D view, the stills and the GLB and OBJ files stand the rows as blocks on the room's floor,
  as a stair's treads are stood, and an item on a row stands on that row.
- `grid_measure what=seats` gives each raked room's rows: the level, depth and width of each row,
  the seats the furniture on it gives, and how many seats of Grid's seat width the row is wide
  enough for.
- The check names a rake whose front is not a wall of its room, and rows deeper than the room
  from that wall.
- `grid_set` sets and unsets `rake` (it reads the room schema, so it needs no change).

- The plan draws the front edge of each row that steps up, as a step (`rakeEdges`).

A room without `rake` reads exactly as before.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `RoomSchema` gains an optional `rake`
  (`RakeSchema`: `front`, `rows` a whole number from 1, `rowDepth` and `rise` positive, `start`
  not negative). No new convention: it is one more optional field of a room, next to LVL-7's
  `floorOffset`, never defaulted, so an old plan gains no key.
- New `packages/floorplan/src/geometry/rake.ts`: the worked-out rake of a room (`roomRake`): the
  front wall's face on the room's side, the way into the room, each row's band of depth, its level
  above the room's floor, its footprint (the band cut to the room's shape) and its width along the
  front; the depth of the room from the front face; and `rakeLevelAt` (the floor's level at a
  point of the room, for items). Its faults (`rakeIssues`) as two new codes,
  `room/rake-front` and `room/rake-deep`, wired into the validation beside the level checks.
  A curved front wall is read by its chord.
- `section.ts`: a raked room's floor part is the rows cut along the line (each row's footprint
  crossed by the line, solid from the room's floor to the row's level), so the section shows the
  steps; the room's floor level stays its front.
- `scene3d.ts`: `Scene3D.rakes`, one `SceneRake` per raked room (its rows as blocks, as a
  stair's), and items lifted to the row they stand on. The viewer's `Storey3D.tsx` draws them with
  the stair's block geometry; `gltf.ts` and `obj.ts` write them with the stair mesh.
- `packages/cli/src/quantities/seats.ts`: the seat count gains each raked room's rows, the items
  on each row by the middle of their footprint, and the row's width over `SEATING.seatWidth`
  (Grid's own reading, already there) as the seats it has room for. `readTools.ts` words it in the
  seats answer.
- Messages in `en.ts` (and `es.ts`), catalogue entries in `catalogue.ts`, the plan-file page in
  `docs/plan-file.md`, the fragment `changes/LVL-43.md`.
- No new figure: the rows are capped by the schema's parts limit, the depth check uses the
  tolerance table's `wallContact`, and the seats a row has room for use the seat count's own
  `SEATING.seatWidth`. No figure is read from a building code.
- `floorplan.ts` gives `rakeEdges` (the front edge of each row that steps up) and the viewer's
  `scene.ts` draws them as steps are drawn.
- Left out on purpose: a rooms-text line (the rooms compiler belongs to another change; a raked
  room reads back as raw lines, which keep it), sight lines and a curved (fan-shaped) rake.

## Done

- `geometry/__tests__/rake.test.ts`: rows, levels, footprints and widths of a rectangular hall,
  a start, an offset room, a fault for a wrong front and for rows too deep; `rakeLevelAt`.
- `section` test: a line through a raked hall cuts a stepped floor part with the rows' levels.
- `scene3d` test: a raked room gives one `SceneRake` with a block per row at the right heights,
  and an item on the top row stands at its level.
- `seats` test: rows with their widths, seats counted per row and room for.
- `schema` round trip: a plan without `rake` is unchanged; one with it reads back the same.
- Checks: typecheck, lint, build, the touched folders' tests, ownWords, tolerances and contract
  tests, scoreboard (no count worse).
