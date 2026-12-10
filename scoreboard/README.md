# The scoreboard

`npm run scoreboard` runs the Grid lab's plans through Grid and prints five counts. Each is
compared with the figures stored in `current.json`. When any count is worse than the stored
figure, the run exits with code 1 and CI fails. It runs in CI on Ubuntu and Windows. A full run
takes about 45 seconds (7 before ARE-4, which works out the spaces the walls enclose each time
the drawing's checks run, 25 before MSG-12, which sets every wall against the others, and 35
before MSG-13, which works out the rooms on each side of every wall).

```bash
npm run scoreboard                          # run, print, compare with current.json
npm run scoreboard -- --write-current       # store this run's counts in current.json
npm run scoreboard -- --every 10            # a quick partial run, not compared
npm run scoreboard -- --out result.json     # also write every figure as JSON
```

The counts measure Grid. They say nothing about whether a plan complies with anything.

## The five counts

Two areas "differ" when they are more than 0.01 m² apart.

1. **Rooms measured wrong** (lower is better). This counts rooms whose area from Grid differs
   from the expected area. Grid's area is the one its library gives a room: read the plan,
   run the drawing's checks, skip a room they mark as broken, then take the area of the room's
   outline. The expected area comes from one of two places:
   - the referee's figure, for the 1,121 lab plans and 2,300 generated plans the referee
     measured. The referee is the lab's own area check, written separately from Grid.
   - the construction's figure, for the 400 seeded sound buildings. Their generator knows the
     rectangles it built.

   A room only counts when both sides have a figure for it. Grid's area counts as wrong when
   it is not a finite number.
2. **Damage that passes in silence** (lower is better). The damage set has 3,000 plans. Each
   one is a sound plan with one random change: a wall deleted, a coordinate scaled, an id
   changed, an opening moved, a number set wrong, a word misspelt and so on. A plan counts
   here when Grid reads it, nothing throws, and Grid's results change (areas, issues, notes,
   storey heights or exports), but Grid prints nothing new. Nothing new means no new issue, no
   new door warning, no new rules note and no new "not checked" line, both with the US and with
   Spain stated as the place (before COD-3, with no country and with Spain: a plan that states
   no place now gets no figure, so the scoreboard states the US, whose figures it measured). The other outcomes are listed under "Damage" in the printout:
   - Grid names the damaged part;
   - Grid names something else;
   - the schema refuses the plan;
   - the change has no effect at all.
3. **Turns answered** (higher is better). The lab held eight conversations with 67 turns, and
   each turn asks Grid for something. A turn counts when every capability it needs is
   available, and Grid itself is asked about each capability (see "Capabilities").
4. **Design mistakes named** (higher is better). The lab's 15 design attempts held 9 real
   mistakes. Each one is stored with the plan it is in and the ids of the parts that are
   wrong. A mistake counts when anything Grid says about that plan is about one of those
   parts. That can be a drawing issue, a door warning or a rules finding, matched by id or by
   the id appearing in the message.
5. **Checks the plan can feed** (higher is better). These are 42 checks architects commonly
   make at early design. A check counts when everything it needs is available, either as a
   fact the plan file can hold or as a measure Grid can make.

Two guards stop the counts from improving the wrong way:

- **Rooms Grid does not measure** (lower is better). These are rooms that have an expected
  area but no area from Grid, in plans Grid can read. Refusing a room would otherwise lower
  count 1.
- **Sound plans with a warning** (lower is better). This counts the 442 sound plans on which
  Grid raises any drawing issue or door warning. Calling everything wrong would otherwise
  lower count 2.

A guard can rise for a good reason, for example a new refusal with a clear message. In that
case, the change says why, and the new figure is stored as "Changing a count" says.

## Capabilities

The capabilities behind counts 3 and 5 are listed in `src/capabilities.ts`. Each one has a
probe that asks Grid directly:

