# 2026-12-01: a works sheet, before and after (SHT-32)

## For people

- A plan with building work can now be printed as a builder's pack in one go (SHT-32).
  `grid sheet --layout works` writes a works sheet: the floor area before, after and gained; each
  floor drawn three times at one scale, as it stands, what is to be demolished and as it will be,
  each with its key and the floor's part of the work listed beside it; the elevations before and
  after; the quantities of the work in three lists (demolish, make good, new); the rooms before
  and after, the doors and windows that go and come, and notes. On a plan built in Spain, or
  written in Spanish, it draws demolition in yellow and new work in red, as Spanish works drawings
  do; elsewhere in black and grey. The client sheet of a plan with work now says on its cover that
  the plan holds building work and how much floor area the work gains.

## For agents

- No new code in the record. `grid_sheet` takes `layout=works` (`<name>-works.pdf`, with a
  picture of each page; `sheet` words are refused for it, as for check and access; a plan with no
  phases is refused, naming `grid_start_works` and `grid_set_phase`). Its pages are `summary`,
  then three `floor` pages per floor (existing, demolition, proposed), two `elevations` pages
  (before, after), the take-off lists, the rooms and the doors and windows of the work and the
  notes, all `summary`. The convention is read from `site.country`, else the sheet's language.
  A client sheet of a plan with phases adds a cover paragraph and the figure "net area gained by
  the work". New keys: `sheet.works.*`. The take-off lines and their rules are printed as
  `grid_takeoff for=change` words them, in English.
