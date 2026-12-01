# 2026-12-01: a start marker kept by itself at the first change (CMD-83)

## For people

- The first time Grid changes a plan that already exists, it keeps the plan as it was just before
  as the marker `start`, so "what changed since we started" has an answer without anyone setting a
  marker first. A marker you set yourself is never replaced, and nothing rolls off to make room
  for it (CMD-83).

## For agents

- The first change to a plan that existed keeps the plan before it as the marker `start`, with the
  brief beside it, `by` the asker and a note saying Grid kept it. Nothing is written when a marker
  named `start` is there or the plan already keeps 20 markers. `grid_diff` with no `since` then
  compares with it.
- `grid_diff` and `grid_restore` take `since: first` (the plan before the first change in the
  change log) and `since: previous` (the same as `last`).
- The refusal when there is nothing to compare with says what can be done now: make the change
  (the first one keeps `start`), set a marker with `grid_mark_start`, or name a version from the log.
- The server's instructions, the guide and the skill tell an agent to check for a version to
  compare with before the first change.
- No new code in the record.
