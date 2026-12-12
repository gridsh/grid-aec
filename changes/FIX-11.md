# 2026-12-12: the library's compileRooms keeps the layers of every buildup line (FIX-11)

## For people

- Rooms text written with the library's `compileRooms` now keeps each `buildup` line's layers in the plan file it gives back, in order, with their thicknesses and kinds, as `grid_write_rooms` already did. A script no longer has to read its own rooms text again and put the build-ups back by hand before the types sheet and the take-off (FIX-11).

## For agents

- `compileRooms(text)` answers a `file` that holds `buildUps` (every `buildup` line's id, name and layers, in order) beside the walls, slabs and roofs that name them. `grid_write_rooms` and `grid_describe` with `as` `rooms` are unchanged: text, plan and text again give the same `buildup` lines.
- No new code in the record.
