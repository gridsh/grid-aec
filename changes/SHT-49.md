# 2026-12-01: elevations draw parts below the ground dashed and mark every floor on every side (SHT-49)

## For people

- An elevation of a building with a basement or a car park now shows the storeys and light wells
  under the ground as dashed lines, with the ramp that goes down, and marks every floor with its
  level on all four sides, not only where it has a face (SHT-49).

## For agents

- A facade (`planFacade`, `grid_view` elevations, sheets) gains `below` (`faces` cut at the ground
  line and `ramps`), left out when nothing lies under the ground. Its `marks` list every floor of
  the building on every side; a floor with no face on the side is marked over its own outline and
  its mark has a `name`. The "left out" list no longer names a floor the elevation draws dashed.
- No new code in the record.
