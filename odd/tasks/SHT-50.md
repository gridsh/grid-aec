# SHT-50: elevations with depth: tone by distance and cast shadows

## Outcome

An elevation reads front to back. A single-storey extension standing 4 m in front of the house
wall no longer reads as one flat two-storey wall:

- every face of a facade is toned by how far it stands behind the front: its lines grey toward
  the paper and its fill takes a wash, both growing with its depth, so a set-back face is lighter
  in line and darker in tone than the front (the line weights by plane, LVL-8, stay);
- on a drawing at a stated paper scale (the sheet's elevations page, `grid_view` with a paper
  scale), the faces carry cast shadows by the usual drawing convention, light from the upper left
  at 45 degrees, so a shadow falls as far down and to the right as the face casting it stands in
  front: under the eaves, in each door's and window's reveal, below a parapet and across a wall
  set back behind a nearer part (the extension's shadow on the house). Any caller of the picture
  may turn them on or off (`shadows`).

## Design

- `packages/floorplan/src/geometry/facadeDepth.ts` (new, pure, never throws): from a worked-out
  `Facade` only, nothing in `planFacade` changes.
  - `facadeTone(depth)`: a share from 0 (the front) to 1 (at `facadeToneDepth` or further back).
  - `facadeShadows(facade)`: each face's shadows as polygons in `[u, z]`, by kind (`eaves`,
    `parapet`, `setback`, `reveal`). A face nearer than another by more than `facadeSameDepth`
    casts on it: the nearer face swept down and to the right by the difference in depth (the
    face, the face moved, and each edge's sweep, joined), cut to the face it falls on. What the
    nearer faces hide of that shadow they hide in the drawing too, since faces are drawn farthest
    first and each face's shadows are drawn with it. A roof's sloped plane neither casts nor takes
    a shadow (its depth is a middle of a slope). A door's or window's reveal shadow is the head's
    and the left jamb's, as deep as its frame stands in from the wall's face (the wall's thickness
    less the frame's, halved, as `openingParts` sets a frame in the middle); a doorless opening's
    reveals are drawn already (VEW-49) and get none.
  - The light is the drawing convention, not the sun at the plan's place (CNT-58 is that).
- Tolerance table: one new limit, `facadeToneDepth` (how deep a face stands before its tone is
  full), in `tolerances.ts` and `docs/tolerances.md`.
- `packages/viewer/src/picture/facadeDepth.ts` (new): the look's colours mixed by the tone (lines
  toward the paper, fill toward the ink) and a face's shadows as paths. `facade.ts` calls it in two
  small places: each face's ink and fill, and the shadow paths at the end of each face's group.
  `FacadePictureOptions.shadows`: on by default when the picture is drawn at a paper scale.
- A new face of phased work keeps its phase colour (no wash).
- Docs: the elevation part of `docs/commands.md` / the drawing page says what the tone and shadows
  mean. No new message code, no new words in the record.

## Done

- `floorplan/src/geometry/__tests__/facadeDepth.test.ts`: tone 0 at the front, rising, 1 at the
  limit; an extension in front of a house wall casts a shadow on the house wall to the extension's
  right and none on itself; a gabled house's eaves cast a band on the wall under them; a window
  gets an L-shaped reveal shadow at its head and left jamb; a parapet casts on a wall set back
  behind it; a flat front with nothing in front of it has no cast shadow.
- `viewer/src/picture/__tests__/facadeDepth.test.ts`: a set-back face's ink and fill differ from
  the front's and grow with depth; shadows drawn only when asked or at a paper scale; each shadow
  inside its face's group.
- Existing facade, sheet and view tests pass; the tolerance test passes with the new entry.
- `npm run typecheck`, `npm run lint`, `npm run build`, scoreboard no worse.
