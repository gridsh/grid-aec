# LVL-55: a lift shaft that passes a floor, and the lifts' stops

## Outcome

An agent checking a tall building drawn with its lift shafts as rooms on every floor (rooms used as
`lift`, LVL-3) reads the lifts as a lift consultant's zoning table does, not as rooms:

- A lift room with no door on a floor, in a shaft that has a door on another floor, is a floor
  the lift passes without stopping. The check no longer says it has no door (`room/no-door`)
  and no longer looks for a route to it: an express bank passing twenty hotel floors is no
  longer forty check items. A lift room with no door on any floor of its shaft is still said.
- `grid_schedule of=lifts` gives the lifts: each car (a shaft, its rooms floor over floor), the
  floors it stops at (a door into it) with the rooms it opens onto, the floors it passes, its
  travel from the lowest stop to the highest in metres, whether it is a passenger lift; the
  banks (cars that open onto the same landing room) with their stops; and the floors with rooms
  that no passenger lift stops at. As text or CSV. No more rebuilding the zoning table from one
  door lookup per floor.

## Design

- `packages/floorplan/src/geometry/lifts.ts` (new, pure): `liftCars(plan, joins, graphs)` reads the
  lift joins `floorJoins` already finds (rooms used as a lift one over the other) into shafts,
  and each floor's route graph (`floorGraph`) for the doors into each shaft room: a room with any
  way through (a door, a doorless opening, an open side, a door blocked or locked) is a stop, one
  with none a pass. `planLifts(plan)` works the graphs and joins out itself for a reader, and
  adds the banks, the travel (`floorElevations`) and the floors no passenger lift stops at.
  `passingLiftRooms` is the set the check reads.
- A bank is the cars that share a landing room on some floor (they open onto one lobby), so no
  distance is needed and no new tolerance.
- Passenger or not: the plan has no field for it and the brief gives no convention number, so
  none is taken. A lift is a passenger lift unless its rooms' names call it a goods, service or
  freight lift, or a firefighting lift; the answer says it read this from the name. Named for a
  person to decide: a field (a new convention) would be firmer.
- `packages/floorplan/src/geometry/rules/check.ts`: one small hook. The passing lift rooms join
  the voids of their floor (no door needed, no route), as a void's rooms already do.
- `packages/cli/src/mcp/liftAnswer.ts` (new): the words and the CSV of `grid_schedule of=lifts`.
  `readTools.ts` gets the enum value, one line of description, the output shape and the one call.
- Words in `messages/en.ts` (and the draft `es.ts`), one block beside the module schedule's.
- No new message code: a passing floor is not a finding.

## Done

- `packages/floorplan/src/geometry/__tests__/lifts.test.ts`: a tower with an express bank of two
  cars stopping at the ground and the top floors and passing the floors between, a local car
  stopping at every floor, and a function floor no passenger lift reaches. The check gives no
  `room_without_door` for the passed floors (it did before), still gives it for a shaft with no
  door anywhere; `planLifts` gives the cars, stops, passes, travel, the bank and the floors no
  lift reaches.
- `packages/cli/src/mcp/__tests__/liftSchedule.test.ts`: `grid_schedule of=lifts` as text, data
  and CSV, on the same tower.
- Typecheck, lint, build, the vitest folders touched, ownWords, tolerances, contract, scoreboard
  not worse.
