# 2026-12-02: build-ups and foundations drawn in section (SHT-62)

## For people

- A section now draws what is inside and under its cut walls, slabs and roofs, instead of one
  solid each: cavity walls with their insulation, screed, insulation and a membrane in a slab on
  the ground, a flat roof's insulation with its falls, a sloped roof's covering along its slope,
  strip footings under the outside walls and ground beams under the inside ones, and a ceiling
  with its void under a room stated lower than its storey. The plan states no build-up, so these
  are Grid's typical take, listed under the drawing; layers too thin to read at the drawing's
  scale are left out (SHT-62).

## For agents

- `grid_view kind=section`, `grid draw --section` and the sheet's sections draw the build-ups and
  foundations. The answer's text adds one line counting them and lists what was taken; its data
  adds `section.buildUp`: `parts` (each cut wall, slab and roof with its `layers`, kind
  `solid`, `cavity`, `insulation`, `screed` or `covering`, and thickness), `footings` (`strip` or
  `beam`, under a `wall` or a `plinth`, with its `bottom` level), `ceilings` (room, `level`,
  `over`), `falls` (floor, `fall`, `from`, `to`) and `notes`. The geometry is
  `sectionBuildUp(plan, section)` in the core. New tolerance entries: `buildUpCavityWall`,
  `footingDepth`, `footingThickness`, `footingProjection`, `groundBeamDepth`,
  `groundBeamProjection`, `roofFall`, `ceilingVoidLeast`.
- No new code in the record.
