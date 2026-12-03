# SHT-42: downstand beams and services zones, and the clear height under the lowest soffit

## Outcome

A person can say that a structural grid's lines carry downstand beams (how deep, how wide, on
which lines and floors) and that a floor or a room keeps a services zone under the slab over it.
A section through the building cuts the beams on its line and sees the ones beyond, and gives
each room's clear height under the lowest soffit (a beam's underside, the services zone's or the
ceiling) as its own figure, dimensioned beside the ceiling. A brief can ask for a clear height
("2.1 m clear under the beams") and Grid measures it to that soffit, room by room, instead of
taking the wall height. An agent no longer works out by hand whether 2.1 m holds under 0.6 m
beams in a 2.6 m storey.

## Design

- Schema (`types/floorplan.ts`):
  - a structural grid's set of lines (`GridLinesSchema`) gains `beam`: `depth` (metres under the
    slab over), `width` (unstated, the tolerance table's `beamWidth`), `lines` (the names of the
    set's lines that carry it; unstated, every line) and `floors` (the floors whose ceiling it
    hangs under; unstated, the grid's own floors). It is written in C25's text as a reopening,
    as WRT-83 added `polar`, and takes no new convention number.
  - a floor and a room gain `servicesZone`: metres under the slab over kept for services,
    measured from that slab's underside; a room's is read before its floor's. A field, as
    `parapet` and a room's `height` are, with no convention number.
  - All optional and never defaulted: a plan that states none reads exactly as before.
- `geometry/beams.ts`, a module of its own:
  - `planBeams`: each beam laid out: its id (`<grid>:<line>@<floor>`), its footprint along the
    line between the first and last lines across it (a radial grid's rays from its first ring to
    its last, its rings as chords between its first and last ray), and its top and underside,
    hanging from the underside of the slab or flat roof over it (`undersideOver`, as columns
    stand), else its storey's top.
  - `roomSoffit`: a room's ceiling, the beams over it, its services zone and the lowest of them,
    each as a height over the room's own floor; the clear height under the lowest soffit is
    that figure. `floorSoffit` gives the lowest soffit over a whole floor.
  - The hook for a clear height stated elsewhere (another change adds a stated `clearHeight` on
    floors and rooms): `soffitUnder(plan, floor, room?)` gives the level over the floor's level
    the lowest soffit stands at, or null when nothing hangs below the underside. That change's
    "what a clear height is set under" takes the lower of its eaves or underside and this, so a
    stated clear height under a beam is measured to the beam, with `beam` or `services` as what
    it is set under.
- The section (`section.ts`): a part and face kind `beam`, cut where the line crosses a beam's
  footprint and seen beyond, as columns are (VEW-90). `SectionRoom` gains `soffit` (the lowest
  soffit's level, what it is and its id) when something hangs below the ceiling.
  `sectionDimensions.ts` adds a `soffit` point to the detail chain for the room it already takes
  its ceiling from, so the chain reads floor, clear height, beam depth, ceiling.
- The tool server's section answer names the beams cut and each room's clear height under its
  soffit; `grid_measure` is left as it is.
- The brief (`packages/cli/src/brief/`): a `clear_height` figure, each room's clear height under
  its lowest soffit, missed with the soffit named.
- The tolerance table gains `beamWidth`. Not built: beams in 3D, in the elevations, the IFC and
  the DXF, and in rooms text (another change owns the compiler).

## Done

- `geometry/__tests__/beams.test.ts`: the warehouse's beams on its x lines, their footprints and
  levels, a room's lowest soffit under a beam and under a deeper services zone, the hook, a plan
  with none unchanged; a radial grid's beams.
- `geometry/__tests__/beamSection.test.ts`: a section across the warehouse cuts each beam on
  its line at its depth under the roof, sees the ones beyond, and its detail chain gives the
  clear height to the soffit and the beam's depth.
- `cli/src/brief/__tests__`: a clear-height wish met and missed under the beams.
- `cli/src/mcp/__tests__`: the section answer's beams and clear heights.
- ownWords, tolerances, contract; typecheck, lint, build, scoreboard.
