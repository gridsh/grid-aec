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
- [Glass meeting a solid wall](#glass-meeting-a-solid-wall)
- [Doors and edges above the ground](#doors-and-edges-above-the-ground)
- [Under the roof's edge](#under-the-roofs-edge)
- [Rooms that can be used](#rooms-that-can-be-used)
- [Accepted design choices](#accepted-design-choices)
- [Which set is checked](#which-set-is-checked)
- [The sheets](#the-sheets)
- [The same bytes](#the-same-bytes)
- [A lock: everything else kept as it was](#a-lock-everything-else-kept-as-it-was)
- [Composed sets](#composed-sets)
- [After a change](#after-a-change)

`grid ci` reads the plan, the brief beside it (`<plan>.brief.json`) and the firm's sheet list and
figures in `firm-standards.json` beside it, and fails when they contradict each other: two parts of the set
that cannot both be right. A design choice the set leaves open only warns, and a warning never
fails. A building nearer its plot's edge than the set-back asked, a room no entrance reaches, a
door above the ground with no way down drawn in front of it, or a door whose way out passes under
the roof's edge too low fails too, unless the plan lists it as a choice kept on purpose
([accepted design choices](#accepted-design-choices)). It checks the set that ships, and the
answer's first line says which: with no composed set named it builds Grid's own construction set in
memory and holds its sheets to the plan ([the sheets](#the-sheets)); with a set you composed
yourself and made with `grid compose`, named with `--composed` or in the plan's sheet file, it holds
that set's pages to the plan instead ([composed sets](#composed-sets)). With `--repeat` it builds the
plan's files twice to see that they are the same ([the same bytes](#the-same-bytes)). With
`--lock` it also holds every part outside the parts named to its place and size since an earlier
version ([a lock](#a-lock-everything-else-kept-as-it-was)). With `--since-set`, or `--since` for
Grid's own set, it compares the set with the same set before a change
([after a change](#after-a-change)). It checks no building code and says
nothing of one.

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
| Dimension chains close | `dimension/chain-not-closed`: a chain of a floor plan, an elevation or a section whose parts do not add up to the overall size it is drawn against, or a plan's overall size that is not the building's extent, within 0.005 m (`setLength`); or whose printed figures do not add up to the printed overall; `dimension/wall-unmeasured`: a plan's walls chain with a part that runs across a solid wall's face with no mark there, so a room's figure takes in part of the wall | `dimension/chains-not-checked`: a plan of more than 600 walls (`chainDrawingsWallsMost`), whose elevations' and sections' chains are not added up |
| Wall junctions closed | `wall/short`: a wall that stops short of its corner; `wall/gap`: two pieces of one straight side with a gap between; `wall/overrun`: a wall that runs on past its corner | |
| Every room reached from an entrance | `room/no-route-out` (`room/no-route-to-door-out` where the way out is not drawn): a room no route reaches from a way out; `room/no-door`: a room with no way in; `floor/no-exit`: a ground floor with no door to the outside; `floor/no-stair`: a floor above it nothing joins to it. Unless accepted | |
| Glass meets solid walls at a face or a post | | `wall/glass-joint`: a glazed wall that meets a solid wall on a mitre, or that runs into or through a solid wall's thickness (or a solid wall into the glass's), more than 0.001 m (`glassJoint`) |
| Doors and edges above the ground reach it or are guarded | `opening/door-no-steps`: a door to the outside whose floor stands more than a step (0.18 m, `outsideStepMost`) and at most 2 m above the ground outside it, with no steps, ramp, deck or landing drawn in front of it. Unless accepted | `floor/edge-unguarded`: an edge open to a drop of more than 0.60 m (`edgeDropGuarded`) with no wall, railing or glass along it; `item/deck-no-way-down`: a deck more than a step up, walled or guarded on every side, with no way down but through the building |
| Doors and windows clear of the roof's edge | `opening/eave-low`: the roof's edge or soffit over the walk out of a door to the outside lower than the door's head or than 2.00 m (`walkHeadroom`) over its threshold, whichever is higher. Unless accepted | `opening/head-at-roof`: an opening's head less than 0.15 m (`headClearance`) under the roof's underside at a face of its wall; `opening/eave-over-window`: a window's head above the roof's edge in front of it |
| Rooms that can be used | | `use/passage-narrow`: in a room that holds fixtures, the way past them from a doorway to another, or to the room's widest point, narrower than 0.90 m (`usePassageWidth`) or the firm's `corridor_width`; `use/fixture-boxed`: a face a fixture is used from (a bed's foot and sides, a wardrobe's front, a table's or a WC's front and sides) with less clear floor than 0.60 m (`useClearSpace`) or the firm's `fixture_clearance`; `room/fixtures-missing`: on a furnished plan, a kitchen with no sink or hob, a bathroom with no WC, basin, or shower or bath, a bedroom with no bed. Unless accepted |
| The construction set made | | `sheet/not-built`: the set cannot be made here, so its sheets are not checked |
| The sheets' tags in their schedules | `sheet/tag-unscheduled`: a door's, window's or wall's tag drawn on a sheet that no row of its schedule or take-off holds; `sheet/tag-undrawn`: one the schedule lists for a floor the set draws, on no sheet | |
| One unit on each sheet | `sheet/unit-mixed`: a figure on a sheet in a unit that is not the plan's display unit, or, on a types or details sheet that states millimetres, not millimetres | |
| No software trace on a sheet | `sheet/software-trace`: a sheet prints an id of the plan, Grid's name, a tool's name or the label of Grid's answers | |
| The sheets' tags one meaning each | `sheet/tag-reused`: one tag printed for two parts (two walls, a wall and a door) across the set's sheets | `sheet/tag-stem-clash`: a wall tag that begins with a door's, window's, opening's or type's mark letters (`W01a` beside window `W1`) |
| A composed set's own words against the plan (`--composed`) | `pages/figure-differs`: a line names a key figure (`grid_figures`) and writes another; `pages/opening-differs`: a line gives a door's or window's mark a size or sill the schedule does not; `pages/unit-mixed`, `pages/software-trace`: as the sheet rules, on your pages; `pages/tag-reused`: as the sheet rule, on the parts and your own texts in them ([composed sets](#composed-sets)) | `pages/tag-stem-clash`: a wall tag on a page in the letters of a mark the set's tables hold |
| The sheets' text clear of the drawing and large enough to read | | `sheet/text-over-line`: a text over a line, a filled shape or another text; `sheet/text-small`: a text printed less than 2.0 mm high |
| The sheets' text whole, inside its drawing's frame and on the sheet | | `sheet/text-clipped`: a text cut short by its drawing's frame or the paper's edge |
| Every total of the sheets' tables counting the rows it closes | | `sheet/rows-miscounted`: a schedule's or the take-off's total that does not count its rows |
| The drawing sheets full, on no larger a paper than their drawings need | | `sheet/sparse`: a drawing sheet whose drawings cover less than 0.35 of its drawing area (`sheetSparseShare`); `sheet/paper-large`: the set on a paper larger than one, no smaller than the template's, that holds every drawing at the scale it is printed at with 5 mm to spare round each (`sheetPaperRoom`) |
| Drawings agree with the plan and each other ([drawings agree](#drawings-agree)) | `drawing/level-differs`, `drawing/roof-differs`, `drawing/opening-differs`, `drawing/mirrored`, `drawing/stair-differs`, `drawing/post-missing`: an elevation, section, structure plan or roof plan of Grid's set, or of a composed set, whose levels, roof, doors and windows, order, stair or columns are not the plan's, within 0.005 m (`setLength`) | `drawing/not-compared`: a plan of more than 600 walls (`chainDrawingsWallsMost`), whose drawings are not compared |
| The same plan builds the same bytes (`--repeat`) | `sheet/bytes-differ`: two builds of the set's PDF or the SVG differ | |
| Everything outside the parts named kept its place and size (`--lock`) | `lock/moved`, `lock/resized`, `lock/removed`, `lock/added`: a wall, opening, room, fixture, column or floor outside the parts named that moved, changed size, went or came since the version `--since` names | |

The totals are Grid's own sums, and the chains Grid's own drawing: a `set/total-mismatch`, a
`dimension/chain-not-closed` or a `dimension/wall-unmeasured` is Grid's fault, and its line says to report the plan with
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
Every finding that fails has its line. A code that warns more than three times gives its first
three lines and one counting the rest (`… and 21 more sheet/text-over-line`); the findings of
`--json` and of `grid_ci`'s data hold every one.
Lengths and areas are in the plan's display (how its person reads lengths), else metres. A door
or window that is wider than the clear stretch it stands on is told the stretch's length; one
that fits the stretch but stands off it is told the offsets that keep it on it ("an offset from
1.08 m to 2.43 m fits").

`grid_ci`'s data holds the same: `pass`, `fails`, `warns`, `accepted` (the count of accepted findings), `checks` (the checks that ran) and
`findings`, each with its `code`, `severity` (`fail`, `warn`, or `accepted` for a design choice
the plan accepts), `where` (the ids of the parts), `about`, `found`, `fits`, `fix` and its `line`.
An accepted finding is listed last and counts in neither `fails` nor `warns`.

## On the command line

```
grid ci [<plan.json>] [--composed <set.pdf>] [--sheets own|both] [--lock <ids> [--since <version>]] [--repeat] [--json] [--fail-on warn] [--project <folder>]
grid ci <file>... --plans-only [--lock <ids> [--since <version>]]
grid ci --install-hook
```

`grid ci` prints `grid_ci`'s answer and exits 3 when a finding fails, 0 when none does: no
`--fail-on` is needed. `--fail-on warn` exits 3 on a warning too. `--json` prints exactly the
tool's structured answer. The plan is the one file named, or the project's `plan.json`.
`--repeat` also builds the plan's files twice and compares them ([the same bytes](#the-same-bytes));
it takes one plan, not `--plans-only`. `--composed` and `--sheets` say which set is checked
([which set](#which-set-is-checked)).

`--plans-only` takes any number of files, checks each that holds a plan and passes over the rest
(a `package.json`, a brief), as the git hook runs it: each plan's lines under its name, and one
last line for them all. With no plan among them it passes.

`--lock <ids>` holds every part outside the parts named to its place and size since the version
`--since` names ([a lock](#a-lock-everything-else-kept-as-it-was)); with `--plans-only` each plan
is held to it. `--since` without `--lock` is refused.

## The git hook

`grid ci --install-hook` writes `.git/hooks/pre-commit` in the project folder, which must be the
folder at the top of the repository. The hook runs `grid ci --plans-only` on the JSON files
staged for the commit, and stops the commit when one fails:

```
git -c core.quotePath=false diff --cached --name-only --diff-filter=ACMR -z -- '*.json' | xargs -0 <grid> ci --plans-only ${GRID_LOCK:+--lock "$GRID_LOCK" --since git} --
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

With the environment variable `GRID_LOCK` set to the ids meant to change, the hook passes them as
`--lock`, with `--since git`, so one commit can say what it was to touch and stop when anything
else moved, changed size, went or came since the last commit
([a lock](#a-lock-everything-else-kept-as-it-was)):

```
GRID_LOCK=kitchen,dining git commit -m "Kitchen and dining room swapped"
```

Grid reads no commit message for it. Each plan staged is held to the lock, so a commit of several
plans needs ids each of them has; a plan with no version in the last commit (the first commit, a
new plan) has nothing to be held to, and the commit stops: commit it without `GRID_LOCK`. Hooks
installed before `GRID_LOCK` was read pass it over: run `--install-hook` again.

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
way: the line tells, it never refuses. It builds no construction set: [the sheets](#the-sheets)
are checked by `grid ci` and `grid_ci`.

## From code

`ciPlan(plan, { brief, project: { firmStandards } })` gives the same answer in memory: the plan as
an object or JSON text, the brief as `plan.brief.json` holds it and the firm's standards as
`firm-standards.json` holds them, each optional. It reads no file, and builds no construction
set: [the sheets](#the-sheets) are checked by `grid ci` and `grid_ci`. Its answer holds `pass`,
`fails`, `warns`, `accepted` (how many findings the plan accepts as design choices), `findings`,
`checks` and `text`. See
[using Grid from code](from-code.md).

`lockCheck(before, after, ids)` holds `after` to `before` outside the parts named
([a lock](#a-lock-everything-else-kept-as-it-was)), each plan an object or JSON text, and reads
no file. Its answer holds `pass`, `fails`, `findings` (as `grid_ci` gives them) and `text`, the
lines and the last; an id neither plan has is refused with the code `call/arguments`.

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
from a plan (it draws the cover, plans, elevations, sections, types, details and schedules), or
when the plan holds nothing it shows: walls or rooms for the plans, an outside wall for the
elevations, a wall for the sections, a wall type a wall takes or a build-up a part names for the
types, an outside wall with a build-up meeting a slab, a roof or an opening for the details, rooms,
doors or windows for the schedules. A list Grid refuses (a family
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

Each walls chain and set-back walls chain of a floor's plan gives every solid wall that meets its
facade a mark at both faces, however thin the wall, so its thickness is a figure of its own and
the rooms either side read to its faces, as their sizes are written: a cabin 11.20 m long with
rooms of 4.40, 3.00 and 3.00 m and two 0.10 m partitions reads 0.30, 4.40, 0.10, 3.00, 0.10,
3.00 and 0.30. Only a dividing line, which has no thickness, is marked once, at its line. So a
note on the sheet that sizes are to the inside faces of the walls holds for every chain. A part
that runs across a wall's face with no mark there fails, `dimension/wall-unmeasured`, naming the
wall, the part and the room's figure that would fit:

```
fail dimension/wall-unmeasured The walls chain below the plan of Floor "Ground": a part of 4.45 m runs into wall "p1", 0.10 m thick, with no mark at its face; 4.40 m to its face, then 0.10 m for the wall
```

An openings chain measures the openings, from the corners to their edges, and is not held to
this; the elevations' and sections' chains measure heights, and a section's walls chain marks
each wall it cuts at both its faces. A drawing part's chains (`grid part`) are the openings chains
and overall sizes of these same plans.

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

`grid check` warns of each and measures the room as if the walls met; `grid_tidy` makes the move.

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

## Glass meeting a solid wall

A glazed wall (a wall whose type is `glazed`: a curtain wall, a glass partition) and a solid wall
are read as the plan draws them, with their corners joined as the floor plans, the sections and
the 3D model join them. Where the two meet on a mitre, both ends cut on the angle along one line,
or where one runs into the other's thickness or through it, `wall/glass-joint` warns: neither is a
joint that can be built as drawn. One line per joint names the glass and the solid wall by their
tags and ids, the point and the floor, and where the glass, or the solid wall, would end to meet
the other's face:

```
warn wall/glass-joint Glass wall W03 "glass": meets solid wall W02 "wall" on a mitre at (3.00, 3.00), on Floor "Ground floor"; the glass ending at (2.53, 3.00), at the face of wall W02 "wall", which ends square
warn wall/glass-joint Glass wall W01 "glass": runs 0.15 m into solid wall W02a "wall", an overlap at (0.25, 0.15), on Floor "Ground floor"; the glass ending at (0.40, 0.15), at the face of wall W02a "wall", which ends square
```

Glass that stops square against a solid wall's face, glass that ends on a solid wall's centre line
(drawn stopped at its face), a glass wall and a solid wall in line, and glass meeting glass give
nothing. Where only a glazed wall and a solid wall meet at a corner, Grid joins them square, never
on a mitre: the solid wall carries on to the outside corner and the glass stops at its inside face,
so a side written `glazed` in rooms text gives nothing here. A mitre is left only where three or
more walls meet and the glass and the solid wall are the pair closest to a straight line (the
example above). To end the glass at a post of your own, take `glazed` off the wall line and glaze
that side with a window from face to face (`window <id> in <room> <side>, centred, <w> wide,
sill 0`, and `height to roof` under a gable). With the change tools, `grid_change_type` gives the
glass wall a wall type that is not glazed and `grid_add_opening` puts the window in it. A warning
never fails `grid ci`.

## Doors and edges above the ground

A door or a doorway in an outside wall whose floor stands more than one step (0.18 m,
`outsideStepMost`) above the ground outside it fails, unless something is drawn in front of it to
reach the ground. The ground is the one the door states it opens onto (`ontoGround`), else the
ground at the door (the site's slope, the building's pad, the level the site states), else the
plan's datum, so a floor on a plinth stands that high. In front of it means within a stride
(0.63 m, `stairStepLength`) of its outside face across its width: a deck, a terrace or an outdoor
room at its floor (within a step), steps (a deck's own, the site's), a ramp, a stair. A door that
opens onto an outdoor room is reached when the room is at its floor; at another level it is
`opening/between-levels`'. A door higher than 2 m (`outsideDoorAboveGround`) is
`opening/door-out-above-ground`, as before, and not this. The line names the door, the height and
the steps that would reach the ground, as many equal risers as keep each within a step:

```
fail opening/door-no-steps Door "front": its floor 0.45 m above the ground outside it, on Floor "Ground floor", with no steps, ramp, deck or landing in front of it; steps down to the south: 3 risers of 0.15 m
```

A deck or terrace in front of the door is enough for the door; whether the deck has a way down of
its own is read on the deck. A deck (a placed deck, or a terrace on a floor on the ground) more
than a step above the ground whose every side is a wall or a railing, with no steps, ramp or stair
at any side and no door or gate but the building's, warns: it is reached only from inside. A deck
whose steps stand on any side, however far from the door, has a way down:

```
warn item/deck-no-way-down Room "Landing": 0.40 m above the ground, walled or guarded on every side, with no steps and no door but the building's, on Floor "Ground floor"; steps down from one of its sides, with a gap in its guard there
```

An edge of a floor, a gallery, a landing, a loft, a balcony, a terrace or a deck open to a drop of
more than 0.60 m (`edgeDropGuarded`), with no wall, railing or glass along it, warns. An edge is
open where a room's side is a dividing line with a void or nothing beyond it, or where a placed
deck's side stands against no wall; less every stretch a wall or a railing runs along, and the
width steps or a ramp take off it where they go down. The drop is to what lies just past the edge:
the floor under a void, the roof of a room below, else the ground. A stair's own opening is the
stair's, and is not read here. The line gives the open stretch's ends, between the faces of the
walls it runs between:

```
warn floor/edge-unguarded Room "Loft": open from (3.00, 0.10) to (3.00, 2.90), 2.80 m long, over a drop of 2.66 m, on Floor "Loft"; a railing, a wall or glass along it
```

`grid check` names all three as worth a look, each with its own sentence. The figures are Grid's
own, not a code's ([tolerances](tolerances.md)).

## Under the roof's edge

A sloped roof that runs past its walls (its `overhang`) carries its slope on over the overhang, so
its edge stands lower than the walls' tops: on a 45 degree roof, half a metre of overhang brings it
half a metre lower. The roof's heights are to its underside, and its eaves height is the underside
on the walls' centre lines; out at a wall's outside face it is lower by half the wall's thickness
times the slope, and at the roof's edge by the overhang's too. Three findings read it, on every
floor that states its roof:

- **A door under the roof's edge** (`opening/eave-low`) fails, unless accepted. The walk out of a
  door to the outside is its width and 0.05 m (`stepPastFace`) each side, from its outside face out
  to the roof's edge; where the roof does not run past the face over it there is no walk under it,
  and the head is the next finding's. The lowest the underside stands over the walk must be at
  least the door's head and at least 2.00 m (`walkHeadroom`) over its threshold, whichever is
  higher. The line names the edge's height, the most overhang on that side that would clear it
  (none when even no overhang would) and the eaves height that would, the pitch kept:

```
fail opening/eave-low Door "front": the roof's edge over its way out at 1.75 m, under the 2.10 m it needs (its head 2.10 m, 2.00 m to walk under), on Floor "Ground floor"; an overhang of at most 0.15 m on that side, or the eaves at 2.75 m
```

  That is a cabin whose walls are 0.30 m thick under a 45 degree roof with its eaves at 2.40 m and
  0.50 m of overhang: 2.40 - (0.15 + 0.50) = 1.75 m at the edge. A door in a gable end stands under
  the verge, as high there as the slope is over the door, and is not named.

- **A head close under the roof** (`opening/head-at-roof`) warns: a door's or a window's head less
  than 0.15 m (`headClearance`) under the roof's underside at either face of its wall, in a wall
  that meets the roof over it, as `opening/head-near-floor-above` reads a floor above. Little is
  left for a lintel. A head above the underside on the wall's line is `opening/above-roof` (or
  `opening/too-tall`), as before, and not this:

```
warn opening/head-at-roof Door "front": its head 2.10 m, 0.00 m under the roof's underside at a face of wall "s", on Floor "Ground floor"; its head at 1.95 m or lower, 0.15 m under the roof
```

- **A window the roof's edge crosses** (`opening/eave-over-window`) warns: a window in an outside
  wall whose head stands above the roof's edge straight out in front of it, across its width, so
  the eave's fascia crosses it on the elevation. Under a verge the underside is level out to the
  edge, so only an eave meets a window so:

```
warn opening/eave-over-window Window "w1": its head 2.10 m, above the roof's edge in front of it at 1.61 m, on Floor "Ground floor"; its head at 1.60 m or lower, or a shorter overhang on that side
```

A floor that states no roof has the flat roof Grid lays on its walls, with no overhang, and none of
the three is read on it. `grid check` names all three as worth a look, each with its own sentence.
The figures are Grid's own, not a code's ([tolerances](tolerances.md)).

## Rooms that can be used

A room that holds fixtures or furniture is held to what Grid measures of using it, the same
measures `grid_measure what=use` gives (`use/passage-width` and `use/space-by-fixture`), each set
against Grid's own indicator or the firm's own figure in `firm-standards.json`, and each line says
which. The three only warn; they say nothing of a code. The fixtures are every item that stands
on the floor (a rug and a point do not), and the columns stand in the way too.

- **A way past the fixtures** (`use/passage-narrow`): in each room that holds fixtures, the widest
  body that gets from each doorway (a door, a doorless opening or an open side) to each other, and
  from the doorway it is entered by (the first door of its way out) to its widest point, is set
  against 0.90 m (`usePassageWidth`), or the firm's `corridor_width` for that room (a standard with
  `uses` for those uses, one without for the rooms used as corridor; the largest that applies).
  The line names the two doorways, the width, where it is narrowest and what stands there. A way
  narrowed by the walls alone, or by a doorway itself, is the room's width or the door's, and not
  this; one pinch is one line, for the first pair of doorways it narrows; a doorway no way leaves
  clear of the fixtures says so:

```
warn use/passage-narrow Room "Lab hall": 0.51 m from door "de" to door "dw", at its narrowest at (2.11, 0.82) beside lab bench "b1" and column "p1", on Floor "Ground floor"; a way at least 0.90 m wide, Grid's own indicator for the way through a room: 0.39 m more
```

  That is a hall 1.40 m wide with a post 0.15 m square standing 0.42 m from one wall and a bench
  0.32 m deep against the other: a body takes the wider gap, 1.40 - 0.42 - 0.15 - 0.32 = 0.51 m.
  With the firm's `{ "measure": "corridor_width", "value": 1.2, "unit": "m", "name": "Corridors" }`
  the line ends `a way at least 1.20 m wide, the firm's corridor_width "Corridors" in
  "firm-standards.json": 0.69 m more`.

- **A fixture boxed in** (`use/fixture-boxed`): the faces a fixture is used from, as its kind says
  in Grid's kinds (`usedFrom`): a bed's foot (its front) and sides, a storage unit's front (a
  wardrobe's or a cupboard's doors), a table's front and sides where its chairs are pulled out (its
  own chairs and stools are not in the way there), a WC's front and sides. Each keeps the clear
  floor straight out from it to the nearest wall face, doorway or other fixture, the least along
  the face, of at least 0.60 m (`useClearSpace`); the front of a kind the firm gives a
  `fixture_clearance` for, the firm's figure. A side is left and right as seen from the fixture's
  front. A bed may stand against a wall at one side, so long as the other is open. Two faces that
  face each other across one gap are one line, said of the fixture used from fewer faces:

```
warn use/fixture-boxed Storage "wardrobe": 0.20 m of clear floor at its front, to the front of bed "bed", in Room "Bedroom"; 0.60 m of clear floor, Grid's own indicator for the clear floor at a fixture: 0.40 m more
warn use/fixture-boxed Toilet "pan": 0.01 m of clear floor at its left side, to a wall, in Room "WC"; 0.60 m of clear floor, Grid's own indicator for the clear floor at a fixture: 0.59 m more
```

- **A room without its fixtures** (`room/fixtures-missing`), only on a plan that is furnished (it
  holds a fixture or furniture in a room of any use): a room used as kitchen with no sink or no hob
  (a range is a hob; a kitchen run's `units` of kind `sink` and `hob` count), a room used as
  bathroom with no WC, no basin (a vanity or a double basin is one), or no shower or bath, one whose
  name says shower and not bath with no shower, a bedroom with no bed. A zone is read by its own
  outline. It is a design finding: a room meant so, a kitchenette elsewhere, is listed in the plan's
  `accepted` with its id, and reported as accepted:

```
warn room/fixtures-missing Room "Kitchen": used as a kitchen, with no sink and no hob in it, on a plan that is furnished; a sink and a hob in it, or the room in accepted when it is meant so
```

The check after a change reads only what fails, so these three are not run there: ask `grid ci`
or `grid_ci`. The figures are Grid's own, not a code's ([tolerances](tolerances.md)), or the
firm's ([firm standards](firm-standards.md)).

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
`room/no-route-out`, `room/no-route-to-door-out`, `room/no-door`, `floor/no-exit`,
`floor/no-stair`, `opening/door-no-steps`, `opening/eave-low`, `room/fixtures-missing`, which
warns and is then reported as accepted the same way, and `pages/kind-missing`, a kind of drawing a
composed set leaves out ([composed sets](#composed-sets)). A contradiction (a chain that does not add up, an open junction, a door or
window past its wall or wider than its stretch) is no choice: listed, it still fails, and its line
ends "listed in accepted, but a contradiction is no design choice and cannot be accepted". An
entry matches a finding by its code and by one of the ids in the finding's `where`; an edge may
be given by its number or its way, in any capitals.

## Which set is checked

`grid ci` checks the set that ships, one set, and the answer's first line says which:

```
Set checked: Grid's own construction set, built from the plan (sheet/*). To check a composed set instead, give composed, or name it with composed in the plan's sheet file.
Set checked: the composed set "exports/set.pdf", named by composed in "house.sheet.json" (pages/*); Grid's own construction set is not checked.
```

- **A composed set is named**, in the call (`--composed <set.pdf>`, or `composed` for `grid_ci`) or
  by `"composed": "<set.pdf>"` in the plan's words file, `<plan>.sheet.json`
  ([the key](construction-set.md#the-composed-set-grid-ci-checks)): the composed set is checked
  with `pages/*` ([composed sets](#composed-sets)), and Grid's own construction set is not built or
  checked, so no `sheet/*` finding and no failure on a page nobody prints. The call's name wins over
  the file's. A set named in the file that cannot be read is refused with the file's name in the
  sentence, as one named in the call is refused.
- **None is named**: Grid's own set is checked with `sheet/*`, as [the sheets](#the-sheets) say.
- **`--sheets both`** (`sheets: "both"`) checks both, each as it is checked alone, and the answer
  says "Sets checked". It needs a composed set named; with none it is refused.
- **`--sheets own`** (`sheets: "own"`) checks Grid's own set though the plan's sheet file names a
  composed one. It is refused beside `--composed`.

The answer's `set` is `own`, `composed` or `both`. `--repeat` builds Grid's own set twice only when
it is one of the sets checked; the plan's drawing is built twice always. The wording of each code
(`sheet/*`, `pages/*`) in the result contract says which set it checks.

## The sheets

`grid ci` and `grid_ci` build Grid's own construction set in memory when it is the set checked
([which set](#which-set-is-checked)), as `grid sheet` makes it from the
project (the plan, the words in `<plan>.sheet.json` and the firm's sheet settings), read back what
each sheet prints and hold it to the plan. Nothing is written. A tag on a sheet that its schedule
does not list, or one the schedule lists that no sheet draws, fails:

```
fail sheet/tag-unscheduled Tag "D5": drawn on sheet A-03, in no row of the door and window schedule; a tag the door and window schedule lists: "D1", "D2", "D3" and 1 more
fail sheet/tag-undrawn Tag "D1": listed in the door and window schedule for Door "d_bb" on Floor "Ground floor", drawn on no sheet; the tag on the plan of Floor "Ground floor"
```

A door's, window's or doorless opening's tag is held to the door and window schedule the set
prints, else, in a set that prints none, to the schedule Grid works out; a wall's tag to the wall
take-off. A tag is expected on a sheet only for a floor the set draws a plan of.

A tag names one part. One tag printed for two parts anywhere in the set (two walls, or a wall and a
door) fails, and a wall tag in the letters of a door's, window's, opening's or type's mark warns,
one line for each sheet:

```
fail sheet/tag-reused Tag "W05": drawn for Wall "b" on sheet A-02, and for Wall "store" on sheet A-02; one part for each tag, on every sheet
warn sheet/tag-stem-clash Sheet A-03 "Ground plan, floor level ±0.000": the wall tag "W17a" begins with "W", the letters of the mark "W17", and 67 more wall tags of the sheet do the same; wall tags in letters no door, window, opening or type mark begins with
```

A tag is the part's by the part the sheet draws it for, so the existing, demolition and new plans of
a works set, which print a kept wall's tag on each, count it once. The marks a wall tag is held to
are the schedule's, the openings' tags the sheets draw and the plan's type ids that read as marks
(`WT2`). Grid picks the wall tags' letters clear of them ([wall tags](construction-set.md#wall-tags)),
so on Grid's own set either line is Grid's to fix.

A sheet that writes a figure in a unit that is not the plan's fails, `sheet/unit-mixed`: every
length in the display's length unit (metres, centimetres, millimetres, feet and inches, shaku or
ken) and every area in its area unit, figures and the units a table's heading names alike. A
drawing's scale (`1:100`, `1/4" = 1'-0"`) and the scale bar are no lengths of the building.

A sheet may state its own length unit. The types and details sheets of a metric plan print
thicknesses and detail figures in millimetres and say so in a line of Grid's own
(`Thicknesses and dimensions in mm`); `sheet/unit-mixed` holds such a sheet's lengths to
millimetres, so a figure in metres on it fails, and its areas to the plan's. Every other sheet is
held to the plan's unit, so a figure in millimetres on a plan sheet of the same set still fails. The
line counts only on those two sheets and only as Grid draws it: a line written in the words file
states nothing. `pages/unit-mixed` reads the pages you composed, which state no unit, and holds
them to the plan's.

A sheet that prints an id of the plan, Grid's name, a tool's name (`grid_view`) or the label of
Grid's answers fails, `sheet/software-trace`. An id counts when it is in quotes or brackets, or
stands as a word no sentence would hold (with a figure or an underscore, or of one or two
letters); a mark Grid prints (`D1`) and a word the person wrote (a room called `WC`, a firm called
"Grid Studio") are no trace.

A text drawn over a line, a filled shape or another text, or printed less than 2.0 mm high, warns.
The layout is Grid's own: the line says what to move and by how much, and `--fail-on warn` fails
on it:

```
warn sheet/text-over-line Sheet A-03 "Ground floor plan": the text "Note" is over a wall's line; move it 1.2 mm up, clear of every line and text
warn sheet/text-small Sheet A-03 "Ground floor plan": "Note": 1.8 mm, 2.0 mm needed; text 2.0 mm high or more
```

A text's box is its ink, as the sheet's typeface sets it. It is over a line when the line's ink
reaches more than 0.05 mm into it where the line shows: a line a white box drawn after it hides
(the box round a tag) does not count. The move is the shortest straight up, down, left or right,
in tenths of a millimetre, that clears it of every line, shape and text on the sheet inside the
frame; a tag moves with its box. A text's height is its size on the paper, at its drawing's
scale. A sheet's texts of one height are one line.

SHT-88: a drawing sheet (a site plan, setting-out, a plan, a roof plan, the lighting and sockets,
the structure, the elevations, the sections, the interior elevations) whose drawings cover less
than 0.35 of its drawing area warns, `sheet/sparse`. The drawing area is the paper inside the
frame, 4 mm in from it and 5 mm above the title block; the drawings are the box round everything
drawn above the title block, each drawing cut to its own frame. A set on a paper larger than one
that holds every drawing of its drawing sheets at the scale it is printed at, with 5 mm to spare
round each, warns once, `sheet/paper-large`, naming that paper: the papers tried are those of the
set's own series, no smaller than the template's (A3, or ANSI B), and a plan may be turned a
quarter, as the set turns one. Both are Grid's layout and warn:

```
warn sheet/sparse Sheet A-02 "Ground floor plan": its drawings, 40.0 mm by 30.0 mm, cover 0.01 of its drawing area of 392.0 mm by 216.3 mm; drawings covering 0.35 of the drawing area or more
```

SHT-99: a text whose ink runs more than 0.05 mm past the frame of the drawing it is in, which cuts
it off there, or past the paper's edge, warns, `sheet/text-clipped`, with how far and on which
side. A text wholly outside its drawing's frame prints nothing and is not counted. A table's total
that does not count the rows it closes fails, `sheet/rows-miscounted`: the room schedule's count
against its rows, the door and window schedule's doors, windows and openings added up against its
rows, and the take-off's count of segments against its segments, each table counted over all the
sheets it runs on:

```
warn sheet/text-clipped Sheet A-201 "Elevations": the text "Level 1" runs 0.5 mm past its drawing's frame on the right, which cuts it short; the whole text inside its drawing's frame
fail sheet/rows-miscounted Sheet A-08 "Room schedule": the total "11 rooms" of the room schedule counts 11, over 12 rows; a total of 12, the rows it closes
```

When the set cannot be made here (no canvas to set its text, a words file or sheet settings Grid
refuses) the sheets are not checked, and `sheet/not-built` warns with why. The sheet checks run
in `grid ci` and `grid_ci` only: [after every change](#after-every-change) and in `ciPlan` they
are left out, and `checks` does not list them.

## Drawings agree

With the construction set, `grid ci` and `grid_ci` also hold Grid's own elevations, sections,
structure plans and roof plan to the plan and to each other. Each drawing is read back from the
part Grid draws of it: the levels it writes and where it draws them, its doors and windows, its
roofs, walls, stairs and columns cut, all in plan metres. Each figure is held to the plan's own,
within 0.005 m (`setLength`), and a level the plan gives no figure for to the first other drawing
that gives it. Only the kinds of drawing the set holds are read: a set with no structure sheet has
its structure plans left out.

- **`drawing/level-differs`**: a floor, eaves, ridge, roof, parapet or top level that is not the
  plan's, or not where the drawing writes it; an elevation of a building with a parapet tops out
  at the parapet's top, not at the roof slab.
- **`drawing/roof-differs`**: a section's roof cut whose underside is not the plan's roof there,
  first at its highest (the ridge), then at its lowest (the eaves); a wall cut, or seen along the
  cut, drawn up past the roof's top (or the parapet's, for a wall the parapet rises from); a fall
  on the roof plan at a pitch none of the plan's roofs has.
- **`drawing/opening-differs`**: a door or window drawn away from the plan's place, sill or head;
  one an elevation leaves out though its wall faces that side and nothing of its floor stands in
  front of it; one a section's line cuts that it does not draw. Places across an elevation are
  read from its walls' left end, as seen from outside.
- **`drawing/mirrored`**: an elevation whose doors, windows, columns and grid lines run in the
  reverse of the plan's order seen from outside, or a structure plan whose columns and openings
  run in reverse across or up. The rest of a mirrored drawing is not compared.
- **`drawing/stair-differs`**: a section's stair with another count of risers than the plan's
  stair, a landing it cuts not at the plan's level, place and depth, or a top flight drawn along
  the cut that does not reach the floor it serves.
- **`drawing/post-missing`**: a column a section's line cuts, or a floor's column, that the section
  or the floor's structure plan does not draw.

Each line names the drawing and the figure it draws, and the plan and the other drawings that give
the figure as the plan does:

```
fail drawing/roof-differs Section "A": the roof over Floor "Ground floor" cut with its underside at 4.80 m, 0.90 m along it, where the plan, the north elevation and the east elevation give the roof at 6.81 m there; the roof's underside at 6.81 m there
fail drawing/level-differs The east elevation: the top of the roofs and parapets at 13.80 m, where the plan, the north elevation and the south elevation give 14.40 m; the top of the roofs and parapets at 14.40 m
fail drawing/opening-differs The north elevation: Window "w-n" drawn from 4.20 m to 5.40 m across it, where the plan places it from 4.40 m to 5.60 m; Window "w-n" from 4.40 m to 5.60 m
fail drawing/mirrored The south elevation: from left to right, "third-w-s" comes first and "front" last, the reverse of the plan seen from outside; the side as seen from outside, "front" to the left of "third-w-s"
fail drawing/stair-differs Section "A": stair "s1" drawn with 5 risers of 0.69 m, where the plan's stair has 16 of 0.22 m; 16 risers of 0.22 m
```

Grid draws each of these drawings from the plan, so every `drawing/*` failure is Grid's fault, and
its line says to report the plan with `grid_report_problem`; none can be accepted. A plan of more
than 600 walls (`chainDrawingsWallsMost`) is not drawn again to compare, and
`drawing/not-compared` warns. With `--composed`, the same comparison runs on the elevations,
sections, structure plans and roof plan the composed set places, each drawn from the plan as it is
now; a part drawn from an earlier version is left to `pages/part-stale`
([composed sets](#composed-sets)).

## The same bytes

The same plan builds the same files. `grid ci --repeat` also makes, twice, what a project hands
on from the plan: the construction set's PDF (`grid sheet`) and the plan drawn as an SVG
(`grid_view`), each time from a fresh read of the file and at one time stamp (the one `--date`
would give: `SOURCE_DATE_EPOCH` when set, else now), and compares them byte by byte. A file whose two builds differ fails, with the first byte at which
they part:

```
fail sheet/bytes-differ The plan drawn as an SVG: two builds of the same plan part at byte 3, of 4 and 4 bytes; the same bytes from every build
```

Its check is listed last in `checks`, as `the same plan builds the same bytes`. Grid's own tests
hold the sample plans to the same, each file built by the command in a process of its own with
`SOURCE_DATE_EPOCH` fixed.

## A lock: everything else kept as it was

A change that was to touch some parts and keep everything else as it is can prove it did.
`--lock` names the parts meant to change, by id: rooms, walls, openings, fixtures, columns or
floors, separated by commas. Every other wall, opening, room, fixture, column and floor is
compared with the version `--since` names (a marker, `git`, `first`, `last`, a revision or a
date, as [`grid diff`](commands.md#what-a-change-did-grid-diff-and-the-markers) names them; the
marker `start` when the plan has one, else the last commit, when left out), and each that moved,
changed size, went or came fails, with how far:

```
fail lock/moved Door "front": moved 0.30 m east; move 0.30 m west
fail lock/resized Room "Bed 3": resized by 0.20 m: 3.00 m → 2.80 m wide and 10.50 m² → 9.80 m²; 3.00 m wide and 10.50 m² as it was
fail lock/removed Room "Store": removed; put back as it was
fail lock/added Item "shelf": added; taken out, or named among the parts meant to change
ci: fail (4)
```

| Code | A part outside the parts named |
|---|---|
| `lock/moved` | moved: how far east or west, north or south, up or down, and the move that puts it back. A wall whose ends moved apart (turned) gives how far its ends moved. A floor moved up or down by its level |
| `lock/resized` | changed size: each figure before and after (a wall's length, thickness and height; a room's width and depth, its height and its area; a door's or window's width and height; a fixture's or column's size and height; a floor's height and slab), `by` the largest change of a length |
| `lock/removed` | is in the earlier version and not in this one |
| `lock/added` | is in this one and not in the earlier version |

What is free to change follows what is named:

- **A room** frees its own walls, every door, window and opening into it (on either side, in
  either version) and the fixtures and columns that stand in it. A room beside it is held:
  widening Bed 2 by moving the wall it shares with Bed 3 fails, naming Bed 3 resized by the same
  0.20 m, until Bed 3 is named too. This is stricter than `grid diff --rooms`, which lets the
  rooms beside the ones named change with them.
- **A wall** frees the openings on it; **a floor** frees everything on it; **a door, window,
  fixture or column** frees only itself.

Parts are paired as `grid diff` pairs them, by what stands where, so the kitchen and the dining
room swapping sizes, both named, passes with no line. A plan written rooms first draws each
room's walls from the rooms, so a wall bounding a room is held by its room: its thickness and
height are compared, its length and ends are the room's. A move or a size counts from 0.01 m
(`diffMovement` in [tolerances.md](tolerances.md)), an area past 0.01 m² (`areaReported`).
The whole drawing moved, every part with it, is one `lock/moved` line about the building, not one
per part. An id neither version has is refused by name, as a lock that names a part that is not
there holds nothing.

The check is listed in `checks` as `everything outside the parts named kept its place and size`,
and runs only with a lock: [after every change](#after-every-change) and `ciPlan` leave it out.
`grid_ci` takes `lock` (a list of ids) and `since`; `since` without `lock` holds nothing and compares Grid's own construction set with the set of that version ([after a change](#after-a-change)). Its data's
`lock` is the ids and the version the plan was held to, in words, or null with none.

The same comparison is `grid diff --lock <ids>`, which prints the lines under `Lock:` after the
rooms, before the changes, and exits 3 when one fails ([commands.md](commands.md#what-a-change-was-to-keep-as-it-was---lock-qar-25)),
and `grid_diff` with `lock`.

## Composed sets

`grid ci <plan> --composed <set.pdf>`, and `grid_ci` with `composed`, also check a set you
composed yourself: your own SVG pages with Grid's drawing parts on them
([drawing parts](drawing-parts.md)), made into one PDF with `grid compose`
([composed sets](composed-sets.md)). Grid reads the set from `<set>.parts.json` beside the PDF,
which `grid compose` writes: the parts on each page, its texts and its lines. A set with no parts
file beside it is refused, as one not made with `grid compose`. These checks run beside the plan's
own, and in place of Grid's own construction set, which is not built unless `--sheets both` asks
for it ([which set is checked](#which-set-is-checked)). A set named by `composed` in the plan's
sheet file is checked the same, with no flag. The answer's `composed` names the PDF, the parts file
and each page with the number and title Grid read on it.

The check is made to be acted on: the page, the place and what to do are in each line. The line
names the page and the place in millimetres, and its last part is what to write or move (the figure
that fits, the command that draws a part again); `grid ci --json` gives each finding's `where`,
`found`, `fits` and `fix`. Make the changes, make the set again with `grid compose`, and check it
again until the answer says `ci: pass`; a set checked and corrected this way is the way to the best
level of a delivered set.

Every line names the page (its place in the set, the number read on it, its file) and the place on
it in millimetres, from the page's top-left corner:

```
fail pages/part-stale Page 1 (A-101) "01-ground.svg": "plan:ground" at (121.4, 126.9) mm drawn from the plan at revision e2ab660197a0, and its floor draws differently in the plan now, at 60ef851f5006; "plan:ground" drawn again from the plan now: grid part house.json --kind plan --floor ground --scale 50 --out <file.svg>
fail pages/scale-written Page 1 (A-101) "01-ground.svg": "1:100" at (24.0, 248.9) mm, by "plan:ground", reads as 1:100; it prints at 1:50; "1:50" written
fail pages/sheet-missing Page 1 (A-101) "01-ground.svg": the sheet "A-301" at (92.7, 24.4) mm, in "plan:ground", is no page of the set; a sheet of the set: "A-101", "A-102" or "A-103"
warn pages/text-over-line Page 1 (A-101) "01.svg": the text "Note" at (92.6, 99.7) mm is over a line; move it 0.5 mm up, clear of every line and text
warn pages/text-small Page 2 (A-102) "02-first.svg": "Note" at (301.8, 59.4) mm: 1.8 mm, 2.0 mm needed; text 2.0 mm high or more
warn pages/part-unknown Page 1 (A-101) "01.svg": the part "plan:ground" at (80.0, 65.0) mm: it names no plan it was drawn from (data-grid-plan); a part as grid part draws it, placed whole, or no data-grid-part on it
fail pages/tag-unscheduled Page 1 (A-101) "01-ground.svg": the tag "D2" at (121.4, 44.8) mm, in "plan:ground", is in no table of the set; a row for "D2" in a schedule on a page of the set
fail pages/tag-undrawn Page 3 (A-601) "03-schedules.svg": the mark "W99" at (22.6, 155.0) mm, in a table, names no door, window or opening of the plan, and no part of the set draws it; a mark of the plan's, as grid_schedule gives them ("D1", "D2", "D3" or "D4"), or the row taken out
fail pages/area-differs Page 1 (A-101) "01-ground.svg": "14.0 m²" at (72.9, 65.9) mm, by "Kitchen and dining" in "plan:ground", reads as 14.0 m²; Grid measures 14.28 m²; "14.3 m²" written
fail pages/level-differs Page 1 (A-101) "01-ground.svg": "+2.900" at (325.1, 56.5) mm, by the level "+2.850 First floor" in "elevation:south", reads as +2.900 m; the plan has it at +2.850 m; "+2.850" written
fail pages/count-differs Page 3 (A-601) "03-schedules.svg": "7" at (280.8, 35.0) mm, in the row of "WT2", counts 7; grid_schedule counts 6; "6" written
```

- **`pages/part-stale`** fails for a part drawn from an earlier version of the plan. Each part
  carries the revision of the plan it was drawn from (`data-grid-plan`). Where Grid keeps that
  version (a checkpoint, a marker such as `start`, a commit), it draws the part's floor from that
  version and from the plan now, every layer on, and the part is stale where its frame moved or a
  layer it shows draws differently: so moving a wall of the ground floor makes the ground floor's
  parts stale and leaves the first floor's alone. A part shows its walls, openings, door swings and
  furniture, and each other layer whose texts it holds (a room's name, a tag, a section's letter, a
  chain's figure). Where Grid does not keep that version, it cannot tell what changed, and every
  part drawn from it is stale. The line gives the `grid part` command that draws it again.
- **`pages/scale-written`** fails for a scale written by a part that is not the scale it prints
  at. A scale is `1:50`, `1 : 50` or `Scale 1:50`, or an imperial one (`1/4" = 1'-0"`, `1" = 20'`);
  it is a part's when the text's middle is in the part's box, or under it, across its width and at
  most 25 mm below it, the nearest part above taking it. A part prints at its own scale over how
  much the page grows it (`placedScale` in the parts file). A scale written for a paper (`1:100 at
  A3`, `@ A3`) is held to the scale the page would print at on that paper, by their long sides: a
  part at 1:50 on an A1 page prints at 1:100 on A3. Within half a percent is the same scale.
- **`pages/sheet-missing`** fails for a mark in a part (a section's, an elevation's or a detail's)
  that names a sheet no page of the set is numbered. A mark's sheet is a text in the part written
  with a hyphen or a point, `A-301`, `A3.01` or a detail's `3/A-501`, as `grid part` writes the
  sheet a section mark is given under its letter; a tag (`D1`, `W01a`) and a room's number never
  read as one. A page's number is a text of the page's own, outside the parts, that reads as a
  sheet number (`A-101`, `A101`, `A1.01`, alone or after `Sheet` or `Drawing no.`); of several,
  the one nearest the page's bottom-right corner, where a title block stands. Its title is the
  tallest other text of the page's own, the nearest to the number of those of one height. A mark
  written at both of its heads is one line.
- **`pages/text-over-line`** and **`pages/text-small`** warn, by the rules of
  `sheet/text-over-line` and `sheet/text-small`, on what the parts file holds of each page: every
  text, the parts' own among them, and every line stroked outside the parts. The parts file keeps
  no pen widths, no white shapes and no lines inside the parts, so a line counts along its middle,
  and a text over a part's own lines is not seen. The move is the shortest straight up, down, left
  or right, in tenths of a millimetre, that clears the text's box of every line and text on the
  page and keeps it on the paper. A text is too small under Grid's least height (`sheetTextLeast`
  in [the tolerances](tolerances.md), 2.0 mm), or under the firm's where `firm-standards.json`
  states `smallestText` in `sheets` ([a firm's own standards](firm-standards.md#the-firms-construction-set)):
  `{ "version": "1", "sheets": { "smallestText": 2.5 } }`. A page's texts of one height are one
  line.
- **`pages/text-clipped`** warns (SHT-99), by the rule of `sheet/text-clipped`, for a text drawn
  in a Grid part whose ink runs more than 0.05 mm past the part's box (its drawing's frame, which
  cuts it off), or any text past the page, with where it stands, how far and on which side.
- **`pages/part-unknown`** warns for an element with `data-grid-part` that Grid cannot check: its
  id is not `kind:name`, Grid draws no part of its kind, it names no plan or no scale, or nothing
  of it is drawn.

The figures you write yourself are held to the plan's: the tags a part draws against the tables on
your pages, and the areas, levels and counts you write beside Grid's drawings. Grid reads them from
the texts the parts file holds of each page, your own, not a part's:

- **A table** is rows of texts one under the other. A row is two or more texts on one line, their
  middles within half the smaller one's size up and down, each within 60 mm of the one before it
  (texts further apart are two tables side by side); its texts are its cells, left to right. Rows
  are one table when each stands at most three times their text's size under the last and its
  first cell starts within 1 mm of the first column's left edge (`pagesRowSame`,
  `pagesCellGapMost`, `pagesRowPitchMost`, `pagesColumnSame` in [the tolerances](tolerances.md)).
  Write a schedule as one text to a cell, its columns started at one x, and it reads.
- **A tag** in a cell is one of its words (parted by spaces, commas, semicolons and slashes) that
  is letters and a number, `D1`, `W12`, `W01a`; a range of one letter, `D1–D4` or `W2-W5`, holds
  each mark from the first to the last.
- **An area** is a number and its unit after it: `12.4 m²`, `12.4 m2`, `12,4 m²`, `133 sq ft`,
  `133 ft²`, `1,250 SF`. **A level** is a number with its sign, `+2.700`, `−0.150`, `±0.000`, or
  after a level's word, `FFL 2.70`, `SSL +0.300`, `EL. 2.85 m`, in metres or in feet and inches
  (`+9'-4 1/4"`); a number with neither is no level. Both read in metric and in feet and inches,
  whatever the plan is shown in. A figure agrees when it is the plan's to the places written: `12.4
  m²` is any area from 12.35 to 12.45 m², `+2.70` any level from 2.695 to 2.705, `133 sq ft` any
  within half a square foot.

- **`pages/tag-unscheduled`** fails for a door's, window's or opening's tag a part draws (a text of
  the part that is an opening's mark, `D1`, `W3`, as its anchors and `grid_schedule` give it) that
  no table on any page of the set writes. It is one line for each tag, at the first place it is
  drawn, saying how many more times it is drawn.
- **`pages/tag-undrawn`** fails for a mark a table writes in a row's first cell, in the letters the
  plan's marks use, that no part draws: neither a part's text nor your own text in a part's box,
  outside the tables. An opening's mark is held to it when the set has a plan part of the opening's
  floor; a mark that names no opening of the plan always is. A type's own id or name (`types`) is no
  tag.
- **`pages/tag-reused`** fails for a wall tag that stands for two walls across the set's pages. A
  wall tag is a text in a plan part, or your own text in a plan part's box outside the tables, that
  reads as one (`W05`, `WT01a`, `X01`) and is no opening's mark; the wall it stands for is the one
  `grid part` draws it for in a part drawn from the plan now, else the wall segment nearest it in
  the part's drawing. An existing plan drawn from a plan file of its own numbers its walls afresh,
  so a kept wall and a partition to go can end up with one tag; drawn from the plan of works, every
  phase has the same tags:

  ```
  fail pages/tag-reused Tag "W05": stands for Wall "p" at (64.2, 120.5) mm on page 1, and for Wall "b" at (88.0, 101.3) mm on page 2; one wall for each tag on every page, the tag grid part draws for it
  ```
- **`pages/tag-stem-clash`** warns, once for each page, for a wall tag that begins with the letters
  of a mark a table of the set writes in a row's first cell:

  ```
  warn pages/tag-stem-clash Page 1 (A-101) "01-ground.svg": the wall tag "W01" at (40.6, 30.2) mm, in "plan:ground", begins with "W", the letters of the mark "W1" in a table, and 2 more wall tags of the page do the same; wall tags in letters no door, window, opening or type mark begins with
  ```
- **`pages/area-differs`** fails for a text of yours that reads as an area, its nearest edge within
  15 mm of a room's label point on a plan part (`pagesFigureReach`), that is not the room's net
  area as `grid_areas` measures it. The nearest room's label takes each text.
- **`pages/level-differs`** fails for a text of yours that reads as a level beside a level's line
  an elevation or a section draws (its middle within 4 mm of the line, square to it, and 40 mm past
  its ends: `pagesLevelReach`, `pagesLevelAlong`), or within 15 mm of a level a plan part writes for
  a room, that is not the plan's level there. The nearest line takes each text.
- **`pages/count-differs`** fails for a count in a table's row whose first cell is a type's mark
  (the id or the name of a door or window type the plan names, `types`) or an opening's own mark,
  that is not what `grid_schedule` counts for it: the type's openings, or one. The count is the
  row's cell under a column headed `Count`, `Qty`, `No.`, `Nr`, `Number`, `Cant.` or `Uds`, else a
  cell written as a count, `6 no.` or `× 6`.

Grid places a part's rooms and levels on the page from its anchors: it draws the part again from the
plan now, at its scale, with the layers the figures need, and takes each anchor through the part's
own frame (`drawing` in the parts file) and its placing. A part's frame is the same whatever layers
it was drawn with, so a plan with its areas off or an elevation with its levels off still has its
rooms and levels where they are, and you may write the figures yourself. A part drawn from an
earlier plan (`pages/part-stale`), and one placed from a parts file with no `drawing`, has its
figures read once it is drawn and composed again.

The figures you write in your own words, on the cover, in a note or a caption, are held to the
plan's key figures, the ones `grid_figures` gives (`grid figures`, `keyFigures` in code;
[key figures](areas.md#key-figures)); the sizes you write for a door's or window's mark to the
schedule; and your texts to the sheet rules on units and on the software's name:

```
fail pages/figure-differs Page 1 (A-001) "01-cover.svg": "6.85 m" at (124.1, 29.0) mm writes 6.85 m for Top of the roof above the ground; Grid gives 5.85 m; "5.85 m" written
fail pages/figure-differs Page 1 (A-001) "01-cover.svg": "Deck 7.2 × 3.0 m" at (30.0, 29.0) mm writes 7.2 × 3.0 m for Deck, its length by its width; Grid gives 9.80 m × 3.00 m; "Deck 9.8 × 3.0 m" written
fail pages/figure-differs Page 1 (A-001) "01-cover.svg": "45°" at (122.0, 29.0) mm writes 45° for Pitch of the roof over Ground floor; Grid gives 50°; "50°" written
fail pages/opening-differs Page 2 (A-002) "02-notes.svg": "D4 0.80 m wide, to the store" at (37.3, 29.2) mm gives "D4" as 0.80 m wide; the schedule has 0.70 m wide; "D4 0.70 m wide, to the store" written
fail pages/unit-mixed Page 2 (A-002) "02-notes.svg": figures in feet and inches ("Ceilings 8'-0" throughout."); the first at (36.0, 29.3) mm; every length in m and every area in m², the plan's units
fail pages/software-trace Page 2 (A-002) "02-notes.svg": prints Grid's name in "Areas worked out by Grid."; the first at (35.9, 29.3) mm; the plan's names and the firm's words, with no id or software name
```

- **A line** is a row of your own texts, as a table's row is read, or a text of its own. A line
  that names a figure and writes none takes its value from the first line to its right on the same
  line of the page that writes one: a label and its value in a table of key figures.
- **A length** is a number and its unit, `5.85 m`, `585 cm`, `5850 mm`, or feet and inches,
  `19'-2"`, `202"`; **a size** two lengths with a times sign between, `9.80 × 3.00 m`, `1.00 x
  1.20 m`, its first number taking the second's unit; **an angle** a number in degrees, `50°`,
  `50 degrees`, `50 grados`. With the areas and the counts of the tables, they read as the
  figures above do, to the places written: `5.9 m` is any length from 5.85 to 5.95 m, `50°` any
  angle from 49.5° to 50.5°.
- **`pages/figure-differs`** fails for a line that holds a key figure's words and a figure of its
  kind (a length or a size, an area, an angle, a count) that is not the key figure, to the places
  written. A figure's words are those `grid_figures` gives with it (`figure.words.<word>`, in the
  plan's language and in English: `building height`, `top of roof`, `roof pitch`, `net internal
  area`, `bedrooms`), and the plan's own names it answers to (a floor's, an outdoor space's); the
  figures a line names are those that match the most of its words. A height named only by where it
  is measured from (`above ground`) is the top of the roof. Of several figures in a line, the one
  nearest the words is held to it; a size is held to the two sides of the footprint, the plot or an
  outdoor space, either way round; a count is a number just before the words or just after them.
  The line gives the figure to write, the way you wrote it.
- **`pages/opening-differs`** fails for a line that names a mark the schedule holds (`D4`, `W3`)
  and gives it a width by height (`1.20 × 1.30 m`), a width (`0.80 m wide`), a height (`2.10 m
  high`) or a sill (`sill 0.90`, `sill 900`) that is not the schedule's, to the places written.
  Each figure goes to the mark nearest it; a width, a height or a sill is the word beside it, within
  12 characters (`pagesWordGapMost`). A sill with no unit is in metres under 10, in millimetres from
  100. A line that names a mark is the opening's, and is not read for a key figure.
- **`pages/unit-mixed`** and **`pages/software-trace`** fail by the rules of `sheet/unit-mixed` and
  `sheet/software-trace`, on your own texts of each page: a figure in a unit that is not the plan's
  display unit, and an id of the plan, Grid's name or a tool's name. The plan's own names and words,
  the schedule's marks and the types' names are no trace. The line names the first such text and
  its place.

Grid does not read sentences that are not figures: `Both bedrooms face the garden` names no figure
it holds, and a line with a key figure's words and no figure of its kind is left alone. What a
sentence says (that a room is bright, that a door opens out) is yours to check.

The set is held to being whole: every kind of drawing its plan needs, a drawing list that is the
set and a mark for each section; and its pages filled
([what a whole set holds](composed-sets.md#what-a-whole-set-holds)):

```
fail pages/kind-missing The composed set "exports/set.pdf": no plan of Floor "First floor"; the part drawn and placed on a page of the set: grid part house.json --kind plan --floor first --scale 50 --out <file.svg>
fail pages/kind-missing The composed set "exports/set.pdf": no section crosses the stair "Stair"; section "C", which crosses it, drawn and placed: grid part house.json --kind section --section C --scale 100 --out <file.svg>
fail pages/list-differs Page 1 (A-01) "01-cover.svg": the row "A-12" at (172.7, 47.0) mm gives 1:50; the page's drawings print at 1:100; 1:100 written
fail pages/mark-missing Page 4 (A-21) "04-sides.svg": "section:C" at (272.0, 114.8) mm: the cut "C" is marked on no plan of the set; a plan of the set drawn again with its sections layer on, so the cut "C" is marked
warn pages/sparse Page 1 (A-11) "01-a1.svg": its drawings cover 0.09 of its drawing area of 771 by 574 mm (the page less its margins and a strip 50 mm wide), round (121.4, 125.6) mm; 0.35 needed; the page on A3, where the same drawings cover 0.44; or the drawings at a larger scale, or more of them on the page
warn pages/scale-small Page 1 (A-11) "01-ground.svg": "plan:ground" at (65.5, 90.5) mm prints at 1:100, 91 by 141 mm, alone in a drawing area of 350 by 277 mm; at 1:50, turned a quarter, it is 282 by 182 mm and fits: drawn again at 1:50, turned
warn pages/floors-apart Page 3 (A-12) "03-first.svg": "plan:first" at (133.4, 125.6) mm, at 1:50, falls 12.0 mm from where "plan:ground" stands on Page 2 (A-11) "02-ground.svg"; "plan:first" moved 12.0 mm left, so the floors register
```

- **`pages/kind-missing`** fails, one line for each kind of drawing the plan needs that no Grid part
  of the set is: a plan of a floor; a second section, or any; a section whose cut crosses a stair,
  the cuts as the plans mark them (the plan's `sections`, C49, or those Grid chooses), a stair's
  rooms on its floors taken as one where they stand over each other; an elevation of a side the
  building has a facade on; the site plan, when the plan has a site to draw; a table holding the
  doors', the windows' or the walls' marks, when a part draws a tag of that kind (a part's text that
  is a mark, as `grid_schedule` and the wall take-off give them); a drawing list. The line gives the
  `grid part` command that draws what is missing, at the scale the set draws its kind at (else 1:50
  for a plan, 1:100 for an elevation or a section, 1:200 for the site). It is a choice of design:
  listed in the plan's `accepted` (C48) with `where` the floor's id, the stair's room's id, the side
  (`north`), `sections`, `site`, `schedule:doors`, `schedule:windows`, `schedule:walls` or `list`,
  it is reported as accepted and fails nothing.
- **`pages/list-differs`** fails for each way the drawing list is not the set: a row for a page the
  set lacks; a numbered page on no row, said once at the list's page; a row's title that is not its
  page's title (the row's title cells together, or one of them, in any case and spacing); a row's
  scale that is not the scale its page's drawings print at (`placedScale`), within half a percent
  (`pagesScaleSame`). A page of drawings at two scales may say `as shown`, `varies` or `various`, or
  give both (`1:50, 1:100`); a scale written for a paper (`1:100 at A3`) is held as
  `pages/scale-written` holds it. A row's scale is each cell that reads as one, `as shown`, or none
  (`—`, `-`, `NTS`); its title is its other cells. A page with no Grid part on it is held to its
  number and its title only. The drawing list is each table two or more of whose rows start with a
  sheet number written as the set's pages are numbered, by their letters and the mark after them
  (`A-` for `A-101`), a page's number read as `pages/sheet-missing` reads it.
- **`pages/mark-missing`** fails for a section part whose cut no plan part of the set marks, and for
  a section mark a plan part draws whose section no part of the set is, once for each section. A
  plan part marks a section where its own text is the section's name with its nearest edge within
  8 mm of an end of the cut (`pagesMarkReach`, grown with the part where the page draws it larger),
  the cut's ends taken onto the page through the part's frame (`drawing`) and its placing; a part
  with no `drawing`, or drawn from an earlier plan, marks a section where any of its texts is the
  name. An elevation's mark is your own text on the plan, not Grid's, and is not read.
- **`pages/sparse`** warns for a page of drawings whose Grid parts' boxes, together (once where they
  overlap), cover less than 0.35 of its drawing area (`pagesSparseShare`). The line names the
  smallest paper of the page's kind (ISO, or US for a page of a US size), smaller than the page, on
  which the same drawings with the same strip would fit and cover enough, when there is one.
- **`pages/scale-small`** warns for a page holding one Grid part, placed at a scale whose next larger
  usual scale (of 1:50, 1:100, 1:200 and 1:500) would fit its drawing area, upright or turned a
  quarter. The line names the largest usual scale that fits, the part's size there, and the scale to
  draw it at: on a page that prints its parts larger than their own scale, the one that prints at it.
- **`pages/floors-apart`** warns for the plan parts of two floors placed at one scale on two pages
  where a corner of the box round the plan's walls falls more than 1 mm apart on their pages
  (`pagesFloorsApart`), each corner taken through the part's frame and placing. The plans are held
  to the one the most others register with, the first in the set where none does, and the line
  gives the move that brings the plan onto it, or says to turn it as the other is.

**The drawing area** of a page, for `pages/sparse` and `pages/scale-small`, is the page less
`pagesMargin` (10 mm) round every edge, and less its strip: a band down its right or its left side,
or across its foot, at least `pagesStripLeast` (40 mm) wide, outside every part and holding text of
the page's own. The band starts at a line along it, at least half the page's height inside its
margins long (`pagesStripLine`; the width, for a band across the foot), standing between the parts
and the band's texts: the title block's edge. With no such line, it starts where its first text
starts. Of several bands, one with such a line is the strip, then the one that leaves the larger
area. A page with no Grid part, and the page holding the drawing list (the cover, whose key drawing
is drawn at the scale its page leaves it), are held to neither.

## After a change

A change to the plan should leave the set as it was everywhere the change did not need it to
move: each drawing on the sheet, number and title it had, at its scale, and each sheet the change
touched carrying its new revision. `grid ci` compares the set with the same set before the change
and names what moved. Each line warns, never fails: a change may need it (a longer house may no
longer fit its paper at its scale), so each names what changed and leaves it to you. A change of
sheets or scales the person asked for is said on the cover.

- **A composed set**: `grid ci <plan> --composed <after.pdf> --since-set <before.pdf>`, and
  `grid_ci` with `composed` and `since_set`. Both sets are read from their parts files, so keep
  the PDF and parts file of each set you hand over. `since_set` with no composed set checked is
  refused.
- **Grid's own set**: `grid ci <plan> --since <version>`, and `grid_ci` with `since`, build Grid's
  own construction set from that version (a marker, `git`, `first`, `last`, a revision or a date,
  as for the lock) beside the set from the plan now, and compare the two. With `--lock` too, the
  lock runs as well. `since` without `lock` when only a composed set is checked is refused: name
  the set before with `since_set`.

The answer's first line says, after the set checked, how many pages changed, came and went:

```
Set checked: the composed set "exports/set.pdf", named in the call (pages/*); Grid's own construction set is not checked. Against the set before, "exports/before.pdf": 7 pages changed, 0 came and 0 went.
warn pages/renumbered Page 6 (A-301) "31-sections.svg": the drawings of "A-301" are on "A-301", "A-302" and "A-303" now, and no drawing came or went that needs it; renumbered after it, 3 in all: "A-401" → "A-403", "A-402" → "A-404" and "A-601" → "A-603"; every drawing on the page, number and title it had, at its scale, or the change said on the cover
warn pages/rescaled Page 7 (A-401) "41-interiors.svg": "interior:living:south" prints at 1:50; at 1:25 on "A-401"; at 1:25, as before, or the change of scale said on the cover
warn pages/revision-missing Page 2 (A-101) "11-ground.svg": its parts "plan:ground" drawn again, and its revision reads "Rev A", as before; its revision moved on where the page writes it (Rev B, and the day), and the letter by what changed
```

Its data's `since` holds, for each set compared, `composed` (the PDF and parts file before, and the
counts `changed`, `came` and `went`) or `own` (the version, whether the set could be built, and the
same counts of its sheets); null with none.

**How two sets are paired.** Each drawing is found in the other set by its id: a composed part's
`data-grid-part` (`plan:ground`, `section:A`, `interior:living:south`); on Grid's own sheets a
floor's plan by its family and floor (`plans:ground`), each elevation and section by its view
(`elevation:north`, `section:A`), a detail by its wall and junction, any other drawing by its
family. A drawing on as many sheets before as after pairs in order; otherwise those at one scale
pair first. Sheets that hold one drawing before and after are one group: one sheet on each side is
a sheet kept, one before on three after a split, two on one a merge. A sheet with no drawing (the
cover, the schedules) is paired by its title, else its number. A drawing whose id the other set has
nowhere came or went with the change.

| Code | What changed |
|---|---|
| `pages/renumbered`, `sheet/renumbered` | A group of other than one sheet on each side (a split, a merge), a sheet that came or went, or a kept sheet titled otherwise, where no drawing came or went that needs it; or a kept sheet numbered otherwise with no such group before it. One line for each, naming the sheets before and after, and every kept sheet after it whose number moved (the first three, and how many in all). A group holding a drawing that came or went (a new section) is needed by the change: it is named only where the sheets after it moved, with that drawing as the reason, as a new drawing takes a number of its own after its neighbours (`A-301a`) and leaves the rest as they were |
| `pages/rescaled`, `sheet/rescaled` | A drawing in both sets that prints at another scale now, one line for each, by its id, with its scale before and now. Within half a percent (`pagesScaleSame`) is the same scale |
| `pages/revision-missing` | A composed page in both sets that changed, whose revision reads as it did before, or which carries no mark of its revision by what changed where the set's other changed pages carry theirs |

A composed page **changed** where a part on it was drawn again (drawn from another plan, unless two
plan parts of one floor at one scale are drawn from two versions Grid keeps that draw that floor the
same, every layer on), a part came onto it, or its own words did (the texts outside its parts, less
its number, its revision and its marks). **Its revision** is what its own texts write of it: a
revision after its word (`Rev B`, `Revision: C`, `REV P2`, `Rev. 03`) and every date (`2026-12-12`,
`12.12.2026`, `12/12/2026`, `12 Dec 2026`); it reads as before where every one is as it was, so a
new row in the strip's revision table, with its date, moves it on. **Its letter** is the last
revision written after its word. **A mark** is a text of the page's own that is the letter alone or
in a triangle (`B`, `△B`), as a revision cloud is lettered, in the box of a part drawn again or
within 25 mm of it (`pagesCaptionReach`), or within that reach of a word that changed. Grid reads
the letter, not the cloud's line: letter every cloud you draw. A page Grid's own set prints carries
its revision from the plan's issues ([construction set](construction-set.md)), so Grid's own set
has no `sheet/revision-missing`.

The checks are listed in `checks` as `the composed set's pages kept through the change, at their
scales, each page that changed carrying its revision` and `Grid's own sheets kept through the
change, at their scales`, and run only with the set before; [after every change](#after-every-change)
leaves them out, as it reads only what fails.
