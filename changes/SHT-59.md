# 2026-12-02: terrace houses told apart in elevation (SHT-59)

## For people

- A row of houses drawn on shared floors no longer reads as one block under one roof in
  elevation (SHT-59): each separating wall that meets a side and runs up every floor there is
  drawn as a party wall line up the facade and through the roof to its top, and where the top
  floor states a `parapet` the party wall rises past the roof by that much as an upstand. This
  holds for `grid draw --facade`, the sheet's elevation pages and the elevations a tool draws.

## For agents

- No new code in the record. No new plan field.
- A facade (`planFacade`) adds `partyWalls` when it has any: each with `walls` (the separating
  walls, lowest floor first), `u`, `u0` and `u1` across the facade, `bottom`, `top` (the roof's
  top over it) and `upstand` (its top past the roof, or null). An upstand is also a face of kind
  `parapet` whose `wall` is the party wall, so the outline, `extent` and the parapet's level mark
  take it. The picture draws each line as `facade-party-wall`.
