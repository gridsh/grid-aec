# 2026-12-11: glass meets a solid wall at a square T joint, and the library's compileRooms keeps the plan's types (FIX-6)

## For people

- Where a glazed wall (a curtain wall, a glass partition) and a solid wall meet at a corner, Grid
  no longer mitres them, a joint that cannot be built. The solid wall carries on to the outside
  corner with its end square, and the glass stops at the solid wall's inside face. The plans, the
  sets, the sections, the elevations, the 3D model and the GLB, IFC and other files all draw it
  so: a cabin's glass gable between two solid side walls is drawn from face to face, its glass
  line and its panes from x 0.30 to 6.30 on a 6.60 m wide cabin of 0.30 m walls, and the south
  elevation shows each side wall's end, 0.30 m wide, at the corners with the glass between. Two
  solid walls, and two glass walls, are still mitred. A room's inside size does not change; the
  glass wall's outside face is shorter by the side walls' thickness at each end (FIX-6).
- `grid ci` no longer warns `wall/glass-joint` at such a corner, as there is no mitre left there.
- The library's `compileRooms` keeps the types the plan's walls name, as `grid write` does, so
  rooms text with a `glazed` wall line gives a plan whose glass is read as glass, with no
  `type/unknown` (FIX-6).

## For agents

- Corners where exactly one of two walls is glazed are joined as a square T: the solid wall's end
  square at the outside corner, the glass stopped at the solid wall's face. Every drawing, the
  take-off and the checks read the same corners. The take-off by wall gives the glass wall's
  outside face its length between the solid walls' faces (6.00 m for a 6.60 m gable between
  0.30 m side walls, 6.60 m before), and its face areas follow.
- `compileRooms` returns a plan file that holds `types` whenever its walls name one (Grid's
  `glazed` wall type for a `glazed` wall line); `ciPlan` of it finds no `type/unknown`.
- `grid_ci`'s description names the glass warning among those that never fail.
- No new codes.