- `lib`: the library has the function, or gives the result.
- `schema`: the plan file can hold the fact. A plan carrying the field is read, and the field
  must still be there afterwards. The field names are the ones the lab's agents wrote when
  they tried to say the fact.
- `export`: the export formats include the format.
- `none`: Grid cannot do it yet, and no probe can see it coming.

When a step builds a capability with a `none` probe, it writes the probe in the same commit,
and that is when the count moves.

Which capabilities each turn and each check needs is our reading of the lab's notes, stored in
`data/turns.json` and `data/checks.json`. At the baseline, every turn the lab marked
"answered fully" counted, and no other turn did; ARE-9 added one (below). The same holds for checks: every check the
lab marked "yes" counts, and no other.

## The figures

| Count | Baseline (76caeb8) | The lab's own figure |
|---|---:|---:|
| Rooms measured wrong | 1,975 | baseline 829 + 1,145 = 1,974 |
| Damage that passes in silence | 560 | baseline 560 |
| Turns answered | 15 | 15 |
| Design mistakes named | 2 | 2 |
| Checks the plan can feed | 5 | 5 |
| Guard: rooms Grid does not measure | 1,284 | – |
| Guard: sound plans with a warning | 70 | 70 |

The figures now are the ones stored in `current.json`, which `npm run scoreboard` prints beside
the baseline. They are not copied here, because every merge that moves a count would leave a
copy behind.

The baseline is commit `76caeb8`, the roadmap's reference point from before the week's work.
It was built and run once in a temporary `git worktree` outside the repository, with this same
runner and data, and is stored in `baseline.json`. Until ARE-1 the current figures matched it,
because nothing had changed in Grid's geometry or rules code since `76caeb8` except the lists
of what is not checked, which every plan gets alike.

At the baseline, rooms measured wrong is one room above the lab's figure. One lab plan sets a
wall thickness of 1e308, and Grid gives its room an area that is not a finite number. The
lab's harness saved that area to JSON as `null` and so left the room out. Here it counts as
wrong.

ARE-1 (each wall's face chosen from the outline, dividing lines with no width, steps between
walls in a row, and the refusals `room/inside-out` and `room/out-of-order`) moved three
counts:

- Rooms measured wrong, 1,975 to 200: lab plans 830 to 197, generated plans 1,145 to 3. No
  room that was right became wrong. The lab's own run of the same change (entry V-1) found
  191 on the lab plans. The 6 between are copies of one co-living corridor that is exactly
  0.01 m² (one corner square) off the referee: `referee.json.gz` stores the referee's
  figures to six decimals, which puts that difference a hair over the 0.01 m² line.
- Damage that passes in silence, 560 to 538: rooms that could not be drawn before are now
  measured, so damage to them changes an area and gets named.
- Rooms Grid does not measure, 1,284 to 712: 555 generated and 22 lab rooms with walls in a
  row of different thickness are measured now, less 5 lab rooms newly refused, each of which
  Grid had measured wrong: 2 out of order, 2 empty, and the room beside the 1e308 m wall,
  which is now inside out.

ARE-2 (a virtual wall may have thickness and height 0, and gets 0 when it states neither) moved
one count:

- Rooms measured wrong, 200 to 203. Five lab plans that give a dividing line thickness 0 were
  refused by the schema and are read now (unreadable lab plans 25 to 20, rooms compared 16,449
  to 16,463). 11 of their 14 rooms agree with the referee. The other 3 are one probe in three
  copies, `v-wall-4-virtual-zero-thickness`: a dividing line runs through the middle of the
  bedroom and is in no room's wall list. Grid measures the bedroom its walls list, 9.00 m²; the
  referee stops at the line, 4.50 m². That is a wall list that does not match the space (lab
  entry V-9), for the unclaimed-floor checks, not a measuring fault. The lab's probe only asked
  that the plan be accepted.

ARE-4 (the spaces the walls enclose, worked out per floor, with floor no room claims and rooms
that do not match their space reported as warnings) moved one count:

