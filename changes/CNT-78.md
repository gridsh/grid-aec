# 2026-12-02: a wall type on one stretch of a wall or one room's side (CNT-78)

## For people

- A long partition can be glass beside one room and plasterboard beside the next:
  `grid_change_type` (and `grid edit type`) gives a wall type to one room's side, or to one
  stretch of a wall between the walls that meet it, and cuts the wall there (CNT-78).

## For agents

- `grid_change_type` takes `room` with `side` (a side named as `grid_move_room_side` names it), or
  `wall` with `stretch` (the n-th stretch between the walls meeting or crossing it, 1 from its
  start), with `of` wall. The wall is cut at the centre lines of the walls meeting it: the piece
  along the stretch takes the type, the others keep what the wall states, the longest piece keeps
  the wall's id and the others are new walls (`<wall>-a`, `-b`, `-c`). Rooms, their feature faces
  and bands, and doors and windows follow the pieces. The answer names each piece, its length, the
  rooms beside it and its type. `wall` without `stretch` is refused with the wall's stretches
  listed. A curved wall, a dividing line, a wall with an opening pattern and a stretch ending
  inside a door or window are refused. A new tolerance, `stretchShortest` (0.05 m). No new code in
  the record.
