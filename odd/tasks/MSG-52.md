# MSG-52: schedule mark letters from the plan's language

## Outcome

A plan whose display language is French marks its doors `P1`, `P2` and its windows `F1`, `F2` in
the door and window schedules, on every drawing that carries schedule marks, on the sheet and in
the DXF and IFC tags. Spanish reads `P`, `V`, `H`; English stays `D`, `W`, `O`. A plan in a
language with no word for the letter keeps the English one. A mark a person states, or an id that
is already a mark of the plan's language, is kept as it is.

## Design

- Three keys in the message files, `schedule.mark.door`, `.window` and `.opening` (en, es, fr, de).
- `markLetters(plan)` in `packages/cli/src/quantities/schedule.ts` replaces the fixed `MARK_LETTERS`
  and says the letters in the plan's own language (`display.language`, then the plan's own words).
  Every output reads marks from this one schedule, so the schedule, the picture, the sheet and the
  exports agree. A language asked of one call does not change the marks: they belong to the plan.
- No new schema convention.

## Done

- `packages/cli/src/mcp/__tests__/scheduleMarks.test.ts`: a French plan marks `P1`/`F1`, English `D1`/`W1`.
- Messages tests (same keys and placeholders in every file) and ownWords still pass.
