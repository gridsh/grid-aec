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
- [The building inside its set-backs](#the-building-inside-its-set-backs)
- [Dimension chains close](#dimension-chains-close)
- [Wall junctions closed](#wall-junctions-closed)
- [Every room reached from an entrance](#every-room-reached-from-an-entrance)
- [Accepted design choices](#accepted-design-choices)

`grid ci` reads the plan, the brief beside it (`<plan>.brief.json`) and the firm's sheet list in
`firm-standards.json` beside it, and fails when they contradict each other: two parts of the set
that cannot both be right. A design choice the set leaves open only warns, and a warning never
fails. A building nearer its plot's edge than the set-back asked, or a room no entrance reaches,
fails too, unless the plan lists it as a choice kept on purpose
([accepted design choices](#accepted-design-choices)). It checks no building code and says
nothing of one: that is `grid check`'s, labelled "General guidance, not your local rules".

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
| The building inside its set-backs | `plan/setback-short`: nearer an edge of the plot than the set-back asked from it; `plan/over-boundary`: past the edge. Unless accepted | |
| Dimension chains close | `dimension/chain-not-closed`: a chain of a floor plan, an elevation or a section whose parts do not add up to the overall size it is drawn against, or a plan's overall size that is not the building's extent, within 0.005 m (`setLength`); or whose printed figures do not add up to the printed overall | `dimension/chains-not-checked`: a plan of more than 600 walls (`chainDrawingsWallsMost`), whose elevations' and sections' chains are not added up |
| Wall junctions closed | `wall/short`: a wall that stops short of its corner; `wall/gap`: two pieces of one straight side with a gap between; `wall/overrun`: a wall that runs on past its corner | |
| Every room reached from an entrance | `room/no-route-out` (`room/no-route-to-door-out` where the way out is not drawn): a room no route reaches from a way out; `room/no-door`: a room with no way in; `floor/no-exit`: a ground floor with no door to the outside; `floor/no-stair`: a floor above it nothing joins to it. Unless accepted | |

The totals are Grid's own sums, and the chains Grid's own drawing: a `set/total-mismatch` or a
`dimension/chain-not-closed` is Grid's fault, and its line says to report the plan with
`grid_report_problem`.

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
`findings`, each with its `code`, `severity` (`fail`, `warn`, or `accepted` for a design choice
the plan accepts), `where` (the ids of the parts), `about`, `found`, `fits`, `fix` and its `line`.
An accepted finding is listed last and counts in neither `fails` nor `warns`.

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
`firm-standards.json` holds them, each optional. It reads no file. Its answer holds `pass`,
`fails`, `warns`, `accepted` (how many findings the plan accepts as design choices), `findings`,
`checks` and `text`. See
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

## The building inside its set-backs

Where the plan states its plot (`site.boundary`) and the set-backs asked from its edges
(`site.setbacks`), a building nearer an edge than its set-back fails, `plan/setback-short`, and
one that reaches past an edge fails, `plan/over-boundary`. The line gives the distance found, the
distance needed and how far to move, the way away from the edge:

```
fail plan/setback-short The building: 2.96 m from the north boundary, 3.00 m needed; move 0.04 m south
fail plan/over-boundary The building: 0.30 m past the north boundary, 3.00 m needed inside it; move 3.30 m south
```

The distance is from the building's outside face; the set-back is the person's own figure, never
a code's. The way an edge faces is read with north as the plan states it, else as the top of the
drawing. Its `where` is the edge, by its number and by its way: `edge:3`, `edge:north`. It runs
after every change too: a change that moves the building into its set-back ends with this line.

## Dimension chains close

Every chain of figures the drawings make adds up to the overall size it is drawn against, within
0.005 m (`setLength`):

- on each floor's plan, each side's openings chain, walls chain and set-back walls chain, against
  the overall size of its line; and the overall size along the plan's main directions, against
  the building's extent on that floor, from the outer faces of its walls and the outlines of its
  rooms;
- on each elevation, the openings and levels chains up its side, against its height, and the
  openings chain along it, against its width;
- on each section of the set, the detail chain, against the levels chain.

A chain that does not close fails, `dimension/chain-not-closed`, with both numbers:

```
fail dimension/chain-not-closed The walls chain below the plan of Floor "Ground": parts 10.89 m, overall 11.85 m; parts adding up to 11.85 m
```

A chain that closes is then added up as the drawing prints it: its printed parts against its
printed overall. A drawing prints the chains of a line and their overall with the fewest decimals
at which every chain adds up (two 3.275 m parts print 3.275, 3.275 and 6.550, not 3.28, 3.28 and
6.55), and leads a figure with no room between its ticks out beside the chain, so every part has
its figure. A chain whose printed figures still do not add up, which only a length in feet and
inches finer than a thirty-second of an inch can make, fails the same way, its printed sum first:

```
fail dimension/chain-not-closed The openings chain below the plan of Floor "Ground": printed parts adding up to 0'-0", printed overall 0'-1"; parts adding up to 0'-1"
```

A plan of more than 600 walls (`chainDrawingsWallsMost`) has its floor plans' chains added up, and
a warning, `dimension/chains-not-checked`, says its elevations' and sections' were not: drawing
every one takes seconds at that size, and `grid ci` runs again after every change. A section's
walls chain measures the floor it cuts most walls of, which may be shorter than the building, and
is drawn against no overall size of its own.

## Wall junctions closed

The walls meet where the rooms say they meet. A wall that stops short of its corner
(`wall/short`), two pieces of one straight side with a gap between their ends (`wall/gap`), and a
wall that runs on past its corner into nothing (`wall/overrun`) each fail, with the gap as a
person sees it, from the wall's end to the other wall's face, and the end to move:

```
fail wall/short Wall "e": stops 0.05 m short of wall "n", at its corner in Room "Bed 1"; move its end from (3.60, 3.45) to (3.60, 3.60)
fail wall/gap Wall "s1": leaves 0.05 m to wall "s2", on one straight side of Room "Bed 1"; move its end from (1.50, 0.00) to (1.55, 0.00)
```

`grid check` warns of each and measures the room as if the walls met; `grid tidy` makes the move.

## Every room reached from an entrance

Every room is reached from an entrance, as `grid check` follows the routes: through doors,
doorless openings and open sides, up and down stairs. A room no route reaches fails, naming the
nearest room it could open to: a reached room it shares a wall with, a hall or landing first,
then the one it shares the longest wall with; through the rooms beside it when it shares a wall
with none; else a door to the outside:

```
fail room/no-route-out Room "Bed 1": no route from an entrance: its ways through lead only to Room "Cupboard"; a door to Room "Hall"
fail room/no-route-out Room "Cupboard": no route from an entrance: its ways through lead only to Room "Bed 1"; a door from Room "Bed 1" to Room "Hall"
```

A room with no way in at all is `room/no-door`; a ground floor with no door to the outside is
`floor/no-exit`, naming the room to put one in; a floor above it that no stair or lift joins to it
is `floor/no-stair`.

## Accepted design choices

A plan may keep a design finding on purpose: list it in the plan's `accepted`, with its code,
where it is and why ([the plan file](plan-file.md#accepted-design-choices), C48):

```json
"accepted": [
  { "code": "plan/setback-short", "where": "edge:north", "reason": "The neighbour agreed to 2.96 m" }
]
```

`grid ci` then reports it as accepted, with the reason, last, and it fails nothing:

```
accepted plan/setback-short The building: 2.96 m from the north boundary, 3.00 m needed; move 0.04 m south; kept as the plan accepts it: "The neighbour agreed to 2.96 m"
ci: pass
```

Only design findings can be accepted: `plan/setback-short`, `plan/over-boundary`,
`room/no-route-out`, `room/no-route-to-door-out`, `room/no-door`, `floor/no-exit` and
`floor/no-stair`. A contradiction (a chain that does not add up, an open junction, a door or
window past its wall or wider than its stretch) is no choice: listed, it still fails, and its line
ends "listed in accepted, but a contradiction is no design choice and cannot be accepted". An
entry matches a finding by its code and by one of the ids in the finding's `where`; an edge may
be given by its number or its way, in any capitals.