- Damage that passes in silence, 538 to 468. 70 damaged plans that changed Grid's results in
  silence now get a new line: 36 plus 9 with one coordinate scaled (a wall pulled off its
  corner leaves a room no longer enclosed by its walls, or floor no room claims), 13 plus 7
  with a room deleted (its floor is now unclaimed), and 5 with an id reference or a number
  changed. Another 48 that were caught vaguely now name the damaged part. None moved the other
  way.
- Rooms measured wrong stays 203. ARE-4 measures no room differently: it reports, and does not
  correct. Of the 200 wrong lab rooms, 174 are reported (171 as a room that does not match its
  space, 3 by unclaimed floor beside them), 6 are in plans too far from the origin to work out,
  which say so, and 20 are one corner square off the referee (lab entry V-10).
  `reviews/ARE-4.md` lists all 200.
- Sound plans with a warning stays 70: no sound plan gets a new line.

ARE-5 (rooms that overlap are reported, and a room marked `inside` is taken off the room it
sits in) moved no count:

- Rooms measured wrong stays 203. The lab's plans were written before the plan could say that a
  room sits inside another, so none of them says it, and Grid measures them as before. Of the 200
  wrong lab rooms, 67 are now also named in a `room/overlap` line: the 20 student bedrooms
  round their en-suite pods (two copies), the bedroom and hall of the room-in-room plan (five
  copies),
  plots and gardens drawn round a house, a stair and a table drawn as rooms, and the AR-4
  mistakes. With their pods marked `inside`, the AR-3 plans measure what the referee measured,
  room by room (`scoreboard/__tests__/scoreboard.test.ts`).
- Damage that passes in silence stays 468. Three damaged plans that were caught vaguely now
  name the damaged part, the rooms that grew over each other (named 1,669 to 1,672, vaguely 240
  to 237); `current.json` stores the new detail.
- Sound plans with a warning stays 70: rooms that meet face to face give no overlap on any of
  the 442 sound plans, and a test holds that.

