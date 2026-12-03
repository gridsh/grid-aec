# SHT-38: drawings on US paper at imperial scales

## Outcome

A person who works in feet and inches prints a drawing the way their office does:
`grid sheet --paper Letter --scale 1/4"=1'-0"` and `grid_sheet layout=drawing paper="ARCH D"
scale="1/8\" = 1'-0\""` are taken, not refused. The papers are Letter, Legal, Tabloid and ARCH A to
ARCH E beside A4 to A0; the scales are the architectural ones (`1/16"` to `1"` to the foot) and
the engineering ones (`1" = 10'` to `1" = 60'`), each a whole 1:N underneath (`1/4" = 1'-0"` is
1:48). A plan whose lengths are shown in feet and inches gets, when nothing is asked for, a US
paper and an imperial scale, and its scale bar is in feet; the title block and caption write the
scale as the person reads it (`1/4" = 1'-0" on ARCH D`). A metric plan prints as before.

## Design

- `packages/cli/src/sheet/usPapers.ts` (new): the US papers in millimetres, the imperial scales
  with how each is written, the reading of a typed imperial scale (two lengths, read by the one
  length reader of `types/units.ts`, whose ratio must be a whole N), the papers and scales a
  drawing tries for a plan (`drawingChoices`), and the scale bar's length and unit (metres or
  feet). Kept apart from the layout so the other sheet pages are untouched.
- `drawingPapers.ts`: `PaperName` takes the US names too, `paperSize` reads either set,
  `EVERY_PAPER` lists them for the command and the tool, and `scaleText` writes an imperial N as
  its imperial words. Small hooks only.
- `drawingSheet.ts`: the papers, the scales tried and the scales a refusal offers come from
  `drawingChoices`, not the ISO lists; the scale bar is in feet when the plan's lengths are; the
  foot is measured with the longest paper name tried so a longer name never overflows. The set
  records the scales it tried, for the answer line.
- `sheetFile.ts`: `--scale` reads `1:N`, `N` or an imperial scale; `--paper` reads any paper in any
  case, with or without the space (`arch-d`, `ARCHD`); the file name writes the paper without a
  space (`-1-48-ARCH-D`); the answer line names the scales actually tried.
- The tool: `paper` lists every paper; `scale` also takes the imperial text, through a small
  `text` reader on a number argument in `toolkit.ts`.
- The A3 elevations and sections page writes its scale bar in feet for a feet plan (`pdf.ts`, a
  few lines). Its scale stays metric: the page's scales are chosen with its other drawings.
- One new message key, `sheet.scaleBar.feet`, in every complete language.
- Decisions: a plan is "in feet" when its display length is `ft-in`. The scales are imperial for a
  feet plan; the papers are the one asked, else US for a feet plan or an imperial scale asked,
  else ISO. A metric plan asked for Letter keeps metric scales (Letter is used with metric in
  much of the Americas). The papers tried by default are Letter, Tabloid, ARCH C, ARCH D and ARCH
  E, smallest first; the scales 1/4", 1/8", 1/16" and 1" = 40'.

## Done

- `packages/cli/src/sheet/__tests__/usPapers.test.ts`: every paper's size, the imperial scales'
  N, the reading of typed scales and the refusals, the choices for a feet plan and a metric one.
- `drawingSheet.test.ts`: a feet plan drawn with nothing asked is on a US paper at an imperial
  scale with a scale bar in feet and its scale written `1/4" = 1'-0"`; Letter at 1:48 lays out at
  Letter's size; a metric plan is unchanged.
- `sheetFile`/command tests for `--paper Letter`, `--scale 1/4"=1'-0"`; the tool takes
  `scale: "1/4\" = 1'-0\""` and `paper: "ARCH D"`.
- ownWords, tolerances, contract and tool tests; typecheck, lint, build, scoreboard.
