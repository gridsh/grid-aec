# Detail levels in line drawings

Read this when you draw a plan's furniture, fixtures or trees in a line drawing and want to know
how finely each is drawn at a scale, or when you make a recipe or a library object that gives its
own coarse, medium and fine forms.

- [The three forms](#the-three-forms)
- [The level rule](#the-level-rule)
- [What a drawing is given](#what-a-drawing-is-given)
- [What is measured](#what-is-measured)
- [What is not built yet](#what-is-not-built-yet)

## The three forms

An object made of many parts is drawn in one of three forms of the same shape, so a sofa at 1:100
is a clean outline and not every seam of its cushions.

| Form | What it is | Where it is used |
| --- | --- | --- |
| coarse | The object as one solid: the joined footprint of its parts at each height, stacked, with no face inside it. In a plan, its footprint as one block (the plan symbol) | 1:100 and smaller |
| medium | Its main parts as they are, with points that move an outline by under 0.05 mm on paper left out and parts too small to show dropped | 1:50 |
| fine | The full shape | Closer than 1:50, a close perspective, and wherever a cut passes through |

The forms are made for the drawing they are drawn in. The errors are figures on paper, so a 1:200
drawing's coarse form lets go of more than a 1:100 drawing's. A form never moves an outline by
more than 0.2 mm on paper, in a plan and in both elevations. A round part keeps the sides it
needs to stay within that and to stay smooth: a curve is never turned into corners, since each
corner would be a line.

Every form is faces of the line scene with the object's own id, so the lines drawn from it say
which object they belong to. Faces of one material that lie in one upright or level plane are one face, so
what lies behind a seam between two parts is not seen through it.

## The level rule

`detailLevel` takes the kind of drawing, its scale, the object's longest side and, in a
perspective, how far the object is from the eye.

- A cut that passes through the object gives the fine form, so a cut shows the object's true
  outline and its poché is true. What lies beyond the cut keeps the level.
- A drawing with a scale: coarse at 1:100 and smaller, medium from there to 1:50, fine closer.
  An object under 3 mm long on paper is coarse at any scale. A grand piano at 1:200 stays coarse.
- A perspective has no scale: fine within 4 m of the eye, medium within 20 m, coarse beyond. A hundred
  chairs in a row are fine only for the nearest few.
- Where the scale or the distance is not known, the level is fine, so nothing is left out.

The figures are in `LEVEL_RULE` in `packages/floorplan/src/lines/proxy/level.ts` and are starting
figures.

## What a drawing is given

`lineSceneAt(plan, drawing, options?)` is `lineScene` for one drawing. `drawing` is the kind, the
scale, the cut and, for a perspective, the eye (`drawingOf` makes one from what is asked of the
line crate). The building is as `lineScene` makes it. Each item is drawn at the level its place in
the drawing gives it, and each tree of the plan's site is drawn too, as a part of its own
(`site/tree/T1`). A plan with no items and no trees gives the bytes `lineScene` gives.

## What is measured

- Outlines: at 1:100 and 1:200 the coarse form, at 1:50 the medium form, each lies within 0.2 mm
  on paper of the full shape's outline, in plan and in both elevations, for every item of the
  furnished fixture buildings.
- Lines: the line crate draws the furnished buildings in a plan, an elevation and a section at
  each level. No level adds a doubled line, and a coarser level has no more lines than the full
  shape: where a form would have more faces than the full shape (parts turned across each other),
  the full shape is kept.

## What is not built yet

- A set recipe's own forms. A recipe will give its three forms from the same parts and seed; a
  recipe with no medium form is drawn coarse at the medium level (`formAt`).
- A tree's branch sketch: the full tree is today's trunk and crown, so the forms of a tree are
  those of its blocks.
- Hedges, lawns and planting beds, which are ground and not objects, are not in the line scene.
