# QAR-19: usage lines name every option, and the arithmetic guards have their rows

## Outcome

A person or agent reading the first line of `grid <command> --help` sees every option the command
takes, and every value an option with a fixed list takes (`grid export --format usdz`,
`grid sheet --layout works`); `grid edit --help` names every verb. `docs/tolerances.md` has a row
for each arithmetic guard of the tolerance table, with the figure the code uses, so the page
holds the whole table. A few stale words the docs audit (QAR-18) found in the code are put right:
`grid preview --port`'s help says 0 takes any free port, as the command already does; the plan
schema's `units` says a file in other units is read in metres; the guide's quick start says
`grid init` writes a starter plan, and its room-use sentence names Japanese.

## Design

- `packages/cli/src/command/main.ts`: the usage lines of write, mark, diff, check, draw, export,
  sheet, serve and mcp gain the options they take and did not name, in the same bracket style;
  the `--port` help of preview gains "or 0 for any free one", as serve's has. No option, check or
  behaviour changes.
- `packages/cli/src/command/edit.ts`: `EDIT_SUMMARY` lists the verbs from `EDIT_VERBS`, so a
  verb added later is named too.
- `packages/cli/src/command/__tests__/usageLines.test.ts` (new): runs each command's `--help`
  in process and holds that every option under "Options:" appears in its usage line, and that
  the edit summary names every verb. Reading commands keep `[options]` (they take their tool's
  arguments) and are not held to this.
- `docs/tolerances.md`: one row per arithmetic entry, at the end of the table, the value as
  `String(value)` (a grid entry lists its values), what it decides in a shorter form of the
  code's own `decides`. The existing test in
  `packages/floorplan/src/geometry/__tests__/tolerances.test.ts` that holds each row to the table
  stops skipping arithmetic entries. No figure from any building code; no new entry.
- `packages/floorplan/src/types/planDescriptions.ts`: `(root).units` description; one literal, no
  new sentence counted.
- `packages/cli/src/guide/guide.ts`, `README.md` (quick start copies it word for word) and
  `docs/agent-guide.md` (the guide as written): the two stale sentences.
- No message code, tolerance, schema field or convention. Help strings that grow stay one
  literal each, so `ownWords.test.ts` counts do not move.

## Done

- `usageLines.test.ts` fails before (9 commands miss options, the edit summary misses verbs) and
  passes after.
- The tolerances test fails with the arithmetic rows asked for and none written, and passes once
  they are.
- Tests that quote a usage line or help (`describe.e2e`, `init.e2e`, `read`, `edit`, guide and
  docResources tests), `ownWords`, the rules contract test and the tool-list size test pass.
- Typecheck, lint, build and scoreboard, unchanged.
