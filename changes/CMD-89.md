# 2026-12-01: the change in the mix and the lettable area in grid_compare, rooms paired by place (CMD-89)

## For people

- Comparing two options now says what the mix gained and lost: how many lettable rooms of each
  type (the firm's room type, else the use and size) before and after, the rooms in all and the
  lettable area before and after, the same figures as the options table. A room of one name that
  changed a lot in size and stands somewhere else is listed as taken out and a new room, so small
  stores swapped for larger ones no longer read as stores that grew (CMD-89).

## For agents

- `grid_compare`: each comparison's data gains `mixChange`: `types` (each `{ type, before, after,
  change }`, only the types whose count changed, largest change first), `rooms` and `lettable`
  (each `{ before, after, change }`, `lettable` in m² by the same rule and `lettable_uses` /
  `lettable_tenures` as the option rows). The text adds one line after the verdict: `Mix of the
  lettable rooms by type: storage 1.50 × 3.00 m 62 → 0 (-62); storage 3.00 × 6.00 m 0 → 16 (+16); 62 → 16 rooms in all (-46). Lettable
  … → … (…).`, naming up to four types whose count changed by two rooms or more, the rest counted in the data; no line when no type changed by two rooms (the rows by name tell it).
- A room row whose name is in both plans, whose net changed by more than `compareResize` (0.25)
  of the larger, and whose box overlaps the other's by less than `comparePlace` (0.5) of the two
  together on one floor is now two rows, `before → none` and `none → after`, each with
  `notSameRoom: true`, and the text says it once: `"Unit R1" 4.50 out, 18.30 new`; the verdict
  counts both. A name held by several rooms is summed as before.
- Two new tolerances, `compareResize` and `comparePlace`. No new code in the record.
