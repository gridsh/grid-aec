# 2026-12-02: chimneys, dormers and a shopfront's parts drawn in every view (SHT-63)

## For people

- A floor can list the parts of its facade: a chimney stack through its roof, and on one side of
  its walls a fascia, a sign band, a pilaster, a stall riser or a louvre. The 3D view, the stills,
  the GLB and OBJ files, the elevations and the sections draw them, so a cottage gets its chimneys
  and a shopfront its fascia, piers, stall riser and louvres (SHT-63).
- Dormers are drawn in the 3D view, the GLB and OBJ files and the elevations, not only in
  sections. An elevation no longer lists them as left out.

## For agents

- `floors[].facadeParts` (optional): each `{ id, kind, side?, at?, width?, depth, height, base?,
  blades? }`, `kind` one of `chimney`, `fascia`, `sign-band`, `pilaster`, `stall-riser`, `louvre`.
  A chimney states `at` and `width` and no `side`; every other kind states `side`; a fascia, a sign
  band and a louvre state `base`; `blades` is a louvre's. Heights are metres above the floor's
  level. `grid_set` writes the list on a floor (`set: { "facadeParts": [...] }`); rooms text has no
  words for them yet and its read-back leaves them out.
- `buildScene` gives `facadeParts` (each `{ id, kind, onRoof, solids }`, dormers among them, kind
  `dormer`) when a floor has any; the GLB writes each as a node `facade_<id>` in the floor's shell
  group, with `gridFacadePart` in its extras, and the OBJ as an object `facade_<id>`.
- A facade (`grid_view` and `grid_export` elevations) has faces of the new kind `part`, each with
  `part` (the id) and `partKind`, and `parts` lists the ids it shows. The elevation's left-out list
  no longer has the `dormer` kind.
- A section's parts and the faces beyond it have the new kind `facade`.
- `floor/dormers-not-drawn` keeps its code and now says that the IFC and DXF files and the take-off
  do not show the dormers yet.
- New code `floor/facade-part-misplaced` (`worth-a-look`): a facade part whose width, round its
  `at`, takes in no outside wall on the side it names, or a chimney whose top is no higher than the
  roof where it stands; it is left out.
- Two new rows of the tolerance table: `louvreBladeSpacing` (0.15 m) and `louvreBladeThickness`
  (0.04 m).

## Codes

| `floor/facade-part-misplaced` | {thing} has a part of its facade with no place to stand | a fascia, sign band, pilaster, stall riser or louvre whose width, round its at point, takes in the outside walls on the side it names, and a chimney whose top is above its foot |
