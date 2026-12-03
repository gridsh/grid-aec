# SHT-49: parts below the ground dashed in elevations, the same level marks on every side

## Outcome

An elevation of a building with a basement or a car park shows what lies under the ground as
dashed lines, with each ramp that goes down, and marks every floor of the building, so its
sides carry the same level marks. Today the paper over the ground hides the storeys, and a floor
with no face on a side is not marked there, so a basement is marked on one side only.

## Design

- `geometry/facadeBelow.ts` (new): the faces of the facade (walls, slab edges, plinth) cut at the
  ground line with the core's polygon cut, and each ramp (`planRamps`) projected across the side,
  from its lower end up to where it meets the ground. `Facade.below` holds them and is left out
  when there are none.
- `geometry/facade.ts`: a floor with an outline but no face on the side gets its floor mark over
  its own outline (the mark carries the floor's `name`); the extent reaches down to it. Small hook
  only, plus the `below` call.
- The viewer's `picture/facade.ts` draws `below` dashed after the ground paper and before the
  outline; no geometry of its own.
- `facadeLeftOut.ts` no longer lists a floor the elevation draws dashed; its sentence is made
  general.
- No new tolerance, no new schema convention.

## Done

- `geometry/__tests__/facadeBelow.test.ts` and `viewer/.../facade.test.ts`: same floor marks on
  all four sides, dashed parts cut at the ground, the ramp line, nothing for a building above ground.
- The facade, left-out, sections and sheet folders pass; typecheck, lint, build, scoreboard.
