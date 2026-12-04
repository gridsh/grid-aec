# QAR-12: split AGENTS.md into rules and an architecture page

## Outcome

An agent or person opening `AGENTS.md` reads the names, a short package map, the commands and
the rules, not 400 lines of per-module notes. Every fact those notes held is still in the
repository, in `docs/architecture.md`, under the same section name (`Layout`), and `AGENTS.md`
links to it and says that per-module layout notes now go there. `AGENTS.md` stays the one
source of agent rules; there is no `CLAUDE.md` or `GEMINI.md`, and none is added.

## Design

- `docs/architecture.md` (new): opens with its heading and one line on when to read it, as every
  page of `docs/` does, then `## Layout` with the per-module bullets moved from `AGENTS.md` word
  for word, in the same order, so notes still being written against `AGENTS.md` can be moved
  across by hand. The one line that appeared twice (the comparison pairing by place) is kept once.
- `AGENTS.md`: keeps `## Names`, `## Commands`, `## Rules` and `## Rules and standards` as they
  are. `## Layout` becomes a short package map (one line per package or top-level folder) with
  the rules that were inside the moved notes restated as rules: floorplan stays pure, tolerances
  live in one table, Grid's sentences live in the message files, a new message code gets its
  catalogue entry, the viewer computes no geometry, file access goes through `projectFiles.ts`,
  a branch does not edit `scoreboard/current.json`, and `docs/` page headings stay stable.
- Every page of `docs/` is a resource of the tool server and linked from the package README
  (CMD-40, `docResources.test.ts`), so the new page gets its entry in
  `packages/cli/src/guide/docPages.ts` and the README's documentation table gets its row; the
  package README's table is made from `DOC_PAGES`. The one new description raises
  `docPages.ts`'s English-sentence count in `ownWords.test.ts` by one.
- No code behaviour changes, no message code, no convention number.

## Done

- `packages/cli/src/guide/__tests__/docResources.test.ts` passes with the new page listed (it
  fails before the `DOC_PAGES` entry, since every file of `docs/` must be a resource).
- `packages/cli/src/__tests__/ownWords.test.ts`, `packages/rules/src/result/__tests__/contract.test.ts`
  and `packages/floorplan/src/geometry/__tests__/areas.test.ts` (which reads `AGENTS.md` and every
  page of `docs/` for a measuring standard's name) pass.
- Every relative link in `AGENTS.md` and `docs/architecture.md` leads to a file that exists.
- Typecheck, lint, build and the scoreboard, unchanged.
