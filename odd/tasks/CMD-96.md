# CMD-96: free floor and the way for a body keep clear of placed furniture

## Outcome

A person who has furnished a plan (sofas, tables, chairs placed with `grid_add_item`,
`grid_furnish` or seat rows) asks how much floor is left and whether a 1.2 m way through stays
clear. Today the free floor takes off the fixtures only, so a lounge with seventy pieces of
furniture reads almost all free, and the way for a body, which already keeps clear of the
furniture, is followed by a rule that says furniture is not in the plan. When this is done:

- `grid_areas` takes the floor the furniture stands on off the free floor, beside the fixtures',
  whenever the plan holds furniture: per room, zone, floor, flat and in all. A rug, which lies
  underfoot, and an item hung above the floor take none. The floor the fixtures take and the
  floor the furniture takes are given apart (`fixtures`, `furniture`), so the free floor with the
  furniture left in is still there to read: `free + furniture`.
- The free floor's line names what was taken off, counted by kind ("the 41.20 m² taken by 1 shower,
  40 chairs, 30 sofas"), and the measure's rule says fixtures and furniture. It never
  says the plan holds no furniture.
- `grid_measure what=route` and `what=use` say what the way for a body and the room's indicators
  were kept clear of, counted the same way, and say the plan holds no furniture only when it holds
  none. The route's lines on the empty room (its walked length and each room's widest circle)
  say they are measured in the empty room, so the two never read as a contradiction.
- The tool description of `grid_measure` no longer says the plan holds no furniture.

## Design

- `packages/floorplan/src/geometry/items.ts`: `itemFloorTaken` takes an optional choice of which
  items take floor (default: fixtures, as before), so the core stays one footprint union. A small
  hook, nothing else in the core changes; `takesFloor` keeps its meaning (fixtures), so
  furnishing and the item checks are untouched.
- `packages/cli/src/quantities/freeFloor.ts` (new): which items stand on the floor (a fixture,
  or furniture that is neither a rug nor raised), the floor they take per room and zone with the
  furniture, the count by kind of those standing, and the words for "what stands" for the rule
  texts.
- `packages/cli/src/quantities/fixtures.ts`: `planFixtures` adds `furnitureTaken` and
  `zoneFurnitureTaken` (the floor the furniture takes beyond the fixtures') and `standing` (the
  count by kind of items taken off).
- `packages/cli/src/quantities/areas.ts`: rooms, floors, flats and the plan carry `furniture`
  beside `fixtures`; `free` is the net less both. A room with furniture only carries
  `fixtures: 0`, so every reader that keys on `fixtures` still finds the free floor.
- `packages/cli/src/mcp/readTools.ts`: the free floor's lines name the items counted; the
  route's and use's rules come from `freeFloor.ts`; the description's sentence is corrected.
- `packages/cli/src/quantities/use.ts`: `USE_RULE` becomes `indicatorRuleOf(survey)`, naming what the
  measures keep clear of; "clear of its fixtures" says "fixtures and furniture" when the plan holds
  furniture.
- Every new sentence is a message key in all five languages (`en`, `es`, `de`, `fr`, `zh`);
  `MEASURES.freeFloor` and `docs/areas.md` change together.
- No new tolerance, no new convention, no new tool, no new message code.
- Decision: furniture is taken off by default with no argument to turn it off, because the
  figure without it is still in the answer (`free + furniture`) and a new argument would grow
  every tool list.

## Done

- `packages/cli/src/mcp/__tests__/furnitureFloor.test.ts`: a lounge with sofas, chairs and a rug
  and a shower room: the free floor takes off the sofas and chairs and not the rug; the room,
  floor and plan figures add up (`net = free + fixtures + furniture`); the line names the counts
  by kind; a plan with fixtures only reads as before; the route's and use's rules name the
  furniture and never say the plan has none; a plan with no furniture says it holds none.
- The existing free-floor, route and use tests, ownWords, languages, tolerances, areas-table and
  contract tests; typecheck, lint, build and the scoreboard.
