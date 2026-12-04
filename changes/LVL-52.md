# 2026-12-02: a storey added on top takes the cores and the building with it (LVL-52)

## For people

- A floor written on top of a building, such as a sixth storey copied from the ground floor, now
  takes the building with it: the stair and the lift written through the old top floor rise
  through the new one, the stair goes on up with a flight to it, so its way out is checked, and
  the floor joins the building even when its floor line was written after the building's `end`
  (LVL-52).
- Writing the plan and `grid diff` say first when storeys were added or taken off: the building,
  its storeys, its height and its homes before and after (LVL-52).
- `grid_add_storey` no longer copies a wall that rises through the old top floor onto the new
  floor as well, since that wall now rises through it (LVL-52).

## For agents

- `grid_write_rooms` (and `grid write`): when the text adds floors above a building's top floor,
  the text is changed before it is written: `through <old top>` on the building's room and column
  lines becomes `through <new top>`; each stair line from or to the old top floor gets a flight
  `<stair>-<floor>` to each new floor, in the stair room of the floor below; the building line takes
  the new floors (a block is written in the `floors` form, each floor's level stated). The plan
  keeps the changed text, so `grid_describe as=rooms` gives it. A change the compiler would refuse
  is not made. The answer says each change after the storey line.
- `grid_write_rooms` and `grid_diff`: a line right after the first (after "Compared with" for the
  diff), for each building whose storeys changed: `Storeys added: building "<id>" 5 → 6 storeys
  (new: "l5"), height 14.85 → 17.85 m, homes 5 → 6.` (`Storeys taken off` when fewer; the whole
  plan is "the building" when it names none; homes are left out when neither version has flats).
- No new code in the record.
