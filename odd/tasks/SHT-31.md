# SHT-31: the taped table and the trace image on sheets

## Outcome

- The check sheet has a "Taped lengths" page that lists every length taped on site against the
  drawing, the ones that differ first, then the ones that could not be measured, then the ones
  that agree. Each row says what was taped, the two figures, and how far off the drawing is.
- The check sheet's first page says how many taped lengths differ, so a sheet that finds nothing
  else never reads as clean while a tape is out.
- A sheet of a plan whose trace image can be read has a "Drawn from" page after the floor pages:
  the trace image on the left, the plan drawn from it on the right, and the line that says how the
  image is placed. No agent needs to build its own PDF to put a sketch next to the plan.

## Design

- `packages/cli/src/sheet/tapedSheet.ts`: `tapedBodies` and `tapedNote`, made from `tapedRows`
  (`taped/table.ts`) and the record's own wording (`tapedWhatSaid`, `tapedFiguresSaid`,
  `tapedMissingSaid`). The sheet measures nothing of its own.
- `packages/cli/src/sheet/drawnFrom.ts`: the page's body (`drawnFromBody`) and its drawing
  (`drawDrawnFrom`), given the trace picture `readTrace` read. The page's picture is a new kind,
  `trace`, of `SheetPicture`; it carries the picture and the floor.
- `pages.ts` gets small hooks only: `SheetOptions.trace`, the two insertions in `sheetPages`, and
  the picture kind. `pdf.ts` gets one branch in `drawPage` and one in `region`. `sheetFile.ts`
  reads the trace through `readTrace` and hands it to `sheetPages`.
- Words are keys in `en.ts` and `es.ts`; the figures use the report's `report.taped.*` words.
- Decision: both go on the check sheet; the drawn-from page is also on the client sheet, as it is
  provenance of the drawing. The taped page is the check sheet's alone (a check, not a drawing).

## Done

- Tests in `packages/cli/src/sheet/__tests__/tapedSheet.test.ts` and `drawnFrom.test.ts`: the
  order of rows, the summary note, no page for a plan with no taped lengths or no readable trace,
  and a sheet made as a PDF with both.
- `coverage.ts` says what the sheet now does with `taped` and `referenceImage`.
- Typecheck, lint, build, the sheet tests, ownWords, tolerances and contract tests pass.
