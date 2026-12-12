# 2026-12-12: the guide hands the agent the page: a set in its own layout, made of parts and checked until clean (SHT-85)

## For agents

- The tool server's instructions and the guide's order of work now say how to make a set in your
  own layout: settle the design in the plan before any sheet, draw every drawing with
  `grid_part`, place the parts on your own pages with tables from `grid_schedule` and figures
  from `grid_areas`, make the PDF with `grid_compose`, look at each page and fix the plan, and
  run `grid_ci` with `composed` until it is clean before handing over. `grid_sheet` stays the
  quick set in Grid's own layout.
- The guide (`grid://guide`, `docs/agent-guide.md`) has a new section, "Your own set": a script
  that draws the sample house's two floors at 1:50 and its south side as parts, places them on
  one A3 page with a strip down the right side, then `grid compose` and `grid ci --composed`;
  a table of the sheets a set holds, when each is needed and at what scale; the largest floor
  A3, A2 and A1 hold at 1:50 and 1:100; and the way to work, in order, from the brief to the
  check of the finished set and the set after a change. The order of work says to choose the
  paper so the drawings fill it at the scale wanted.
- `grid_sheet`'s description opens by saying it prints Grid's own set, and points to
  `grid_part` and `grid_compose` for a set in your own layout; `grid_part`, `grid_compose` and
  `grid_ci` each point to the other two.
- No new codes.
