# MSG-45: say when a drawing problem comes from Grid's own writer

## Outcome

When `grid write` (or the rooms-first tools) worked out the walls and the plan has not been
changed since, a wall fault in the check (a wall that stops short of its corner, a gap in a
straight side, a wall that runs past its corner) ends with one more sentence: Grid's own writer
made this geometry, so it is not an error of the person's survey and not a thing to patch with
raw walls; change the rooms text and write it again. A plan edited since it was written, or one
written by hand, gets the line as before.

## Design

- `packages/floorplan/src/geometry/writerMade.ts`: `madeByWriter(plan)` is true when the plan has
  its `written` stamp and the stamp's revision still equals the plan's own (`planRevision`), that
  is, nothing was changed since Grid wrote it. It never changes the plan.
- `validateWallFaults` (validate.ts) adds the sentence `issue.wall/made-by-writer` to the `short`,
  `gap` and `overrun` faults when `madeByWriter` holds. `wallFaults` itself and so `grid tidy`
  are untouched: only the check's message changes. No new code in the record.
- The sentence is in `messages/en.ts` and `messages/es.ts` only.
- Why the whole-plan revision and not each wall: the stamp holds one fingerprint, and a plan
  changed in any wall, room or opening may have a fault of the person's own making.

## Done

- `writerMade.test.ts`: a written plan with a corner fault says so; the same plan changed after
  writing, and a plan with no stamp, do not.
- Typecheck, lint, build, the wall-fault, validation, ownWords, tolerances and contract tests.
