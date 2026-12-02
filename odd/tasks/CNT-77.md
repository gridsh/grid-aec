# CNT-77: a deck with its boards, structure, edges and steps

## Outcome

An agent drawing a cabin's or a house's timber deck places it as one item, never as walls or a
room, and gets its quantities and its picture from Grid instead of working them out by hand:

- A new kind of item, `deck`: a raised timber platform, its width along its back, its depth to
  its front and its height the top of its boards above the ground it stands on. It may stand in
  the open, in no room, and things stand on it (a table, chairs), as on a rug.
- An item MAY state `deck`: `joists`, how far apart its joists stand middle to middle; `posts`,
  the farthest apart its posts stand; and `steps`, the side its steps go down from (`front`,
  `left`, `right` or `back`) with their `width`. Unstated, Grid's own drawing sizes are used and
  said so; with no `steps`, none are drawn.
- `grid_measure what=deck` gives, for each deck: its board area, its boards (rows and their run
  in metres), its joists (how many, their spacing and their run), its posts (how many, in how
  many rows), each edge's length and whether it stands against the building (a wall's face), the
  open edges' length for a fascia and for a railing (less the steps' width), and its steps (how
  many risers, each one's rise, the going and how far they reach out), with the rule it counts by.
  It checks no rule: whether a railing or steps are needed is the person's to say.
- A deck is drawn in plan (its outline, its boards and its steps' treads), raised in 3D (its
  posts, its frame, its boards and its steps) and, standing in the open, seen in the elevations
  as its blocks, so the deck in front of a cabin shows in its front and side elevations.
- `grid_add_item` takes `joists`, `posts`, `steps` and `steps_width`.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `DECK_KINDS` (`deck`) in `ITEM_KINDS` after the
  garden's; `decking` read as `deck`; the item's optional `deck` field, written in C6 as
  CNT-68's `shelving` was. No new convention number: C6 holds it.
- `packages/floorplan/src/geometry/deck.ts` (new): the layout of a deck from its size, height
  and `deck` (`deckLayout`: board rows, joists, post rows and posts, steps' risers and treads),
  and, in `deckTakeoff.ts` (kept apart so the kinds registry reads nothing of the walls), the
  takeoff against the plan (`deckTakeoff`: each edge and how much of it lies along a
  wall's outside face on its floor). Pure.
- `packages/floorplan/src/geometry/deckKinds.ts` (new): the kind's registry entry, its symbol
  and its solid, read from `deckLayout`. Furniture, `underfoot` and `outdoor`, like CNT-72's
  pergola. The steps are drawn past the deck's side they go down from: the item's footprint
  (what the checks read) is the deck itself.
- `packages/floorplan/src/geometry/itemKinds.ts`: a kind's `symbol` and `solid` are also given
  the item (an optional last argument), so a kind may draw from a field of its own; the registry
  takes the deck's entry. `items.ts` passes the item (two small hooks).
- `packages/floorplan/src/geometry/tolerances.ts` and `docs/tolerances.md`: Grid's own drawing
  sizes for a deck: `deckJoists`, `deckPosts`, `deckBoard`, `deckPost`, `deckFrame`,
  `deckRiser`, `deckGoing`, `deckStepWidth`; and `deckAgainstWall`, how near a wall's face a
  deck's edge lies to stand against the building.
- `packages/cli/src/quantities/deck.ts` (new): the answer of `grid_measure what=deck`; its words
  in `messages/en.ts` and `es.ts`. `readTools.ts` gets the `what` value and its dispatch only.
- `packages/cli/src/mcp/itemTools.ts` (grid_add_item) and `edit/items.ts`: the four arguments, as CNT-68's
  `shelves`.
- Library entry `deck` (4.00 × 2.00, 0.45 high).
- Facade: nothing new; CNT-72 already shows each block of an outdoor item standing in the open.
- No new message code.

Decisions taken: posts are drawn and counted in every row, the back's too, even when the back
stands against the building (a ledger there is the person's call); the deck's checks still read
its footprint only, so its steps are not checked against what stands round them. Rooms text
does not write `deck` yet (`packages/floorplan/src/rooms` is another change's to edit).

## Done

- `packages/floorplan/src/geometry/__tests__/deck.test.ts`: the layout of a 4 × 2 m deck 0.6 m
  high (boards, joists, posts, risers), a stated spacing, steps on each side, an edge against a
  wall measured as against and the rest open, the symbol and the solid within reach of the
  footprint and its steps, and the deck seen in the front elevation of a cabin with no wall
  near it.
- `packages/cli/src/quantities/__tests__/deck.test.ts` and `packages/cli/src/mcp/__tests__/deck.test.ts`:
  the answer's figures and words, and `grid_add_item` with `steps` writing the field.
- The kinds registry test, the fixtures count, ownWords, the tolerance table test.
- `npm run typecheck`, `npm run lint`, `npm run build`, the scoreboard no worse.
