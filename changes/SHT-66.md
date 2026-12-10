# 2026-12-10: the construction set, the default of grid sheet, and no sheet says what drew it (SHT-66)

## For people

- `grid sheet plan.json` with no layout now makes the construction set: one vector PDF of
  numbered sheets, true to scale, black on white: a cover with the drawing index and the symbols
  and abbreviations used, a plan of each floor, the elevations, the sections, and the door and
  window and room schedules, every sheet under one title block (project, sheet title and number,
  scale, date, revision, status, drawn by, checked by). The client sheet and the others are `--layout client`, `check`, `access`, `works`, `drawing`
  and `options` (SHT-66).
- Two templates: ISO (A3, sheets A-01, metres) and US (ANSI B, sheets A-101, feet and inches).
  The plan file may keep the set's settings in `sheets` (template, paper, scales, north,
  dimensions, schedules, status, drawn by, checked by); they win over `<plan>.sheet.json`'s, and
  those over `firm-standards.json`'s, which may also list the sheets in the firm's order (SHT-66).
- No sheet or picture carries the label "General guidance, not your local rules" any more, and no
  PDF names Grid as its creator. The check sheet names rooms by their names and doors and windows
  by their marks, never by id. The title block's status is the one you give, Draft when none
  (SHT-66).
- A brief with `renders: false` keeps the 3D still off the client sheet's cover and its saved 3D
  views out (SHT-66).
- `grid sheet --set construction` names the construction set, the default with no `--layout`;
  `--paper` takes ANSI A to ANSI E as well. A side drawing from `grid export` carries no label in
  its title block. The access sheet's notes no longer name Grid (SHT-66).

## For agents

- `grid_sheet` takes no `layout` for the construction set, or `set: "construction"`; its pages
  carry `number`, the sheet number. `layout` is no longer required. The plan's JSON Schema has
  `sheets` (C47). A picture from `grid_view` or `grid_export` has no caption band and no label in
  its PNG metadata; the label stays in the answers' words. `grid_write_brief` takes `renders`
  (false for no renders), in `brief` and in `add`. `grid://docs/construction-set` is new. No new
  code in the record.
