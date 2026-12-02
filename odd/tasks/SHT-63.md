# SHT-63: chimneys, dormers, fascias, sign bands, pilasters, stall risers and louvres

## Outcome

An agent drawing a cottage or a shopfront can state the facade's own parts and see them in every
drawn view. A floor lists them in `facadeParts`: a chimney stack standing up through its roof, and
on one side of the floor's walls a fascia, a sign band, a pilaster, a stall riser or a louvre. The
3D view, the stills, the GLB and OBJ files, the elevations and the sections draw each one; a part
that cannot stand where it says is left out and the check names it
(`floor/facade-part-misplaced`).

Dormers, which the roof already lists (LVL-20) and sections already cut, are now drawn in the 3D
view, the 3D files and the elevations too. The elevation no longer lists them as left out, and the
check that says what does not show them (`floor/dormers-not-drawn`) names only what is left: the
take-off and the IFC and DXF files.

## Design

- Schema (`types/floorplan.ts`): `FACADE_PART_KINDS` and `FacadePartSchema`, a floor's optional
  `facadeParts` list. No new convention: like the roof's parts (LVL-29) they are an optional list of
  a floor, never defaulted, and a plan that states none reads as before.
  - `chimney`: `at` (the middle of the stack on the plan), `width` along the roof's eaves (the
    floor's frame, `roofFrame`), `depth` across them, `height` (its top, metres above the floor's
    level) and optionally `base` (its foot; unstated, the roof's underside where it stands, so it
    rises through the roof).
  - `fascia`, `sign-band`, `pilaster`, `stall-riser`, `louvre`: `side` (north, east, south or west
    of the floor's frame, as a roof part's), `depth` (how far it stands out from the walls' outside
    face), `height` (its top above the floor's level), `base` (its foot; unstated 0, the floor's
    level; a fascia, a sign band and a louvre state it), and as a roof part `width` along the side
    round `at` (unstated, the whole side). A louvre may state `blades`; unstated, one every
    `louvreBladeSpacing`, each `louvreBladeThickness` thick (two new rows of the tolerance table).
- Geometry, its own module `geometry/facadeParts.ts`: each part's place from the floor's frame and
  outline (a side part reuses LVL-29's `roofPartPlace` for its rectangle out from the side), as
  blocks (a plan outline, a foot and a top) and as convex solids (faces in 3D), and each dormer
  (`dormerPlace`, LVL-20) as the convex solid under its own roof and over the main roof's slope.
  Small hooks in shared files only:
  - `scene3d.ts`: `Scene3D.facadeParts`, each part's and each dormer's solids on its floor;
    `viewer/canvas3d/Storey3D.tsx` draws them (`FacadePart3D.tsx`), and the GLB and OBJ write them
    (`export/gltf.ts`, `export/mesh.ts`).
  - `facade.ts`: a new face kind `part`, one face per solid seen, its outline the solid's outline
    across the view; a chimney's and a dormer's face is cut back where the roof's planes stand in
    front of it, and is drawn after the planes of its own roof. `Facade.parts` lists those seen.
  - `section.ts`: each block of a part cut where the line crosses it and seen beyond it, kind
    `facade` (dormers are cut with the roof already).
  - `validate.ts`: `floor/facade-part-misplaced` for a part with no place (no outside wall on its
    side within its width; a chimney whose top is not above its foot).
  - `facadeLeftOut.ts`: no dormer entry any more.
- Tools: `grid_set` sets `facadeParts` on a floor as the file holds it (its description names it);
  no new tool. Rooms text is not changed here (its compiler is another change's): a plan with
  facade parts reads back with them given in the plan's own terms only where the read-back already
  does so.
- Docs: `docs/plan-file.md` (the field and the code), `docs/tolerances.md`, `changes/SHT-63.md`.

## Done

- `geometry/__tests__/facadeParts.test.ts`: each kind's place and solids; a louvre's blades; a
  chimney through a gable roof; a dormer's solid; misplaced parts named by the check.
- A facade of a cottage with a chimney and a dormer, and of a shopfront with a fascia, a sign band,
  pilasters, a stall riser and a louvre, has a `part` face for each, the chimney behind the ridge
  cut back to what shows over it; the scene has their solids; the section cuts them; the GLB holds
  their meshes.
- Updated tests for the dormer warning's words and the elevation's left-out list.
- Type check, lint, the touched folders' tests, ownWords and contract tests, build and scoreboard.
