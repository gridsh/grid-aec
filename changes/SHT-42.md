# 2026-12-01: downstand beams and services zones, and the clear height under the lowest soffit (SHT-42)

## For people

- A structural grid's lines can carry downstand beams (`beam` on a set of lines: depth, width,
  which lines and floors), and a floor or a room can keep a services zone (`servicesZone`) under
  the slab. A section cuts the beams on its line, sees those beyond, and dimensions each room's
  clear height under its lowest soffit beside the ceiling; a brief can ask for a `clear_height`,
  measured to the beams instead of the walls' height (SHT-42).

## For agents

- Schema: a structural grid's `x` or `y` set takes `beam` (`depth`, `width`, `lines`, `floors`),
  and a floor and a room take `servicesZone`; a beam on a line the set does not have is refused
  with the lines it has. `beamWidth` (0.3 m) is in the tolerance table.
- `grid_view kind=section`: parts of kind `beam` (id `<grid>:<line>@<floor>`), faces of kind
  `beam` beyond, "It cuts ... N beams", each room's "clear X m under beam ..." and, in the data,
  a room's `soffit` (`kind` `beam`, `services` or `lowered`, `id`, `level`) and `clearHeight`. The
  detail chain gains a point of kind `beam`, `services` or `lowered` at that soffit.
- `grid_write_brief`: the figure `clear_height`, each room's height from its floor to the lowest
  soffit over it; a missed line names the beam, services zone or lowered ceiling it is measured to.
- No new code in the record.
