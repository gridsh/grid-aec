# 2026-12-02: a lift shaft that passes a floor, and the lifts' zoning table (LVL-55)

## For people

- A lift shaft drawn on a floor it passes without a door is no longer a room without a door: an
  express lift drawn through twenty floors says nothing on them. `grid_schedule of=lifts` gives
  the lifts' zoning table: each car's stops, the floors it passes and its travel, the banks, and
  the floors no passenger lift stops at (LVL-55).

## For agents

- `grid_check`: a room used as a lift with no way in, in a shaft (the lift rooms one over the
  other) that has a way in on another floor, no longer gives `room/no-door` and is left out of the
  routes. A shaft with no way in on any floor still gives it. No new code in the record.
- `grid_schedule of=lifts`: `cars` (each `number`, `id` (its lowest room's), `name`, `bank`,
  `passenger`, `passengerFrom` (`name` or `assumed`), `stops` (each `floor`, `floorName`,
  `room`, `landings`, `openings`), `passes` (each `floor`, `floorName`, `room`), `lowest`,
  `highest`, `travel` in metres from the lowest stop's floor level to the highest's), `banks`
  (cars opening onto one landing room: `number`, `cars`, `stops`, `passes`, `landings`,
  `passenger`), `floors` (the zoning table: each floor's `stops` and `passes` by car id and
  `reached`), `notReached` (the floors with rooms no passenger lift stops at) and `rule`. As CSV,
  one row per floor and one column per car (`stop`, `passes` or empty). `floor` keeps one floor.
