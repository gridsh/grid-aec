# LVL-51: roof and ceiling heights stated from one datum

## Outcome

A survey gives a building's heights from one datum, the ground: eaves 42 m, ridge 52 m, a hall's
ceiling at 9 m. An agent no longer subtracts each floor's level by hand to write them: `grid_set`
takes `from: "datum"` and reads the heights it is given as metres above the plan's datum (0, the
same one a floor's `elevation` is measured from), and writes them in the plan as the schema holds
them, metres above the floor's level. The answer says each conversion (the figure given, the
floor's level, the figure written) so the person can see it. Without `from`, or with `from:
"floor"`, nothing changes. A height at or below its floor's level is refused, naming the level.

## Design

- The plan file keeps its one convention (C-roofs: eaves, ridge, part heights and room heights are
  above the floor's level). No new schema field and no new convention number: the datum is a way
  of giving the figure, converted when the change is made, never stored. A plan file is never
  changed in place; the conversion works on the plan as read.
- `packages/cli/src/edit/datumHeights.ts` (new, pure): `heightsFromDatum(plan, request)` takes the
  parts, the roof (words or as the file holds it), the roof part and `set`, and returns them with
  eaves, ridge, a roof part's height and a room's `height` lowered by the floor's level
  (`floorElevations`, the stacking Grid already uses; a room's own `floorOffset` as well), plus one
  line each for the answer. A roof, a roof part or a roof over is one floor's, so its level is that
  floor's; rooms standing on floors at different levels are refused (one value cannot be right for
  both): set them floor by floor.
- `packages/cli/src/mcp/setTool.ts`: one new argument `from` (`floor` or `datum`), and a small hook
  that runs the conversion before `setFields`. No tool is added, so `serveTools.ts` is untouched.
- Words in `messages/en.ts` and `es.ts` (`edit.set.datum.*`); docs in `docs/tool-server.md` and
  `docs/plan-file.md`.
- Left alone: the floors' elevations are those of the plan as it stands. Setting roofs and floor
  heights together in one call is not converted against the new heights: the answer's lines name
  the level used.

## Done

- `packages/cli/src/edit/__tests__/datumHeights.test.ts`: conversion of eaves, ridge, part and room
  heights; refusals (below the level, rooms on different levels, nothing to convert).
- `packages/cli/src/mcp/__tests__/setTool.test.ts`: `from: "datum"` on a roof of the first floor
  writes the heights above its level; `floor` and unset are as before.
- typecheck, lint, build, ownWords and tolerance tests, scoreboard no worse.
