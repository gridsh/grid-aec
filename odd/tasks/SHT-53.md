# SHT-53: a section through a rooflight cuts the roof open

## Outcome

A section line that crosses a rooflight of a stated roof no longer draws solid roof there. The
roof's cut stops where the rooflight begins, a glazing line stands in the opening and the roof
carries on past it, as the 3D model already shows the roof open at its rooflights. This holds for a
sloped roof and for a flat one, so a wide atrium rooflight reads as a rooflight and not as roof.

## Design

- `packages/floorplan/src/geometry/section.ts`: the roof's cut was one band per stretch the line
  runs through the roof. Each rooflight the envelope lays (`roof.rooflights`, already limited to
  those wholly on the roof) gives the stretches the line runs through its rectangle on the plan.
  `openStretches` divides a roof stretch into the solid stretches and the rooflights' stretches.
  The solid ones are cut as before (`slopedCut` along the slope, a plain band on a flat roof); the
  rooflight's stretch is cut the same way, as a part marked `glazed` with the rooflight's id. That
  is the shape a glazed wall already has (`section.glass`), so no new field, kind or convention.
- `packages/viewer/src/picture/section.ts`: a glazed pane drew its glass line and mullions from its
  bounding box, right for a wall and wrong for a pane on a slope. A four-sided pane that is not
  axis aligned draws its glass line between the middles of its short sides instead. Rectangles are
  drawn as before.
- Decisions: the glazing is as thick as the roof's cut, so the roof's depth stays continuous; the
  roof's top and ridge marks and the dimension chains still read the whole roof, glazing included.

## Done

- `section.test.ts`: a gable with a rooflight gives a glazed part whose stretch is the rooflight's
  length on the plan, and the solid roof plus the glass equals the roof without the rooflight; a
  flat roof with a 3 m rooflight is cut open; a line that misses the rooflight draws none.
- typecheck, lint, build and the tests of the folders changed pass; the scoreboard does not get worse.
