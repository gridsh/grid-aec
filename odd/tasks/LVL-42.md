# LVL-42: split half-decks, each half over the same half below

## Outcome

A building whose levels are staggered half-decks (a split-level car park, a split-level house,
a stepped section) can be drawn as half floors: each half a floor of its own, a half level up
from the other (`level 0.5`, `elevation 1.45`). Today two things go wrong once it is drawn.

- A stair or lift shaft drawn as a room on each half is set against the stair or shaft on the
  next floor in `level` order, which is the other half. So the two cores of a car park, one on
  each half, are named out of line on every floor (`room/stair-out-of-line`,
  `room/lift-out-of-line`), no stair joins one deck to the deck under it, and the way out of every
  deck above the ground is "not checked: no stair joins it to the ground floor".
- A wall or a column that rises `through` floors stands on every floor between, in `level`
  order, including the halves it does not serve: the core of the west half floats beside each
  east deck, so the east decks' outlines reach over the west half and are set against it, out of
  line, with walls past the floor over them.

When this is done, each half is set against the same half below it:

- The stair rooms and lift shafts of a floor are set against those on the floors it stands over:
  the nearest lower level holding a floor under it, skipping a level that holds only the other
  half. A floor with no floor under it at all (the lower half of a split level, a half level up
  beside the ground floor) has nothing to line up with and its stair is not named out of line.
  A plan with one floor per level, every floor over the one below, reads exactly as before.
- A wall or a column that rises `through` floors stands on its own floor, on the floor it rises
  through, and on each floor between that stands over its own floor, down floor by floor: the
  halves it serves, not the other half.

So the half-deck car park written as half floors checks with one split-level note and no false
out-of-line, and its cores join each deck to the deck under it.

Not in this change: a `split east 1.45` line in rooms text, or a floor field for it (the rooms
text compiler is another change's; a new convention needs a number from whoever coordinates);
a raised deck drawn as a suspended slab rather than solid down; a ramp between the halves as a
way through. Rooms text copies a room that rises `through` floors onto every floor written after
it, so the docs say to write each half's floors together for its cores to rise up that half.

## Design

- New `packages/floorplan/src/geometry/halves.ts` (LVL-42): which floors a floor stands over.
  A floor's footprint is the box round the centre lines of its own walls (not walls that rise
  through it from below) and its stated outline. A floor stands over another when the two boxes
  overlap by more than `stackShift` and the thicker of the two floors' thickest walls each way:
  two halves of a split level meet at the wall between them, and neither is under the other
  (the same reading LVL-11 gives outlines). `floorsUnder(plan, floor)` gives the floors at the
  nearest lower level it stands over; a floor with no footprint (only walls rising through it)
  is taken to stand over every floor, so nothing changes for it. `standsOverFloor(plan, floor,
  base)` follows `floorsUnder` down to say whether a floor is in `base`'s stack. Worked out once
  per plan (a `WeakMap`), from the plan's own walls only, so the slices, which read through
  walls, do not feed it.
  - Boxes, not outlines: the slices that give outlines read the walls through floors, which read
    this. Two halves that interlock as an L have overlapping boxes and are read as today; said in
    the docs.
- `packages/floorplan/src/geometry/floorJoins.ts`: the stair and lift rooms of each floor are set
  against those on `floorsUnder` it, not on the next level; floors of one level that stand over
  the same floors are taken together, as a level was before. Out-of-line and shifted pairs come
  from those pairs. A floor with nothing under it is set against nothing.
- `packages/floorplan/src/geometry/through.ts`: `wallFloorIds` keeps a floor between the part's
  own and its `through` floor only when it stands over the part's own floor (`standsOverFloor`).
  Columns read the same function.
- No new tolerance (`stackShift` and the walls' thickness), no new message code, no new
  convention, no schema field. Words: none new; existing notes simply stop firing.
- Docs: `docs/plan-file.md` (walls through floors; stairs that join two floors), `docs/rooms-first.md`
  if it says how `through` rises (write each half's floors together). Fragment `changes/LVL-42.md`.
- Decided: a floor of a half level with nothing under it has no stair below to line up with, and
  its stair is not named; LVL-11 already says the split level once.

## Done

- `geometry/__tests__/halfDecks.test.ts` (new), on a two-core car park of half floors, built as a
  plan file:
  - no `room/stair-out-of-line` or `room/lift-out-of-line`; the stair rooms join each deck to the
    deck under it (`floorJoins`); a core moved on one deck is still out of line;
  - a stair core of walls `through` the top west half stands on the west halves only
    (`wallFloorIds`), so no east deck is out of line and the plan gives one `floor/split-level`;
  - a plain two-storey house with a stair room and a wall through floors reads as before.
- Tests in `geometry/__tests__` for stairs, line-up, split levels and through walls still pass.
- Checks: typecheck, lint, build, vitest on `packages/floorplan/src/geometry` plus ownWords,
  tolerances and the result contract, scoreboard (no figure written).
