# 2026-12-01: the title block's own fields, in the sheet's language (SHT-41)

## For people

- The sheet file now fills the title block: `client`, `architect`, `number`, `revision` with
  `revisionDate` and `phase` print in the drawing's title block and on a client sheet's elevations
  and sections pages, each labelled in the sheet's language. A German sheet says "Projekt",
  "Maßstab" and "Vorabzug" instead of "Project" and "Draft", and a plan that states its country
  has its dates written the way that place writes them (22.11.2026 in Germany) (SHT-41).

## For agents

- `grid_sheet`'s `sheet` (and `<plan>.sheet.json`) takes `client`, `architect`, `number` and
  `revision` (each at most 40 characters for the number and revision, the name limit for the
  others), `revisionDate` (`YYYY-MM-DD`, a day of the calendar, only with `revision`) and `phase`.
  Layout `drawing` prints them in the title block between the drawing and the scale; layout
  `client` prints them on its elevations and sections pages. A number on a drawing of every floor
  carries its page (`A-101 (2/3)`). The title block's dates follow `site.country` when the plan
  states one. A phase with an approval word is refused like the other words.
- German (`de`, a draft) now has the title block, caption and north words.
- No new code in the record.
