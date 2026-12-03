# 2026-12-01: a lift or stair names the floors and places it serves (LVL-46)

## For people

- A lift or a stair can say which floors and places it serves, such as a bed lift down to the theatres, even when the plan does not draw them yet. The description says so, and a route to that place walks to the lift or stair that serves it (LVL-46).

## For agents

- A stair and a room used as a `lift` take `serves`, a list of names (1 to 20): a floor's id or name, or any place's name. Set it with `grid_set` (`kind` stair or room); `grid_change_stair` keeps it. `grid_describe` adds "the lift ... serves ..." to its stairs paragraph, and `grid_measure what=route` with a `to` that is no room but is served answers with the way to the serving room, a line saying so and `servedPlace` (`place`, `kind`, `by`, `name`) in its answer; a name nothing serves is refused as before. Rooms text does not carry `serves`.
- No new code in the record.