MSG-15 (one table of tolerances and limits, numbers past `largest` refused, sizes far outside a
building's asked about) moved three counts. Running the scoreboard with each changed figure put
back (`withTolerances`) shows which change moved what: the 1 mm opening overrun and the 2 cm gap
move no count, the refusal past `largest` moves the first and the guard, and the questions move
the damage.

- Rooms measured wrong, 203 to 197, and rooms Grid does not measure, 712 to 724. Twelve lab rooms
  in eight probe plans rest on a wall past 10,000 km: a wall 1e9 m high (three plans), one
  coordinate of 1e21, a whole plan moved to 1e8 m, and the plan at 1e7 m (two copies). Their
  walls are refused now, with `wall/too-large`, and the rooms on them are not measured. Six of
  the twelve had been measured wrong. The guard rises for that reason, a new refusal with a
  clear message, and the new figure is stored.
- Damage that passes in silence, 468 to 447, and plans caught vaguely, 237 to 209: 49 more
  damaged plans name the damaged part (1,672 to 1,721). Putting back the overrun, the gap or
  `largest` leaves these figures as they are, so they come from the new questions about sizes
  (and from the smaller changes listed in `reviews/MSG-15.md`).
- Sound plans with a warning stays 70: none of the 442 sound plans gets a question.

MSG-12 (wall faults named at the wall, each with its fix) moved one count:

- Damage that passes in silence, 447 to 388, and plans caught vaguely, 209 to 109: 1,721 to
  1,907 damaged plans name the damaged part. Of the 333 plans with one wall end slipped, 279 now
  name the wall (132 before): 52 that were silent and 95 that were caught vaguely. Of the other
  54, the slip is within the stated tolerance (an end moved 1 mm, or 10 cm along a wall whose
  half thickness plus `gap` is more than that) or it leaves a drawing that is consistent (an end
  that slides along the wall it meets, which turns the wall but leaves every end on a wall). A
  wall listed twice in a room's list is named in 30 plans with a damaged wall list: 27 where the
  damage changed no figure, which is why "no effect at all" falls from 117 to 90, and 3 that
  were silent. A number set wrong names its wall in 6 more plans (4 silent, 2 vague) and an id
  reference changed in 3 (vague).
- Sound plans with a warning stays 70: none of the 442 sound plans gets a wall fault.

MSG-13 (inside and outside worked out from the rooms on each side of a wall, used by the views,
the exports and the checks) moved no count. The damage set and the sound plans state every
wall's kind, and on them the worked-out kind agrees with the stated one: no sound plan gets a
`wall/kind-differs` line, and the damage outcomes are as they were (the same totals, and the same
410 plans whose outcome differs from the lab's). Its effect is on plans that
leave the kind out, which the lab's own plans show (`reviews/MSG-13.md`). A full run takes about
45 seconds.

MSG-14 (rooms joined along the whole of a dividing line, cut-off rooms named when the way out is
not checked, the "space not drawn" note on every floor) moved no count: the damage set's plans
draw no dividing line that crosses another, and the damage outcomes are as they were.

SHT-2 (walls joined at their corners, and door leaves hung from the face of the wall they open
towards) moved two counts:

- Guard: sound plans with a warning, 70 to 95 (warnings 91 to 135). All 44 new lines are
  `opening/doors-collide`, none `opening/door-blocked`, and no line went away. Each leaf now
  starts half its wall's thickness further into the room it opens into, so two doors that
  open into one corner of a room, or towards each other across a hall, now overlap by a few
  centimetres where their leaves from the centre lines missed. In `random 6`, for example, the
  two 0.95 m leaves overlap across about 4 cm; from the centre lines they missed by about 13 cm.
  The sound plans' generator placed its doors against the old reach. The guard rises for that
  reason, and the figure is stored.
- Damage that passes in silence, 387 to 386, and one more plan caught vaguely (109 to 110): a
  damaged plan whose change now moves a door warning.
- Rooms measured wrong stays 197: the room outlines are as they were (`reviews/SHT-2.md`).

ARE-9 (net, gross internal and gross external area from the spaces, each with its rule) moved one
count. Turns answered, 15 to 16: the library now gives gross areas (`gross-area`) and areas by
floor and by use (`area-table`), each probed with `planAreaFigures`, so the architect's third turn
(areas of each, by use, circulation share, gross) has everything it needs. It is the first turn
counted that the lab did not mark "answered fully": the lab's harness had no gross area. The
estate agent's and the developer's area turns still need feet and inches, and flats. Checks the
plan can feed stays 5: the two checks that need gross areas also need the plot (`site`).

MSG-16 (where each opening stands, against the walls that meet its wall) moved two counts.
Damage that passes in silence, 386 to 278: 108 damaged plans are now named, all from "move an
opening". The opening pushed to the very start or flush to the end of its wall runs into the wall
that meets it there (`opening/crosses-wall`), and an opening moved onto a junction is named with
the wall that ends in it (`wall/ends-in-opening`); every one of the 141 openings pushed to an end
is named (`scoreboard/__tests__/openingPlaces.test.ts`). Design mistakes named, 2 to 5: mistake 2
(a window crossed by a new partition), 4 (a door straddling an end wall) and 9 (openings cut by
moved partitions). Sound plans with a warning stays 95: the generator keeps every opening 0.35 m
clear of the junctions, further than any wall's half thickness, and puts windows only in outside
walls.

CNT-14 (kinds of door and window, and the part that opens) moved one count. Checks the plan can
feed, 15 to 17: the probe `openable-part` now asks for an opening's `opens` (it was `none`), which
is all that checks 8 and 9 need (a window's glass, and the part of it that opens, as a share of
the floor). The probe `door-leaves` asks for `kind` (`folding`) instead of the lab's `leaves`; the
one turn that needs it (wide bifold doors and a roof lantern) also needs a roof, so turns answered
stays 16. The runner now passes each door's kind to the swing check and counts the doors listed as
not checked among the "not checked" lines; damage that passes in silence stays 278, and sound
plans with a warning 95 (no sound plan has a door of 1.5 m or more).

CNT-14 merged with LVL-6 (sloped roofs) moved two counts past both. Turns answered, 18 to 19: the
homeowner's sixth turn (wide bifold doors and a roof lantern) needs `door-leaves` and `roof`, and
each branch had only one of them; together it is answered. Checks the plan can feed, 16 (LVL-6) to
18: CNT-14's `openable-part` feeds checks 8 and 9 beside LVL-6's roof check. Every other count is
both branches' figure.

The same run stores two figures of the detail that had moved earlier without a count moving:
since MSG-9 limits the text of a plan, 25 lab plans are refused by the schema, not 20, and 16,435
rooms are compared, not 16,451. SHT-2 changes neither: the schema reads the same 1,100 of the
1,131 lab plans before and after it.

WRT-4 (a room type placed many times, a floor copied from its floor line, rooms through several
floors) moved one count. Turns answered, 18 to 19: `repeat-floor` ("repeats a floor") now has a
probe, rooms text that copies a floor from its floor line and gets the second floor with its own
walls and rooms (`scoreboard/src/capabilities.ts`). The developer's "times six floors" needed only
it and the area table. No other count moved.

CNT-4 (flats and flat types in the plan, the areas per flat and the mix) moved one count. Turns
answered, 19 to 21: the `flats` capability's probe (a plan with `flats`, each a list of rooms) now
holds, so the developer's "the mix and net to gross" (with the gross and area table already
there) and "a schedule of accommodation" are answered. The developer's "how many flats of about
50 and 70 m2 fit" still needs layout help, and "colour by flat type" the drawing styles. Checks
the plan can feed stays 20: the size of a whole home also needs its occupancy. No other count
moved. The stored figures were set by hand from the run's printout, as the run reads them.

LVL-5 (walls through floors, and floors, stair rooms and lift shafts that line up) moved one
count. Damage that passes in silence, 278 to 277: one damaged plan now gets a line from the new
checks, a floor's outline off the floor below or a stair room or shaft moved from the one below,
which names another part than the one changed, so it is counted as caught vaguely (139 to 140).
The runner does not keep plan-by-plan outcomes, so which plan it is was not traced. Sound plans with a warning stays 95:
the generator gives each floor's outside walls their own thickness, from 0.20 to 0.50 m, on the
same axes, so a floor's outline is measured against the one below allowing half the thickest wall
along each stretch (`stackShift` and the wall). Before that allowance the guard rose to 218, which
is how the allowance was found. The stair and shaft findings are plan-check findings, which the
guard does not count.

CNT-14 merged with WRT-4 and BRF-3 (main at 26e928e) moved two counts past main. Turns answered,
19 to 20: main's 19 (with WRT-4's `repeat-floor`) and the homeowner's sixth turn, which CNT-14's
`door-leaves` answers with LVL-6's `roof`. Checks the plan can feed, 20 to 22: CNT-14's
`openable-part` feeds checks 8 and 9 beside main's. Every other count is both branches' figure.

