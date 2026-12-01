# CMD-80: one brief for every option, scored in grid_compare

## Outcome

Options made from one plan share what the person asked for. When `grid_compare` compares them,
it holds every option to one brief and says, wish by wish, which option meets it and which misses
it, with each option's count of lines met, missed and open. An option whose own brief has drifted
from that one (a wish lost, a wish added) is named with how many wishes it lacks and adds, so an
agent sees the drift instead of reading two briefs that quietly say different things. The brief
is the one the call names (`brief`, a `<name>.brief.json` in the project) or, left out, the first
option's own brief when two or more options keep one.

## Design

- `packages/cli/src/brief/shared.ts` (new): `findSharedBrief` finds the one brief (the file the
  call names, read through `readBrief` as the brief beside `<name>.json`, else, when two or more
  options keep a brief, the first whose brief reads) and holds each option's own brief against it, wish by wish by what the wish
  says: `same`, `differs` (with the places it lacks and adds), `none` or `unread`.
  `scoreSharedBrief` measures the one brief on every option with `briefLines`, the lines every
  change already answers with, keeps the lines that come from a wish (not the sizes in room names
  or the usual rooms of a home, which are each plan's own) and makes one line per wish with each
  option's state, the worst of its lines there, and what it draws.
- `packages/cli/src/mcp/sharedBriefAnswer.ts` (new): the `brief` argument, its refusals, and the
  answer's words: which brief and where it came from, each option's own brief against it, the
  counts per option, the wishes where options differ first (at most eight, the rest in the data),
  the wishes missed in every option, and the line that a met line says nothing about any rule.
- `packages/cli/src/mcp/readTools.ts`: `grid_compare` takes `brief`, adds the lines to its text
  and `brief` to its data (left out when there is no brief at all), and its description says so.
  No other tool changes; `serveTools.ts` is not touched (no new tool).
- Decisions: the first option's brief, not a merge of them all, is the one brief when the call
  names none: a merge would invent a brief nobody wrote. An option's own brief is never changed or
  rewritten here; grid_compare only reads. The people a brief is for (area per person) stay each
  plan's own, as before. With no `brief` named, options share one only when two or more keep a
  brief: a plan with a brief compared with the building as it is stays the plain comparison, and
  `grid_compare`'s answer keeps under its size (the rule the lines are measured by goes to the
  data's `rules`). No new tolerance, message code or convention.

## Done

- Tests (`packages/cli/src/mcp/__tests__/sharedBrief.test.ts`, the scoring on its own and
  through `grid_compare` calls): two options, one with a prep room,
  theatre and x-ray room and one without; the first option's brief drives both and the second is
  missed on those wishes; a second option whose own brief lacks the wishes is named as differing,
  with the counts; a `brief` argument names a brief file; a path that is no brief file, a missing
  file and a path out of the project are refused; no brief anywhere leaves the answer as it was;
  the answer stays short.
- The path argument is listed in `command/__tests__/everyPath.e2e.test.ts`.
- `ownWords`, `tolerances` and `contract` tests, then typecheck, lint, build and scoreboard.
