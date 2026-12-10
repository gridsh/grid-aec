# 2026-12-10: wall take-off areas rounded as areas, and the sheet text limits in the tolerance table (FIX-4)

## For people

- The take-off by wall gives each wall's gross area, and both faces' gross and net areas in the totals, to
  0.01 m², where it gave the gross to the millimetre (SHT-68).
- The two figures the sheets' text is held to, 2.5 mm the least height and 0.05 mm the reach into a text, are
  in the table of tolerances and limits, `docs/tolerances.md`, and can be changed with it (QAR-24).

## For agents

- `grid_takeoff by=wall` rounds `gross`, `faceGross` and `faceNet` as areas (2 decimals), like `net`; a wall's
  lengths stay at 3 decimals. The `gross` of the other wall lines (`walls`, `wallTypes`) is still a length.
- `wallTakeoff(plan, options)` is listed in `docs/from-code.md` (SHT-68).
- New entries in `TOLERANCES`: `sheetTextLeast` (limit, 2.5 mm) and `sheetTextTouch` (tolerance, 0.05 mm),
  read by `sheet/text-small` and `sheet/text-over-line` (QAR-24). `withTolerances` can change them. No new code
  in the record.
