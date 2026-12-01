# 2026-12-01: a fit-out that changes its base as its own work, and bases on bases (CMD-85)

## For people

- A fit-out can now change the shell it is fitted out in without touching the shell's file: widen
  or take out a base door, demolish or move a base wall, knock two base rooms into one. The change
  is written into the fit-out as its own work (the old door kept as demolished, the new one new),
  and the base plan stays exactly as the earlier phase left it (CMD-85).
- A base plan may be a fit-out on a base of its own, so phase 3 can stand on phase 2 on phase 1. A
  chain of bases that comes back to a plan in it is refused.
- The base's rooms are read into the fit-out as existing, so a fit-out states only the rooms it
  changes. A fit-out that states every base room, under the base's ids or its own, reads as before.

## For agents

- A plan's `base` may name a plan that names a base of its own; it is read as it stands after its
  own work. A chain that comes back round is refused: "… its chain of base plans comes back to
  "<plan>", which it has read already …" (`base.chain.round`). The refusal "names a base of its
  own" is gone.
- A fit-out's wall or opening with a base wall's or opening's id that states `phase` restates that
  base part and is read in its place; one that states no phase is still refused as a clash.
- The base's rooms (after its own work) are read in as `existing`, after the fit-out's own,
  unless the fit-out has a room with the same id or one over the same floor; a base room on a wall
  the fit-out restates as `demolished` is `demolished`. `grid_areas`, `grid_check`, `grid_describe`
  and every reading tool see them; `grid_describe as=rooms` and `grid write` leave them out of the
  fit-out's own parts, as they leave out the base's walls.
- The edits (`grid_change_opening`, `grid_move_room_side`, `grid_merge_rooms`, `grid_add_opening`
  and every other tool that changes the plan through a patch) no longer refuse a change to a base
  wall, opening or room: the change is the work, and the answer says "The base plan "<plan>" is not
  changed: "<id>" … written into this fit-out …" (`base.work.restated.one`, `.many`). Still refused,
  with nothing written: a correction (`correction: true`) or a change of the whole plan that reaches
  a base part (the old "That change would touch the base plan" refusal), a change that would take a
  base part out of the plan altogether (`base.work.gone`), and any change to a base column, grid,
  stair or item.
- In a plan with phases, a new room on an existing wall that an edit makes longer now takes the
  added stretch into its outline, as an existing room does, instead of being left short of it.
- `grid_start_fit_out` takes a base that names a base of its own.
- No new code in the record.
