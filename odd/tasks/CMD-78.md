# CMD-78: the openings, existing against proposed

## Outcome

A person working on an existing building asks for the window and door table of the survey
against the proposal and gets it in one call, with nothing worked out by hand:

- `grid_schedule of=openings compare=<what>` gives one row per opening, paired by where it stands
  (as `grid_diff` pairs them, never by id alone): its mark, its type, the face of the building it
  is on (north, south-east… or inside), the rooms on its two sides, its existing and proposed
  width, height and sill, its hole area before and after, the change in area and its status.
- `compare` names what the plan is set against: `phase` (the plan's own state before its work),
  a marker's name or any version `grid_diff since` takes (`git`, `last`, a revision, a date), or
  another plan file in the project (a name ending `.json`, the survey kept as its own file).
- The status is one of: `kept` (same size and sill), `widened` (more hole), `narrowed` (less hole),
  `altered` (the same area, another size or sill), `new` (no opening there before), `reopened` (an
  opening there before was blocked up and is open again), `blocked` (the hole is filled and the
  wall stays) and `removed` (the wall it was in is gone too).
- A blocked-up opening that the survey draws is an opening with the fact `blocked: true` (a fact of
  the person's own, CNT-9): it is listed, its hole counts as no area.
- Totals: the hole area before and after and the change for each face, each room (an opening
  between two rooms counts in both), and the whole plan, and how many of each status.
- `format=csv` gives the same rows, then the totals, as CSV.
- A check sheet of a plan with phases has a page "Openings, existing and proposed" with the same
  rows and totals, compared by phase.

## Design

- `packages/cli/src/quantities/openingChanges.ts` (new, pure): `openingChanges(earlier, later,
  comparison)` builds the rows from the core's `compareBuildings` (its `aligned` plan holds the
  earlier openings under the later ids, so a pair is one id), the schedules' rows for marks and
  rooms (`openingSchedule`) and the plan's faces (`planFacing`). `openingChangesByPhase(plan)`
  compares a plan with itself by phase as `grid_diff since=phase` does (`planInState`,
  `roomsAsTheyStood`, `phases: false, work: true`). `openingChangesCsv` writes the CSV.
- `packages/cli/src/versions/openingsCompared.ts` (new): reads what `compare` names: `phase`, a
  version through `namedVersion`, or a plan file through `loadPlan`, then compares both in their
  state after their work.
- `packages/cli/src/mcp/openingChangeAnswer.ts` (new): the answer's words, in the speaker's
  language. `readTools.ts` only adds the `compare` argument to `grid_schedule`, its output schema
  and the one branch that calls it; `compare` is refused with any `of` but openings and with `state`.
- `sheet/pages.ts`: the check sheet adds the page when the plan states phases.
- Words in `messages/en.ts` and `es.ts`, under their own `schedule.change.` keys.
- Decisions: a size change is said as widened or narrowed by its hole area, since a conservation
  table reads the change in glass and hole, and `altered` when the area stays; `blocked` and
  `removed` are told apart by whether the wall the opening was in still stands (by id, or redrawn);
  "same" is the `joint` tolerance, so no new tolerance. The sheet compares by phase only: a marker
  or file there would need the sheet tool to take a compare argument, left for later.

## Done

- `quantities/__tests__/openingChanges.test.ts`: the refurbishment plan by phase (the bathroom door
  widened, the south window blocked, the new living room window and study door new, the kitchen
  door removed with its wall), a blocked opening reopened and an open one blocked by the fact,
  the totals per face and room adding up, and the CSV.
- `mcp/__tests__/openingChanges.test.ts`: `grid_schedule of=openings compare=phase`, against a
  marker and against a survey file, the refusals, and the output schema.
- The sheet test: a check sheet of a phased plan holds the page.
- ownWords, tolerances and contract tests; typecheck, lint, build, scoreboard.
