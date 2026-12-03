# LVL-45: a ramp's gradient profile, with its transitions, and a sharp change of grade questioned

## Outcome

An agent drawing a car park ramp can say how it climbs, not only where it runs:

- A ramp MAY state `profile`: the stretches it climbs in, from its edge on `from` along its run,
  each with its `slope` in percent and its `length` in metres along the run. One stretch MAY leave
  its length out; Grid then works it out from what the floors' rise leaves after the others. So a
  1 in 10 ramp with 1 in 20 transitions at both ends is written as three stretches, and Grid says
  how long it has to be.
- The take-off (`grid_takeoff`) and the description (`grid describe`, both forms) give each
  stretch's slope, length and rise, from the lower end up, and the length the profile needs in all.
- `grid check` says when the profile does not fit the ramp: its stretches climb more or less than
  the floors' rise (`plan/ramp-profile-rise-differs`), or it needs a run longer or shorter than the
  one drawn (`plan/ramp-profile-length-differs`, "needs 33.50 m along its run; its run is 24.00 m").
- `grid check` questions a sharp change of grade (`plan/ramp-grade-change`): where the slope
  changes by more than Grid's own figure, `rampGradeChange` in the tolerance table, at one place.
  The floors at the two ends are level, so a ramp with no profile changes grade by its whole slope
  at its foot and at its head, and a steep one is questioned until a gentler stretch is stated.
  It is a warning about the drawing, Grid's own figure, never a code's.
- `grid_add_ramp` takes `profile` too.

## Design

- `types/floorplan.ts`: `profile` on `RampSchema`, an optional list of `{ slope, length? }`, at
  most `RAMP_RUN_MAX` stretches, at most one without its length and that one not flat. C29's text
  says it. This widens C29 and takes no new convention number.
- `geometry/parking.ts`: `planRamps` lays the profile out from the lower end (`RampSegment`:
  where it starts along the run, its length, slope, rise and whether Grid worked its length out),
  `profileLength`, and the grade changes along the ramp, the level floors at both ends included.
  `rampIssues` adds the three warnings. Kept apart from the ramp's other fields so the ramp end
  levels another change adds sit beside it without conflict.
- `geometry/tolerances.ts` and `docs/tolerances.md`: `rampGradeChange` (8 percentage points),
  `rampProfileRiseDiffers` (0.02 m) and `rampProfileLengthDiffers` (0.05 m), Grid's own figures.
- Words: `messages/en.ts` and `es.ts`; the catalogue in `packages/rules/src/result/catalogue.ts`;
  the codes in the fragment.
- CLI: `quantities/takeoff.ts` (`segments`, `profileLength` on `RampFigures`), `mcp/readTools.ts`
  (its output schema and a line per profiled ramp), `mcp/outputFields.ts`, `describe/facts.ts`
  and `describe/card.ts`, `edit/parking.ts` and `mcp/parkingTools.ts` (`profile`, each stretch
  written `slope,length` or `slope` alone).
- Not here: the rooms text `ramp` line (another change owns `rooms/`; `raw ramp` and `grid_set`
  carry `profile` already, as JSON), and drawing the profile in the section or in 3D, which still
  take one straight slope from floor to floor.

## Done

- `packages/floorplan/src/geometry/__tests__/rampProfile.test.ts`: the three-stretch ramp laid
  out, its open stretch worked out, the length it needs said against the run, the rise that does
  not add up, the sharp change questioned on a plain steep ramp and not on one with transitions,
  and the schema refusing two open stretches.
- CLI tests: the take-off and the description give the stretches; `grid_add_ramp` writes a
  profile.
- Typecheck, lint, build, the tests of the folders changed, the own-words, tolerances and
  contract tests, and the scoreboard not worse.
