# SHT-37: balconies in elevation: the slab edge, the balustrade and the door behind

## Outcome

A facade of flats with balconies reads as one: each balcony on a floor above the lowest shows the
edge of the slab it stands on, a band under it as deep as the floor's slab; a railing round it
(`railing`, C26 and WRT-76) is drawn as a balustrade, a handrail, a base and posts at its ends and
between its panels with glass between, through which the sliding door behind it is seen whole; and
a recessed balcony (a loggia) shows its slab edge across its open front, with its back wall and the
door in it behind. Before, a balcony's railing was an opaque box that hid the lower part of the
doors behind it, a balcony with open edges showed nothing at all, and a loggia read as a hole in
the facade. An agent reads the same from the facade: each balcony's slab edge is a `slab` face,
and a railing's face carries `balustrade`, its parts as seen. A solid wall round a balcony (a
parapet) is still drawn solid, at its own height.

## Design

- `packages/floorplan/src/geometry/facadeBalconies.ts` (new), the core's balcony parts of a facade:
  - `balconyEdges`: for each balcony (`outdoor: balcony`, C26) on a floor that stands on a slab
    (not the lowest), its outline (its room's shape with its own walls, those that bound it and no
    room) and each edge of it that turns toward the side, as a band from the floor's level down by
    the slab's thickness (stated, else `SLAB_THICKNESS`). An edge a building wall stands on (the
    wall between the balcony and the flat) is left out, and so is one the floor's own stated slab
    band already runs along.
  - `balustradeOf`: for a wall face whose wall is a railing, its parts as seen: the glass from the
    floor's level (the face stands down over the slab edge when no slab thickness is stated) to the
    handrail, a base under the glass, the handrail on top and posts at its ends and between panels
    no wider than `facadeBalustradePanel`. Grid's own drawing sizes, in the tolerances table
    (`facadeHandrailDepth`, `facadeBalustradeBase`, `facadeBalustradePanel`); the plan holds none.
- `facade.ts`, small hooks only (other changes touch this file): `FacadeFace.balustrade`, the bands
  added on each floor, the balustrade put on a railing's face, and a face with a balustrade left
  out of what hides a face or an opening behind it, so the door behind stays in `openings`.
- `packages/viewer/src/picture/facadeBalconies.ts` (new) draws a balustrade: the face unfilled,
  its glass in the window tone, faint, so what stands behind shows through it, then its base,
  posts and handrail. `picture/facade.ts` calls it for a face that has one (one hook).
- No new convention in `types/floorplan.ts`: `railing` and `outdoor: balcony` already say what a
  balustrade and a balcony are. A solid wall round a balcony stays a solid wall: Grid does not
  guess that a thin wall is glass.

## Done

- `packages/floorplan/src/geometry/__tests__/facadeBalconies.test.ts`: a block of flats written as
  rooms text with a projecting balcony behind a railing, one with open edges and a recessed loggia
  with a 2.4 m sliding door each: the slab edges at their levels and places, the railing's face with
  its balustrade, the doors behind every balcony in the facade's openings whole, the loggia's back
  wall with its door and its slab edge across the front; a parapet stays solid; a balcony on the
  lowest floor has no slab edge.
- `packages/viewer/src/picture/__tests__/`: the balustrade drawn see-through, with its handrail,
  base and posts, and the door behind drawn.
- The tolerances test (the three new entries and their rows in `docs/tolerances.md`), the existing
  facade tests unchanged, typecheck, lint, build and the scoreboard not worse.
