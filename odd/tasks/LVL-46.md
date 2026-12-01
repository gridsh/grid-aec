# LVL-46: a lift or stair names the floors and places it serves

## Outcome

A stair, or a room used as a lift, can say which floors or named places it serves with `serves`
(`["theatres", "l1"]`), including floors and places the plan does not draw: an ICU's bed lift
down to the theatres no longer has to be left out as "not modelled". `grid_describe` says what
each such lift or stair serves, and `grid_measure what=route` to a served place that is not a
room answers with the way to the lift or stair that serves it, saying so, instead of refusing
the name.

## Design

- `packages/floorplan/src/types/serves.ts`: the field's schema (`ServesSchema`, a short list of
  names), read by `RoomSchema` and `StairSchema` as an optional `serves`, never defaulted. It
  adds no new convention: a name is a floor's id or name, or any place's name.
- `packages/floorplan/src/geometry/served.ts`: `servedBy(plan)` lists every stair and lift room
  that states `serves`, each name split into the drawn floors it is (by id or name) and the
  places it is not; `servingFor(plan, name)` finds the stair or lift that serves a name.
- `describe` (`describe/facts.ts`, `describe/card.ts`) adds one sentence per such stair or lift
  to the stairs paragraph, in both lengths for a person and for an agent; its words are in
  `messages/en.ts` and `es.ts`.
- `grid_measure what=route` (`mcp/readTools.ts`): a `to` that is not a room but is served is
  routed to the serving room on the starting room's floor (or the nearest floor it is on), and
  the answer says the route ends at the lift or stair that serves that place.
- Set with `grid_set` (any schema field of a room or stair); `grid_change_stair` writes only the
  fields it changes, so `serves` stays. Rooms text does not carry it: `packages/floorplan/src/rooms`
  belongs to another change.

## Done

- Tests: schema accepts and refuses `serves`; `servedBy` splits floors from places; describe
  names a served place for a lift and a stair; a route to a served place ends at its lift.
- Checks: build, typecheck, lint, vitest on the folders changed plus ownWords, tolerances and
  contract tests.
