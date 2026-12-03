# SHT-64: a revision block, the brief and the seen notes on a sheet

## Outcome

A client, check or access sheet can carry the plan's record of review, when asked for it:
`grid sheet --include revisions,brief,seen` and `grid_sheet include=[...]`.

- `revisions`: a revision block, one row per start marker beside the plan (`<plan>.markers.json`),
  oldest first, lettered A, B, C: the letter, the day it was set, who set it and its summary
  (the marker's note, else its name).
- `brief`: a page of the brief's lines against the plan (`<plan>.brief.json`), each met, missed,
  open or differing, by the same rules as `grid_write_brief`, never as a score.
- `seen`: a page of the check's notes set aside as seen (`<plan>.seen.json`), each with who set it
  aside, the day and the reason, and how many seen notes are new again since a part changed.

A sheet that is not asked for them prints none of it, as before: who set a marker or marked a
note is a name a person typed, kept beside the plan, and it goes on a sheet only when asked.

## Design

- `packages/cli/src/sheet/reviewPages.ts` (new): reads the three files beside the plan through
  the project (`readMarkers`, `readBrief` with `briefLines`, `readSeen` with `checkPlan` and
  `withSeen`) into one `SheetReview` record, and turns it into the pages (`reviewBodies`), pure.
  A file that can't be read is said in one line on its page, never a refusal of the sheet.
- Hooks in shared files, kept small: `SheetOptions.review` and three pages appended in
  `sheetPages` (`pages.ts`); `SheetMaking.include` read in `makeSheet` (`sheetFile.ts`); the
  `--include` option (`command/sheet.ts`, `main.ts`) and the `include` argument of `grid_sheet`
  (`mcp/writeTools.ts`), refused on a drawing or options sheet.
- The pages are `summary` pages, laid out as every table is (`pdf.ts` unchanged), so a long
  list flows onto continuation pages. Letters run A to Z then AA; at most `MARKERS_MAX` (20)
  markers exist, so A to T in practice.
- Words in `messages/en.ts` and `es.ts` under `sheet.review.*`. A brief line's own text is
  Grid's English as `grid_write_brief` writes it; a check note is said in the sheet's language.
- `seen/marks.ts`' and `versions/markers.ts`' headers say a sheet reads them only when asked.

## Done

- `packages/cli/src/sheet/__tests__/reviewPages.test.ts`: the revision rows lettered from the
  markers with day, by and summary; the brief page's lines met and missed; the seen page with
  reason and by; a sheet not asked carries none of the three; an unreadable file is one line.
- The tool refuses `include` with layout drawing or options; the command refuses an unknown word.
- ownWords, tolerances, contract, the tool list's ceilings; typecheck, lint, build, scoreboard.
