# 2026-12-02: a dividing line carries a wall above a stated height (SHT-61)

## For people

- A dividing line can carry a wall above a height (SHT-61): an arcade open below with a
  clerestory wall over it, a bulkhead between two open rooms. A nave rises above its aisles
  without a second floor faked over it: the section cuts the wall over the arches and the 3D view
  raises it, while the plan, the rooms and their areas read the line as open, as before. See
  "A dividing line that carries a wall above" in `docs/plan-file.md`.

## For agents

- No new code in the record. New wall field `above`, `{ from, to?, thickness? }` in metres from
  the line's floor, on a dividing line (`virtual: true`) only: the wall it carries, from `from` up
  to `to` (left out, the highest room either side that states its height, else the floor's
  height, else 2.70 m), `thickness` thick (left out, 0.20 m). Set it with `grid_set`. The schema
  refuses it on a solid wall (`read.above.virtual`) and a `to` not above `from`.
- `planSection` cuts it as a `wall` part with the line's id from `from` to its top, and its faces
  beyond the cut; `buildScene` gives the line both its divider and a scene wall of the same id
  whose elevation runs from `from` (so `grid_view` 3D, the stills, GLB and OBJ raise it).
