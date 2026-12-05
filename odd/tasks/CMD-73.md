# CMD-73: Grid as a typed library, in memory

## Outcome

A program written in TypeScript or JavaScript imports Grid and calls it, with no process to
start, no project folder and no file written:

```ts
import { compileRooms, checkPlan, planAreas, planToSvg, mergeRooms } from 'grid-aec'
const written = compileRooms('room living "Living room" living 4.4 x 4.2\n...')
if (!written.ok) throw new Error(written.error.message)
const check = checkPlan(written.plan)
```

Each function takes a plan as an object (or its JSON text) and gives a plain object back, typed by
`.d.ts` files that need nothing else installed: no `zod`, no Grid source. A refusal is the same
error record the tool server and the commands give (MSG-40), returned as `{ ok: false, error }`,
never thrown. The plan's structure as a JSON Schema is `planJsonSchema()` and the file
`grid-aec/plan.schema.json`. Before this, `import('grid-aec')` failed and importing `grid.mjs` ran the
command, so an app spawned a process per call.

## Design

- `packages/cli/src/api/`: the library's one entry, `index.ts`, and nothing it imports reads or
  writes a file.
  - `readPlan(input)`: a plan object or JSON text read as `loadPlan` reads a file's text, without a
    project: `command/plan.ts`'s `loadPlanText` takes no project for it (`null`), so a trace
    image is left out with its line and a fit-out's base is refused (a base is a file). Small,
    surgical change there.
  - `compileRooms(text, options)`: the core's `compileRoomsText`, read back through `readPlan`.
  - `checkPlan(plan, options)`: the rules' `inspectPlan`, the result record of `grid_check`.
  - `planAreas(plan, request)`: `surveyPlan` and the CLI's `planAreas`, `grid_areas`'s figures.
  - `planToSvg(plan, options)`: `drawPlan`'s SVG, synchronous (`planPicture`, `pictureToSvg`), on
    light paper with the label, as `grid draw` writes it. No PNG: that needs the native canvas.
  - The edits, each `(plan, request) => { ok, plan, said, guessed, couldNotKeep } | { ok: false,
    error }`: `mergeRooms`, `splitRoom`, `addRoom`, `renameRoom`, `moveRoomSide`,
    `changeOpening`, `addOpening`, `setFields`, `moveParts`. One shared step,
    `edit/inMemory.ts`, runs the pure part of what `writeChange` does for a file: the plan read
    whole, surveyed, the patch made, made the work in a plan with phases unless `correction`,
    items following their walls, refused when it would break the drawing, applied to a copy of
    the plan as stated with the rooms' numbers and derived boundaries kept. The plan passed in is
    never changed (frozen plans stay as they are); the plan given back is a new object.
  - `planJsonSchema()`: the core's schema builder.
- Types: `.d.ts` files cannot point at Grid's sources or at `zod` (the plan type is inferred
  from the schema), so `packages/cli/declarations.mjs` writes one self-contained `index.d.ts` with
  the TypeScript compiler (already a dev dependency, no new one): each export's signature, and each
  type it reaches printed out in full, named types of Grid's own as declarations of their own.
- Build: `build.mjs` bundles `src/api/index.ts` into `dist/index.mjs` beside `grid.mjs` (no
  banner, no command run on import), and runs `declarations.mjs`. `packages/cli/package.json`
  gets `exports` (`.`, `./plan.schema.json`, `./package.json`, the bins unchanged) and `types`;
  the packed package's manifest (`distribution/listing.ts`) the same, with the two files in
  `files`.
- Docs: `docs/from-code.md` gains "Importing Grid in Node" instead of "This page describes no
  library to import".

Decisions: results, not exceptions, because every caller of Grid already reads one record; the
edits by name rather than one `edit(kind, ...)` so each request is typed on its own; a plan with a
base or a trace image works in memory without them, and says so, since files are out of scope.

## Done

- `packages/cli/src/api/__tests__/api.test.ts`: rooms text compiled, checked, measured, drawn and
  edited in memory; a refusal as a record for bad text, a bad plan and a refused edit; a frozen
  plan passed in is unchanged; `planJsonSchema` matches `dist/plan.schema.json`'s shape.
- `packages/cli/src/api/__tests__/library.e2e.test.ts` (after a build): `import('grid-aec')` from a
  scratch folder linked to the package gives the functions and runs no command; a consumer `.ts`
  file type-checks against `dist/index.d.ts` with `tsc --noEmit` and nothing but it, and fails on
  a wrong field.
- Checks: typecheck, lint, build, the touched folders' tests, ownWords, tolerances, contract,
  scoreboard (no count should move).
- Left for later if time runs out: the rest of the edits, PNG drawing, plans with a base in
  memory.
