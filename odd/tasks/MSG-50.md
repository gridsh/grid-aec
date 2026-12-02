# MSG-50: point to the firm's own standards

## Outcome

When a plan states no place, or the person gives a minimum of their own (a room's least area, a
width), the check's answer and the brief's answer say that a firm's own minimum sizes need no
place and can be kept in `firm-standards.json` beside the plan, and where it is described. An
agent that met a cubicle passing with nothing said learns the figure has a home.

## Design

- Two messages in `packages/floorplan/src/messages` (`report.place.firm`, `brief.firmFile`), English
  and a draft Spanish.
- `packages/cli/src/firm/pointer.ts` gives the check's line, `firmPlaceLine(report)`, which is null
  when a place is stated. `check.ts` and the check tool put it on the line after the place line, so
  the place line itself, which tests and readers know, is unchanged.
- `briefText` (`brief/lines.ts`) adds one line after the person's figures when the brief holds a
  figure given by the person, or a size asked of a room.
- Docs: `docs/firm-standards.md` says when the answers point to the file.

## Done

- `packages/cli/src/firm/__tests__/pointer.test.ts` checks the check's line with and without a
  place, and the brief's line with and without a given figure.
- Existing check, brief and wording tests, ownWords and tolerances tests pass; typecheck, lint, build.
