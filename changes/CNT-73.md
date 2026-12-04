# 2026-12-01: kitchen runs that turn their corners, with their units, worktop cut list, plinth and cornice (CNT-73)

## For people

- A kitchen run can turn its corners: an L or a U is one item, its corners joined, not two
  rectangles that overlap or leave a gap (CNT-73). It states its units along it by width
  (cupboards, drawers, a sink, a hob, a corner unit, an appliance's slot, a filler), its worktop's
  thickness, overhang and stock length, its plinth's height and the depth of the wall units a
  cornice runs along. It is drawn with a line between each two units and its sink and hob
  cut-outs, and raised in 3D a block a leg. `grid_schedule of=worktops` gives the cut list (each
  piece, which runs through each corner and which butts into it, the joints of a piece longer
  than its stock, each cut-out's place and size, the plinth and cornice lengths) and
  `of=units` the units with the length they fill. The take-off no longer runs skirting behind
  fitted units or floor finish under them.

## For agents

- Plan format (C6): an item's `run`, optional and never defaulted: `legs` (each `length` and
  `corner`, `in` unstated or `out`; at most 16), `units` (each `width`, `kind`: `cupboard`
  unstated, `drawers`, `sink`, `hob`, `corner`, `appliance`, `filler`, `label`, `cutout`
  [width, depth]), `worktop` (`thickness`, `overhang`, `stock`), `plinth` and `cornice`. The
  item is the run's first leg, so its `at`, `size` and `turn` keep their meaning; each leg turns a
  right angle at the far end of the one before. A plan with no `run` reads as before.
- An item with legs: `itemFootprint` is the outline round all its legs, `itemPieces` one box a
  leg, its symbol its outline with the lines between its units and its stated cut-outs, its 3D
  blocks one a leg (`geometry/kitchenRuns.ts`).
- `grid_schedule` takes `of=units` (rows: `id`, `label`, `floor`, `room`, `fill`, `filled`,
  `left`, `units` with `number`, `kind`, `label`, `width`, `leg`, `roundCorner`) and `of=worktops`
  (rows: `depth`, `thickness`, `overhang`, `stock`, `pieces`, `joints` with `kind` `corner` or
  `straight`, `corner`, `through`, `butts` and `length`, `cutouts` with `kind`, `unit`, `piece`,
  `along`, `size`, `frontEdge`, `plinth` with `length` and `height`, `cornice`), as text or CSV.
  Every kitchen run is listed, a straight one as one piece.
- `grid_takeoff`: a room's `skirting` is less the backs of its fitted units (kitchen runs, tall
  units, any item with a run) against its wall faces, and its row carries `fitted` (`back`,
  `floor`) when any stands in it; the skirting rule says so. `grid_schedule of=finishes` and
  `grid_takeoff`'s finishes give the floor finish less the floor fitted units cover; the room's
  `floorArea` stays its net area. No new code in the record.
