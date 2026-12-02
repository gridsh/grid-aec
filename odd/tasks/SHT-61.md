# SHT-61: a dividing line that carries a wall above a stated height

## Outcome

A dividing line (a virtual wall) can say it carries a wall above a height: open below, solid
above. An arcade between a nave and its aisles is one: the floor is open along it, and above the
arches a clerestory wall rises to the nave's ceiling. The section cuts that wall where the line
crosses it and draws its faces beyond the cut, and the 3D view, its stills and the 3D files
raise it as a wall from that height to its top. An agent no longer fakes a second floor to make
the nave rise above the aisles; the floor plan, the rooms, the areas and every check read the
line as the dividing line it is, as before.

## Design

- Schema (`types/floorplan.ts`, a small hook): a wall may state `above`, `{ from, to?,
  thickness? }`, in metres from its floor: the wall carried over the line, from `from` up to `to`,
  `thickness` thick. Optional and never defaulted (version 1), so every plan reads as before. Only
  a dividing line may state it (the schema refuses it on a solid wall, worded in the message
  files), and a stated `to` must be above `from`. No new numbered convention: it is a field of
  a wall like `retains` and `heightEnd`, and a dividing line stays a line on the floor.
- `geometry/carriedWall.ts` (new, the module of this change): `carriedWall(plan, wall)` works out
  the carried wall as a solid wall on the same line (its thickness stated, else a solid wall's
  default; its top stated, else the highest room either side that states its height, else the
  floor's height, else a solid wall's default: what a solid wall there would reach) with where it
  starts. Nothing for a line that carries none, or whose top is not above its foot. No new
  figure: the defaults are `WALL_DEFAULTS.solid`'s.
- Section (`geometry/section.ts`, a small hook where dividing lines are skipped): the carried
  wall is cut as a wall part from its foot to its top and its faces drawn beyond the cut.
- 3D (`geometry/scene3d.ts`, a small hook where dividing lines become dividers): the line is
  still a divider on the floor, and the carried wall is also a scene wall whose elevation runs
  from its foot to its top, so the app, the stills, the GLB and OBJ files raise it with no change
  of their own. A curved line carries a curved wall, its pieces lifted the same way.
- `grid_set` sets it on a wall with no change (it reads the schema's fields).
- Docs: `docs/plan-file.md` says what `above` is.

## Done

- `geometry/__tests__/carriedWall.test.ts`: the schema reads `above` on a dividing line and
  refuses it on a solid wall and with its top under its foot; the carried wall's top and
  thickness, stated and worked out; a section across an arcade cuts a wall part from the
  carried height to its top and none below it; the 3D scene holds a wall for the line whose
  outline runs from that height, beside its divider; a line without `above` is drawn as before.
- `types/__tests__/reading.test.ts`: the known wall fields list `above`.
- ownWords, tolerances and contract tests; typecheck, lint, build, scoreboard.
