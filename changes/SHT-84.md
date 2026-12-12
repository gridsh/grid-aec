# 2026-12-12: grid ci --composed holds the tags, areas, levels and counts a composed set writes to the plan (SHT-84)

## For people

- `grid ci <plan> --composed <set.pdf>` now reads the tables on your pages and the figures you
  write beside Grid's drawings. It fails a door's or window's tag a part draws that no table
  lists, and a mark a table lists that no part draws; an area you write by a room that is not the
  area Grid measures, to the places you write (`14.0 m²` by a room of 14.28 m²); a level you write
  by a level line of an elevation or a section that is not the plan's (`+2.900` by the first floor
  at +2.850); and a count in a type table's row that is not what `grid_schedule` counts. Areas and
  levels read in metric and in feet and inches (`154 sq ft`, `+9'-4 1/4"`). Every line names the
  page, the text and its place in millimetres, and gives the figure to write. See
  [docs/ci.md](../docs/ci.md#composed-sets), which says how a table's rows are read.
- `grid compose` writes each part's own frame in the parts file (`drawing`), so the checks can place
  a part's rooms and levels on the page whatever layers it was drawn with.

## For agents

- Five new codes, below, all fails; each line's `where` is `page:<n>`, then the part or the mark,
  then the room or the opening where there is one. `grid_ci` with `composed` runs them, as two
  more checks after SHT-83's.
- The parts file's parts gain `drawing`, the map from the part's drawing frame into its
  millimetres (its root group's `transform`), left out where the group has none.

## Codes

| `pages/tag-unscheduled` | {label}: a tag drawn is in no table of the set | every tag a part draws in a schedule on a page of the set |
| `pages/tag-undrawn` | {label}: a mark in a table is drawn in no part of the set | every mark a table lists drawn by its opening on a plan of the set |
| `pages/area-differs` | {label}: an area written by a room is not the area Grid measures | every area written by a room the area grid_areas gives it, to the places written |
| `pages/level-differs` | {label}: a level written by a level line is not the plan's | every level written by a level line the plan's level there, to the places written |
| `pages/count-differs` | {label}: a count in a schedule's row is not the count grid_schedule gives | every count in the row of a mark the count grid_schedule gives for it |
