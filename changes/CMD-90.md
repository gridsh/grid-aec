# 2026-12-01: one design in several sizes, with shared types and one take-off across them (CMD-90)

## For people

- A design made in several sizes is held once: one rooms text with `$width`, `$depth` or any
  other name where a figure changes with the size, the sizes with their figures, and the wall,
  door and window types every size shares, in `<name>.sizes.json` beside the plans. One call
  writes every size's plan from it, and one change to a type, such as the cabin window made
  1.4 m wide, reaches every size in one call, where before it was one change in each plan. Every
  write gives one take-off table across the sizes and what changed in each. A size changed by
  hand since the design wrote it is never written over unless you say so (CMD-90,
  `docs/sizes.md`).

## For agents

- New tool `grid_write_sizes` (hint `write-file`), after `grid_copy_plan`: `design` (a file
  ending in `.sizes.json`), `rooms` (rooms text with `$name` figures), `sizes` (each `name`,
  `values` and optional `file`, `<name>-<size>.json` beside the design by default; at most 12),
  `types` (merged into the design's by id, only the values that change; a new type with its
  name), `parts` (part id to type id; null takes it away) and `replace`. Its data: `design`,
  `made`, `said` (what changed in the design's types and parts), `written` (each `size`, `file`,
  `rooms`, `floors`, `toLookAt`, `typed`), `table` (`columns`, `rows` each `key`, `label`, `unit`
  of `m`, `m2` or `count`, `values`) and `difference` (null on the first write; else each `key`,
  `label`, `unit`, `column`, `before`, `after`, `change`).
- New tool `grid_sizes` (read): `design` or `plans` (2 to 12). Its data: `design`, `sizes` (each
  `name`, `file`, `state`: `as written`, `changed since written`, `not written by the design` or
  `not there`, and `values`), `table` and `changed` (the difference in each size changed since the
  design wrote it, from the plan its change log kept).
- Refused, with nothing written: a size changed since the design wrote it, or a plan already at a
  size's file the design did not write, unless `replace`; a size that misses a figure the text
  uses or gives one it never uses; a figure named as a unit's setting; a part no size holds; a
  type the design does not hold; a size whose text fails (the size is named, and no size is
  written).
- Each size written is one entry in its own change log (tool `grid_write_sizes`), so `grid_undo`
  on it puts back the plan it replaced. The tool server lists 77 tools.
- No new code in the record.
