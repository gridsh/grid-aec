# 2026-12-10: the site plan and the roof plan in the construction set, and a roof's gutters and downpipes (SHT-69)

## For people

- The construction set has a site plan after its cover (A-01, A-001 in the US template), drawn
  when the plan states a plot or neighbours: the boundary with each side's length and bearing
  (`20.00 m, 90°00′`), the set-back lines dimensioned from their edges, the building outlined and
  tied to the boundary by the setting-out's distances, an arrow at each gate and at the front
  door, the spot levels of the ground, the neighbours in grey, a scale bar and north, at 1:200,
  1:250 or 1:500 by what fits the paper (SHT-69).
- It has a roof plan after the plans, at their scale, drawn when a floor states its roof: the
  overhangs, ridges, hips and valleys, an arrow down each slope with its pitch, the eaves
  dimensions (the overhang, the walls and the overall length along the south and the west), and
  the walls below dashed. The sheets after each move on by one (SHT-69).
- A floor's roof may state its `drainage` (C50): `gutters`, the sides of the drawing whose eaves
  carry one, and `downpipes`, the points where they drop. The roof plan draws them, and says so
  when a gutter is named on a side with no eaves. `docs/construction-set.md` has both sheets and
  the field (SHT-69).

## For agents

- The plan schema has `floors[].roof.drainage` (`RoofDrainage`: `gutters`, a list of `north`,
  `east`, `south`, `west`, each once; `downpipes`, `[x, y]` points), convention C50. A drainage
  that names neither, or a side twice, is refused. It is drawn on the construction set's roof
  plan only; no area, check or export reads it, and a roof that states it is read back in raw
  floor, not as a roof line, by `grid_describe as=rooms`.
- `grid_sheet`'s construction set lists the new sheets by title, `Site plan` and `Roof plan`, in
  their place in the index. No new code in the record.
