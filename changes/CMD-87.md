# 2026-12-01: blocked-up openings recorded, drawn, and reopened as work (CMD-87)

## For people

- A survey can record a window or door that was blocked up: the fact `blocked: true` on it (and
  `infill: recessed` when the filling is set back). It is drawn as the wall with a dashed outline
  in the plan and in elevation, counts as no glass and no way through, and is left out of the door
  and window schedules by type. On a plan with phases, reopening it with `grid_set_facts` is work:
  the change take-off counts its infill taken out and a new window, never a window demolished
  (CMD-87).

## For agents

- `blocked: true` in an opening's `properties` is read: `glazed` is false for it, the sun and
  window table and the eye view count no glass, the routes and ways out never pass through it, and
  `grid_schedule of=doors` and `of=windows` leave it out of their types and `count` (their `rule`
  says so). `grid_view` draws it as wall with a dashed outline (`data-part="blocked-opening"` in
  plan, `facade-blocked` and, for `infill: recessed`, `facade-blocked-reveal` in elevation).
- On a plan with phases, `grid_set_facts` that sets `blocked` on an opening that stood before, or
  takes it out, keeps the opening as it stood as `<id>-before`, demolished, and makes it new, as a
  changed size does; the answer says so.
- `grid_takeoff for=change`: a demolished blocked opening is the line
  `demolish:infill:<kind>:<thickness>` ("Infill taken out of blocked-up openings", m²), not a
  demolished door or window; a new blocked opening adds no new door or window and takes nothing off
  the infill of the open one it replaces; a blocked opening in a demolished or new wall is wall.
- No new code in the record.
