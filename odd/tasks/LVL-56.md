# LVL-56: a floor inside the roof below it is a loft under that roof, or Grid says why not

## Outcome

A cabin's ground floor states a gable roof; its sleeping loft is written as a floor of its own at
an elevation inside that gable, with walls 2.7 m high. Today the loft stands out of the gable as a
2.7 m box with Grid's flat roof on it, the gable has a hole where the loft stands, and the check
only says the loft sits back from the floor below all round.

When this is done:

- A floor that states its elevation at a level inside the sloped roof of a floor below it (above that floor's level,
  under its ridge), in the same building, stating no roof of its own, with every solid wall under
  that roof, is read as a loft under it. Its walls and its rooms' ceilings are cut to the roof
  below, as that floor's own are: the walls stop under the slopes, the rooms' headroom is measured
  under them. The roof below is laid whole over the loft, and the loft has no roof of its own, in
  3D, in sections, in elevations and in every export.
- The check says so once (`floor/loft-in-roof`, in place of "a part floor set back"): the floor
  is read as a loft under the roof of the floor below, with its eaves and ridge over the loft's
  floor. The walls of the floor below are not said to rise past the loft's floor: they are its
  gable ends.
- A floor inside that roof that is not read as a loft (it states a roof of its own, or a wall of
  it stands past the roof's eaves) is said with why, its level and the ridge's
  (`floor/in-roof-below`), and stands as before.
- A plan with no sloped roof under another floor reads as before.

## Design

- New module `packages/floorplan/src/geometry/loftUnderRoof.ts`: `loftUnderRoof(plan, floor)`
  finds the nearest floor below in the same building whose sloped roof the floor's level lies
  inside, its levels stacked from the floors under it alone (`stackBuildings` with each one's
  `tallestDrawnWall`), so reading the loft never reads its own height and nothing recurses into
  `floorElevations`. It reads the floor as a loft (the roof below lowered by the step between the
  levels: planes, top, wings and dormers; the rooflights, overhang and parts stay the lower
  floor's) or refuses it with why. `loftIssues` words both for the check.
- Small hooks in shared files: `roofs.ts` (`shapeOf`): a floor stating no roof takes its loft
  reading's shape, so every reader of `floorRoofShape` (walls' tops, ceilings, headroom, sections,
  the IFC) cuts the loft to it. `envelope.ts`: the roof below does not take a loft's outline off,
  and a loft lays no roof of its own (`loft` on its envelope). `stacking.ts`: a loft is not set
  against the floor whose roof it is under (no set-back, no walls past its floor). `validate.ts`:
  `loftIssues` on the whole plan.
- Two new codes, in the catalogue, `en.ts` and `es.ts`, the contract's table through the fragment.
  No new tolerance (`sameFloorLevel` and `gap` are reused), no new convention, no schema change.

## Done

- Tests in `packages/floorplan/src/geometry/__tests__/loftUnderRoof.test.ts` on a cabin: the loft
  read, its walls' peaks under the gable, the building's roof at the ridge, the ground floor's roof
  whole and the loft's none, a section with no wall above the roof, the check's note in place of
  the set-back; the refusals (own roof, a wall past the eaves) naming the ridge; a loft over the
  ridge and a plan with no roof unchanged.
- Typecheck, lint, build, the touched folders' tests, ownWords, tolerances and the contract test,
  the scoreboard no worse.
