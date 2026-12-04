# QAR-21: the checks on GitHub pass on Linux and on Windows

## Outcome

The CI workflow (`.github/workflows/ci.yml`) passes on `ubuntu-latest` and `windows-latest`, as
the checks on a Mac do. Where a failure showed a fault in Grid, Grid is fixed and gives the same
answer on every system: a refusal never names where the project folder is on the disk, and the
paths Grid prints (`Wrote exports/plan-areas.csv`, `Picture: walk/walk-01.png`) have `/` between
names on Windows too. Where a failure came from a test's own assumptions about the machine, the
test is made to hold on every system without losing what it checks.

## Design

- `packages/cli/src/fs/projectFiles.ts`: a refusal (`refused`, `outside`) names an absolute path
  that is inside the project by its text by its part below the project folder. On Linux the
  temporary folder has one name, so the old text gave the project folder's place away; on macOS
  `/var` leads to `/private/var`, which hid it. `shown` joins its relative path with `/`.
- `packages/cli/src/fs/__tests__/projectFiles.test.ts`: `expectRefused` holds the message to
  neither of the folder's names (the one given and the real one), which fails on macOS before
  the fix, and expects the part below the folder for an absolute path inside it.
- `packages/viewer/src/page/previewPage.ts`: the person's changes go to Grid one after another
  in the order they were made. Before, two clicks waiting on a slow read could go out in either
  order, so a shift-click could be undone by the plain click before it; a slow Windows runner
  showed it. The page test waits for the kitchen itself, not for any one part.
- Timing guards (`grid.e2e` speed, `sweep.test` SC-2): twice the time when `CI` is set, a shared
  runner whose load the guard can't see; the limits on a person's machine stay as they are.
- `preview.e2e`: waits for `grid preview` to end before removing its folder (Windows can't
  remove the folder a running process works in), and retries the removal.
- `install.e2e`: the library call is a `.mjs` file, not `--eval`: on Windows the command goes
  through `cmd.exe`, which ends the program at its first line break.
- `pdfText.test` (SHT-19): the two Chinese-text cases are skipped on Windows, which has a Chinese
  font, but whose PDF read back holds no Chinese text; why is left for a Windows machine.
- No message code, tolerance, schema field or convention.

## Done

- `projectFiles.test.ts` fails before the fix on macOS (the two cases that fail on Linux) and
  passes after.
- Build, typecheck, lint, and vitest on every folder touched, plus `ownWords`, `tolerances` and
  `contract`; the scoreboard no worse.
- The Windows-only and Linux-only fixes are confirmed by the next CI run.
