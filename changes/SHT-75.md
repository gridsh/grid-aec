# 2026-12-11: the construction set's cover carries the author's idea, assumptions, items to decide and notes, the areas by level and key figures, and a plan picks its own sheets (SHT-75)

## For people

- The construction set's cover now opens with your own words (SHT-75): under the project's name,
  the design idea, "Assumed, please confirm", "To be decided" and "Notes", then the areas by
  level and the key figures (gross and net area, storeys, height), then the drawing index and
  the symbols as before. Write them in the words file beside the plan (`idea`, `assumed`,
  `toDecide`, `notes`); each wish the brief marks assumed is listed for you to confirm too. Words
  that do not fit go on over a second cover page; nothing is cut.
- A plan can choose its own sheets: `"sheets": { "list": ["cover", "plans", "sections"] }` in the
  words file prints those families in that order, over the firm's list. The cover is always
  printed first. A family listed with nothing to draw for the plan is said in the set's notes.

## For agents

- The sheet words (`grid_sheet`'s `sheet`, `<plan>.sheet.json`) take `idea` (up to 3 paragraphs),
  `assumed`, `toDecide` and `notes` (up to 20 lines of 300 characters each), and `sheets.list`,
  the set's families in this plan's order, each refused with the field and the limit. The
  construction set prints them on its cover. Its notes (`grid_sheet`'s `note`, `grid sheet`'s
  standard error) say when the cover carries no idea and no assumptions, naming `idea`,
  `assumed` and `toDecide`, and name each family a list gives with nothing to draw. No new code
  in the record.
