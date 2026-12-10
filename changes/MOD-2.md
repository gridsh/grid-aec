# 2026-12-10: every kind of site thing drawn as what it is in 3D (MOD-2)

## For people

- In the 3D views, stills and 3D files each kind of site thing is drawn as what it is: hedges with
  their own height, lawns cut round the paths, planting as soil, decks as boards, steps with their
  risers, pergolas, roads with kerbs and a dashed centre line, car parks with their bay lines, bike
  stores, retaining walls between two levels, lights and assembly points, each in a colour of its
  own. Before, a hedge was drawn as a fence and lawns, planting and courtyards as paving.
- Paving round a pool is open over the water in the 3D files, as it already was in the views.

## For agents

- The GLB's `site` node has a part for every kind of thing, `hedge_<id>`, `lawn_<id>`,
  `planting_<id>`, `courtyard_<id>`, `deck_<id>`, `light_<id>` and so on, each in its own material
  (`grass`, `hedge`, `soil` and one for each other kind, a pond's `pond` and a tree's trunk `trunk`);
  a road's kerbs and centre line are `kerb_<id>` and `marking_<id>`. A fence, a gate, a path and
  paving now have materials of their own, not `site`. No new code in the record.
