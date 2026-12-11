# 2026-12-11: a 3D export carries the plan's build-ups, its porch and its parts, and says the sizes it chose (FIX-5)

## For people

- A GLB (and the USDZ written from it) of a plan with build-ups now draws a wall's outside in its first layer (for example the
  brick), its inside in the room's finish or its last layer, the roof's top and a room's floor in theirs, and holds
  the plan's decks, kitchen runs, rooflights and downstand beams as themselves. A roofed porch stands on its
  posts in the GLB and the OBJ, as in the 3D view.
- When a kitchen run or its cornice leaves a size out, the export says so, once for each size: "Worktop
  thickness is not in the plan, so it is drawn at Grid's fallback of 40 mm." The preview's model says the
  same.
- The sizes Grid draws these parts at (worktop thickness, plinth, cornice, unit gap, joist width, rooflight kerb, frame, glass and
  lining, and the longest mitre of roof glazing) are rows of `docs/tolerances.md`, with the values they always had.

## For agents

- `grid_export` of a GLB or USDZ puts the fallback sentences in its `note` (and the command prints them as it prints a
  note); `PlanExport.fallbacks` and `LiveModel.fallbacks` hold `{ name, metres, fittings }` for each size, and are absent when
  there are none. `grid_preview_sync` with `model: true` says them in its text.
- New table entries: `worktopThickness`, `plinthHeight`, `plinthRecess`, `cutoutMargin`, `corniceHeight`, `corniceDepth`,
  `fittingUnitGap`, `deckJoistWidth`, `rooflightKerbHeight`, `rooflightKerbThickness`, `rooflightFrameFace`,
  `rooflightFrameDepth`, `rooflightGlassThickness`, `rooflightLiningThickness`, `roofGlassMitreLimit`; `withTolerances` can change each.
- No new codes.
