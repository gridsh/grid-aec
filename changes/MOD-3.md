# 2026-12-10: railings and glass walls drawn as what they are (MOD-3)

## For people

- A railing is drawn as a guard, not a solid wall: a rail on posts with uprights no more than 99 mm
  apart, a glass balustrade on a shoe, or a solid upstand, as the wall says. The guards Grid places
  itself along a drop (a void's edge, a balcony's edges, a stair's opening) are drawn the same way.
- A guard up a stair follows the treads, a gate in a railing leaves a gap, and a curved railing
  follows its curve.
- A glass wall is seen through and shows no thickness: single panes between mullions and transoms,
  with a transom at each slab it passes. A wall type can state `mullionWidth` and `mullionDepth`;
  otherwise 50 by 120 mm.

## For agents

- New parts in the GLB, OBJ and USDZ: `guard_<id>`, `guardglass_<id>`, `guardsolid_<id>`,
  `mullion_<wall>`, `transom_<wall>` and `pane_<wall>`, a `guards_<floor>` group, and a `railing`
  material. A railing wall and a glass wall have no `wall_<id>` part any more. A glass wall's pane is
  closed and as thick as `glassThickness`, never as thick as the wall.
- The scene has `guards` and `glassWalls`; the 3D view draws them with `Guard3D`.
- New limits in `tolerances.ts`: `guardPostSize`, `guardPostSpan`, `guardUprightSize`,
  `guardUprightGap`, `guardGlassThickness`, `guardGlassGap`, `mullionWidth`, `mullionDepth`.
  `grid_change_type` cannot set the two new wall-type fields yet; edit the plan file.
