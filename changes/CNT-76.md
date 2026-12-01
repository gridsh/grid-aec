# 2026-12-01: a floor's levels as fields, and the floor level on the site plan (CNT-76)

## For people

- Floors can be listed and counted by their level: the finished floor level, the height over
  the ground and the freeboard over the flood level the site names (CNT-76). The site plan
  writes each building's ground floor level beside its storeys and height.

## For agents

- `grid_fields` lists, for floors, `elevation` (m from the plan's datum), `height above ground`
  (m, negative below it) and `freeboard` (m over the highest `flood` datum of the site, none when
  there is none); `grid_find` and `grid_count` take them in `where`, `sum` and `group_by`.
- The site plan's building words, and `SitePlanBuilding` in the library, gain `floorLevel`.
- No new code in the record.
