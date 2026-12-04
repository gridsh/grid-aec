# 2026-12-01: a pool, tank or pit set into a room's floor (CNT-69)

## For people

- An indoor pool, a tank set into the floor or a pit is now an item inside its room, with its outline, how deep it is, its water and its coping, never a sunken room drawn inside another. It cuts the slab, is drawn as a hollow with water in plan, section and 3D, is left out of the room's floor area (so a pool hall no longer counts its water as floor finish), and its water area and volume are in the take-off (CNT-69).

## For agents

- The plan file: two new kinds, both fixtures: `pool` and `pit`; `swimming pool` and `plunge pool` are read as `pool`, `sump`, `service pit` and `inspection pit` as `pit`. Built-in entries `pool` and `pit`.
- An item MAY state `hollow`, `{ depth, water, coping, outline }`: metres from its room's floor down to its bottom, metres of water over its bottom (unstated, dry), metres its coping's top stands above the floor (unstated, flush), and its edge as points in metres from `at` along its width and towards its front, turned with it (unstated, its footprint). Its `height` is not read and may be left out (read as its depth); with an outline, so may its `size` (the box round the outline). A `tank` with a `hollow` is a tank set into the floor. Optional and never defaulted (C6, no new convention).
- A hollow opens its floor's slab over its outline: a slab opening of the new kind `hollow`, its `via` the item's id. Its outline comes off the net area of every room it lies in (`roomFloorArea`), as a column's floor does: `grid_areas` gives each room's `hollows` (`area`, `ids`) and each floor's `hollows`, and a note states the rule whenever a plan has one (the net area's own rule is worded as before). Every room area follows (the take-off's floor, the finishes, the schedules, the IFC's net area), and free floor does not take it off twice.
- Drawn in plan by its edge with three water marks, or its diagonals when dry; in 3D and the GLB and OBJ by its lining (`hollowLiningDrawn`, 0.2 m, a new drawing limit) and its water below the floor (a block with `water: true`, in the water's material, a mesh of its own named for the item); in section by its lining as the item and its water in `water`, by the item's id, drawn as the site's water is. The IFC writes it from its bottom to its coping.
- `grid_takeoff` gives `hollows`: each one's `id`, `kind`, `name`, `floor`, `room`, `area` (its water's), `perimeter`, `depth`, `water`, `coping`, `volume` and `lining` (its bottom and its sides to its coping), a line and its rule; the slab line names the opening.
- `grid_add_item` takes `hollow` (its depth), `water` and `coping`, a hollow at the item's footprint; a pool or a pit without `hollow`, and `water` or `coping` without it, are refused. A shaped outline is written in the plan file. Rooms text does not write a hollow yet.
- Three new codes: `item/hollow-outline` (an error: an outline that crosses itself or holds no floor; the item is left out), `item/hollow-overflow` (a warning: water deeper than its depth and its coping together) and `item/hollow-missing` (a warning: a pool or a pit that states no `hollow`; it is drawn as a plain outline and nothing is cut or taken off). A hollow is never `item/too-tall` for its room, and stands no higher than its coping in front of a window.

## Codes

| `item/hollow-outline` | {label} has a hollow outline that cannot be drawn | a hollow outline of three or more points that does not cross itself |
| `item/hollow-overflow` | {label} holds water above its coping | water no deeper than the hollow's depth and its coping together |
| `item/hollow-missing` | {label} has no hollow | a hollow with its depth, and its water and coping when it has them |
