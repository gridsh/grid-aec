# 2026-12-12: grid ci checks the set that ships, Grid's own or the composed one (SHT-86)

## For people

- `grid ci` checks one set, the one that ships, and its first line says which. With a set you composed
  and made with `grid compose`, named with `--composed <set.pdf>` or by `"composed": "<set.pdf>"` in
  the plan's `<plan>.sheet.json`, it checks that set's pages against the plan and no longer builds or
  fails on Grid's own construction set, which nobody prints then. With none named it checks Grid's own
  set, as before. `--sheets both` checks both, each as when checked alone, and `--sheets own` checks
  Grid's own set though the sheet file names a composed one (SHT-86).
- `grid ci --repeat` builds Grid's own set twice only when it is one of the sets checked (SHT-86).
- Each line of a composed set's check names the page, the place on it in millimetres and what to write
  or move, so a set can be corrected and checked again until it passes (SHT-86).

## For agents

- `grid_ci` takes `sheets` (`own` or `both`) and answers `set` (`own`, `composed` or `both`); its text
  opens with one line saying which set was checked. `composed` now stands in place of Grid's own set:
  with it, no `sheet/*` check runs, where it ran beside Grid's own set before.
- `composed` may be named by the plan's words file, `<plan>.sheet.json`, as a new optional key
  (`"composed": "exports/set.pdf"`), so `grid_ci` with no argument checks the set that ships.
- `sheets=both` with no composed set named, and `sheets=own` with `composed`, are refused with a
  sentence saying what to give.
- The wording of every `sheet/*` code now says it is about Grid's own construction set, and of every
  `pages/*` code that it is about the composed set. No new code in the record.
