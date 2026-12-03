# CNT-76: a floor's elevation as a field for find and count

## Outcome

An agent can list, find and count floors by the level they stand at. `grid_fields` lists three
fields of a floor: `elevation` (its finished floor level in metres from the plan's datum),
`height above ground` (how far that stands over the ground under its building, negative below it)
and `freeboard` (how far it stands above the highest flood level the site names, none when the
site names none). `grid_find` and `grid_count` take them in conditions (`freeboard < 0`,
`elevation >= 10`), sums and groups. No agent has to write a level into a room's name to show it.

The site plan (`grid_view kind=site`, `grid draw --site`) writes each building's tag with its
name and the finished floor level of its ground floor, beside its storeys and height.

## Design

- `packages/cli/src/quantities/query.ts`: three entries in `GRID_FIELDS` for floors, and one
  lazily worked-out map (`floorLevels`) built from `floorElevations`, `groundLevel` and
  `floodDatum`, the readers every other level in Grid goes through. Nothing new is measured.
  A fact of the person's own named `elevation` is still asked as `properties.elevation`.
- `packages/floorplan/src/geometry/sitePlan.ts`: `SitePlanBuilding.floorLevel`, the level of the
  building's ground floor (`groundFloorOf`), null when it has none. The viewer's `buildingWords`
  adds it with the message `drawing.site.floorLevel` (English and Spanish).
- No schema change, no new tolerance, no new message code.

## Done

- `quantities/__tests__/floorLevels.test.ts`: the fields are listed for floors only, give the
  stacked levels, the height over a stated ground and the freeboard, find floors by them, and
  give none when no flood level is named.
- `geometry/__tests__/sitePlan.test.ts` and the viewer's `sitePlan.test.ts`: a building's floor
  level, and the words on the picture.
- typecheck, lint, build, the tolerances, ownWords and contract tests, and the scoreboard.
