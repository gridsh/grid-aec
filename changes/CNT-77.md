# 2026-12-02: a deck with its boards, structure, edges and steps (CNT-77)

## For people

- A timber deck is an item now, `deck`: its width along its back, its depth to its front and its
  height the top of its boards above the ground. It is drawn in plan with its boards and its
  steps' treads, raised in 3D on its posts and, standing in the open, seen in the elevations,
  though it has no walls. `grid_measure what=deck` counts it as drawn: its board area and boards,
  its joists, its posts, each edge against the building or open, the open edges for a fascia and
  for a railing, and its steps' risers, treads and reach (CNT-77).

## For agents

- A new item kind, `deck` (furniture that stands in the open and that things stand on), its
  library entry `deck` (4.00 × 2.00, 0.45 high) and `decking` read as it. An item MAY state
  `deck`: `joists` (spacing, middle to middle), `posts` (the farthest span) and `steps`
  (`side`: `front`, `left`, `right` or `back`; `width`). `grid_add_item` takes `joists`,
  `posts`, `steps` and `steps_width`. `grid_measure` takes `what=deck`: each deck's lines and
  `answer.decks`, each with `area`, `boards`, `joists`, `posts`, `edges` (side, length, against,
  open), `fascia`, `railing` and `steps`, and the rule it counts by. A kind's `symbol` and
  `solid` in the kinds registry are given the item as a last argument. Nine new drawing sizes in
  the tolerance table: `deckJoists`, `deckPosts`, `deckBoard`, `deckPost`, `deckFrame`,
  `deckRiser`, `deckGoing`, `deckStepWidth` and `deckAgainstWall`. No new code in the record.
