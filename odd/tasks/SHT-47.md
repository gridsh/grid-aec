# SHT-47: structural grid lines in sections and elevations

## Outcome

A plan that has a structural grid draws it in its sections and elevations too, not on plans
only. Every grid line that crosses a section's cut, or that runs square to an elevation's side,
is drawn as a chain line standing the full height of the drawing, with its name in a bubble above
the top of the building, as the plan names it. A grid that names floors the drawing does not show
is left out; a line parallel to the drawing is not drawn (it has no place across it).

## Design

- Core, `packages/floorplan/src/geometry/gridMarks.ts`: `sectionGridMarks` and `facadeGridMarks`
  work out where each straight grid line (and each ray of a radial grid) falls across the
  drawing, as `{ grid, name, at }`, left to right, a repeated name at one place once. A section
  crosses a line where the cut's line meets it (the line must lie inside the grid's drawn extent
  and the cut's length); an elevation, which looks along its side, meets each line on the axis
  through the middle of the building that runs the way the side faces, so a line square to the
  side stands at its own place and a skewed one at the place it crosses that axis. A line that is
  parallel to the drawing (sine below the `parallel` tolerance) is left out. Rings of a radial
  grid are curves and are left out. Grids are those of `gridsOn` for any floor the drawing shows.
- `PlanSection.gridMarks` and `Facade.gridMarks` carry them (left out when empty), one line added
  to each worked-out record, so framing, pictures and sheets all read the same marks.
- Viewer, `packages/viewer/src/picture/gridMarks.ts`: draws them (chain line in the dimension
  colour with the plan's dash, bubble and name sized as the plan's), and `gridHeadroomPx` says how
  much room above the building the bubbles need. `section.ts` and `facade.ts` each get one call
  to draw them and one to widen the frame at the top; the work stays in the new module.
- No new tolerance (the `parallel` and `gridOverrun` ones are reused), no change to
  `types/floorplan.ts`, no new message code.

## Done

- Tests in `packages/floorplan/src/geometry/__tests__/gridMarks.test.ts` (positions, floors,
  turned grid, parallel lines left out, radial rays) and in the viewer's picture tests (a section
  and a facade each draw a bubble per crossing; none without a grid; frame has room for them).
- `npm run typecheck`, `lint`, `build`, the tolerance, ownWords and contract tests.
