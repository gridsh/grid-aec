# 2026-12-02: a revision block, the brief and the seen notes on a sheet (SHT-64)

## For people

- `grid sheet --include revisions,brief,seen` adds pages of the record kept beside the plan to a
  client, check or access sheet (SHT-64): a revision block with one row per start marker, oldest
  first, lettered A, B, C, each with its day, who set it and its note; the brief's lines against
  the drawing, met, missed, open or differing, with their counts; and the notes set aside as seen,
  each with who set it aside, the day and the reason. A sheet not asked prints none of it.

## For agents

- No new code in the record. No plan field.
- `grid_sheet` takes `include`, a list of `revisions`, `brief` and `seen`, with layout `client`,
  `check` or `access`; it is refused with layout `drawing` or `options`. Each adds one page of kind
  `summary` at the end, titled `Revisions`, `Brief` and `Notes seen` (in the sheet's language).
  `grid sheet` takes the same as `--include revisions,brief,seen`.
