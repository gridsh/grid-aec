# 2026-12-11: interior elevations are drawn to the room's real ceiling (SHT-93)

## For people

- An interior elevation (`grid_view kind=elevation`, and the construction set's interior
  elevations) now draws each wall as it stands under the room's real ceiling, not as a rectangle
  the room's or storey's height high. Over each point along the wall its top is the lowest of the
  room's own height (or the sloping ceiling it states), the roof's underside over that point and
  the wall's own top. Under a roof, an eaves wall is drawn to the roof at its inside face, a gable
  along the slopes to its apex, a wall under a mono-pitch roof slopes; a room under a flat ceiling,
  or whose stated height is below the roof, is drawn as before. A cabin's kitchen under a 50°
  roof with eaves at 2.40 m had four faces 4.90 m high; its eaves walls are now 2.52 m high, its
  gable a pentagon to 4.90 m, and the partition 2.60 m high with its top corners cut by the roof.
- What stands against the wall, its doors and windows and its finish bands are cut to the
  outline. A glazed wall is drawn as glass over its whole outline, with its mullions and transoms
  at its type's spacing, and carries no finish band.
- The height chain stands at the wall's low end; where the outline rises higher, a second chain
  gives the floor to its highest point, beside that point: a gable 3.00 m wide inside under a 45°
  roof meeting its eaves walls at 2.40 m reads 2400 at its ends and 3900 at the apex.

## For agents

- `roomElevation` (`@ongrid/floorplan/geometry/interiorElevation`) gives each face's `outline`
  (its corners in the face's terms, counter-clockwise from the floor's left end), its `topLine`
  (its top, left to right) and its `glass` (each glazed stretch's outline, mullions and
  transoms); `height` is now the outline's highest point. Its chains may hold a `peak` chain
  (the floor to the highest point), and its vertical chains stand at the face's low end, which is
  its right end when that is the lower. `faceTopAt`, `faceLowest` and `underFace` read and cut to
  the outline. The drawing's face, outline and anything cut by the outline are paths; under a flat
  ceiling they are the rectangles of before, byte for byte. No new codes.
