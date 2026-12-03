# LVL-57: a sloping ceiling

## Outcome

A room's ceiling can slope. Today a ceiling is flat at the room's height (with lowered zones
under it), and only a roof the floor states can give a room a sloping ceiling: an attic's raked
ceiling, a mono-pitch extension's ceiling under a flat roof, a vaulted living room under a pitched
roof whose ceiling follows its own line all had to be drawn flat or not at all.

When this is done, a room's `ceiling` states its slope in one field, by heights over its floor:

```json
"ceiling": { "slope": [ { "at": [0, 0], "height": 2.4 }, { "at": [0, 4], "height": 3.6 } ] }
```

- Two marks: the ceiling rises steadily from the first mark's height to the second's along the
  line between them, and is level square to it.
- Three marks: the ceiling is the plane through the three.
- Heights are metres from the room's floor, as a lowered zone's are. The ceiling is the slope,
  never higher than the room's stated `height` when it states one (a flat top over a raked
  ceiling), and never higher than the roof its floor states. Lowered zones stay under it.

Every reader that reads a ceiling reads the slope:

- room volume (`grid_measure what=volume`): the air under the slope, plane by plane;
- the headroom figures: the floor by headroom band (`grid_areas`, the French and local areas that
  read them), the lowest and highest height over the room (`grid_measure what=room`);
- sections (`grid_view kind=section`): the room's height is its highest under the slope, its
  ceiling line is given and drawn along the cut, and its headroom bands are given along the line;
- 3D (`sceneInterior`): the ceiling is drawn as a tilted surface, flat where it meets its cap;
- describe: a sloping ceiling is said with its lowest and highest height.

## Design

- Schema (`types/floorplan.ts`): `CeilingSlopeSchema`, two or three marks `{ at, height }` on
  `CeilingSchema.slope`. Refused: two marks at one point, three in one line on the plan (by the
  existing `samePoint` tolerance). Convention C36 in the header. `planDescriptions` entries.
- `geometry/ceilingSlope.ts` (new, the only geometry of it): `ceilingSlopePlane` (the marks as
  a plane, heights above the room's floor), `roomCeilingPlane`, `slopeAtLeast` (the floor with at
  least a height under the slope), `planeCorners` (the corners where each of several planes is
  lowest, moved out of `volumes.ts`, so volumes and headroom read the same corners).
- Hooks, each small: `volumes.ts` adds the slope as one more bounding plane and keeps the air
  off where the slope meets the floor; `roofs.ts`'s `roomHeadroom` cuts each band to the slope
  and reads lowest and highest at the slope's corners; `envelope.ts`'s `roomCeiling` gives
  sloped pieces their `plane`; `interior.ts` carries it to the 3D view, and linings stop at the
  slope; `section.ts` gives the room's height, its `ceiling` line and its headroom bands on the
  line; the viewer draws the ceiling line in a section and the tilted ceiling in 3D.
- CLI: `roomHeight` answers `ceiling` (lowest to highest) for a sloping ceiling; the headroom of
  `grid_areas` is given for a room with a sloping ceiling as for one under a roof; describe says
  the slope (person and agent forms).
- Decisions: a stated `height` with a slope caps it, rather than being refused, so a raked
  ceiling with a flat top is one room; the slope is not capped by the storey's clear height (a
  stated height is not either); a room's single height (`roomHeight`, the section's label) is
  its highest, as under a roof. The IFC writes a sloped ceiling piece flat at its highest
  (`IfcCovering` slabs are flat today); the GLB and OBJ read the scene, not the interior.
- No rooms text (a later bundle adds the words), no new message code, no new tolerance.

## Done

- `geometry/__tests__/ceilingSlope.test.ts`: the plane from two and three marks; the schema's
  refusals; volume of a mono-pitch room (a wedge's exact volume); headroom bands and lowest and
  highest; a cap from `height`; under a flat roof; the section's height, ceiling line and bands;
  the 3D ceiling's tilted piece; describe's line. Each fails before the change.
- `npm run typecheck`, `npm run lint`, `npm run build`, the touched folders' tests, ownWords,
  tolerances and contract tests, and the scoreboard no worse.
