# 2026-12-12: grid sheet fills its sheets: the scale first, one frame for every floor, the elevations packed, and two warnings for a near empty sheet and a paper too large (SHT-88)

## For people

- The construction set's plans now share one frame: every floor at the same scale and in the same
  place on its sheet, so a corner two floors share falls at the same spot on both. The plot is the
  site plan's and no longer sets the plans' frame: a house on a large plot prints its plans at the
  house's scale, not at 1:500.
- The plans take the largest usual scale (1:50, 1:100, 1:200, 1:500) they fit the sheet at,
  upright or turned a quarter, upright when both fit. A scale you state that does not fit falls to
  the next that does, and the set's notes say so. The sample house's plans now print at 1:100 on
  A3, where they printed at 1:200.
- The elevations and the sections print two or more to a sheet at one scale, in rows on shared
  ground lines, centred on the sheet; one a sheet only when one alone does not fit.
- `grid ci` warns of a drawing sheet whose drawings cover less than 0.35 of its drawing area
  (`sheet/sparse`), and of a set on a larger paper than its drawings need (`sheet/paper-large`,
  naming the smaller paper). See [docs/construction-set.md](../docs/construction-set.md#how-the-drawings-fill-the-sheets)
  and [docs/ci.md](../docs/ci.md#the-sheets).
- A sheet's text is too small under 2.0 mm now, where it was 2.5 mm (`sheetTextLeast`): a set
  drawn by hand reads well at 2 mm on A3. Grid prints its own notes and figures at 2.5 mm still.

## For agents

- Two new codes, below, both warnings, from one more check in `grid ci` and `grid_ci`, after the
  sheets' text: `the drawing sheets full, on no larger a paper than their drawings need`. A
  `sheet/sparse` line's `where` is the sheet; `sheet/paper-large` has one line for the set.
- `sheet/text-small` and `pages/text-small` now warn under 2.0 mm, not 2.5 mm, unless the firm's
  `smallestText` says otherwise.
- Two new figures in the tolerances: `sheetSparseShare` (0.35) and `sheetPaperRoom` (5 mm).
- No scoreboard count moves: the counts are of the plan's checks, and the set's sheet checks are
  `grid ci`'s only.

## Codes

| `sheet/sparse` | {label}: its drawings cover less than {least} of its drawing area (in Grid's own construction set) | a drawing sheet's drawings covering {least} of its drawing area or more |
| `sheet/paper-large` | {label}: printed on a larger paper than its drawings need (in Grid's own construction set) | the smallest paper that holds every drawing of the set at its scale |
