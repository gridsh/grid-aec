# LVL-48: question a stated stair's risers and going, and a flight through a wall or off its floor

## Outcome

A stair that states its number of risers is no longer taken on trust. Three new warnings, each
naming the stair and what to look at, keep the stair in every view and in the way-out check:

1. `stair/steps-off-stride`: the stair states its risers, and twice its riser plus its going is
   far from the stride Grid uses to choose risers itself (`stairStepLength`). A split-level
   stair of 13 risers of 0.12 m no longer passes without a word.
2. `stair/crosses-wall`: a flight's walking line runs through the solid body of a wall of the
   floor it climbs from, outside every opening in it. A stair drawn through a solid wall says so.
3. `stair/outside-rooms`: a stretch of the walking line lies in no room of either floor the stair
   joins, and not in a wall's body either (a doorway is not open air). A flight in open air says so.

Ladders and escalators are never asked about their stride. Stairs that state no risers are never
asked about the stride, since Grid chose their risers by it.

## Design

- `packages/floorplan/src/geometry/stairChecks.ts` (new): `stairQuestions(layout, plan, roomsOn)`
  returns the questions for one laid-out stair. It samples the walking line every `lineInside`
  (the midpoint of each step, so a line that only touches a wall's face or a room's edge counts
  for nothing) and counts the length inside a wall's solid plan slices (`wallPlanSlices`, so a
  door's gap is open) and the length in no room and in no wall body (`wallPolygon`).
  A stretch longer than `lineInside` is a question.
- Walls are those of the floor the stair climbs from (its lower end's floor), read through
  `planForFloor`. Rooms are the rooms of both floors it joins, so a split level, whose upper
  half stands in the next floor's room, is not called open air.
- `stairs.ts` calls it once per laid-out stair, after the going question, and keeps the codes in
  `StairProblemCode`. A new limit `stairStrideOff` (0.12 m, Grid's own size, not a code figure)
  in the tolerance table decides the stride question.
- Words: `issue.stair/<code>` in `en.ts` and `es.ts`, and the `line.` forms; the codes in the
  rules catalogue; the rows in `changes/LVL-48.md`; the page `docs/plan-file.md` and
  `docs/tolerances.md`.
- Decisions: the three are warnings, never errors, as a going question is; nothing in a frozen
  plan is changed, the checks only read.

## Done

- `geometry/__tests__/stairChecks.test.ts`: each code fires on a plan built for it and stays
  quiet on the ordinary stair, a stair through a door, a ladder, a stair with worked risers, and a
  stair ending on a wall's face.
- The tolerances, own-words and contract tests, the stairs tests, typecheck, lint, build and the
  scoreboard.
