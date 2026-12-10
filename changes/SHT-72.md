# 2026-12-10: the construction set draws interior elevations, and its room schedule gives each room's finishes (SHT-72)

## For people

- The construction set (`grid sheet`) now has interior elevations: every wall of each kitchen,
  bathroom, toilet and utility room seen from inside, one view a wall, with its doors and windows,
  the fixtures and fitted items against it at their heights, the wall finish named, the dimension
  chains and the floor and ceiling levels. Each view is titled by its number, room and wall
  ("3. Bathroom, south wall"), drawn at 1:20, 1:25 or 1:50 as the sheet allows, and the plans
  mark each room's views with the same numbers (SHT-72).
- The set's room schedule gives each room's floor, walls, ceiling and skirting finishes beside its
  area when a room of the plan states one; a finish the room does not state shows a dash (SHT-72).

## For agents

- `grid_sheet`'s construction set has a family `interior-elevations` (A-401 … on the US template)
  between the sections and the schedules; a firm's `list` may name it.
- `grid_schedule of=rooms`: on a plan where a room states a floor, walls, ceiling or skirting
  finish, each row has `finishes` (`floor`, `walls`, `ceiling`, `skirting`: the room's own names,
  null where it states none, `skirting` false where it states it has none), and the CSV has the
  columns `floor finish`, `wall finish`, `ceiling finish` and `skirting`. Any other plan's rows
  are as before. No new code in the record.
