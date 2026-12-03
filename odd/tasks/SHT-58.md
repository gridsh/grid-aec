# SHT-58: each flat's areas on the client sheet

## Outcome

When a plan lists its flats, the client sheet says each flat's area itself. The cover prints a
table of the flats, one row each, with the rooms in no flat (the hall, the stair, the lift)
apart as the common parts. A flat that is on two floors (a duplex) shows its area on each level
as well as its whole. Each floor page lists its rooms by flat: a flat's rooms, then that flat's
area on this floor, then the common parts the same way. No figure adds a flat to the hall and
the stair, so nobody has to type each flat's area into the intro by hand. A plan that lists no
flats prints what it printed before.

## Design

- `packages/cli/src/sheet/flatTables.ts` (new, pure): turns `PlanAreas.flats`, `notInFlats` and a
  floor's rooms into `SheetTable`s. Every figure is `planAreas`'; nothing is measured here.
  - `flatsTable(areas, units, w)`: the cover's table. One row per flat in plan order: name, its
    type and (on more than one floor) each level's area, its net as area. The common parts are
    the last row. No total: the sum of homes and common parts is the figure the sheet leaves out.
  - `floorFlatTable(floor, areas, flatOfRoom, units, w)`: the floor page's table. Rooms in a flat
    are rows with the flat's name as detail, followed by a row for the flat's area on this floor;
    then the rooms in no flat, then "Common parts". Rounding goes through `units.sum` per group, so
    the rows of a group add up to its shown area.
- `pages.ts` (hooks only): `clientBodies` uses the two when the plan lists flats. A floor holding
  a flat's room is never folded into a typical floor (the flats on it differ from floor to floor
  though its rooms may be alike), so it is added to `apart`.
- Words in `messages/en.ts`, `es.ts`, `fr.ts` (`sheet.flats*`); the English sentence counts in
  `ownWords.test.ts` follow.
- The check sheet is unchanged.

## Done

- `packages/cli/src/sheet/__tests__/flatTables.test.ts`: a two-flat floor with a hall, and a duplex.
  The cover lists the flats and common parts; a floor page groups by flat; rows add up per group;
  a plan with no flats is as before.
- vitest on `packages/cli/src/sheet`, `ownWords`, tolerances and contract tests; typecheck, lint,
  build and the scoreboard.
