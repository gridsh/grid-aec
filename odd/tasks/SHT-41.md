# SHT-41: the title block's own fields, in the sheet's language

## Outcome

An architect can hand over a drawing whose title block is filled: the client, the architect, the
drawing's title, its number, its revision index and date, the phase of the work and the scale,
each labelled in the sheet's language. A German sheet says "Projekt", "Maßstab", "Datum" and
"Vorabzug", not "Project" and "Draft", and its dates are written the way the place the building
is in writes them (01.12.2026 in Germany, 12/01/2026 in the United States) when the plan names
that place. No one has to finish the title block in CAD.

## Design

- The fields are the person's words, so they go where the sheet's other words go: the sheet
  words (`<plan>.sheet.json`, or `sheet` on `grid_sheet`), never the plan file. No convention in
  `types/floorplan.ts` is needed. `packages/floorplan/src/types/sheet.ts` takes `client`,
  `architect`, `number`, `revision`, `revisionDate` (a day, `YYYY-MM-DD`) and `phase`, all
  optional, each with a limit and the plan's text rule; `revisionDate` needs `revision`. The JSON
  Schema a tool shows gains them (a day's pattern is written as `pattern`).
- The phase is checked for claims like the other words a sheet prints (`claims.ts`): a phase
  such as "approved" is refused.
- `packages/cli/src/sheet/titleFields.ts` (new) is the one place the fields are worked out:
  `titleFieldRows` gives the rows of cells (client and architect; number, revision and phase),
  only those the words give, labelled in the sheet's language; `placeDate` writes a date in the
  form of the place the plan states (`site.country`), else as every sheet writes it. A drawing
  number on a drawing of several pages carries its page (`A-101 (2/3)`).
- Hooks, kept small because other changes touch the same files:
  - `drawingSheet.ts`: `DrawingWords.fields`, drawn by `titleBlock` as rows between the drawing's
    title and the scale, date and status; the date through `placeDate`. The foot measures the
    block as before, so the scale and paper that fit count the new rows.
  - `pages.ts`: the elevations and sections pages' `TitleBlockWords.fields` and date, from the
    client sheet's words (a check sheet takes none).
  - `pdf.ts`: those pages' title block draws one more row when there are fields, its rows a
    little lower so the block keeps clear of the scale bar.
  - `sheetFile.ts`: `makeDrawing` hands the words to the drawing.
- Words: the new labels in `en.ts`, `es.ts`, `fr.ts`, `zh.ts`; the German file gains the title
  block's slice (labels, status, month names, the drawing's title), a draft like the rest of it.
- The tool's description names the new fields in one sentence.

## Done

- `packages/floorplan/src/types/__tests__/sheet.test.ts`: the fields are taken, refused past
  their limits, a revision date that is no day or has no revision is refused, and the schema
  lists them.
- `packages/cli/src/sheet/__tests__/titleFields.test.ts`: rows only for the fields given, labels
  in German, dates in the place's form, the page on a number of a set.
- `packages/cli/src/sheet/__tests__/drawingSheet.test.ts`: a German drawing with the fields shows
  them, labelled in German, with the German status and the date in the place's form.
- The elevations page's title block on a client sheet shows the fields (`pages.test.ts`).
- ownWords, tolerances and contract tests; typecheck, lint, build, scoreboard.
