# 2026-12-10: each item's place in the 3D files, and `grid draw --3d --look presentation` (MOD-4)

## For people

- A GLB now holds where each fixture and piece of furniture stands: its place, its size and how it
  is turned. Another program can swap an item's blocks for a model of its own and have it land in
  the right spot, at the right size and facing the right way. Items of one shape share one mesh, so
  a big plan's file is no bigger for a row of the same chair. The OBJ says the same in a comment
  line before each item. Every program that opens the model draws the picture it drew before.
- `grid draw --3d --look presentation` draws the picture `grid_view kind=3d look=presentation`
  draws: light walls, a tinted roof, a sky and a soft shadow, looking a little lower so the sky
  shows. It takes `--floor`, `--from`, `--tilt` and `--distance` as `--3d` does, and `--view` takes
  it too. `--look light` is the look `--3d` always had. Any other look with `--3d` is refused with
  one sentence.
- In the 3D view, a railing and a glass wall that a build raises or slides now move with the walls
  beside them, and a railing a build removes fades out, as they did before railings and glass walls
  were drawn as their own parts.

## For agents

- In a GLB each `item_<id>` node has its own translation (the middle of its footprint at its
  underside) and rotation (its `turn` about up, and half a circle more so its front faces +z, as a
  glTF model's does), no scale, and its mesh in the item's own frame: width along x, front toward
  +z. New extras: `gridAt`, `gridSize` (width, depth, height), `gridTurn` (the plan's own turn),
  `gridAboveFloor` (underside above its room's floor; a floor's `gridElevation` keeps its meaning),
  `gridItemKind` and, when the plan names a library entry, `gridEntry`. A hollow (pool, tank, pit)
  is drawn at its floor, so its `gridAboveFloor` is 0 whatever `elevation` it states. A light's node
  still stands at its point, unrotated, with the footprint in the extras.
  The GLB holds one mesh for items of one shape, so a node's `mesh` index is no longer its position
  in the file.
- In an OBJ, before each `item_<id>` object, a comment line
  `# grid-item "<id>" kind="<kind>" at=<x>,<y> size=<width>,<depth>,<height> turn=<degrees> above-floor=<metres>`,
  with `entry="<name>"` at the end when there is one. The OBJ's points are unchanged.
- The scene's items hold `place`: `at`, `size`, `height`, `turn`, `elevation`, `base`, `shape` and
  `entry`. The blocks are where they were.
- `grid draw --3d` and `--view` take `--look light` or `--look presentation`. Any other look with
  `--3d` answers `--look with --3d takes light or presentation.`
- No new code in the record.
