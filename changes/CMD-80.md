# 2026-12-01: every option held to one brief in grid_compare (CMD-80)

## For people

- Comparing options now holds them all to one brief: each wish is met or missed per option, each
  option has its count, and an option whose copy of the brief has drifted is named with the
  wishes it lacks and adds (CMD-80).

## For agents

- `grid_compare` takes `brief`, a `<name>.brief.json` inside the project; left out, the first
  option's own brief is the one when two or more options keep a brief. Its answer adds the one brief's lines after the comparisons,
  and its data `brief`: `{ file, from, beside, options, lines }`, each option with `own`
  (`same`, `differs`, `none`, `unread`), `lacks`, `adds`, `met`, `missed`, `open`, `differs`, each
  line with `where`, `wish`, `about`, `level`, `asked`, `unit`, `states` and `drawn` by label. A
  `brief` that is no brief file, is not there or cannot be read is refused. Fewer than two
  options with a brief, and none named, leaves the answer as before; the lines' rule is added to
  `rules` in the data.
- No new code in the record.
