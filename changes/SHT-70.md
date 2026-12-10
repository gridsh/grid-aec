# 2026-12-10: the construction set's types and details sheets, walls hatched by their layers, and the plan's own drawings in viewports (SHT-70)

## For people

- The construction set has a wall, floor and roof types sheet (SHT-70). Each wall type the walls
  take, each build-up a wall, a slab or a roof names, is drawn to scale at 1:10 (else 1:20): its
  layers hatched and named with their thicknesses, the total, and for a wall type the hatch the
  plans draw its walls with and how many walls take it, how long and how much face less openings.
  Like every sheet drawn to a scale, it carries a scale bar, and so do the details.
- The set has a details sheet: the wall base, the eaves, the window head and sill and the
  threshold, each drawn at 1:10 from the build-ups' layers where the plan's parts meet. A note
  says the fixings, flashings, falls and sizes are the builder's and the engineer's.
- A wall whose type names no material is now hatched on the plans by its build-up's thickest
  solid layer. Plans whose types name a material draw as before.
- Grid ships three examples to start from: a timber stud wall (115 mm), a masonry cavity wall
  (350 mm) and a concrete slab (250 mm), named as examples and tied to no country or code.
- A plan may carry drawings of its own in `viewports`: path data and notes at a stated scale,
  printed with the sheet family it names, cut to its frame; `grid sheet` says what was cut.

## For agents

- `grid_set_buildups` takes `examples: true` to add the three example build-ups the plan does not
  hold yet. The plan file has a new optional field, `viewports` (C51): each `id`, `title`,
  `sheet`, `scale`, `width`, `height`, `paths` (`d` in metres, y up; `weight` cut, medium, fine
  or finest; `dashed`) and `notes` (`at`, `text`). A viewport that fails is left out on its own.
- `grid_sheet`'s construction set answer adds to its `note` how many of a viewport's paths were
  cut to its frame and notes left off, and a viewport left out because it does not fit.
- `PlanWall.material` (in `buildFloorPlan`) now falls back to the build-up's chief material;
  `planWallMaterials` lists those too. The library has `buildUpMaterial`, `wallHatchMaterial`,
  `wallTypeHatchMaterial` and `EXAMPLE_BUILD_UPS`. No new code in the record.
