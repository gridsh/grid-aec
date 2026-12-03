# 2026-12-01: a roof lies on walls lower than their floor's stated height (SHT-52)

## For people

- A floor that states its height but whose walls stand lower, a kiosk with 3.0 m walls on a floor of
  3.5 m, has its roof on the walls in the 3D model, the sections and the elevations, not floating
  above them. A floor with another over it or on its level, a roof of its own or low walls keeps its stated height
  (SHT-52).

## For agents

- The flat roof Grid lays is at the tallest wall's height, not the floor's stated height, when the
  floor has nothing over it, shares its level with no other, states no roof and that wall is at least `storeyLowest` high and more
  than 0.005 m short of the height; `grid_measure`, sections and elevations read it so.
  `floor/wall-heights-differ` still names the figures. No new code in the record.
