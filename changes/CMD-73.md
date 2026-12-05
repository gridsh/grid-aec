# 2026-11-30: Grid imported as a typed library and called in memory (CMD-73)

## For people

- A program on Node imports Grid, `import { compileRooms, checkPlan } from 'grid-aec'`, and calls it
  in memory, with no process to start and no file: rooms text written as a plan, the check, the
  areas, a floor drawn as SVG, the room and opening changes and the plan's JSON Schema. Its types
  come with it and need nothing else installed. See "Importing Grid in Node" in
  docs/from-code.md (CMD-73).

## For agents

- The package `grid-aec` exports a library (`index.mjs`, typed by `index.d.ts`) beside the command,
  and `grid-aec/plan.schema.json`. Its functions answer `{ ok: true, ... }` or `{ ok: false, error }`,
  `error` the same error record a tool's refusal carries in `structuredContent.error`. No tool
  answers differently. No new code in the record.
