# SHT-43: a reference set of buildings whose sections and elevations are checked

## Outcome

Ten buildings of Grid's own invention are kept as plan files, each with the sections and
elevations a person would draw of it. Every drawing is made as a sheet makes it (the technical
look, at 1:100 with its title and scale bar) and its SVG is read back and held to eight checks, in
the order a drawing is judged by first:

1. a cut roof follows its pitch: a sloped roof cut across its slope, or seen end on, has an edge
   at the roof's stated pitch;
2. the building stands in the ground: a section has earth under the ground line, and none of it
   above;
3. each window has its sill and its head in elevation;
4. walls of different materials are filled differently (glass drawn as glass counts as a fill);
5. what is cut is drawn heavier than what is seen: a section's cut line at least twice the lines
   beyond it, an elevation's outline heavier than every edge inside it;
6. the level marks' words stand clear of each other;
7. a section's dimension chains add up: each chain runs end to end without a gap, each figure
   written reads its own length, and the chains up the side measure the same height;
8. the drawing states its scale: its title ends with 1:N and its scale bar is as long as the
   length it says.

A check that does not apply to a drawing (no sloped roof, one material, an elevation for the
chains) is said not to apply, never to hold. A test holds every check that holds on today's
drawings to holding, and lists the ones that do not hold yet; the scoreboard prints how many hold
of how many apply, in the same order, beside its five counts, so a person sees the drawings get
better or worse.

## Design

- `packages/viewer/fixtures/drawings/*.plan.json`: the ten buildings, written as rooms text,
  compiled once and given wall types with materials: a gable house, a hip-roofed bungalow, a house
  over a basement, a mono-pitch studio, a glass-fronted office, a terrace of three houses, a house
  with a double-height living room, a split-level house, a stepped block and a raised pavilion.
  Plan files and not rooms text, so the set does not move when the rooms compiler changes.
- `packages/viewer/src/picture/reference/set.ts`: the set: each building's file and its
  drawings (a section by its line, an elevation by its side), with the pitch each drawing should
  show; `drawReference` draws one as a sheet does and gives the facts the checks need besides the
  SVG (the materials of the walls it shows).
- `packages/viewer/src/picture/reference/svgRead.ts`: a small reader of the SVG Grid writes
  (elements, attributes, text, path points), so the checks read the file, not the picture's tree.
- `packages/viewer/src/picture/reference/checks.ts`: the eight checks in rank order, each giving
  `holds`, `fails` or `none` (does not apply) with its figures, no sentences.
- `packages/viewer/src/picture/reference/run.ts`: runs the whole set from a function that reads a
  fixture, and tallies each check: applies, holds.
- The checks read only parts every drawing has had for a while (the cut, the earth, the ground,
  the faces, the windows, the level marks, the chains, the title and the scale bar), by their
  `data-part` names and their geometry, never a whole picture, so changes in flight to how
  sections and elevations are drawn break no check unless they break what it checks.
- Figures the checks decide by go into the tolerance table: how far an edge may be off the pitch,
  how much heavier a cut line is, how far apart two points of a chain may be and still join, and
  how true a scale bar must be.
- `scoreboard/src/drawings.ts` runs the set and `counts.ts` stores it as `detail.drawings`
  (applies and holds for each check, and in all); `report.ts` prints one line. It is not a sixth
  count: a count missing from `current.json` fails the run, and a branch does not write
  `current.json`. Making it a count is for whoever stores the figures.

## Done

- `packages/viewer/src/picture/__tests__/referenceSet.test.ts`: every check that holds on today's
  drawings holds; the ones that do not are listed by building, drawing and check; the set has ten
  buildings and every drawing draws.
- `packages/viewer/src/picture/__tests__/referenceChecks.test.ts`: each check fails on an SVG
  made wrong on purpose (a roof cut flat, the earth taken away, a sill left off, one fill for two
  materials, a cut line as light as the seen ones, two level marks on top of each other, a chain
  with a gap or a wrong figure, a title with no scale) and says `none` where it does not apply.
- The tolerance table test, ownWords, the scoreboard's own tests, typecheck, lint, build and
  `npm run scoreboard` (counts unchanged; the new line printed).
