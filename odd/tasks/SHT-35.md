# SHT-35: wall materials drawn on elevations, with a key

## Outcome

A plan whose wall types name a material (CNT-15, `types.walls[].material`) draws each of those
walls' outside faces on an elevation in that material: brick as courses with staggered joints,
blockwork as larger courses, stone as large coursed blocks, render as a stipple, cladding as
level boards, concrete as panel joints, and any other material with the hatch the plan already
gives it. In the working look each also takes a light tone of its own; the technical look stays
black on white. Under the elevation a key lists each material drawn with its swatch, in the
words the plan's key uses ("Wall: Red facing brick"). A brick house no longer draws white walls
with no key while its plan of the same file is hatched. The sheet's elevations, `grid draw
--facade` and `grid_view` of a facade all draw it, as they all draw the viewer's one picture.

An elevation no longer lists the walls it now draws in their material among what it leaves out
(VEW-95): only the doors' and windows' materials, and a glass wall's, stay listed.

## Design

- `packages/floorplan/src/geometry/facadeMaterials.ts` (new, core, pure):
  - `materialFamily(name)`: the family a material named in the person's own words is drawn as
    (`brick`, `block`, `stone`, `render`, `cladding`, `concrete`, or `other`), read from words in
    English and Spanish; rendered brick reads as render, a brick slip as brick, a concrete block
    as block, stone cladding as stone (the face seen decides).
  - `facadeMaterials(plan, facade)`: each wall material the facade shows, in the order the plan's
    types list it (`planWallMaterials`, so a material is the same n-th one as on the plan), with
    its family and the faces it covers. A wall face only (no slab, roof or column face); a glass
    wall is left to the elevation's glass and never drawn as a material.
  - `facadeFaceRings(face)`: a face's outline and its openings as holes, as `[u, z]` points.
  - `bondLines(rings, course, perpend)`: level courses `course` apart with joints `perpend` apart
    staggered course by course; `stippleDots(rings, spacing)`: points in staggered rows. Both from
    `hatchRings` and set out from the plan's origin, so a pattern runs on across two faces that
    meet. No tolerance in it: the spacings are the caller's.
- `packages/viewer/src/picture/facadeMaterials.ts` (new): how each family is drawn (its spacings as
  multiples of one base step: 1 mm on paper in a look whose lines are on paper, 4 pixels on the
  screen; and its tone in the working look), each face's pattern as one path in the face's ink at
  the hatch's pen, and the key band (`writingBand`, entry words `drawing.key.material`).
- `packages/viewer/src/picture/facade.ts`: one small hook: `facadePicture` makes the materials'
  drawing and passes it to `facadeScene` (a new last, optional argument), which takes a face's tone
  as its fill and puts its pattern over the face's fill and under its openings; the key band goes
  under the picture's own band. Glazed faces and the curtain-wall drawing are not touched.
- `packages/viewer/src/picture/writing.ts`: a key swatch of kind `pattern` (lines, dots and a fill,
  in swatch pixels), so the key shows the very pattern.
- `packages/floorplan/src/geometry/facadeLeftOut.ts`: the walls drawn in their material leave the
  `material` entry; its sentence says the elevation draws no material for the parts it names
  (`drawing.facade.leftOut.material`, English and Spanish).
- Decisions: the patterns are drawn at a size on paper, as a roof's courses are (VEW-12), not at a
  brick's true size, so they read at 1:200 as at 1:50. Two materials of one family draw alike and
  are told apart by the key's words and, on screen, by nothing more; a material Grid does not
  recognise takes the plan's hatch for its place in the list. No new convention, no message code.

## Done

- Tests that fail before: `geometry/__tests__/facadeMaterials.test.ts` (families from names,
  the facade's materials and faces, a glass wall left out, bond lines staggered and inside the
  face, no pattern in an opening); `viewer/src/picture/__tests__/facadeMaterials.test.ts` (a brick
  south face carries the brick pattern and the key names the material, the technical look has no
  tone, a plan with no material draws no pattern and no key); `facadeLeftOut.test.ts` and the
  tool server's `facadeView.test.ts` follow the new left-out list.
- `docs/commands.md` (the facade section) says it; `changes/SHT-35.md` is written.
- `npm run typecheck`, `npm run lint`, `npm run build`, the changed folders' tests, the
  own-words, tolerances and contract tests, and `npm run scoreboard`.
