# The design evals

Read this before running or scoring the design evals: they ask whether an agent with Grid's
tools designs a good home from a person's brief. The scoreboard (`../README.md`) measures Grid
itself, and the retelling set how an agent words a report; neither looks at the design.

There are three parts:

- **A score Grid gives on its own**, offline: each stored plan against its brief. It runs in the
  tests, and so in CI, on the sample plans here.
- **A round**: `npm run design-evals` runs each brief of a set a few times through an agent with
  Grid's tool server and keeps every plan with Grid's pictures and figures. It calls a model, so
  it costs money: the owner runs it, never CI.
- **A reviewer's scores**: an architect scores each run of a round on the review page, against
  `RUBRIC.md`.

## What is here

| Path | What |
|---|---|
| `RUBRIC.md` | The six criteria, each scored 1 to 5 with an example for each step, the accept or reject decision and the first fix. |
| `review.html` | The review page's template. A round's page is written from it with the round's data inside. |
| `scores.template.json` | The form of a reviewer's scores, as the review page copies or downloads them. |
| `examples/` | Two sample briefs, the set a round runs when no other is named. |
| `samples/` | Plans for the sample briefs (with the rooms text they are written from), which the tests score. |
| `../src/design.ts` | The set reader, the prompt, the score, the round and the scores' reader. |
| `../src/designReview.ts` | The review page. |
| `../src/designMain.ts` | The command behind `npm run design-evals`. |

## A set of briefs

A set is a folder with one folder per brief, named for it (`one-bed-flat`), holding:

- `brief.md`: the person's own words, as they would write them, after three lines of front
  matter: `place` (said to the agent), `country` (the place Grid checks the plan for, a code
  `grid check --country` takes) and `kind` (flat, house, block: for the person who reads the
  results).
- `plan.brief.json`: what they asked for, as Grid's brief holds it (`docs/brief.md`), each wish
  with its level and the person's words in `quote`. It must read with `grid brief`.

The agent is given the words and the place, never `plan.brief.json`: that file is the yardstick.
The agent writes a brief of its own from the words, with `grid_write_brief`; it is kept as
`agent.brief.json` beside the plan, and the score never reads it.

`npm run design-evals -- --set <dir> --check` reads a set, says what a round would run and calls
nothing. A set whose answers should not be learned by models is kept outside this repository and
named with `--set`.

## A round

```bash
npm run build                                          # the tool server the agent talks to
npm run design-evals -- --check                        # read the set, call nothing
npm run design-evals                                   # every brief of examples/, 3 runs each
npm run design-evals -- --set <dir> --runs 3 --out <dir>
npm run design-evals -- --only one-bed-flat --runs 1   # one brief, once
npm run design-evals -- --score <round>                # score a kept round again, offline
npm run design-evals -- --review <round>               # write its review page again
npm run design-evals -- --scores <file>                # check a reviewer's scores and sum them up
```

The agent is Claude Code run headless (`claude -p`), with Grid's tool server as its only tools
(`--strict-mcp-config`, no built-in tools), each run spending at most `--budget-usd` (5) and
taking at most `--timeout-minutes` (30). `--model` picks its model. `--grid npx` starts the
published Grid (`npx -y grid-aec mcp`) in place of this checkout's build. Another agent is named
with `--agent <file.json>`:

```json
{ "command": "my-agent", "args": ["--mcp", "{mcp_config}", "--cwd", "{project}"], "answer": "text" }
```

Its arguments may hold `{mcp_config}` (the tool server's settings, as Claude Code reads them),
`{project}` (the folder it works in), `{prompt_file}` and `{budget_usd}`; the prompt is also sent
on its standard input. `answer` says how its standard output is read: `claude-json` (the JSON
of Claude Code with `--output-format json`) or `text` (the answer as it is).

The command refuses to call the agent when `CI` is set.

A round is kept in `--out` (`.design-evals/<round>` when left out, which git ignores):

```
<round>/
  round.json                  every run: the agent's outcome and Grid's score
  review.html                 the review page
  <brief>/run-<n>/
    prompt.txt                what the agent was told
    agent.json                exit code, time, the cost and turns it reported, its answer
    agent.out.txt             what it printed (agent.err.txt, when it printed errors)
    answer.txt                its last answer to the person
    project/                  its project folder, as it left it
    plan.json                 the plan it wrote
    agent.brief.json          the brief it wrote
    pictures/                 Grid's pictures: each floor in the simple look, the four facades, the 3D model
    figures/                  Grid's reports: check.json (grid check --full) and areas.json (grid areas)
    score.json                Grid's score of the plan against the set's brief
```

## Grid's score

`scoreDesign` in `../src/design.ts` reads a stored plan as Grid reads a file and gives, against
the set's brief, with no model:

- **The brief**: each line of `grid brief` met, missed or open, and the missed ones by level
  (must, should, avoid).
- **Issues**: what `grid check` finds for the brief's country: the problems to act on, every
  line by kind, and the codes of the lines that are not "not checked".
- **Rooms not measured**: rooms Grid could not draw, which are in no figure.
- **Areas against the brief**: the net, gross internal and gross external areas; the rooms'
  areas the brief asks for, added up; and the footprint asked for against the ground floor's
  gross area by the same measure (inside or outside the walls).
- **The report**, when the agent gave one: whether Grid's label, "General guidance, not your
  local rules", is its first line, and the words in it that read as approval (`approvalWords`),
  the same two points Grid holds its own reports to.

The same plan always gets the same score, so a change to Grid can be measured on a kept round
with `--score`. The tests (`../__tests__/design.test.ts`) hold the score to fixed figures on the
plans in `samples/`: a plan that meets its brief, a weaker one for the same brief that misses a
must, a should and an avoid, and a cottage that meets every line of its brief.

## The review

The review page is a grid of cards, one a run, as every review here is laid out: Grid's pictures,
Grid's figures, the lines of the brief missed, the person's words and the agent's report, then
Accept and Reject, the six scores from 1 to 5 and the first thing to fix. A counter says how many
runs are finished, accepted and rejected, and the filters show the runs not finished, accepted or
rejected, or one brief's. Nothing is marked before the reviewer marks it, so the decision is
theirs and not Grid's score read back. What is marked is kept in the browser, so the page can be
closed and opened again; "Copy my scores" gives every finished run as `scores.template.json`
holds them, for `parseReviewScores` to read, and "Download my scores" saves the same as
`scores-<round>.json`.

`npm run design-evals -- --scores scores-<round>.json` checks that file and calls nothing: its
version, the six criteria and each score against the rubric, the round its name gives against
the round inside it, and, when the round is kept (`.design-evals/<round>`, or `--out`), every
brief and run it scores against that round. It refuses the file naming each fault, and otherwise
prints the mean of each criterion and how many of the plans scored were accepted.
