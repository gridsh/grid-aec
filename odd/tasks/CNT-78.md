# CNT-78: a wall type on one stretch of a wall, or on one room's side

## Outcome

A long partition that runs past several rooms can be glass beside one room and plasterboard
beside the next. Until now a named wall type (C24) was given to a whole wall, so a partition
under two meeting rooms could take one type only.

`grid_change_type` (and `grid edit type`) gives a wall type to part of a wall:

- `room` with `side`: the stretch of wall along that side of the room, named as
  `grid_move_room_side` names a side (`north`, `east.2`, `facing <room>`, a wall id). The wall is
  cut where the walls meeting it at the ends of that side have their centre lines, so the stretch
  runs from junction to junction, and the piece along the side takes the type.
- `wall` with `stretch`: the n-th stretch of that wall, counted from its start, between the walls
  that meet or cross it. Without `stretch`, or with one the wall does not have, the call is
  refused with the wall's stretches listed, each with its length and the rooms beside it.

The other pieces keep the wall's own type and values. The answer names every piece with its
length and the type it takes. The longest piece keeps the wall's id (as a cut does in a merge),
the others are new walls; every room that named the wall names the pieces beside it, and each
door and window moves to the piece it stands in. A stretch that already is the whole wall is
given the type with no cut. The loaded plan is never changed in place: the change is a patch.

Refused, with the reason: a curved wall; a dividing line; a stretch whose end would cut through
a door or window (the answer names it); an opening pattern on the wall (its places are measured
along the whole wall); a wall given both by `parts` and by a stretch; a stretch with `of` other
than `wall`.

## Design

- `packages/cli/src/edit/wallStretch.ts` (new, its own module):
  - `wallJunctions(plan, wall)`: where along a straight wall the other walls of its floor meet or
    cross it (their centre lines), each at least the shortest stretch from its ends and from one
    another.
  - `wallStretches(survey, wall)`: the stretches between those junctions, with the rooms beside
    each.
  - `typeStretch(survey, patch, request)`: the type change's patch with the stretch cut out and
    given the type. It reuses the merge's cutting (`cutAt`, `pieceIds`, `cutWall`, `piecesBeside`
    in `edit/merge.ts`), so a piece is written as its wall's file states it (WRT-6, HND-11) and
    the longest piece keeps the wall's identity (CNT-59). The typed piece takes out its own
    thickness, height and kind where the type states them, as `changeType` does for `parts`.
- `packages/cli/src/mcp/writeTools.ts`: `grid_change_type` takes `room`, `side`, `wall` and
  `stretch`, and runs `typeStretch` after `changeType`, so a new type and its first stretch are one
  call. Only the arguments and one line of the description change.
- A new figure, the shortest stretch a cut leaves as a piece of its own (`stretchShortest`,
  5 cm, the length the merge already drops a piece below), goes into the tolerance table
  (`geometry/tolerances.ts`, `docs/tolerances.md`).
- No schema change and no new convention: a stretch with its own type is a wall of its own, which
  every reader (drawing, quantities by type, IFC, rooms text) already reads. A per-stretch field on
  one wall would need every reader taught it and a convention number.
- Rooms text is not changed (`packages/floorplan/src/rooms` is not this change's); writing a
  stretch's type in rooms text is a follow-up.

## Done

- `packages/cli/src/edit/__tests__/wallStretch.test.ts`: a partition under two meeting rooms
  takes glass beside the first by `room`/`side` and plasterboard keeps the rest; by `wall` and
  `stretch`; the rooms' outlines name the pieces and their areas do not change; a door moves to
  its piece with its place kept; a refused stretch lists the wall's stretches; a cut through a
  door, a curved wall and a dividing line are refused; a whole-wall stretch is given the type
  without a cut; the plan read before the change is unchanged.
- `npm run typecheck`, `npm run lint`, `npm run build`, vitest on `packages/cli/src/edit`,
  `packages/cli/src/mcp/__tests__/tools.test.ts`, `toolList.test.ts`, the ownWords and contract
  tests and the tolerance test; `npm run scoreboard` no worse.
- `changes/CNT-78.md`, `docs/plan-file.md` or the types page names the new arguments.
