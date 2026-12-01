# CMD-81: list the markers a plan has, and guard one that is already set

## Outcome

An agent learns which markers a plan keeps, and when each was set, by asking: `grid mark --list`
or `grid_mark_start list=true`, not from a refusal. Setting a marker under a name the plan already
has, `start` above all, no longer replaces it without a word: it is refused, with the name's date,
who set it and why, and the two ways on (another name, or `replace` to put the new one in its
place). A stored version is never lost by a call that did not say so.

## Design

- `versions/markers.ts`: `listMarkers(project, planFile)` gives each marker's name, time, who,
  note and whether it keeps a brief, never its text. `setMarker` takes `replace` in its words; a
  name already there without it throws `MarkerRefused` before anything is written.
- The words are in `versions/words.ts` (`tool.history.markerList*`, `tool.history.markerExists`).
- `grid_mark_start` (`mcp/diffTools.ts`) gains `list` and `replace`; `grid mark` (`command/diff.ts`,
  `command/main.ts`) gains `--list` and `--replace`. `list` writes nothing and reads no plan;
  `list` with `remove` or `replace` is refused.
- No new tool, so `serveTools.ts` and the tool count are untouched.
- Decision: the guard covers every name, not only `start`; one rule is simpler to say and an
  agent's own name is as easily lost. Removing a marker stays as it was.

## Done

- `versions/__tests__/markers.test.ts`: list order and fields, no text; refusal on an existing name
  with nothing written; `replace` replaces; a fresh name sets.
- `mcp/__tests__/versionTools.test.ts` and the command's own test: the tool and `--list`.
- typecheck, lint, build, ownWords, tolerances and contract tests.
