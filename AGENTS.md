# Working on Grid

Notes for agents and people changing this repository.

## Names

- Write "Grid" in sentences and `grid-aec` in code.
- The commands will be `grid` and `grid-aec`. They do the same thing.
- Internal packages use the `@ongrid/` scope. The scope is provisional. It appears in the
  package names under `packages/` and in imports between packages, and nowhere else.

## Layout

The note on each module, what it holds and which test holds it, is in
[docs/architecture.md](docs/architecture.md). Per-module layout notes now go there, under its
`Layout` section, not here.

- `packages/floorplan`: the plan schema, geometry, validation, the rooms-text compiler
  (`src/rooms/`), Grid's own words (`src/messages/`) and the exporters. It stays pure: no React,
  no Three.js, no DOM and no network.
- `packages/rules`: the checks on the drawing (`src/checks/`), the firm's own figures set against
  it, and the front door `inspectPlan` (`src/result/`), whose codes are listed in
  `src/result/catalogue.ts`. Read its `README.md` before adding or changing a check.
- `packages/viewer`: the 2D and 3D views. It draws what the core gives it and never computes
  geometry of its own.
- `packages/cli`: the `grid` command (`grid-aec` runs the same file, `src/command/`), the tool
  server `grid serve` and `grid mcp` (`src/mcp/`), the edits (`src/edit/`), the measuring
  (`src/quantities/`), the sheet (`src/sheet/`), the library (`src/api/`) and every way Grid is
  installed (`src/distribution/listing.ts`).
- `scoreboard/`: the lab's plans and the runner behind `npm run scoreboard`; its `README.md`
  defines the counts.
- `docs/`: the documentation, one page per topic, with a table of the pages in the root
  `README.md`.

These rules come from the modules' notes and hold everywhere:

- Every tolerance and limit a check uses lives in one table,
  `packages/floorplan/src/geometry/tolerances.ts`, read through `tolerance()` or `limit()`, and
  `docs/tolerances.md` matches it. A test fails on a tolerance literal anywhere else.
- A sentence Grid writes goes in the message files (`packages/floorplan/src/messages/`) and
  nowhere else; `packages/cli/src/__tests__/ownWords.test.ts` counts the rest.
  See `docs/languages.md`.
- A new message code gets its one wording, what is needed and the fix in
  `packages/rules/src/result/catalogue.ts`, and its row of the code table and its entry for
  agents in the change's fragment, `changes/<ID>.md` (see Rules).
- Every file the command or the tool server reads or writes goes through
  `packages/cli/src/fs/projectFiles.ts`. Nothing else in `packages/cli` imports `fs`.
- A feature branch does not edit `scoreboard/current.json`: it says which counts it moves, from
  what to what, in its review note. The person who merges it stores the counts on `main`.
- Each page of `docs/` opens with one line on when to read it, and its headings stay stable,
  because the README, other pages and tests point at them.

## Commands

```bash
npm install
npm run build
npm run typecheck
npm run lint
npm test
npm run scoreboard
```

Run the type check, the tests and the scoreboard before calling a change done.

## Rules

- Node 22, npm, TypeScript in strict mode.
- English in code, comments and docs.
- Conventional commits.
- A change people will notice, or a change to what a tool answers, writes its own changelog
  fragment, `changes/<ID>.md`: its line for people, its entry for the changelog for agents and
  any new code's row of the contract's code table (`changes/README.md` has the form). It does
  not edit `CHANGELOG.md` or the changelog for agents in `docs/result-contract.md`, so changes
  built at the same time do not conflict there. Versions are cut only by the release step in
  `RELEASING.md` (QAR-10, `scripts/release.mjs`), which writes the fragments into both
  changelogs and deletes them, writes every version, runs the gates and stops before publishing.
- A new convention in the header of `packages/floorplan/src/types/floorplan.ts` (C1, C2 and on)
  takes the number the change's brief gives it. Features built at the same time get theirs from
  whoever coordinates them, never by taking the next free one. A change made alone, whose brief
  names none, takes the next free number. `types/__tests__/conventions.test.ts` fails when two
  conventions share a number.
- Grid is licensed under Apache-2.0. See `LICENSE` and `NOTICE`.
- Every `package.json` has `"license": "Apache-2.0"` and keeps `"private": true`: the one
  package published is `grid-aec`, whose manifest `listing.ts` writes when it is packed. A test
  checks both.
- No dependency may be under a GPL, LGPL, AGPL, MPL or EPL licence. `npm run check:licenses`
  checks `package-lock.json`, and CI runs it. It also reads the parts list (`sbom.cdx.json`) a
  ready-built package ships beside its binary, and holds those parts to the same rule. The one
  exception is `ACCEPTED_BUNDLED` in `scripts/check-licenses.mjs`: parts under MPL-2.0 inside a
  permissively licensed package's binary, shipped unchanged and named in `NOTICE` with where
  their source is (today four, inside `@napi-rs/canvas`). The owner accepted them on
  2026-11-22, to be reviewed again before publishing (`RELEASING.md`). Adding a part to that
  list is the owner's decision, never an agent's.
- Every library Grid passes on travels with its licence text and copyright notice (CMD-144). The
  build writes `packages/cli/dist/LICENSE`, Grid's licence followed by those of the libraries it
  bundles, and stops when one ships no licence file. The `.mcpb` bundle carries the licences of
  the parts inside the canvas binary, `packages/cli/third-party/canvas-licenses.txt`, which
  `scripts/canvas-licenses.mjs` writes and `npm run check:licenses` holds to the canvas
  installed. `packages/cli/third-party/README.md` says what to do when either asks.
- Never commit secrets, `.env` files, personal data or paths from your own machine.
- A feature documents itself in the `docs/` page for its topic, or in a new page with a row in
  the README's documentation table, and never by appending a section to `README.md`.

## Rules and standards

Grid is country-agnostic. Its checks are about the drawing: a door that opens into a wall, a room
with no way in, a stair that does not reach the floor above. They store no figure from a building
code, a standard or a regulation, and no country, place or kind of building turns a check on or
off. Keep what is stored here to facts and our own words.

- The minimums a check sets against a plan are the person's own. They live in two plain files
  beside the plan: `firm-standards.json` (a firm's least sizes, `docs/firm-standards.md`) and the
  brief (`docs/brief.md`). Grid carries no code figure, no clause, no edition and no "status of a
  figure": a person who wants a figure from a document puts the number in their own file, with a
  note of where it came from in their own words.
- `site.country` is a plain fact the plan keeps. It guides the units, the default words and the
  currency (MSG-44), and switches no check. No option, argument or tool takes a country to change
  what is checked.
- Never copy text from a standard, a code or a regulation into this repository. No sentences,
  tables, definitions or images of them. Describe a check in your own words.
- Do not add collections of rules gathered from a publisher's website.
- No answer, sheet, drawing or export carries a fixed label. No message says a plan complies or
  is approved: a check that finds nothing only means these checks found nothing.
- Do not copy code from another project unless its licence allows it. When you do, say where
  it came from and under which licence. Copied code keeps its own licence and copyright
  notice: leave its header in place, and add the notice to `NOTICE` when its licence asks
  for that.
