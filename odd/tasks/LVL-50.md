# LVL-50: a riser or a shaft that is out of line from floor to floor is said

## Outcome

A plan can say a room is a shaft, riser or duct (use `shaft`, read from the words `shaft`,
`riser`, `duct`, `chase`), and Grid checks it from floor to floor as it checks a lift: a shaft
over a shaft on the floor below is held to it. A vertical duct that stands 0.9 m off the one below
(a dog-leg) is no longer unnoticed.

- A shaft room that lies over one on the floor below, but is moved from it by more than the stack
  shift, is named: how far and which way, or, when it is not moved as a whole, which sides stand
  off.
- A shaft room that lies over none on the floor below, while the floor below has a shaft that no
  shaft above lies over, is named as out of line with that one: how far and which way apart.
  Two shafts that stand on only one of the two floors are a riser that ends or starts there, and
  say nothing.
- A room marked `overhang: "meant"` is not said to be shifted. A room written to rise through
  floors is one outline copied onto each, so it is always in line.
- The finding is `room/shaft-out-of-line`, on the upper floor, carrying the same `shift` record as
  `room/stair-shifted`. A shaft is never a way out and joins no floors: stairs, lifts, the way-out
  routes and the area stacking read nothing of it.

## Design

- `types/floorplan.ts`: `shaft` joins the room uses (after `lift`); `USE_WORDS` reads `riser`,
  `duct`, `chase` as it; `messages/uses.ts` labels it in every language; the viewer and the
  estimate give it a colour and a plural. No new convention number: a use is a list entry.
- `geometry/shafts.ts` (new, pure): `shaftsOutOfLine(plan, outlines)` takes the shaft rooms level
  by level, pairs each with the room below it shares most with (at least `stairRoomOverlap` of the
  smaller), measures the pair by `shiftOf` (every side, as for a lift), then pairs the shafts left
  over on both levels by nearest centre. `floorJoins.ts` only exports `sharedShare`; its joins
  are not touched. Tolerances: `stackShift` and `stairRoomOverlap`, so none is new.
- `geometry/rules/check.ts`: one call after the lift findings; `types.ts` gains the code;
  `inspect.ts` and `catalogue.ts` map it to `room/shaft-out-of-line` with the shift entry;
  `notes.ts` words it; `messages/en.ts` and `es.ts` hold its sentence (`check.shaftOut.*`) and
  its `line.*` words; the check is listed under `stairs-line-up` in the coverage, which now looks
  at shaft rooms too.

Decision: one code for the shifted and the out-of-line shaft. Both are one fault, a vertical
run that does not continue straight, and the shift record tells how far.

## Done

- `geometry/__tests__/shafts.test.ts`: three floors, a riser straight (nothing said); a 0.9 m
  dog-leg on the third (said, floor, rooms, 0.9 m east); a riser that moves clear of the one below
  (said by nearest pairing); a riser starting on one floor (nothing); `overhang: "meant"` (nothing);
  `riser` and `duct` read as the use.
- result contract and catalogue tests, tolerances, ownWords; typecheck, lint, build, scoreboard.
