# 2026-12-02: spot levels on a room's floor, a sloping floor under a level ceiling (LVL-53)

## For people

- A room's floor may slope: state spot levels on it (`spotLevels`, each a point and its level),
  and Grid takes the one even plane through them. A wet room falling 40 mm to its drain from a door
  at the corridor's level no longer gets a 40 mm step at the door, in the drawing, the access
  measure or the brief's step wish. The ceiling stays level, and `grid describe` says the fall and
  the room's height under the ceiling at its highest and lowest floor (LVL-53).

## For agents

- A room may state `spotLevels`: two or more `{ at: [x, y], level, label? }`, each level in
  metres off the room's own floor level (its storey's floor and its `floorOffset`). Steps
  (`planSteps`, the drawing's step lines, `grid_measure what=access`, the brief's `step` figure,
  the way graph's change of level) read each floor's level at the middle of the door from the
  plane. `grid describe` adds "Its floor falls N mm across it, under a level ceiling A to B m above
  it." to the room's line, and ` fall:<m>` to its agent line. Two new warnings.

## Codes

| `room/spot-off-plane` | {thing} has spot levels that lie on no one plane | spot levels on one even plane, the floor Grid reads |
| `room/spot-outside` | {thing} has a spot level outside the room | every spot level on the room's own floor |
