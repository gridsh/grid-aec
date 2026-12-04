# 2026-12-01: grid_compare's picture shows what differs and what is compared (CMD-92)

## For people

- The picture of options side by side marks the rooms that moved, the rooms that serve another use
  than in the first option (a kitchen and a toilet that swapped places) and the rooms one option
  lacks, each in its own colour with a label, a caption under each option naming them, and one line
  over the sheet saying which options are compared with which and what the colours mean. Each
  option's letter has its own row above its drawing (CMD-92).
- The written comparison no longer lists a door or window whose size reads the same on both sides,
  or a door that opens into the same room as before, and no longer says "0 bedrooms, 0 beds" of an
  option with none (CMD-92).

## For agents

- `grid_compare` with `picture` true draws the marks, captions and heading above, in the call's
  language (`compare.sheet.*` in the message files); `grid_view` and the sheets are drawn as
  before. The written answer's option lines leave out the bedroom and bed counts of an option with
  neither, and `openings changed` leaves out an opening whose width, height or sill reads the same to
  the centimetre. No new code in the record.
