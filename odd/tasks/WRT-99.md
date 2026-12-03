# WRT-99: say what a change of use from parking leaves behind

## Outcome

When a garage (a room whose use is parking) is given a use people live or work in, as with
`grid_rename_room`, the answer says three things it did not: the vehicle doors still in its walls
(a garage or roller door, each with its width), the step between the room's floor and the garage
slab and the wall to any garage that remains next to it, and that the room now counts in the
living area under air. Renaming a garage to a home gym no longer keeps a 4.9 m garage door
without a word.

## Design

- `packages/cli/src/edit/fromParking.ts` (new, pure): `parkingLeftBehind(survey, roomId, ...)`
  returns sentences. Vehicle doors: the room's doors (survey openings of the room) whose plan
  opening is of kind `garage` or `roller`. Remaining garage: another room of the same floor with
  use parking, not knocked in, that shares a wall with the room (`boundary`). The step is the
  difference of the two rooms' `floorOffset` (unstated reads as 0), the wall is named by id.
- The living-area sentence is the one `renameRoom` already says (`edit.conditioned.on`); the new
  sentences say the vehicle doors and the step and wall only, and the change's data carries them
  as `converted.fromParking`.
- `convert.ts` gets one hook after step 6: the lines are added to `said`. Nothing is changed on
  the plan: the doors are named, never taken out (a person decides).
- Messages `edit.fromParking.*` in `en.ts` (source) and `es.ts` (draft).

## Done

- `edit/__tests__/fromParking.test.ts`: a garage with a 4.9 m garage door and a neighbouring
  garage at another floor level, renamed to a gym: the answer names the door, the step and the
  wall, and says living area; a garage with no vehicle door or neighbour says none of the first
  two; a room that was not parking says nothing of it.
- ownWords, tolerances and contract tests, typecheck, lint, build, scoreboard.
