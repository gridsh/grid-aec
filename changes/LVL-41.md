# 2026-12-01: a lift's car and doors stated, measured on every way and held to the brief (LVL-41)

## For people

- A lift can state its car: its inside width and depth, its car door and its landing doors. The
  accessibility measurements say the car and its door on every way that rides the lift, and the
  landing door the way boards and leaves it by, with its clear width, in place of "Grid measures
  no lift car or its doors". The brief takes your own least lift car (`lift_car`), and every lift
  is set against it, met or missed. Grid holds no car size of its own (LVL-41).

## For agents

- A room takes an optional `liftCar`, read on a room used as a `lift`: `{ "width", "depth",
  "door"?, "landingDoor"? }` in metres (inside width across its door, depth, car door clear width,
  landing doors' clear width for a doorless opening into the shaft). A car door wider than the
  car is refused by the schema. Any room of the shaft may state it; two different cars give the
  least of each figure, said as such. `grid_set` sets it (`kind: room`, `set: { "liftCar": {...} }`).
  Rooms text has no line for it yet: `grid describe --as rooms` gives that floor in Grid's own terms.
- `grid_measure what=access`: each way gets `lifts`, one per ride (consecutive floors in one shaft
  are one ride): `board`, `leave`, `car` (null when none is stated), `differs`, `landings`
  (`floor`, `via`, `clear`, `stated`) and `against`. Its text says the car or that the lift states
  none, and each landing door's clear width; "Grid measures no lift car or its doors" is gone. What
  it does not look at now reads "inside a lift: its controls, and any car or door the plan does not
  state".
- `grid_write_brief` takes `figures.lift_car`: `value` (least inside width), `depth` (needed) and
  `door` (optional least car door). Its lines are one per lift: met, missed, or open when the lift
  states no car (or no car door when `door` is asked); one open line when the plan has no lift.
  `what=access` sets each ride's car against it, and the car door against `door_width` (clear)
  when `door` is left out.
- The access sheet's way table names the lift's car where it is stated.
- No new code in the record.
