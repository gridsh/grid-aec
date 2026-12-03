# 2026-12-01: a reference set of buildings whose sections and elevations are checked (SHT-43)

## For people

- Ten invented buildings (a gable house, a hip-roofed bungalow, a house over a basement, a
  mono-pitch studio, a glass-fronted office, a terrace, a double-height living room, a split-level
  house, a stepped block and a raised pavilion) are kept with a section and two elevations each.
  Every drawing is drawn as a sheet draws it and its SVG is checked, in order: a roof cut at its
  pitch, earth under the ground line, a sill and a head for each window, a fill for each material,
  cut lines heavier than seen ones, level marks apart, dimension chains that add up and a stated
  scale. `npm run scoreboard` prints how many of these hold, check by check (SHT-43).

## For agents

- No tool answers differently and no new code in the record. New in the tolerance table:
  `drawnPitch`, `cutWeight`, `drawnJoin` and `scaleBarTrue`, read only by the reference set's
  checks. The scoreboard's detail has a new `drawings` entry (not a count).
