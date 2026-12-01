# SHT-39: show how each window and door opens in elevation

## Outcome

A facade drawn from a plan shows how every window and door opens, with the usual marks of an
elevation: dashed hinge triangles on casements and door leaves (the point on the hinged side),
a dashed zigzag across the panels of a folding door, arrows on the panels of a sliding window or
door and on a pocket door, an upward arrow on a roller or garage door. Single, double, sliding,
fixed and high-level windows and the kinds of door no longer read as plain rectangles. A fixed
window, a doorless opening, a window with no kind stated and a door that states neither kind nor
hinge keep their drawing as it was.

## Design

- `packages/floorplan/src/geometry/facadeOpenings.ts`: works the marks out in the wall's terms from
  the same ranges `openingParts` uses for the 3D leaves and sashes, then takes them onto the
  facade through two functions (`u` along, `z` up). Each mark is a kind and polylines in `[u, z]`.
- `facade.ts` (core): `FacadeOpening.marks`, set beside the window's parts in one place, through
  `openingMarksSeen`, which maps a place along the wall to `u` as `windowSeen` does.
- `packages/viewer/src/picture/facadeOpeningMarks.ts` draws the marks; `picture/facade.ts` has
  one import and one line after the openings. Hinge and fold marks take the look's dash for what
  lies above the cut; arrows are solid; all take the elevation opening line width.
- Decisions: both leaves of a pair are hinged at their outer edges; a sliding pair gets an arrow
  on each panel pointing apart; a roller and a garage door share the upward arrow; no new
  tolerance (arrowhead proportions are drawing shapes, not checks).

## Done

- `packages/viewer/src/picture/__tests__/facadeOpeningMarks.test.ts`: each kind's mark, none for
  fixed, plain, undecided and doorless, dashes, hinge side and pair, marks inside their opening,
  the technical look.
- Existing facade tests, ownWords, tolerances and contract tests, typecheck, lint and build.
