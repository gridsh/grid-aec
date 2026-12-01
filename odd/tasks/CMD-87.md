# CMD-87: blocked-up openings recorded, and reopened as work

## Outcome

A survey of an old facade can say a window or door was blocked up (filled in, flush with the wall
or set back in its reveal) and Grid reads it as such everywhere it matters:

- It is drawn as an outline over the wall, dashed and with the wall's fill across it, in the plan
  and in elevation, never as a door leaf or glass. One filled set back shows its reveals in
  elevation.
- It counts as no glass (the sun and window table, the eye view, the `glazed` field, the 3D view's
  glazed doors) and as no way through (the routes between rooms, the ways out).
- The door and window schedules by type, the lists a supplier reads, leave it out.
- In a plan with phases, reopening it is work: setting its fact `blocked` to false (or taking it
  out) keeps its blocked self, to be demolished, and makes the open one new in its place, so the
  change take-off says "infill removed" for its hole and "new window" for what goes in it, never
  "window to be demolished". Blocking one up as work is the old open one demolished, its hole
  filled, and the blocked one new, with no new window counted.

## Design

- The reading is the one an opening's facts give (CNT-9): an opening with the fact
  `blocked: true` is blocked up, as the existing-against-proposed opening table reads it, so the
  two agree. The fact `infill: "recessed"` says it is filled set back; anything else is flush.
  No new field and no new schema convention: the format holds both already.
- `packages/floorplan/src/geometry/blocked.ts`: `openingBlockedUp` and `blockedInfill`, the one
  reading of those facts.
- `partTypes.ts`: `openingGlazed` says no for a blocked opening, so every reader of glass agrees.
- `rules/graph.ts`: a blocked opening is skipped like a window, never a way through.
- `floorplan.ts` and `facade.ts`: the drawing records carry `blocked`; a blocked window has no
  window parts in elevation. The viewer's `scene.ts` and `picture/facade.ts` draw it.
- `quantities/schedule.ts`: the door and window schedules by type leave blocked openings out.
- `quantities/change.ts`: a demolished blocked opening is "infill removed"
  (`demolish:infill:<kind>:<thickness>`, its hole in m²), never a demolished door or window; a new
  blocked opening is no new door or window, and it never takes a demolished opening's infill off.
- `edit/phases.ts`: a change to the `blocked` fact of an opening that stood before is a change to
  the opening itself (as a size is), so its old self is kept, to be demolished. One line.
- Tools: `grid_set_facts` sets the fact; its description says how. No new tool.
- Rooms text cannot state an opening's facts yet; its compiler is another change's, so that part
  is left for it (the facts are kept by id when a plan is written again from its text).

## Done

- `geometry/__tests__/blockedUp.test.ts`: the reading, no glass, no way through, the drawing
  records in plan and elevation.
- `packages/cli/src/mcp/__tests__/blockedOpenings.test.ts`, through the tools: a window reopened
  with `grid_set_facts` is its blocked self demolished and an open one new, and the take-off says
  infill taken out and a new window, no demolished window, no cut and no infill put back; one
  blocked up as work is a demolished window and its hole filled, no new window; a blocked opening
  in a demolished wall is wall; the window schedule by type leaves blocked ones out.
- `packages/viewer/src/picture/__tests__/blockedUp.test.ts`: the plan and facade pictures draw it
  as wall with a dashed outline, no window lines, and a recessed one with its reveal.
- Type check, lint, build, the folders changed, the own-words, tolerance and contract tests, and
  the scoreboard no worse.
