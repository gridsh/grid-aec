# 2026-12-02: a floor inside the sloped roof below it is read as a loft under that roof, or said why not (LVL-56)

## For people

- A loft written as a floor of its own, at a level inside the sloped roof of the floor below it (a
  cabin's sleeping loft inside its gable), is read as a loft under that roof: its walls and its
  rooms' ceilings are cut to the roof, the roof stays one whole roof over it, and the loft no longer
  stands out of the gable as a flat-roofed box in 3D, in sections, in elevations or in the exports.
  `grid check` says the floor is read so, with the ridge's height over the loft's floor, instead of
  calling it a part floor set back from the floor below. A floor inside such a roof that states a
  roof of its own, or has a wall past the roof's eaves, is not read so, and the check says why,
  naming the ridge (LVL-56).

## For agents

- New code `floor/loft-in-roof` (`worth-a-look`, on the upper floor): the floor states its
  `elevation`, the middle of the box round its walls lies under the roof, and its level lies inside
  the sloped roof of a floor below it in its building (over that floor's level and under its ridge
  by more than `sameFloorLevel`, the levels as the floors under it stack them), it states no roof
  of its own and every solid wall of it stands under that roof. It is read as a loft under that
  roof: `floorRoofShape` gives it the roof below lowered by the step between the levels (planes,
  top, wings and dormers; its `roof` keeps the shape, eaves and ridge, which may lie under the
  loft's floor, and no rooflights, dormers, overhang or parts), so its walls' tops, its rooms'
  ceilings and headroom, sections and the IFC are cut to it. The floor is not said to be set back
  (`floor/set-back`) from that floor, nor that floor's walls to rise past it
  (`floor/walls-past-floor`).
- New code `floor/in-roof-below` (`worth-a-look`, on the upper floor): a floor inside such a roof
  that states a roof of its own, or a wall of which has an end outside the roof's eaves (or what it
  covers under `over`), naming the wall and the point. The sentence gives the floor's level and the
  roof's eaves and ridge in metres from the ground floor's level. The floor stands as before.
- `planEnvelope`: the roof below takes no loft's outline off (its `under` leaves the loft out), and
  the loft's entry has `roof: null` and a new optional `loft`, the id of the floor whose roof it is
  under. `floorElevations` gives the loft the clear height of its tallest wall as cut, so the
  building's roof stands at the ridge.

## Codes

| `floor/loft-in-roof` | {thing} is read as a loft under the roof of the floor below it | a floor over a sloped roof standing at or over its ridge, or under it as a loft |
| `floor/in-roof-below` | {thing} stands inside the roof of the floor below it and is not read as a loft under it | a floor inside a sloped roof below it stating no roof of its own, with its walls under that roof, or standing at or over the ridge |
