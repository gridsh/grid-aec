# Git: a plan's history

Read this when a Grid project is kept in git, or when someone asks for a version, an option, a review, an issue or who changed a wall: what each of those is in git, and what a commit holds.

- [The words](#the-words)
- [What a commit holds](#what-a-commit-holds)
- [Grid's own history, between commits](#grids-own-history-between-commits)
- [The diff and merge drivers](#the-diff-and-merge-drivers)
- [Versions by name](#versions-by-name)
- [Issuing the set](#issuing-the-set)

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
| an issue sent out (planning, tender, construction) | a tag | `grid issue planning-1 --message "Issued for planning"`, which tags the commit and writes the set ([below](#issuing-the-set)) |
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

### What `git diff` says of a plan (CMD-151)

`git diff`, and `git show` and `git log -p` with `--ext-diff`, run `grid diff --git` for each plan
file that changed. It prints the file's path and how many changes, then one line per change, the
same lines as `grid diff`'s changes, in the plan's display units (`display ft-in` writes feet and
inches and square feet), and nothing else: no issues, no verdict. A room in a plan written rooms
first names the walls on its outline that moved across their line:

```text
plan.json: 2 changes to the building
  "Kitchen" 11.40 m² → 12.08 m² (3.80 × 3.00 m → 3.80 × 3.18 m), because wall "ext-north" moved 0.18 m
  Door "D3" width 0.80 → 0.90 m, in "Kitchen" and "Living room"
```

A plan whose building is the same lists the fields that changed (a fact, a name); a plan added or
deleted lists each room, wall and opening it adds or takes away; a file renamed is named by both
paths. A file that is not a plan Grid reads (not JSON, or JSON that is no plan) is diffed as plain
text, line by line, as git would, and never stops git with an error.

`git log -p`, `git show` and `git blame` diff what `grid diff --textconv` prints for each version:
the plan as rooms text, as `grid_describe` with `as` rooms writes it, without its `based on` line (its
revision is another in every version). A room made deeper is one changed line, and `git blame`
names the commit that changed each room's line. A file that is not a plan is printed as it is.

With `npx` and no `grid` installed, the commands are `npx -y grid-aec diff --git` and
`npx -y grid-aec diff --textconv`. The files git names are read where git puts them, often
outside the project folder: each through a project folder opened at its own folder, by the same
rules as every other file, and only read. Nothing is written and no program is run. A file that
can't be read is named with why, in one line, and git goes on.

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

## Issuing the set

An issue is an annotated tag on a commit that holds the plan. The sheets read the plan's tags
themselves: the oldest is revision A, the next B, and so on, each with its day, its message and
who tagged it, and the sheets that changed since the issue before carry clouds ([the construction
set](construction-set.md#revisions)). `grid issue <name>` and `grid_issue` make one in one step
(CMD-153, [commands.md](commands.md#issuing-the-set-grid-issue)):

```
git add -A && git commit -m "Bed 2 widened by 300 mm"
grid issue rev-B --message "Bed 2 widened by 300 mm"
```

It refuses, naming why, when the plan file has changes that are not committed, when `grid ci`
finds a contradiction in the set, or when the name is used already; then it tags `HEAD`, and writes
the construction set into `exports/`, so the set drawn is the plan committed and tagged.

This is the one place Grid runs `git`, and it runs only `git tag`, in the project folder: no
commit is made, nothing is pushed, no network is touched, and a tag is never moved or replaced.
Git's own settings apply to the tag, such as who tags and whether tags are signed. Everything else
Grid knows of the repository it reads itself, as above, so the tag is read back the same way
whoever made it: a tag made by hand with `git tag -a` is an issue as much as one made by
`grid issue`.
