# 2026-12-11: the take-off by wall counts the end face of a solid wall carried past glass (FIX-8)

## For people

- A solid wall carried on past a glass gable at a corner has a square end that is part of the
  building's outside face. The take-off by wall now counts that end, as wide as the wall is thick,
  with the wall's outside face, so on a 6.60 × 13.00 m glass cabin of 0.30 m walls the outside
  faces add up to 39.20 m, the outline's perimeter, 2.70 m high. Before, they were 0.60 m short.
  A plan with no glass gives the same figures as before.
- Comments in the plan's type file that said identity, ceilings, materials, room numbers and the
  project id go into the IFC and the DXF now say what they feed today. The plan file itself does
  not change.

## For agents

- `grid_takeoff` by wall: an outside face's `length`, `gross` and `net` include the end face of
  each carried wall end, so the exterior face totals add up to the outline's perimeter times the
  wall height, less openings.
- The result contract's changelog for agents points its entry on the DXF's layers to the page on
  what an export holds and leaves out; the page it linked to has gone.
- No new codes.
