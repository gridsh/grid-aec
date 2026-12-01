# 2026-12-01: a side moved for one room only, with a jog, and rooms of different sizes knocked into an L (CMD-93)

## For people

- Moving one side of a room can now move only that room's part of a wall it shares with other
  rooms on the same side: the wall is cut where the room ends and the step is closed by the wall
  there, so the hall behind the kitchen's wall keeps its size (CMD-93).
- A plain side move that grows or shrinks other rooms along the same wall now names them (CMD-93).
- Two rooms of different sizes knock into one L-shaped room wherever they share part of a wall,
  and a merge refused because two rooms share no wall names only the rooms that really share one
  with the first (CMD-93).

## For agents

- `grid_move_room_side` takes `only` (a boolean). With `only: true`, a wall of the side that runs
  on past the room is cut at the centre line of the wall meeting it where the room's side ends;
  the longest piece keeps the wall's id, the others are new walls (`<wall>-a`, `-b`, `-c`), and
  only the room's piece moves. Moving out, the walls at the cut follow; moving in, they keep their
  place. Every room whose outline would be left open takes the wall at the cut into its wall list
  between the two pieces. The answer says "Only the part of wall ... moved" with the pieces and the
  walls that close the step. Refused, with nothing written: a door or window across the cut (named),
  no wall meeting the side where it ends inside the room, a wall at the cut at an angle, or an
  outline no wall at the cut closes. On a side the room has alone, `only` moves it as before and
  says so. `by` and `to` work as before, and a refusal still gives the largest move that fits.
- Without `only`, a side move whose wall runs along other rooms on the room's own side adds a
  guess naming them ("... grew too" or "... shrank too") with the call that keeps them; the guess
  that rooms "give" or "take" the move names only rooms across the wall now.
- `grid_merge_rooms` reads the stretch two rooms share on the walls' faces as well as by the walls
  their sides name, so a side drawn as two walls in one line (a smaller room's party wall beside
  an outside wall) merges into an L. A wall that ends within the cut wall's body counts as meeting
  it, so the L's corner keeps no stub of wall. The refusal "do not share a wall" lists only rooms
  with a shared stretch, one room on each face.
- The library's `moveRoomSide` takes `only`. New tolerance `cutPieceShortest` (0.05 m). No new
  code in the record.
