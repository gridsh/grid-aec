# 2026-12-13: the library's compileRooms keeps everything grid_write_rooms keeps (FIX-13)

## For people

- Rooms text written with the library's `compileRooms` now keeps its colours (`palettes`) and stages, and the other lines a rooms text states (taped lengths, marks, accessible rooms and routes, opening patterns), in the plan file it gives back, the same plan `grid_write_rooms` writes from the same text. A script no longer loses them between the text and the file (FIX-13).

## For agents

- `compileRooms(text)` and `grid_write_rooms` write the plan file from one list of keys, `ROOMS_TEXT_KEYS` in the floorplan package's rooms code, so a key the rooms compiler learns to write is kept by both. The two plan files for one text are equal. `describePlan` with `as` `rooms` gives the text's `colours` and `stage` lines back unchanged.
- No new code in the record.
