# LVL-41: a lift's car and doors stated, measured on every route, and held to the brief

## Outcome

An agent auditing a building for access can say what the lift is, and Grid measures it instead
of leaving the agent to carry the car by hand:

- A room used as a lift states its car: `liftCar` on the room, `{ "width": 1.0, "depth": 1.25,
  "door": 0.8, "landingDoor": 0.8 }` in metres: the car's inside width (across its door) and depth,
  the clear width of its car door, and the clear width of its landing doors where the plan draws
  none. `grid_set` sets it on any room by id (`kind: room`, `set: { liftCar: {...} }`), as it sets
  every other field the schema names. A car door wider than the car is refused by the schema.
- `grid_measure what=access`, on every way that rides a lift, says the lift's car and car door as
  the plan states them, and each landing door the way passes on the floor it boards and the floor
  it leaves, with its clear width (the landing door drawn in the plan, else the one stated). A lift
  that states no car says so, and how to state it, in place of the old "Grid measures no lift car
  or its doors". The data gives each way's `lifts`.
- The brief takes `lift_car`, the person's own figure for a car: `{ "value": 1.1, "depth": 1.4,
  "door": 0.9, ... }`, the least inside width, depth and (optionally) car door clear width. The
  brief's lines set every lift's car against it, met or missed, or open when a lift states no car;
  `what=access` sets each lift on a way against it, said as "your figure".
- The access sheet's way table names the car where the plan states it.

A plan that states no car reads, draws and measures as before, save for the one sentence on
routes through a lift.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `LiftCarSchema` and the room's optional
  `liftCar`, never defaulted (version 1). No new convention: it is a field of a room, as
  `conditioned` and `overhang` are.
- `packages/floorplan/src/geometry/liftCars.ts` (new): `planLifts(plan, joins)`: the plan's lift
  shafts, each the rooms used as a lift that LVL-3's `floorJoins` joins floor to floor, with the
  car read from them. The car may be stated on any of the shaft's rooms; when they state different
  cars the shaft's car is the least of each figure, and `differs` says so, so the measure is never
  larger than one room states. A shaft is found by its rooms' floor and id together, as room ids
  may repeat from floor to floor.
- `packages/cli/src/quantities/access.ts`: each way gets `lifts`, one per shaft it rides: the
  car, the landing doors passed (the opening into the shaft room where the way boards, and out of
  it where it leaves, with Grid's clear width), and the person's `lift_car` (and `door_width` for
  the car door when `lift_car` names no door) set against them. The words come from the message
  files (`access.lift.*`), not new English in the file.
- `packages/cli/src/brief/brief.ts`: `lift_car` in `FIGURES`; its `depth` (needed) and `door`
  (optional) read into the wish's `lift` and written back. `brief/lines.ts` gives one line per
  shaft. `mcp/briefTool.ts` describes the figure and its two fields; no new tool.
- `packages/cli/src/sheet/accessSheet.ts`: the sheet's lift step says the car when it is stated.
- No default car size: Grid sets a car only against the person's figure. No new tolerance: the
  comparisons use the joint allowance the other access figures use.
- Rooms text has no `lift car` line in this change: the rooms-text compiler belongs to another
  change at the moment. A plan with a car reads back with its floor in Grid's own terms, so the
  car is never lost; the line is for later.

## Done

- `packages/floorplan/src/geometry/__tests__/liftCars.test.ts`: the shaft found over three floors,
  the car read from any of its rooms, the least of two different cars and `differs`, a lone lift
  room its own shaft, the schema refusing a car door wider than the car.
- `packages/cli/src/mcp/__tests__/access.test.ts`: the lift way says the car, its door and the
  landing doors with their clear widths, and sets them against `lift_car`; a lift with no car says
  it states none.
- `packages/cli/src/brief/__tests__/`: `lift_car` read with its depth and door, refused without a
  depth, written back, and its lines met, missed and open.
- Checks: typecheck, lint, build, the vitest folders touched, ownWords and the contract test, the
  tolerances test, and the scoreboard (no count moves).
