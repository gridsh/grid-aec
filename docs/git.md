# Git: a plan's history

Read this when a Grid project is kept in git, or when someone asks for a version, an option, a review, an issue or who changed a wall: what each of those is in git, and what a commit holds.

- [The words](#the-words)
- [What a commit holds](#what-a-commit-holds)
- [Grid's own history, between commits](#grids-own-history-between-commits)
- [The diff and merge drivers](#the-diff-and-merge-drivers)
- [Versions by name](#versions-by-name)

Git is the plan's history. People never type git: the agent does, and says what it did in the
architect's words. A commit is small and readable because it holds the source, the plan file and
the brief, and never a file Grid makes from them.

## The words

| The architect says | In git | What the agent runs |
|---|---|---|
| a version | a commit | `git add -A && git commit -m "Kitchen moved east, door D3 widened"` |
| a design option | a branch | `git switch -c option-b` |
| combining two options | a merge | `git merge option-b` |
| a proposal for the client to review | a pull request | `gh pr create`, its description the change in words (`grid diff --since git`) |
| an issue sent out (planning, tender, construction) | a tag | `git tag -a planning-1 -m "Issued for planning"` |
| who changed this wall, and why | blame | `git log -p plan.json` or `git blame plan.json`, read as rooms text with the drivers on |
| undoing a change | a revert | `git revert <commit>` for a committed change; `grid_undo` for one not committed yet |

A commit's message says what changed in the building, as `grid diff` says it. A marker stays
Grid's own and becomes a tag only when the person asks for one.

## What a commit holds

| In the commit | Left out by `.gitignore` |
|---|---|
| the plan file (`plan.json`, or `*.json` of a plan) | `exports/`: every export and sheet, made again from the plan |
| the brief beside it (`plan.brief.json`) | `*.history.jsonl`, `*.checkpoints/`, `*.markers.json`: Grid's own history, kept in the git folder in git |
| `grid.json`, `.gitignore`, `.gitattributes` | `*.preview.json`: what the preview shows now |
| what the person decided and wrote: sizes, review notes, notes marked seen, occupancy, sheet words, firm standards | |

`grid init` writes the `.gitignore` lines and `.gitattributes` ([commands.md](commands.md#starting-a-project-grid-init)).
A project made before these lines adds them with `grid init --git`. Files of Grid's own history
committed before can be taken out of the repository, and kept on the disk, with
`git rm -r --cached plan.history.jsonl plan.checkpoints plan.markers.json`.

## Grid's own history, between commits

Every change Grid makes keeps the plan it replaced, so `grid_undo` takes it back and `grid_diff`
names the plan before the first or the last change. In a project inside a git repository these
files are kept in the repository's git folder, at the plan's place in the work tree:

| Plan | Kept under |
|---|---|
| `plan.json` | `.git/grid/plan.history.jsonl`, `.git/grid/plan.checkpoints/`, `.git/grid/plan.markers.json` |
| `jobs/flat/plan.json`, the repository's top two folders up | `.git/grid/jobs/flat/plan.history.jsonl` and the rest |

Git never commits its own folder, so a commit leaves them as they were: undo goes on past the last
commit, and the start marker is still there to compare with. A clone has the commits and none of
this, and reads its versions from the commits. Outside git the files are kept beside the plan, and
a project that kept them there before it was in git still reads them; the next change carries the
log over. `.git/grid/` is the one folder outside the project folder Grid reads and writes, and it
follows no link inside it.

## The diff and merge drivers

`.gitattributes` names Grid's drivers for every plan file:

```
*.plan.json diff=grid merge=grid
plan.json diff=grid merge=grid
```

Until they are turned on git diffs and merges a plan as text. `grid init --git` turns them on in
the repository's own config; or the agent runs:

```bash
git config diff.grid.command "grid diff --git"
git config diff.grid.textconv "grid diff --textconv"
git config merge.grid.name "Grid plan, merged by its parts"
git config merge.grid.driver "grid merge-plan %O %A %B %P"
```

`grid init` never changes a git setting unless asked: `--git` is the asking. It writes into the
repository's config only when that config is inside the project folder; otherwise it says so and
the agent runs the lines above in the repository.

## Versions by name

`grid diff --since`, `--to` and `grid_restore` take a version by name ([commands.md](commands.md#the-change-log-and-the-versions-it-keeps-cmd-44)):

- `git`, `git~1` or a commit's first 7 hex digits: the plan as committed;
- `first` and `last`: the plan before the first and the last change in Grid's log, named as the
  commit that holds it where one does, so `last` after a commit and one more change is
  `the plan as committed in 3f9a0c1 (last)`; with no log, the oldest commit that holds the plan and
  the latest committed version that differs from the plan now;
- a date: the plan then by the log, else as committed then;
- a revision of 12 hex digits: the plan with that text, from a checkpoint, a marker or a commit.

Grid reads git's own files and runs no program to read them: a `.git` in the project folder itself,
a SHA-1 repository, the latest 200 commits on the first-parent line of `HEAD`.
