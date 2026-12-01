# CMD-95: describe groups repeated openings, columns and bays

## Outcome

A plan with sixty dock doors, a hundred and eleven columns or two sizes of parking bay is described
in a few lines, not one line per part or one 6,000-character line. For a person:
"60 doors 3 m wide to outside, S side at 3.99 m centres", "111 columns of 0.4 × 0.4 m on a grid of
12 by 9 at 6 × 6 m centres" and "By size: 120 of 2.5 × 5 m, 80 of 3.5 × 15 m". For an agent the same
groups come with their ids as runs (`d1-d60`), so every part can still be named. Parts that do not
repeat, and plans with fewer than a handful alike, read exactly as before.

## Design

- `packages/cli/src/describe/grouped.ts` (new) holds the grouping and no words: `groupAlike` (parts
  with one key, in order of first appearance; a group below `describeGroupLeast` is given back one by
  one), `evenSpacing` (centres equal within `describeCentreEven`), `groupColumns` (by shape, size and
  room; where they stand as a grid, a row or a span), `openingCentre` and `idRuns`.
- `card.ts` calls it from three places only: a room's openings, a wall's openings, and a floor's
  columns; the person's and the agent's forms each word the group. Bays: `facts.ts` adds the bays'
  sizes (`sizes`) through `baySizes` in `grouped.ts`, worded in `personParking` and `agentParking`.
- Two entries in the tolerance table and in `docs/tolerances.md`: `describeGroupLeast` (4 alike) and
  `describeCentreEven` (0.02 m).
- Words in `en.ts` and `es.ts`. The person's form never shows an id.
- Decision: openings are alike when type, width, side of the room and what is beyond match (sill and
  height are not asked); the spacing is said only when every gap is equal.

## Done

- `describe/__tests__/grouped.test.ts`: sixty doors on one side, columns on a grid, a span and a row,
  two bay sizes, a group below the least left as before, the agent's ids as runs, a wall's openings.
- The existing describe, tolerances, ownWords and contract tests pass; typecheck, lint and build pass.
