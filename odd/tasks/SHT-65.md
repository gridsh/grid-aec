# SHT-65: a plan states its own build-ups

## Outcome

A plan can state what its walls, slabs and roofs are made of, layer by layer, and Grid draws and
measures that instead of its typical take:

- The plan holds named **build-ups** (`buildUps`, C35): each an id, a name and its layers in
  order, each layer a material by the person's own name, a thickness in metres and, if it says
  so, its kind (`solid`, `cavity`, `insulation`, `screed`, `covering` or `membrane`). A wall's
  layers run from its outside face in; a slab's and a roof's from the top down.
- A wall names one in `buildUp`, or takes its wall type's (`types.walls[].buildUp`); a floor names
  the build-up of the slab it stands on in `slabBuildUp` and of the roof over it in `roofBuildUp`.
- A section (`grid_view kind=section`, `grid draw --section`, the sheet) draws a part that names a
  build-up with its own layers, each as thick as its share of the build-up, and the material on
  each layer in its data. Parts that name none keep SHT-62's typical take, which the note under
  the drawing still lists, and only for them.
- The take-off (`grid_takeoff`) lists each build-up the plan uses: the walls, slabs and roofs that
  take it, their area, and each layer's thickness and volume, from the build-up's own thicknesses.
- The check says when a part's own thickness and its build-up's total disagree (`plan/build-up-thickness`),
  when a part names a build-up the plan does not hold (`plan/build-up-unknown`, with the one most likely
  meant) and when two build-ups share an id (`plan/build-up-duplicate-id`). A floor that states no slab
  thickness is said too: its slab is drawn at Grid's thickness, not its build-up's.

A plan with no build-up reads, draws and measures exactly as before.

## Design

- `packages/floorplan/src/types/floorplan.ts`: C35 in the header; `BuildUpLayerSchema`,
  `BuildUpSchema`, the plan's `buildUps`, `Wall.buildUp`, `WallType.buildUp`,
  `Floor.slabBuildUp` and `Floor.roofBuildUp`. Nothing is filled in on reading: the build-up is
  looked up where it is used, so no reader and no writer changes.
- `packages/floorplan/src/types/planDescriptions.ts`: a description for each new property.
- `packages/floorplan/src/geometry/buildUps.ts` (new): the lookups (`planBuildUps`,
  `wallBuildUp`, `slabBuildUp`, `roofBuildUp`, `buildUpTotal`) and the check
  (`buildUpIssues`), registered in `validate.ts` with one line. The thicknesses agree within
  `buildUpAgree`, a new tolerance entry.
- `geometry/sectionBuildUp.ts` (SHT-62's): a part with a stated build-up is layered from it,
  each layer's share its thickness over the total, so the layers still fill the part as cut; a
  zero-thickness layer or a `membrane` is a membrane line. `SectionLayer` gains `material` and
  `buildUp`. The typical note lists only the parts that took Grid's typical take.
- `packages/cli/src/quantities/buildUps.ts` (new): `buildUpRuns`, measured as the named wall
  types are (a wall's face on one side less its openings, a slab as built, a roof on its slope);
  the take-off answer in `mcp/readTools.ts` adds it to its data, text and CSV by small hooks.
- Words in `messages/en.ts` and `es.ts`; the codes in `packages/rules/src/result/catalogue.ts`;
  the sheet's coverage (`sheet/coverage.ts`) places `buildUps` as drawn in the sections.
- Decisions: a roof states no thickness of its own, so a roof's build-up is checked against
  nothing and drawn in the roof as cut; a slab's geometry keeps the floor's stated `slab` (or
  Grid's), never the build-up's total, so nothing moves on reading; rooms text does not write
  build-ups (no rooms-text change here).

## Done

- `geometry/__tests__/buildUps.test.ts`: the schema reads a build-up and refuses a layer with
  no thickness that is not a membrane; the lookups; each code said, and none on a plan that agrees.
- `geometry/__tests__/sectionBuildUp.test.ts`: a wall and a slab with stated build-ups are drawn
  with their layers' shares and materials, and leave the typical note.
- `cli/src/mcp/__tests__/buildUpTakeoff.test.ts`: the take-off lists the build-up's areas and
  layer volumes.
- Plan descriptions, conventions, tolerances, ownWords and contract tests; typecheck, lint,
  build; the scoreboard unchanged.
