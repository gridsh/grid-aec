# LVL-53: spot levels on a room's floor, a sloping floor under a level ceiling

## Outcome

A person surveying an old building records that a wet room's floor falls 40 mm from its door to
its drain. Today the only way to say so is a `floorOffset`, which lifts or sinks the whole room,
so the door gets a 40 mm step that is not there and the access measure counts it. Now a room
states spot levels on its floor (`spotLevels`, each a point of the plan and its level); Grid takes
the one even plane through them, reads the floor's level at each door from that plane, and draws
or counts a step only where the two floors really differ there. The ceiling stays level over the
sloping floor, so the room's height runs from its least to its most, and `grid describe` says so.

## Design

- Schema: `spotLevels` on a room (`RoomSchema`), two or more of VEW-86's `{ at, level, label }`,
  each level in metres above (+) or below (-) the room's own floor level (its storey's floor plus
  any `floorOffset`). Optional and never defaulted (version 1). It belongs to LVL-7's floor offset,
  so no new convention number. A file in other units scales them (`types/units.ts`).
- New module `packages/floorplan/src/geometry/floorFall.ts`: the plane (least squares, through
  CNT-49's `fitGradient`, exported from `groundSurface.ts`), the floor's level at a point
  (`roomFloorLevelAt`), at a door (`openingFloorLevel`), its lowest and highest over the room's
  outline (`roomFloorRange`), and its checks: `room/spot-off-plane` (the spots do not lie on one
  plane, by more than `sameFloorLevel`) and `room/spot-outside` (a spot outside the room's outline).
  No new tolerance: `sameFloorLevel` and `noLength` say it.
- Small hooks: `steps.ts` compares the two floors' levels at the middle of each way through instead
  of their offsets; `rules/graph.ts` `levelsAcross` takes the door's middle the same way; the CLI's
  access measure and brief lines read the floor at the entrance door from the plane; `validate.ts`
  adds the checks after the level checks; `describe/facts.ts` and `card.ts` say the fall and the
  height under the level ceiling.
- Not here: rooms text (`packages/floorplan/src/rooms` is another change's), the drawing's spot
  marks and the 3D floor's tilt. A move or a copy of the room does not carry its spots yet.

## Done

- `geometry/__tests__/floorFall.test.ts`: a 40 mm fall to a drain with the door at 0 gives no
  step at the door, where the same fall as a `floorOffset` gives one; a room with a fall whose door
  edge stands 40 mm below its neighbour gives a 40 mm step; three spots give the plane through
  them, four off one plane give `room/spot-off-plane`, a spot outside gives `room/spot-outside`;
  the range and heights under a level ceiling.
- The access measure (`quantities/__tests__`) counts no step for the fall.
- `changes/LVL-53.md`, `docs/plan-file.md`, catalogue entries and the code table rows.
- Typecheck, lint, build, touched test folders, ownWords, tolerances and contract tests.
