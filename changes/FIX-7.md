# 2026-12-11: build-up hatches slant alike on every sheet, the cover fits one page, cover words checked for claims (FIX-7)

## For people

- The wall, floor and roof types sheet and the details sheet drew a build-up's diagonal hatches
  leaning the opposite way to the plans and sections. They now lean the same way on every sheet,
  so insulation reads as insulation wherever it is drawn.
- The cover's areas by level and key figures now stand in the right-hand column under the symbols
  key. The set's cover for the sample house with a two-paragraph idea and a few assumed lines is
  one page, not two. Text too long for the page still goes on over a second cover page, and
  nothing is cut.
- The cover's design idea, assumed lines, items to decide and notes are checked for approval and
  access claims ("approved", "complies", "accessible" and their kin) as the headline and
  introduction are: a sheet words file with one is refused, naming the field.

## For agents

- `grid_sheet` refuses a words file whose `idea[i]`, `assumed[i]`, `toDecide[i]` or `notes[i]`
  holds such a claim, as it does for `headline` and `intro[i]`; a line wholly in quotes is left as
  the author's. On the cover page the `cover-areas` and `cover-figures` groups now sit in the
  key's column. No new codes.
