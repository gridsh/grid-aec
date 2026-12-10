# 2026-12-10: the construction set's revisions from git tags: a revision table, each sheet's letter and clouds (SHT-74)

## For people

- Every sheet of the construction set now carries the plan's revisions (SHT-74). Tag a commit
  that holds the plan (`rev-A`, `permit`) and `grid sheet` letters the tags A, B, C in the order
  of history: the title block lists each issue's letter, day, description (the annotated tag's
  message, else the commit's first line) and who issued it; each sheet's revision is the latest
  issue that changed what it draws; and clouds, each with its letter in a triangle, mark what
  changed since the last issue on the plans, elevations and sections, with the changed rows of
  the schedules marked. `--since <issue>` compares with another issue. With no git, the start
  markers give the letters as before.

## For agents

- `grid_sheet` with no layout (the construction set) draws the plan's revision table, letters
  and clouds when the plan has issues: git tags on commits that hold it, else its start markers.
  Its answer is unchanged. The library has `revisionChanges(earlier, later)`: what changed,
  drawing by drawing, as boxes on each floor's plan, elevation and section and the schedules' row
  marks. No new code in the record.
