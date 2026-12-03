# 2026-12-01: split half-decks, each half set against the same half below (LVL-42)

## For people

- A building of staggered half-decks, such as a split-level car park or a split-level house,
  drawn as half floors (each half a floor of its own, a half level up from the other) no longer
  gets false notes. The stair and lift drawn as rooms on each half are lined up with those on the
  same half below, not with the other half beside them, so they join each deck to the deck under it
  and the way out of each deck is followed down its own stair. A wall or a column that rises
  `through` floors stands only on the halves it serves, never floating beside the other half, so
  that half is no longer said to be out of line. In rooms text, write one half's floors together,
  then the other half's, so a core written `through` the top of its half rises up that half only
  (LVL-42).

## For agents

- No new code in the record. `room/stair-out-of-line` and `room/lift-out-of-line` (and the
  `room/stair-shifted` and `room/lift-shifted` notes) set a floor's stair rooms and shafts against
  those on the floors it stands over: the nearest lower level holding a floor under it, by the
  boxes round the floors' own walls. A floor with no floor under it, such as the lower half of a
  split level, is set against none. Where a level holds one floor over the one below, the answers
  are as before.
- A wall or a column with `through` stands on a floor between its own and its `through` floor only
  when that floor stands over its own, floor under floor. So `grid_view` of the other half, the
  sections, the 3D view, the exports and `floor/out-of-line` no longer show or read it there.
