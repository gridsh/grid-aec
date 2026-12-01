# 2026-12-01: the taped lengths and the trace image on the sheets (SHT-31)

## For people

- The check sheet has a "Taped lengths" page after its first page: every length taped on site
  against the drawing, the ones that differ first, with the two figures and how far off the drawing
  is. The first page also says how many differ, so a sheet with no findings no longer reads as
  clean while a tape is out (SHT-31).
- A sheet of a plan with a trace image has a "Drawn from" page after the floor pages: the trace
  image beside the plan drawn from it, and the line that says how the image is placed (SHT-31).

## For agents

- `grid_sheet` and `grid sheet` (layouts `check` and `client`) write the new pages when the plan
  has taped lengths (check) or a trace image that can be read (both). The answer's `pages` lists
  them as `summary` pages titled "Taped lengths" and "Drawn from". No new code in the record.
