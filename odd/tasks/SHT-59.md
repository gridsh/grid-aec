# SHT-59: terrace houses told apart in elevation

## Outcome

A row of houses drawn on shared floors, with separating walls between them (C23), no longer
reads as one block under one roof in elevation. On each facade, where a separating wall meets
the side's face and stands on every floor seen there, a party wall line is drawn up the facade
from its foot, through the roof, to the top of the roof over that line, so each house's front
and roof read as its own. Where the top floor states a `parapet`, the party wall rises past the
roof by that much as an upstand, seen as a face of its own, so the silhouette steps up at
each one. A plan with no separating wall draws exactly as before.

## Design

- `packages/floorplan/src/geometry/facadePartyWalls.ts`, a module of its own: from the plan,
  the faces the facade already worked out, its way and its across, it finds the separating
  walls (not virtual, not curved) that run toward the side and whose end lies on an edge of
  the floor's outline facing the side (within the thickest wall of the floor, as a wall's face
  is found). They are grouped by where they stand across the facade (within the wall's
  thickness). A group is drawn when every floor with a wall face across that point has one of
  them: carried up the facade, not a stack of flats' walls that stop short of the roof.
- The line runs from the lowest of those floors' faces at that point to the highest point of
  their faces there (the roof's top over the line: the ridge on a pitched roof, the roof or its
  parapet on a flat one), read from the faces' outlines, so nothing is worked out again.
- An upstand, where the top floor of the group states `parapet` (LVL-4's field, which a
  sloped roof otherwise leaves unused): a face of kind `parapet` for the party wall, as wide
  across as the wall, from the roof's lowest point over the line to its highest plus the
  parapet, drawn right after that floor's roof faces, so the silhouette and the parapet level
  mark take it. No new schema field: a new convention is not this change's to take.
- `Facade.partyWalls` (left out when there is none): each line's walls, its centre and width
  across, its foot and its top, and the upstand's top when there is one.
- `packages/viewer/src/picture/facade.ts` draws each line over the faces, at the front's line
  weight, before the ground covers what is under it (`facade-party-wall`).
- Hook in `facade.ts`: one call before the facade is returned.
- Decision: a roof per house is the roof drawn divided at each party wall, not a roof shape
  worked out for each house; the floor's roof stays the one the plan states.

## Done

- `packages/floorplan/src/geometry/__tests__/facadePartyWalls.test.ts`: a terrace of three
  houses on two floors under a gable roof has two party lines on its front and its back, none
  on its ends, each from the ground floor to the ridge; with a parapet stated each is an
  upstand face that raises the silhouette; a plan with no separating wall has none; a
  separating wall on the ground floor alone, under a floor without one, draws none.
- `packages/viewer/src/picture/__tests__/facadePartyWalls.test.ts`: the lines are drawn.
- Changelog fragment `changes/SHT-59.md`, the facade's page in `docs/`.
- ownWords, tolerances, contract tests; typecheck, lint, build, scoreboard.
