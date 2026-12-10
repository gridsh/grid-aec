# 2026-12-10: a tag on every wall segment, and the building set out on its plot (SHT-67)

## For people

- Every wall segment has a tag, `W01a`, printed in a small box by its middle on the floor plans
  drawn to build from (the technical look of `grid draw` and of the app, and the plans of
  `grid sheet`): the outside walls numbered clockwise from the north-west corner, then the inside
  walls, each floor in its own block (`W101` on the second). A box never lies on a wall, a
  dimension, a label or a door swing. Moving a door changes no tag; a wall that comes to meet
  another splits its tag in two and leaves every other (SHT-67).
- The setting-out: E and N of every outside corner and of each wall segment's ends, on its centre
  line and its outside face, from a corner of the plot's boundary, and each outside wall's
  distance to the boundary line it faces. The construction set's setting-out sheet (A-01, A-101
  in the US template) draws them on the plot at 1:100 or 1:200 with tables of the numbered points
  and the distances, and the sheets after it move on by one. `docs/construction-set.md` says how
  each is taken (SHT-67).
- In the library, `wallTags(plan)` and `settingOut(plan, { floor, corner })` give both as data
  (SHT-67).

## For agents

- The technical look's floor plans carry a `wall-tags` group with a `wall-tag` box per segment
  (`data-tag`). The tags and the setting-out are derived from the plan and stored nowhere in it.
  `docs/construction-set.md` says how they are made, in its section on setting out. No new code
  in the record.