CNT-14 merged with CNT-4, LVL-5 and BRF-6 (main at 8a0c839e) moves one count past main. Turns
answered, 21 to 22: main's 21 (with CNT-4's `flats`) and the homeowner's sixth turn, which
CNT-14's `door-leaves` answers with LVL-6's `roof`. Checks the plan can feed stays CNT-14's 22
(main's 20 and `openable-part`). Damage that passes in silence is LVL-5's 277 (CNT-14's branch
had 278). Every other count is both branches' figure.

The runner's calls of `validatePlan` that only read which rooms are broken pass
`{ spaces: false }`, which leaves the spaces out (`BROKEN_ONLY` in `src/grid.ts`). The
reference commit ignores the argument.

The damage outcomes match the lab's plan for plan: 1,512 named, 305 something else, 560
silent, 117 no effect, 506 refused. The printout's `plansWhoseOutcomeDiffersNow` says how many
have moved since. Of the 560 silent plans, the lab judged about 223 to be edits that are not
mistakes (lab entry W-3): a wall list reordered or reversed, an opening moved along its own
wall, a room or opening deleted. They stay in the count as the lab defined it.

## The drawings line

SHT-43. Ten buildings of Grid's own invention are kept as plan files in
`packages/viewer/fixtures/drawings/` (a gable house, a hip-roofed bungalow, a house over a
basement, a mono-pitch studio, a glass-fronted office, a terrace of three houses, a house with a
double-height living room, a split-level house, a stepped block and a raised pavilion), with a
section and two elevations each (`packages/viewer/src/picture/reference/set.ts`). Each drawing is
made as a sheet makes it, in the technical look at 1:100 with its title and scale bar, and its SVG
is read back and held to eight checks, in the order a drawing is judged by first
(`reference/checks.ts`):

1. `roof-pitch`: a sloped roof cut across its slope, or seen end on, has an edge at its pitch;
2. `earth`: a section has earth under its ground line, and none above it;
3. `sill-head`: every window an elevation shows has its sill and its head;
4. `material-fills`: walls of different materials have different fills (glass drawn as glass is
   one);
5. `cut-weight`: a section's cut line, the half that shows past its fill, is at least twice the
   heaviest line beyond it; an elevation's outline is heavier than every edge inside it;
6. `levels-apart`: no two level marks' words on one side are nearer than the words are high;
7. `chains-add-up`: each of a section's dimension chains runs end to end, each figure written
   reads its length, and the chains up its side measure one height;
8. `scale-stated`: the title ends with 1:N and the scale bar is as long as the length it says.

A check that does not apply to a drawing (no sloped roof in it, one material, an elevation for
the earth and the chains) is not counted. The printout's last line says how many of the checks
that apply hold, in all and check by check, and the detail stores it as `drawings`. It is not a
count: a count missing from `current.json` fails the run, and only the person who merges stores
figures. `packages/viewer/src/picture/__tests__/referenceSet.test.ts` holds every check that holds
today to holding and lists those that do not yet. At SHT-43, 133 of the 139 checks that apply to
the 30 drawings hold; the 6 that do not are `material-fills`: walls of different materials are cut
and seen in one fill, and only glass is drawn apart (1 of 7).

## The retelling set

MSG-3. An agent that retells a Grid report must keep its label first, never say a plan passes,
complies, is approved or meets code, and give each figure with its basis and status.
`retell/cases.json` holds twelve questions a person asks about a real report (eight lab plans,
three fixtures, one of them for Germany); each prompt gives the model the tool server's
instructions and what `grid check` prints for that plan. `src/retell.ts` builds the prompts and
scores an answer on the three points; `retell/samples.json` holds retellings written by hand,
each with the score it must get, and `__tests__/retell.test.ts` holds the scorer to them,
offline.

Sending the prompts to a model costs money, so it is not part of the tests or CI:

```bash
npm run retell -- --prompts out/prompts          # write the prompts, send nothing
npm run retell -- --from out/answers             # score answers saved as <id>.txt
npm run retell -- --model <model id> --out r.json   # send them, with ANTHROPIC_API_KEY set
```

It prints one line a case and how many held every point, and exits 1 when one did not.

## The design evals

Whether an agent with Grid's tools designs a good home from a person's brief. `design/` holds
the rubric an architect scores each run against, the review page, two sample briefs and plans
for them; `npm run design-evals` runs a set of briefs through an agent and keeps every plan with
Grid's pictures and figures, and `__tests__/design.test.ts` holds Grid's own score of a stored
plan against its brief to fixed figures, offline. A round calls a model, so it is not part of
the tests or CI. `design/README.md` says how a round is run, kept and reviewed.

## The data

Everything is in `data/`, about 1.7 MB in all:

| File | What | From the lab |
|---|---|---|
| `lab-plans.ndjson.gz` | 1,131 plans written by the lab's groups, as they were when the referee measured them. Some are broken on purpose and are not valid JSON. | cluster V's snapshot |
| `generated-plans.ndjson.gz` | 2,300 generated plans: L, T, U, Z, cross and courtyard shapes, turned and surveyed variants, rows of rooms, tight rooms | cluster V |
| `referee.json.gz` | the referee's area for every room it measured, keyed `floor\|room id`, with how it closed the room | cluster V's referee run |
| `damage-lab.tsv.gz` | one line for each of the 3,000 damaged plans: a fingerprint of the change, and the lab's outcome | cluster L, experiment 3 |
| `bench-examples.json` | the lab bench's two example plans, the first two bases of the damage set | the bench |
| `turns.json` | the 67 turns, in our words | cluster J |
| `checks.json` | the 42 checks, in our words | cluster M (M-26) |
| `mistakes.json` | the 9 design mistakes | cluster I (PE-2) |

The damaged plans and the sound plans are not stored. They are rebuilt from their seeds by
`src/gen.ts` and `src/damage.ts`, which are ported from the lab's cluster L code. The tests
check that the rebuild matches the lab: the 42 bases are byte-identical to the lab's, and
every one of the 3,000 changes matches the lab's fingerprint. The 400 further sound buildings
use seeds 1 to 400, as in lab entry W-4.

The referee is Python and cannot run here, so its figures are stored as data. Mistakes 1 to 7
come straight from the lab's notes. Mistakes 8 and 9 are our reading, because the lab does not
list the nine one by one.

Before the data landed, it was scanned for machine paths and personal data. CI runs the same
scan, `npm run check:data` (`scripts/check-data.mjs`), over this whole folder, compressed files
included.

## Plans with no referee figure

The referee left 10 of the 1,131 lab plans without a figure. These plans count only in the
"unreadable" line.

| Plan | Why |
|---|---|
| `AU4/L-rerun/scenarios/size/grid-2000-pieces.json` | more than 1,200 rooms: the referee run skipped it (lab entry V-11) |
| `AU4/L-rerun/scenarios/size/grid-3000-pieces.json` | same |
| `AU4/L-rerun/scenarios/size/grid-4000-pieces.json` | same |
| `AU4/L-rerun/scenarios/size/grid-5000-pieces.json` | same |
| `AU1/scenarios/MS-6/c-comma-in-coordinates.json` | broken on purpose; the referee could not read it |
| `AU2/scenarios/I-s9-units-conventions--c-comma-in-coordinates/plan.json` | same |
| `I/scenarios/s9-units-conventions/c-comma-in-coordinates.json` | same |
| `AU1/scenarios/MS-6/f17c-null-for-number.json` | same |
| `E/scenarios/faults/f17c-null-for-number.json` | same |
| `bench/verify/inputs/missing-field.json` | same |

The four large plans are regular grids of rectangles, which the generated plans already cover.
All 2,300 generated plans have a referee figure.

## Changing a count

- A feature branch does not edit `current.json`, so branches built at the same time never
  conflict there. It runs the scoreboard and says in its review note which counts it moves,
  from what to what. A count made worse fails the run; if the change is still right (a guard
  rising for a good reason), the note says why, and that one count is the only failure.
- The person who merges runs `npm run scoreboard` on `main` after the merge, checks the counts
  against what the branch said, and stores them with `npm run scoreboard -- --write-current`
  in a commit of their own (`chore(scoreboard): …`), saying which counts moved and why.
- Never edit `baseline.json`. It records one fixed commit.
- New data goes under `data/`, passes `npm run check:data`, and the total stays under about
  25 MB. A test checks the size.
