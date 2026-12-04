# 2026-12-01: an elevation carries its dimension chains (SHT-33)

## For people

- An elevation is dimensioned: `grid draw --facade` draws the building's overall width under the
  ground line and, up its left side, its levels (ground, floors, eaves, ridge or parapet) and its
  overall height. `--marks openings` adds each door's and window's sides, sill and head, and
  `--hide dimensions` leaves the chains off; both were refused for a facade before (SHT-33).

## For agents

- `grid_view kind=facade` draws the same chains and answers with a line each in its text and in
  `facade.dimensions` (each chain's `kind`: `openings`, `levels`, `height` or `width`, its `axis`
  and `figures`, with `value`, `from`, `to` and what each end is at), as a section's are. It takes
  `dimensions` (false leaves the chains off) and `marks` `["openings"]`; any other mark is refused
  naming it. No new code in the record.
