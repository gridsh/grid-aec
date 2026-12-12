# 2026-12-12: each wall tag names one wall in every phase, in letters no mark uses, and grid ci fails a tag that names two parts (SHT-91)

## For people

- The wall tags' letters may change. They now begin with the first of `W`, `WT`, `WL`, `WS` and
  `WA` that no door, window or opening mark and no type id of the plan begins with. A plan whose
  windows are marked `W1`, `W2` now tags its walls `WT01`, `WT02` (`WT101` on the next floor), so a
  wall tag never reads as a window. A plan whose marks begin with other letters keeps `W01`. The
  numbers and letters after them stay as they were. See
  [docs/construction-set.md](../docs/construction-set.md#wall-tags).
- A plan of works tags each wall once for every phase. A wall that stays has the same tag, and the
  same lettered segments, on the existing plan, the demolition plan and the new plan, where before
  the existing plan numbered its walls afresh and a partition to go could take a kept wall's tag.
  A wall to be demolished now has a tag of its own, `X01`, `X02`, on the existing and demolition
  plans. A new wall's tag is on the new plan only.
- `grid ci` fails a tag printed for two parts across Grid's own sheets (`sheet/tag-reused`) and
  warns for a wall tag in a mark's letters (`sheet/tag-stem-clash`). With `--composed`, it does the
  same for the wall tags on your own pages (`pages/tag-reused`, `pages/tag-stem-clash`), the
  latter against the marks your tables write. Each line names the tag, the two parts or the mark,
  and where. See [docs/ci.md](../docs/ci.md) and
  [docs/composed-sets.md](../docs/composed-sets.md).
- A wall tag on Grid's plan sheets now keeps clear of the doors' and windows' marks too. Where an
  outside wall's tag finds no clear place outside the wall, between a window's dimension lines
  say, it now stands inside the wall rather than over a line.

## For agents

- The library's `wallTags(plan)` and the wall take-off give the same segments as before; only the
  letters at the front may differ. Inside the floorplan package, `geometry/wallTags` adds
  `wallTagStem(plan)`, `removedWallTags(plan)`, `drawnWallTagsOn(plan, floor)` (the tags a picture
  of that state prints, demolished walls' among them), `markStem(text)`, `planMarkStems(plan)`,
  `WALL_TAG_STEMS` and `REMOVED_TAG_STEMS`.
- A plan read in one state (`planInState`, `planStandingIn`, the works sheet's existing plan) takes
  its tags from the whole plan of works, so tags agree across states.
- A printed wall tag carries its wall's id (`data-wall`) in the SVG, beside `data-tag`.
- Four new codes, below: two in the sheet checks, run after `sheet/tag-unscheduled`'s check, and
  two in the composed checks, run after `pages/tag-unscheduled`'s. `where` is the sheets or pages
  and the parts' ids.

## Codes

| `sheet/tag-reused` | {label}: one tag is drawn for two parts (in Grid's own construction set) | every tag naming one part, on every sheet and in every phase |
| `sheet/tag-stem-clash` | {label}: a wall tag begins with the letters of a door, window, opening or type mark (in Grid's own construction set) | wall tags in letters no mark of the plan begins with |
| `pages/tag-reused` | {label}: one wall tag stands for two walls (in the composed set) | every wall tag naming one wall, on every page and in every phase |
| `pages/tag-stem-clash` | {label}: a wall tag begins with the letters of a mark a table holds (in the composed set) | wall tags in letters no mark of the set's tables begins with |
