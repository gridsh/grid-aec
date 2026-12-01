# SHT-48: cut windows and doors in section with glass, frame, sill and head

## Outcome

A window the section line cuts used to be an empty gap between two lines. Now it shows what stands
in it: its glass as a double line, a frame at its sill and its head, a sill that projects past the
outside face of the wall, and a head line closing the gap. A door the line cuts shows its leaf and
its head frame. A door or window seen in a face beyond the cut is a leaf with its handle, or glass
with its glints, in a frame, not an unexplained inner box.

## Design

- `packages/floorplan/src/geometry/sectionOpenings.ts` (new): `openingCutDetail` works out, for an
  opening the line cuts, which side across the section is outside (the section's own `outsideAt`)
  and whether the line runs along its wall (then the cut shows the opening's width, not the wall's
  thickness). `SectionOpening` gains optional `outside` and `along`.
- `section.ts`: one hook where a cut opening is recorded, and the holes of a wall's faces now say
  which opening they are, so a face beyond lists the openings seen in it (`SectionFace.openings`,
  type `SectionFaceOpening`). No other part of the section's work changes.
- `packages/viewer/src/picture/sectionOpenings.ts` (new): draws them, in pixels as the section's
  other marks are. `section.ts` of the viewer has two hooks: the beyond faces carry their openings
  right after each face (so a nearer face hides them), and the cut openings are drawn over the cut.
- Decision: the sill projects only where the wall has an outside at the cut; an interior opening's
  sill is flush. The sizes are drawing sizes in pixels, not tolerances.

## Done

- `geometry/__tests__/sectionOpenings.test.ts`: outside on both walls, an opening cut along, openings
  listed in a face beyond.
- `picture/__tests__/sectionOpenings.test.ts`: glass, frames, sill wider than the wall, head line;
  a door leaf with handle and window glints beyond; an along opening as its hole with the window in it.
- typecheck, lint, build, and the tests of the geometry and picture folders plus the own words,
  tolerances and contract tests pass.
