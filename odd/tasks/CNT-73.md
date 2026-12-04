# CNT-73: kitchen runs with legs, units, worktops and a cut list

## Outcome

An agent fitting a kitchen can write a run of base units as one item that turns its corners, and
read back what a fitter cuts and orders:

- A `kitchen-run` (or any item) MAY state `run`: the legs it turns into past its own straight
  length (each a length along its back and the corner it turns, in or out), the units along it in
  order by width (cupboard, drawers, sink, hob, corner, appliance slot, filler), its worktop's
  thickness, front overhang and the longest stock length it is cut from, its plinth's height and
  the depth of the wall units a cornice runs along. An L or a U is one item with one run, its
  corners joined, never two rectangles that overlap or leave a gap.
- The run is drawn, raised in 3D, exported and checked as the shape it is: its footprint is the
  outline round all its legs, its convex pieces one per leg, the kind's symbol and blocks drawn
  in each leg.
- `grid_schedule of=worktops` gives the cut list: each worktop piece with its length and depth
  (and thickness where stated), which piece runs through each corner and which butts into it, the
  straight joints where a piece is longer than its stock, and every sink and hob cut-out with its
  place along its piece and its size where stated; then the plinth and cornice lengths.
- `grid_schedule of=units` gives each run's units in order with their widths and kinds, the
  length of run they fill and what is left over or overfilled.
- The take-off's skirting stops at fitted units: the length of a fitted run's back that stands
  against a room's walls has no skirting, and the floor finish stops at the floor the fitted
  units cover. The room's net area is unchanged.

## Design

- No new convention: `run` is one more optional field on an item under C6, as CNT-62's `curve`,
  `stools` and `pass` were. Unstated, an item reads, draws and measures exactly as before. The
  item's own `at`, `size` and `turn` stay what they were: its first leg, `size[0]` that leg's
  length and `size[1]` the run's depth, so moving or turning the item moves its whole run and no
  field is worked out on reading or dropped on writing.
- A leg turns at a right angle at the far end (the right, facing out of its front) of the leg
  before it: `in` toward the run's front (a room's inside corner, the default) or `out` toward its
  back (round an outside corner). The corner square of an inside corner belongs to the earlier
  leg; an outside corner's square belongs to the earlier leg too, which then reaches past its
  back line by the run's depth.
- `packages/floorplan/src/geometry/kitchenRuns.ts` (new, owned here): the run's back and front
  lines, its leg frames, the worktop pieces (butt joints, the earlier piece running through each
  corner; a piece longer than its stock split into equal lengths), the units placed along the
  back line, the cut-outs and the plinth and cornice lengths along the front lines. All pure.
- `geometry/items.ts`: `itemFootprint`, `itemPieces`, `itemSymbol` and `itemSolid` read the legs
  when an item has a run; no other reader changes.
- `packages/cli/src/quantities/kitchenRuns.ts` (new): the two schedules as text, CSV and rows;
  `mcp/readTools.ts` gets the two `of` values only. Words go in `messages/en.ts`.
- `packages/cli/src/quantities/takeoff.ts`: skirting less the fitted back length on the room's
  edges, a floor finish quantity less the fitted floor (kitchen runs and tall units are fitted).
- Grid gives no size of its own: thickness, overhang (0 unstated), stock, plinth, cornice and
  cut-out sizes are the author's; unstated, the cut list says so instead of inventing one.

## Done

- `geometry/__tests__/kitchenRuns.test.ts`: an L and a U run's footprint, pieces, worktop pieces
  and joints, an outside corner, the stock split, the cut-outs' places, plinth and cornice lengths.
- `geometry/__tests__/items.test.ts` style checks that a run's footprint, symbol and solid
  follow its legs, and that an item with no run is unchanged.
- `cli/src/quantities/__tests__/kitchenRuns.test.ts`: both schedules for an L kitchen, and the
  take-off's skirting and floor finish stopping at the units.
- Typecheck, lint, build, the changed folders' tests, ownWords, tolerances and the contract test.
