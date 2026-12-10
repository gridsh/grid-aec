# Setting out the building

Read this before pegging a building out from Grid's drawings, or before writing code that reads
its wall tags or its setting-out: how each wall segment is tagged, where the coordinates are
measured from, what each numbered point is, and how a wall's distance to the boundary is taken.

Everything here is worked out from the plan each time it is asked for. None of it is stored in
the plan file, and none of it is a figure from a code: it is the plan's own geometry, given in
the form a builder sets out from.

## Wall tags

Every wall is cut into segments where another wall meets it or crosses it, and each segment gets
a tag: `W01`, `W02`, and with a letter, `W01a`, `W01b`, when the wall is cut.

- A wall is cut where another wall's end reaches it away from its own ends (a T), or where two
  walls cross (an X). Two walls that meet end to end, at a corner, cut neither.
- The outside walls come first, numbered clockwise round the building from its north-west
  corner, as the plan's north reads it (the top of the drawing when the plan states none). A
  building in several pieces is numbered piece by piece, from the north-west one.
- The other walls follow in the order the plan file lists them, so a wall added to the plan
  takes the next number and leaves every other tag as it was.
- A wall's segments are lettered along it: clockwise round the building on an outside wall, from
  its north-west end on any other.
- Each floor is numbered in its own block: the ground floor from `W01`, the next from `W101`, the
  next from `W201`. A floor of a hundred walls or more makes the blocks a thousand wide (`W001`,
  `W1001`).
- Dividing lines (virtual walls), railings and walls to be demolished have no tag.

A tag stays as long as its wall and the walls meeting it stay: moving a door, resizing a window
or renaming a room changes no tag. A wall that comes to meet another cuts it, so that wall's
tag gains letters (`W03` becomes `W03a` and `W03b`), and every other tag stays. Grid's own ids
never show on a drawing.

### On the plans

The floor plans drawn in the technical look, the drawing to build from (`grid draw`, and the
plans of `grid sheet`), print each segment's tag in a small box by its middle: outside the wall on
an outside wall, beside it on any other. A box is never drawn over a wall, a dimension line or its
figure, a room's label, a door's swing or another tag: it slides along its segment, then steps
further out, until it is clear. A tag along a wall that runs up the sheet is turned a quarter to
read from the right, as the dimensions' figures are. Another look shows the tags when its
picture is asked for them (`show: { wallTags: true }`); the technical look leaves them off when
asked (`show: { wallTags: false }`).

## The setting-out

### The origin and the axes

Coordinates are given as E and N, in metres, along the drawing's own axes: N up the sheet, E to
its right. They are not turned to the plan's true north: the plan's north arrow shows where that
is.

The origin is a corner of the plot's boundary (`site.boundary`): the one asked for by its number
(corner 1 is the boundary's first point), else the one furthest down and to the left of the
drawing, which the sheet names by the way it lies from the plot's middle ("corner 1 of the
boundary, its south-west corner"). A plan that states no boundary, or one that cannot be
measured, is set out from the building's own south-west outside corner, and the sheet says so.

The floor set out is the one on the ground.

### The points

The points are numbered from 1:

1. Every outside corner of the building: the corners of the outer edge of the floor's outline,
   clockwise from the north-west one, as the outside walls are tagged.
2. Then, tag by tag, each segment's two ends on its centre line, and on an outside wall its two
   ends on its outside face, where the face's corners are cut by the walls it meets.

A point that two things share is one point, listed with each thing it is: an outside corner is
also the end of two outside faces, and where an inside wall meets an outside one the centre lines
of three segments end at one point.

### The distances to the boundary

Each outside wall is measured from its outside face to the boundary line it faces: the edge its
outward side meets, from the middle of its face. The distance is the least of the face's points,
taken square to that line, which is what a tape held square off the boundary reads. A face
square to its line is measured from its middle. A face standing past the line has a negative
distance.

### Rounding

Coordinates are given to the millimetre (to an eighth of an inch on a plan in feet and inches),
the distances to the boundary as the plan's dimensions are. Two points closer than a tenth of a
millimetre are one point.

## The setting-out sheet

The setting-out sheet is a true-scale drawing sheet (the frame, title block, scale bar and north
arrow of the drawing sheets) holding:

- a plan of the building's outline on its plot: the boundary chain-dotted, the outline in a heavy
  line, the walls' centre lines dash-dotted, the origin as a crossed circle with its E and N
  arrows, every numbered point (a filled dot on the outline, an open one on a centre line alone),
  and each outside wall's distance to the boundary as a line square to it, ticked at both ends,
  with its figure;
- a table of the points: number, E, N and what each is, by the tags of the segments it ends;
- a table of the outside walls' distances to the boundary.

The scale is 1:100, else 1:200, whichever fits the paper. The paper is the one asked for, else
the smallest of A3 to A0 the plot fits. A plot too large for either scale on the paper is drawn
at the next common scale that fits, and the sheet's notes say so. A table longer than the page
goes on over further pages of the same paper.

In the code, `settingOutSheets(loaded, request, options)` in
`packages/cli/src/sheet/set/settingOut.ts` gives the sheet's pages, in the form of the drawing
sheets (`packages/cli/src/sheet/drawingSheet.ts`): `drawingSheetPdf` prints them.

## From code

The library (`import { wallTags, settingOut } from 'grid-aec'`, [Using Grid from code](from-code.md))
gives both as data:

- `wallTags(plan)`: `{ ok: true, tags }`, each tag with its wall's id (for the code that reads
  it; it never prints), its floor, its stretch of the wall (`from`, `to`, `length`), its centre
  line's ends and middle, and on an outside wall its outward side and its outside face's ends.
- `settingOut(plan, { floor, corner })`: `{ ok: true, settingOut }`, with the frame (its origin,
  the corner it is, whether it is the plot's), the boundary, the outline, every point with its E
  and N and what it is, and each outside wall's distance to the boundary with the points it is
  measured between.

In the core the same are `wallTags`, `wallTagsOn(plan, floor)` and `settingOut` in
`packages/floorplan/src/geometry/wallTags.ts` and `settingOut.ts`.
