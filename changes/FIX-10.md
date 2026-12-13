# 2026-12-13: the title block's labels and revision rows are never under Grid's own least text (FIX-10)

## For people

- The field labels of every sheet's title block ("PROJECT", "TITLE", "SCALE" and the rest) now print
  at 2.0 mm, no longer 1.8 mm, so `grid ci` no longer warns `sheet/text-small` on the cover, the
  site plan and the setting-out plan of Grid's own sets. The block is a little taller, as its
  height follows from its text, and still sits inside the frame on every paper.

## For agents

- The block's smallest text is read from `sheetTextLeast`, not copied: a firm that changes the
  figure's use keeps the block in step. No new codes.
