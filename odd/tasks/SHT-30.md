# SHT-30: glazed walls drawn as curtain walls in elevation

## Outcome

A wall whose type is glazed (`glazed`, or a glass material) is drawn on a facade as glass in the
look's glass tone, divided by mullions (upright members) and transoms (cross members) at a stated
spacing, not as a blank solid wall like brick. A wall type may state its own spacing
(`mullionSpacing`, `transomSpacing`, metres); a glazed type that states none is drawn at Grid's
default. Doors and windows set in the wall are drawn over the grid as before.

## Design

- `types/floorplan.ts`: `WallTypeSchema` takes two optional positive fields, `mullionSpacing` and
  `transomSpacing`. No new convention number: they are fields of the wall type (C24).
  `grid_change_type` (`edit/types.ts`) lists them among a wall type's fields.
- `geometry/tolerances.ts` and `docs/tolerances.md`: two defaults, `curtainMullion` and
  `curtainTransom`, used where a glazed type states no spacing.
- `geometry/curtainWall.ts` (new, pure): `curtainWallOf(plan, wall)` gives the spacing of a glazed
  wall or null; `curtainGrid(face)` gives the upright members' `u` and the cross members' heights,
  set out from the face's left edge and its bottom, never on an edge, and the span each runs over
  inside the face's outline.
- `geometry/facade.ts`: a wall face of a glazed wall carries `curtain` (its two spacings): one
  small hook where the face is made.
- `viewer/picture/curtainWall.ts` (new): draws the glass fill and the members of a face with
  `curtain`; `picture/facade.ts` calls it in one place and takes the glass fill from it.
- Not drawn: curved walls (their faces are joined into one silhouette) keep the plain glass fill
  without members.

## Done

- `geometry/__tests__/curtainWall.test.ts`: spacing from the type or the default; none for a brick
  wall; members at the stated spacing; the facade face carries `curtain`.
- `viewer/picture/__tests__/curtainWall.test.ts`: a glazed wall's elevation has glass fill and
  members at the spacing; a brick wall's has neither.
- Tolerances test, `ownWords`, contract test, typecheck, lint, build.
