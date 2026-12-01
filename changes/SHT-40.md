# 2026-12-01: elevations and sections before and after the work (SHT-40)

## For people

- An elevation or a section of a plan with phases now shows the work. Before the work, the walls
  and openings to be demolished are dashed; after it, the new ones are toned and drawn heavier,
  and a section's cut walls are filled as the plan fills them. A key under the drawing names the
  state. `grid draw --facade` and `--section` take `--state before|after` to draw the building as
  it stands before the work (SHT-40).

## For agents

- `grid_view kind=facade` and `kind=section` with `state=demolition` draw the building before the
  work with its parts to be demolished dashed (`data-phase="demolished"`), and with
  `state=proposed` after it with its new parts marked (`data-phase="new"`; a section's cut walls
  as `section-phase` paths); both carry a key titled "Existing, before the work" or "Proposed,
  after the work". Left out, a facade or section of a plan with phases is drawn after the work
  with its new parts marked and the key. `before` and `after` still draw that building alone,
  with no phase. No new code in the record.
