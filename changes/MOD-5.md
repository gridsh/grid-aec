# 2026-12-11: the plan's own parts drawn as themselves in 3D, exact glazing under a roof, faces from the build-ups (MOD-5)

## For people

- A deck is drawn with its boards, the gap between them, its joists and posts; a kitchen run with a
  carcass for each unit, a plinth set back from the fronts, a worktop (with the overhang the run states, butt-jointed at
  the corners and cut for the sink and hob) and a cornice; a rooflight with its kerb, frame, glass
  and lined reveal; a downstand beam where the plan puts it. They show in the 3D view, the preview
  page and the stills, and in a GLB asked for them. A size the plan does not state is Grid's own,
  and the part says which.
- A roofed porch stands on its posts in every 3D picture, not only in a presentation still seen from
  outside.
- A pitched roof that states no overhang now reaches 0.3 m past the walls in the 3D model, as the
  elevations have always drawn it. A roof that states one is drawn at it.
- A window whose top follows the roof is glass the shape of its hole in a mitred frame, with no gap
  between them, on a gable of any pitch. The drawings are as they were.
- A GLB written with the plan's build-ups draws a wall's outside in its first layer, its inside in the
  room's finish or its last layer, the roof's top in its first layer, a room's floor in its slab's
  covering, a window's reveal split where the cladding ends, and a board over the sill.

## For agents

- `Scene3D.fittings` lists the decks, kitchen runs, rooflights and downstand beams as convex solids
  (`SceneFitting`: `id`, `part`, `source`, `lod`, `members` with a `kind`, a `material` and a `solid`,
  `fallbacks`, and a rooflight's `portal`). A deck or kitchen run item carries `detailed: true` and
  keeps its `blocks`. `SceneShell.rooflights` holds each rooflight's place on the roof.
- `buildScene(plan, { porch: true })` stands each roofed outdoor space on posts; the viewer, the
  stills and the preview page pass it, the scene the drawings read does not.
- `SceneOpening.shaped` holds a roof-following window's exact glazing (`roofGlazing`, `glazingSolid`);
  `parts` still hold the strips, which the drawings and the colliders read.
- `buildUp.ts`: `storeyBuilds(plan, floor, wallIds)` says what each wall face, the roof's top and each
  room's floor are made of; `surfaceMaterials(plan)` the materials of the layers (`layer_<words>`);
  `Mesh.faceMaterials` is a material for each face that is not its part's. `BuildingGlbOptions.layerMaterials`
  and `GlbStorey.builds` ask for them; the GLB then writes a primitive for each material of a mesh.
- `BuildingGlbOptions.detail` writes the fittings as parts of their own (extras `gridFitting`,
  `gridLod`, `gridFallbacks`, `gridPortal`) in place of the blocks of the items they stand for.
- New file materials `joinery`, `worktop` and `timber`, at the end of the table.
- The 3D roof's footprint is the facade's: `roofOverhang` is exported from `facade.ts`.
- No new code in the record.
