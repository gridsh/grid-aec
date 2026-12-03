# SHT-56: a section says when the floors it cuts have no stair joining them

## Outcome

A section that cuts floors standing at different levels, with no stair, ramp, or stair or lift
room joining them, says so in the list of what it took, under the drawing and in the section
answer. A split-level house drawn as four half levels with nothing between them no longer looks
complete: its note names each pair of neighbouring cut levels that nothing joins.

## Design

- `packages/floorplan/src/geometry/sectionJoins.ts` (new): `unjoinedLevels(plan, cut)` takes the
  levels the line cuts (sorted by level) and returns each neighbouring pair at different levels
  (further apart than `sameFloorLevel`) that no stair or ramp stated in the plan joins, directly
  or through a chain of floors. Floors that both hold a room used as a stair or a lift count as
  joined: that case has its own note (`no-stair`).
- `section.ts`: one hook after the floors' spans are known, adding an assumption of kind
  `no-join` (listed, not hatched) with the sentence `drawing.section.taken.noJoin.one|many`
  (English in `messages/en.ts`, a draft in `es.ts`).
- Decision: a stair that is stated joins its floors whether or not the line cuts it, and a chain
  counts (ground to first, first to second joins ground to second).

## Done

- `geometry/__tests__/sectionJoins.test.ts`: fails before, passes after: no note with a stair,
  a ramp, a chain, stair/lift rooms or one level; a note for unjoined levels.
- typecheck, lint, tolerances, ownWords and contract tests, build, scoreboard.
