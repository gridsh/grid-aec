# CMD-83: keep a start marker automatically from the first write

## Outcome

An agent that never set a marker can still ask "what changed since we started". The first time
Grid changes a plan that already exists, it keeps the plan as it was just before that change as the
marker `start`, so `grid_diff` with no `since` has a baseline. A marker the person set, under any
name, is never touched: a plan that already has `start` gets no automatic one, and a plan that is
already at the most markers it keeps gets none either (the oldest would roll off).

`grid_diff` also takes `since: first` (the plan before the first change in its log) and
`since: previous` (the plan before the last change, as `last` says it). A refusal for want of a
baseline says what can be done now: the plan has no change yet, so make the change and ask again,
or set a marker with `grid_mark_start`; or the change log has versions to name. The server's
instructions, the guide and the skill tell an agent to check for a baseline before the first
change.

## Design

- `versions/history.ts`: `recordChange` keeps the start marker when the change replaced a plan
  (`before` is not null) and the log has no earlier change of a plan that existed. It reads the
  markers first and writes nothing when `start` is there, when the markers file can't be read,
  or when the plan is at `MARKERS_MAX`. It writes through `setMarker` with the plan text it
  replaced, the brief beside the plan, `by` the asker and a note saying it was kept
  automatically. This is the one place every change passes through (tools, `grid edit`,
  `grid write`, undo, restore), and it never throws, as the log never does.
- Decision: the marker is kept at the first change of an existing plan, not when a plan is first
  written: before that there is no version to compare with. A plan already changed before this
  change gets none unasked; `since: first` reads its log instead.
- Decision: the marker is never replaced, so it fits the rule that a name already set is refused
  unless `replace` is passed; the check is made before writing and does not depend on it.
- `versions/named.ts`: `first` and `previous` are names of versions, read like `last`.
- `versions/diff.ts`: the two refusals for want of a baseline say what to do now.
- `versions/words.ts`: the words for all of these, in Grid's own words files.
- `guide/paragraphs.ts`: one paragraph, `BASELINE_FIRST`, carried by the instructions, the guide
  and the skill; `docs/agent-guide.md` regenerates from it.
- Descriptions of `grid_diff` and `grid_mark_start`, `docs/tool-server.md` and `docs/commands.md`.
- No new convention in the plan file and no new message code.

## Done

- Tests in `versions/__tests__` and `mcp/__tests__`: the first change keeps `start` with the plan
  before it and the brief; a second change does not move it; a marker the person set is not
  replaced; a full markers file loses nothing; the first write of a new plan keeps none;
  `grid_diff` with no `since` then compares with it; `first` and `previous` resolve; the refusal
  names what to do.
- The instructions test and the one-source test pass with the new paragraph.
- typecheck, lint, build, the touched test folders, ownWords, tolerances and contract tests.
