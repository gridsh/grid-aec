# 2026-12-01: drawings on US paper at imperial scales (SHT-38)

## For people

- `grid sheet --layout drawing` prints on Letter, Legal, Tabloid and ARCH A to ARCH E as well as
  A4 to A0, and takes imperial scales: `--scale 1/4"=1'-0"` (1:48), `1/8"=1'-0"`, `3/16"=1'-0"`,
  `1/2"=1'-0"` and the engineering `1"=20'`, written that way on the sheet. A plan in feet and
  inches is drawn, when nothing is asked, at an imperial scale on a US paper, with its scale bar
  in feet; so is the scale bar of the elevations and sections pages of its client and check
  sheets. A metric plan prints as before.

## For agents

- `grid_sheet` with `layout` `drawing`: `paper` also takes `Letter`, `Legal`, `Tabloid` and
  `ARCH A` to `ARCH E`; `scale` also takes text, `1:48` or an imperial scale such as
  `1/4" = 1'-0"`, and answers its N (`scale: 48`). A scale whose two lengths make no whole N is
  refused in one line. For a plan whose `display.length` is `ft-in` and no scale or paper given,
  the scales tried are 1/4", 1/8" and 1/16" to the foot and 1" = 40', the papers Letter, Tabloid
  and ARCH C to E, and the answer's line names the scales tried. An imperial scale is written
  `1/4" = 1'-0" (1:48)` in the answer's first line, and the files are named with the paper
  without a space (`plan-drawing-1-48-ARCH-D.pdf`). A refusal of a floor too large offers papers
  and scales of the same kind.
- No new code in the record.
