# SHT-54: ceilings and bulkheads drawn in a section

## Outcome

A room that states a ceiling (`ceiling` on the room, LVL-4) shows it in every section that
crosses it, as the IFC writes it: a thin board at the ceiling's height, stepping down to each
lowered zone (a bulkhead over a kitchen) and back up, with the void above it, up to the top of
its storey, tinted and dashed. A bulkhead the line does not cut but that stands beyond it is seen
as its face, the step between the zone's level and the ceiling's, hiding what lies behind it. A
kitchen with a 2.6 m ceiling and a 2.2 m bulkhead now shows both in its section. A room that
states no ceiling is drawn as before.

## Design

- `packages/floorplan/src/geometry/sectionCeilings.ts` (new, pure): `ceilingOnSection` takes one
  room's ceiling pieces (`roomCeiling`, the same the IFC reads), the line's frame and the room's
  floor level, and gives:
  - `cut`: the board of each piece where the line crosses it (`ceilingBoard` thick, its underside
    at the piece's level), joined with a vertical board where two stretches of different level meet;
  - `above`: the void over each stretch, from the board to the top of the storey (left out under a
    sloped roof, where the underside is the roof's own);
  - `faces`: the edges of each lowered zone that touch the ceiling's flat part, with the two
    levels they stand between and which way they face, for the section to lay down as faces
    beyond the cut (the section's own `face` clips, orders and hides them).
- `section.ts`: small hooks only: a `ceilings` list on `PlanSection` (left out when empty), a
  face kind `ceiling`, and one call in the rooms loop.
- `tolerances.ts` and `docs/tolerances.md`: `ceilingBoard`, the board's thickness, 0.02 m, which
  the IFC wrote as a literal of its own and now reads from the table.
- The viewer's `picture/section.ts` paints the voids (light tint, dashed, as what Grid took is)
  and the boards (solid, in the ink of the cut), over the cut, under the room's words.
- `sectionAnswer.ts`: one line and `ceilings` in the answer's data. Words in `messages/`.
- The plan file is not changed and no convention is added.

## Done

- `geometry/__tests__/sectionCeilings.test.ts`: a kitchen with a 2.6 m ceiling and 2.2 m
  bulkhead cut across: boards at both levels, joined by a step, a void above each; a line beside
  the bulkhead sees its face; a room with no ceiling adds nothing; a sloped roof leaves no void;
  a zone that is higher than the ceiling faces the other way.
- The viewer's section test: the boards and voids are in the picture.
- `npm run typecheck`, `npm run lint`, the floorplan geometry, viewer picture and cli mcp section
  tests, ownWords, tolerances and contract tests, and `npm run scoreboard` (no count worse).
