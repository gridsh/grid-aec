# 2026-12-01: fixtures and columns take a phase, and the diff lists their moves (CNT-74)

## For people

- A fixture, a piece of furniture or a column may be marked existing, demolished or new, as a wall
  is: a refit's old bath is demolished and its replacement new. The old one is drawn dashed where it
  stood, and no measure, count or check of the building after the work includes it (CNT-74).
- The comparison of two versions, `grid diff`, lists each fixture and column added, removed, moved,
  resized, turned or changed in its facts, with the distance: "Toilet "wc1" moved 0.70 m" (CNT-74).
- The take-off for a change lists the fixtures and columns to be removed and the ones fitted
  (CNT-74).

## For agents

- `phase` on an item and a column (C16 now reads "a wall, an opening, a room, a fixture and a
  column"; no new convention number): `existing`, `demolished` or `new`, read as for walls; a base
  plan's fixtures and columns are read as existing. `grid_set_phase` takes their ids in `parts`.
- `grid_diff` and `diffPlans` give `item` and `column` entities after rooms: `at`, `size`, `turn`,
  `kind`, `height`, `elevation`, `floor`, `label`, `library`, `properties` (the facts, as JSON) and
  `phase` as properties, and a line each in `changes` ("Toilet "wc1" moved 0.70 m"; added and
  removed ones name their room). A plan moved, mirrored or turned as a whole moves its fixtures with
  it. Only a fixture standing in a room outside `rooms` is named by the scope check.
- `grid_takeoff for=change` adds `demolish:fixture:<kind>` and `new:fixture:<kind>` lines, and
  `demolish:column:<shape>:<size>` and `new:column:<shape>:<size>`, each counted in `nr`.
- The drawing has `demolishedItems` and `demolishedColumns`, and each drawn item and column carries
  its `phase`. `phaseCounts` counts `items` and `columns` too.
- No new code in the record. Rooms text does not write an item's phase yet: set it with
  `grid_set_phase`.
