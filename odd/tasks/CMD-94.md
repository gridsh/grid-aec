# CMD-94: count, colour and compare by any fact: two-way counts, ratios, dates, headcounts

## Outcome

A facility manager's questions about the plan's facts are one call each, never a script:

- "Area per department per floor" is `grid_count by=department then_by=floor sum=[area]`: a
  table of each department split by floor, each cell with its count and its sums.
- "Square metres per seat" is `grid_count sum=[area] per=seats`: each group's sums divided by
  its total of `per`, as a ratio with its unit named (`m² per seats`).
- A sum over a fact that some parts hold as text (`head count` = `"TBC"`) names those text values
  and how many parts give each, instead of counting them only as "with none".
- "How many people sit in each room" is the new room and floor field `occupants`: the people the
  occupancy file beside the plan seats there, counted, never named. With no occupancy file the
  field is not stated.
- A date written the ISO way (`2026-05-01`) is compared as a date: `moved in < 2026-06-01`,
  `inspected >= 2025-12-31` find and count, where before they were refused as text.
- Two rooms that state the same number are a note of `grid_check` (`room/number-twice`), worth a
  look, naming the rooms and the number.
- `grid draw --colour department` (any field or fact `grid_fields` lists) colours each room, wall,
  door and window by its value, with a key, as `grid_view colour=department` does; `grid_view
  colour=finish` tints each room by its floor finish, as `grid draw --colour finish` does.
- A field or fact of numbers is coloured on an ordered ramp, light to dark, with the key in value
  order (lowest first), its values put in bands when there are more than the ramp has steps.

## Design

- `packages/cli/src/quantities/pivot.ts` (new): `splitGroups` (each group of `by` split by a
  second field, by `groupParts`, so every cell is counted and summed the way a group is),
  `ratiosOf` (a group's sums over its total of `per`; none where that total is 0), and
  `textInSums` (the text values a summed field holds, by value and count). `grid_count` in
  `readTools.ts` takes `then_by` and `per`, and adds `split`, `ratios` and `notNumbers` to its data.
- `packages/cli/src/quantities/dates.ts` (new): an ISO date (`YYYY-MM-DD`, optionally with a time)
  read as a day number. `query.ts`'s `readCondition`, `checkCondition` and `meets` take an ordering
  test on text when the value given is a date, and compare both sides as dates; a part whose value
  is not a date does not meet it.
- `packages/cli/src/occupancy/headcount.ts` (new): each room's count of people from the occupancy
  file (`readOccupancy`, `linkSeats`): the names are counted and dropped there. `askPlan` takes
  `occupants` (room id to count) and gives the `occupants` field of a room and, summed, of a floor;
  `grid_fields`, `grid_find` and `grid_count` pass it. An occupancy file Grid cannot read leaves the
  field not stated; `grid occupancy` says why.
- `packages/cli/src/quantities/colourBy.ts` (new): the parts of a floor coloured by a field, one
  colour per value from the group palette, or (CMD-94) on a numeric ramp in value order.
  `grid_view`'s `paintOf` and `grid draw` both call it, so the two pictures colour alike.
  `drawShow.ts` passes any other `--colour` word on, and `draw.ts` reads it as a field once the
  plan is read; a name the plan has no field or fact for is refused with the nearest one.
- `room/number-twice`: `packages/floorplan/src/geometry/roomNumbers.ts` (new) finds the rooms that
  state one number on the same plan (a zone's number is its room's, so zones are left out), and
  `validate.ts` adds the note; its wording is in `en.ts` and `es.ts`, its entry in the catalogue,
  its row in `changes/CMD-94.md`.
- Decisions: the second grouping is its own argument (`then_by`) rather than a list in `by`, so
  every call that passes `by` today is read as before. The field is `occupants`, not `headcount`,
  because a fact called "head count" is matched whatever its spaces, and plans already carry one.
  The ramp has seven steps; more distinct values are put in seven bands of equal width. No new
  convention, no tolerance: the steps are colours, not a measure.

## Done

- `quantities/__tests__/pivot.test.ts`: a two-way count by department and floor, a ratio per seat,
  a zero total giving no ratio, text values in a sum named.
- `quantities/__tests__/dates.test.ts`: ISO dates read, compared before and after, a value that is
  not a date not meeting, a non-date given to `<` on text still refused.
- `occupancy/__tests__/headcount.test.ts`: counts per room and per floor, no names in the answer.
- `quantities/__tests__/colourBy.test.ts`: a numeric ramp in value order, bands past seven values,
  text values in the palette.
- `command/__tests__` and `mcp/__tests__`: `grid draw --colour department` draws the key;
  `grid_view colour=finish` is no longer refused; `grid_count then_by` and `per` answer.
- `packages/floorplan` validation test: two rooms numbered 2.01 give `room/number-twice`.
- Typecheck, lint, build, own-words, tolerances and contract tests; the scoreboard not worse.
