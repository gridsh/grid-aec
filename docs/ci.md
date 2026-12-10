# grid ci: the set checked against itself

Read this when you want one check of a whole project before a commit, a handover or the next
change, or need to know what a line of `grid ci`, `grid_ci` or `ciPlan` means.

- [What it checks](#what-it-checks)
- [The answer](#the-answer)
- [On the command line](#on-the-command-line)
- [The git hook](#the-git-hook)
- [After every change](#after-every-change)
- [From code](#from-code)
- [A room's stated area](#a-rooms-stated-area)
- [The firm's sheet list](#the-firms-sheet-list)

`grid ci` reads the plan, the brief beside it (`<plan>.brief.json`) and the firm's sheet list in
`firm-standards.json` beside it, and fails when they contradict each other: two parts of the set
that cannot both be right. A design choice the set leaves open only warns, and a warning never
fails. It checks no building code and says nothing of one: that is `grid check`'s, labelled
"General guidance, not your local rules".

## What it checks

| Check | Fails | Warns |
|---|---|---|
| Rooms closed | `room/unclosed`, `room/out-of-order`, `room/inside-out`, `room/hole-outside`, `room/holes-overlap`, `room/not-enclosed`, `room/empty`: a room whose walls do not close round it | |
| Areas add up | `set/area-mismatch`: a room states an area its walls do not enclose, within 0.005 m² (`setArea`); `room/space-mismatch`: a room's outline takes in more floor than its walls enclose; `set/total-mismatch`: a floor's net area is not the sum of its rooms', or the plan's not the sum of its floors' | |
| Schedules match the tags | `type/unknown`: a door, window or wall names a type the plan's types do not hold; `set/tag-mismatch`: an opening is tagged (its fact `mark`) with a tag another holds, so the schedule lists it under another; `set/count-mismatch`: the plan holds doors or windows the schedule counts in no row | `set/type-unused`: a type in the plan's types no part names |
| Quantities match the walls | `set/takeoff-mismatch`: the take-off's metres of a kind of wall are not the plan's, within 0.005 m (`setLength`), with the walls it leaves out named | |
| Openings fit their walls | `opening/out-of-wall`: a door or window runs past its wall's end; `opening/crosses-wall`, `wall/ends-in-opening`: it runs into a wall that meets its wall | |
| Items clear of the walls | `item/into-wall`: a fixture drawn into a wall's body | |
| Rooms of the brief in the plan | `brief/room-missing`: a room the brief must have is not drawn, or fewer than it asks for | `brief/room-missing` for a room it should have; `brief/not-read`: the brief beside the plan cannot be read |
| The sheets the firm lists | `set/sheet-missing`: a family the list names that the set cannot hold | `set/sheets-not-read`: the list cannot be read |

The totals are Grid's own sums: a `set/total-mismatch` is Grid's fault, and its line says to
report the plan with `grid_report_problem`.

## The answer

One line per finding, the ones that fail first, each with what it is about, what was found and
the figure that would fit, then the last line:

```
fail set/area-mismatch Room "Bed 1": 11.56 m², stated 12.00 m²; 11.56 m² fits
fail opening/crosses-wall Window "w3": 2.40 m wide, on a stretch of wall "s" 2.28 m long between the walls that meet it; 2.28 m fits
fail item/into-wall Item "run": into wall "s2" by 0.03 m; move 0.03 m
fail brief/room-missing The brief: "Study": asked for 1, drawn 0; "Study" drawn, 1 in all
warn set/type-unused Door type "D5": named by no door; name it on a door, or take it out
ci: fail (4)
```

The last line is `ci: pass` when nothing fails, or `ci: fail (n)` with how many findings fail.
Lengths and areas are in the plan's display (how its person reads lengths), else metres. A door
or window that is wider than the clear stretch it stands on is told the stretch's length; one
that fits the stretch but stands off it is told the offsets that keep it on it ("an offset from
1.08 m to 2.43 m fits").

`grid_ci`'s data holds the same: `pass`, `fails`, `warns`, `checks` (the checks that ran) and
`findings`, each with its `code`, `severity` (`fail` or `warn`), `where` (the ids of the parts),
`about`, `found`, `fits`, `fix` and its `line`.

## On the command line

```
grid ci [<plan.json>] [--json] [--fail-on warn] [--project <folder>]
grid ci <file>... --plans-only
grid ci --install-hook
```

`grid ci` prints `grid_ci`'s answer and exits 3 when a finding fails, 0 when none does: no
`--fail-on` is needed. `--fail-on warn` exits 3 on a warning too. `--json` prints exactly the
tool's structured answer. The plan is the one file named, or the project's `plan.json`.

`--plans-only` takes any number of files, checks each that holds a plan and passes over the rest
(a `package.json`, a brief), as the git hook runs it: each plan's lines under its name, and one
last line for them all. With no plan among them it passes.

## The git hook

`grid ci --install-hook` writes `.git/hooks/pre-commit` in the project folder, which must be the
folder at the top of the repository. The hook runs `grid ci --plans-only` on the JSON files
staged for the commit, and stops the commit when one fails:

```
git -c core.quotePath=false diff --cached --name-only --diff-filter=ACMR -z -- '*.json' | xargs -0 <grid> ci --plans-only --
```

`<grid>` is the Grid that wrote it: Node and Grid's own file when run from them, else `grid` as
found on the path. Run `--install-hook` again after moving or updating Grid; Grid writes over a
hook it wrote, which it knows by the line `# grid ci --install-hook` in it.

A pre-commit hook the repository already has is never written over: Grid refuses and gives the
one line to add to it. A `.git` that is a file (a linked worktree or a submodule) keeps its hooks
where Grid does not write, and is refused the same way. With a `core.hooksPath` of your own, git
runs the hooks there and not in `.git/hooks`: add the line to the pre-commit hook there. The hook
checks the files as they stand in the folder, which are the staged ones unless a file was changed
again after `git add`, and only the plans: a commit of a brief or of `firm-standards.json` alone
runs no check.

## After every change

When a change made through the tool server makes the set contradict itself where it did not
before, its answer ends, after the plan's revision line, with what `grid_ci` found new (at most
three lines, the rest counted) and the last line `ci: fail (n)`:

```
"plan.json" is at revision 3f9c2a1b7d40. A change given based_on=3f9c2a1b7d40 is refused if the plan changes first.
This change made the set contradict itself, as grid_ci checks it:
fail set/area-mismatch Room "Bedroom": 18.67 m², stated 20.00 m²; 18.67 m² fits
ci: fail (1)
```

A change that leaves the set as consistent as it was adds nothing, and the change is made either
way: the line tells, it never refuses.

## From code

`ciPlan(plan, { brief, project: { firmStandards } })` gives the same answer in memory: the plan as
an object or JSON text, the brief as `plan.brief.json` holds it and the firm's standards as
`firm-standards.json` holds them, each optional. It reads no file. See
[using Grid from code](from-code.md).

## A room's stated area

A room states its area as its fact `area stated` (`grid_set_facts` with
`set: {"area stated": 12}`). A number is in the plan's area unit; text
may give its unit after the figure: `12 m²`, `129 sq ft`. A plan file that holds `area` in a
room's facts is read the same way. Grid's own `area` is the one it measures, inside the walls.

## The firm's sheet list

The firm's `firm-standards.json` may keep its construction set under `sheets`, and in it `list`:
the families the set prints, in the firm's order (the [construction set](construction-set.md)
reads the same list; [the firm's standards](firm-standards.md) says how to write it):

```json
{
  "version": "1",
  "sheets": { "list": ["cover", "plans", "elevations", "sections", "schedules"] }
}
```

`grid sheet` prints the families on the list it draws and leaves the others out without a word;
`grid ci` says so. A family on the list fails, `set/sheet-missing`, when Grid draws no sheet of it
from a plan (it draws the cover, plans, elevations, sections and schedules), or when the
plan holds nothing it shows: walls or rooms for the plans, an outside wall for the elevations, a
wall for the sections, rooms, doors or windows for the schedules. A list Grid refuses (a family
it does not know, one named twice) warns, `set/sheets-not-read`, with why, and the set is held to
no list. With no `list`, no `sheets` or no file, the set prints every family Grid draws and is
held to no list.
