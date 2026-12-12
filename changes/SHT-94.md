# 2026-12-12: grid ci holds Grid's elevations, sections, structure plans and roof plan to the plan and to each other (SHT-94)

## For people

- `grid ci` now reads back every elevation, section, structure plan and roof plan of Grid's own
  construction set and checks it against the plan and against the other drawings. It fails a
  drawing whose levels, roof, doors and windows, order, stair or columns are not the plan's
  (`drawing/level-differs`, `drawing/roof-differs`, `drawing/opening-differs`, `drawing/mirrored`,
  `drawing/stair-differs`, `drawing/post-missing`), naming the drawing, its figure and the plan's,
  and the other drawings that give the plan's figure. Grid draws these drawings itself, so each
  failure is a fault in Grid: report the plan. `grid ci --composed` runs the same check on the
  drawings a composed set places. See [docs/ci.md](../docs/ci.md#drawings-agree).
- A plan of more than 600 walls is not drawn again to compare, and `grid ci` warns
  (`drawing/not-compared`).

## For agents

- `grid_ci`'s `checks` lists "Grid's elevations, sections, structure plans and roof plan agreeing
  with the plan and with each other" when the construction set was built, and "the composed set's
  elevations, sections, structure plans and roof plan agreeing with the plan and with each other"
  with `composed`. Neither runs in `ciPlan` or the check after a change.
- Seven new codes, below, under the new prefix `drawing/`. `where` is the floor, wall, opening,
  stair or column the finding is about. Each fix says to report the plan with
  `grid_report_problem`; none can be accepted as a design choice.

## Codes

| `drawing/level-differs` | {label}: a level it writes or draws is not the plan's, or not the one another drawing gives | every floor, eaves, ridge, roof and parapet level of every drawing the plan's, to {within} |
| `drawing/roof-differs` | {label}: the roof it draws is not the plan's roof there, or a wall is drawn up through it | each roof cut as the plan has it, its eaves, ridge, slopes and parapet, every wall stopping at it, and every fall at a pitch of the plan's roofs |
| `drawing/opening-differs` | {label}: a door or window is not where the plan has it, or is missing | every door and window at the plan's place, sill and head, to {within}, and each one a side or a cut shows drawn |
| `drawing/mirrored` | {label}: it is drawn mirrored, its doors, windows, columns and grid lines in the reverse of the plan's order | each elevation seen from outside and each plan as the plan is, never mirrored |
| `drawing/stair-differs` | {label}: the stair it draws is not the plan's stair | the plan's risers, its landings at their place and depth, and its top flight up to the floor it serves |
| `drawing/post-missing` | {label}: a column it cuts is not drawn | every column drawn in each plan and section that cuts it |
| `drawing/not-compared` | {label}: they were not compared with the plan and each other, as the plan has more than {most} walls | a plan of {most} walls or fewer, for grid ci to draw every elevation, section and structure plan and compare them |
