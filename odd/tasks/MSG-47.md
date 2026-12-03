# MSG-47: the library listed before a plan exists

## Outcome

An agent that asks for furniture and fixture sizes before laying out any room gets the library:
`grid_measure what=library` (with or without `name`) lists Grid's own entries and the office's files in the
library folder beside the plan, for a plan not yet written, instead of "There is no file". The answer says
no plan is written yet, so the plan's own entries are not listed. Every other measure still needs the plan.

## Design

- `packages/cli/src/library/noPlan.ts` (new): `libraryBeforePlan` answers when the named (or default)
  plan file is absent, reading the office folder beside where the plan will be and an empty plan library.
- `packages/cli/src/mcp/readTools.ts`: a three-line hook before the plan is loaded.
- The plan is never read or written, so no loaded plan changes.

## Done

- `packages/cli/src/mcp/__tests__/library.test.ts`: a missing plan lists both libraries and one entry; another
  measure of a missing plan is still refused.
- typecheck, lint, build, scoreboard, ownWords and contract tests.
