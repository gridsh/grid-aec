# 2026-12-01: free floor and the way for a body keep clear of placed furniture (CMD-96)

## For people

- The free floor now takes off the furniture placed in the plan (sofas, tables, chairs, beds,
  desks) as well as the fixtures, so a furnished lounge no longer reads almost all free. The
  floor the furniture takes is given apart, with the free floor as it would be with the furniture
  left in, and the line names what was taken off, counted by kind. A rug takes none.
- Asking whether a 1.2 m way stays clear past the furniture now reads plainly: the answer names
  the fixtures, furniture and columns it kept clear of and never says the plan holds no furniture
  when it does (CMD-96).

## For agents

- `grid_areas`: rooms, zones, floors, flats and the plan carry `furniture` (m², the floor the
  furniture stands on beyond the fixtures', only where furniture stands) beside `fixtures`, and
  `free` is the net less both, so `free + furniture` is the free floor with the furniture left in.
  A room with furniture and no fixture carries `fixtures: 0`. The plan's `takenOff` counts what
  was taken off by kind. The total's line is "Free floor: {free}, the net less the {taken} taken by
  {items}." followed by "The furniture alone stands on {furniture}; with it left in, the free floor
  is {withFurniture}." when the plan holds furniture; a room's line reads "(fixtures stand on X,
  furniture on Y)" or "(furniture stands on Y)". The free floor measure's three rule texts count
  furniture; a rug and an item hung above the floor take none.
- `grid_measure what=use` and `what=route`: the rule under the indicators names what they kept
  clear of, counted by kind ("(1 shower, 2 chairs, 4 sofas)"), and says the plan holds no
  furniture only when it holds none. On `what=route` the rule (`rule` in the data) says the walked
  length and the widest circles are the empty room's and the way for a body keeps clear of what
  stands; "Each room on the way, clear of its fixtures and furniture" on a plan with furniture.
  The way for a body already kept clear of furniture; its figures do not change.
- No new code in the record.
