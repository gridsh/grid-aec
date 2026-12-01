# CMD-93: a side moved for one room only, with a jog, and rooms of different sizes knocked into an L

## Outcome

An agent asked to make the kitchen 1 m longer, where the kitchen's side is one wall it shares with
the hall beside it, moves only the kitchen's part: `grid_move_room_side` with `only: true` cuts the
wall where the kitchen's side ends, moves that part, and the walls at the cut close the step
between the moved part and the part left standing, a jog. The hall keeps its size, the rooms
across the wall take the change only where they face the kitchen, and nothing else in the plan
is written again, so a rename another agent made in the meantime is kept. Without `only`, the
answer of a move that grows or shrinks other rooms on the same side of the wall names them and
says how `only` keeps them as they are, so an agent is never left to rewrite the whole plan with
`grid_write_rooms` to undo it.

An agent asked to knock a 6 x 6 m room and a 2.5 x 6 m room into one gets one L-shaped room
whenever the two rooms truly share a stretch of wall, whether that stretch is all of a side or
part of one, even where the rooms text compiler drew the larger room's side as two walls in one
line. When two rooms share no wall, the refusal says so plainly and names only the rooms that
share a stretch of wall with the first room, one on each face; it never names the second room as
sharing a wall in the same sentence that says it shares none.

## Design

- `packages/cli/src/edit/jog.ts` (new), the logic of both, kept out of the side move and the merge
  so the edits other branches change take only small hooks:
  - `faceSpan(room, wall)`: where a room's outline runs along a straight wall's face, from its
    edges that lie on that face, whichever wall in line with it the outline names, clipped to the
    wall's own length. The merge reads a room's span on a wall through it when no edge names the
    wall (`spanOn` falls back to it), so two walls in one line (the compiler's `ext-north-2` beside
    `w-b-a`) no longer hide a shared stretch.
  - `sharedStretches(survey, a, b)`: each wall the two rooms share, with the stretch where one is
    on each face; `roomsSharingWall(survey, a)`: the rooms that share a stretch with it, for the
    refusal. `mergeRooms` uses both in place of its own loop and its boundary-only list.
  - `onlyThisRoom(survey, room, side)`: the move of one room's part of its side, as a function of
    the distance, so `sideMoveThatFits` can try distances without cutting again. Steps, made one
    patch with `thenPatch` (`sequence.ts`), as `convert.ts` makes its steps one:
    1. Cut: each wall of the side that runs on past the room is cut at the centre line of the wall
       that meets it where the room's side ends (`cutAt`), into pieces with `pieceIds` and
       `cutWall`, as a merge cuts a wall. Every room that named it names the pieces beside it
       (`piecesBeside`); its openings go to the piece they stand in, and one across a cut is
       refused by name. A side that is the room's alone is moved as before.
    2. Move: `moveRoomSide` on the plan after the cut, naming the room's own piece, with one hook:
       `stay`, the walls that end at a cut, which keep their place on an inward move (they become
       the jog, and a room beyond the cut still closes on them) and follow on an outward move.
    3. Jog: each room whose wall list now has two walls in a row that no longer meet takes, between
       them, the wall at the cut that meets both. A room left with no such wall is refused, so
       nothing is half done. A wall at a cut that meets the side at an angle is refused: the jog is
       square.
  - Every sentence goes through the message files (`edit.jog.*`, `edit.merge.*`), in English and
    in the draft translations that need every key.
- `edit/edits.ts`: `moveRoomSide` takes an optional `hooks` (`stay`) and, without `only`, names the
  rooms on the same side of the moved wall that grow or shrink with it (`sameSideRooms` in
  `jog.ts`), with the call that keeps them.
- `edit/fit.ts`: `sideMoveThatFits` takes `only`, and moves through `onlyThisRoom` when it is set.
- `edit/merge.ts`: `spanOn` falls back to `faceSpan`; `cutAt` takes a wall that ends within the cut
  wall's body as meeting it, so a cut at the corner of an L leaves no stub of wall in the room;
  the shared stretches and the refusal's list come from `jog.ts`.
- `mcp/writeTools.ts`: `grid_move_room_side` gains `only` (a boolean) and says when to use it; the
  merge tool's description says an L is made. `api/index.ts`'s `moveRoomSide` takes `only` too.
- Decisions: the moved piece's id follows `pieceIds` (the longest piece keeps the wall's id and
  identity), as every cut wall in Grid does. `only` on a side the room has alone is the plain move,
  said so, never a refusal. Moves that grow other rooms stay allowed without `only` (it is what
  "go out 3 m at the back, full width" means); the answer names those rooms instead.

## Done

- `packages/cli/src/edit/__tests__/onlyThisRoom.test.ts`: a kitchen and a hall on one side of one
  wall, a living room across it. `only: true` out and in: the hall's area is unchanged, the
  kitchen's grows or shrinks by the move, the living room changes only by the kitchen's stretch;
  the wall is cut into pieces, the jog wall is in the living room's list, and the plan checks
  clean. A cross at the cut (a wall on each face) moves out and in. A door across the cut is
  refused by name. `only` on a side the room has alone moves as before. Without `only`, the answer
  names the hall. `to` with `only` gives the inside size asked.
- `packages/cli/src/edit/__tests__/mergeShared.test.ts` (or a new `mergeL.test.ts`): a 6 x 6 and a
  2.5 x 6 room written as rooms text, side by side and at a corner, merge into one room with the
  summed area and no stub wall; two rooms that share no wall are refused naming only the rooms
  that truly share one.
- `npm run typecheck`, `npm run lint`, `npm run build`, the edit and tool tests, the message
  tests, `ownWords` and the contract test, and `npm run scoreboard` with no count worse.
