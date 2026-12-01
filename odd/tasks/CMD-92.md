# CMD-92: grid_compare's picture shows what differs and what is compared

## Outcome

A person or an agent who asks `grid_compare` for a picture sees, without hunting, which rooms
moved, which now serve another use, and which one option has and the other lacks. Each option's
sheet column carries its letter clear of the plan and a caption naming what differs in it; one
title line over the sheet says which options are compared, which is the base and what the colours
mean. The written answer no longer lists a door that is the same on both sides, and no longer says
"0 bedrooms, 0 beds" of a plan that has none.

## Design

- `packages/viewer/src/picture/compareMarks.ts` (new): `withRoomMarks(picture, marks)` draws the
  rooms it is given on a plan picture in one colour for each kind (`moved`, `use`, `missing`) with a
  short label at the room. It works out nothing; the marks come from the caller.
- `packages/cli/src/draw/compareSheet.ts` (new): `compareSheet` works the marks and captions out
  of the surveys and `comparePlans`' answers: against the first option, a room whose name is
  there at another place (the ones `roomsMoved` names), a room whose middle stands in a room of the
  first option that serves another use or has another name (a kitchen and a toilet swapped), and a
  room whose name the other option has not. No new distance or area is used: the places are the
  core's, the test of "in a room" is a point in an outline.
- `sheetView` (`draw/views.ts`) takes, on each entry, optional `marks`, `caption`, and a
  `headline` for the sheet: the header is two rows (the headline, then each option's title in its
  own row above the plan), so no title sits on a drawing, and a caption sits under each column.
  An entry with none draws as before (`grid_view`, `grid_sheet`).
- Words go in `packages/floorplan/src/messages/en.ts` and `es.ts` under `compare.sheet.*`.
- `compare.ts`: an opening whose width, height or sill reads the same to the centimetre, or whose
  door opens into the same room as before, is not listed as changed; `readTools.ts` writes the
  bedroom and bed counts only for a plan that has a bedroom or a bed.
- `serveTools.ts` is not touched.

## Done

- `packages/cli/src/draw/__tests__/compareSheet.test.ts`: a swapped kitchen and toilet is marked
  `use` in the second option and named in its caption; a moved room is marked; a room only one
  option has is marked in that option; two equal plans have no marks and the sheet is as before.
- `packages/viewer/src/picture/__tests__/compareMarks.test.ts`: marks add nodes in the kind's colour
  and none when given none.
- `compareRooms` / `compareOpenings` tests: a door the same on both sides is not listed; a plan
  with no bedroom says no bedrooms.
- `ownWords`, tolerances and contract tests, then typecheck, lint and build.
