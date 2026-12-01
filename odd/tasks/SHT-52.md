# SHT-52: bring the roof down onto walls lower than their storey

## Outcome

A kiosk whose walls are 3.0 m high on a floor that states 3.5 m has its roof on its walls, at 3.0 m,
in the 3D model, the sections and the elevations, not 0.5 m above them. A floor with something over it,
a roof of its own, another floor on its level, or walls that are not a storey high keeps the height it states. The check
`floor/wall-heights-differ` still names the two figures.

## Design

- `packages/floorplan/src/geometry/roofOnWalls.ts`: `roofOnWalls(plan, floor, clear)` gives the
  height of the flat roof Grid lays: the floor's tallest drawn wall when the floor states a height,
  that wall is at least `storeyLowest` high and falls short of the height by more than
  `sameFloorLevel`; else the height as it was. It uses two tolerances already in the table, so none
  is added.
- `envelope.ts` calls it for Grid's own roof only (no stated roof shape) and only where no floor
  stands over any part of the floor, none is in doubt and none shares its level (a stepped floor that states its height keeps it, LVL-15), so a slab never moves. Sections and
  elevations read the roof from the envelope, so they follow; a wall at that height needs no raising.
- Decision: the building's height (`buildingHeight`) still reads the stated height, as a stated figure.

## Done

- `geometry/__tests__/roofOnWalls.test.ts`: the roof on the walls, in a section and an elevation; the
  stated height kept where the walls reach it, where none is stated, where a roof is stated, under a
  floor over it and for walls lower than a storey.
- The geometry tests, typecheck, lint, build and scoreboard.
