# 2026-12-01: default sizes, words and currency that follow the plan's place (MSG-44)

## For people

- A plan in feet, or one that says it will be built in the United States, gets 3 ft × 6 ft 8 in
  doors, 4 ft windows on a 3 ft sill and 4 1/2 in inside walls wherever the person left the size
  out, its ground floor is the "First floor" and the skirting is a baseboard; the estimate's rate
  card offers the place's currency (USD in the United States, EUR in Germany) instead of an
  example in euros. Every other plan keeps Grid's metric sizes. These are Grid's own conventions,
  not rules (MSG-44).

## For agents

- `grid_write_rooms`: rooms text for a plan in the United States, or in feet with no country, that
  has no `walls`, `doors` or `windows` line is written with those lines before its first line
  (`walls outside 6.5in inside 4.5in`, `doors height 6ft8in`, `windows sill 3ft height 4ft`), kept
  in `written.text` and the read-back, and the answer has one more line naming them. Problems,
  warnings and guesses keep the text's own line numbers.
- `grid_add_opening`, `grid_split_room` and `grid_add_room`: a size left out is the place's (a
  door 3 ft × 6 ft 8 in, a window 4 ft × 4 ft on a 3 ft sill, a split's wall 4 1/2 in and its door
  2 ft 8 in wide in the United States).
- A plan with no floor list, in English and placed in the United States, names its floor "First
  floor".
- `grid_takeoff for=estimate`: `rateCard.currency` is the place's currency code when the plan
  names a country Grid knows the currency of (or is in feet with none: USD), else empty as before;
  the line pricing it names that code, or `<three-letter code>` in place of the old `EUR` example.
  The skirting's line and the take-off's text say "baseboard" in the United States; the rate key
  stays `skirting`. No new code in the record.
