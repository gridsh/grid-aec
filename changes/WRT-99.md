# 2026-12-01: a garage given another use says what it leaves behind (WRT-99)

## For people

- Renaming a garage to a room people use, a home gym say, now names the garage or roller doors
  still in its walls, the step from the garage slab beside it and the wall to that garage, and says
  the room counts in the living area under air now. Nothing is taken out for you (WRT-99).

## For agents

- `grid_rename_room`, given a room used as parking another use, adds a sentence naming its vehicle
  doors (kind `garage` or `roller`, with their widths) and one for each parking room that shares a
  wall with it (the step between their `floorOffset`s and the wall's id), and `converted.fromParking`
  (`vehicleDoors`: ids, `garages`: `room`, `walls`, `step` in metres, positive when the room stands
  above that garage). No new code in the record.
