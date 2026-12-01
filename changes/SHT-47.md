# 2026-12-01: structural grid lines in sections and elevations (SHT-47)

## For people

- A plan's structural grid now shows in its sections and elevations as well as on the plan: each
  grid line the section's cut crosses, or that runs square to an elevation's side, stands as a
  dashed chain the height of the drawing with its name in a circle above the building. Lines
  parallel to the drawing and the rings of a radial grid are left out, and so are grids that name
  only floors the drawing does not show (SHT-47).

## For agents

- `grid_view` and `grid_export` sections and elevations, and the sheet's section and elevation
  pages, draw the plan's `grids` lines with their names above the building (`data-part="grid-mark"`
  with `grid-line`, `grid-bubble`, `grid-name` in the SVG). The worked-out section and facade
  carry them as `gridMarks`. No new code in the record.
