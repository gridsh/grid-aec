# CMD-79: zone lines across the plan that split rooms, make bulkheads and give every room a zone

## Outcome

- An agent drawing fire zones across a long plan (a ship's deck, a hospital wing, a long block)
  does it in one call to `grid_zone_lines`: the zones as bands between lines square to the
  drawing (`zones`, each an `id`, a `name` and `from` and `to` along `axis` x or y; an end left
  out runs to the plan's edge), on one floor or every floor.
- Every room a zone line runs through is split on that line, as `grid_split_room` splits a room,
  with a door in the new wall unless `door_width` is 0: a corridor 160 m long with lines every
  40 m becomes four corridors in one call, not four calls and hand-worked sizes.
- Every wall that stands on a zone line, the new ones included, is marked a bulkhead: the fact
  `bulkhead` gives the two zones it divides ("fz1 / fz2"). With `fire_doors`, every door in a
  bulkhead is marked `fire door` true; `rating` gives the bulkheads and their doors a
  `fire rating`.
- Every room (not a zone of a room) is given the zone its middle lies in, as the fact `zone`
  (the zone's id) and `zone name`, so `grid_find`, `grid_count by=zone` (with `sum=area`) and
  `grid_view` colour read each room's zone with no door lookups. A room in no band is named.
- The answer gives, per zone, its rooms and their net area, and between each two zones the doors
  through their bulkheads: the routes from zone to zone. A room the line runs through that cannot
  be split (not a plain rectangle, or a part too small) is named with why, and given the zone of
  its middle.
- Called again with the same zones, nothing is split twice: a room already split on a line no
  longer spans it, and the facts are set again.

## Design

- No new convention in `types/floorplan.ts`: zones, bulkheads and fire doors are facts of the
  person's own (C9, `properties`), which the query tools, the view's colours and the exports
  already read. A plan-level list of zones with their names would need a convention number,
  which this change does not take; the name is kept on each room as `zone name`.
- `packages/cli/src/edit/zoneLines.ts` (new): pure, a survey in, a patch out. The lines are the
  bands' ends, in order; for each line, each room on the floors asked whose inside reaches past
  it on both sides is split by `splitRoom` (`edit/split.ts`) at the size that puts the new
  wall's centre line on the zone line, the steps sequenced into one patch by `thenPatch`
  (`edit/sequence.ts`) and the plan surveyed again after each (`planAfter`). Then one facts step
  over the plan as the splits leave it: rooms by their middle, walls whose two ends lie on a line
  (within half their thickness), doors in those walls.
- `packages/cli/src/mcp/zoneLinesTool.ts` (new): `grid_zone_lines`, written through
  `writeChange`; `serveTools.ts` registers it after `grid_set_finishes`, and nothing else there.
- Zones inside one open room (`grid_mark_zone`, built apart, `partOf` with dividing lines) are a
  different thing: a part of a room. Such zones are left out here (they are counted in no total,
  so a zone fact on them would count their floor twice); their room carries the zone. Where the
  two meet: a zone line that runs through an open room with zones splits it only when it is a
  plain rectangle, and the zones inside stay with the part their room id keeps.
- Rooms text (`packages/floorplan/src/rooms`) is not changed here: a `zone` line in rooms text
  is left for the change that owns the compiler.
- New lengths: none. The split's own defaults (wall thickness, door width) and its smallest part
  are used, so no new tolerance.

## Done

- `packages/cli/src/edit/__tests__/zoneLines.test.ts`: a deck with a corridor 160 m long and
  cabins in 40 m repeats, four zones every 40 m: the corridor becomes four rooms with a door in
  each new wall; the walls on the lines are bulkheads naming their two zones; their doors are
  fire doors; every room has its zone; `grid_count by=zone sum=area` gives four groups; a second
  call splits nothing; a band that overlaps another is refused; a room that cannot be split is
  named.
- `packages/cli/src/mcp/__tests__/tools.test.ts`, `server.test.ts`, `toolList.test.ts`: the tool
  in its place and the count one higher.
- `npm run typecheck`, `npm run lint`, `npm run build`, vitest on the changed folders with the
  own-words, tolerances and contract tests, `npm run scoreboard` (no figures written).
