# CNT-74: items and columns take a phase, and the diff lists their moves

## Outcome

- A fixture, a piece of furniture or a column may state `phase` (`existing`, `demolished`, `new`)
  as a wall does (C16). A refit's old bath can be marked demolished and the new one new; the
  measures, checks and counts read the building after the work, the drawing draws a demolished
  fixture dashed where it stood.
- `grid_diff` (and `grid diff`) lists each fixture and column moved, added, removed, resized,
  turned or re-phased, with the distance it moved: "WC moved 0.70 m".
- `grid_takeoff for=change` lists the fixtures and columns to be removed and the ones fitted.
- A fixture's facts of the person's own (`properties`) are already read (CNT-52); a diff lists
  a change to them too.

## Design

- `ItemSchema` and `ColumnSchema` gain an optional `phase` (C16 reads "a wall, an opening, a room,
  a fixture and a column"; no new convention number). `PHASE_FIELDS` and the sheet's
  `PHASE_COVERAGE` list the two new fields.
- `geometry/phases.ts`: `planHasPhases`, `phaseReading`, `partPhases`, `planInState`, `mergeBase`
  take items and columns. A base's fixtures and columns read in as existing.
- `buildFloorPlan`: each drawn item and column carries its phase, and those to be demolished are
  in `demolishedItems` and `demolishedColumns`, never in `items`, so every count, export and check
  that reads `items` sees the building after the work only. The viewer draws them dashed.
- Diff: two new entity types, `item` and `column`, compared by id (`diff/props.ts`), the move as
  `motion` of kind `translated` and a summary line in `diff/summary.ts`. Their change lines sort
  after rooms.
- Take-off for a change: `quantities/change.ts` adds "Fixtures to be removed" and "Fixtures fitted"
  lines (and columns) counted by kind.

## Done

- Tests: schema reads phase on an item and a column and refuses a bad one; `planInState` leaves
  out a demolished fixture; the drawing lists it apart; the diff gives "moved 0.70 m"; the
  take-off lists the fixtures removed and fitted.
- `npm run build`, `typecheck`, `lint`, the tests of the folders changed, ownWords, tolerances
  and contract tests.
