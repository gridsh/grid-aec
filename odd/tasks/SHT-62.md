# SHT-62: build-ups and foundations in section

## Outcome

A section reads as a building, not as solids. Where `grid draw --section`, `grid_view
kind=section` and the sheet's sections page cut a part, they now show:

- **Layers** inside the cut walls, slabs and roofs, by the part's kind: an outside wall thick
  enough for one as a cavity wall (outer leaf, cavity, insulation, inner leaf), a thinner one with
  its insulation outside, a separating wall as two leaves with a cavity between; a slab on the
  ground as screed, insulation, a membrane and the slab, an upper floor as screed on its slab; a
  flat roof as its deck, a vapour line, insulation and the waterproofing on top; a sloped roof as
  its structure, insulation, a membrane and its covering, each layer along the slope. Insulation
  is hatched, a cavity is left open, screed and covering are light, a membrane is a line.
- **Footings and ground beams** under the walls of a floor standing on the ground: a strip footing
  (a stem down from the slab's underside onto a wider pad below the ground) under each outside and
  separating wall, and under the plinth of a floor raised on one; a ground beam, a downstand
  under the slab, under each inside wall. Partitions stand on the slab.
- **Ceiling voids**: a room whose stated height is less than its storey's has its ceiling drawn at
  that height, and the void between it and the slab or roof over it outlined dashed.
- **Roof falls**: a flat roof cut by the line carries tapered insulation, falling to the edges of
  its cut at Grid's own fall, under its waterproofing.

The plan states none of this, so all of it is Grid's typical take, listed under the drawing in
the person's language and in `grid_view kind=section`'s text and data (`section.buildUp`); a
ceiling void comes from the room's own stated height. Layers too thin to read at the drawing's
scale are left out, so a small-scale drawing stays clean. `buildUps: false` (picture option)
draws the section as before.

## Design

- `packages/floorplan/src/geometry/sectionBuildUp.ts` (new, pure, kept with a frozen plan like
  `planSection`): `sectionBuildUp(plan, section)` works from the section's own cut parts, the
  envelope's slabs, the floors' storeys and the walls' kinds. It never changes the section or the
  plan, and `planSection` is not edited: the section keeps its shape, and this is read beside it.
  It returns `layers` (bands with a kind), `membranes` (lines), `footings`, `ceilings`, `falls`
  and `notes` (said by key, so in any language).
- The build-ups are shares of the part's own thickness (`BUILD_UPS` in the module), so a layer
  never changes a part's size and every stated thickness still holds. The sizes that are lengths
  (footing depth, thickness and projection, ground beam depth and projection, the cavity-wall
  threshold, the least ceiling void) and the roof fall are entries of the tolerance table.
- `packages/viewer/src/picture/sectionBuildUp.ts` (new): paints them; `section.ts` gets small
  hooks: footings under the cut, layers and falls over it, ceilings with the rooms, and the notes
  in the key's listed part. `SectionPictureOptions.buildUps` turns it off.
- `packages/cli/src/mcp/sectionAnswer.ts`: one text line and `section.buildUp` in the data.
- Words in `messages/en.ts` and the draft `es.ts`.

Decisions: no schema change. Layered build-ups stated by the person (a `layers` list on a wall
type, slab and roof types, footings as parts) would need a convention in `types/floorplan.ts`,
which is left to a person; until then Grid's typical take is drawn and said to be taken. The
section's own record (`PlanSection`) is not extended, since other changes edit `section.ts` at the
same time; the build-up is a second record read beside it.

## Done

- `geometry/__tests__/sectionBuildUp.test.ts`: a two-storey house cut across: cavity layers in
  its outside walls with the outer leaf on the outside, screed, insulation and a membrane in the
  ground slab, screed on the upper slab, a flat roof's layers and its falls rising to the middle,
  strip footings below the ground under the outside walls and a ground beam under an inside
  wall, none under a partition, a ceiling void under a room stated lower than its storey, a
  sloped roof's layers along its slope, every band inside its part, the notes, and a frozen plan
  given the same record twice.
- The viewer's `sectionBuildUp.test.ts`: the picture draws the layers, footings, falls, ceilings
  and the notes in the key, leaves them out with `buildUps: false`, and drops layers too thin to
  read.
- `sectionAnswer`'s test: the line and the data.
- The tolerance table test, ownWords and contract tests, `npm run typecheck`, `npm run lint`,
  `npm run build`, and `npm run scoreboard` (no count worse).
