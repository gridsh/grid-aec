# 2026-12-01: markers listed with their dates, and a marker name already set is no longer replaced unasked (CMD-81)

## For people

- `grid mark --list` says which markers a plan keeps, when each was set, who set it and why,
  without printing the plans they hold (CMD-81).
- `grid mark <name>` on a name the plan already has, `start` included, now stops and says when
  that marker was set and by whom, instead of replacing it. `grid mark <name> --replace` puts the
  plan as it is now in its place; another name keeps both.

## For agents

- `grid_mark_start` takes `list: true`: it answers each marker's `name`, `at`, `by`, `note` and
  whether it keeps a brief (`brief`) in `listed`, oldest first, and writes nothing. It is refused
  with `remove` or `replace`.
- A name the plan already has is refused, saying when it was set, by whom and why, and the markers
  there are; nothing is written and the stored version stays. `replace: true` sets it all the
  same, and the answer's `replaced` is true. `written` and `name` are null when listing, and
  `listed` is empty otherwise.
- No new code in the record.
