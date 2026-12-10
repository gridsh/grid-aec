# The result contract

This is what Grid tells an agent about a plan, written down before more is built on it
(MSG-1). It covers the result record, refusals, the receipts of the tools that change or
write something, the promise about what may change, and a changelog for agents. A change
writes its entry, and any new code's row of the code table, in its own file in `changes/`
(`changes/README.md`); the release step puts them at the top of that changelog and in the
table, and the release's heading above the entries it ships, so an entry under a release
heading shipped in that release (QAR-10, RELEASING.md).

Every record, every rendering of it and every report starts with the label "General
guidance, not your local rules". No line says a plan complies, passes or is approved: a
record with no lines only means these checks found nothing.

The code is `packages/rules/src/result/` (`types.ts` for the record, `catalogue.ts` for the
codes, `inspect.ts` for the front door). Tests hold the code to this file:
`packages/rules/src/result/__tests__/contract.test.ts` fails when a code is in one and not
the other.

## The front door

```ts
import { inspectPlan } from '@ongrid/rules'

const result = inspectPlan(raw, { country: 'ES' })
```

`inspectPlan(raw, options?)` takes the plan as parsed JSON, or as its text, and the options of
the full check (`country`, `figures`, `withoutPlace`). It reads the plan, runs every check, and
returns one record. The figure checks are for the place the plan states (`site.country`), or
the `country` given here in its place: a name or a code on Grid's list, such as `US`, `USA`,
`United States` or `Spain` (COD-3). With no place stated, no figure is applied; see "The
place". It never throws: a check that fails inside Grid becomes a line
(`plan/check-failed`), and the other checks still run. Run over the 3,000 damaged plans and
442 sound plans of the scoreboard, it gives 0 exceptions and 0 failed checks
(`scoreboard/__tests__/frontDoor.test.ts`).

`grid check` prints the record (`--json` gives it as `result`), and `grid_check` returns its
`count` and `lines` beside the older lists, which it keeps for now. Both print a short report by
default, and the whole one on request (MSG-10, see "The short report, and seen notes").

## The record

| Field | What it holds |
|---|---|
| `resultVersion` | `1`. Raised only when a field changes meaning or is taken away. |
| `label` | "General guidance, not your local rules", in the record's language (MSG-11). |
| `language` | Only when the record is not in English: `es`. See "Languages". |
| `read` | `false` when the plan was refused. Then the lines are its refusals and nothing else ran. |
| `count` | How many lines there are: the one number for how much there is to look at. |
| `counts` | The same lines by kind. They add up to `count`. |
| `problems` | How many lines follow from no other line and are not `not-checked`: the problems to act on (MSG-5). See "Causes and follow-ons". |
| `lines` | Every line, in the order of the kinds below. Lines of one kind keep the order their check gave them. A line that follows from another comes right under it, whatever its kind (MSG-5). |
| `basis` | `general-baseline`, or `local-lookup` once a looked-up figure was applied. |
| `lookupNotice` | Only with `local-lookup`: the figures were found by an AI and not checked by a person. |
| `checks` | Every check that ran and looked at something, with where its figures come from. A check that looked at no room, floor or door is not listed (MSG-2). Empty when the plan was refused. |
| `coverage` | What each check looked at and skipped, one entry per check Grid has, whether it ran or not. See "What each check looked at". Empty when the plan was refused. |
| `figures` | Every figure a check applied, with its document, edition, clause, place, day read, status and `readFor`, the kind of building it was read for (`homes` for every figure today). The figures of a check that looked at nothing are not listed. |
| `limits` | What these checks never look at, whatever the plan. The same lines every time. |
| `place` | The place the figure checks were for (COD-3): `country`, its two-letter code; `name`, Grid's name for it; `from`, `request` (the caller's `country`), `plan` (`site.country`) or `assumed` (`withoutPlace: "us-figures"`). `null` when no place is stated, and then no figure was applied; `null` too when the plan was refused. |
| `withoutPlace` | Only on a plan that was read and states no place: `{ usLines }`, how many lines the figure checks would have given with the US figures. |
| `taped` | Only on a plan that keeps taped lengths (HND-11): each one, in the plan's order, taped against drawn. See "Taped against drawn". |
| `firm` | Only when the plan has a firm's standards file beside it (COD-8): `{ heading, file, read, standards }`, each standard with its `measure`, `value`, `unit`, `name`, `note`, `uses`, `kinds`, `width` (only for a fixture clearance that states one, ARE-73), `lookedAt` (the parts it was set against) and `notes` (those short of it). See "The firm's own standards". |

### A line

| Field | What it holds |
|---|---|
| `code` | Stable: `<thing>/<what>`, lowercase words joined by dashes, or `firm/<what>` for the firm's own standards (COD-8). One of the codes below. |
| `kind` | `refused`, `left-out`, `worth-a-look`, `finding`, `not-checked` or `to-confirm`. |
| `thing` | `{ kind, id }`: the plan (id `""`), a floor, a wall, a room, an opening, a fixture (`item`, CNT-12), a stair (LVL-3), an opening pattern (`pattern`, LVL-8) or a flat (`flat`, CNT-4). A flat is on the floor of its first room. |
| `floor` | The id of the floor the thing is on. `null` for the plan as a whole, and for an opening on a wall the plan does not have. |
| `also` | The ids of the other parts the line names: the wall a door hits, the rooms a finding names. |
| `message` | The one wording of the code, with the plan's names in quotes and the figures filled in. |
| `found` | What was found, in words and figures. For a problem in the drawing it is the check's own sentence. |
| `needed` | What would be right. |
| `fix` | What to change. A suggestion: the plan is the author's. |
| `figures` | Only on a finding that compared the plan with a figure: those figures, as in `figures` above. |
| `values` | Only when the line's words name a figure, a name, an id or a place (MSG-11): those values, by the names its wording gives them, the same in every language, but for the name Grid gives the floor of a plan with no floor list, which is Grid's own word in the record's language ("Planta baja", MSG-22). A figure is a number, rounded as the words give it. |
| `causedBy` | Only on a line that follows from another (MSG-5): that line, as `{ code, id }`, the id of the part it is about (`""` for the plan; for `plan/duplicate-id`, the id it names). The line is listed under it and goes away when it is fixed. |
| `each` | Only on a line that stands for the same note on several parts (MSG-5) or floors (MSG-36): each of them, `{ kind, id }`, `thing` first. Its message lists their names, or their ids or floors as runs. |
| `floors` | Only on a line said once for alike lines on more than one floor (MSG-36): the id of each floor it holds for, `floor` first. A view of one floor (`grid check --floor`, a floor's drawing, a sheet's floor page) shows the line on each of them. |
| `held` | Only on `floor/not-checked-rooms-not-drawn` and `floor/not-checked-doors-not-drawn` (MSG-5): the notes held back because they rest on what the line names, each `{ code, thing, floor, also, waitsFor }`. `waitsFor` holds the ids of the rooms and openings that could not be drawn. |
| `firm` | Only on a `firm/` line (COD-8): the firm's own figure it was set against, `{ standard, measure, value, unit, name, note, file }`, `standard` its place in the file's list from 0 and `note` the firm's own note on where the figure comes from, or null (ARE-27). Never a code's: such a line has no `figures`. |
| `fixes` | Only where a change to one part would clear the line (MSG-7): each such change as data, `{ part: "opening", id, width \| offset \| height \| sill \| wall }`. Several when more than one would do. `width` keeps the opening's start; `wall` is the id most likely meant. In `grid_check`, each line with fixes also carries `calls`: the same changes as calls to `grid_change_opening`, with the plan argument, ready to send. A `wall` fix has no call: no tool sets an opening's wall. |

### The kinds, in list order

1. `refused`: the plan could not be read. Nothing else was checked.
2. `left-out`: a part that cannot be drawn. Every view, measure and export skips it.
3. `worth-a-look`: a part that is drawn and is very likely a mistake, door sweeps among them;
   and first, what the file says that Grid does not read (below).
4. `finding`: what a plan check found: a way out, a door, a room's size, an escape window.
5. `not-checked`: what a check could not look at in this plan, and why.
6. `to-confirm`: a value the plan marks assumed, for the person to confirm (WRT-6). Last, so the
   other lines keep their numbers when an agent marks what it assumed.

### Causes and follow-ons

One broken part used to give a pile of lines with no root marked, and false notes about sound
rooms beside it (lab MS-4, MS-5, W-6, W-7). Since MSG-5:

- **A line that follows from another carries `causedBy` and comes right under it.** A door on a
  wall that cannot be drawn (`opening/broken-wall`) and a room that rests on one
  (`room/broken-wall`) follow from the wall's line, or from the reader's line for a wall it left
  out (`plan/part-left-out`), or from `plan/duplicate-id` for an id two walls share. Enclosed
  floor no room claims (`floor/unclaimed`) follows from the room that could not be drawn there,
  and so does a fixture said to stand in no room (`item/outside-rooms`) whose middle is on that
  floor. A fixture in front of a doorway or a window (`item/blocks-doorway`,
  `item/blocks-window`) is measured from the wall, the opening and the fixture alone, so it
  follows from nothing; for an opening or a wall that cannot be drawn it is not given, and the
  floor's "could not be drawn" line names the opening. A room measured as if closed by a wall that stops short or leaves a gap: its
  `room/space-mismatch`, `room/not-enclosed` and `room/overlap` lines, and the walls found
  standing in it, follow from that wall's line. A plan with no walls gives `plan/no-walls`, and
  every room and opening line follows from it. A plan that may not be in metres
  (`plan/units-question`) files under it what is measured against a size (`plan/far-from-origin`,
  the size questions, `room/too-small` and the escape-window findings), and it follows from the
  reader's `plan/value-left-out` for a stated unit Grid reads as metres.
- **A note that rests on a part that could not be drawn is held back.** The rule: a way out or
  a route, when any room or opening on its floors could not be drawn; "no door", when the room
  shares a wall with a room or an opening that could not be drawn, or an opening could be placed
  on no wall; a door into a space not drawn, when a room that could not be drawn rests on its
  wall; an escape note, when an opening on one of the room's walls could not be drawn, or could
  be placed on no wall. The floor's `floor/not-checked-rooms-not-drawn` or
  `floor/not-checked-doors-not-drawn` line names the parts and carries each note held back
  under `held`. "Could not be drawn" covers what the drawing check leaves out and what the reader
  left out. A held note comes back once the part is drawn, if it still holds; a note that
  happens to be true is held too.
- **Identical notes are one line.** Findings of one code on one floor that say the same in every
  word but the room's name (`found`, `needed`, `fix` and `figures`) are one line that lists the
  rooms where the one name goes, the verb agreeing ("The windows of "Room 301", "Room 302" are
  too high to escape through"). `each` and `also` keep every id. The notes a person reads on the
  plan stay one per room.
- **A note alike on many parts or floors is one line** (MSG-36). After that, lines of one code,
  kind, kind of thing, cause, figures and firm standard whose `message`, `found`, `needed`, `fix`
  and `fixes` are the same once the numbers inside quoted names and ids are set aside are one line
  when there are at least three of them (`alikeLines` in [tolerances.md](tolerances.md)). Its
  `message` is the first line's with the floors it holds for, "(the same on 5 floors: "l00" to
  "l04")", when it is one part per floor or a line about floors, else with the parts, "(the same
  for 14 openings: "door-101" to "door-114")", and how many floors they are on when more than one.
  Its `thing`, `floor`, `found`, `needed` and `fix` are the first line's; `each` holds every part,
  `also` every other id, `floors` every floor when there is more than one, `held` and `fixes`
  every entry. A view of one floor shows it on each floor in `floors`. A figure that differs keeps lines apart,
  and a line about the plan as a whole is never grouped. `count` and `problems` count the one line.

`problems` counts the lines with no `causedBy`, `not-checked` lines aside. `grid check` sets each
follow-on under its cause and prints "N problems; M lines follow from them", and the notes held
back under their line.

### A line's number

A line's number is its place in `lines`, counting from 1. `grid check` prints it before the line,
and keeps it when only one floor is shown (`--floor`), so a floor's lines can skip numbers.
`grid draw` and `grid_view` mark each line with the same number on the part it is about, and
list them under the drawing (MSG-8). The numbers follow the record the drawing was made from:
`grid check --country` can add or take away lines, and with them change the numbers after them.

### One wording per code

A line's `message` is made by its code's wording, and nowhere else: the words are keys of the
message files (`line.<code>.says`, `.found`, `.needed`, `.fix` in
`packages/floorplan/src/messages/`, one file per language, MSG-11), and `catalogue.ts` says which
values each takes. A finding's wording is its check's own (`check.*` keys, said by
`checks/messages.ts` and `planCheckSaids` in `@ongrid/floorplan`), so the report's `message`, the
notes a person reads and the record say the same words. A test fails when one code is worded two
ways (AU4-1).

### The label, and words no line uses

The label "General guidance, not your local rules" is the first line of every report and every
list Grid prints or a tool answers, and every tool answer carries it as `label` in its data
(MSG-3). Drawings carry it in their top-left corner, and every export file in a place its
format keeps: a text over the plan in DXF, the header and the project's description in IFC,
`asset.extras.label` in GLB, the first comment in OBJ, the last row of a CSV or XLSX table (whose
header is its first row, VEW-83), a comment on
the first line of rooms text, and the footer of every sheet page.

No line Grid writes holds pass, complies, compliant, approved, meets code or their kin, outside
the user's own quoted text (`approvalWords` in `@ongrid/rules`; message codes in brackets are
identifiers and are left out). A figure is given as the figure used here, with its basis (the
document, edition and clause, or where it was looked up) and its status, never as what the
plan or the reader needs. A check that looked at nothing says "Nothing was checked for …".
`scoreboard/__tests__/approvalWords.test.ts` holds the reports and the exports of the lab's
plans to this, and `src/__tests__/label.test.ts` in `packages/cli` holds every output to the
label.

## Languages

A record is said in one language (MSG-11): English unless the call asks for another
(`inspectPlan(raw, { language: 'es' })`, `grid check --lang es`, `language` on `grid_check`) or
the plan states one (`display.language`). The codes, the kinds, the things, the figures, `fixes`
and `values` do not change with the language; `label`, `message`, `found`, `needed` and `fix`
do, and so do the checks' titles, the coverage reasons and the limits. A wording comes from the
message files, one per language (`docs/languages.md`), never written twice. Spanish is a draft
translation no person has reviewed yet, and its figures have a decimal comma unless the plan's
display chooses a point. Names from the plan are never translated.

## The codes

`{thing}` is the part as a line names it: `Wall "w1"`, `Door "d1"`, `Room "Kitchen"`, `Floor
"Ground floor"`, a fixture by its kind (`Toilet "wc1"`, CNT-12) or `The plan`. Names in quotes are the plan's own text.

| Code | Wording | Needed |
|---|---|---|
| `plan/not-json` | The plan is not JSON | a plan file in JSON |
| `plan/not-an-object` | The plan is not a JSON object | one JSON object with walls, rooms and openings |
| `plan/missing-field` | {thing} is missing a field the format needs | {wanted} at {place} |
| `plan/wrong-type` | {thing} has a field of the wrong type | {wanted} at {place} |
| `plan/unknown-word` | {thing} has a word the format does not know | {wanted} at {place} |
| `plan/out-of-range` | {thing} has a value out of range | {wanted} at {place} |
| `plan/not-in-format` | {thing} has a field the format cannot read | {wanted} at {place} |
| `plan/unknown-field` | {thing} has a field Grid does not know, "{field}" | one of the fields of {part}: … |
| `plan/site-things-drawn-only` | The site's things are the site's own: {1 fence, 3 trees and 1 pool}, measured as drawn and checked only for where they stand, never taken as a wall, a room or a storey's height | nothing: the site's things are measured with the site |
| `plan/not-checked-boundary` | No distance to the plot's boundary was measured: {why the building has no outline} | walls that close the building's outline, on a floor at or above the ground floor |
| `plan/boundary-crosses` | The site's boundary is not one closed shape, so no distance to it and no plot coverage is measured | the plot's corners in order round it, each edge meeting only the next |
| `plan/note-no-place` | Note "{id}" names a room the plan does not have, so it is not drawn | a room id from the plan, or a point (at) |
| `plan/front-not-said` | The front names wall "{id}", which the plan does not have, so no front is said | a wall that faces outside, or an opening in one, such as the front door |
| `plan/y-down` | The plan says its y runs down the page, so every drawing and export shows the building mirrored; which way its walls face is read the right way round | a plan whose y runs up the page, as Grid draws it |
| `plan/unknown-use` | Room "{name}" has a use Grid does not know, "{use}" | one of the uses Grid knows: bedroom, living, … |
| `plan/empty` | The plan has nothing in it: no walls, rooms or openings | walls, and the rooms and openings they hold |
| `plan/unfinished-merge` | The plan holds an unfinished git merge | one plan, with the merge finished |
| `plan/part-left-out` | {thing} is left out: a value it needs cannot be read | {wanted} at {place} |
| `plan/value-left-out` | {thing} has a value the format cannot read, and is read without it | {wanted} at {place} |
| `plan/read-as-meant` | {thing} has a value written another way, and it is read as meant | {wanted} at {place} |
| `plan/blank-id` | {thing} is left out: its id is blank | an id of its own on every part, with more than spaces in it |
| `plan/id-clash` | {thing} is left out: another part has the same id | every id on one part only, across the whole plan |
| `plan/similar-id` | {thing} is left out: its id differs from another part's only in capitals or spaces | ids that differ in more than capitals or spaces |
| `plan/check-failed` | A check could not run on this plan: something went wrong inside Grid | the check to run to the end |
| `plan/no-walls` | The plan has no walls, but its rooms and openings name walls | the walls the rooms and openings name |
| `plan/far-from-origin` | The plan reaches more than 500 m from the origin | every point within 500 m of the origin, or the plan no further from the origin than it is across: the site's origin where the plan states one, else (0, 0) |
| `plan/duplicate-id` | Id {thing} names more than one wall, room or opening | every id on one wall, room or opening only |
| `plan/similar-floor-id` | {thing} has an id that differs from another floor's only in capitals or spaces | floor ids that differ in more than capitals or spaces |
| `plan/duplicate-floor` | {thing} is listed more than once | each floor listed once |
| `plan/units-question` | The plan may not be in metres | every length in metres |
| `plan/level-gap` | The plan skips a floor level | floor levels with no gap, or an elevation in metres on each floor |
| `plan/same-level` | {thing} is at the same level as another floor | each floor at its own level, or an elevation in metres on each |
| `wall/too-large` | {thing} has a number Grid does not accept | finite numbers within the size Grid accepts |
| `wall/zero-length` | {thing} has no length | a start and an end at different points |
| `wall/arc-ends-apart` | {thing} does not end where its curve takes it | an end on the circle where the sweep takes the start round the centre |
| `wall/arc-too-tight` | {thing} curves round too small a radius | a radius, from the centre to the start, over half the wall's thickness |
| `wall/no-thickness` | {thing} has no thickness | a thickness above 0, or a virtual wall for a line with no substance |
| `wall/no-height` | {thing} has no height | a height above 0, or a virtual wall for a line with no substance |
| `wall/unknown-floor` | {thing} is on a floor the plan does not list | a floor from the plan's floors |
| `wall/kind-differs` | {thing} is stated as one kind, but the rooms on its sides show another | a kind that matches the rooms on its sides |
| `wall/ends-in-opening` | {thing} ends on another wall inside one of its openings | a wall that meets another clear of its doors and windows |
| `wall/size-question` | {thing} has a size that may not be meant | the size of a wall in a building |
| `wall/short` | {thing} stops short of a corner | wall ends that meet at the corner |
| `wall/gap` | {thing} leaves a gap in a straight side of a room | the walls of a side meeting end to end |
| `wall/overrun` | {thing} runs past its corner | a wall that ends at its corner |
| `wall/duplicate` | {thing} lies over another wall | each wall drawn once |
| `wall/line-on-wall` | {thing} is a dividing line drawn over a wall | a wall or a dividing line, not both |
| `wall/crosses-room` | {thing} runs across a room that does not list it | every wall across a room listed by the rooms on its sides |
| `wall/stands-in-room` | {thing} stands inside a room that does not list it | a wall inside a room drawn as part of a room |
| `wall/above-storey` | {thing} is higher than the storey its floor states | walls no higher than their floor's stated height |
| `wall/through-floor` | {thing} rises through a floor that is not above its own, so it stands on its own floor only | through naming a floor above the wall's own, from the plan's floors |
| `wall/replaces` | {thing} names a wall it replaces that it cannot replace | a new wall naming one wall that stands before the work and is demolished, and that no other wall names |
| `wall/replaces-standing` | {thing} replaces a wall that stays after the work | the wall it replaces marked demolished |
| `wall/curve-ends-apart` | {thing} does not end where its ellipse takes it | a start and an end where the ellipse's angles put them |
| `wall/curve-too-tight` | {thing} bends tighter than half its thickness | a curve whose tightest bend is over half the wall's thickness |
| `wall/curve-not-drawn` | {thing} cannot be followed as a curve | a curve through points apart from one another, with walls of its own name free |
| `wall/same-space` | {thing} rises into the space of a wall on a floor above it | each wall standing on one floor only |
| `wall/under-roof` | {thing} stops under the roof over it | an outside wall that meets the roof over it |
| `opening/too-large` | {thing} has a number Grid does not accept | finite numbers within the size Grid accepts |
| `opening/broken-wall` | {thing} is on a wall that cannot be drawn | a wall that can be drawn |
| `opening/missing-wall` | {thing} is on a wall that is not in the plan | the id of a wall in the plan |
| `opening/degenerate` | {thing} has no size | a width and a height above 0 |
| `opening/out-of-wall` | {thing} runs off its wall | its offset and width within the wall's length |
| `opening/too-tall` | {thing} reaches above the top of its wall | its sill and height together no higher than the wall |
| `opening/above-roof` | {thing} reaches above the roof over its wall | its sill and height together no higher than the roof over that stretch of its wall |
| `opening/negative-sill` | {thing} has its sill below the floor | a sill at 0 or above |
| `opening/overlap` | {thing} overlaps another opening on its wall | openings on one wall that share no part of it |
| `opening/phase-wall` | {thing} stands when its wall does not, so it is left out | an opening that stands only while its wall does: a new opening in an existing or new wall, an existing or demolished one in an existing wall |
| `opening/size-question` | {thing} has a size that may not be meant | the size of a door or window in a building |
| `opening/swing-without-hinge` | {thing} says which way it opens but not which side it hangs on | both its hinge ("start" or "end") and its swing ("left" or "right") |
| `opening/hinge-without-swing` | {thing} says which side it hangs on but not which way it opens | both its hinge ("start" or "end") and its swing ("left" or "right") |
| `opening/door-blocked` | {thing} hits a wall when it opens | floor clear of walls where its leaf swings |
| `opening/door-hits-item` | {thing} hits {the fixtures, by kind and id} when it opens | floor clear of fixtures where its leaf swings |
| `opening/doors-collide` | {thing} hits another door when they open | door sweeps that do not overlap |
| `opening/wide-single-leaf` | {thing} states no kind, so it is checked as one swinging leaf this wide and drawn as Grid's guess, a pair or a sliding door | its kind: single, double, sliding, pocket, folding, roller or garage |
| `opening/kind-not-for-type` | {thing} states a kind it cannot be, so it is drawn with no kind | a door kind on a door (single, double, sliding, pocket, folding, roller, garage) and a window kind on a window (single, double, sliding, fixed, high-level); none on a doorless opening |
| `opening/part-too-large` | {thing} states a part that opens that cannot open there, so it is taken as the whole opening | a part that opens no wider and no higher than its opening, on a door or a window that is not fixed |
| `opening/crosses-wall` | {thing} runs into a wall that meets its wall | an opening within the clear run of its wall, between the walls that meet it |
| `opening/fills-wall` | {thing} is as long as its wall | some wall left beside an opening |
| `opening/on-dividing-line` | {thing} is on a dividing line | a door or window in a wall |
| `opening/window-between-rooms` | {thing} has rooms on both sides | a window in a wall with the outside on one side, unless it is a borrowed light |
| `room/unknown-floor` | {thing} is on a floor the plan does not list | a floor from the plan's floors |
| `room/cross-floor` | {thing} rests on a wall of another floor | every wall it lists standing on its own floor |
| `room/broken-wall` | {thing} rests on a wall that cannot be drawn | walls that can be drawn |
| `room/phase-wall` | {thing} stands when one of its walls does not, so it is left out | a room whose walls stand whenever it does: an existing room round existing walls, a new room round existing or new walls, a demolished room round existing or demolished walls |
| `room/empty` | {thing} encloses no floor | walls that enclose some floor |
| `room/unclosed` | {thing} cannot be closed from the walls it lists | at least three walls in the plan, each meeting the next, round the room |
| `room/out-of-order` | {thing} lists its walls out of order | its walls in order round the room, each meeting the next |
| `room/inside-out` | {thing} has walls thicker than the gap between them | inner wall faces that do not cross |
| `room/hole-outside` | {thing} has a hole that does not lie inside it | a hole inside the room, with floor all round it |
| `room/holes-overlap` | {thing} has two holes that overlap or touch | floor between any two holes |
| `room/derived-edited` | {thing}'s boundary was changed by hand in a plan written rooms first | walls worked out from the rooms text |
| `room/not-enclosed` | {thing} is not enclosed by its walls | walls that reach each other round the room |
| `room/space-mismatch` | {thing} does not match the space its walls enclose | a room that covers the space its walls close off, and no more |
| `room/inside-no-host` | {thing} is marked as inside another room, but no room holds it | a room on its floor that holds it |
| `room/zone-not-in-room` | {thing} is marked as a zone of a room it does not lie in | a room on its floor, not a zone itself, that holds the whole zone |
| `room/overlap` | {thing} overlaps another room | rooms that share no floor, or one marked inside the other |
| `room/overlap-unknown` | {thing} could not be compared with another room to see whether they overlap | room outlines Grid can compare |
| `room/wall-listed-twice` | {thing} lists a wall more than once | each wall once in its list |
| `room/size-question` | {thing} has a size that may not be meant | the size of a room in a building |
| `room/offset-question` | {thing} stands far above or below its storey's floor | a room's step within what a storey holds, or a floor of its own |
| `stair/unknown-floor` | {thing} joins a floor the plan does not know | the ids of two floors the plan has |
| `stair/same-floor` | {thing} starts and ends on one floor | two different floors |
| `stair/no-rise` | {thing} joins floors that stand at one height | two floors at different heights |
| `stair/run-too-short` | {thing} has a stretch of its walking line too short for a flight | stretches long enough for a tread, once the landings are taken off |
| `stair/too-few-risers` | {thing} states fewer risers than its flights need | at least two risers on each flight |
| `stair/end-in-no-room` | {thing} starts or ends in no room, so it joins nothing there | each end of its walking line in a room |
| `stair/duplicate-id` | {thing} shares its id with another stair | an id of its own for each stair |
| `stair/arc-ends-apart` | {thing} does not end where its curve takes it | a head on the circle where the sweep takes the foot round the centre |
| `stair/arc-too-tight` | {thing} curves tighter than half its width | a walking line at least half the stair's width from the centre |
| `stair/going-short` | {thing} has treads shorter than Grid draws a stair with | treads at least as deep as Grid's own least going on the walking line |
| `stair/steps-off-stride` | {thing} states risers and treads far from the stride Grid chooses by | twice the riser plus the going near the stride Grid chooses risers by |
| `stair/crosses-wall` | {thing} runs through a wall with no opening | a walking line that keeps off solid wall or passes through an opening |
| `stair/outside-rooms` | {thing} runs outside every room of its floors | a walking line inside the rooms it joins |
| `stair/headroom-short` | {thing} has less headroom over a flight than a person needs | at least the headroom Grid asks over every nosing of a flight, up to the slab or stair above |
| `pattern/unknown-wall` | {thing} names a wall Grid cannot find | the id of one wall of the plan |
| `pattern/does-not-fit` | {thing} does not fit its wall | room on the wall, between its margins, for every opening of the pattern |
| `pattern/unknown-floor` | {thing} is to be repeated on a floor the plan does not have | a floor of the plan in the pattern's floors |
| `pattern/no-wall-above` | {thing} finds no wall above to repeat on | on each floor it is repeated on, a wall in the same line as its own, holding the opening's whole width |
| `pattern/overlaps-opening` | {thing} would place an opening over another | each opening of the pattern clear of the other openings on its wall |
| `pattern/id-clash` | {thing} would give an opening an id another part has | an id of its own for each opening a pattern places: the pattern's id, the floor and the number |
| `flat/unknown-room` | {thing} names a room the plan does not have | rooms of the plan, by id |
| `flat/room-in-two` | {thing} names a room another flat names too | each room in one flat at most |
| `flat/unknown-type` | {thing} is of a type the plan's flat types do not state | a type stated in the plan's flat types, by id |
| `flat/duplicate-id` | {thing} is listed more than once | an id of its own on every flat |
| `flat/duplicate-type` | The plan states flat type "{id}" more than once | each flat type stated once |
| `flat/zone-without-room` | {thing} names a zone but not the room it is part of | the room a zone is part of, in the flat with it |
| `flat/entrance-without-door` | {wording} | a front door, in the opening it is entered by or elsewhere on the way in from the common parts |
| `flat/no-front-door` | {wording} | a front door onto a common part of the building, or to the outside |
| `item/too-large` | {thing} has a number Grid does not accept | finite numbers within the size Grid accepts |
| `item/no-size` | {thing} has no size | a width, a depth and a height above 0 |
| `item/unknown-kind` | {thing} is a kind the plan does not hold yet | a kind Grid holds: a fixture ("toilet", "basin", "shower", "bath" or "kitchen-run"), furniture ("bed", "table", "chair", "sofa", "storage", "armchair", "stool", "desk", "rug" or "plant"), or a kind added through the kinds registry |
| `item/duplicate-id` | {thing} has an id another part of the plan has too | an id of its own on every item |
| `item/unknown-floor` | {thing} is on a floor the plan does not have | a floor of the plan |
| `item/outside-rooms` | {thing} stands in no room | its middle inside a room on its floor |
| `item/into-wall` | {thing} runs into a wall | its footprint clear of the walls, against their faces at most |
| `item/too-tall` | {thing} is taller than the room it stands in | a fixture no higher than its room |
| `item/blocks-doorway` | {thing} stands in front of the doorway of {opening}, an indicator | the floor in front of a doorway clear of fixtures, within Grid's own approach depth |
| `item/blocks-window` | {thing} stands in front of window {window}, higher than its sill, an indicator | a fixture in front of a window no higher than its sill, within Grid's own approach depth |
| `item/hollow-outline` | {label} has a hollow outline that cannot be drawn | a hollow outline of three or more points that does not cross itself |
| `item/hollow-overflow` | {label} holds water above its coping | water no deeper than the hollow's depth and its coping together |
| `item/hollow-missing` | {label} has no hollow | a hollow with its depth, and its water and coping when it has them |
| `item/bad-curve` | {label} has a curve it cannot be bent to | a radius more than half its depth, and a length no more than once round the curve |
| `item/pass-astray` | {label} is not in the pass it names | an opening of the plan, on its floor, whose hole the item reaches into |
| `item/leaves-room` | {label} leaves its room | its whole footprint inside the room it stands in, or against its walls |
| `item/unknown-library` | {thing} names a library entry no library holds | a name from the plan's own library or Grid's built-in one |
| `item/overlap` | {thing} stands in another item | every item clear of the others, against them at most |
| `item/clearance-blocked` | Something stands in the floor {thing} keeps clear | the floor in front of it, as wide as it and as deep as its clearance, clear of walls and other items |
| `firm/corridor-width` | {thing}: the way through is {width} m wide at its narrowest, under the firm's own figure of {figure} m for corridor width ("{name}") | at least {figure} m: the firm's figure used here ("{name}"), from "{file}", the firm's own and not from any code or standard |
| `firm/door-clear-width` | {thing}: it leaves {width} m clear, under the firm's own figure of {figure} m for clear width of a doorway | at least {figure} m: the firm's figure used here, from "{file}", … |
| `firm/turning-circle` | {thing}: the widest circle its free floor holds is {width} m across, under the firm's own figure of {figure} m for turning circle | at least {figure} m: the firm's figure used here, from "{file}", … |
| `firm/fixture-clearance` | {thing}: the clear floor in front of it is {width} m, under the firm's own figure of {figure} m for clear floor in front of a fixture | at least {figure} m: the firm's figure used here, from "{file}", … |
| `firm/room-area` | {thing}: its net area is {area} m², under the firm's own figure of {figure} m² for room area | at least {figure} m²: the firm's figure used here, from "{file}", … |
| `firm/room-width` | {thing}: the widest circle it holds is {width} m across, under the firm's own figure of {figure} m for room width | at least {figure} m: the firm's figure used here, from "{file}", … |
| `firm/not-read` | The firm's standards in "{file}" were not read, so none of them was set against the plan | a firm's standards file Grid reads: version "1" and a list of standards, as docs/firm-standards.md sets out |
| `floor/unclaimed` | {thing} has enclosed floor that no room claims | every enclosed floor in a room |
| `floor/past-outline` | {thing}'s walls reach past the outline it states | walls inside the outline the floor states, the outside face of the floor |
| `floor/empty-top` | {thing} is the top floor and has nothing drawn on it | a top floor with something on it |
| `floor/out-of-line` | {thing} does not line up with the floor below it | a floor's outline over the floor below it, or marked overhang "meant" where it overhangs or sits back on purpose |
| `floor/rooflight-misplaced` | {thing} has a rooflight that does not lie on one slope of its roof | a rooflight wholly inside the roof and on one of its slopes, clear of the ridge and the hips |
| `floor/dormers-not-drawn` | {thing} lists dormers that the IFC and DXF files and the take-off do not show yet | dormers in every file: the IFC and DXF files and the take-off do not show them yet |
| `floor/size-question` | {thing} has a height that may not be meant | the height of a storey in a building |
| `floor/spaces-unknown` | The spaces the walls enclose on {thing} could not be worked out | walls Grid can join into spaces |
| `floor/overlaps-unknown` | The rooms on {thing} were not all compared to see whether they overlap | fewer pairs of rooms lying over each other |
| `floor/no-exit` | "{floor}" has no door to the outside | at least one door to the outside |
| `room/no-door` | "{name}" has no door or opening to another space | a door, an opening or an open side to another space |
| `room/no-route-out` | "{name}" has no route to a door to the outside | a route through doors and openings to a door to the outside |
| `room/no-route-to-door-out` | "{name}" has no route to a door to the outside, nor to a door into a space that is not drawn | a route to a door to the outside, or to the door into the space not drawn |
| `opening/to-undrawn-space` | A door from "{name}" leads to a space that is not drawn as a room | a room, or the outside, on the far side |
| `opening/door-out-above-ground` | Where a door from "{name}" leads, {height} m above the ground, was not checked: it is not taken as a way out | a way out at ground level, or a stair down to one |
| `opening/below-ground` | The {window} in "{name}" lies wholly below the ground: its top is {depth} m under the ground level the site states (partly: its sill, threshold or foot) | a door or window above the ground outside, or a light well or an outside stair in front of it |
| `plan/setback-short` | The building is {distance} m from the {east} boundary; you asked for {set-back} m ({set-back} m is assumed for you, to confirm, for one the site marks assumed) | {set-back} m from it, the set-back the person asked for from that edge, the street edges or every edge: their own figure, not a code's |
| `plan/over-boundary` | The building reaches {distance} m over the {east} boundary, out of the plot | the building inside the plot's boundary |
| `room/stair-out-of-line` | The stair "{name}" on "{floor}" does not lie over "{room}" on "{floor}", so it does not join the two floors | the stair room over the one on the floor below |
| `room/lift-out-of-line` | The lift shaft "{name}" on "{floor}" does not lie over "{room}" on "{floor}", so the shaft is out of line | the shaft over the one on the floor below |
| `room/stair-shifted` | The stair "{name}" on "{floor}" is {1.20 m east} of "{room}" on "{floor}" below it: it stands from {(x, y) to (x, y)}, the one below from {(x, y) to (x, y)} | the stair room over the one on the floor below, or marked overhang "meant" where it is moved on purpose |
| `room/lift-shifted` | The lift shaft "{name}" on "{floor}" is {0.60 m north} of "{room}" on "{floor}" below it: it stands from {(x, y) to (x, y)}, the one below from {(x, y) to (x, y)} | the shaft over the one on the floor below, or marked overhang "meant" where it is moved on purpose |
| `opening/too-small-to-pass` | An opening from "{name}" is too small for a person to get through, so it is not a way through | at least {width} m wide or {height} m high, or a sill no more than {sill} m above the floor: Grid's own size for a person to get through, not a code figure |
| `opening/narrow-pier` | {thing} leaves a narrow pier of wall beside the opening before it | a pier of wall between two openings of at least 300 mm, or openings that touch |
| `opening/head-near-floor-above` | {thing} has its head close to the floor above | at least 150 mm of wall between the head of an opening and the floor above |
| `opening/set-too-deep` | {thing} is set deeper in its wall than its frame has room for, so it is drawn set inside | a set no deeper than the wall less its frame, measured from the outside face |
| `opening/floor-not-on-wall` | {thing} names a floor its wall does not stand on, so its sill is read from the wall's own floor | floor naming one of the floors its wall stands on: its own, or one it rises through |
| `opening/between-levels` | {wording} | floors no more than {step} m apart, Grid's own size for a step and not a code figure, or a stair between them |
| `opening/between-homes` | {wording} | each home left through its own front door, never through another home |
| `opening/into-closed-court` | {wording} | a way on from that space to the open air, or another door to the outside |
| `room/too-small` | "{name}" is under {minimum} m² | the figure used here, at least {minimum} m² ({basis}, status {status}); this check's figures were read for {kinds} |
| `room/no-escape-opening` | "{name}" has no window or door to escape through | a window or door to the outside that someone can climb through |
| `room/escape-window-too-small` | The window of "{name}" is too small to escape through | the figures used here, at least {area} m², {width} m wide, {height} m high ({basis}, status {status}); a window someone can climb through when no figure applied; this check's figures were read for {kinds} |
| `room/escape-window-too-high` | The window of "{name}" is too high to escape through | the figure used here, a sill at most {maximum} m above the floor ({basis}, status {status}); a lower sill when no figure applied; this check's figures were read for {kinds} |
| `floor/not-checked-no-stairs` | The way out of "{floor}" was not checked: no stair joins it to the ground floor | a stair joining it, through the floors between, to the ground floor |
| `floor/not-checked-way-out-not-drawn` | The way out of "{floor}" was not checked: its only door out leads to a space that is not drawn | the space beyond its doors drawn as a room, or a door to the outside |
| `floor/not-checked-rooms-not-drawn` | On "{floor}", these rooms could not be drawn, so they and what rests on them were not checked: "{room}", … | rooms that can be drawn |
| `floor/not-checked-doors-not-drawn` | On "{floor}", {this window, these doors, these doors and windows} could not be drawn, so {it, they} and what rests on {it, them} were not checked: "{id}", … | {a window, doors, doors and windows} that can be drawn |
| `floor/not-checked-door-swings` | On "{floor}", {count} doors state no swing, so whether they open clear was not checked: {doors} | the hinge ("start" or "end") and the swing ("left" or "right") of each door that swings or folds; a sliding, pocket, roller or garage door ("kind") needs neither |
| `floor/sketch-drawn-only` | On "{floor}", the sketch is drawn only: {count} sketch items, not measured or checked, and never taken as a wall or a room | nothing: a sketch is for the drawing. A part Grid understands is written as one: a wall, a room, a door, a fixture |
| `floor/not-checked-no-use` | On "{floor}", room sizes were not checked in rooms with no use stated: {count} | a use on every room (bedroom, living, dining and so on) |
| `plan/not-checked-sizes-for-place` | Room sizes were not checked: the figures here are from US model codes, and this plan is for {place} | figures for the place, looked up and given to the check |
| `plan/not-checked-escapes-for-place` | Escape openings were not checked: the figures here are from US model codes, and this plan is for {place} | figures for the place, looked up and given to the check |
| `plan/not-checked-sizes-for-building` | Room sizes were not checked: the figures here were read for homes (houses and flats people live in), and the plan says this is {an office} | figures read for {an office}; the ones here were read for homes (…) |
| `plan/not-checked-escapes-for-building` | Escape openings were not checked: the figures here were read for homes (houses and flats people live in), and the plan says this is {an office} | figures read for {an office}; the ones here were read for homes (…) |
| `floor/not-checked-sizes-for-building` | On "{floor}", room sizes were not checked: the figures here were read for homes (houses and flats people live in), and the plan says this floor is {a shop} | figures read for {a shop}; the ones here were read for homes (…) |
| `floor/not-checked-escapes-for-building` | On "{floor}", escape openings were not checked: the figures here were read for homes (houses and flats people live in), and the plan says this floor is {a shop} | figures read for {a shop}; the ones here were read for homes (…) |
| `floor/not-checked-above-escape-storeys` | On "{floor}", escape openings were not checked in bedrooms: the figures here cover bedrooms up to the third storey: {count} | figures for escape from bedrooms above the third storey, which these checks do not carry |
| `floor/loft-in-roof` | {thing} is read as a loft under the roof of the floor below it | a floor over a sloped roof standing at or over its ridge, or under it as a loft |
| `floor/in-roof-below` | {thing} stands inside the roof of the floor below it and is not read as a loft under it | a floor inside a sloped roof below it stating no roof of its own, with its walls under that roof, or standing at or over the ridge |
| `floor/facade-part-misplaced` | {thing} has a part of its facade with no place to stand | a fascia, sign band, pilaster, stall riser or louvre whose width, round its at point, takes in the outside walls on the side it names, and a chimney whose top is above its foot |
| `floor/below-flood-level` | {Floor "Car park"} finishes below your own flood level: {its floor at -2.95 m is 2.35 m below "Base flood elevation" at -0.60 m} | the finished floor at or above the flood level you gave, or the floor known to stand below it |
| `floor/roof-not-drawn` | {thing} has a roof that is not drawn | a roof over a floor whose walls close round some floor, with nothing over it |
| `floor/slab-in-storey` | {thing} has its slab inside the storey of a floor below it | a slab that stands at or over the top of the rooms under it |
| `floor/vault-misplaced` | {thing} has a dome or a barrel vault with no place over its room | a dome or a barrel vault over a room of its floor, a dome inside its room, rising from its springing to its crown |
| `floor/tower-misplaced` | {thing} has a tower that does not rise past its roof | a tower whose top is higher than the roof where it stands |
| `floor/not-checked-way-out-host` | The way out of "{floor}" was not checked: its door was taken as a way on into the host building's circulation, which is not drawn | the host building's circulation drawn as rooms, as far as a way out |
| `floor/roof-over-misplaced` | {thing} has a roof over a part of the floor that is not there | a roof whose over names rooms of its own floor, or an outline over some of the floor's walls |
| `floor/roof-part-misplaced` | {thing} has a canopy or a brise-soleil with no outside wall to stand out from | a canopy or a brise-soleil whose width, round its at point, takes in the outside walls on the side it names |
| `floor/height-past-next` | {thing} states a clear height that, with the slab over it, runs past the floor over it | a clear height no more than the floor-to-floor less the slab of the floor over it |
| `floor/wall-heights-differ` | {thing} has walls that state another height than the floor does | a storey's height stated once: on the floor, or on its walls |
| `floor/dormer-misplaced` | {thing} has a dormer that does not stand on one slope of its roof | a dormer whose front stands on one slope of the roof, higher than the roof there, running back up that slope inside the roof |
| `floor/set-back` | {thing} is a part floor, set back from the floor below it | a floor's outline over the floor below it, or marked overhang "meant" where it is a part floor on purpose |
| `floor/split-level` | {thing} is a half level up beside the floor it steps from: a split level | each half level at the elevation meant, beside the floor it steps from, or marked overhang "meant" |
| `floor/no-stair` | "{floor}" stands above the ground, and nothing joins it to the ground floor: no room on it is used as a stair or a lift, and the plan states no stair to it | a stair joining it, through the floors between, to the ground floor |
| `floor/gap-under-slab` | {thing} stops short of the slab of the floor over it | walls that meet the slab of the floor over them: their top at that floor's level less its slab |
| `floor/walls-past-floor` | {thing} has walls that rise past the floor over it | walls that stop at or under the level of the floor over them |
| `floor/not-checked-way-out-common-parts` | The way out of "{floor}" was not checked: it goes on through the building's common parts, which are not drawn | the common parts drawn as rooms, as far as a way out |
| `plan/not-checked-access` | What the plan marks as needing to be accessible ({count} rooms and {count} routes) was not checked: Grid holds no figure for it that a named person has confirmed | figures for the widths of doors and corridors, turning space and steps that a named person has confirmed against their source, or the person's own figures in the brief beside the plan |
| `plan/not-checked-no-rooms` | No check that looks at rooms ran: the plan has no rooms | the rooms drawn on the walls, each with the walls round it and its use |
| `plan/read-after-work` | The plan holds work: {existing, demolished and new counts}. Its sizes, areas and checks are for the building as it will be after the work | nothing: the parts to be demolished are drawn dashed and checked as they stand before the work, and grid diff --since phase lists what the work does |
| `plan/value-assumed` | The {value} of {thing} was assumed, not given or measured (or {thing} was assumed, for a whole part) | the person's word on it: this value confirmed, or the right one |
| `plan/mark-no-part` | A mark names {thing}, which the plan does not have, so the mark is not read | a mark on a part the plan has, by its id |
| `room/taped-differs` | {The side along wall "w1"} taped in {thing} is not the length drawn | the drawing within {0.010 m} of the length taped |
| `room/spot-off-plane` | {thing} has spot levels that lie on no one plane | spot levels on one even plane, the floor Grid reads |
| `room/spot-outside` | {thing} has a spot level outside the room | every spot level on the room's own floor |
| `room/number-twice` | {label} states a room number another room states | a number of its own on each room |
| `room/rake-front` | {thing} states a raked floor along a wall that is not its own | the id of one of the room's walls as the rake's front |
| `room/rake-deep` | {thing} has more rows than its depth holds | rows that fit in the room from its front wall |
| `room/shaft-out-of-line` | The shaft "{name}" on "{floor}" is {0.90 m east} of "{room}" on "{floor}" below it: it stands from {(x, y) to (x, y)}, the one below from {(x, y) to (x, y)} | the shaft straight over the one on the floor below, or marked overhang "meant" where it is moved on purpose |
| `room/through-another-let` | {wording} | a way out through its own rooms and the common parts only |
| `plan/taped-not-measured` | A length taped in {thing} cannot be set against the drawing: {why} | a taped length that names a room the plan has, and one of its walls or two of its corners, each corner by the two walls that meet there |
| `plan/build-up-unknown` | {label} names a build-up the plan's build-ups do not hold | a build-up in the plan's build-ups, by id |
| `plan/build-up-duplicate-id` | {label} lists a build-up more than once | an id of its own on every build-up |
| `plan/build-up-thickness` | {label} is not as thick as its build-up | the part as thick as its build-up's layers added up |
| `plan/ramp-very-steep` | A ramp is very steep | a rise that a ramp of this length can climb, or a longer run |
| `plan/ramp-on-column` | A ramp runs into a column | a ramp clear of the columns of the floors it joins |
| `plan/ramp-through-wall` | A ramp runs into a wall | a ramp clear of the walls, or a door or opening where it passes through one |
| `plan/ramp-under-bay` | A parking bay stands over a ramp too close below it | the upper floor kept clear of bays where a ramp passes close under it |
| `plan/ramp-headroom` | A ramp passes too low over a parking bay | the headroom Grid keeps between a ramp's underside and a bay under it |
| `plan/ramp-end-wall` | A ramp ends at a wall with no opening | a door or opening where a ramp's end meets a wall |
| `plan/ramp-end-short` | A ramp stops short of the opening it meets | a ramp's end in the thickness of the wall whose opening it meets |
| `plan/ramp-end-overshoots` | A ramp runs on past the opening it meets | a ramp's end in the thickness of the wall whose opening it meets |
| `plan/ramp-end-off-centre` | A ramp crosses an opening off its middle | a ramp's middle line through the middle of the opening it passes |
| `plan/ramp-wider-than-opening` | A ramp is wider than the opening it passes through | an opening at least as wide as the ramp where it crosses the wall |
| `plan/ramp-end-no-floor` | A ramp ends where its floor has no room | a ramp's end on a room of its floor, or at the ground |
| `plan/ramp-past-centre` | A curved ramp is wider than twice its radius, so it crosses its own centre | a curved ramp whose inner edge goes round its centre: a radius to its middle line of more than half its width |
| `plan/bay-in-wall` | A parking bay reaches into a wall | bays clear of the walls, against their faces at most |
| `plan/bay-on-column` | A parking bay stands on a column | bays clear of the columns, against them at most |
| `plan/bay-blocks-doorway` | A parking bay stands in front of a doorway | the floor in front of every door and doorless opening kept clear of bays |
| `plan/bay-in-room` | A parking bay stands in a room that is not for parking | bays in a parking room |
| `plan/bay-outside-rooms` | A parking bay stands outside the car park | bays in a room of the floor, inside the building |
| `plan/building-in-water` | The building stands in the site's water: {12.00 m² of the footprint inside the shoreline of "lake"} | the building clear of the site's water |
| `plan/site-thing-over-water` | The site's {deck "id"} reaches over the site's water: {4.00 m² of it inside the shoreline of "lake"} | a thing over water that says whether it stands on piles |
| `plan/flows-share-door` | Flows of different kinds pass through one door | each kind of flow through doors no flow of another kind passes |
| `plan/module-too-large` | A module is too large, or too far out, for Grid to build | a module's place and its type's sizes in metres, within the largest Grid accepts |
| `plan/module-duplicate-id` | A module has an id another part of the plan has too | an id of its own on every module |
| `plan/module-unknown-floor` | A module is on a floor the plan does not have | a floor of the plan |
| `plan/module-unknown-type` | A module is of a type the plan's module types do not hold | a module type of the plan, by its id |
| `plan/module-no-inside` | A module's walls, floor and ceiling leave no room inside it | walls thinner than half the module's width and length, and a floor and ceiling thinner than its height together |
| `plan/modules-overlap` | Two modules overlap, so one of them is misplaced | modules that do not share floor |
| `plan/module-joint-narrow` | Two modules stand closer than the joint their types state | a gap at least as wide as the joint between modules |
| `plan/ramp-unknown-point` | A ramp ends at a point no spot level of the site is called | a spot level of the site with that label |
| `plan/ramp-level-only-floor` | A ramp joins a floor that holds nothing but a level | the end's own level, or the ground, stated on the ramp |
| `plan/ramp-profile-rise-differs` | The stretches of a ramp's profile do not climb the rise between its two floors | stretches whose rises add up to the difference between the two floors' levels |
| `plan/ramp-profile-length-differs` | The stretches of a ramp's profile take another length than its run on plan | a run on plan as long as the stretches of its profile |
| `plan/ramp-grade-change` | A ramp changes grade sharply at one place | a change of slope within Grid's own figure at each place, the level floors at its ends included |
| `plan/not-checked-building-kind` | What is this building? {count} rooms are written as a home's but named as no home's room is, such as "{name}" and "{name}", and the plan states no kind of building | the kind of building, stated for the plan or for each floor |
| `plan/site-thing-under-building` | The site's {kind "id"} stands under the building: {it stands inside the footprint} | the site's things outside the building's footprint |
| `plan/site-thing-past-boundary` | The site's {kind "id"} reaches {4.00 m} past the plot's boundary | the site's things inside the plot's boundary |
| `plan/site-canopy-over-building` | The canopy of the site's {tree "id"} reaches over the building: {3.01 m² of the crown over the footprint} | a tree's canopy clear of the building, or the overlap known |
| `plan/column-in-opening` | {label} stands in an opening | every column clear of the doors and windows in its wall, against their jambs at most |
| `plan/column-in-partition` | {label} has a partition drawn through it | a partition stopping at a column, or passing beside it |
| `plan/column-in-item` | {label} stands in an item | every column clear of the items on its floor, against them at most |
| `plan/column-overlap` | {label} stands in another column | columns clear of each other, against each other at most |
| `plan/trace-left-out` | {thing}'s trace image is left out of every view: {why} | a PNG or JPEG picture inside the project folder, named at {place} by its path from that folder |
| `plan/column-too-large` | A column is too large, or too far out, for Grid to build | a column's size and place in metres, within the largest Grid accepts |
| `plan/column-duplicate-id` | A column has an id another part of the plan has too | an id of its own on every column |
| `plan/column-unknown-floor` | A column stands on a floor the plan does not have | a floor of the plan |
| `plan/column-through-floor` | A column rises through a floor that is not above its own, so it stands on its own floor only | through naming a floor above the column's own, from the plan's floors |
| `plan/grid-unknown-floor` | A structural grid names a floor the plan does not have | floors of the plan, by id |
| `plan/bay-too-large` | A parking bay is too large, or too far out, for Grid to build | a bay's size and place in metres, within the largest Grid accepts |
| `plan/bay-duplicate-id` | A parking bay has an id another part of the plan has too | an id of its own on every bay |
| `plan/bay-unknown-floor` | A parking bay is on a floor the plan does not have | a floor of the plan |
| `plan/bay-number-repeated` | Two parking bays on one floor have one number | a number of its own on each bay of a floor |
| `plan/bays-overlap` | Two parking bays overlap, so the floor holds fewer bays than it counts | bays that do not share floor |
| `plan/ramp-too-large` | A ramp is too large, or too far out, for Grid to build | a ramp's width, slope and middle line in metres, within the largest Grid accepts |
| `plan/ramp-duplicate-id` | A ramp has an id another part of the plan has too | an id of its own on every ramp |
| `plan/ramp-unknown-floor` | A ramp joins a floor the plan does not have | from and to naming floors of the plan |
| `plan/ramp-same-floor` | A ramp starts and ends on one floor | from and to naming two different floors |
| `plan/ramp-no-rise` | A ramp joins two floors at one level, so it has no slope | the two floors' levels in metres, one higher than the other |
| `plan/ramp-no-run` | A ramp's middle line has no length, so it has no slope | a middle line from the ramp's edge on one floor to its edge on the other |
| `plan/ramp-slope-differs` | A ramp's stated slope is not the one its levels and its run give | a slope that matches the rise between the two floors over the ramp's length |
| `plan/building-duplicate-id` | A building is listed more than once | an id of its own on every building |
| `plan/building-unknown-floor` | A building names a floor the plan does not have | floors of the plan, by id |
| `plan/building-floor-in-two` | A floor is named by two buildings | each floor in one building at most |
| `type/unknown` | {thing} names a type the plan's types do not hold | a type in the plan's types, by id |
| `type/duplicate-id` | {thing} lists a type more than once | an id of its own on every type in a list |
| `type/wrong-part` | {thing} names a type it does not take | a wall type on a solid wall, a door type on a door and a window type on a window |

### Words Grid does not read

A plan with a field Grid does not know, or a room use it does not know, is still read: without
that field, and with that room's use not stated. Each is a line worth a look, about the part it
is on, with the nearest word Grid knows when one was most likely meant: `thick` on a wall gives
`plan/unknown-field`, whose `found` and `fix` name `thickness` ("Did you mean "thickness"?"). A
use is read whatever its capitals, so `Bedroom` is `bedroom` and gives no line; and a word that
plainly means a use is read as it (CNT-5, `USE_WORDS` in the plan format), so `WC` is `toilet` and
gives no line. No word is read as `bedroom`, `living` or `dining`, the uses the figure checks look
at: `lounge` gives a line that suggests `living`. A plan with no
walls, rooms or openings, `{}` among them, gives `plan/empty`. A field name or a use that breaks
the text rule (MSG-9) is never repeated: the line says it is not. The fields each part has are
read from the format itself (`readingNotes` in `@ongrid/floorplan/types/reading`), so a field
added to the format is never named as unknown.

A code is never reused for another meaning. Until the drawing's checks give their figures as
data, `found` for a problem in the drawing is the check's own sentence, and figures are in it.

## What each check looked at

`coverage` has one entry for each check Grid has (MSG-2), in the order of `checks`, the plan
checks first, then the figure checks, whether it ran or not:

| Field | What it holds |
|---|---|
| `ruleId`, `title` | The check, as in `checks`. |
| `looksAt` | What it looks at: `floor`, `room`, `door` (doors and openings) or `edge`, the edges of the plot's boundary, by number as text (`"1"`, BRF-3), on `floor` `""`. |
| `lookedAt` | The parts it looked at, by floor: `{ floor, ids }`, the ids sorted. |
| `lookedAtCount` | How many parts that is. |
| `skipped` | The parts it did not look at, by floor and reason: `{ floor, ids, reason, why }`. `floor` is `""` for the whole plan. |
| `skippedCount` | How many parts that is. |
| `findings` | How many findings it gave. |
| `readFor` | Only on a figure check that looked at something: the kinds of building its figures were read for, as `["homes"]` (COD-2). |
| `uses`, `buildings` | Only on a figure check: the room uses it looks at, as `["bedroom"]`, and the kinds of building it runs in, as `["home"]` (CNT-5). It runs too where the plan does not say what kind of building it is. |
| `wholeRooms` | Only on a figure check that looked at a room with zones (CNT-8): each such room as `{ floor, room, use, zone }`, the use the check applied to the room as a whole, and the zone it read that use from (`null` for the room's own). |

A check that looks at rooms has every room of the plan under `lookedAt` or under `skipped`,
so a record with no findings says what it is: these parts were looked at and nothing was
found in them. A `reason` is one of:

| Reason | Why |
|---|---|
| `no_place` | no place is stated, so no figure was applied |
| `kind_not_said` | rooms written as a home's are named as no home's room is, and the plan does not say what kind of building this is, so no figure was applied (ARE-85) |
| `not_for_building` | the figures were read for homes (houses and flats people live in), and the plan says this is {an office}: the plan, or that floor, is a kind of building the check does not run in (CNT-5) |
| `no_figures_for_place` | no figures for the place the plan is for: the ones here are from US model codes |
| `no_rooms` | no rooms on the floor |
| `cannot_be_drawn` | could not be drawn |
| `waits_for_part` | beside a part that could not be drawn: held until it can be (MSG-5). Its finding is under the floor's `held` |
| `no_stairs` | on a floor Grid cannot follow down to the ground floor |
| `way_out_not_drawn` | the floor's only door out leads to a space that is not drawn |
| `alone_off_ground` | the only room on a floor off the ground, reached by a stair the plan does not draw |
| `above_escape_storeys` | above the third storey, where the figures here stop |
| `no_ground_level` | the plan states no ground level for the site, with the `ground <m>` line and `grid_set_site ground` that state it (LVL-4: the check of doors and windows below the ground; ARE-62) |
| `no_building_outline` | the building has no outline to measure from (BRF-3: the distances to the plot's boundary) |
| `boundary_not_closed` | the boundary is not one closed shape (BRF-3) |
| `no_use` | no use stated |
| `use_not_covered` | the check is not about rooms of its use: only bedrooms are checked for escape, and only bedrooms, living and dining rooms for size |
| `part_of_room` | a zone (CNT-8), looked at as part of its room, with its use: the size and escape checks and the route checks look at the room as a whole |

Every reason but `use_not_covered` and `part_of_room` is something the check could not look at. Where a whole
floor or plan was skipped for one of those, a `not-checked` line says so too; `coverage` holds
the rest, room by room. `grid check` prints the count of rooms looked at by at least one check
beside the count of lines, then each check with what it looked at and skipped; `grid_check`
returns `coverage` and says the same counts in its text.

## Units, and what each field is

The data of every answer is in metres, square metres and degrees, whatever `units` the plan shows
its text in (CMD-71). `units=ft-in` changes the words of an answer's text, never a number in its
data: a length of 3 feet 3 inches reads `3.3` in the data (about) and "3'-3\"" in the text. Each
tool's output schema, as `grid_help` gives it, opens by saying so, and describes every field,
with its unit where it is a number: `{ "area": { "type": "number", "description": "An area. In
square metres." } }`. A figure whose unit depends on the tool (a total, a value, a count of
things or a length) says which in its words. The words are kept in one table,
`packages/cli/src/mcp/outputFields.ts`, and a test fails when a tool answers with a field the
table does not describe, or describes a number without saying how it is counted. The short tool
list carries no output schema, so the words cost it nothing. This page is also the resource
`grid://docs/result-contract`.

## Numbers and their state

Every area Grid gives carries a state (MSG-2, lab AA-12, AC-9), one of:

- `proven`: every room it is made of was measured, and nothing in the drawing questions them.
  A sum of no rooms is 0, and proven.
- `not-proven`: a room it should hold could not be measured, or the drawing questions a room's
  outline (`room/not-enclosed`, `room/space-mismatch`, `room/overlap`, `room/overlap-unknown`,
  `room/inside-no-host`, `room/zone-not-in-room`). It names those rooms.
- `not-looked-at`: nothing it would be made of could be measured. A room that cannot be drawn
  has no area (`net: null`), never 0.

`grid_areas` gives each room its `state` and `doubts` (the codes above), and `states` for each
figure of each floor (`net`, `byUse`, `circulation`, `grossInternal`, `grossExternal`) and for
each total (`net`, `circulation`, `grossInternal`, `grossExternal`, `circulationShare`,
`netToGross`). Each holds `state`, `leftOut` and `notProven`, the rooms as `{ floor, id, name }`.
A total that left a room out names it, in `leftOut`, in its text ("not proven: leaves out
"Kitchen", which could not be measured") and in a note. The CSV has a `state` column.

## The place

The figure checks apply figures from building codes, and a figure holds only where its code
does (COD-3). The plan states where it will be built in `site.country`
([plan-file.md](plan-file.md#the-place)); `grid check --country` and `grid_check`'s `country`
name another for one check, and that one is used. A place is a country's name or its two- or
three-letter code (ISO 3166-1) on Grid's list (`packages/floorplan/src/types/places.ts`), in any
case, with spaces round it: `US`, `usa`, ` United States ` and `U.S.A.` are one place. Anything
else is refused, by the argument or the field and never by the text: `the moon` given as
`country` is refused (exit code 2 from `grid check`, an error result from the tool), and in a
plan file it is left out with a `plan/value-left-out` line at `site.country`, the rest of the
site kept. Every word a report says about the place is Grid's own name for it, from the list.

- **The US.** The figure checks run on the figures carried here, from US model codes.
- **Another place.** No carried figure is applied; a check runs on figures looked up for the
  place, and `plan/not-checked-sizes-for-place` and `plan/not-checked-escapes-for-place` say
  which did not run, naming the place from the list.
- **No place stated.** No figure is applied (lab W-12): neither figure check runs, `place` is
  `null`, and `withoutPlace.usLines` counts the lines the US figures would have given. Their
  `coverage` skips every room with the reason `no_place`. No line is added for it, so the short
  report of a small plan still fits (see below); the first line after the label says it.
  `withoutPlace: "us-figures"` (or `WITHOUT_PLACE` in `packages/rules/src/checks/place.ts`)
  applies the US figures to a plan that states no place, as before COD-3, with `place.from`
  `assumed`.

- **The place and the kind of building.** A figure applies only where both hold: the place is
  one Grid carries figures for, and the building (or its floor) is a kind they were read for, or
  the plan does not say (CNT-5). Each says so its own way: the place in the line after the
  label and in `place`, the kind of building in its own `not-checked` lines
  (`plan/not-checked-sizes-for-building`, …) and the coverage reason `not_for_building`. The US
  stated for an office gives "Place: United States, from the plan; no figure was applied: its
  figures were read for homes, and the plan says this is an office." and the two
  `…-for-building` lines; no place stated for an office gives the no-place line and the same two.

The first line of every report after the label says the place and the figures applied:
"Place: United States, from the plan; figures from US model codes, read for homes." ("from
--country" in `grid check`, "from the country argument" in `grid_check`), or "Place: Spain, from
the plan; Grid carries no figures for it, so none was applied.", or with no place "No place is
stated, so no code figure was applied. State it in the plan
as site.country, or give --country."

## Taped against drawn

A plan may keep the lengths taped on site in `taped` (HND-11, lab WR-14;
[plan-file.md](plan-file.md#lengths-taped-on-site)). Every run sets each one against the drawing:
`grid check` and `grid_check` print the table after the notes, and the answer of every change to
the plan (the edit tools, `grid edit`, `grid_write_rooms`, `grid write`) prints it too, at most 12
rows, the ones that differ first. A row in `taped` (the record's, and `taped` in `grid_check`'s
and every change's receipt, empty there for a plan that keeps none) holds:

| Field | What it holds |
|---|---|
| `index` | Its place in the plan's `taped` list, from 0 |
| `id` | The plan's id for it, or null |
| `room`, `roomName`, `floor` | The room it was taped in, its name and its floor |
| `what` | `side` (along one wall) or `corners` (corner to corner); WRT-107: `height`, `angle`, `outside` (a side along its wall's outside face) or `faces` (an overall) |
| `kind` | WRT-107: `length`, `diagonal`, `height`, `angle` or `overall`, stated or read from what it names |
| `unit` | WRT-107: the unit it was read in (`m`, `cm`, `mm`, `ft-in`, `deg`), or null |
| `walls` | The side's wall, or the four walls that name its two corners; an angle's two, an overall's two, a height's none |
| `outsideFaces` | Only for an overall: whether each face is its wall's outside one |
| `taped` | The length taped, in metres; an angle in degrees |
| `drawn` | The same length on the drawing's inside faces, or null when it cannot be measured |
| `off` | Drawn less taped, positive when the drawing is longer; null with no drawn length |
| `within` | How far apart they may be and agree: the taped length's own `tolerance`, else `tapedAgree` (0.01 m); an angle's `tapedAngleAgree` (0.5 degree) |
| `state` | `agrees`, `differs` or `not-measured` |
| `missing`, `missingWalls` | Only when not measured: `bad-length`, `no-room`, `no-wall`, `not-the-rooms`, `no-corner`, `not-drawn`, `not-parallel` (an overall's faces) or `no-outside` (a wall with no outside face on the floor's outline), and the walls it is about |

A row that differs is also a line, `room/taped-differs`, and one that cannot be measured is
`plan/taped-not-measured`; both are worth a look. A row that agrees is no line.

## The firm's own standards

A firm keeps its own figures, such as corridors at least 1.5 m, in `firm-standards.json` beside
the plan ([firm-standards.md](firm-standards.md)). `grid check` and `grid_check` read it, measure
the plan for each standard by the same measures as the use indicators (CNT-13) and the net area
(ARE-9), and give a line for each part short of the firm's figure (COD-8):

- **A finding with a `firm/` code**, after the code figures' findings and before what was not
  checked. It counts in `count`, `counts.finding` and `problems`, as every finding does. Its
  `needed` is "the firm's figure used here", from the file, "the firm's own and not from any code
  or standard"; its `firm` holds that figure. It never has `figures`, and the firm's figures are
  never in the record's `figures`, `checks` or `basis`.
- **Under its own heading.** Every report sets the firm's lines under "The firm's own standards
  (N), from "firm-standards.json": the firm's own figures, from its file beside the plan: not
  from any code or standard, and not tied to a place, so they are set against the plan wherever
  that file is." The count says how many findings are the firm's ("2 findings of the firm's
  own"; "3 findings, 2 of them the firm's own"). With no other finding, "No findings outside the
  firm's own standards." A file whose standards gave no note is one line that says it was read.
  The full report lists each standard: "the firm's figure used here is at least 1.5 m", the
  parts it was set against and how many are short of it.
- **Not tied to a place.** The firm's figures are set against the plan whatever place it states,
  or none (COD-3): with no place, the code figures are not applied and the firm's still are.
- **A file Grid cannot read** is one `firm/not-read` line, `not-checked`, about the plan, whose
  `found` says where the file is wrong and never repeats its text; the record's `firm.read` is
  `false`. The plan is checked as without the file. A file that is a link out of the project is
  refused as the seen marks beside the plan are.
- **No file, no change**: a plan with no firm's file gives the record and the reports as before.

## The short report, and seen notes

`grid check` and `grid_check` print a short report by default, sized to the plan (MSG-10): the
label first, then the place (COD-3); the lines, each with what was found and needed and the fix; the figures those
lines used, each as the figure used here with its document, edition, clause and status; what
each check looked at, in counts (the rooms looked at by at least one check, each check's count,
and the parts it could not look at, with the reason); and one line on what the whole report
adds. A check that looked at nothing still says "Nothing was checked for …". `grid check --full`
and `grid_check` with `full: true` add the checks run, every figure the checks applied, each
check's parts one by one, and what these checks never look at (`limits`). The data is the same
either way: `grid check --json` gives the whole check, and `grid_check`'s data keeps `coverage`
and `limits`. For the lab's 62.65 m² flat, which states no place, the short text is 1,224 bytes
from `grid check` and 1,207 from `grid_check`, 947 and 932 without the line saying the plan
states no ground level (LVL-4); with the US stated it is 1,265 from `grid check`, 988 without
that line (`packages/cli/src/command/__tests__/shortReport.test.ts`). The figure checks that did
not run because no place is stated are said together in one line of the counts, and when every
check that used figures read them for one kind of building, the place line says it.

A person can set a note aside as seen, with a reason and the name or role they give, through
`grid check --seen <n> --reason <text> --by <name>` or `grid_mark_seen`. A seen note is never left
out and never called dealt with: it is listed under "Seen", with its reason, who marked it and
the day, and the count of lines says how many are seen. The mark is keyed to the note (its
`code`, `thing` and `also`) and to the content of the parts it is about: the thing and the
`also` ids, a room with the walls of its outline, an opening with its wall, a floor with
everything on it, and the whole plan for a line about the plan that names no part. When one of
them changes, the mark no longer holds and the line is listed with the others again, saying it
was seen before and which part changed since. A line for several rooms (`each`, MSG-5) is one
note: its thing is the first room and `also` names the others, so the mark holds every room with
its outline. A mark made on one of those rooms' notes, or on the line when it named other rooms,
finds the line but never holds: the line is back, naming the rooms that joined or left. Marking
or unmarking the line replaces such a mark.

A part's content holds the plan's own `marks` that name it ([where a value came
from](plan-file.md#where-a-value-came-from), WRT-6), so a change to one brings its note back.
A seen mark is not one of those marks: they are in the plan, and seen marks only beside it. A
part can have several notes of one code, one for each value the plan marks assumed
(`plan/value-assumed`); a seen mark made while its note shared its `code`, `thing` and `also`
with another keeps the note's `message` as well, and holds only for that note. A mark without
one holds no more once another note joins its own, and the notes are listed as new.

The marks are kept beside the plan, in `<plan>.seen.json` (`plan.seen.json` beside
`plan.json`), read and written only through the project's resolver. No export, sheet or drawing
reads them. A file that is there and cannot be read is said in the report, every note is then
listed as new, and no mark is written over it.

```json
{
  "version": "1",
  "marks": [
    {
      "code": "room/too-small",
      "thing": { "kind": "room", "id": "bed2" },
      "also": [],
      "parts": [{ "kind": "room", "id": "bed2", "hash": "…" }, { "kind": "wall", "id": "w3", "hash": "…" }],
      "reason": "A box room, kept small on purpose",
      "by": "Owner",
      "at": "2026-11-22T10:00:00.000Z"
    }
  ]
}
```

In `grid_check`'s data, a line with a mark carries `seen`: `{ state, reason, by, at }`, `state`
`seen` while the mark holds, and `back`, with `changed` (each part as `{ kind, id }`), when one
of its parts changed since. `seenCount` is how many lines are seen, `marksFile` the marks file
in the project, and `marksProblem` why it could not be read, or null. `grid check --json` gives
the same as `seen` (`file`, `problem`, and `states`, one per line of `result.lines`) once a line
has a mark or the marks file cannot be read, and `marked` after `--seen` or `--unseen`; a plan
no one has marked gives the same JSON as before.

A mark made from a check given a country keeps it, as its code, in `country` (MSG-29); a mark
without one was made from a check counted by the plan's own place. Each change to the plan and
`grid_diff` count the report again for each mark's country, on the version before and the plan
after, and give in `seenNew` each note whose mark held before and holds no more after: `number`
(the note's number in that country's report after the change), `code`, `thing` (`{ kind, id }`),
`country` (null for the plan's own place), `by`, `at`, `reason`, `changed` (each part as
`{ kind, id }`) and `text`, the line the answer prints. A note the change took away is gone, not
new again, and is not listed. A change written to another file (`out`) lists none: the marks stay
beside their own plan. `seenNew` is empty when no mark came back.

## Refusals

A plan is refused when it is not JSON, not a JSON object, holds an unfinished git merge, or
does not fit the plan format at its top level (a version Grid does not read, a list of parts
that is not a list).

- In the record: `read: false`, and one `refused` line for each place the format refuses,
  with the part it is in when its id can be read, the place (`walls[2].thickness`) and what
  the format wants there. A refusal never repeats the text it found: that text is someone
  else's.
- `grid` commands: exit code 1 and one line on standard error that starts `grid: `. A wrong
  command line is exit code 2.
- The tool server: a refusal is a tool result marked as an error (`isError: true`) with one
  line of text. That holds for every tool and every reason: arguments that are not an object,
  an argument the tool does not take, a value out of range, a plan that is not there, a plan
  the format refuses, a change that would break the drawing. JSON-RPC errors are kept for a
  request that is malformed: text that is not JSON (-32700), JSON that is not a request
  (-32600), a method the server does not have (-32601), a tool the server does not have and
  bad parameters to the protocol itself (-32602), and a protocol version Grid does not speak
  (-32022). `packages/cli/src/mcp/__tests__/contract.test.ts` holds the server to this.

A fault inside a part refuses nothing (MSG-6). The plan is read part by part, with the
format's own rules, and each wall, room, opening, floor and fixture that cannot be read as
written gets a line by its id (or, with no id that can be read, its place) and its place in
the file:

- `plan/read-as-meant` (`worth-a-look`): a number written as text (`"2.5"`, `"0.9 m"`),
  `"true"` for true, a word that differs from one the format knows only in its capitals or
  spaces (`"Exterior"`), a whole number where an id goes. It is read as meant.
- `plan/value-left-out` (`worth-a-look`): a value the format cannot read in a field the part can
  do without. The field's default is used, or the field is read as not stated; the line says
  which. A unit other than metres is read so: every length is read in metres.
- `plan/part-left-out` (`left-out`): a value the part cannot do without that cannot be read. The
  part is left out of every view, measure and export, and a room or opening that rests on a wall
  left out is left out with it (`room/broken-wall`, `opening/broken-wall`, naming the wall).
- `NaN`, `Infinity` and a number with a decimal comma inside an object (`"offset": 3,45`) are
  not JSON. They are read as a value that is not there, at their place, and the line names
  them for what they are. A comma inside a list is JSON, so `[4,6,3,3]` for a point is read as
  four numbers, and the line says a decimal comma most likely split them.
- Ids are unique across the whole plan. A blank id (`plan/blank-id`) and an id that differs
  from an earlier one only in capitals or spaces (`plan/similar-id`) leave the part out; the
  earlier keeps its id, in the order walls, rooms, openings. Of two parts with one id, only the
  clash is left out (`plan/id-clash`): a wall keeps its id, since rooms and openings name walls,
  and otherwise the first in the order walls, rooms, openings, fixtures does. Two walls with one id are both left out (`plan/duplicate-id`): a room that
  names it could mean either. The lines name both parts, and `plan/id-clash` and
  `plan/duplicate-id` an id to rename one to.

### The error record

Every refusal also comes as a record, so a program reads why without parsing the sentence
(MSG-40): on the tool server as `structuredContent.error` beside the one line of text, and from
a `grid` command run with `--json` as `{ "error": ... }` on standard output, beside its line on
standard error and its exit code. `tools/list` gives no output schema, so the record is never
held to a tool's answer schema.

| Field | What it holds |
|---|---|
| `code` | Always there, `<thing>/<what>`. Match on it, never on `message`. A refusal with a code of its own keeps it (rooms text's `rooms/syntax`, a drawing's `drawing/not-read`, a scan's `scan/…`); any other gets the code of its kind, below. A code you do not know is a refusal all the same. |
| `message` | The refusal's text, word for word: the same as the text block or the line after `grid: `. |
| `line` | The line, from 1, of the rooms text or file the call gave that the refusal is about; `null` when it is about none. |
| `ids` | The parts of the plan the message names by id, in its order, each once: the part asked about, or the nearest ones it offers. A room may be named by its name where the message names it so. |
| `fix` | What to do: the message's own instruction when it gives one, else its code's, below. |
| `retryable` | `true` only when the same call, sent again unchanged, may succeed: a plan another change held (`call/busy`). Every other refusal needs a different call, a changed plan or something installed. |

These codes are refusals', not a result line's, so they are not in the code table above.

| Refusal code | When | Fix when the message gives none |
|---|---|---|
| `call/arguments` | The call's arguments: not an object, one the tool does not take, a required one left out, a value it cannot read | Change the argument the message names to what the tool's input schema takes |
| `call/usage` | A `grid` command line the command does not take (exit code 2) | Run the command with `--help` for its options |
| `call/refused` | The tool or command refused the request as asked, for a reason of its own | Change the call as the message says |
| `call/not-in-plan` | A floor, room, opening, wall or other part named that the plan does not have | Name a part the plan has: the message lists the nearest |
| `call/no-plan` | No plan file named, and no `plan.json` in the project | Write a plan first, or name the plan file |
| `call/plan-not-read` | The plan file is not there, or cannot be read as a plan | Run `grid_check` on it: it says what the format refuses, and where |
| `call/path` | A path outside the project folder | Name a file inside the project folder |
| `call/revision` | `based_on` names a revision the plan is no longer at | Read the plan again, and make the change on it with its new revision |
| `call/busy` | Another change held the plan too long; `retryable` | Send the same call again in a moment |
| `call/page` | A `page` the answer does not have | Ask for a page it has, or `whole=true` |
| `call/not-installed` | A part Grid draws or writes PDFs with is not installed | Install Grid again with its optional parts |
| `call/write-failed` | A file could not be written: its folder is missing, or it is a folder | Name a file Grid can write |
| `call/internal` | Something went wrong inside Grid | Tell Grid's makers with `grid_report_problem` |
| `edit/refused` | A change that can't be made as asked; nothing was written | Change the request as the message says |
| `edit/opening-fit` | A door or window wider than every stretch of the wall clear of its junctions and other openings, or placed past the wall's ends | Give a width no wider than the message says fits, or place it on a stretch of the wall that takes it |
| `edit/sill-above-wall` | A sill at or above the top of its wall, which leaves the opening no height | Give a sill lower than the wall's top, or raise the wall first |
| `edit/no-shared-wall` | A door or window between two rooms that share no wall | Name one room and a side to put it in, or two rooms that share a wall |
| `edit/dividing-line` | A door or window, or a wall's thickness, asked of a dividing line, which has none | Put it in a wall: a dividing line has no thickness and holds no door or window |
| `edit/curve-radius` | A room off a curved wall that would reach past the curve's centre | Give a larger radius, a shallower room or a thinner wall, within what the message says fits |
| `edit/zero-length` | A change that would leave a wall with no length | Move it less than the message says, so that every wall keeps a length |
| `edit/openings-overlap` | An opening kept where another one already is | Give a width no wider than the message says fits, or remove or move what is in the way first |
| `edit/no-inside` | A room whose walls leave it no inside | Give sizes larger than the walls round it take, as the message says |
| `edit/no-room-to-stand` | A stair or an item with no room to stand in: its room is smaller than it | Give the room the size the message says it needs, or a smaller part |

### What cannot exist, and a design choice (WRT-123)

A change refuses only what cannot exist. A design choice is made as asked and comes back worth a
look; `grid ci` fails on a contradiction, never on a choice. Each refusal and each warning names,
in metres, the figure that would fit.

| Asked | Sorted as | What Grid does | Code |
|---|---|---|---|
| A door or window between rooms that share no wall | Cannot exist | Refused, naming how far apart they are | `edit/no-shared-wall` |
| A door or window in a dividing line, or a thickness for one | Cannot exist | Refused | `edit/dividing-line` |
| A room off a curve past the curve's centre | Cannot exist | Refused, naming the depth that fits | `edit/curve-radius` |
| A wall left with no length | Cannot exist | Refused | `edit/zero-length` |
| A door or window past its wall's ends, or wider than the stretch between junctions | Cannot exist | Refused, naming the widest stretch and the width that fits | `edit/opening-fit`, rooms text `rooms/opening-fit` |
| Two openings in one stretch of wall | Cannot exist | Refused, naming the width that fits beside the kept one | `edit/openings-overlap`, rooms text `rooms/openings-overlap` |
| A sill at or above the top of its wall | Cannot exist | Refused | `edit/sill-above-wall`, rooms text `rooms/opening-too-high` |
| A room with no inside between its walls | Cannot exist | Refused | `edit/no-inside` |
| A stair or item with no room to stand in | Cannot exist | Refused, naming the room's size and what it needs | `edit/no-room-to-stand` |
| A part the drawing's check would leave out, or a stair or ramp its layout cannot lay out | Cannot exist | Refused in the check's own words | `edit/refused` |
| A room under 0.50 m inside (`grid_add_room`, a room off a curve, a side moved) | Design choice | Made as asked | warning `edit/room-narrow` |
| A door or opening wider than the new room | Design choice | Made as wide as fits between its side walls | warning `edit/door-wider-than-room` |
| A sill and height that reach above the wall | Design choice | Made as tall as fits at its sill | warning `edit/opening-above-wall`, rooms text `rooms/opening-too-high` |
| A design finding of the drawing's check (a fixture's fit, a floor set back, a stair's short going, a ramp's grade) | Design choice | Made as asked; said in the answer and by `grid check` | the check's own code |

A warning comes in the change's answer as `worthALook`, a list of `{ code, id, message }`, and as a
line of its text starting `Worth a look:`, the field `grid_place_item` gives an item's fit in. Its
message names the figure that fits and ends with how to keep the choice: list it in `accepted`
with its code and the part's id. In rooms text, `rooms/opening-too-high` is a warning of the
answer when the opening is made, and a problem only when its sill leaves it no height.

`grid_ci` gives each finding a `severity`: `fail` for a contradiction, which fails the check;
`warn` for a choice to look at, which never does; `accepted` for a design choice the plan lists in
`accepted`, which never does either, listed last and counted in neither `fails` nor `warns`
([grid ci](ci.md)).

## Receipts

What a tool that writes or changes something returns when it has done it. Each also returns
its text, which says the same.

| Tool | Receipt (`structuredContent`) |
|---|---|
| `grid_export` | `written` (the file, inside the project), `format`, `leftOut` (how many parts of the plan the file leaves out), `leftOutParts` (each of them: `kind` `wall`, `room`, `opening`, `item` or `floor`; `id`, null when the reader could not read one; `place` in the plan file, `openings[4]`, for a part left out when the plan was read, else null; `floor`, null when not known; `code`, the line that leaves it out, as `grid_check` gives it, or null), `note`, `dxfProfile` (HND-1: for a DXF, the project's profile file its layers and pens came from, `dxf-layers.json`; null for Grid's own layers and for the other formats). VEW-72: `files` (every file written, `written` and the `floors` it holds: one per floor for `floor` `all`), `sheets` (a DXF's, one per floor it holds: `floor`, `scale`, `stated`, `fits`, `fitsAt`, the largest standard scale a floor that does not fit fits at, or null; empty for the other formats). An export that would hold no wall, room or fixture is refused, and so is a DXF whose project profile is wrong. |
| `grid_sheet` | `written`, `layout`, `pages` (kind, title, floor), `leftOut`, `note`. |
| `grid_preview` | `floor`, `view`, `room` (the room framed), `note`, `highlight`, `selected`, `camera`, `revision`, `planFile`, `previewFile` (the record beside the plan, inside the project) and `shown` (false when it only read the selection and wrote nothing). It never writes the plan ([The preview, shared with the person](tool-server.md#the-preview-shared-with-the-person)). |
| `grid_mark_seen` | `written` (the marks file, inside the project), `line` and `code` (the note marked), `unmarked` (true when a mark was taken off), `mark` (`reason`, `by`, `at` and `parts`, each `{ kind, id }`; null when `unmark` found none). It never writes the plan. |
| `grid_write_brief` | `written` (the brief file, inside the project; null when `brief` was left out and nothing was written), `file` (the brief file), `planDrawn` (false before the plan is written), `problem` (why the brief there can't be read, or null) and `lines`, each line of the brief as below. It never writes the plan. |
| `grid_change_opening`, `grid_move_room_side`, `grid_mirror`, `grid_merge_rooms`, `grid_split_room`, `grid_add_room`, `grid_stretch`, `grid_rename_room`, `grid_square_scan` | `written` (the plan's path in the project, never the full path), `changed` (each change in words), `verdict` (the plan before and after), `drawingProblems` and `toLookAt` (the record's `count`), each `before` and `after`, `doors` (each door that now joins other rooms), `guessed` (what the request left open and Grid chose), `couldNotKeep` (what the change could not keep as it was), `brief` (`file`, `problem`, `lines`: the brief beside the plan against the plan as changed), `taped` (each length taped on site against the plan as changed, as in "Taped against drawn"; empty when it keeps none, HND-11) and `seenNew` (each note set aside as seen that the change made new again, MSG-29, see "The short report, and seen notes"). `grid_rename_room` adds `checks`: the ids of the figure rules that now look at the room (`now`) and no longer do (`noLonger`). `grid_square_scan` adds `moves` (each wall it moved: `wall`, `turned` in degrees, anticlockwise positive, and `moved`, how far its farther end moved, in metres) and `leftAsTheyAre` (the walls too far off square to turn). `grid_write_rooms` adds `brief` and `taped` too, `reminder`: one line on a first plan with no brief beside it, else null, and `layout`: null, or for a first layout from the brief (BRF-6) its `shape`, `rooms` (the rooms text written), `outline`, `added`, `notKept` (each `room`, `name`, `text`, `by`), `notPlaced` and `touch` ([brief.md](brief.md#a-first-layout-from-the-brief)), and `scan`: null, or for a phone room scan (HND-12) its `evidence`, `paired`, `oneSided`, `areas`, `assumed`, `leftOut` and `match` ([commands.md](commands.md#a-plan-from-a-phone-room-scan-grid-write---scan)). |

A line of the brief (BRF-1, [brief.md](brief.md)) has a `state` (`met`, `missed`, `open`, or
`differs` for a size in a room's name), `wish` (`room`, `rooms`, `footprint`, `touch`, a figure's
name, `open` or `name`), `level` (`must`, `should`, `avoid`; null for a name), `source`
(`given`, `assumed`; null for a name), `quote`, `asked` and `drawn` (as text, `"4.5"`, `"11.93"`;
null when there is none), `unit`, `parts` (each `{ kind, id }`) and `text`. A line met says only
that the drawing holds what was asked; no line is a score, and none says a plan is allowed.

A change that would add a problem that leaves a part out is refused, and nothing is written.

## What may change

- Codes, field names and kinds stay as they are within `resultVersion` 1. A new code, a new
  field or a new kind of thing may be added: read a line by its `code`, and treat a code you
  do not know as worth a look.
- A wording may be improved. It changes in one place and is listed below. Match on `code`,
  never on `message`.
- `found`, `needed` and `fix` may say more as the checks give their figures as data.
- The order of lines within a kind follows the checks and may change.
- A code that changes meaning, or a field taken away, raises `resultVersion`.

## Changelog for agents

### Release 0.1.1 (2026-12-06): result version 1

grid-aec 0.1.1 ships the entries below, down to the next release heading.

### 2026-12-05: the plugin and its marketplaces are at the repository's top (CMD-8)

- `.github/workflows/registry.yml` lists a version that npm serves in the MCP Registry, from
  `server.json`, with GitHub's identity (OIDC); started by hand on `main`. No new code in the record.
- `repositoryFiles(version)` in `listing.ts` makes the files at the top: the marketplaces for
  Claude Code (`.claude-plugin/`), Codex (`.agents/plugins/`) and Cursor (`.cursor-plugin/`), the
  plugin under `plugins/grid/` and the registry's `server.json`. `npm run listing --workspace
  grid-aec` writes them, a test holds the committed files to them, and the release step raises
  the version in each that carries it (`LISTED_FILES`). `GITHUB_REPO` (`gridsh/grid-aec`) is the
  repository the plugin lines name; `REPOSITORY` and `MCP_NAME` follow the owner. No new code in the record.

### Release 0.1.0 (2026-12-05): result version 1

grid-aec 0.1.0 ships the entries below, down to the next release heading.

### 2026-12-05: the licences of every library Grid passes on travel with it (CMD-144)

- No tool answers differently. `npm run build` stops when a bundled library ships no licence
  file, and `npm run check:licenses` fails when the canvas installed holds a part
  `packages/cli/third-party/canvas-licenses.txt` does not name. No new code in the record.

### 2026-12-05: Grid's repository is ongrid-labs/grid-aec, and its package is grid-aec (CMD-8)

- The package's `repository` and `homepage`, the plugins' `author` and `repository` and the
  registry's `server.json` name `https://github.com/ongrid-labs/grid-aec`. The package is
  `grid-aec`, and the registry name (`mcpName`) is `io.github.ongrid-labs/grid-aec`. No new code
  in the record.

### 2026-12-04: a mix wish from the person's document, and the record pages on a works sheet (CMD-143)

- `grid_write_brief`: a `mix` wish takes `document` and `drawn_otherwise`; its line answers with
  `document` and `drawnOtherwise` and words them as every other line does. Before, both were
  refused as fields Grid does not know.
- `grid_sheet`: `include`'s description and its refusal name layout `works` beside `client`,
  `check` and `access`. What a works sheet prints is unchanged.
- No new code in the record.

### 2026-12-04: the module notes moved from AGENTS.md to their own page (QAR-12)

- The tool server lists one more page, `grid://docs/architecture`: where each module of Grid's
  own code lives, for an agent changing Grid. No new code in the record.

### 2026-12-04: usage lines name every option, and the arithmetic guards have their rows (QAR-19)

- The plan schema's `units` says a file in cm, mm, ft or in is read in metres; the guide says
  `grid init` writes a starter plan of two rooms and that room-use words are read in Japanese
  too. No new code in the record.

### 2026-12-04: paths written the same way on every system, and a refusal that keeps the project folder's place to itself (QAR-21)

- Paths in Grid's answers that are relative to the folder Grid runs in use `/` on every system.
  A refusal of an absolute path inside the project names it relative to the project folder. No
  new code in the record.

### 2026-12-04: a room exactly as long as a tight rounded corner's straight stretch is written cleanly (WRT-118)

- Rooms text: a room exactly as long as a `corners round` room's straight stretch is written with
  any radius down to about the outside wall's thickness. It is no longer refused with
  `rooms/check` (`room/out-of-order`). The curved wall now ends where the stretch starts, and the
  wall between the rooms runs on from it. Before, the curved wall was carried on to the other
  room's outside wall.
- A curved wall is no longer given the id of a piece of a curve left as it was, which could refuse
  a tight rounded corner with `rooms/duplicate-id`.
- No new code in the record.

### 2026-12-04: a room along a rounded corner tighter than its outside wall is written cleanly (WRT-119)

- Rooms text: a room exactly as long as a `corners round` room's straight stretch is written with
  any radius, also one at or below the outside wall's thickness. It is no longer refused with
  `rooms/check` (`room/out-of-order`). Each rounded corner is one curved wall: before, where the
  other room's outside wall crossed a piece of the curve, the curve could break in two and leave a
  chord and short straight walls across the corner.
- No new code in the record.

### 2026-12-04: build-ups written in rooms text and read back (WRT-120)

- Rooms text: `buildup <id> ["<name>"] [walls <wall id> ...] [slabs <floor> ...] [roofs <floor> ...]
  layers <material> <thickness> [<kind>], ...` writes a build-up (C35) and sets `buildUp` on the
  walls and `slabBuildUp` / `roofBuildUp` on the floors it names. A line that cannot be read, a
  wall it names that the plan does not have, a part two lines name, or a layer the schema refuses
  is refused with `rooms/syntax`; a floor it names that the plan does not have with
  `rooms/unknown-floor`; a build-up written twice with `rooms/duplicate-id`.
- `grid_describe as=rooms` writes the build-ups as these lines; `buildUps` is no longer named in
  its comment line of what the text does not hold. A kept text has the lines added at its end.
- `grid_write_rooms` / `grid write`: a text with `buildup` lines replaces the file's build-ups; one
  with none keeps the file's, and each wall and floor it writes with the id of one that named a
  build-up names it again.
- No new code in the record.

### 2026-12-04: a field's colours written in rooms text and read back (WRT-121)

- Rooms text: `colours <field> <value> <colour>, <value> <colour>, ...` writes a palette (C38):
  the field as `grid_fields` names it, each value and its colour as a hex code, in quotes
  (`"#c0392b"`) or without its `#`. A line that cannot be read, a colour that is no hex code or a
  value written twice is refused with `rooms/syntax`; a field written on two lines with
  `rooms/duplicate-id`.
- `grid_describe as=rooms` writes the palettes as these lines; `palettes` is no longer named in its
  comment line of what the text does not hold. A kept text has the lines added at its end.
- `grid_write_rooms` / `grid write`: a text with `colours` lines replaces the file's palettes; one
  with none keeps the file's.
- No new code in the record.

### 2026-12-04: stages and a wall's replaces written in rooms text and read back (WRT-122)

- Rooms text: `stage <id> ["<name>"] [start <YYYY-MM-DD>] [end <YYYY-MM-DD>] [builds <id> ...]
  [removes <id> ...]` writes a stage (C39), in the order written; `replace <old wall> with <new
  wall>` sets `replaces` (C40) on the new wall. A line that cannot be read, a day the schema
  refuses, a wall the plan does not have, or a new wall two lines name is refused with
  `rooms/syntax`; a stage written twice with `rooms/duplicate-id`. Ids a stage names that are no
  part are kept, as C39 says.
- `grid_describe as=rooms` writes the stages and pairs as these lines, last; `stages` is no longer
  named in its comment line of what the text does not hold. A kept text has the lines added at its
  end.
- `grid_write_rooms` / `grid write`: a text with `stage` lines replaces the file's stages, and one
  with `replace` lines the walls' `replaces`; a text with none keeps the file's.
- `grid_rebuild_wall` now writes `replaces` on the rebuilt wall, naming its old self
  (`<id>-before`); the read-back carries it on a `replace` line.
- No new code in the record.

### 2026-12-03: stairs to floors not drawn on any floor, and a vessel's floor is a deck (CMD-137)

- The `floor/not-checked-way-out-not-drawn` notice for unjoined stair rooms is made for any floor whose neighbouring floors by level hold no rooms. A drawn neighbour keeps the old reading (`no_stair` and the exit findings).
- `building vessel` with no floors list names its floor "Deck" (es "Cubierta").

### 2026-12-03: the stages of the work kept in the plan file (CMD-138)

- The plan file may hold `stages` (C39): in order, each `{id, name, start?, end?, builds?,
  removes?}`, the days `YYYY-MM-DD`; two stages with one id, a day that is no day and a stage
  ending before it starts are refused by the schema, ids that are no part are reported.
  `grid_set_stages` is now a change of the plan (`change-plan`, takes `based_on` and `who`,
  answers the change's fields with the stage table's) and writes `stages` into the plan; a
  the stages of a `<plan>.stages.json` beside it are moved in and the file left in place, no longer read, said in the answer and in `moved`.
  `grid_stages` and `grid_set_stages` give `kept` (`plan` or `beside`), and `file` is the file the
  stages are read from. The reading tools' `stage` reads the plan's own stages, else the stage
  file beside it. No new code in the record.

### 2026-12-03: a new wall that names the wall it replaces (CMD-139)

- Plan file (C40): a wall may state `replaces`, the id of the wall a new wall takes the place of.
  `wallRebuilds` takes a stated pair in place first and leaves every wall a `replaces` names or is
  stated on out of the pairing by place. In the library, `wallReplacements` (each stated pair,
  with `inPlace`), `wallsStatedReplacing` and `replacesProblems` in `geometry/replaces.ts`.
- `grid_diff since=phase`: a wall a new wall replaces away from its place is compared under the new
  wall's id, its line "Wall "<old>" is taken down and wall "<new>" replaces it, from <a> to <b> m
  thick."
- `grid_takeoff for=change`: such walls under `demolish:wall:<kind>:<t>:replaced` ("Walls taken
  down to be replaced, ...", with the floor made good as for any wall demolished) and
  `new:wall:<kind>:<t>:replacing` ("Walls built to replace others, ..."); the shorter keys still
  price them.
- New codes `wall/replaces` (error) and `wall/replaces-standing` (warning), checked once on the
  plan as written. Rooms text does not write `replaces` yet: `describe --as rooms` gives a floor
  holding one in raw lines.

### 2026-12-03: posts along a curved outdoor room (CMD-140)

- `grid_add_room` with `curve` and `outdoor` now takes `edge posts`: the far curve and the two
  radial sides are dividing lines and square columns (`<room>-post-<n>`) stand just inside them,
  turned with the curve, none against the host wall. A room too short along the curve to hold two
  posts between its sides is still refused, by name. `door_width` with `outdoor` is still refused.
- No new code in the record.

### 2026-12-03: a tool writes the plan's build-ups (CMD-141)

- New tool `grid_set_buildups`: `build_up` (an id), `name` and `layers` to add or change one,
  `remove` to take build-ups out, and `walls`, `wall_types`, `slabs` and `roofs` to give it to
  parts (`unassign: true` takes it off). It writes C35's `buildUps`, a wall's or wall type's
  `buildUp` and a floor's `slabBuildUp` and `roofBuildUp`. It refuses anything after which
  `grid_check` would say a new `plan/build-up-*` problem, so the tool and the check agree. A roof
  states no thickness, so its build-up is not checked and the answer says so. No new code in the
  record.

### 2026-12-03: a sloping ceiling (LVL-57)

- Plan file (C36): a room's `ceiling.slope` is two or three marks `{ "at": [x, y], "height": m }`,
  heights from the room's floor. Two marks less than `ceilingSlopeSpread` apart, or three in one
  line, are refused by the schema ("has its first two marks at one point, which gives no slope",
  "has its three marks in one line, which gives no plane"). The room's `height`, when stated,
  caps the slope; the roof its floor states caps it too; the storey's clear height does not.
- `grid_measure what=volume`: a room under a sloping ceiling holds the air under the slope; its
  `lowest` and `highest` are read from it.
- `grid_measure what=room`: `height.from` is `ceiling` for a sloping ceiling, with
  `height.ceiling` (`lowest`, `highest`); `value` is the highest. Its text is
  `Height <lowest> to <highest>, under the sloping ceiling the room states.` The height rule
  gains a sentence for a sloping ceiling.
- `grid_areas`: a room under a sloping ceiling has its `headroom` bands, as one under a roof does,
  on any floor.
- `grid_view kind=section`: a room under a sloping ceiling gives `height` as its highest,
  `ceiling` (one line of `{ at, level }` points per stretch of its floor the cut crosses) and
  `headroom` along the line; the picture draws the line (`section-ceiling-slope`), in place of the flat ceiling boards a stated ceiling is drawn with (SHT-54).
- `grid_describe`: "Its ceiling slopes from <lowest> m to <highest> m over its floor."; the
  agent form adds `slope:<lowest>-<highest>` to the room's line.
- The 3D view draws the ceiling tilted, and wall finishes stop at it. The IFC writes a sloping
  ceiling's flat parts only, and `grid_takeoff`'s lowered zones leave out a zone's part the slope
  comes under.
- New tolerance row `ceilingSlopeSpread` (0.05 m).
- No new code in the record.

### 2026-12-03: a plan states its own build-ups, layer by layer (SHT-65)

- New in the plan file (C35): `buildUps` (each `id`, `name`, `layers` of `material`,
  `thickness` and optional `kind`: `solid`, `cavity`, `insulation`, `screed`, `covering` or
  `membrane`), `buildUp` on a wall and on a wall type, `slabBuildUp` and `roofBuildUp` on a
  floor. Nothing is filled in from a build-up: a part keeps its own thickness.
- `grid_view kind=section`: `section.buildUp.parts[]` gains `buildUp` on a part layered from a
  stated build-up and `material` on each of its layers; the typical build-up note lists only the
  parts that name none, by id.
- `grid_takeoff`: data `buildUps` (each `buildUp`, `name`, `total`, `walls`, `slabFloors`,
  `roofFloors`, `area`, and `layers` with `material`, `kind`, `thickness` and `volume`), its
  lines under "Build-ups the plan states:", its rule, and `build-up` and `layer` rows in the CSV.
  Left out on a plan with no build-ups, and when `rooms` is asked for.
- Three new codes, each a warning: `plan/build-up-unknown`, `plan/build-up-duplicate-id` and
  `plan/build-up-thickness`. New tolerance entry: `buildUpAgree`.

### 2026-12-03: the plan keeps its own colours for a field (VEW-139)

- New tool `grid_set_colours`: `field` (a field or fact as `grid_fields` names it), `colours` (each value to a colour name or hex code) or `remove: true`. It writes the plan's new `palettes` list (C38: each a `field` and its `colours`, value to `#rrggbb`), one palette a field, replacing the field's earlier one.
- `grid_view` kind plan with `colour` set to a field the plan keeps a palette for uses it when the call gives no `colours`, and says "The plan's own colours for ... were used"; `colours` on the call is used in its place. No new code in the record.

### 2026-12-03: rooms text writes an opening's set and free-curve walls, and refuses a room against a curve (WRT-116)

- Rooms text, door and window lines: `set inside|middle|outside|<m>` (also `set in <m>`) gives
  the opening's `set` (VEW-119, C2); refused with its line when no place follows or the depth is
  below 0. The read-back writes `, set <place>` on the opening's line, so an opening with a set is
  no longer written raw.
- Rooms text, new wall lines: `wall <id> ellipse centre x,y radii <a> <b> [turn <deg>] from
  <deg> to <deg>`, `wall <id> spline x,y x,y x,y ...` and `wall <id> polyline x,y [bulge <b>]
  x,y ...`, each ending with an optional thickness, kind and `height <m>` (the floor's outside
  thickness, exterior and the walls line's height when left out). Each writes the plan file's
  C37 wall as a raw wall would; a raw room names it by its id; a missing figure is refused
  (`rooms/syntax`) with the line's form. `describe --as rooms` writes such walls with these words
  when they hold no other field, gives their floor as the plan file holds it with the reason
  "is an ellipse, a smooth curve or a polyline", and no longer lists a closed one in `leftOut`.
- New rooms text refusal `rooms/beside-curve`: a room's straight side meets another room's curve
  at a slant within one wall and no third room fills the floor the curve leaves along it. The
  message gives where they meet, the curved room's straight stretch facing it (the whole straight
  side, from where one curve ends to where the next begins, WRT-117) and the room's polygon with
  `follows <room>` on that edge.
  Rooms text codes are not in the check's catalogue; no new code in the record.

### 2026-12-03: a room exactly as long as a rounded corner's straight stretch is written cleanly (WRT-117)

- Rooms text: a room exactly as long as a `corners round` room's straight stretch (its corners
  where the curves start, a radius of at least twice the outside wall) is written with one wall
  between the two along the stretch, and the curved walls end on the room's outside walls. It is
  no longer refused with `rooms/check` (`room/out-of-order`).
- `rooms/beside-curve` now fires for a room past the stretch by any length; before, a room past
  it by under half a curve piece was let through.
- The message's straight stretch is the whole side: `from (6.00, 1.00) to (6.00, 5.00), 4.00 m`
  for a 6 x 6 room rounded to 1 m, where it said `(6.00, 1.15) to (6.00, 4.85), 3.70 m`.
- No new code in the record.

### 2026-12-02: a pool or an outbuilding test-fitted on the plot (ARE-131)

- New reading tool `grid_fit_on_site`, after `grid_lots`, listed in the `areas` group.
  - It takes `what`, `width`, `length`, `deck`, `cage`, `at`, `turn`, `setbacks` (the person's
    figures for this thing, in `grid_set_site`'s words, in place of the plot's), `from_house`,
    `measure_from` (`edge`, `deck` or `cage`), or `thing` (a site area already drawn).
  - With no `at`, Grid searches the plot. It tries each turn along and square to an edge, and
    keeps the place farthest from the street that meets every figure. When none does, it keeps
    the place that comes nearest.
  - It answers with text, a site-plan picture with a dimension to each edge and each building,
    and data: `fits`, `how` (`given`, `searched` or `drawn`), `tried`, `centre`, `turn`,
    `measuredFrom`, `spare`, `layers`, `points` (the outline to keep it with
    `grid_change_site`), `setbacksFrom` (`own`, `plot` or `none`), `edges` (each with
    `distance`, `setback`, `short`, `past` and the two nearest points), `buildings` (`distance`,
    `asked`, `short`, `over`) and `over` (the site's pools, ponds and structures it stands over).
  - A place over a building, past the boundary or over one of those never fits.
  - The tool list now has 86 tools.
- New tolerance rows: `siteFitStep` (0.25 m), `siteFitPlaces` (20000) and `siteFitTurns` (8).
- The site plan picture (`sitePlanPicture`) takes `dimensions`, each drawn with its length.
- No new code in the record.

### 2026-12-02: a route across the site, from a home to an amenity or another building (ARE-132)

- `grid_measure what=route`: `to` may name a site thing (id or its own label), a building (id or
  name), a room in another building or a door out, and `room` / `from` a building or a door out.
  The answer is `{ found, across: "site", length, seconds, speed, speedFrom, leave, site, arrive }`
  with `leave` / `arrive` `{ door, room, building, rooms, length }` (`arrive` is `{ thing }` for a
  site thing) and `site` `{ length, offWays, ways, straight, points }`. Its text starts
  `From "<from>" to "<to>": <length> walked, about <time> at <speed> a second (<whose speed>).`
  Two rooms of one building with no way between them inside are answered the same way, with
  `No way joins them inside the building: the walk goes out and across the site.` first. A route
  the plan joins inside answers as before.
- New argument `speed` (m/s) on `grid_measure`, for a route across the site only; Grid's own
  `walkingSpeed` (1.2 m/s, new tolerance row) when left out, said so.
- No new code in the record.

### 2026-12-02: ellipse, smooth-curve and polyline walls (ARE-133)

- A wall in the plan file takes `ellipse` (`centre`, `radii`, `turn`, `from`, `to`, degrees of the
  ellipse's parameter), `spline` (`through`) or `polyline` (`through`, `bulges`), at most one of
  them and `arc`, and none with `face` (C37, `docs/plan-file.md`, "Ellipse and free-curve walls").
  Every reading tool sees such a wall as the curved walls `<id>.1`, `<id>.2`, ... from its start,
  each naming the wall in `curveOf`; rooms, openings and finished faces that name the wall name
  them instead. The file keeps the wall as written. Three new codes: `wall/curve-ends-apart`,
  `wall/curve-too-tight` and `wall/curve-not-drawn`; the wall is then drawn straight.

### 2026-12-02: dimensions for ellipse and free-curve walls (ARE-134)

- `grid_view` and the exports' dimensions give `<wall>-radius-a` and `<wall>-radius-b` for an
  ellipse wall, `<wall>-chord` for a partial one, and `<wall>-chord` and `<wall>-length` (kind
  `length`, whose value is the length along the curve, not the line's) for a smooth curve or polyline.

### 2026-12-02: the Grid version in every answer and plan (CMD-106)

- Every structured answer carries `gridVersion`, the version of Grid that made it (a tool that already gave it keeps its own). A plan's `written` stamp has `gridVersion` too; plans written earlier have none. No new code in the record.

### 2026-12-02: a ramp people walk counts as a way through (CMD-107)

- Plan format (C29): a ramp may state `use`: `vehicle`, `pedestrian` or `shared`; none reads as
  `vehicle`. All optional: a plan that states none reads as before.
- `grid_add_ramp` takes `use`.
- A pedestrian or shared ramp joins the rooms its two ends stand in (`floorJoins` answers a join of
  kind `ramp` and the ramps it joined). `grid_measure what=route` takes it: the step has type `ramp`,
  its width and its `slope` in percent, and its length along the middle line is in the walked length
  and in the figure of the way along stairs. `grid_measure what=access` counts it as no step and says
  it does not judge the slope.
- No new code in the record.

### 2026-12-02: one floor of a plan described, checked or measured alone (CMD-108)

- `grid_describe` takes `floor` with every `length` (it was refused with line, rooms and walls)
  and a new `floors` list (ids, names or levels) for several floors together; the answer's first
  line after the label is `Floors described: <floors>, of the plan's <n>.`, and counts, heights,
  joins and fixtures are those of the floors described. `floor` and `floors` together are
  refused; `length=walk` takes one floor; `as=rooms` takes none.
- `grid_areas` takes `floors`, a list of floors, beside `floor`; `by=type` keeps to one floor.
  `grid_check` keeps `floor` (one floor).
- No new code in the record.

### 2026-12-02: a narrow pier between openings and a head close to the floor above are noted (CMD-109)

- `grid_check` and every change's answer list `opening/narrow-pier` (on the later opening, naming
  the earlier one, with the pier in mm) and `opening/head-near-floor-above` (the head, the wall's
  height and what is left in mm) as `worth-a-look`. Neither leaves anything out; the openings still
  draw. The figures are `pierNarrowest` (0.3 m) and `headClearance` (0.15 m) in the tolerance table.

### 2026-12-02: a footprint wish takes at most, at least or about (CMD-110)

- `grid_write_brief`: the footprint takes `bound`, `about` (the default, within 5%), `at_most` or
  `at_least`, applied to its width and depth (either way round) and to its area. At most and at
  least are met at the figure; the line says "asked at most 42 x 30" and its `asked` field carries
  the same words. `bound` is kept in the brief file and listed in the tool's schema. No new code
  in the record.

### 2026-12-02: a route says when its only way passes through a stair or lift room (CMD-111)

- `grid_measure what=route` adds a line and `onlyThroughStair` (`room`, `use`, `from`, `to`) to its
  answer when a stair or lift room on one floor is the only way between two rooms of the route.
  No new code in the record.

### 2026-12-02: each flat's outdoor space in the flats schedule, and how to declare flats (CMD-112)

- `grid_schedule of=flats`: each row in `data.rows` has `outdoor`, a list of `{ kind, roofed, area }` grouped by kind and roofed (empty with none), in no net figure; the row's line says it; the CSV adds a last column `outdoor m2`. With no flats the answer says Grid does hold flats and names the rooms text line that makes one. No new code in the record.

### 2026-12-02: each corridor's narrowest width against your figure, in one short answer (CMD-113)

- `grid_measure what=corridors`, or `what=narrow use=corridor`, lists every room used as a
  corridor, narrowest first: its narrowest width and where, set against `under` (or `width`) when
  given, else the brief's `corridor_width`, said as "your figure"; with neither it lists the widths
  and says no figure was given. The measuring is `what=access`'s, so the figures agree. `use` takes
  only `corridor` and only on `what=narrow`. No new code in the record.

### 2026-12-02: the reading tools take a plan as data, plan_json (CMD-114)

- `grid_check`, `grid_describe`, `grid_areas`, `grid_takeoff`, `grid_schedule`, `grid_fields`,
  `grid_find`, `grid_count`, `grid_measure`, `grid_view`, `grid_lots` and `grid_report_problem`
  take `plan_json`, the plan as a JSON object or JSON text, in place of `plan`. The answer is the
  path form's, with the plan named `plan_json` and no `planRevision`; nothing is written. Both
  together are refused; the request is at most 1 MiB. No new code in the record.

### 2026-12-02: the aisles between rows of items (CMD-115)

- `grid_measure what=aisles` (with `room`, `floor`, `width`, `clearance`): `answer.aisles`, each
  with `rows`, `kind` (`fronts`, `backs`, `front-to-back`), `airflow` (`cold`, `hot` or null,
  between racks only), `length`, `narrowest`, `widest`, `at`, `narrowedBy`, `figure` and `short`;
  `answer.rows`, each with its `items`, `length`, `facing` and two `ends` (`way`, `clear`, `bound`,
  `figure`, `short`); `answer.short` lists what misses the person's figures.
- New tolerances `aisleRowJoin` (0.1 m), `aisleRowLeast` (2 m), `aisleWidest` (6 m) and
  `aisleSkew` (0.0175 sine), Grid's own for reading the drawing.
- No new code in the record.

### 2026-12-02: a floor turned or moved whole is one change in a diff (CMD-116)

- `grid_diff` (and `grid diff --json`): a floor in both versions whose walls and outline stand
  where one turn and one move take them, with no wall or room added or removed and no figure of
  their own changed, is one change line with the floor as its entity, said with the floors;
  floors next to each other turned the same way and moved alike share one line. Its walls',
  rooms' and outline's lines are left out; each of its rooms has `status: "moved"`, `by: null`,
  `withFloor: "<floor id>"` and the text `"<room>" turned with floor "<floor>", as it was (<area>)`
  (`moved with` for a floor that only moved), and the text's room list leaves them out. A door or
  window that moved along its wall besides, or changed, is still its own line.
- New field `floorMotions`: one entry per floor turned or moved whole, `floor`, `name`,
  `degrees` (counter-clockwise; 0 for a move alone), `by` (its middle's move, east and north, in
  metres), `about` (its middle), `walls` (its walls, by id in either version) and `openings` (the doors and windows that went with it).
  `rooms[].withFloor` is the floor a room went with, else null.
- `grid diff --plan <plan.json>` names the plan; with a plan named before it too, it is refused.
- No new code in the record.

### 2026-12-02: door approaches, corridors with their doors open and doors in series in the access measures (CMD-117)

- `grid_measure what=access` gives three new lists in its answer, each with its lines:
  `approaches` (`door`, `floor`, `swing`: `stated`, `not-stated`, `pair` or `slides`; `faces`, two
  of `room`, `side` (`pull`, `push` or null), `depth`, `depthAtLeast`, `latch`, `latchAtLeast`),
  `corridorsOpen` (`room`, `shut`, `doors` with `door`, `narrowest`, `at`; `allOpen`; `unknown`,
  the doors that state no swing) and `inSeries` (`room`, `doors`, `depth`, `clear`, null when a
  door states no swing, `swingIn`, `unknown`). Grid looks for clear floor at a door no farther than
  its own `doorApproachReach`, 1.5 m, and says "at least" past it; an open leaf stands square to
  its wall, `useOpenLeaf` thick. Its not-looked-at list no longer names a door's swing or the
  floor beside its handle side. No new code in the record.

### 2026-12-02: review notes pinned to parts (CMD-118)

- New tool `grid_review_notes` (listed in the `view` group, after `grid_mark_seen`): `raise` with
  `by` and `about` adds a numbered note to `plan.review.json` beside the plan; `note` with
  `reply`, `status` (`open`, `answered`, `closed`) or both, and `by`, answers one; with neither it
  lists the open and answered notes (`show`, `about` to pick). Data: `written`, `file`, `raised`,
  `answered`, `counts`, and `notes[]` with `number`, `status`, `text`, `by`, `at`, `about`,
  `raised_at` (`revision`, `marker`, `change`), `plan_changed`, `changed`, `gone` and `thread`.
  It never changes the plan. No new code in the record.

### 2026-12-02: where a room is and how big it is beside the others, in the brief (CMD-119)

- `grid_write_brief` takes `place`: `{ "room": "Bedroom 2", "order": "last", "side": "left" }`,
  `order` `first` or `last` along the walk from the way in (the flat's door, else the plan's
  entrance; each room walked as `grid_measure what=route` walks it, corridors, stairs, lifts and
  foyers not ranked), `side` `left`, `right`, `front` or `back` as you come in, or one of each as a
  list; and `size_order`: `{ "room": "Living", "largest": true }`, or `smallest`, `larger_than`,
  `smaller_than` (a room's name), with `among` (a use or name) for largest and smallest, by net
  area. Their lines (`wish` `place` and `size_order`, places `place[0]` and `size_order[0]`) are
  met or missed by the drawing, and open for a name meaning several rooms or a home with no way in.
  `add`, `remove` and `update` take them by their places.
- A room wish whose quote says where the room is or how big beside the others, with no `place` or
  `size_order` wish for that room, adds an open line (`wish` `room`, its place `rooms[i]`).
- No new code in the record.

### 2026-12-02: a very steep ramp is questioned, and a curved ramp gives its edge slopes (CMD-120)

- `grid_check` raises the warning `plan/ramp-very-steep` for a ramp whose middle line, or whose
  inner edge where it turns, is steeper than the new limit `rampVerySteep` (40 %, Grid's own
  sanity bound, taken from no document), whether or not the ramp states a slope.
- `grid_takeoff` gives each ramp `edges`: `{ inner, outer }`, each with `length` and
  `slope` (percent), or null for a straight ramp; its text adds a line per turning ramp.

### 2026-12-02: a floor left by stairs to floors not drawn, and the vessel kind (CMD-121)

- `grid check` on a plan whose only floor with rooms has a stair room that no stair or stair room joins to another floor, and no door to the outside, gives no `floor/no-exit` and no `room/no-route-to-exit`. The floor gets a `floor/not-checked-way-out-not-drawn` notice worded "it goes on by its stairs to floors that are not drawn". `building` takes `vessel`.

### 2026-12-02: a brief wish can come from the person's document (CMD-122)

- `grid_write_brief`: every wish takes `document` (a given wish only: the document's name, which
  stands in for `quote`) and `drawn_otherwise` (why the drawing differs, in your words). Lines
  answer with `document` and `drawnOtherwise` (null when none); the text says "(must, from "<name>")"
  and ends "Drawn otherwise: <why>." when given. `source` is still `given` or `assumed`.
  A `document` on an assumed wish refuses that line.
- No new code in the record.

### 2026-12-02: a room's wall sides, their solid stretches and what lies behind (CMD-123)

- `grid_measure what=sides` with `room` (required): each side of the room's outline, in a line,
  numbered round the room with the floor on the left, with `way` (where its wall lies, by the
  plan's north), `start`, `end`, `length`, `walls`, `openings` (each `id`, `type`, `width`,
  `other`, `from`, `to` along the side), `solid` and `open` stretches (`from`, `to`) and `behind`
  (each `room`, null for the outside, `from`, `to`); and `beds`, each with `head` (`side`, `gap`,
  `solid`, `breaks` as `{ kind: 'opening' | 'open' | 'end', id }`, `behind`) and `facing` (the
  doors and doorless openings in the band square out from its foot, `id`, `type`, `distance`). A
  zone is measured as its room (`zone` names it). The text is one line per side,
  `Side <n> (<way>), <length> on <walls>: openings …; solid …; behind it ….`, and one per bed.
- A bed's head stands against a side within the existing tolerance row `setOutBacksOnto`; no new
  tolerance.
- No new code in the record.

### 2026-12-02: one plan per row of a rooms-text template, with a table of totals (CMD-124)

- New tool `grid_sweep_rooms` (after `grid_copy_plan`, group `write`): `rooms` or `roomsFile` (a
  rooms text template with `{{name}}` placeholders), `params` (1 to 50 rows, each an object of
  values by placeholder, numbers in metres or one line of text, and `variant`, the row's file
  name, `v1`, `v2` ... when left out), `out` (the folder, `sweep` when left out), `replace`. It
  writes `<out>/<variant>.json` per row through the rooms text compiler and `<out>/sweep.csv`,
  and answers `folder`, `csv`, `placeholders`, `written`, `refused` and `variants`, each with
  `file`, `values`, `figures` (`rooms`, `bedrooms`, `net`, `grossInternal`, `grossExternal`,
  `netToGross`, `circulationShare`, `toLookAt`) or `problem`. A row whose rooms text is refused
  has `file` and `figures` null and its problem; the other rows are written. Each variant's
  change log names the tool.
- No new code in the record.

### 2026-12-02: a ramp checked against columns, walls, bays, the openings at its ends and the headroom under it (CMD-125)

- Ten new warnings in the record, each with the ramp's id and the other part in `hits`; the ramp
  is still drawn and measured. Its top rises evenly along its middle line and its underside lies
  its upper floor's slab below. `plan/ramp-on-column` and `plan/ramp-through-wall`: a column or the
  solid of a straight wall reaches past `rampClash` (0.02 m) into its footprint, on its lower floor
  where its top is below the upper floor's underside, on its upper floor where it passes under
  with less than `rampHeadroom` (2.2 m, Grid's own size). `plan/ramp-headroom`: a bay of the lower
  floor under it with less than `rampHeadroom` between its underside and the deck, the headroom
  given. `plan/ramp-under-bay`: a bay of the upper floor over it with less than that.
  `plan/ramp-end-off-centre`: its middle line crosses a door or doorless opening further than
  `rampEndOffCentre` (0.15 m) from the opening's middle; `plan/ramp-wider-than-opening`: it is
  wider across the wall than the hole. Within `rampEndReach` (1 m) of an end, on that end's floor:
  `plan/ramp-end-wall` (a wall with no opening where the line meets it), `plan/ramp-end-short` and
  `plan/ramp-end-overshoots` (the end before the wall's near face or past its far face, by how
  much). `plan/ramp-end-no-floor`: an end meeting no wall lands in no room of its floor, which is
  not at the ground, and states no level of its own. Said on the whole plan's check only.
- A change that adds one of these is not refused for it.

### 2026-12-02: grid_compare counts openings, bays and columns per option (CMD-126)

- `grid_compare` options carry `openings` (`total`, `byKind` and `bySide`, a compass point or `inside`, each by kind), `bays` and `columns`; `bedrooms` is left out of a plan with no bedroom and no flat. No new code in the record.

### 2026-12-02: mats counted by the room's stated basis and mat (CMD-127)

- The `differs` line for a size of mats in a room's name says its reading: the area counted, whether
  it is to the middle of its walls ("as written, read to centre lines") or the net floor, and the
  mat used (the plan's stated mat, or 0.90 x 1.80 m). No new code in the record.

### 2026-12-02: bay targets in the brief and gross area per bay (CMD-128)

- `grid_write_brief`: `figures.bays` takes `value` (a whole number, the fewest bays) and optional
  `floor` (id or name) and `kind` (standard, ev, accessible, parent-child, motorcycle, compact or
  van). Its line counts the bays drawn as `grid_takeoff` counts them; a floor the plan does not
  have makes the line open and says so. One figure holds one wish.
- `grid_takeoff`: each entry of `bays` gains `grossPerBay` (m², the floor's gross internal area,
  else gross external, over its bays; left out when the floor's gross is not known), and the text
  adds "Gross area per bay: ...".
- No new code in the record.

### 2026-12-02: homes of every kind counted by type, layout and building (CMD-129)

- `grid_schedule` takes `of=homes`: `rows` (each home numbered, with `flat`, `name`, `firstRoom`,
  `kind` `flat`|`townhouse`|`house`, `bedrooms`, `type`, `typeName`, `building`, `buildingName`,
  `floors`, `rooms`, `added` (rooms in no flat counted with the flat by where they stand), `net`,
  `living`), `groups` (by building, kind, bedrooms and type, with `homes`, `net`, `living`,
  `netEach`, `livingEach`), `byKind`, `byLayout` (each with `homes` and `share`), `stated` (homes
  massing floors state, in no other figure), `loose` (rooms used as a home's in no home counted),
  `total` and `rule`; text or CSV. Count homes with it, never by room names.
- The brief takes `mix`: wishes with `bedrooms`, `kind` or both, and `homes` (exactly) or `share`
  (a percentage of all homes, met rounded either way), `level` `must` or `should`; each is a line
  with `wish` `mix` and `where` `mix[<n>]`, removable by that place.
- The brief's `homes` figure now reads the same count, with the homes massing floors state, so
  villas and townhouses in no flat count.
- One new tolerance, `homeOverShare`. No new code in the record.

### 2026-12-02: a flat's unit floor area and building area in China, the shared share the person's (CMD-130)

- `grid_areas` for `CN` (the plan's `site.country`, or `country`) answers with `local` (`country: "CN"`): `record` (the document the names come from: `document`, `edition`, `publisher`, `names`, `read: false`, `status: "ai-found"`, `verifiedBy: []`), `unit`, `common`, `outdoor` (`area`, `counted`), `coefficient` (`value`, `from`: `call`, `brief` or `drawn`, and `drawn`, the common parts drawn over the unit floor areas; null when not known), `shared`, `building` and `flats` (each `id`, `name`, `inner`, `walls`, `balcony`, `unit`, `shared`, `building`). A plan with no flats gives its gross external area as `building` and an empty `flats`. Its lines come before the net line.
- `grid_areas` takes `shared_coefficient` (0 to 1), the person's; left out, the brief's `figures.gross_area.shared_coefficient`, else the common parts as drawn. A balcony counts only by `outdoor_rules`.
- `grid_write_brief` takes the figure `gross_area` (m², at least) with an optional `shared_coefficient`; its line is met when every flat's gross area as quoted where the plan is built holds it (in China its building area; elsewhere its area to the party walls, outside-face kind; with no flats, the gross external area), and names the flats short of it. No new code in the record.

### 2026-12-02: a DXF or IFC Grid exported, read back into the plan (CMD-131)

- New tool `grid_read_back` (plan, from, out), a change written like every other: it compares the DXF or IFC with the same file as Grid writes it from the plan now and reads back, by the file's `GRID` extended data or GlobalIds, walls moved square to themselves (by `grid_move_room_side` on a room they bound), openings slid along their wall and their width, height and sill, items moved or turned, columns moved, rooms renamed or renumbered, and doors, windows, openings and items deleted. Its data adds `readBack` (`file`, `format`, `notRead`, `unnamed`). A file with nothing read back is refused, listing what was not read. `grid edit read-back` is its verb. The refusal of a DXF or IFC as a plan names one Grid exported (`plan.foreign.gridDxf`, `plan.foreign.gridIfc`). New tolerances `readBackMoved`, `readBackTurn` and `readBackParallel`. No new code in the record.

### 2026-12-02: France's habitable, lot and floor areas per flat, level and building (CMD-132)

- `grid_areas` takes `french_figures` (`lowest_height` in metres, `smallest_lot` in square metres, `common_share` from 0 to 1, and `source`, required), only with figures the person gives; never make them up.
- For `FR` (the plan's `site.country`, or `country`) it answers with `frenchAreas` (absent elsewhere): `figures` (the person's, or null), `needs` (per measure, `habitable`, `carrez`, `floor`, the figures it still needs: `lowest_height` for all three, `smallest_lot` for `carrez`, `common_share` for `floor` where the flats are reached through common parts), `leftOut` (per measure, each part `floor`, `room` (null for the common share), `why` and `area`; empty for a measure with no figure), `homes` (each flat, or the plan's rooms as one with `id: null`: `habitable`, `carrez`, `smallLot`), `floors` (`floor`, `habitable`, `carrez`, `floorArea`), `buildings` (on a plan that names them), `total`, `collective` and `commonServed`. A figure is null where its measure needs a figure not given, a lot is under the smallest lot, or the gross internal area is not known. Its lines come before the net line. Quote the habitable and the lot area by their own names; neither is the net area. No new code in the record.

### 2026-12-02: marks the person draws on the preview, read, answered and cleared with grid_marks (CMD-133)

- New tool `grid_marks`: the marks the person drew on the preview, each by id with its shape,
  floor, words, points in metres, the room it is about and the rooms and parts it touches; `mark`
  and `answer` answer one, `clear` (ids or `["all"]`) clears the ones acted on. It writes
  `<plan>.marks.json` only. `grid_preview` read with no argument but `plan` ends with a line
  saying how many marks are waiting; `grid_preview_sync` takes `mark` and `unmark` and answers
  `marks`, and its `revision` now has a third part, the marks file's. New limit `markReach`
  (0.3 m) in the tolerance table. No new code in the record.

### 2026-12-02: a drag in the preview asks the agent for a change (CMD-134)

- `grid_marks` lists a drag with the preview's Move pen as an arrow mark carrying `ask`: the
  part, its kind (`wall`, `room side`, `door`, `window`, `opening`), the wall, the way as a
  compass word, `about` (rounded to the new limit `askStep`, 0.1 m), `dragged`, `grows`, `onto`
  and `call`, the `grid_move_room_side` or `grid_change_opening` call that would make it. Make
  it with that tool, then answer the mark and clear it. `grid_preview_sync` takes `ask` (`part`,
  `from`, `to`, `text`). No new code in the record.

### 2026-12-02: curved sides changed by the edit tools (CMD-135)

- `grid_change_wall`: `thickness` is no longer required; give exactly one of `thickness`, `bulge`,
  `radius` and `offset`. `bulge` (metres from the chord to the curve's middle, 0 straightens) takes
  `toward`, a room id along the wall or `outside`, needed for a straight wall; a curved wall keeps
  its side without it. A whole circle takes no bulge, and a curve placed by its face is not made
  straight. `radius` and `offset` (positive away from the centre) refuse a straight wall, a radius
  no more than half the thickness, and a curved wall ending on it. The answer gives the new radius
  and length, the walls carried and each room's area before and after.
- `grid_split_room`: `side` and `size` are no longer required; `at` (metres along the curved
  wall's centre line, negative from its end) with optional `curve` splits radially instead, refusing
  `side`, `size`, `door_from`, `door_distance` and `items` beside it. The door is centred in the new
  wall (`door_width`, 0 for none). A curve the new wall meets is cut, its longest piece keeping its
  id; a new wall that would land in a door or window is refused by name.
- `grid_add_room`: `side` and `width` are no longer required; `curve` (a curved wall of `against`)
  with optional `at`, `width`, `depth`, `size`, `in_the_way`, `opening_width` and `door_width`
  builds along the curve on its far side; `side`, `from`, `distance` and the outdoor arguments are
  refused beside it. The new walls are `<room>-side-1`, `<room>-side-2` and `<room>-curve`.
- No new code in the record.

### 2026-12-02: outdoor space along a curved wall (CMD-136)

- `grid_add_room` with `curve` no longer refuses `outdoor`, `roofed`, `edge` and `railing_height`.
  The wall between the host room and the new space is an outside wall; its other three sides are
  dividing lines (`edge` open, the default) or a railing. `edge posts` and `door_width` with
  `outdoor` are still refused, by name. `side`, `from` and `distance` stay refused with `curve`.
- No new code in the record.

### 2026-12-02: a deck with its boards, structure, edges and steps (CNT-77)

- A new item kind, `deck` (furniture that stands in the open and that things stand on), its
  library entry `deck` (4.00 × 2.00, 0.45 high) and `decking` read as it. An item MAY state
  `deck`: `joists` (spacing, middle to middle), `posts` (the farthest span) and `steps`
  (`side`: `front`, `left`, `right` or `back`; `width`). `grid_add_item` takes `joists`,
  `posts`, `steps` and `steps_width`. `grid_measure` takes `what=deck`: each deck's lines and
  `answer.decks`, each with `area`, `boards`, `joists`, `posts`, `edges` (side, length, against,
  open), `fascia`, `railing` and `steps`, and the rule it counts by. A kind's `symbol` and
  `solid` in the kinds registry are given the item as a last argument. Nine new drawing sizes in
  the tolerance table: `deckJoists`, `deckPosts`, `deckBoard`, `deckPost`, `deckFrame`,
  `deckRiser`, `deckGoing`, `deckStepWidth` and `deckAgainstWall`. No new code in the record.

### 2026-12-02: a wall type on one stretch of a wall or one room's side (CNT-78)

- `grid_change_type` takes `room` with `side` (a side named as `grid_move_room_side` names it), or
  `wall` with `stretch` (the n-th stretch between the walls meeting or crossing it, 1 from its
  start), with `of` wall. The wall is cut at the centre lines of the walls meeting it: the piece
  along the stretch takes the type, the others keep what the wall states, the longest piece keeps
  the wall's id and the others are new walls (`<wall>-a`, `-b`, `-c`). Rooms, their feature faces
  and bands, and doors and windows follow the pieces. The answer names each piece, its length, the
  rooms beside it and its type. `wall` without `stretch` is refused with the wall's stretches
  listed. A curved wall, a dividing line, a wall with an opening pattern and a stretch ending
  inside a door or window are refused. A new tolerance, `stretchShortest` (0.05 m). No new code in
  the record.

### 2026-12-02: a storey added on top takes the cores and the building with it (LVL-52)

- `grid_write_rooms` (and `grid write`): when the text adds floors above a building's top floor,
  the text is changed before it is written: `through <old top>` on the building's room and column
  lines becomes `through <new top>`; each stair line from or to the old top floor gets a flight
  `<stair>-<floor>` to each new floor, in the stair room of the floor below; the building line takes
  the new floors (a block is written in the `floors` form, each floor's level stated). The plan
  keeps the changed text, so `grid_describe as=rooms` gives it. A change the compiler would refuse
  is not made. The answer says each change after the storey line.
- `grid_write_rooms` and `grid_diff`: a line right after the first (after "Compared with" for the
  diff), for each building whose storeys changed: `Storeys added: building "<id>" 5 → 6 storeys
  (new: "l5"), height 14.85 → 17.85 m, homes 5 → 6.` (`Storeys taken off` when fewer; the whole
  plan is "the building" when it names none; homes are left out when neither version has flats).
- No new code in the record.

### 2026-12-02: spot levels on a room's floor, a sloping floor under a level ceiling (LVL-53)

- A room may state `spotLevels`: two or more `{ at: [x, y], level, label? }`, each level in
  metres off the room's own floor level (its storey's floor and its `floorOffset`). Steps
  (`planSteps`, the drawing's step lines, `grid_measure what=access`, the brief's `step` figure,
  the way graph's change of level) read each floor's level at the middle of the door from the
  plane. `grid describe` adds "Its floor falls N mm across it, under a level ceiling A to B m above
  it." to the room's line, and ` fall:<m>` to its agent line. Two new warnings.

### 2026-12-02: an inclined lift and a stair-lift, and a stack of lift rooms counted as one lift (LVL-54)

- The plan file: a stair's `kind` also takes `inclined-lift` and `stair-lift` (a stair when unstated). `grid_add_stair` and `grid_change_stair` take them in `kind`; the answer starts `Added inclined-lift <id>` or `Added stair-lift <id>`.
- An inclined lift's join between its floors is a lift's: the way-out check, `grid_measure what=route`'s way out and `grid_measure what=access` read it as a lift (a route takes it only where it takes lifts; an access way names it `the inclined lift <id>`). A stair-lift is asked about a short going (`stair/going-short`) as a stair is; an inclined lift never is.
- `grid describe`: the stairs line says each lift once, `the lift "<name>" runs from <lowest floor> to <highest floor>`, and an inclined lift as `the inclined lift "<name>" runs on its slope from <lower> up to <upper>`, in place of one `the lift shaft runs from … to …` per run of floors; the agent text writes `lift <id> "<name>" <floor>-><floor>…` (or `inclined lift …`) in place of `lift <floor>-><floor>`. An inclined lift is no longer said as a stair of risers. A lift's name is the name all its rooms share, else its lowest room's name, else its id.
- The brief: a count asked of rooms used as a lift counts lifts (each stack of lift rooms once, the inclined lifts added when the wish names no room, floor or fact): `drawn <n> (<lift names>)`, with `, each lift counted once: <rooms> lift rooms on floor after floor make <n>` when there are more rooms than lifts, and its parts are each lift's lowest room.
- New tolerance `inclinedLiftTrack` (0.3 m, a drawing size) in the tolerance table. No new code in the record.

### 2026-12-02: a lift shaft that passes a floor, and the lifts' zoning table (LVL-55)

- `grid_check`: a room used as a lift with no way in, in a shaft (the lift rooms one over the
  other) that has a way in on another floor, no longer gives `room/no-door` and is left out of the
  routes. A shaft with no way in on any floor still gives it. No new code in the record.
- `grid_schedule of=lifts`: `cars` (each `number`, `id` (its lowest room's), `name`, `bank`,
  `passenger`, `passengerFrom` (`name` or `assumed`), `stops` (each `floor`, `floorName`,
  `room`, `landings`, `openings`), `passes` (each `floor`, `floorName`, `room`), `lowest`,
  `highest`, `travel` in metres from the lowest stop's floor level to the highest's), `banks`
  (cars opening onto one landing room: `number`, `cars`, `stops`, `passes`, `landings`,
  `passenger`), `floors` (the zoning table: each floor's `stops` and `passes` by car id and
  `reached`), `notReached` (the floors with rooms no passenger lift stops at) and `rule`. As CSV,
  one row per floor and one column per car (`stop`, `passes` or empty). `floor` keeps one floor.

### 2026-12-02: a floor inside the sloped roof below it is read as a loft under that roof, or said why not (LVL-56)

- New code `floor/loft-in-roof` (`worth-a-look`, on the upper floor): the floor states its
  `elevation`, the middle of the box round its walls lies under the roof, and its level lies inside
  the sloped roof of a floor below it in its building (over that floor's level and under its ridge
  by more than `sameFloorLevel`, the levels as the floors under it stack them), it states no roof
  of its own and every solid wall of it stands under that roof. It is read as a loft under that
  roof: `floorRoofShape` gives it the roof below lowered by the step between the levels (planes,
  top, wings and dormers; its `roof` keeps the shape, eaves and ridge, which may lie under the
  loft's floor, and no rooflights, dormers, overhang or parts), so its walls' tops, its rooms'
  ceilings and headroom, sections and the IFC are cut to it. The floor is not said to be set back
  (`floor/set-back`) from that floor, nor that floor's walls to rise past it
  (`floor/walls-past-floor`).
- New code `floor/in-roof-below` (`worth-a-look`, on the upper floor): a floor inside such a roof
  that states a roof of its own, or a wall of which has an end outside the roof's eaves (or what it
  covers under `over`), naming the wall and the point. The sentence gives the floor's level and the
  roof's eaves and ridge in metres from the ground floor's level. The floor stands as before.
- `planEnvelope`: the roof below takes no loft's outline off (its `under` leaves the loft out), and
  the loft's entry has `roof: null` and a new optional `loft`, the id of the floor whose roof it is
  under. `floorElevations` gives the loft the clear height of its tallest wall as cut, so the
  building's roof stands at the ridge.

### 2026-12-02: every plan-file property is described (MSG-46)

- `grid://schema/plan` and `plan.schema.json`: every property now has a `description`, from one
  table (`types/planDescriptions.ts`) written from the same doc comments as the plan-file page.
  A property that is a reference carries its description beside the `$ref`. What validates does
  not change.
- No new code in the record.

### 2026-12-02: the library listed before a plan exists (MSG-47)

- `grid_measure what=library` works when the plan is not written yet (a named file that does not exist, or no default plan): it lists Grid's entries and the office's, says no plan is written yet, and leaves out the plan's own entries. No new code in the record.

### 2026-12-02: plan, item and door coordinates for 3D files documented (MSG-48)

- `grid_export`'s description points at `grid://docs/3d-files` for where a plan point, an item and a door's hinge land in a GLB, OBJ, DXF and IFC. No new code in the record.

### 2026-12-02: the home said from its front door, in front, back, left and right (MSG-49)

- `grid_describe` takes `length=front`: the home from the front door the plan names (or its
  front wall; with neither, the door the walk comes in by, said so), each room in the walk's
  order with where it lies (`at the front|in the middle|at the back|running from the front to
  the back`, `on the left|in the middle|on the right|across the whole width`), its width from
  left to right, its depth from front to back, its area, how it is reached and what is in each
  of its walls by side. Always in a person's words, whatever `for` says, and with no take-off
  pointer. `data.length` is `front`.
- No new code in the record.

### 2026-12-02: the firm's own standards file named where a minimum would go unheld (MSG-50)

- `grid check` and `grid_check` add a line after the place line when no place is stated: a firm's
  minimum sizes need no place, and `firm-standards.json` holds them. The place line is unchanged.
- The brief's lines (every change's answer, `grid_write_brief`) add one line, before the note on met
  lines, when the brief holds a figure the person gave.
- No new code in the record.

### 2026-12-02: a draft Japanese message file (MSG-51)

- `language: "ja"` (or `ja-JP`) is a draft language beside `zh`, `de` and `fr`: use it for a Japanese-speaking person. The line naming the languages Grid has words in now ends `ja (a draft, in part)`. The Japanese file is marked `draft translation, not reviewed`; findings, edits and descriptions not yet in Japanese come back in English. Japanese words that read as a pass or an approval are refused as the other languages' are. No new code in the record.

### 2026-12-02: door and window marks in the plan's language (MSG-52)

- `grid_schedule`, `grid_view marks schedule`, `grid_sheet` and the exports mark a door, window and opening by the letters of the plan's `display.language` (`schedule.mark.door`, `.window`, `.opening` in the message files, or the plan's own words for the language); English `D`, `W`, `O` where a language has no word. No new code in the record.

### 2026-12-02: the page order from sheet.json, and a site page that leads (SHT-55)

- The sheet words take `pages`, a list of page names (`site`, `cover`, `floors`, `elevations`,
  `sections`, `areas`) in the order wanted; a name twice or an unknown name is refused naming the
  field. Pages left out follow in Grid's order. A client sheet of a plan with a site or more than
  one building has a `site` page, right after the cover by default; `grid_sheet`'s pages list says `site` as its
  kind. A check sheet is unchanged.
- No new code in the record.

### 2026-12-02: a section says when the floors it cuts have no stair joining them (SHT-56)

- `grid_view` kind=section and `grid_section` list a new assumption, `kind: "no-join"`, in
  `section.assumed` (ids are the floors concerned), worded "No stair or ramp is stated between
  two floors cut at different levels: A and B. Nothing is drawn between them." Floors that both
  hold a room used as a stair or a lift are not named (the `no-stair` note speaks for those).
- No new code in the record.

### 2026-12-02: each opening's box, size and levels in the facade answer (SHT-57)

- `grid_view kind=facade` fills `boxes` with each opening seen (id, `kind` door, window or opening,
  `box` in pixels from the top-left corner) and gives `facade.openingFigures`: per opening `id`,
  `type`, `wall`, `box`, `width`, `height`, `sill` and `head` above the ground at its middle,
  `bottom` and `top` as levels from the ground floor's floor level, all in metres, and `phase`
  (null when the plan states none). `facade.openings` is still the list of ids. No new code in the
  record.

### 2026-12-02: each flat's areas on the client sheet (SHT-58)

- `grid sheet` (client layout) on a plan that lists flats: the cover's table is one row per flat and "Common parts", with no total, and a floor page's table groups rooms by flat, each group ending with the flat's area on that floor. A floor with a flat's room is no longer folded into a typical floor. The intro need not state each flat's area. No new code in the record.

### 2026-12-02: terrace houses told apart in elevation (SHT-59)

- No new code in the record. No new plan field.
- A facade (`planFacade`) adds `partyWalls` when it has any: each with `walls` (the separating
  walls, lowest floor first), `u`, `u0` and `u1` across the facade, `bottom`, `top` (the roof's
  top over it) and `upstand` (its top past the roof, or null). An upstand is also a face of kind
  `parapet` whose `wall` is the party wall, so the outline, `extent` and the parapet's level mark
  take it. The picture draws each line as `facade-party-wall`.

### 2026-12-02: guards drawn in sections and facades (SHT-60)

- No new code in the record. A wall may state `guard` (`rail`, `glass` or `solid`; C26, reopened):
  the kind of guard a railing is; a wall stating it is a railing.
- `planSection` gives `guards` (each cut or seen beyond, with its kind, whether the plan states it,
  its stretch across and its height) and no longer cuts a railing as a wall; a guard Grid took is
  listed in `assumed` with kind `guard`. `planFacade` gives `guards`, those on a floor's outside
  edge turned toward the side, and no longer shows a railing as a wall face. `planGuards` works
  them all out. The section and facade pictures draw `section-guard` and `facade-guard` nodes.
- Tolerances `guardHeight` (1 m) and `guardThickness` (0.05 m): Grid's drawing sizes, judging nothing.

### 2026-12-02: a dividing line carries a wall above a stated height (SHT-61)

- No new code in the record. New wall field `above`, `{ from, to?, thickness? }` in metres from
  the line's floor, on a dividing line (`virtual: true`) only: the wall it carries, from `from` up
  to `to` (left out, the highest room either side that states its height, else the floor's
  height, else 2.70 m), `thickness` thick (left out, 0.20 m). Set it with `grid_set`. The schema
  refuses it on a solid wall (`read.above.virtual`) and a `to` not above `from`.
- `planSection` cuts it as a `wall` part with the line's id from `from` to its top, and its faces
  beyond the cut; `buildScene` gives the line both its divider and a scene wall of the same id
  whose elevation runs from `from` (so `grid_view` 3D, the stills, GLB and OBJ raise it).

### 2026-12-02: build-ups and foundations drawn in section (SHT-62)

- `grid_view kind=section`, `grid draw --section` and the sheet's sections draw the build-ups and
  foundations. The answer's text adds one line counting them and lists what was taken; its data
  adds `section.buildUp`: `parts` (each cut wall, slab and roof with its `layers`, kind
  `solid`, `cavity`, `insulation`, `screed` or `covering`, and thickness), `footings` (`strip` or
  `beam`, under a `wall` or a `plinth`, with its `bottom` level), `ceilings` (room, `level`,
  `over`), `falls` (floor, `fall`, `from`, `to`) and `notes`. The geometry is
  `sectionBuildUp(plan, section)` in the core. New tolerance entries: `buildUpCavityWall`,
  `footingDepth`, `footingThickness`, `footingProjection`, `groundBeamDepth`,
  `groundBeamProjection`, `roofFall`, `ceilingVoidLeast`.
- No new code in the record.

### 2026-12-02: chimneys, dormers and a shopfront's parts drawn in every view (SHT-63)

- `floors[].facadeParts` (optional): each `{ id, kind, side?, at?, width?, depth, height, base?,
  blades? }`, `kind` one of `chimney`, `fascia`, `sign-band`, `pilaster`, `stall-riser`, `louvre`.
  A chimney states `at` and `width` and no `side`; every other kind states `side`; a fascia, a sign
  band and a louvre state `base`; `blades` is a louvre's. Heights are metres above the floor's
  level. `grid_set` writes the list on a floor (`set: { "facadeParts": [...] }`); rooms text has no
  words for them yet and its read-back leaves them out.
- `buildScene` gives `facadeParts` (each `{ id, kind, onRoof, solids }`, dormers among them, kind
  `dormer`) when a floor has any; the GLB writes each as a node `facade_<id>` in the floor's shell
  group, with `gridFacadePart` in its extras, and the OBJ as an object `facade_<id>`.
- A facade (`grid_view` and `grid_export` elevations) has faces of the new kind `part`, each with
  `part` (the id) and `partKind`, and `parts` lists the ids it shows. The elevation's left-out list
  no longer has the `dormer` kind.
- A section's parts and the faces beyond it have the new kind `facade`.
- `floor/dormers-not-drawn` keeps its code and now says that the IFC and DXF files and the take-off
  do not show the dormers yet.
- New code `floor/facade-part-misplaced` (`worth-a-look`): a facade part whose width, round its
  `at`, takes in no outside wall on the side it names, or a chimney whose top is no higher than the
  roof where it stands; it is left out.
- Two new rows of the tolerance table: `louvreBladeSpacing` (0.15 m) and `louvreBladeThickness`
  (0.04 m).

### 2026-12-02: a revision block, the brief and the seen notes on a sheet (SHT-64)

- No new code in the record. No plan field.
- `grid_sheet` takes `include`, a list of `revisions`, `brief` and `seen`, with layout `client`,
  `check` or `access`; it is refused with layout `drawing` or `options`. Each adds one page of kind
  `summary` at the end, titled `Revisions`, `Brief` and `Notes seen` (in the sheet's language).
  `grid sheet` takes the same as `--include revisions,brief,seen`.

### 2026-12-02: a labels switch on draw, view and sheet (VEW-116)

- `grid_view` (kind plan) and `grid_sheet` (layout drawing) take `labels`: `rooms` (default),
  `units` (each flat of the plan's `flats` once, by its name, in its largest room on the floor;
  every room when the floor lists no flats) or `none`. `grid_view` refuses it with `floor=all`
  and for kinds other than plan. No new code in the record.

### 2026-12-02: each floor's level in the title of its plan and sheet page, and the ground at outside doors (VEW-117)

- `grid_view`, `grid_export` and the sheet pictures: on a plan of more than one floor the picture's title and the sheet's title block carry "floor level +x.xxx" (the top of the floor's slab, from the plan's datum), and each outside door with a known ground has a `door-level-mark` (`data-level` the ground's level in metres). `marks.doorLevels: false` leaves the marks off. No new code in the record.

### 2026-12-02: the roof plan, every roof drawn from above (VEW-118)

- `grid_view` takes `kind=roof` (with `look` only): the roof plan's picture, its text (each roof by floor with its shape, pitch, eaves and top levels and area, the lines by kind, the falls, and what is not drawn: no fall on a flat roof, no dormers yet) and `roof` in the data (`roofs`, `lines` counted by kind, `falls`, `unknown`, `scaleBar`); `ids` lists the rooflights. A plan with no roof to draw is refused. One new tolerance, `roofPlanSameLine`. No new code in the record.

### 2026-12-02: a window or door set back in its wall (VEW-119)

- The plan file: a door or window MAY state `set`, `"inside"`, `"middle"`, `"outside"` or a depth
  in metres from the wall's outside face to the frame (`0.35`). Unstated, nothing changes. Any
  other word is refused by the schema.
- `grid_change_opening` takes `set`: `inside`, `middle`, `outside`, a depth such as `0.35`, or
  `none` to take it out. A doorless opening is refused.
- `grid_measure what=estimate` adds `reveals:outside` and `reveals:inside` beside `reveals` once
  any opening states a set; `reveals` is as before.
- The 3D model, the OBJ, GLB and IFC, the plan drawing (`setAt` on a drawn opening) and the facade
  (`reveal`) read the set.
- New code `opening/set-too-deep` (warning): a set deeper than its wall leaves room for its frame,
  drawn set flush with the inside face.

### 2026-12-02: wall material hatches told apart, keyed as drawn and written to the DXF (VEW-120)

- `grid_view` and `grid_export` pictures at 1:50 and larger hatch the second wall material
  crossed (was a mirrored diagonal), the third squared, and the rest closer or wider; the key
  leaves out the outside, inside and partition fills when every wall of that kind is hatched, and
  any wall drawn as a line (a railing, a low wall). The DXF writes a `_USER` pattern `HATCH` per
  wall whose type names a material, on the new profile category `wall-hatch`
  (`GRID-WALLS-HATCH`), named after its wall, with the angles and spacing of that material's hatch
  (`MATERIAL_HATCHES` in the core). No new code in the record.

### 2026-12-02: IFC4, the plan's units and presentation layers in the IFC (VEW-121)

- `grid_export` takes `schema` (`IFC2X3` or `IFC4`, for ifc only). An ifc is in the plan's display length unit (`IFCSIUNIT` with `MILLI` or `CENTI`, or a converted `FOOT`; shaku and ken are written in metres), with an `IFCPRESENTATIONLAYERASSIGNMENT` per DXF layer that holds a part; slabs, roofs, stairs, coverings and modules are on no layer. An ifc's answer names the profile as `dxfProfile` when the project has one. No new code in the record.

### 2026-12-02: floor views, saved with their own annotations and a turn (VEW-122)

- `grid_save_view` takes `floor`, `annotations` (ids of annotations and sketch items; all when
  left out, none for `[]`) and `turn` (degrees counter-clockwise) in place of `camera`: a floor
  view, kept beside the plan in `<plan>.floor-views.json`, never in the plan. Its answer adds
  `floorView`, `floorViews` and `file`, and leaves out the change's fields (the plan is not
  written). `remove=true` takes a floor view out by name. A name is one view: a camera view and a
  floor view never share one.
- `grid_sheet layout=drawing` takes `view`, a floor view's name: its floor, its annotations,
  turned, the north turned with it. A turned view refuses `split`.
- `grid draw --view` draws a floor view as its floor plan; `grid sheet --view` prints it.
- No new code in the record.

### 2026-12-02: a redacted copy of an export, safe to publish (VEW-123)

- `grid_export` takes `redact`, a list of `names`, `openings`, `doors`, `windows`, `facts` and
  `dimensions` (DXF only; refused for any other format, and for a csv or xlsx table). The answer
  gains `redacted`, the line that says what the copy leaves out, and names the file written
  `redacted.<format>` or `<plan>-redacted.<format>`. With names left out, the ids in the file and
  in `leftOutParts` and `floors` are the copy's new ids (`room-3`, `floor-1`), not the plan's. No
  new code in the record.

### 2026-12-02: look up through an atrium in eye and 3D views (VEW-124)

- `grid_view kind=eye` in a room under a void, in a void, or under rooflights answers a camera with `cut: null` and every floor in `floors`, and its text names the voids the room rises through, how far above its floor the space reaches, the rooflights it is lit from, and that `tilt` below 0 looks up. `grid_view kind=3d` with `room` naming a room under a void cuts at the top floor of the space (`cut`), not at the room's floor. Ceilings in the 3D model and the stills are open under the voids over a room and under its rooflights. No new code in the record.

### 2026-12-02: an OBJ grouped by surface class for acoustic and render tools (VEW-125)

- `grid_export` takes `profile` (obj only: `parts`, as before, or `acoustic`) and `seats` (obj
  with profile acoustic only: `blocks`, the default, or `volumes`). An acoustic obj gives every
  object a `g` line with its class, writes the classes in a fixed order, floor by floor, and says
  `# grid-profile acoustic seats=<mode>` and `# grid-classes <class>=<count> ...` in its header; a
  seating volume follows `# grid-seating-block seats=<n> first="<seat id>"`. Its `grid.mtl` adds
  `seating`. Either argument with another format, or seats without profile acoustic, is refused
  by name. New tolerance `seatBlockGap` (0.6 m): seats nearer than it at one level are one block.
  No new code in the record.

### 2026-12-02: a USDZ for a phone's AR view (VEW-126)

- `grid_export` takes `format: "usdz"`: the glb's model written as USD (`model.usda` in the zip),
  metres and Y up, the same node and material names (a name USD cannot take made one, the glb's
  kept as `displayName`), each node's extras as `customData.gridExtras` and `asset.extras` as
  `customLayerData.gridAsset`. `origin`, `modelScale`, `roofs`, `arcSegments`, `doors`, `walls`,
  `walkable` and `floor` work as for a glb; `sun` is refused for it, and no camera is written.
  The refusals of those arguments for other formats now say "GLB and USDZ" and "GLB, USDZ and
  OBJ". No new code in the record.

### 2026-12-02: try an edit or a placement without writing it, dry_run (WRT-100)

- `dry_run: true` on the tools that change a plan through the one change step (`grid_place_item`,
  `grid_add_item`, `grid_move_item`, `grid_remove_item`, `grid_furnish_rooms`, `grid_lay_seats`,
  `grid_place_bays`, `grid_add_ramp`, `grid_place_modules`, `grid_mark_zone`, `grid_move`,
  `grid_add_opening`, `grid_change_opening`, `grid_change_wall`, `grid_move_room_side`,
  `grid_merge_rooms`, `grid_split_room`, `grid_add_room`, `grid_stretch`, `grid_rename_room`,
  `grid_square_scan`, `grid_mirror`): the change is worked out on the plan as it is, refused as
  the real call would be, and answered with its verdict, its drawing problems, its notes on
  fixtures, its brief lines and what it did to the doors, with `dryRun: true` and an empty
  `written`. Nothing is written, `out` included, and no brief rename or change log entry is made.
  Tools that had a `dry_run` already keep theirs. No new code in the record.

### 2026-12-02: a room cut out of another room's corner (WRT-101)

- `grid_split_room` takes `corner` (`ne`, `nw`, `se` or `sw`) in place of `side`, with `size` (inside width, east to west) and `depth` (inside size, south to north). Two new walls close the corner room, a door goes centred in the longer one (`door_width` 0 for none; `door_from` and `door_distance` are refused), and `said` names each door and window of the room's walls that now belongs to the corner room. Give `side` or `corner`, one of the two; `depth` goes with `corner` only. No new code in the record.

### 2026-12-02: a part's id changed with every place that names it (WRT-102)

- New tool `grid_rename_id`, after `grid_set`: `id` (the part's id now), `to` (the id it is to have), `kind` (`room`, `wall`, `opening` or `item`, needed only when two kinds use `id`) and `out`. It changes the part's own id and every place the plan names it: rooms' `boundary`, `holes`, `partOf` and finish faces and bands, openings' and patterns' `wall`, an opening's `anchor.room`, an item's `pass`, a finish band's `behind`, `front`, notes, views, taped lengths, `accessible`, flats, floor types, unit types, marks and a room's entry in `written.boundaries`. It is refused, with nothing written, when no part has the id, when two kinds do and `kind` is left out, when another part of the same kind has the new id, or for a part of a fit-out's base. Its answer carries `renamed` (`kind`, `from`, `to` and `moved`, how many other places named the old id). A note set aside as seen on the part is new again, and the rooms text a plan was written from is no longer the plan's, so `grid_describe as=rooms` reads the plan as it stands. `grid_set`'s refusal of `id` names the new tool. The server has one more tool. No new code in the record.

### 2026-12-02: rooms text reads feet and inches as drawings write them, a decimal comma, and checks a row against its overall (WRT-103)

- Rooms text: a length in feet and inches may be written with a space and a dash, as drawings
  write it (`23'-7 1/2"`, `23' 7 1/2"`, `283 1/2"`, `23'7-1/2"`, `23'-7½"`); the pieces are one
  length wherever a length is taken, a point's included (`23'-7 1/2",10'-6 1/4"`). Every tool's
  length reader takes `7-1/2"` and the fraction characters (½ ¼ ¾ ⅛ ⅜ ⅝ ⅞) too. `grid draw
  --section` reads each of its four lengths with its unit.
- Rooms text: under `display ... decimal comma`, or the write's new `decimal` (`grid write
  --decimal point|comma`, `grid_write_rooms` `decimal`, as the edit tools take it; the display
  line wins when it names one), a length is read with its decimal comma (`3,20 x 2,80`, `height
  2,55`, `3,0+0,3`). Under a decimal point, a length written with a comma is refused as
  `rooms/units` with one line naming the decimal comma and both fixes. A point is still `x,y`,
  its lengths with a decimal point; a point with decimal commas in it under a decimal comma is
  refused as `rooms/syntax`, saying so.
- Rooms text: `overall <room> <room> ... <east-west|north-south> <length> [inside|outside]
  [within <m>]` checks a row of rooms, in the order they stand, and the walls between them
  against the overall taped across it, to the end rooms' inside faces or the outside faces of the
  walls beyond them. Within `within` (else the taped tolerance, 0.01 m) it is said in `guesses`
  with the chain; further off the text is refused as `rooms/overall`, the chain written out
  (`living 4 + wall 0.1 + hall 1.2 ...`) with the sum and the difference. A room standing between
  two named ones, rooms not side by side in the order written, or an unknown room is refused
  by name. Nothing is kept in the plan from the line. The grammar's survey topic names it.
- New rooms code `rooms/overall`; no new code in the record.

### 2026-12-02: double-acting doors, sliding pairs and glazed walls in rooms text (WRT-104)

- A door's `kind` may be `double-acting` (C20): one leaf hung from one jamb that swings into the
  rooms on both faces of its wall. It needs `hinge` and never reads `swing`; the plan, sheet and
  DXF draw a leaf and a swing on each face, the swing check reads both quarter discs, the 3D parts
  hang the leaf in the middle of the wall, the GLB says it swings and the IFC writes
  `DOUBLE_SWING_LEFT` or `DOUBLE_SWING_RIGHT` by its hinge. Every tool that takes a kind takes it.
- Rooms text: `double-acting`, `double acting` or `two-way` on a door line. Its hinge is guessed as
  a single leaf's when not written; `opens into|in|out` on one is warned as
  `rooms/swings-both-ways` and left out. A kind written in other words is said once in `guesses`
  with the word Grid writes. The read-back writes `double-acting, hinged <side>`.
- Rooms text: `sliding double`, `double sliding`, `sliding-double`, `double-sliding`, `bypass`,
  `by-pass`, `bypass sliding` and `sliding bypass` on a door or window line are the `sliding` kind
  (two leaves or panes passing each other, as before), said once in `guesses`. No new kind.
- Rooms text: `glazed` (also `glass`, `curtain-wall`) on a `wall <room> <side>`, `wall between`
  or `wall <room> <side> curve radius <r>` line, and `edge glazed [<h>]` on a room line, make the
  wall glass along its length. The wall names the wall type `glazed` (`{"id": "glazed", "name":
  "Glazed wall", "glazed": true}`, C24), which the plan's `types.walls` holds when a wall names it;
  no new field or convention. A `wall <room> <side> glazed` line also reaches a curve of that room
  that faces the side (a round end). Glass and solid stretches never join into one wall, and the
  pieces of one curve join only when of one type. `grid write` keeps the file's own types and puts
  the glazed type in. The read-back writes `glazed` on the wall line. `glazed` on a `virtual`
  wall or a railing is refused (`rooms/syntax`).
- The plan drawing's walls (`PlanWall`) carry `glass`, the glass lines of a wall of a glazed type,
  one per solid run, straight or along its curve; the plan picture draws such a wall filled as a
  window's opening, with its glass line (`data-part="wall-glass"`, the wall `data-glazed`).
- New rooms code `rooms/swings-both-ways`; no new code in the record.

### 2026-12-02: separating walls between homes, outdoor names written indoors and rooms grouped into a flat (WRT-105)

- Rooms text: the walls line takes `separating <t>`, the thickness of the walls between two flats
  (a bare `separating` stays the kind of the inside walls). A wall between rooms of two different
  flats (placements of flat types, their storeys above, or flats of `flat` lines) has kind
  `separating` (C23) unless a wall line states another kind; two flat placements are set apart by
  the separating thickness when no `gap` says otherwise. Written with none, the answer's guesses
  say once which flats' walls took the inside thickness. A wall between flats that the rooms as
  placed leave at another thickness is warned as `rooms/separating-thickness`. A walls line Grid
  cannot read is refused (`rooms/syntax`) with its whole form.
- Rooms text: a room named (by its name's last word, plural too) patio, courtyard, terrace, porch,
  colonnade, loggia or balcony with no `outdoor` and no `void` is warned once a line as
  `rooms/outdoor-name-indoors`, with the `outdoor <kind> [roofed|unroofed]` words to add. A name
  that says the room is closed in (enclosed, glazed, sun) is not.
- Rooms text: `flat <id> ["<name>"] rooms <room> ...` groups rooms written above it into a flat of
  no type in the plan's `flats`: each room by its id on the line's floor, else on the one floor that
  has it. Refused: a room no floor has (`rooms/unknown-room`, with the nearest id), a room in two
  flats, a room named twice (`rooms/syntax`) and a flat id already taken (`rooms/duplicate-id`). A
  room line with `flat <id>`, and a line starting `apartment`, `dwelling`, `home` or `flats`, are
  refused with the flat line's form and `grid_group_flat`.
- New tool `grid_group_flat` (change-plan, after `grid_record_taped`): `flat`, `rooms` (ids),
  `name`, `type` (a type the plan does not state is added to `flatTypes`), `lines` (flat lines, read
  as rooms text reads them) and `remove` (flats taken off, their rooms kept). A flat already listed
  holds the rooms given now; a room in another flat leaves it, and a flat left empty is taken off,
  each said. It answers with `flats` and `removed`. No wall changes. 84 tools.
- `grid_schedule of=flats` on a plan with no flats names `grid_group_flat` and the flat line.
- New rooms codes `rooms/separating-thickness` and `rooms/outdoor-name-indoors`; no new code in
  the record.

### 2026-12-02: the open plan left over, a room under a stair and projections on a wall in rooms text (WRT-106)

- Rooms text: `rest` on a room line (`room <id> "<name>" <use> rest`, or after a size and place,
  or a polygon) makes the room its outline less every other room of its floor, each grown by the
  wall between (a `wall between` thickness, a room's `walls`, the inside thickness, the outside one
  to outdoor space), worked out once the floor's rooms are placed. Rooms standing free in it are
  its `holes` (ARE-6). The answer's guesses say its area and how many rooms it holds. Refused
  (`rooms/syntax`): two rest rooms on a floor; `rest` with `inside`, `through`, a curve or in a
  unit; a room placed beside, inside or `until` a rest room with no outline of its own; a rest room
  with no other room and no outline; nothing left; rooms that cut it into pieces, each piece said
  with its area and where it is. No new code.
- Rooms text: `under <stair> [<length>]` on a room line, in place of a size and place, puts the room
  under the high end of that straight stair (laid `in <room>`, `straight`, `runs <side>`), on the
  lower of its two floors: as wide as the flight (a strip of stair room narrower than
  `underStairStrip` beside the flight is taken in), from the stair room's face at the high end back
  `<length>`, else `underStairShare` of the stair room's length. The stair room is cut round it on
  that floor; the stair is laid in the stair room as written. The walls between them have `height`
  and `heightEnd` under the flight's soffit. The guesses say its size. Refused (`rooms/stair`): an
  unknown stair, a stair not straight or not laid in a room, a room not on the lower floor, a length
  into the foot's landing, two rooms under one stair; (`rooms/syntax`) `under` with a size, a place,
  `through`, `rest`, `void` or in a unit. New tolerances `underStairStrip` (0.3 m) and
  `underStairShare` (0.5). No new code.
- Rooms text: a `projection` line (`chimney` and `breast` start the same line), `projection <id>
  ["<label>"] in <room> <side>, centred | <m> from <end>, <w> wide, <d> deep [through <floor>]
  [height <h>]`, is a square column (C25) in the plan's `columns`, against the room's face on that
  side (`<side>.<k>` when it has more than one), its width along the face, turned with a face not
  square to the drawing, with its label, `through` and `height`. Refused: an unknown room
  (`rooms/unknown-room`, with the nearest), an id taken (`rooms/duplicate-id`), an unknown floor
  (`rooms/unknown-floor`), a side the room lacks or has twice, a measure past the face's end
  (`rooms/projection`), a line Grid cannot read (`rooms/syntax`, with its form). The read-back
  writes it as a column line. No new code.

### 2026-12-02: where values came from, what needs to be accessible, and taped heights, angles and overalls, in rooms text and tools (WRT-107)

- Rooms text: `<given|measured|scanned|assumed> [<value> ...] [within <m>]` at the end of a room,
  door, window or opening line, and `mark <room|door|window|opening|wall|floor|item> <id> <source>
  [<value> ...] [within <m>]`, write the plan's `marks` (C8) on the plan's ids. A source word
  elsewhere on a room or opening line, a value the part has not, and a tolerance on a word are
  refused (`rooms/mark`); a mark line naming a part the plan does not have is kept and warned
  (`rooms/mark`). The guesses say how many marks were kept and how many are assumed. The read-back
  writes each mark as a mark line, and a kept text has the marks a tool set added at its end.
- Rooms text: `accessible` at the end of a room line, `accessible <room> [<room> ...]` and `route
  accessible [from <room>] to <room>` (also `accessible route ...`) write the plan's `accessible`
  (C14). A `route` line with points is still a drawn route. An id that is no room is kept and warned
  (`rooms/accessible`); a line not in its form is refused (`rooms/accessible`). Read back as those
  lines.
- New tool `grid_mark_source` (`parts`, `kind`, `values`, `source` with `none` to take marks off,
  `within`, `lines`): answers each mark set (`marked`) and the count; refuses a part the plan does
  not have, with the nearest id. New tool `grid_mark_accessible` (`rooms`, `route_to`, `route_from`,
  `lines`, `unmark`, `unmark_routes`, `replace`): answers the mark as it now is (`accessible`). 86
  tools.
- Taped readings (C15 widened, no new convention): `kind` (`length`, `diagonal`, `height`, `angle`,
  `overall`), `unit` (`m`, `cm`, `mm`, `ft-in`, `deg`), `outside` on a side, `corner` for an angle
  (its `length` in degrees) and `faces` for an overall. Rooms text: `taped <room> height <len>`,
  `taped <room> angle <corner> <deg>`, `taped <room> <side> outside <len>`, `taped overall <room>
  <side> [outside] to <room> <side> [outside] <len>`; `grid_record_taped`'s `lines` take them. The
  taped rows carry `kind`, `unit` and, for an overall, `outsideFaces`; an angle's figures are in
  degrees, within the new tolerance `tapedAngleAgree` (0.5 degree). Two new reasons a reading is not
  measured: `not-parallel` and `no-outside`. No new code in the record.

### 2026-12-02: an extension built across a side of the building, grid_add_extension (WRT-108)

- New tool `grid_add_extension` (after `grid_add_opening`; verb `extend` of `grid edit`): `side`,
  `depth` (old wall's outside face to the new end wall's outside face), `width` (full width when
  left out), `from`, `distance`, `floor`, `room`, `name`, `use`, `thickness`, `old_wall` (`open`,
  the default, or `keep`), `opening_width`, `door_width`, `roof` (`flat`, `mono-pitch`, `gable`,
  `hip`), `pitch`, `correction`, `out`. Its answer is every change's (`EDIT_OUTPUT`): `changed`
  says the new room, its walls, the walls carried out, the old wall and its openings, and the roof;
  `guessed` the width, place and old wall it chose. It writes the floor's `roof` with `over` the
  new room, or sets the floor's whole roof `over` its old rooms, and marks the floors above
  `overhang: meant`. Refusals name the end a width runs past and by how much, a floor whose roof
  covers it all for a sloped roof, a kept wall with no way through, and an opening a cut would
  cross.
- No new code in the record.

### 2026-12-02: a serving hatch, opening patterns on a room's side and windows up to the roof in rooms text (WRT-109)

- A window's `kind` may be `hatch` (C20): a lined hole with its sill and head and no glass. It is
  not glazed (`openingGlazed`, the sun table, the 3D view), its plan symbol is its jambs and its
  board on both faces, its 3D parts a frame the wall's whole depth, and the IFC writes it as one
  panel. `opening/window-between-rooms` and `rooms/inside-window` are never said of it. Every tool
  that takes a kind takes it.
- Rooms text: a `hatch <id> ...` line is a window line of the hatch kind; `head <m>` on any door or
  window line is the height of its top above the floor (refused beside `height`, or at or under the
  sill). The read-back writes a hatch as a window line ending `hatch`.
- Rooms text: `pattern <id> in <room> <side>, [<n>] doors|windows|openings <w> x <h> [, sill <m>]
  [, every <m>] [, margins <m> [<m>]] [, <kind>] [, floors <floor> ...]` writes an opening pattern
  (C12) on the one wall along that side, its margins set to keep it on the room's stretch; `raw
  pattern {...}` takes one as the plan file holds it. A side of no wall or of several walls is
  refused (`rooms/no-side`), a pattern that cannot be placed whole is refused with the check's
  words, and a pattern line in a unit is refused. The read-back writes every pattern (on a room's
  side when one holds it, else raw); `grid write` takes the text's patterns when it writes any, and
  `grid describe --as rooms` no longer says they are kept aside. Its answer says, as a guess, how
  many openings each pattern places and where.
- `grid_add_opening` takes `count`, `every`, `margins` and `floors`: with `count` or `every` it writes
  one opening pattern along the room's side (`side`, not `between`) and adds no plain opening.
- An opening MAY state `toRoof: true` (C20): a window whose top follows its wall's top under the
  roof, less `roofGlazingHead` (0.05 m). Its `height` is its highest reach. The 3D wall's hole is its
  shape, its frame and glass are cut into pieces no wider than `roofGlazingStep` (0.1 m), the facade
  gives it an `outline` and no `window` parts, the sun table counts its shape's area, and the check
  reads its head instead of its rectangle (`opening/too-tall` with a new wording when its head comes
  down to its sill). Rooms text: `height to roof` on a window line; the read-back writes it.
- No new code in the record.

### 2026-12-02: rooms text a line at a time, house types with variants and homes started from their kind and size (WRT-110)

- `grid_write_rooms` takes `mode` (`append` or `patch`) with `rooms` or `roomsFile`: the lines
  given are merged into the plan's rooms text as `grid_describe as=rooms` reads it, by what each
  line names (`room <id>`, a door, window, opening or hatch by its id, a place or repeat by its
  label, a wall between two rooms, a unit whole, a setting by its word), a new line at the end of
  the floor its `floor <id>` line names, else the floor whose rooms it names, else the one floor;
  the text merged is written whole. The answer's first line after the label says how many lines
  changed, were added or were as they were, and `patch` in the data lists them (null without
  mode). A line append finds already there, or a new line with no one floor to go on, is refused
  (`rooms/patch` in the record), and a refusal of the text merged ends with the lines the lines
  given stand at. `mode` with `layout`, `scan` or `from` is refused.
- `grid_describe as=rooms` takes `floor` (that floor's lines, after the lines before the first
  floor) and `room` (the lines that name the room, with its floor line); an unknown floor or room
  is refused naming the ones there. Its data holds `floors` (each floor with its rooms and lines,
  null for the lines before the first) and `lines`, and repeats the text as `text` only when it
  is short enough to fit one answer twice (under 10 KB): a longer text is the answer's text alone,
  line by line, never one escaped string in the data. A text longer
  than one answer has its floors on a comment line after the label.
- Rooms text: `variant <name>` inside a unit that is a flat type starts that variant's lines; the
  lines before the first are every variant's. Each variant is the unit and flat type
  `<unit>.<variant>`, placed as any unit is; the unit's own name is no longer placed. A plan's
  flat type MAY state `product` and `variant` (C18 widened, no new convention).
  `grid_schedule of=flats` adds `products` (each with its flats, share, area and its variants'
  flats) and each `mix` row's `product` and `variant`, and its text a line per product after the
  mix. A variant refused is `rooms/syntax`.
- New tool `grid_start_homes` (it writes new plan files, after `grid_copy_plan`): `homes`, 1 to 12
  entries, each `plan`, `kind` (`townhouse`, `detached`, `bungalow`, `flat`) and `storeys`,
  `width` (a length as rooms text writes one; in feet, the text is in feet and inches), `beds`,
  `baths` (in halves), `garage` (0 to 2 cars), `garage_at` (`front`, `rear`), `feet`, `name`;
  `replace`, `dry_run`. Each home's rooms text is written as `<plan>.rooms` and the plan from it;
  the answer's `homes` gives each one's files, storeys, rooms, outside width and depth in metres
  and what was assumed, and `texts` the rooms texts on a dry run. Every home is laid out and
  compiled before any is written, so one refused writes none; a file already there is refused
  unless `replace`.

### 2026-12-02: a planning module grid in rooms text, and rooms and stands standing free inside a hall (WRT-111)

- Rooms text: `module <width> x <depth> [at x,y] [turn <deg> [clockwise]] [centre|outside]`
  declares the planning module's grid; `module <length>` alone is as before (`5mod`), and `5mod` is
  refused (`rooms/module`) under a module of two sizes. On a room line `<a> x <b> modules` is a
  size and `at module <i>,<j>` a crossing, both measured to the grid's basis unless the line states
  `inside`, `centre` or `outside`; in a unit `at module` counts from the unit's 0,0, and `place
  <unit> as <label> at module <i>,<j>` places the unit by the corner its rooms measure to, turned
  with the grid. A room line's `at module` on a turned grid, a size in modules with no module and a
  place on a grid the text does not declare are refused (`rooms/module`), as is a `grid module` line
  beside the module grid.
- The write's answer (`grid_write_rooms`, `grid write`) adds the planning module's lines: the
  module, per floor the modules used and empty in the box its rooms take and each room's modules.
  A room with a side off the grid is the warning `rooms/off-module`. The plan gains the structural
  grid `module` (C25), x lines named by their module from the origin, y lines lettered. The result
  of `compileRoomsText` carries `moduleGrid`.
- Rooms text: `room <id> "<name>" <use|-> <w> x <d> in <room> at x,y [number "<n>"] [type "<t>"]`
  is a zone of that room (`partOf`), and `stands|booths <w>x<d> row <letter> <n>
  <east|west|north|south> at x,y [gap <g>] [rows <k>] [aisle <a>] [in <room>] [use <use>]` lays out
  numbered zones with the room type `stand` or `booth` and ids `stand-a1` and on; each is added
  with dividing lines of its own (virtual walls) once the walls are worked out. A hall not on the
  floor, a zone reaching out of its hall, overlapping zones and an id already used are refused
  (`rooms/zone`); a zone in a row's aisle, or an aisle running out of the hall, is the warning
  `rooms/aisle-blocked`. The answer adds the stands per floor and each hall's floor, zones' floor
  and circulation; the result carries `stands`. `grid_describe as=rooms` reads a zone standing free
  back as its own room line, and `mode=patch` keys a stands line by its row.
- No new code in the record: `rooms/module`, `rooms/off-module`, `rooms/zone` and
  `rooms/aisle-blocked` are rooms text's own.

### 2026-12-02: a first layout inside a stated outline on a module, and a unit repeated along a line or curve, cut to an outline (WRT-112)

- `grid_write_rooms` with `layout` takes `outline` (`<width> x <depth>`, `<area> m2`, either with
  `inside`, or `plot`) and `module` (metres). A brief with a footprint is laid out in it when
  neither is given; a brief of more than `layoutRooms` rooms, `arrangement` or `floors` with an
  outline, `outline` or `module` with `options` or without `layout`, a module with no outline, an
  outline Grid cannot read and `outline plot` on a plan with no plot, or one not a rectangle
  square to the drawing, are refused. The answer starts `First layout from the brief (...) in an
  outline of <w> x <d> m to the outside faces`, says the arrangement and the way the rows run, and
  lists each room `asked <a> m², drawn <w> x <d> m, <area> m²`; the data's `layout` is as for a
  first layout, `arrangement` null. With a module the rooms text starts with `module <m> at x,y`,
  and the hall is the fewest whole modules whose clear width is at least `layoutHall` (or the
  brief's corridor).
- Rooms text: `repeat <unit> <n> along line x,y x,y as <first label>` and `repeat <unit> <n> along
  curve x,y x,y x,y ... as <first label>`, with `from <m>`, `every <m>`, `gap <t>` and `cut to x,y
  x,y x,y ...`. A path too short for its units, a room cut away whole or in two and a curved room
  cut are refused (`rooms/size`); an opening whose side is cut away with no side facing its way is
  `rooms/no-side`; a wrong form or an outline that is no ring is `rooms/syntax`. The answer adds
  the line `Repeated along a <line|curve> (line <n>), floor '<id>': ...` and one line a placement;
  `compileRoomsText` carries `repeats` (each `line`, `floor`, `unit`, `path` and `placements`, each
  `label`, `flat`, `rooms`, `area` and `cut`). The rooms grammar has the topic "units along a path".
- New figure in the tolerance table: `repeatCurveSteps`.
- No new code in the record.

### 2026-12-02: a first layout that keeps its footprint round a main space, a shopfront, and a room that wraps a curved neighbour (WRT-113)

- `grid_write_rooms layout=…`: with no corridor in the brief, three rooms or more and one room at
  least the others' area together, the layout is `off-main` (in an outline) or that room as the
  north row alone (no outline): no hall is added, every room touches it, and the answer adds `No
  hall is added: "<room>" is the main space, at least as large as the other rooms together, and
  every room opens off it.` A footprint with one side and an area keeps both; one side alone takes
  the other from the rooms' areas. The hall and spare rooms Grid adds take the plan's language, else
  the call's `language`, else the brief's names' (`languageOfNames`), and a plan with no language
  records it in `display.language`. A room's least side is its wish's `diameter`, the largest
  `turning_circle` figure covering it, or `useTurningCircle` for a room whose name says it is
  accessible. Ids drop accents in every first layout, bars too.
- Plan file (C20, no new convention): the door kind `shopfront`, `opens.at` (the leaf's place from
  the opening's edge nearer the wall's start) and `riser` (the stall riser's height). The elevation
  gives a shopfront `window` parts with `kind: "shopfront"` and no sill; IFC writes its leaf as a
  single swing; `grid_schedule` words its kind `shopfront`.
- Rooms text: `shopfront`, `part <w> [x <h>] at <m> from <side>`, `transom <m>` and `riser <m>` on a
  door line; `wraps <room> depth <d> [from <deg>] [sweep <deg>]` on a room line and `follows <room>`
  between two polygon points. Refused with `rooms/syntax` or `rooms/size` and their own sentences:
  shopfront words on another door, a shopfront with no leaf, a leaf outside the screen, a transom
  given twice, a ring wholly round a room, pieces, nothing left, and either word in a unit. No new
  code in the record.

### 2026-12-02: rounded corners, a room round another, and curved ramps drawn as true arcs (WRT-114)

- Rooms text: `corners round <r>` after a polygon's points (refused on any other room, beside
  `follows`, and with the largest radius that fits when a side is too short); `around <room>
  [<room> ...]` on a room line with its own outline (refused with `rest`, `under`, `wraps`,
  `through`, `inside`, in a unit, round itself, round a room not on the floor, and when pieces or
  nothing are left). `rooms/overlap` for a room standing free inside another adds "write 'around
  <inner>' at the end of the line of '<outer>'". The answer says what `around` made.
- Ramp lines: `curved` is `helix`, `centre x,y` is `at`, `radius <inner> to <outer>` gives the
  middle radius and the width (a `<w> wide` that disagrees is refused), `sweep <deg>` gives the
  turns (not with `turns`). A helix takes three stretches at least. Read back, a part turn its
  turns cannot say exactly is written with `sweep`.
- Plan file (C29, no new convention): a ramp's middle line of four points or more on one circle at
  equal steps of at most `rampArcStep` (30 degrees, new in the tolerance table) is read as an arc:
  its length and slope are the arc's (a helix of 24 points a turn measures about 0.3 % longer than along its chords),
  its `pieces` are annular sectors, and the drawing's `PlanRamp` carries `curve` (centre, inner,
  outer and middle radius, arcs of at most half a turn each solid or dashed). The SVG draws it with
  arc commands (`ramp-outline`, `ramp-line`, with `data-dashed`, and `ramp-end`).
- New warning `plan/ramp-past-centre`: a curved ramp whose width crosses its own centre.

### 2026-12-02: rough sizes that reconcile, and a room placed from its survey (WRT-115)

- Rooms text: `rough [within <m>] [front <north|south|east|west>] [unknown "<name>"]`, once, for
  every floor. Under it, each floor's written rectangles are reconciled in the order written, a
  later room moved to the earlier ones: a gap or overlap up to `within` (new tolerance
  `roughWithin`, 0.3 m) to the nearest room it faces is taken into it; a side no room faces is
  lined up with the same side of a room it meets, within `within`; a room of use `corridor` (or
  no use, named hall, landing, corridor, passage or entrance) is stretched along its length to
  reach every room off its long sides, up to the next room in its way; a space no room fills,
  touching the box round the rooms on one side or none and wider than `within`, is written as a
  room with no use, id `unknown` (`unknown-2` and on), named after `unknown` or "Unknown area".
  Each change is in the answer's guesses as "'<room>' drawn <m> m <east-west|north-south>, you
  said <m> m: <why>." Rooms that rise through floors, polygons, curved rooms and rooms left over
  are never moved. An overlap past `within` is still `rooms/overlap`. Refused: a second rough
  line, a word it does not take (`rooms/rough`).
- Room lines, in any mode, never in a unit: `front of <room>` and `back of <room>` (front south
  unless `rough front <side>`; the guess says which way was taken), `between <room> and <room>`
  (the space between two rooms that stand apart facing each other, less their walls; its size
  that way `*` or that space, another refused with the space unless rough, which takes it and
  says so; `align north|east|centre` across it) and `off <room>` (the first free place along the
  room's long sides from its west or south end, north before south, east before west; past its
  end only under rough).
- Rooms text: `survey <room> "<name>" <use|-> at x,y [heading <deg>] [clockwise] [square]
  [within <m>] [room line words]`, then `sides <l> ...`, `<corner>-<corner> <l>` and `angle
  <corner> <deg>` lines, then `end`. Corners A, B, C ... round the room from the point, side A-B
  along the heading. Needs every side and 2n-3 readings in all (`square` adds the unread corners
  as right angles at a tenth of a reading's weight). Written as `room <id> ... polygon ...` at the
  fitted corners, and its readings kept in the plan's `taped` (C15) with ids `<room>-ab`,
  `<room>-ac`, `<room>-angle-b`. The answer's guesses give the readings, how many are spare, the
  closest fit or that none is spare, the walk's closing gap and the angles' sum; a reading off the
  fit by more than `tapedAgree` (or `within`) or `tapedAngleAgree` is the warning `rooms/survey`
  with both figures. Refused (`rooms/survey`): no `end`, a reading it cannot read, a corner past
  the room's, a side with no length, too few readings (with how many more), readings that leave a
  corner free, a fit whose sides cross, a survey in a unit.

### 2026-12-01: height limits per building, from a stated datum (ARE-100)

- `grid_write_brief`: `figures.building_height` takes `datum`: `{ "from": "ground" }` (as when
  left out), `{ "from": "level", "level": <m> }`, `{ "from": "road", "level": <m> }` or
  `{ "from": "grade" }`; a level is metres from the plan's 0. A level missing for `level` or
  `road`, given for `ground` or `grade`, or a `from` Grid does not know refuses the line.
- `grid_measure what=site` and the brief's lines give one `building_height` limit per building
  the plan names (and one for the floors in no building), each with `building` (its id; null on a
  plan that names none, '' for the floors in no building), `datum` (`from`, `level`), `top` (the
  level of its highest roof) and `margin` (the limit less the height, negative when over). Its
  text is `Building height of "<name>": used …, your limit at most …: met, <m> to spare.` or
  `not met, <m> over.`; on a plan that names no building it stays `Building height: …`, now with
  the margin.
- `grid_view` kind=facade and kind=section draw the brief's height limit dashed at the datum's
  level plus the limit, over the buildings it is for, add a line saying so, and give the lines in
  `facade.heightLimits` / `section.heightLimits` (`level`, `words`, `floors`). With no brief or no
  height limit, nothing changes.
- New tolerance row `gradeStep` (0.5 m): how far apart the ground is read round a building for
  the average grade.
- No new code in the record.

### 2026-12-01: a route through rooms in a set order (ARE-101)

- `grid_measure what=route` takes `via`, the rooms to go through in order, between `room` and `to`. It answers `answer.length` (the whole walk, null when a leg has none), `answer.legs` (each `leg`, `from`, `to`, `length`, `rooms`, `steps`), `answer.inOrder` and `answer.outOfOrder` (each `leg`, `room` and its `position` in the order, the walk's start being 1) for a leg that walks through a room the order puts later; with no way on a leg it answers `found: false` and `answer.noWay`. Each leg is walked from the middle of one room to the middle of the next. `via` is refused with `x`, `y`, `start`, `end`, `floor` and `width`. No new code in the record.

### 2026-12-01: slabs and roofs in the change take-off, and only new floor priced as new (ARE-102)

- `grid_takeoff for=change` (and with two `plans`): new lines `new:slab:<base|floor>:<thickness>`,
  `demolish:slab:<base|floor>:<thickness>` (m², on plan) and `new:roof:<shape>`,
  `demolish:roof:<shape>` (m², on the slope), each `assumed: true`, from the slabs and roofs worked
  out before and after the work, after the walls and openings in their list. `new:floor:<use>` now
  holds only the part of each new room that was not floor before the work; a new room that names
  a floor finish its old room did not adds that part, keyed `new:floor:<use>:<finish>`. The rule
  of the floor line changed with it. No new code in the record.

### 2026-12-01: two zones kept apart except through a named room (ARE-103)

- `grid_measure` takes `what=separation` with `from` and `to` (two zones: the rooms' fact
  `zone`, matched with capitals, spaces, dashes and underscores folded) and `through` (a list of
  room ids). Its answer holds `from` and `to` (`zone`, `rooms`), `through`, `kept`, `joined`,
  `doors` (`via`, `type`, `rooms`, `passed`: `both`, `forward` or `back`), `ways` (`rooms`,
  `steps` with `via`, `type` and `into`; `outside` for the way out), `found`, `cut`, `oneWay`,
  `unread` (a `one way` value naming neither place beside its door) and `blocked` (doorways an
  item stands in, still counted as ways). A zone no room is in, or the same zone twice, is
  refused; `through` with any other measure is refused by name.
- A door's fact `one way` (the id of the room it is passed into, `outside` for a door out) is
  read by this measure only.
- No new code in the record.

### 2026-12-01: a door locked, out of use or exit only, which routes, the walk and the check follow (ARE-104)

- New field: an opening's `state`, `locked`, `out-of-use` or `exit-only` (optional, never
  defaulted). Locked and out of use: no route, walk or way out goes through it. Exit only: a way
  out (`to: "outside"`) goes through it; a route between two rooms, the walk and the ways in of
  the access measures do not.
- New tool `grid_set_door_state` (`doors`, `state`, with `in-use` to take the state off).
- `grid_measure what=route` gives `doorStates` (`via`, `state`, `between`) in its answer, found or
  not, for the doors on its floors it left out for their state, with a line for each.
- `grid_check`: a room whose only door is locked or out of use is `room/no-route-out`, not
  `room/no-door`; a floor whose doors out are all closed is `floor/no-exit` naming them as
  doors nobody can pass.
- `grid_diff` lists a door's `state` among the fields that changed.
- No new code in the record.

### 2026-12-01: how many places fit a room, by a module (ARE-105)

- `grid_measure what=capacity` with `room` tiles the room's floor with a module, `module`
  (`prayer`, `seat` or `desk`, Grid's own sizes in the tolerance table) or the person's `width`
  and `depth`, in rows facing `wall` or a compass `bearing` (the longest side when neither), and
  answers `places`, `rows`, `floor`, `perPlace`, `facing` and `clearOf`. A count of what fits the
  floor, never an occupancy. New tolerance entries: `capacityPrayerWidth`, `capacityPrayerDepth`,
  `capacitySeatWidth`, `capacitySeatDepth`, `capacityDeskWidth`, `capacityDeskDepth`.
- No new code in the record.

### 2026-12-01: the sightline through an opening, and openings kept out of line (ARE-106)

- `grid_measure what=sightline` with `from` (a door, window or opening) gives, for each side, the
  way the middle line runs (`way`, `bearing`), what it passes (`passes`: rooms, outside, openings
  and items with `along`), where it ends (`end`, or null when it leaves past every wall), the
  openings its band reaches (`reaches`: `along`, `offset`, `overlap`, `seen`, `onLine`), the walls
  the band ends on (`stops`) and the width that leaves (`leaves`). With `to` (another opening),
  `answer.to` gives its `side`, `along`, `offset`, `overlap`, `seen`, `onLine` and `inLine`. It
  applies no rule. New tolerance `sightlineOverlap` (0.01 m).
- `grid_write_brief` takes `in_line`: `{ "openings": [a, b], "level": "avoid" }` and the like; its
  line (`wish` `in_line`, place `in_line[0]`) is met or missed by whether some of the second is seen
  straight through the first. No new code in the record.

### 2026-12-01: a route kept out of rooms, and the rooms routes share (ARE-107)

- `grid_measure what=route` takes `avoid` and `keep_to`, lists of room ids, uses or groups
  (`name=value`), and `compare`, a list of other routes as `from>to`. Kept out, the route, its
  walked length and the way for a body keep out of the rooms, and `answer.keptOut` gives the
  entries, the `rooms` kept out of, `notKept` (the rooms it starts or ends in, never kept out of)
  and `plain`, the way without keeping out (`rooms`, `length`, `passed`), null when there is none.
  With `compare`, `answer.shared` gives each route (`from`, `to`, `found`, `rooms`, `length`) and
  the `rooms` two or more pass, each with the `routes` that pass it, numbered from 1. Naming the
  start or end room in `avoid`, an entry that names nothing, and these arguments with another
  `what` are refused.
- No new code in the record.

### 2026-12-01: a hotel's keys, and staff rooms out of the bedroom counts (ARE-108)

- The plan format takes `flatTypes[].keys`, a whole number of 1 or more; unstated, a flat of the
  type is one key.
- `grid_schedule of=flats`: the data gains `keys` (`total`, `flats`, `byType` with `type`, `name`,
  `flats`, `each`, `stated`, `keys`, `net` and `outdoor`, `stated`, `staffBedrooms`). On a plan that
  says it is a hotel, or where a flat type states its keys, the text adds "Keys: N keys in M flats,
  one per flat unless its type states its keys:" and a line per type, and the rules gain the keys'
  rule. Where a bedroom is a staff room, the text adds "Not counted as bedrooms, as staff or
  back-of-house rooms: …", and the rows' and the mix's `bedrooms` leave it out.
- `grid_set` takes `kind=flatType`, for a flat type's fields by id (its `keys`); a flat type's id is
  looked for only with that kind or when no other part has it.
- `grid sheet`'s client cover: a hotel's first figure is its keys (`keys`), and its guest rooms and
  any plan's bedrooms leave out staff rooms.
- Writing rooms text over a plan keeps the `keys` each flat type of the same id stated.
- No new code in the record.

### 2026-12-01: lengths in shaku and ken, areas in tsubo and jo (ARE-109)

- `grid_set_plan` takes `area: "tsubo"` or `area: "jo"` with the new `mat` (`kyoma`, `chukyoma`,
  `edoma`, `danchi`, `listing`, or square metres such as `"1.62"`), and refuses `jo` with no mat;
  its `settings` answer gains `mat`. The plan file's `display` takes `area` `jo` or `tsubo` and
  `mat`. The reading tools' `units` take `shaku`, `ken` (areas in tsubo), `tsubo` and `jo` (by the
  plan's mat) for one call. An area in tsubo or jo is written with its square metres beside it:
  `47.7 jo (78.96 m²)`, `23.89 tsubo (78.96 m²)`. Every length argument that takes text reads
  `9 shaku`, `3 ken`, `9尺`, `3間`. CSV tables keep their m² and sq ft columns.
  No new code in the record.

### 2026-12-01: describe and check say what the brief leaves open (ARE-110)

- `grid_describe` (length line, rooms or walls) and `grid_check` end with one line naming the
  brief beside the plan (`plan.brief.json`) with its count of open questions and assumed lines,
  then each one with its place in the brief (`open[0]`, `rooms[2]`), at most twelve and a line for
  the rest. Their data carries `brief` with `file`, `open` and `assumed`. No brief, or one that
  cannot be read, adds nothing; the walk and `as=rooms` are unchanged. No new code in the record.

### 2026-12-01: each room's frontage in the room schedule (ARE-111)

- `grid_schedule` takes `frontage` with `of=rooms`: each row gets `frontage`, a list of `{ to, name, length }`,
  longest first, `to` the neighbouring room's id or null for the outside (`name` "outside"), lengths
  in metres along the room's wall faces. The text adds a "frontage" part to each line, the CSV a
  `frontage` column, and the rules a sentence saying what it measures. Without `frontage` the
  schedule is as before; `frontage` with another `of` is refused. No new code in the record.

### 2026-12-01: the ways out of an assembly building or a large hall, and the walks to them (ARE-113)

- `grid_measure what=exits` (argument `room`, optional): `answer.subjects` lists each floor whose
  kind of building is `assembly` and each hall (a room used as assembly, at least `largeHallArea`
  or `largeHallSeats` seats), or only the room named whatever its use or size. Each has `kind`
  (`floor`, `hall` or `named`), `id`, `name`, `floor`, `area` and `seats` (halls and named rooms),
  `waysOut`, `ways` (`via`, `type`), `oneWayOut`, `farthest` (`room`, `point`, `length`, and
  `walks` by each way) and `unmeasured` (rooms of a floor no walk is measured from);
  `answer.figures` gives the two figures. With one way out the text adds a line asking for the
  check. The figures are the new tolerance entries `largeHallArea` (500 m²) and `largeHallSeats`
  (100), Grid's own and said so. No new code in the record.

### 2026-12-01: the volume of each room, each floor and the building (ARE-114)

- `grid_measure` takes `what=volume`, with `room` for one room or `floor` for one floor. The text
  gives each room's floor, its clear height (from the least to the most under a sloped roof) and
  its volume, the solid under a raised floor and what a lowered ceiling takes beside it, each
  floor's sum with the solids under its raised floors taken off, the building's, and the rooms in
  no figure (outdoor space, voids and zones). The data holds `measure` (the rule's `name`,
  `measures`, `notTakenOff` and `cannotSay`, as an area measure's), `floors` (each with `area`,
  `volume`, `solids` and `rooms`, each with `area`, `lowest`, `highest`, `volume`, `raised`,
  `solid`, `loweredOff`, `underRoof` and `inside`), the building's `area`, `volume` and `solids`,
  and `left`; volumes in cubic metres. A room in no figure asked for by `room` is refused with why.
  No new code in the record.

### 2026-12-01: an outdoor space with an assembly point is a way out (ARE-115)

- An outdoor space that holds an assembly point (an item of kind `assembly-point` on its floor, or
  the site's own assembly point when it is on the ground floor) is a place of safety. A door or
  open side from a room into it is an exit of that room: `grid_measure` routes to `outside`, the
  farthest-point walk and the way-out check (`floor/no-exit`, `room/no-route-to-exit`, exit
  counts) read it as they read a door to the open air. A route may still pass through the space.
  An outdoor space with no assembly point reads as before. A door into a place of safety is also
  listed among the ways in. No new code in the record.

### 2026-12-01: the outside face first in Germany, Austria and Switzerland, and the area table by use group (ARE-116)

- `grid_areas` for `DE`, `AT` or `CH` (the plan's `site.country`, or `country`): `gross.measures` is `["grossExternal", "grossInternal"]` with `chosen: "country"` and its own reason; `gross: "both"` gives the outside face first there too. `usualGross` gives `grossExternal` for the three, so a ratio set by no named measure reads the gross external area there.
- It answers with `areaTable` there (absent elsewhere): `country`, `document` (`document`, `edition`, `publisher`, `read: false`, `status: "ai-found"`), `names` (the rows' names: `gross`, `construction`, `net`, `usable`, `technical`, `circulation`), `uses` (`technical`, `circulation`; usable is every other use), `floors` (each `floor`, `gross`, `construction`, `net`, `usable`, `technical`, `circulation`, `notSaid`), `total` (the same) and `overStairs`. `net` here counts a stair or lift on every floor it is drawn on, and the floor no room claims; `construction` is `gross` less `net`, null where the gross is not known. Its lines come before the net line. No new code in the record.

### 2026-12-01: the walkable floor as polygons and as a mesh in the GLB (ARE-117)

- `grid_measure` takes `what=walkable`, with `floor` for one floor only. Its data holds `floors`,
  each with `floor`, `area`, `pieces` (each connected piece, largest first: `area`, `rooms`,
  `outline` and `holes` as `[x, y]` points in plan metres), `joins` (the doors, openings and
  dividing lines it is joined through), `takenOff` (`items`, `columns`, `area`), `roomsLeftOut`
  and `failed`, and `units` `m`. Any other argument is refused by name.
- `grid_export` takes `walkable` (glb only; refused for any other format, as `doors` and `walls`
  are): true writes each floor's walkable floor as one mesh `navmesh_<floor>` in a group node
  `walkable_<floor>`, in a new GLB material `walkable`, its extras `gridKind: "walkable"`,
  `gridFloor`, `gridArea` and `gridRooms`. `grid export` takes `--walkable` the same way.
- In the library, `walkableFloor(plan, floorId)` and `planWalkable(plan)` in
  `geometry/walkable.ts`, and a new tolerance, `walkableLift`.
- No new code in the record.

### 2026-12-01: bays checked against walls, columns, doorways and their room, and bays found and measured (ARE-118)

- Five new warnings in the record, each with the bay's id: `plan/bay-in-wall` (the wall in
  `hits`, how far the bay reaches into its solid, past `bayClash`, 0.02 m), `plan/bay-on-column`
  (the column in `hits`), `plan/bay-blocks-doorway` (the door or doorless opening in `hits`, how
  much of its hole the bay covers within `bayDoorwayDepth`, 1 m, of it; a bay square behind a
  garage or roller door and within its width is the one it serves and is not named),
  `plan/bay-in-room` (the room in `hits`, named only when the room states a use other than
  parking or other) and `plan/bay-outside-rooms` (a bay in no room on a floor with a parking
  room, not on a car park of the site). Curved and dividing-line walls are not looked at.
- `grid_fields`, `grid_find` and `grid_count` take `kind=bay`, with the fields `number`,
  `bay kind` (standard when the bay states none), `width`, `length`, `turn`, `rooms`, `room`,
  `room name` and `room use`; `room` picks the bays standing in a room. A question with no kind
  now counts and lists the bays too.
- `grid_measure what=between` takes a bay's id as `from` or `to` (`answer.from.kind` is `bay`),
  measured between the bay's edges and named `bay "<number>" ("<id>")`.

### 2026-12-01: fixtures per room, a door to an outdoor space, a window sill limit and space per person in the brief (ARE-119)

- `grid_write_brief`: a room wish takes `items` (each a `kind` with `count`, `at_least`, `at_most`, or `per_occupants`, one in the whole plan per so many of the rooms' people), `door_to` (a room by name or id each room has a door or doorless opening straight into), `occupants` (people per room) and `area_per_occupant` (m² net per person); `per_occupants` and `area_per_occupant` need `occupants`. A new figure, `window_sill` (metres, at most, 0 allowed), measures every window's sill above its floor and takes `rooms`, `uses`, `fact` or `routes`. The new lines have `wish` `room` (or `window_sill`) and `where` as before. No new code in the record.

### 2026-12-01: gross and net area per kind of building or zone, with the core apart (ARE-120)

- `grid_areas` takes `by`: `kind` or `zone`. The answer adds `grouped` (`by`, `groups` with each group's `floors`, `net`, `byUse`, `grossInternal`, `grossExternal`, `coreShare` and `withCore`; `core` with its `uses`; `rule`) and its lines after the net by use. Each floor's gross is shared among its groups and the core by their net on it, and the core among the groups by their net in all. Without `by` the answer is as it was. No new code in the record.

### 2026-12-01: what a room, zone, item or point sees across many rooms (ARE-121)

- `grid_measure what=sight`, from `from` (or `room`: a room, zone or item id) or `x` and `y` (with
  `floor`), at `targets` (a new argument: room, zone and item ids, or an item kind such as `bed`;
  every other room and zone of the floor when left out). `answer.from` (`kind`, `id`, `floor`,
  `point`, `points`, `step`), `answer.counts` (`targets`, `full`, `part`, `none`),
  `answer.targets` (each `id`, `kind`, `status` `full`/`part`/`none`, `area`, `share`, `best`
  `{share, at}`, `full` `{share, at}`, `blockedBy` `[{id, kind, hides}]`), `answer.otherFloor`
  and `answer.seenArea`, with a PNG of the floor. Refused: no place or two places to look from, a
  wall, opening or site thing to look from or at, an item kind with no item on the floor.
- New tolerance entries `sightStep` (0.5 m), `sightPointsMost` (64), `sightUnseen` (0.001),
  `sightPicturePoints` (12) and the arithmetic `sightTurn`.
- No new code in the record.

### 2026-12-01: a total area in the brief, and where the difference goes (ARE-122)

- `grid_write_brief` takes `figures.plan_gross_area`: `value` (m², about), `measure` (`gross_internal` or `gross_external`; left out, the usual one for the plan's place, else gross internal, said as assumed), `tolerance` (a percentage above 0 and at most 50; left out, 5), `level`, `source`, `quote`. Its line (`wish: "plan_gross_area"`, `where: "figures.plan_gross_area"`, `asked: "about <value>"`, `unit: "m²"`) is met within the tolerance, and its text gives the drawn area split into rooms, walls, circulation and floor no room claims, and, when missed short, that a total names no rooms to add. `grid_diff` reads a new `value` as changed and a wider `tolerance` as weakened. An unknown figure's refusal lists `plan_gross_area` among the figures Grid knows. No new code in the record.

### 2026-12-01: one list of shortfalls against the brief (ARE-123)

- `grid_measure` takes `against`, only `brief`, only with `what=access`: the answer is `shortfalls`
  alone, every missed line of the brief beside the plan, each with `wish`, `where`, `what`, `parts`
  (`kind`, `id`, `name`, `floor`, `floorName`, `at`, `place`), `floor`, `measured`, `target`, `limit`,
  `shortBy`, `under`, `asked`, `drawn`, `unit` and `text`, plus `brief`. The list is read from the
  brief's own lines.
- `grid_measure what=access`: a door, corridor or room is set under the person's own figure only
  where the brief's lines hold it short (a door outside a scoped figure's rooms or routes, or a
  turning circle the brief measures in the empty room, is no longer said to be under it); the
  answer says how many shortfalls there are and its data carries `shortfalls`. No new code in the
  record.

### 2026-12-01: a kit's wall panels counted at a stated module (ARE-124)

- `grid_takeoff for=panels module=<width>` (and `corner=long|short|centre`, `long` when left out): `panels` in the data holds `runs` (mark, walls, kind, thickness, drawn and panelled length, what each end meets, whole count, cut width, `onModule`, the nearest lengths on the module), `panels` (mark, run, from, to, width, height, low, cut, openings), `sizes`, `totals`, `offModule`, `leftOut` (curved and garden walls) and `rule`; `format=csv` is the panel schedule, one row per panel. `module` or `corner` without `for=panels`, `for=panels` without `module`, and `rooms`, `margin` or `rates` with it are refused. New tolerance `panelFit` (0.001 m). No new code in the record.

### 2026-12-01: a unit mix by type for any building kind, in its own words (ARE-125)

- `grid_schedule` takes `of=mix`: `source` (`flats`, `rooms` or `none`), `word` (`units`,
  `suites`, `keys`, `stands` or `flats`, by the kind of building of the floors the units stand
  on: hotel keys, office suites, assembly and culture stands, home and flats flats, any other kind
  or floors of different kinds units, no kind flats for a flats list and units for room types),
  `rows` (one per type: `type`, `name`, `count`, `share`, `area`, `each`, `mirrored` on a flats
  list, `bedrooms` when the word is flats, `floors` with each floor's `count` and `area`),
  `total` and `rules`. With `format=csv`, one row per type and the total, a count and an area
  column for each floor, and a bedrooms column only for flats. A plan with neither a flats list
  nor a room that states its type gets one line saying how to give one.
- `grid_schedule of=flats` on a plan every floor of which states a kind of building other than
  home or flats leaves the bedrooms out of its text and ends with a line pointing to `of=mix`;
  its data is as before.
- `grid_compare`: each option gains `homes` (false when every floor states a kind of building
  that is not homes), and its line then leaves out the bedrooms, and the beds when there are
  none. The data keeps `bedrooms`.
- No new code in the record.

### 2026-12-01: a plan that is one flat measured to its party walls with no flats list (ARE-126)

- `grid_areas` gives `toPartyWalls` (`grossInternal`, `grossExternal`) and a line of text on a plan
  that lists no flats and names at most one building: all its rooms measured as one flat. A plan
  that lists flats answers as before. No new code in the record.

### 2026-12-01: laps round a ring, dead ends, and a long body carried through the doors (ARE-127)

- `grid_measure` takes three new `what` values and one argument, `length` (for carry).
- `what=loop` (`room` or `floor`): `answer.laps`, each `{kind: "rooms"|"band", floor, rooms, vias,
  length, round, points}`, shortest first, and `manyHoles`. A ring must go round at least
  `loopRoundLeast` (1 m) on average, twice its area over its length.
- `what=deadends` (`room` or `floor`): `answer.rooms`, each `{room, floor, point, nearest, second,
  deadEnd, partIn, partAt}`, longest dead end first; `longest`; `unreached`. `partIn` is the room
  itself when two ways out leave it with no doorway in common, null when no room on its nearest
  way has two.
- `what=carry` (`room` or `from`, `to`, `length`, `width`): `answer.way` `{rooms, length, passes,
  steps}`, each step `{via, type, from, into, measured, clear, depthFrom, depthInto, longest,
  passes, how: "sideways"|"turned"|"no"|"not measured"}`; `answer.other`, the first other way out
  that passes when the first does not; `otherWaysTried`. Refused without length and width or to.
- Two new tolerances: `loopRoundLeast` and `carryTurnStep`.
- No new code in the record.

### 2026-12-01: a route that is not found says why (ARE-128)

- `grid_measure what=route` between two rooms with no way found adds `answer.why` (`no_door`,
  `different_buildings` or `outside_only`) and `answer.whyDetail` (`out` and `in`, each a `{ room, via,
  type }` or null, and `buildings` when the plan names them), with the sentences in the text. No new code in the record.

### 2026-12-01: a curved street frontage named once, north as a bearing, and small site slips (ARE-129)

- `grid_measure what=site` names consecutive street edges that turn by no more than the new
  tolerance `frontageTurn` (30°) where they meet, on the same street and with the same set-back,
  as one frontage: "edges 1 to 12 (one street frontage, <length> along it)", one distance line
  "Edges 1 to 12, one street frontage … at its nearest, edge 5: …" and one site limit "Set-back
  from the street frontage, edges 1 to 12 …" (`edges` on that limit, `edge` its nearest edge);
  its data keeps every edge and adds `frontages` (`edges`, `length`, `nearest`, `distance`,
  `past`, `short`). `plan/setback-short` and `plan/over-boundary` are given once per frontage, at
  its nearest edge, the sentence naming "the street frontage, edges 1 to 12".
- `site.latitude`, `site.longitude` and `site.elevation` stated without `site.origin` are where
  (0, 0) is: the IFC's `IFCSITE` carries them.
- `grid_set_site` and `grid_set_plan` take `north_bearing`, degrees clockwise from up the drawing
  (0 to 360), written as `north` (counter-clockwise): 15 is -15, 270 is 90. Only one of `north`,
  `north_points` and `north_bearing` is taken.
- `plan/far-from-origin` is given only when the plan also lies further from its origin than it
  is across; its sentence says how far across it is. A plan drawn in millimetres from the origin
  is the units question's alone.
- `plan/not-checked-no-rooms` on a plan whose floors state outlines says the plan is massing,
  with its own found, needed and fix; `plan/` and `floor/not-checked-sizes-for-building` and
  `-escapes-for-building` leave out floors with no rooms.
- The canopy's descriptions (`grid_change_site`, rooms text, the schema, the edit receipt) say
  it is the crown's width across, the diameter. No new code in the record.

### 2026-12-01: a building in water is noted, and a deck can stand on piles (ARE-130)

- New codes, worth a look: `plan/building-in-water` (the footprint inside a water body's shoreline)
  and `plan/site-thing-over-water` (a deck, paving, courtyard, path, steps, pergola or bike store
  reaching over water without `piles`). The least overlap noted is the existing `siteThingUnder`.
- `grid_change_site` takes `piles` (true) for those kinds, and `grid_set` can set it; the thing's
  record carries `piles`. `grid_measure what=site` answers `waterPlacing`: each overlap with its
  area and whether the thing stands on piles.

### 2026-12-01: vehicle lanes and markings on the site, and how many vehicles each lane holds (ARE-89)

- Plan file: two new site thing kinds, `lane` (`points` along its centre line and `width`, like
  a road; `direction`, `one-way` or `two-way`, and `vehicle`, metres, for a lane only, refused by
  name on any other kind) and `marking` (a line through `points`). Both are drawn, exported and
  measured as the other strips and lines are: `what=site` totals lanes with roads by area and
  markings with kerbs by length.
- `grid_change_site` takes `kind=lane` with `direction` and `vehicle`, and `kind=marking`.
- `grid_measure what=lanes` (arguments `vehicle`, `gap`, and `from` with `to`, two lanes' ids):
  `answer.lanes` (each `id`, `label`, `direction`, `directionStated`, `length`, `width`, `area`,
  `vehicle`, `vehicleFrom` `asked`/`lane`/`grid`, `gap`, `gapFrom`, `holds`, `queue`, `spare`),
  `length`, `holds`, `markings` and, with `from` and `to`, `route` (`found`, `length`, `lanes`). A
  lane id that is no lane, or `from` without `to`, is refused. Grid's own defaults are the new
  tolerance entries `laneVehicleLength` (5 m) and `laneVehicleGap` (1 m), said as Grid's own.
- No new code in the record.

### 2026-12-01: garden levels, outdoor steps and ramps, retaining walls and pools as hollows (ARE-90)

- `site.things[]` takes `level` (any thing), `levels` (`[first, last]`, steps and a path),
  `risers` (steps), `sides` (`{ left, right }`, a retaining wall) and `depth` (a pool); steps may
  be a walking line with a `width`. `grid_change_site` takes `level` on any thing and
  `from_level`/`to_level`, `risers`, `left_level`/`right_level` and `depth`; `bank`, `bottom`,
  `slope` and the shelf stay a pond's or lake's. `grid_measure what=site` adds "The garden's
  levels" and `levels` in its data (`steps`, `retainingWalls`, `setAside`). A section adds
  `things` and crosses each pool as `water`; the plan's marks add `spots`. A door or opening from
  its wall's foot to its top is no longer `opening_too_small_to_pass` for its height. A new
  tolerance, `retainingWallDrawn`. No new code in the record.

### 2026-12-01: named site datums, and floors set against the person's flood level (ARE-91)

- New tool `grid_set_datums` (write group): `datums` (`"<kind> <level> [name]"`, kind `crown`,
  `flood`, `grade` or `other`; replaces the list, `[]` for none), `reference` (`"none"` takes it
  out) with `zero` (the ground floor's finished floor in it; datum levels are then read in it),
  `floors` and `pads` (`"<id> <distance> above|below <datum>"` or `"<id> at <datum>"`, the datum by
  id, name or kind). A floor at the plan's 0 stays there: the datums and the reference's zero move
  under it, and the answer says so. Its data has `datums` (below).
- Plan file: `site.datums` (`{ id, kind, level, name? }`, kind `street-crown`, `flood`, `grade`,
  `other`) and `site.datumReference` (`{ name, zero }`), C7 widened, optional and never defaulted.
- `grid_measure what=site` adds the datums and every floor's finished floor against them; its data
  gains `datums`: `{ datums[], reference, floors[] (level, inReference, above by datum id), flood,
  belowFlood[] }`, left out on a plan that names no datum.
- Elevations draw each datum as a dashed line (`data-part="datum-line"`) and a level mark on the
  left (`datum-level`), in the plan's units.
- New tolerance `datumLevel` (0.005 m).
- New code, worth a look: `floor/below-flood-level`, one per floor whose finished floor is below
  the highest `flood` datum the person named.

### 2026-12-01: massing outlines reshaped on every floor, and massing drawn solid in 3D (ARE-92)

- New tool `grid_shape_outline` (after `grid_move`; 73 tools): `ids` (buildings or floors; every
  floor with an outline when left out), `scale` or `width` and `depth`, `turn` (degrees
  counter-clockwise) and `dx`, `dy`, made in that order about the middle of the box round every
  outline named. A floor with walls is refused by name (use `grid_move`); an unknown id, a floor
  with no outline and a call that changes nothing are refused. Its data adds `floors` and `centre`.
- `Scene3D.massing` (the core's `massingBlock`) is a massing floor's solid, from 0 to its clear
  height; `framedBounds` is what the 3D camera frames: the walls and every stated outline.
- No new code in the record.

### 2026-12-01: a door states the ground it opens onto, and the front door starts on any floor (ARE-93)

- The plan file: an opening may state `ontoGround`, the level of the ground it opens onto in
  metres from the plan's datum (the one `site.ground` and floor elevations use). It is read before
  the site's ground at that door; the door `front.opening` names is read as opening onto the
  ground at its floor unless its own level or the site's slope says otherwise.
- `grid_check`: a door out of a floor above the ground that opens onto ground at its floor is a way
  out, and the floor is checked from it (no `floor/no-exit`, `floor/no-stair` or
  `floor/not-checked-no-stairs` for it); its other doors out keep
  `opening/door-out-above-ground`, with the stated height when they state a ground. A door out of a
  floor at the ground whose stated ground lies more than 2 m below gets
  `opening/door-out-above-ground` with that height; a door whose stated ground lies under its foot
  is not `opening/below-ground`.
- `grid_measure what=route` and `what=access`: a route out leaves by such a door; the step at the
  entrance reads the door's stated ground, and says it even when the site states none.
  `grid_describe length=walk` walks the named front door's floor first.
- `grid_change_opening` takes `onto_ground` (metres, a door or doorless opening) and `front`
  (true names it the plan's front door, false takes the name off); a window is refused. No new
  code in the record.

### 2026-12-01: measure from rooms to site things and boundary edges (ARE-94)

- `grid_measure what=between`: `from` and `to` take a site thing's id from any floor (a site thing
  is never refused as an unknown thing, and a room upstairs no longer fails the same-floor check
  against it) and an edge of the site's boundary as `edge:south` (any of the eight compass
  points) or `edge:2` (its number). The answer's `from`/`to` are `{ kind: 'edge', id: 'edge:2' }`
  for an edge, and its text names it ("the south boundary"). When several edges face the same way
  the refusal lists their numbers; a plan with no boundary says so and names `grid_set_site`.
  `from` and `to` are no longer limited to id letters in the argument schema.
- No new code in the record.

### 2026-12-01: the lots of a community, their facts and the houses on them (ARE-95)

- New tools `grid_set_lots` (lots as entries, `rows` of equal lots, `remove`) and `grid_lots` (each
  lot with its house's figures; `byStatus`, `byType`, `houses`, `overlaps`). The plan file gains
  `site.lots` (`id`, `points`, `label`, `status`, `type`, `view`, `properties`, `house` with `plan`,
  `at`, `turn`, `mirror`). `grid_find`, `grid_count` and `grid_fields` take `kind: lot`, with the
  fields `status`, `lot type`, `view`, `house plan`, `storeys`, `bedrooms`, `house net`,
  `house gross internal`, `house footprint` and `lot coverage`, and `area` and `label` for lots.
  `grid_view kind=site` draws the lots and lists their labels. No new code in the record.

### 2026-12-01: an outdoor share counted into a gross area, to the outline (ARE-96)

- `grid_areas` `outdoor_rules.<kind>` takes two more optional fields: `into` (`net`, the default,
  `gross` or `both`) and `measured_to` (`floor`, the default, or `outline`). An unknown value is
  refused by name. With neither given the answer is as it was.
- `outdoor.weighted.kinds` gains `measured` (the floor the share is taken of), `into` and
  `measuredTo`; `outdoor.weighted` gains `withGross` (`internal`, `external`; null when no rule
  counts into gross, and a figure null where the gross is not known). `withNet` holds only the
  rules that count into the net. A flat's `outdoor.weighted` counts those rules too.
- The text says where each share goes and prints the gross internal and gross external area with
  it; a room whose outline could not be worked out is measured by its floor, with a note.
- In the library, `OutdoorWeight` gains `into` and `measuredTo`, and `toWallOutline` is in
  `geometry/partyWalls.ts`.
- No new code in the record.

### 2026-12-01: the headroom bands of an area answer set by the call (ARE-97)

- `grid_areas` takes `headroom`: 1 to 4 heights in metres (0.5 to 6), each the floor of a room
  with at least that height over it, lowest first in the answer. Left out, the bands are Grid's own
  1.5 and 2.2 m. The data has `headroomHeights`, the heights the bands were given at, and the
  rule sentence under the answer names them. The useful area of a plan built in Spain still reads
  Grid's own 1.5 m band. The plan's place sets no band: a plan has no field for one.
- No new code in the record.

### 2026-12-01: routes from many rooms to many targets in one call, and a reach wish in the brief (ARE-98)

- `grid_measure what=route` takes a table of routes: starts as `from_rooms` (ids) or `from_use`
  (on `floor` when given), or one `room`; targets as `to_rooms`, `to_use` or `to`; `nearest` keeps
  each start's nearest target; `at_most` is the person's own longest walk; `format=csv` and
  `picture` (a PNG of the floor with each route as an arrow and its length). The answer is
  `{ table: true, from, to, nearest, walked, rows, unreached, yours?, width?, narrower?, csv?,
  picture? }`, each row `{ from, to, length, narrowest, via, floors, points, found, withinYours }`,
  longest first, each the route a single call gives. `x`, `y`, `start` and `end` are refused beside
  a table, and the table's arguments on any other `what`. A table walks at most `routeTableMost`
  (2000) routes. A single route's answer adds `points`, its walk's points on the drawing.
- `grid_write_brief` takes `reach`: `[{ from, to, within, level, source, quote }]`, `from` and
  `to` a room's name or a use, `to` also `outside`; its lines have `wish: "reach"` and
  `where: "reach[0]"`, and `add`, `remove` and `update` take it. No new code in the record.

### 2026-12-01: routes walked on the free floor, door to door, with the path (ARE-99)

- `grid_measure what=route` takes `walk` (`rooms`, the default and unchanged, or `free floor`).
  With `free floor`: `from`/`room` may be a room, door or opening, or `x`, `y`; `to` a room, door,
  opening or `outside`, or the new `to_x`, `to_y`; `width` is the body (half kept clear of what
  is in the way, 0.4 m when left out); the new `step_limit` leaves out doorways with a higher sill
  or change of level. The answer adds `walk`, `path`, `legs`, `through`, `doorways`, `steps`,
  `around`, `others`, `unused`, `clearance` and, to outside, `exit`; no way is `found: false` with
  `why`. `to_x`, `to_y` and `step_limit` without `walk "free floor"` are refused.
- `grid_measure what=route` with the new `along_walls` (metres) and a room gives `loops` (each a
  `path` and `length`) and `around`.
- `grid_measure what=graph` (new) gives `rooms`, `doorways` and `joins` of the plan, or of `floor`.
- `grid_view kind=plan` takes `route` ([from, to]) and draws that free-floor walk with the
  doorways it passes picked out.
- Two new tolerances, `walkProbe` (0.01 m) and `walkSampleStep` (0.5 m). No new code in the
  record.

### 2026-12-01: masterplans of hundreds of buildings (CMD-100)

- `grid_measure what=site` on a plan that names more buildings than the new limit
  `siteBuildingsListed` (12): the text has one line per building under "Each of the N buildings in
  one line", and no longer the line per face nor the line per pair of buildings. The data still
  holds every face (`faces`, `buildings[].faces`); `apart` holds each building's nearest building,
  each pair once, and the new field `apartListed: "nearest"` says so. A site of 12 buildings or
  fewer answers as before, with every pair in `apart` and no `apartListed`. No new code in the
  record.

### 2026-12-01: figure packs, each figure not yet checked until a named person checks it (CMD-101)

- `grid_measure what=figures` reads `figure-packs/*.json` beside the plan and sets each figure against the parts it is about: `answer.packs[]` with `runs`, `why` and `area`, and each figure's `label` ("a figure from <document edition>, clause <n>, not yet checked", or "checked by <name> on <day>"), `status`, `checked`, `applied` (false for `disputed`), `measured`, `short` and `parts`; `answer.problems` names a pack file it could not read; `answer.counts` counts unchecked, checked, sample and disputed figures. `name=sample-access` or `name=sample-small-home` sets Grid's invented samples against the plan. Rely only on a figure whose `checked` is true. No new code in the record.

### 2026-12-01: a route with a width says when it meets a stair, and a refuge ends it (CMD-102)

- `grid_measure what=route` with a width adds `meets` to its `answer`: `kind` (`stair-end`,
  `stair-through` or `refuge`), `room`, `refuges` (the marks' ids; empty for a stair) and
  `onStair` (true when the room is a stair). It is null when the way meets neither. A stair room
  is a room used as a stair, or an end of a stair the plan joins its floors by; a lift is not.
  `through` and `narrower` are as before.
- A refuge is an item of kind `refuge` (`grid_place_item`), found by the room that holds its
  middle. The text adds one sentence after the way's line, from `route.meets.*`.
- No new code in the record.

### 2026-12-01: roof lights counted in each room's daylight table (CMD-103)

- `grid_measure what=sun` gives each room `rooflights` (`id`, `width`, `length` on the slope,
  `area`, `faces`, `bearing`; `faces` and `bearing` null on a flat roof), `rooflightArea` and
  `rooflightToFloor`, and a "roof light" line after the window walls. `windowArea` and
  `windowToFloor` are unchanged: roof lights are never added to them. No new code in the record.

### 2026-12-01: the margins when a shape fits a room (CMD-104)

- `grid_measure` `what=fit` answers with three more fields and lines: `margins` (`north`, `east`,
  `south`, `west`: how far the shape could slide each way before it met a wall or a fixture, null
  when it does not fit), `largest` (`width` and `depth` of the largest box of the same proportions,
  or `diameter` of the largest circle, with `scale`, `at` and `turned`) and `out` (`body`, the
  width that must get out, a box's narrower side or a circle's diameter; `found`; `doors`, each
  with `via`, `type`, `into`, `clear`, `passes` and `narrowedBy`). Arguments and the existing
  fields are as they were. No new code in the record.

### 2026-12-01: a free-standing short wall in a room is fixed with a column, not a room (CMD-105)

- `wall/stands-in-room` and its line fix name columns first (a `column` line in rooms text,
  `columns` in the plan file) for a pier, a post or a column, then a room marked "inside" for a
  pod or a cupboard. No new code in the record.

### 2026-12-01: a room's field or fact read through a door, and its difference across it (CMD-74)

- `grid_fields`, `grid_find` and `grid_count` know two new door fields, `from room` and
  `into room` (the room's id, `outside` where none is, null on a door with no swing, a window or a
  doorless opening), and read any room field or fact through a door as `from.<name>`,
  `into.<name>` and `across.<name>` (into less from, a number; a fact of text such as `"15 Pa"` is
  read as its number when both sides give the same unit). They take conditions, `by` and `sum`
  as any field. A field no room has, a field of coordinates, a second reading through a door or
  `across.` of text Grid works out is refused, saying why.
- `grid_schedule` takes `across` (a room field or fact) with `of=openings` or `of=doors`, refused
  with any other `of`. Each door's row, or each door of a type, gains `across`: `field`, `from` and
  `into` (each `{ room, value }`, null for a door with no swing), `difference` and `unit`; every
  other opening's row gains `across: null`. The text adds `"pressure": from "Gowning" 15 into
  "Fill room" 30, a difference of +15` to each door's line (`of=openings`) or lists each door's
  under a heading (`of=doors`); the CSV of `of=openings` adds `opens from`, `<name> from`,
  `opens into`, `<name> into` and `<name> difference`.
- No new code in the record.

### 2026-12-01: zones marked inside one open room by an outline or a strip (CMD-75)

- New tool `grid_mark_zone`: `room`, `name`, `use`, and `outline` (corners `"x,y"`) or `side`
  with `depth` or `share`; `zone` draws an existing zone of the room anew, `remove` takes it out
  with the dividing lines only it lists. The zone is written as a room with `partOf` and
  dividing lines `<zone>-line`, so `grid_areas`, `grid_measure what=seats`, `grid_count by="item
  zone"`, the drawing and the sheet read it as a zone. The answer carries `zone` (`id`, `room`,
  `name`, `use`, `area`, `share`, `lines`, `items`, `seats`, `desks`, `covers`; `removed` on a
  remove). An outline that crosses itself or leaves the room, a zone overlapping another zone of
  the room, a zone of a zone, a strip taking the whole room or falling in two parts, and a zone
  along a curved wall are refused, writing nothing. No new code in the record.

### 2026-12-01: rooms and room blocks that repeat, as types counted per floor (CMD-76)

- `grid_schedule of=types` (new value): every type of room or block (a flat, a unit placed by a
  `place` or `repeat` line of the rooms text the plan was written from) with its name, kind
  (`flat`, `unit`, `room`), count, net area each and in all, the room types a block holds, and
  each floor's count with the labels or ids of its members; `leftOut` the rooms that could not be
  drawn, `fromText` whether units were read, and `rule`. Text or CSV; `floor` keeps one floor.
  Rooms are one type when their use, finishes and kinds of opening are equal and their sides, ordered
  by length, their openings' sizes and their areas differ by no more than `repeatSame` (1 cm, a new
  tolerance), so a mirrored or turned room is its type's. Names come from the flat type, the unit or
  the use, lettered A, B… most first.
- `grid_fields`, `grid_find` and `grid_count` know a room field `repeat type` (its block's type,
  else its own). `by=type` (and `where` on `type`) means `repeat type` on a plan where no room states
  a room type; on a plan where one does it is still the room type.
- `grid_areas by=type` adds the net by type (`byType`, `byTypeRule`; a line per type in the text and
  the CSV). Without `by`, the answer is as it was.
- No new code in the record.

### 2026-12-01: rooms named by their number everywhere (CMD-77)

- Every tool argument that names a room (`room`, `with`, `to`, `against`, `rooms`, `between`,
  `opens_into`, `seen_from` and the rest) takes the room's id, else the number the plan states for
  it, else its name when exactly one room has it (capitals and spaces at the ends are ignored). A
  view's `crop` term reads a number first, then a name. `grid_measure what=between` and the
  rooms of `grid_add_item`, `grid_move_item`, `grid_remove_item`, `grid_set_finishes`,
  `grid_set_phase` and `grid_add_bays` read them too.
- A word that fits several rooms is refused (`not-in-plan`) with "fits N rooms" and each listed
  as `number name (id)`; a word that fits none lists the nearest rooms, ranked by id and by
  number, a numbered room as `number name (id)`, an unnumbered one as `"id" ("name")` as before.
- `grid_schedule of=rooms format=csv`: when any room states a number, the header is
  `number,count,room id,...`: `number` is the stated number (empty for a room that states none),
  `count` Grid's running count. With no stated number it is `number,room id,...` as before. The
  rows of the tool's data (`number`, `roomNumber`) are as before.
- No new code in the record.

### 2026-12-01: the openings existing against proposed, with hole area and status (CMD-78)

- `grid_schedule` takes `compare` with `of=openings`: `phase`, a marker's name or a version as
  `grid_diff since` names one, or another plan file in the project (a marker wins over a file of
  the same name). The answer's data is `compare` (`kind`: phase, marker, version or file, and
  `name`), `rows` (each with `id`, `mark`, `type`, `floor`, `floorName`, `face`: a compass point
  or `inside`, `between`, `rooms`, `existing` and `proposed`: `id`, `mark`, `width`, `height`,
  `sill`, `area`, `blocked`, or null; `change` in square metres and `status`: kept, widened,
  narrowed, altered, new, reopened, blocked or removed), `faces`, `rooms` and `total` (`key`,
  `name`, `openings`, `before`, `after`, `change`), `counts` by status and `rule`. An opening with
  the fact `blocked: true` is a blocked-up hole of no area. `compare` is refused with any other
  `of` and beside `state`; `phase` is refused on a plan that states no phase. The CSV has a `row`
  column: `opening`, then `face`, `room` and `all` for the totals. No new code in the record.
- `grid sheet --layout check` on a plan with phases ends with a page "Openings, existing and
  proposed" from the same rows, compared by phase.

### 2026-12-01: zones drawn across the plan by lines, which split rooms and mark bulkheads (CMD-79)

- New tool `grid_zone_lines`: `zones` (each `id`, `name`, `from`, `to`), `axis` x or y, `floor`,
  `fact`, `fire_doors`, `rating`, `thickness`, `door_width`. It splits the rooms the lines run
  through, sets the facts `bulkhead` ("fz1 / fz2") and `fire rating` on the walls on the lines,
  `fire door` and `fire rating` on their doors, and `zone` and `zone name` on every room, so
  `grid_count by=zone` reads them. The answer carries `zoneLines` (`zones` with `rooms` and
  `area`, `between` with `walls` and `doors`, `split`, `notSplit`, `noZone`). Overlapping bands
  and a zone given twice are refused, writing nothing. No new code in the record.

### 2026-12-01: every option held to one brief in grid_compare (CMD-80)

- `grid_compare` takes `brief`, a `<name>.brief.json` inside the project; left out, the first
  option's own brief is the one when two or more options keep a brief. Its answer adds the one brief's lines after the comparisons,
  and its data `brief`: `{ file, from, beside, options, lines }`, each option with `own`
  (`same`, `differs`, `none`, `unread`), `lacks`, `adds`, `met`, `missed`, `open`, `differs`, each
  line with `where`, `wish`, `about`, `level`, `asked`, `unit`, `states` and `drawn` by label. A
  `brief` that is no brief file, is not there or cannot be read is refused. Fewer than two
  options with a brief, and none named, leaves the answer as before; the lines' rule is added to
  `rules` in the data.
- No new code in the record.

### 2026-12-01: markers listed with their dates, and a marker name already set is no longer replaced unasked (CMD-81)

- `grid_mark_start` takes `list: true`: it answers each marker's `name`, `at`, `by`, `note` and
  whether it keeps a brief (`brief`) in `listed`, oldest first, and writes nothing. It is refused
  with `remove` or `replace`.
- A name the plan already has is refused, saying when it was set, by whom and why, and the markers
  there are; nothing is written and the stored version stays. `replace: true` sets it all the
  same, and the answer's `replaced` is true. `written` and `name` are null when listing, and
  `listed` is empty otherwise.
- No new code in the record.

### 2026-12-01: named, ordered stages of work in one plan (CMD-82)

- `grid_set_stages` (new) keeps the stages beside the plan in `<plan>.stages.json`, never in the
  plan: `stages` (each `{id, name, start?, end?}`, in order) and `stage` with `builds`, `removes`
  (ids), or `clear`. `grid_stages` (new) lists each stage's `builds`, `removes`, `temporary` and
  its `net` and `grossInternal` after it, with `before` and the parts `temporary` over the work.
  `grid_areas`, `grid_describe`, `grid_view`, `grid_find` and `grid_schedule` take `stage` (id,
  name or number): the plan is read with that stage's work as its phases, before `state` is
  applied; the answer opens with the stage and gives it in `stage` in the data (not in a CSV or
  rooms text). `grid_diff` takes `stage`, comparing before that stage's work with after it, as
  `since=phase` does. No new code in the record.

### 2026-12-01: a start marker kept by itself at the first change (CMD-83)

- The first change to a plan that existed keeps the plan before it as the marker `start`, with the
  brief beside it, `by` the asker and a note saying Grid kept it. Nothing is written when a marker
  named `start` is there or the plan already keeps 20 markers. `grid_diff` with no `since` then
  compares with it.
- `grid_diff` and `grid_restore` take `since: first` (the plan before the first change in the
  change log) and `since: previous` (the same as `last`).
- The refusal when there is nothing to compare with says what can be done now: make the change
  (the first one keeps `start`), set a marker with `grid_mark_start`, or name a version from the log.
- The server's instructions, the guide and the skill tell an agent to check for a version to
  compare with before the first change.
- No new code in the record.

### 2026-12-01: grid diff against another plan file (CMD-84)

- `grid_diff` takes `against`, a plan file in the project: the earlier side, read as the plan is, with
  the same pairing and answer as a marker (`since` in the data is `{ kind: "file", name }`). Give it
  instead of `since` and `to`; both together are refused. The file must be inside the project folder.
  No new code in the record.

### 2026-12-01: a fit-out that changes its base as its own work, and bases on bases (CMD-85)

- A plan's `base` may name a plan that names a base of its own; it is read as it stands after its
  own work. A chain that comes back round is refused: "… its chain of base plans comes back to
  "<plan>", which it has read already …" (`base.chain.round`). The refusal "names a base of its
  own" is gone.
- A fit-out's wall or opening with a base wall's or opening's id that states `phase` restates that
  base part and is read in its place; one that states no phase is still refused as a clash.
- The base's rooms (after its own work) are read in as `existing`, after the fit-out's own,
  unless the fit-out has a room with the same id or one over the same floor; a base room on a wall
  the fit-out restates as `demolished` is `demolished`. `grid_areas`, `grid_check`, `grid_describe`
  and every reading tool see them; `grid_describe as=rooms` and `grid write` leave them out of the
  fit-out's own parts, as they leave out the base's walls.
- The edits (`grid_change_opening`, `grid_move_room_side`, `grid_merge_rooms`, `grid_add_opening`
  and every other tool that changes the plan through a patch) no longer refuse a change to a base
  wall, opening or room: the change is the work, and the answer says "The base plan "<plan>" is not
  changed: "<id>" … written into this fit-out …" (`base.work.restated.one`, `.many`). Still refused,
  with nothing written: a correction (`correction: true`) or a change of the whole plan that reaches
  a base part (the old "That change would touch the base plan" refusal), a change that would take a
  base part out of the plan altogether (`base.work.gone`), and any change to a base column, grid,
  stair or item.
- In a plan with phases, a new room on an existing wall that an edit makes longer now takes the
  added stretch into its outline, as an existing room does, instead of being left short of it.
- `grid_start_fit_out` takes a base that names a base of its own.
- No new code in the record.

### 2026-12-01: a plan compared with a DXF or IFC drawing (CMD-86)

- New tool `grid_diff_drawing` (`plan`, `against`, `within`, `layers`, `units`, `floor`,
  `picture`), a reading tool right after `grid_diff`. Its data: `against` (`file`, `format`,
  `unit`), `within`, `floors` (each plan floor with the drawing's `storey` and `storeyName`),
  `agree`, `differences` (each `n`, `part` room, wall or opening, `status` differs, plan (only
  the plan has it) or drawing (only the drawing), `floor`, `id`, `source` (the DXF handle or IFC
  GlobalId), `at` (x, y), `by` (metres apart, or null) and `text`), `alike`, `counted`,
  `elsewhere` (nothing of the drawing lies where the plan has a part), `notes` and `picture`.
- `grid diff` takes `--against`, `--within`, `--layers` and `--units`; `--since`, `--to`,
  `--rooms` and `--show` are refused beside `--against`, and `--within`, `--layers` and `--units`
  without it. `--json` gives the same data as the tool.
- Three tolerances: `drawingApart` (0.02 m), `drawingLineShortest` (0.1 m) and `drawingSearch`
  (1 m).
- No new code in the record.

### 2026-12-01: blocked-up openings recorded, drawn, and reopened as work (CMD-87)

- `blocked: true` in an opening's `properties` is read: `glazed` is false for it, the sun and
  window table and the eye view count no glass, the routes and ways out never pass through it, and
  `grid_schedule of=doors` and `of=windows` leave it out of their types and `count`. `grid_view` draws it as wall with a dashed outline (`data-part="blocked-opening"` in
  plan, `facade-blocked` and, for `infill: recessed`, `facade-blocked-reveal` in elevation).
- On a plan with phases, `grid_set_facts` that sets `blocked` on an opening that stood before, or
  takes it out, keeps the opening as it stood as `<id>-before`, demolished, and makes it new, as a
  changed size does; the answer says so.
- `grid_takeoff for=change`: a demolished blocked opening is the line
  `demolish:infill:<kind>:<thickness>` ("Infill taken out of blocked-up openings", m²), not a
  demolished door or window; a new blocked opening adds no new door or window and takes nothing off
  the infill of the open one it replaces; a blocked opening in a demolished or new wall is wall.
- No new code in the record.

### 2026-12-01: a wall taken down and rebuilt in its place, the rooms on it kept (CMD-88)

- New tool `grid_rebuild_wall` (`plan`, `wall`, `thickness`, `keep`, `out`), the verb `rebuild` of
  `grid edit`: the wall keeps its id and becomes `new` at `thickness`; its old self is added as
  `<id>-before`, `demolished`; the doors and windows in it that state no phase are marked
  `existing`; its centre line stays, or the face toward the room `keep` names. Refused: a wall
  that is already new or to be demolished, curved, a dividing line, a base's wall, or a `keep`
  room on neither face. The answer's data gains `rebuilt` (`wall`, `old`, `thickness`, `was`,
  `rooms`, `openings`, `carried`).
- Reading: a demolished wall and a new wall in its place (ends within the new tolerance
  `rebuiltEnds`, 0.01 m, along one line, the thinner centre line inside the thicker wall) are one
  wall rebuilt. A room or opening on either is no `room/phase-wall` or `opening/phase-wall`, and
  each state (`planInState`, the reading tools' `state`) reads it against the wall that stands
  then. In the library, `wallRebuilds`, `rebuildsInPlace` and `wallsAsTheyStood` in
  `geometry/rebuilds.ts`.
- `grid_diff since=phase`: the change line of a rebuilt wall reads "Wall "<id>" is taken down and
  rebuilt in its place, from <a> to <b> m thick." and the wall is compared under one id.
- `grid_takeoff for=change`: lines `demolish:wall:<kind>:<t>:rebuilt` ("Walls taken down to be
  rebuilt, <kind> <t> m thick") and `new:wall:<kind>:<t>:rebuilt` ("Walls rebuilt in place, ...")
  in place of the plain wall lines for such a wall; no `make_good:floor` for it.
- `grid_phase_from`: a wall whose only change is in its place (its thickness) keeps the rooms and
  doors on it that are the same in both plans existing, rather than new beside `<id>-before`.
- No new code in the record.

### 2026-12-01: the change in the mix and the lettable area in grid_compare, rooms paired by place (CMD-89)

- `grid_compare`: each comparison's data gains `mixChange`: `types` (each `{ type, before, after,
  change }`, only the types whose count changed, largest change first), `rooms` and `lettable`
  (each `{ before, after, change }`, `lettable` in m² by the same rule and `lettable_uses` /
  `lettable_tenures` as the option rows). The text adds one line after the verdict: `Mix of the
  lettable rooms by type: storage 1.50 × 3.00 m 62 → 0 (-62); storage 3.00 × 6.00 m 0 → 16 (+16); 62 → 16 rooms in all (-46). Lettable
  … → … (…).`, naming up to four types whose count changed by two rooms or more, the rest counted in the data; no line when no type changed by two rooms (the rows by name tell it).
- A room row whose name is in both plans, whose net changed by more than `compareResize` (0.25)
  of the larger, and whose box overlaps the other's by less than `comparePlace` (0.5) of the two
  together on one floor is now two rows, `before → none` and `none → after`, each with
  `notSameRoom: true`, and the text says it once: `"Unit R1" 4.50 out, 18.30 new`; the verdict
  counts both. A name held by several rooms is summed as before.
- Two new tolerances, `compareResize` and `comparePlace`. No new code in the record.

### 2026-12-01: one design in several sizes, with shared types and one take-off across them (CMD-90)

- New tool `grid_write_sizes` (hint `write-file`), after `grid_copy_plan`: `design` (a file
  ending in `.sizes.json`), `rooms` (rooms text with `$name` figures), `sizes` (each `name`,
  `values` and optional `file`, `<name>-<size>.json` beside the design by default; at most 12),
  `types` (merged into the design's by id, only the values that change; a new type with its
  name), `parts` (part id to type id; null takes it away) and `replace`. Its data: `design`,
  `made`, `said` (what changed in the design's types and parts), `written` (each `size`, `file`,
  `rooms`, `toLookAt`, `typed`), `table` (`columns`, `rows` each `key`, `label`, `unit`
  of `m`, `m2` or `count`, `values`) and `difference` (null on the first write; else each `key`,
  `label`, `unit`, `column`, `before`, `after`, `change`).
- New tool `grid_sizes` (read): `design` or `plans` (2 to 12). Its data: `design`, `sizes` (each
  `name`, `file`, `state`: `as written`, `changed since written`, `not written by the design` or
  `not there`, and `values`), `table` and `changed` (the difference in each size changed since the
  design wrote it, from the plan its change log kept).
- Refused, with nothing written: a size changed since the design wrote it, or a plan already at a
  size's file the design did not write, unless `replace`; a size that misses a figure the text
  uses or gives one it never uses; a figure named as a unit's setting; a part no size holds; a
  type the design does not hold; a size whose text fails (the size is named, and no size is
  written).
- Each size written is one entry in its own change log (tool `grid_write_sizes`), so `grid_undo`
  on it puts back the plan it replaced. The tool server lists 77 tools.
- No new code in the record.

### 2026-12-01: one change over many rooms or openings, brief lines left out when unchanged, and a floor added on any plan (CMD-91)

- New tool `grid_change_rooms`, after `grid_set_finishes`: rooms by id in `rooms`, or picked by
  `floor` and `where` as `grid_find` picks them; then `merge`, or `split_side` with `split_size`
  (`split_name`, `split_use`), or `side` with `by`; and `use`, `name` (`#` is the room's place in
  the order) and `number_from` (`number_step`), in `order` (`found`, `west-east`, `east-west`,
  `south-north`, `north-south`). One patch, written once and undone once; its data adds `rooms`
  (the ids picked) and `numbers` (`{ room, number }`). A room that cannot take the change refuses
  the whole call, named, with nothing written.
- `grid_change_opening`: `opening` is no longer required; `openings` (ids), `floor` and `where`
  pick several, each given the same change in one patch, and the data adds `openings`. `room`
  and `side` still move one opening only.
- Every edit tool's text lists the brief's lines the change moved and every line missed, and one
  line counting the rest ("Lines met or open as they were before the change, left out: 3 (2
  met)"), or one line when none moved and none is missed. `brief.lines` in the data still holds
  every line.
- `grid_add_storey`: `building` is optional on a plan with no building record; the floor goes on
  top of the plan's floors, and floors the plan only implied are written into `floors`. A plan
  with buildings still needs `building`.
- No new code in the record.

### 2026-12-01: grid_compare's picture shows what differs and what is compared (CMD-92)

- `grid_compare` with `picture` true draws the marks, captions and heading above, in the call's
  language (`compare.sheet.*` in the message files); `grid_view` and the sheets are drawn as
  before. The written answer's option lines leave out the bedroom and bed counts of an option with
  neither, and `openings changed` leaves out an opening whose width, height or sill reads the same to
  the centimetre. No new code in the record.

### 2026-12-01: a side moved for one room only, with a jog, and rooms of different sizes knocked into an L (CMD-93)

- `grid_move_room_side` takes `only` (a boolean). With `only: true`, a wall of the side that runs
  on past the room is cut at the centre line of the wall meeting it where the room's side ends;
  the longest piece keeps the wall's id, the others are new walls (`<wall>-a`, `-b`, `-c`), and
  only the room's piece moves. Moving out, the walls at the cut follow; moving in, they keep their
  place. Every room whose outline would be left open takes the wall at the cut into its wall list
  between the two pieces. The answer says "Only the part of wall ... moved" with the pieces and the
  walls that close the step. Refused, with nothing written: a door or window across the cut (named),
  no wall meeting the side where it ends inside the room, a wall at the cut at an angle, or an
  outline no wall at the cut closes. On a side the room has alone, `only` moves it as before and
  says so. `by` and `to` work as before, and a refusal still gives the largest move that fits.
- Without `only`, a side move whose wall runs along other rooms on the room's own side adds a
  guess naming them ("... grew too" or "... shrank too") with the call that keeps them; the guess
  that rooms "give" or "take" the move names only rooms across the wall now.
- `grid_merge_rooms` reads the stretch two rooms share on the walls' faces as well as by the walls
  their sides name, so a side drawn as two walls in one line (a smaller room's party wall beside
  an outside wall) merges into an L. A wall that ends within the cut wall's body counts as meeting
  it, so the L's corner keeps no stub of wall. The refusal "do not share a wall" lists only rooms
  with a shared stretch, one room on each face.
- The library's `moveRoomSide` takes `only`. New tolerance `cutPieceShortest` (0.05 m). No new
  code in the record.

### 2026-12-01: two-way counts, ratios, dates, headcounts and colour by any fact (CMD-94)

- `grid_count` takes `then_by` (only with `by`) and `per` (only with `sum`, a field of numbers).
  Each group gains `split` (its cells, each `value`, `count`, `sums`, `missing`, `ids`) with
  `then_by`, and `ratios` (by summed field, the sum over the group's total of `per`, null where
  that is 0) with `per`, as does `total`. New `thenBy`, `per` and `notNumbers` (by summed field,
  the text values not added, each `{ value, count }`); the text says them.
- New field `occupants` on rooms and floors for `grid_fields`, `grid_find` and `grid_count`: the
  people the occupancy file seats there, a count; not stated with no occupancy file or one Grid
  cannot read. A fact called `occupants` is asked for as `properties.occupants`.
- A condition's `<`, `<=`, `>`, `>=` and `=` compare two ISO dates (`YYYY-MM-DD`, optionally with
  a time) as dates; a value that is no date does not meet an ordering test with a date.
- `grid_view colour` and `grid draw --colour` share one colouring: a field whose every value on the
  floor is a number is on a seven-step ramp, keyed lowest first, in bands of equal width past seven
  values (`"10 to 20"`). `grid_view colour=finish` is the floor finish tint, no longer refused.
  `grid draw --colour <field>` refuses a name the plan has no field or fact for, with the nearest.
- New code `room/number-twice`, worth a look, on each room after the first that states a number.

### 2026-12-01: describe groups doors, windows, columns and bays that repeat (CMD-95)

- `grid_describe` (rooms and walls lengths, person and agent): openings of one room with the same
  type, width, side and what lies beyond, and openings of one wall with the same type, width and
  sides, come as `x<count> <type><width>><to> <side> [every <spacing>] ids <runs>` (a wall's
  `x<count> <type> w<width> from <offset> [every <spacing>] <rooms> ids <runs>`), the spacing given
  only when every gap between centres is equal, the ids as runs (`dock1-dock60`, at most twelve
  shown and `+<n> more`). Columns of one shape, size and room come as `x<count> <size> <room>
  grid <across>x<down> every <x>x<y> | row along <axis> every <m> | span @x,y..@x,y ids <runs>`.
  `BAYS` ends with `sizes <w>x<l> <count>, ...`, the most first. Four or more alike are grouped (the
  tolerance table's `describeGroupLeast`); fewer read as before. The person's form never shows an id.
- `grid_find` and `grid_fields` find any grouped part by its id.
- No new code in the record.

### 2026-12-01: free floor and the way for a body keep clear of placed furniture (CMD-96)

- `grid_areas`: rooms, zones, floors, flats and the plan carry `furniture` (m², the floor the
  furniture stands on beyond the fixtures', only where furniture stands) beside `fixtures`, and
  `free` is the net less both, so `free + furniture` is the free floor with the furniture left in.
  A room with furniture and no fixture carries `fixtures: 0`. The plan's `takenOff` counts what
  was taken off by kind. The total's line is "Free floor: {free}, the net less the {taken} taken by
  {items}." followed by "The furniture alone stands on {furniture}; with it left in, the free floor
  is {withFurniture}." when the plan holds furniture; a room's line reads "(fixtures stand on X,
  furniture on Y)" or "(furniture stands on Y)". The free floor measure's three rule texts count
  furniture; a rug and an item hung above the floor take none.
- `grid_measure what=use` and `what=route`: the rule under the indicators names what they kept
  clear of, counted by kind ("(1 shower, 2 chairs, 4 sofas)"), and says the plan holds no
  furniture only when it holds none. On `what=route` the rule (`rule` in the data) says the walked
  length and the widest circles are the empty room's and the way for a body keeps clear of what
  stands; "Each room on the way, clear of its fixtures and furniture" on a plan with furniture.
  The way for a body already kept clear of furniture; its figures do not change.
- No new code in the record.

### 2026-12-01: areas as ranges when a size or a wall thickness is give-or-take (CMD-97)

- `grid_areas`: a mark on a whole room with a `tolerance` gives that room's `sureness` (`source`,
  `plusMinus`, `percent`) as half the tolerance on each side of the room; a mark on a wall's
  `thickness` adds half its tolerance on each face to the rooms against it and gives the gross
  totals a range. `sureness` gains `reasons`, a list of `{ kind: room | thickness |
  thicknessAssumed, count }`. New `grossSureness` (`grossInternal`, `grossExternal`, each in the
  shape of `sureness`) on the answer and on each floor, only when the outside walls' thickness is
  marked. An assumed thickness with no tolerance gives `plusMinus` and `percent` null. A plan
  with no such mark answers as before.
- No new code in the record.

### 2026-12-01: grid batch reads tool calls from standard input (CMD-98)

- New command `grid batch [--project <folder>] [--tools <groups>]`, no new tool and no new code in the record. A call is `{"tool": "grid_areas", "arguments": {...}, "id": 7}`; its answer is `{"line", "id", "tool", "ok", "text", "data"}`, the tool's own text and structured answer. Calls run in order, one at a time; a refusal or an unreadable line is answered and the batch goes on, and the exit code is 1 when any failed.

### 2026-12-01: named flows between rooms, drawn with arrows and kept apart (CMD-99)

- New tool `grid_draw_flow`, after `grid_annotate`: `kind` (clean, dirty, staff, material,
  patient, visitor, waste, goods, or a word of your own) and `through` (rooms and doors by id, in
  order, on one floor; the door between two rooms named one after another is found, the first by
  the plan's order when several join them, said so), `name` (its id, `flow-<n>` when left out; the
  same name draws it again) and `remove` (flows taken out by name first). It answers with each
  flow's rooms and doors (`drawn`, `flows`, each `{ name, kind, floor, rooms, doors }`) and the
  doors flows of different kinds pass through (`shared`, each `{ door, flows }`).
- A flow is a route on the drawing whose category is `flow-<kind>`: rooms text writes it as
  `route flow-clean x,y x,y ...`, and `grid_annotate`'s routes of such a category are flows too.
  The plan file gains no field.
- `grid_check`: a new warning, `plan/flows-share-door`, on each door or doorless opening the
  lines of flows of two or more kinds pass through (within the new tolerance `flowAtDoor`,
  0.05 m, of its width on the wall's axis), naming the flows by kind. A change may add it without
  being refused.
- The 2D pictures draw a flow as a part of its own (`data-part="flow"`, `data-flow` its kind) in
  its kind's colour and dash, and a drawing that shows one carries the key.
- The library exports `planFlows`, `sharedFlowDoors`, `flowIssues`, `flowKindOf`,
  `flowCategory`, `flowItems`, `openingAxisSpan` and `FLOW_KINDS` from `@ongrid/floorplan/geometry`.

### 2026-12-01: seat rows laid out along a room's edge, with aisles (CNT-65)

- New tool `grid_lay_seats` (a change of the plan, after `grid_furnish_rooms`): `room` and one edge, `front` (a side), `wall` (a wall's id, straight or curved; a curved one's rows curve round its centre) or `centre` (`"x,y"`, with `radius` the first row's front from it); `seat_width`, `seat_depth`, `row_spacing` (back to back), `aisles` (how many, evenly spaced, lined up row behind row) and `aisle`, `side_clear`, `front_clear`, `rows`, `count`, `group`, `label`. Each seat is a `seat` item, `<group>-<row>-<n>` (`<room>-seat` by default), counted one seat each; laying a group out again replaces it. It answers `seats`, `rows`, `perRow`, `blocks`, `first`, `last`, `removed`, `leftOut` (`door`, `column`, `item`) and `counts` (`room`, `floor`, `plan`), the same figures `grid_measure what=seats` gives. It refuses a call with no edge or more than one, a row spacing less than the seat's depth, and a set-out where no seat fits.
- Three new entries in the tolerance table, Grid's own figures, not a code's: `seatRowSpacing` (0.9 m), `seatAisle` (1.2 m, also the clearance from the walls) and `seatFrontClear` (2 m). Each default used is said in `guessed`.
- No new code in the record. Rooms text has no line for it yet.

### 2026-12-01: clinical beds with clear zones, and the clear floor round every bed (CNT-66)

- Plan format (C30): a library entry may state `clearSides` (`back`, `left`, `right`), as an
  item does, and fills an item placed from it; `fromLibrary` may list `clearSides`. Optional and
  never defaulted; version 1.
- Grid's library: `clinical-bed` and `hospital-bed` 1.00 × 2.20 m, `clinical-cot` 0.50 × 0.90 m
  and `pendant` (also `pendant-zone`) 0.60 × 0.60 m (a new kind, `pendant`, a fixture, hung 1.60 m up), each with `clearance` and
  `clearSides.left`/`right` from the tolerance table's `clinicalBedSideClear`,
  `clinicalBedFootClear`, `clinicalCotSideClear`, `clinicalCotFootClear` and `pendantZoneClear`.
  `grid_measure what=library` lists the side zones (`clearSides` in its data), and
  `what=fit name=…` tries an entry with its side and back zones too.
- `grid_measure what=beds` (with `room` for one bay): `answer.beds[]` (`id`, `library`, `bay`,
  `room`, `floor`, `sides[]` of `side`, `way`, `clear`, `bound` `{kind, id}`, `figure`, `from`
  `person`/`item`/`library`, `short`), `answer.short`, `answer.noRoom`, `answer.northStated` and
  `answer.brief`.
- The brief takes `figures.bed_side_clear` and `figures.bed_foot_clear` (metres, at least; scoped
  by `rooms`, `uses`, `fact` or `routes`); their lines are missed per bed side short, open when no
  bed stands in a room they are for.
- No new code in the record.

### 2026-12-01: fixtures set out from the wall faces (CNT-67)

- `grid_schedule` takes `of=setout`: `rows` (each fixture numbered, with `id`, `kind`, `label`,
  `floor`, `room`, `at`, `turn`, `centre` as `{ wall, toward: left|right, distance }` or null,
  `front` as `{ wall, distance, gap }` or null, `backsOnto` (a wall id or null) and `outlet` as
  `{ at, fromSide, fromBack }` or null), `rooms` (`{ room, items }` in the order their first
  fixture comes), `leftOut` and `rule`. Distances are metres along the fixture's own axes from
  the first wall face a line from its middle meets; a door in a wall does not end its face. A
  fixture backs onto a wall when its back is within `setOutBacksOnto` (0.05 m) of the face.
  Furniture and points are not set out. Text or CSV.
- `grid_schedule of=fixtures`: each of `fixtures` gains `at`, `turn` and `backsOnto`, each text
  line ends with its place, turn and the wall it backs onto ("backs onto no wall" when none), and
  its CSV is now one row per item: `type, id, label, floor, room, x, y, turn, width, depth,
  height, backs onto`.
- `grid_view` `marks` and `grid draw --marks` take `setout`. In the library,
  `itemSetOut(plan, { floor, groups })` (`geometry/setOut.ts`) and `DrawingMarksAsked.setOut`,
  with `DrawingMarks.setOut` placing each fixture's centre line and dimensions.
- No new code in the record.

### 2026-12-01: shelving and its shelf metres (CNT-68)

- New item kind `shelving` (a fixture; `bookcase`, `bookshelf`, `shelves` read as it) and library
  entries `shelving` (0.90 × 0.30, 2.00 high) and `shelving-double` (0.90 × 0.60, 1.50 high).
- New optional item field `shelving`: `{ "shelves": <whole number ≥ 1>, "sides": 1 | 2 }`; `sides`
  unstated is read as 1. Shelf metres = width × shelves × sides.
- `grid_add_item` takes `shelves` and `double_sided`; `double_sided` without `shelves` is refused.
- `grid_measure what=shelving` (with `room`, one room or zone): the shelf metres per plan, floor,
  room and zone, each run's length, shelves and sides in `answer.items`, the runs of `shelving`
  that state no shelves in `answer.unstated`.
- The `joinery` kind's description no longer names shelving.
- No new code in the record.

### 2026-12-01: a pool, tank or pit set into a room's floor (CNT-69)

- The plan file: two new kinds, both fixtures: `pool` and `pit`; `swimming pool` and `plunge pool` are read as `pool`, `sump`, `service pit` and `inspection pit` as `pit`. Built-in entries `pool` and `pit`.
- An item MAY state `hollow`, `{ depth, water, coping, outline }`: metres from its room's floor down to its bottom, metres of water over its bottom (unstated, dry), metres its coping's top stands above the floor (unstated, flush), and its edge as points in metres from `at` along its width and towards its front, turned with it (unstated, its footprint). Its `height` is not read and may be left out (read as its depth); with an outline, so may its `size` (the box round the outline). A `tank` with a `hollow` is a tank set into the floor. Optional and never defaulted (C6, no new convention).
- A hollow opens its floor's slab over its outline: a slab opening of the new kind `hollow`, its `via` the item's id. Its outline comes off the net area of every room it lies in (`roomFloorArea`), as a column's floor does: `grid_areas` gives each room's `hollows` (`area`, `ids`) and each floor's `hollows`, and a note states the rule whenever a plan has one (the net area's own rule is worded as before). Every room area follows (the take-off's floor, the finishes, the schedules, the IFC's net area), and free floor does not take it off twice.
- Drawn in plan by its edge with three water marks, or its diagonals when dry; in 3D and the GLB and OBJ by its lining (`hollowLiningDrawn`, 0.2 m, a new drawing limit) and its water below the floor (a block with `water: true`, in the water's material, a mesh of its own named for the item); in section by its lining as the item and its water in `water`, by the item's id, drawn as the site's water is. The IFC writes it from its bottom to its coping.
- `grid_takeoff` gives `hollows`: each one's `id`, `kind`, `name`, `floor`, `room`, `area` (its water's), `perimeter`, `depth`, `water`, `coping`, `volume` and `lining` (its bottom and its sides to its coping), a line and its rule; the slab line names the opening.
- `grid_add_item` takes `hollow` (its depth), `water` and `coping`, a hollow at the item's footprint; a pool or a pit without `hollow`, and `water` or `coping` without it, are refused. A shaped outline is written in the plan file. Rooms text does not write a hollow yet.
- Three new codes: `item/hollow-outline` (an error: an outline that crosses itself or holds no floor; the item is left out), `item/hollow-overflow` (a warning: water deeper than its depth and its coping together) and `item/hollow-missing` (a warning: a pool or a pit that states no `hollow`; it is drawn as a plain outline and nothing is cut or taken off). A hollow is never `item/too-tall` for its room, and stands no higher than its coping in front of a window.

### 2026-12-01: light fixtures, a light in every room in one call, and lights in the GLB and IFC (CNT-70)

- The plan file: `LIGHT_KINDS` (`ceiling-light`, `pendant-light`, `wall-light`) are item kinds of the group `point`, each with a built-in library entry of its own name; `light`, `lamp`, `downlight`, `spotlight` are read as `ceiling-light`, `chandelier`, `pendant light` as `pendant-light`, `sconce`, `wall lamp` as `wall-light`. A light's mounting height is its `elevation` (C6 and C30 widened, no new convention number). `item/unknown-kind` names the lights.
- `grid_add_item` takes `every_room` (one light in every room, or every room of `floor`) and `rooms` (the rooms named), and `room` alone for a ceiling light or a pendant: each at the room's middle, its `elevation` the room's height less its own; a wall light needs `against`. It answers with `placed` (the ids) and `notPlaced` (each room left out and why). A ceiling light or pendant given no `elevation` at a point is hung from its room's ceiling.
- `grid_export format=glb`: each light item's node `item_<id>` stands at its light's point and carries a point light of `KHR_lights_punctual`, listed in the document's lights in item order with `extras.gridLumens`; a `sun` comes after them. The IFC writes a light as an `IfcFlowTerminal` typed by an `IfcLightFixtureType` (`POINTSOURCE`).
- `grid_describe` counts lights among the points. No new code in the record.

### 2026-12-01: a table and its chairs, a counter and its stools, one seating set (CNT-71)

- `grid_check`: a seat (`chair`, `stool`) belongs to the nearest `table`, `desk` or `counter` on
  its floor whose footprint is within 0.5 m of its own (the new tolerance `seatAtTable`, the same
  reach that makes a seat a cover), whichever way it is turned. `item/clearance-blocked` no longer
  names a set's own members in each other's clear floor, and `item/overlap` no longer names a seat
  standing in its own host. A host with seats (a counter's own `stools` included) keeps each side's
  clear floor from the outer edge of the seats standing in it there: the same wording and code, a
  zone further out. So a counter with `stools` or seats in front of it may now be named for a wall
  or an item in that outer floor that its own floor did not reach.
- `grid_measure what=seats`: the plan's answer has `sets` (each `{ host, seats }`, by id, the
  hosts in the plan's order) and a line "Seating sets: n, …" when there are any.
- The library exports `seatingSets`, `setClearanceZones`, `sameSeatingSet` and `footprintGap`
  from `@ongrid/floorplan/geometry`.
- No new code in the record.

### 2026-12-01: garden items: a fountain, a pergola, a planter and a garden bench (CNT-72)

- Three new item kinds, `fountain`, `pergola` and `planter`, and four new library entries,
  `fountain`, `pergola`, `planter` and `garden-bench` (a `bench`). `water feature`, `raised bed`,
  `arbour`, `garden bench` and `park bench` are read as their kinds. A fountain and a planter are
  fixtures; a pergola is furniture that things stand under, so an item under it is not named as
  standing in it. An item of these kinds or a `bench` standing in no room is not named
  `item/outside-rooms`. The facade (`grid_view kind=facade`, `grid draw --facade`, the sheet's
  elevations) shows each one standing in no room or in outdoor space, each of its blocks a face
  of kind `item` with its `item` id, listed in the facade's `items`; it hides no wall, and the
  walls' planes and the building's outline are as before. Three new drawing sizes in the
  tolerance table: `pergolaPost`, `pergolaSpan` and `pergolaSlats`. No new code in the record.

### 2026-12-01: kitchen runs that turn their corners, with their units, worktop cut list, plinth and cornice (CNT-73)

- Plan format (C6): an item's `run`, optional and never defaulted: `legs` (each `length` and
  `corner`, `in` unstated or `out`; at most 16), `units` (each `width`, `kind`: `cupboard`
  unstated, `drawers`, `sink`, `hob`, `corner`, `appliance`, `filler`, `label`, `cutout`
  [width, depth]), `worktop` (`thickness`, `overhang`, `stock`), `plinth` and `cornice`. The
  item is the run's first leg, so its `at`, `size` and `turn` keep their meaning; each leg turns a
  right angle at the far end of the one before. A plan with no `run` reads as before.
- An item with legs: `itemFootprint` is the outline round all its legs, `itemPieces` one box a
  leg, its symbol its outline with the lines between its units and its stated cut-outs, its 3D
  blocks one a leg (`geometry/kitchenRuns.ts`).
- `grid_schedule` takes `of=units` (rows: `id`, `label`, `floor`, `room`, `fill`, `filled`,
  `left`, `units` with `number`, `kind`, `label`, `width`, `leg`, `roundCorner`) and `of=worktops`
  (rows: `depth`, `thickness`, `overhang`, `stock`, `pieces`, `joints` with `kind` `corner` or
  `straight`, `corner`, `through`, `butts` and `length`, `cutouts` with `kind`, `unit`, `piece`,
  `along`, `size`, `frontEdge`, `plinth` with `length` and `height`, `cornice`), as text or CSV.
  Every kitchen run is listed, a straight one as one piece.
- `grid_takeoff`: a room's `skirting` is less the backs of its fitted units (kitchen runs, tall
  units, any item with a run) against its wall faces, and its row carries `fitted` (`back`,
  `floor`) when any stands in it; the skirting rule says so. `grid_schedule of=finishes` and
  `grid_takeoff`'s finishes give the floor finish less the floor fitted units cover; the room's
  `floorArea` stays its net area. No new code in the record.

### 2026-12-01: fixtures and columns take a phase, and the diff lists their moves (CNT-74)

- `phase` on an item and a column (C16 now reads "a wall, an opening, a room, a fixture and a
  column"; no new convention number): `existing`, `demolished` or `new`, read as for walls; a base
  plan's fixtures and columns are read as existing. `grid_set_phase` takes their ids in `parts`.
- `grid_diff` and `diffPlans` give `item` and `column` entities after rooms: `at`, `size`, `turn`,
  `kind`, `height`, `elevation`, `floor`, `label`, `library`, `properties` (the facts, as JSON) and
  `phase` as properties, and a line each in `changes` ("Toilet "wc1" moved 0.70 m"; added and
  removed ones name their room). A plan moved, mirrored or turned as a whole moves its fixtures with
  it. Only a fixture standing in a room outside `rooms` is named by the scope check.
- `grid_takeoff for=change` adds `demolish:fixture:<kind>` and `new:fixture:<kind>` lines, and
  `demolish:column:<shape>:<size>` and `new:column:<shape>:<size>`, each counted in `nr`.
- The drawing has `demolishedItems` and `demolishedColumns`, and each drawn item and column carries
  its `phase`. `phaseCounts` counts `items` and `columns` too.
- No new code in the record. Rooms text does not write an item's phase yet: set it with
  `grid_set_phase`.

### 2026-12-01: a room named after a person when the person asks (CNT-75)

- The sentence in the server's instructions, the guide, the plugin's skill and the descriptions of
  `grid_write_rooms`, `grid_export` and `grid_sheet` says not to put a person's name in a room's
  name or id on your own, and to do it, as written, when the person asks, saying once that every
  export and sheet will carry it. The note on a name that may hold a person's name adds that a
  name the person asked for is kept. No new code in the record.

### 2026-12-01: a floor's levels as fields, and the floor level on the site plan (CNT-76)

- `grid_fields` lists, for floors, `elevation` (m from the plan's datum), `height above ground`
  (m, negative below it) and `freeboard` (m over the highest `flood` datum of the site, none when
  there is none); `grid_find` and `grid_count` take them in `where`, `sum` and `group_by`.
- The site plan's building words, and `SitePlanBuilding` in the library, gain `floorLevel`.
- No new code in the record.

### 2026-12-01: volumetric modules, placed, stacked, scheduled and written into the IFC (LVL-33)

- New plan fields `moduleTypes` (each `id`, `name`, `width`, `length`, `height`,
  `wallThickness`, `floorThickness`, `ceilingThickness`, `joint`) and `modules` (each `id`,
  `type`, `at`, `turn`, `floor`, `label`), C23 reopened. A plan of modules alone is no longer
  `plan/empty`.
- New tool `grid_place_modules` (73 tools): `group`, `type`, `count`, `x`, `y`, `join`, `joint`,
  `turn`, `floors`, and for a new type its sizes. It answers with `modules`, `group`, `type`,
  `first`, `last` and `total`, and is refused when a module would stand closer than its type's
  joint.
- `grid_schedule of=modules`: `rows` (each type with `width`, `length`, `height`, the three
  thicknesses, `joint`, `count`, `grossEach`, `netEach`, `gross`, `net` and its `floors` with
  their module ids), `floors`, `total`, `leftOut` and `rule`; text or CSV.
- The IFC writes one `IFCELEMENTASSEMBLY` (assembly place `FACTORY`) per module, its floor, four
  walls and ceiling aggregated in it, with a `Grid_Module` property set.
- Seven new codes, below. New tolerances `moduleOverlap` and `moduleJointShort`.

### 2026-12-01: curved and spiral stairs, ladders and escalators, and short goings questioned (LVL-35)

- The plan file: a stair may state `arc` (`centre`, `sweep` in degrees, counter-clockwise positive, never 0, at most 1080 either way). Its walking line runs from `run`'s first point round the centre by the sweep to its second, so a curved stair's `run` has two points (one place twice for a whole turn). Optional, so every plan reads as before.
- New codes, left out: `stair/arc-ends-apart` (the head is not where the sweep takes the foot; the sentence names where it would be) and `stair/arc-too-tight` (the walking line is less than half the width from the centre). New code, worth a look: `stair/going-short` (the going on the walking line is under `stairGoingLeast`; the sentence names the going and asks whether it is a ladder or an escalator). A stair already in a plan with treads that shallow now carries this warning.
- The plan file: a stair may state `kind`, `ladder` or `escalator` (a stair when unstated). Only a stair is asked about its going. A ladder or an escalator keeps its kind only through the tools and the plan file: rooms text's `stair` line has no kind yet, so a plan written again from its read-back text makes it a stair.
- New tolerances `stairGoingLeast` (0.15 m, Grid's own size, not a code figure), `ladderRung` (0.05 m) and `escalatorTruss` (1 m) in the tolerance table.
- `grid_add_stair` and `grid_change_stair` take `kind` (`stair`, `ladder`, `escalator`); the answer starts `Added ladder <id>` or `Added escalator <id>`, and a change of kind says `a ladder, now a stair`. They take `centre` (`"x,y"`) and `sweep` (degrees, counter-clockwise positive, at most 1080 either way), with `run` as the foot alone (its head is worked out where the sweep takes it; `run` now takes one point for a curved stair) or the foot and head. The answer says the curve: `one curved flight turning <sweep>° counter-clockwise|clockwise going up, round <x,y> at <radius> m`. A change keeps a curved stair curved (a new centre or sweep turns it again from its foot; a `run` of one point moves its foot) unless a room or a walking line of two points or more is given, which drops `arc`. A stair change that leaves a short going is written, with the question in its answer, never refused for it. Rooms text has no line for a curved stair yet: `grid describe --as rooms` writes its foot and head as a walking line, so the floors it joins are read back in Grid's own terms (`raw`) and the arc is not in the text.
- `grid_add_ramp`'s description names a ramp people walk up (a museum's spiral, a ramp down to a garage at its stated slope) beside a car park's, and that a ramp is never a stair of a hundred risers, a stair forced round in chords or a flat room halfway up. Its arguments are as before.

### 2026-12-01: roofs that follow the floor's outline (LVL-36)

- `floorRoofShape` frames a roof on its walls' traced pieces, so curved walls count, and gives
  `eavesRings` (the walls' centre lines joined into one ring per separate block, or none) and
  `wings`: empty for a roof of one piece (its underside the lowest of `planes`), else one per
  largest rectangle of an outline of square corners, or per separate block, each
  `{ frame, planes, reach }`, the highest over a point. `planes`
  holds every wing's planes. A hip over a convex outline that is no rectangle has one plane per side
  of it. `roofHeightAt`, `roofUnderside`, `undersideAlong`, `wallTopProfile`, `roofFacets` (a wing's
  facet may carry `holes`), `regionAtLeast` (now a list of pieces), the rooflights' and dormers'
  places read the wings; `planeOver` gives the plane of the underside over a point, `planesNear` the
  planes a reader taking the lowest of them cuts by, and `volumeUnderRoof` the volume under the
  roof. A roof over a rectangle reads exactly as before.
- `planEnvelope`: on a floor that states no roof and no height, the flat roof over a block standing
  apart is one more level facet at the tallest wall standing in it, when that is lower than the
  floor's clear height; `bottom` stays the floor's.
- New limit `roofWingsMost` (8): an outline holding more largest rectangles keeps one roof over its
  rectangle.
- New code `floor/roof-not-drawn` (`worth-a-look`): a floor states a roof and it is not drawn,
  because the walls it stands on hold no area, or the floor says something other than the open air
  lies above it.

### 2026-12-01: typical floors and unit types that keep their copies linked (LVL-37)

- New tool `grid_link` (after `grid_set_levels`): `action` `floors` (a typical floor over
  `floors`, optionally only `rooms` of its first floor), `unit` (a unit type from `placements`,
  each `"<id>: <room> <room> ..."` with `mirror east-west|north-south`), `own` and `share` (parts
  kept as a copy's own, or shared again; a room takes the walls, doors and windows only it has),
  `remove` (rooms, or a unit type's `placement`, taken out with the walls no other room has, the
  doors into them and the fixtures in them, on the `floors` given only; not carried), `unlink`.
  It answers as every change does.
- The plan file gains `floorTypes` (`id`, `name`, `floors`, `rooms`, `own`) and `unitTypes`
  (`id`, `name`, `placements` each `id`, `floor`, `rooms`, `mirror`; `own`). Optional; a plan with
  none reads and changes as before.
- Every change tool's change is now made on each copy of what it changes (walls, rooms, openings,
  fixtures, and parts added on one floor), on a plan that names types. Its text gains "Made on the
  copies too (typical floors and unit types, N in all): ..." and, under what it could not keep,
  "Not made on N copies where the part no longer stands as it does here ...". A change of the
  whole plan (mirror, turn) is not carried.
- New tolerance `linkedPlace` (0.01 m): how near two copies' points stand.
- No new code in the record.

### 2026-12-01: a door on each floor of a wall that rises through floors (LVL-38)

- An opening takes an optional `floor`: one of the floors its wall stands on (its own, or one it
  rises `through`). Its `sill` is then measured from that floor's level. Every reading tool, the
  drawings, the 3D, the exports and the checks read it, with the patterns, as a plain opening with
  its sill from the wall's own floor; the plan file keeps `floor`. Unstated, nothing changes.
- An opening pattern on a wall through floors places its copies for the floors of `floors` the
  wall stands on on that same wall, each raised to that floor's level (ids
  `<pattern>-<floor>-<n>` as before), and no longer refuses them as `pattern/overlaps-opening`.
  Copies that share a stretch of the wall at the same height as another opening are still refused.
- `grid_add_opening` with a room on a floor above its wall's own, on a wall through floors, writes
  the opening with that `floor`, holds its height to that floor's part of the wall, and counts
  only the openings at that height in the free stretches it gives. `grid_change_opening` counts
  only those too when it resizes an opening on such a wall.
- New code `opening/floor-not-on-wall` (`worth-a-look`): an opening names a floor its wall does
  not stand on; its sill is read from the wall's own floor, and the finding names the floors the
  wall stands on.

### 2026-12-01: a ramp end at a stated level, the ground or a named point (LVL-39)

- Plan format (C29): a ramp may state `fromLevel` and `toLevel` (metres from the ground floor's floor
  level), `fromGround` and `toGround` (`true`) or `fromPoint` and `toPoint` (a spot level's new
  `label` in `site.spotLevels`), at most one per end; `from` and `to` still name the floor each end is
  drawn on, and one floor may hold both ends when an end states its level. All optional: a ramp that
  states none reads as before.
- `grid_add_ramp` takes `fromLevel`, `toLevel`, `fromPoint` and `toPoint` (`ground` for the ground).
  The rise, the length and the slope it answers with, and `grid_takeoff`'s ramp figures, are worked
  out from the stated levels.
- A floor that states its `elevation`, holds no wall, room, fixture, column, bay, outline or stair and
  is joined by a ramp raises `plan/ramp-level-only-floor` and is left out when the ground floor is
  chosen. A point no spot level is labelled so raises `plan/ramp-unknown-point` and the ramp is left
  out of every view, count and export.

### 2026-12-01: a floor slab that cuts into the storey below is named, and sections stop rooms at it (LVL-40)

- New code `floor/slab-in-storey` (`worth-a-look`, on the upper floor): the slab of that floor
  (its floor's outline less its voids, at its elevation, its `slab` else 0.25 m thick) overlaps on
  plan, by more than `stackShift` across, a room of a lower floor of the same building whose top
  (its floor, its `floorOffset` and its stated `height`, else its storey's clear height) passes the
  upper floor's level by more than `sameFloorLevel`. One line per pair of floors, naming up to three
  rooms with their clear height under the slab's underside and their height without it, the rest
  counted. Voids, open-air outdoor space and stair and lift rooms are left out. Only when some
  floor states its `elevation`. `floor/walls-past-floor` is unchanged and may be said beside it.
- `grid_view kind=section` (and `planSection`): a room under such a slab has `height` = the clear
  height left under it, and a new optional `slab: { floor, height }` on its `section.rooms` entry
  (the floor whose slab it is under, and the height it had without it). A new listed (not dashed)
  `assumed` note of kind `room-height` names those rooms; they are no longer in the note for rooms
  that state no height.

### 2026-12-01: a lift's car and doors stated, measured on every way and held to the brief (LVL-41)

- A room takes an optional `liftCar`, read on a room used as a `lift`: `{ "width", "depth",
  "door"?, "landingDoor"? }` in metres (inside width across its door, depth, car door clear width,
  landing doors' clear width for a doorless opening into the shaft). A car door wider than the
  car is refused by the schema. Any room of the shaft may state it; two different cars give the
  least of each figure, said as such. `grid_set` sets it (`kind: room`, `set: { "liftCar": {...} }`).
  Rooms text has no line for it yet: `grid describe --as rooms` gives that floor in Grid's own terms.
- `grid_measure what=access`: each way gets `lifts`, one per ride (consecutive floors in one shaft
  are one ride): `board`, `leave`, `car` (null when none is stated), `differs`, `landings`
  (`floor`, `via`, `clear`, `stated`) and `against`. Its text says the car or that the lift states
  none, and each landing door's clear width; "Grid measures no lift car or its doors" is gone. What
  it does not look at now reads "inside a lift: its controls, and any car or door the plan does not
  state".
- `grid_write_brief` takes `figures.lift_car`: `value` (least inside width), `depth` (needed) and
  `door` (optional least car door). Its lines are one per lift: met, missed, or open when the lift
  states no car (or no car door when `door` is asked); one open line when the plan has no lift.
  `what=access` sets each ride's car against it, and the car door against `door_width` (clear)
  when `door` is left out.
- The access sheet's way table names the lift's car where it is stated.
- No new code in the record.

### 2026-12-01: split half-decks, each half set against the same half below (LVL-42)

- No new code in the record. `room/stair-out-of-line` and `room/lift-out-of-line` (and the
  `room/stair-shifted` and `room/lift-shifted` notes) set a floor's stair rooms and shafts against
  those on the floors it stands over: the nearest lower level holding a floor under it, by the
  boxes round the floors' own walls. A floor with no floor under it, such as the lower half of a
  split level, is set against none. Where a level holds one floor over the one below, the answers
  are as before.
- A wall or a column with `through` stands on a floor between its own and its `through` floor only
  when that floor stands over its own, floor under floor. So `grid_view` of the other half, the
  sections, the 3D view, the exports and `floor/out-of-line` no longer show or read it there.

### 2026-12-01: a raked floor, in rows (LVL-43)

- `rooms[].rake` (optional): `{ "front": <wall id>, "rows": <whole number>, "rowDepth": <m>,
  "rise": <m>, "start": <m, optional> }`. The rows run along `front`, one of the room's boundary
  walls, the first nearest it, after `start` metres of flat floor from its face. The first row
  stands on the room's floor (with its `floorOffset`), each row behind it one `rise` higher, and
  the floor behind the last row at the last row's level. Set it with `grid_set` (`set: { rake:
  {...} }`), take it off with `unset: ["rake"]`. A room without it reads as before.
- `grid_measure what=seats` adds a line per raked room and per row: the row's level above its
  storey's floor, its depth, its width, the seats on it (the furniture whose middle stands on it)
  and the seats its width has room for at Grid's 0.6 m a seat; the data gains `rakes` (`room`,
  `floor`, `front`, `rows` of `row`, `level`, `depth`, `width`, `seats`, `roomFor`, and the
  totals `seats` and `roomFor`), only when a room is raked.
- `buildFloorPlan` gives `rakeEdges` (`room`, `row`, `from`, `to`, `rise`), drawn as steps
  (`data-part="rake-step"`). `buildScene` gives `rakes` (`SceneRake`: `roomId`, `name`, `blocks` as a stair's), and an item
  on a row stands at the row's level; the section's `floor` part of a raked room holds the rows
  cut along the line. The GLB and OBJ name them `rake_<room id>`, in the GLB with the room's floors.
- New codes `room/rake-front` (`worth-a-look`): the rake's front is not a wall of the room, so
  its rows are not drawn; `room/rake-deep` (`worth-a-look`): the rows reach deeper into the room
  than it is from its front wall, and the rows past its back are not drawn.
- Rooms text has no words for a rake yet: `grid describe --as rooms` gives a raked room's floor as raw lines, which keep it.

### 2026-12-01: each flight of a stair in its own flat or in the common parts (LVL-44)

- Areas: a stair or lift room over one below is counted with it only when both are in the same
  flat or both in no flat. A room of another owner is a stair of its own: it is in the net on its
  own floor and in its flat's area, the stair rooms over it of the same owner are counted with it,
  and its room record carries `ownStair` (`floor`, `room` of the room below, `owner` and
  `belowOwner`, each a flat's id or null for the common parts). A note says so for each, naming
  both rooms, their floors and who each is in. On a plan that lists no flats nothing changes.
- `grid_areas` gives `stairs` on a plan that lists flats and has a stair room or a stated stair:
  each with `kind` (`room` or `flight`, a stair the plan states), `id`, `name`, `floor` (a stated
  stair's lower floor), `room` (a stated stair's room it leaves from), `flat` (null for the common
  parts), `area` (a stated stair's footprint, which adds no floor) and `countedIn` (the `floor`,
  `room` and `flat` the net counts it in, or null when no net figure holds it). The text lists them
  under the flats. The flat rule (`rules`) says a stair room of another flat than the one below is
  a stair of its own.
- No new code in the record.

### 2026-12-01: a ramp's gradient profile, and a sharp change of grade questioned (LVL-45)

- Plan format (C29): a ramp MAY state `profile`, a list of `{ slope, length? }` (percent; metres
  along the run) from its `from` end. At most one stretch leaves its length out, and that one is
  not level; at most 64 stretches. Version 1; a plan with none reads as before.
- `grid_takeoff`'s `ramps` each add `profile`: null, or `{ length, climbs, stretches }`, each
  stretch `{ along, length, slope, oneIn, rise, worked }` from the lower end (`oneIn` null for a
  level stretch, `worked` true for the length Grid worked out). Its text gives a line under each
  profiled ramp: `Its profile, from <floor> up: ...; <m> along it in all.`
- `grid describe` adds `It climbs from <floor> in <n> stretches: ...` under a profiled ramp; the
  agent form adds ` stretches <m>@<percent>%,...` to its `RAMP` line.
- `grid_add_ramp` takes `profile`, each stretch `"slope,length"` or a slope alone, and answers
  with `profileLength`.
- New warnings: `plan/ramp-profile-rise-differs`, `plan/ramp-profile-length-differs` and
  `plan/ramp-grade-change`. The last now comes on every ramp whose slope changes by more than
  `rampGradeChange` (8 percentage points) at one place, so a ramp with no profile steeper than
  8 % gets it, once per ramp, naming the sharpest place and how many there are.
- New tolerances: `rampGradeChange` (8 %), `rampProfileRiseDiffers` (0.02 m),
  `rampProfileLengthDiffers` (0.05 m).

### 2026-12-01: a lift or stair names the floors and places it serves (LVL-46)

- A stair and a room used as a `lift` take `serves`, a list of names (1 to 20): a floor's id or name, or any place's name. Set it with `grid_set` (`kind` stair or room); `grid_change_stair` keeps it. `grid_describe` adds "the lift ... serves ..." to its stairs paragraph, and `grid_measure what=route` with a `to` that is no room but is served answers with the way to the serving room, a line saying so and `servedPlace` (`place`, `kind`, `by`, `name`) in its answer; a name nothing serves is refused as before. Rooms text does not carry `serves`.
- No new code in the record.

### 2026-12-01: domes, barrel vaults and towers on a roof (LVL-47)

- `floors[].roof` takes two optional lists: `vaults` (each `{ id, shape: "dome" | "barrel", room,
  springing?, rise?, drum?, centre?, radius?, crown?, axis? }`: a dome needs `rise`, a barrel
  vault `crown`) and `towers` (each `{ id, outline? | at? + radius?, base?, top, spire? }`).
  Heights are metres above the floor's level. Set them with `grid_set` (`set: { roof: { ... } }`)
  or rooms text's `raw floor`; changing the roof's words with `grid_set` keeps them. Rooms text has
  no words for them, and its read-back keeps such a roof whole on its `raw floor` line.
- The 3D scene's shell (`sceneShell`) gives `vaults`, each a closed triangle mesh, and its roof
  open under each dome and vault; the GLB writes each as a `roof` part with `gridVault` (`dome`,
  `barrel` or `tower`) in its extras, the OBJ as a `roof` object. A section's `parts` and `beyond`
  hold each as a `roof` part and face with the vault's or tower's id.
- New codes `floor/vault-misplaced` and `floor/tower-misplaced` (`worth-a-look`): a dome or barrel
  vault, or a tower, that is left out, with why.

### 2026-12-01: a stated stair's risers and going, a flight through a wall and one in open air questioned (LVL-48)

- New codes, all worth a look (warnings, the stair is kept in every view and in the way-out check): `stair/steps-off-stride` (the stair states its risers and twice its riser plus its going is more than `stairStrideOff` from `stairStepLength`; the sentence names the risers, the riser, the going and the stride), `stair/crosses-wall` (the walking line runs through the solid body of the walls it names on the floor it climbs from, where they have no opening) and `stair/outside-rooms` (a stretch of the walking line lies in no room of either floor it joins and in no wall's body; the sentence names its length). A ladder or an escalator is never asked about its stride. A stair that states no risers is never asked about it. A stair already in a plan that does one of these now carries the warning.
- New limit `stairStrideOff` (0.12 m, Grid's own size, not a code figure) in the tolerance table.

### 2026-12-01: headroom checked over every stair flight (LVL-49)

- New code `stair/headroom-short`, worth a look (a warning, the stair is kept in every view): the sentence names the stair, the flight, the clear height, the place, and either the floor whose slab lies over it or the stair above it. Only a stair is asked, not a ladder or an escalator, and only on the whole plan, not on one floor's slice. A stair already in a plan that does this now carries the warning.
- New limit `stairHeadroomLeast` (2 m, Grid's own size, not a code figure) in the tolerance table.

### 2026-12-01: a riser or a duct that is out of line from floor to floor is said (LVL-50)

- New room use `shaft`. `grid_check` says `room/shaft-out-of-line` on the upper floor of a shaft
  room that lies over a shaft below but is moved from it by more than the stack shift (its `shift`
  as for `room/stair-shifted`, the sides that stand off for a shaft not moved as a whole), or that
  lies over none, when a shaft on the floor below is left unmatched, paired nearest first. A room
  marked `overhang: "meant"` is not said. The check is `stairs-line-up`, which now looks at shaft
  rooms. A shaft joins no floors and is never a way out.

### 2026-12-01: roof and ceiling heights given from one datum (LVL-51)

- `grid_set` takes `from`: `floor` (the default, as before) or `datum`. With `datum`, the eaves and
  ridge in `roof` (words, or `set.roof`), the height in `roofPart` and a room's `height` in `set`
  are metres above the plan's datum (0, the one a floor's `elevation` is measured from); the plan
  holds them above the floor's level, and the answer has one line for each figure converted. A
  height not above its floor's level, rooms on floors at different levels, a `height` of a wall or
  floor and a call with no height to read are refused, nothing written. No new code in the record.

### 2026-12-01: default sizes, words and currency that follow the plan's place (MSG-44)

- `grid_write_rooms`: rooms text for a plan in the United States, or in feet with no country, that
  has no `walls`, `doors` or `windows` line is written with those lines before its first line
  (`walls outside 6.5in inside 4.5in`, `doors height 6ft8in`, `windows sill 3ft height 4ft`), kept
  in `written.text` and the read-back, and the answer has one more line naming them. Problems,
  warnings and guesses keep the text's own line numbers.
- `grid_add_opening`, `grid_split_room` and `grid_add_room`: a size left out is the place's (a
  door 3 ft × 6 ft 8 in, a window 4 ft × 4 ft on a 3 ft sill, a split's wall 4 1/2 in and its door
  2 ft 8 in wide in the United States).
- A plan with no floor list, in English and placed in the United States, names its floor "First
  floor".
- `grid_takeoff for=estimate`: `rateCard.currency` is the place's currency code when the plan
  names a country Grid knows the currency of (or is in feet with none: USD), else empty as before;
  the line pricing it names that code, or `<three-letter code>` in place of the old `EUR` example.
  The skirting's line and the take-off's text say "baseboard" in the United States; the rate key
  stays `skirting`. No new code in the record.

### 2026-12-01: a drawing problem from Grid's own writer says so (MSG-45)

- `wall/short`, `wall/gap` and `wall/overrun` end with one more sentence when the plan still has
  the fingerprint `grid write` stamped (`written.revision`): Grid worked this geometry out itself,
  so do not patch it with raw walls or report it as a survey error; change the rooms text and write
  again. Any change to the walls, rooms or openings since the write takes the sentence away. The
  fix `grid_tidy` offers is as before.
- No new code in the record.

### 2026-12-01: an elevation or a section exported as DXF, PDF and SVG (SHT-29)

- `grid_export` takes `side` (north, east, south or west) or `cut` (`{ from, to }`, with `toward`) and writes that elevation or section instead of the plan, as `dxf`, `pdf` or `svg` (two new formats, for a side or a section only), into `exports/<plan>-south-elevation.<ext>` or `exports/<plan>-section.<ext>`. Its answer adds `drawing` (the title), `scale`, `paper` and, for a section, `assumed` (what it takes that the plan does not state). The DXF's new layers are `GRID-CUT`, `GRID-CUT-FILL`, `GRID-SEEN`, `GRID-GROUND`, `GRID-SIDE-TEXT` and `GRID-ASSUMED`, and `dxf-layers.json` takes the categories `cut`, `cut-fill`, `seen`, `ground`, `side-text` and `assumed`. `floor`, `state`, `roofs`, `arcSegments`, `doors`, `walls` and `sun` are refused beside `side` or `cut`, and `pdf` or `svg` with neither. No new code in the record.

### 2026-12-01: glazed walls drawn as curtain walls in elevation (SHT-30)

- `grid_change_type` takes `mullionSpacing` and `transomSpacing` for a wall type. A facade's wall face of a
  glazed type carries `curtain` (its two spacings), and the elevation draws `facade-mullion` and
  `facade-transom` lines over a glass-toned face. No new code in the record.

### 2026-12-01: the taped lengths and the trace image on the sheets (SHT-31)

- `grid_sheet` and `grid sheet` (layouts `check` and `client`) write the new pages when the plan
  has taped lengths (check) or a trace image that can be read (both). The answer's `pages` lists
  them as `summary` pages titled "Taped lengths" and "Drawn from". No new code in the record.

### 2026-12-01: a works sheet, before and after (SHT-32)

- No new code in the record. `grid_sheet` takes `layout=works` (`<name>-works.pdf`, with a
  picture of each page; `sheet` words are refused for it, as for check and access; a plan with no
  phases is refused, naming `grid_start_works` and `grid_set_phase`). Its pages are `summary`,
  then three `floor` pages per floor (existing, demolition, proposed), two `elevations` pages
  (before, after), the take-off lists, the rooms and the doors and windows of the work and the
  notes, all `summary`. The convention is read from `site.country`, else the sheet's language.
  A client sheet of a plan with phases adds a cover paragraph and the figure "net area gained by
  the work". New keys: `sheet.works.*`. The take-off lines and their rules are printed as
  `grid_takeoff for=change` words them, in English.

### 2026-12-01: an elevation carries its dimension chains (SHT-33)

- `grid_view kind=facade` draws the same chains and answers with a line each in its text and in
  `facade.dimensions` (each chain's `kind`: `openings`, `levels`, `height` or `width`, its `axis`
  and `figures`, with `value`, `from`, `to` and what each end is at), as a section's are. It takes
  `dimensions` (false leaves the chains off) and `marks` `["openings"]`; any other mark is refused
  naming it. No new code in the record.

### 2026-12-01: a set of sections in one call, each with its own letter and title, marked on the plans (SHT-34)

- `grid_view` takes `cuts`, a list of up to 12 sections, each `{from, to}` with its own `toward`, `label` (its letter: the next free one of A, B, C… when left out) and `title`. With `kind=section` it answers one picture per section in order (`image`, then `images`), each titled by its letter and title, the words of each, and `sections`, each section's data as `section` gives it; `section` now also carries `label` and `title`. With `kind=plan marks=[section]` it marks every line with its own letter. `cuts` is refused beside `cut` or `toward`, with two sections of one letter, and with `out` or `format=svg` for more than one section. A single `cut` is Section A–A as before. A set is not kept in the plan: pass the same `cuts` again. No new code in the record.

### 2026-12-01: wall materials drawn on elevations, with a key (SHT-35)

- `grid_view kind=facade`, `grid draw --facade` and the sheet's elevations draw
  each wall face of a material with its pattern (`data-part="facade-material"`, with
  `data-material` and `data-family`: `brick`, `block`, `stone`, `render`, `cladding`, `concrete`
  or `other`) and add a key band under the picture. A facade's `leftOut` no longer lists the
  walls it draws in their material: its `material` entry names only doors', windows' and glass
  walls' materials, and its sentence ends "the elevation draws no material for them". No new
  code in the record.

### 2026-12-01: a clear height to the structure, stated and dimensioned in section (SHT-36)

- `clearHeight` (metres, optional) on a floor and on a room; a room's own is read before its
  floor's and is measured from its own floor. Set it with `grid_set`. A section's detail chain
  gains the points `clear` (the room's id) and `eaves` or `underside` (the floor's id) where one is
  stated, and `grid_view`'s section answer lists them with the other points. `grid describe`
  gives a person "Clear height to the underside of the structure: …" and an agent a line
  `CLEAR <floor or room> <m> under eaves|underside <m> depth <m or ->`. The sheet's cover figure
  is "clear height to the structure". Rooms text does not write it yet. No new code in the record.

### 2026-12-01: balconies in elevation, with their slab edge, a balustrade seen through and the door behind (SHT-37)

- `planFacade` (and every facade drawing, `grid draw --facade` and the sheet's elevations) adds a `slab` face under each edge of a balcony (`outdoor: balcony`) on a floor above the lowest that turns toward the side, from the floor's level down by its slab's thickness (stated, else the default), unless the floor's own stated band runs there already. A railing is a guard (SHT-60's `guards`, the one source of a railing): each facade guard of kind `glass` carries `balustrade`: `glass`, `base`, `rail` and `posts`, each a box across the facade within the guard's own (`facadeHandrailDepth`, `facadeBalustradeBase`, `facadeBalustradePanel` in the tolerances table); a rail or a solid guard carries none. A guard hides nothing behind it, so a door behind a balcony's railing stays in the facade's `openings`. No new code in the record.

### 2026-12-01: drawings on US paper at imperial scales (SHT-38)

- `grid_sheet` with `layout` `drawing`: `paper` also takes `Letter`, `Legal`, `Tabloid` and
  `ARCH A` to `ARCH E`; `scale` also takes text, `1:48` or an imperial scale such as
  `1/4" = 1'-0"`, and answers its N (`scale: 48`). A scale whose two lengths make no whole N is
  refused in one line. For a plan whose `display.length` is `ft-in` and no scale or paper given,
  the scales tried are 1/4", 1/8" and 1/16" to the foot and 1" = 40', the papers Letter, Tabloid
  and ARCH C to E, and the answer's line names the scales tried. An imperial scale is written
  `1/4" = 1'-0" (1:48)` in the answer's first line, and the files are named with the paper
  without a space (`plan-drawing-1-48-ARCH-D.pdf`). A refusal of a floor too large offers papers
  and scales of the same kind.
- No new code in the record.

### 2026-12-01: how windows and doors open in elevation (SHT-39)

- `grid_view` and `grid_export` facade pictures draw an opening mark (`data-part="facade-opening-mark"`,
  `data-kind` hinge, fold, slide or lift) over each door and window that states its kind or, for a
  door, its hinge. The facade's openings carry the same marks as `marks`. No new code in the record.

### 2026-12-01: elevations and sections before and after the work (SHT-40)

- `grid_view kind=facade` and `kind=section` with `state=demolition` draw the building before the
  work with its parts to be demolished dashed (`data-phase="demolished"`), and with
  `state=proposed` after it with its new parts marked (`data-phase="new"`; a section's cut walls
  as `section-phase` paths); both carry a key titled "Existing, before the work" or "Proposed,
  after the work". Left out, a facade or section of a plan with phases is drawn after the work
  with its new parts marked and the key. `before` and `after` still draw that building alone,
  with no phase. No new code in the record.

### 2026-12-01: the title block's own fields, in the sheet's language (SHT-41)

- `grid_sheet`'s `sheet` (and `<plan>.sheet.json`) takes `client`, `architect`, `number` and
  `revision` (each at most 40 characters for the number and revision, the name limit for the
  others), `revisionDate` (`YYYY-MM-DD`, a day of the calendar, only with `revision`) and `phase`.
  Layout `drawing` prints them in the title block between the drawing and the scale; layout
  `client` prints them on its elevations and sections pages. A number on a drawing of every floor
  carries its page (`A-101 (2/3)`). The title block's dates follow `site.country` when the plan
  states one. A phase with an approval word is refused like the other words.
- German (`de`, a draft) now has the title block, caption and north words.
- No new code in the record.

### 2026-12-01: downstand beams and services zones, and the clear height under the lowest soffit (SHT-42)

- Schema: a structural grid's `x` or `y` set takes `beam` (`depth`, `width`, `lines`, `floors`),
  and a floor and a room take `servicesZone`; a beam on a line the set does not have is refused
  with the lines it has. `beamWidth` (0.3 m) is in the tolerance table.
- `grid_view kind=section`: parts of kind `beam` (id `<grid>:<line>@<floor>`), faces of kind
  `beam` beyond, "It cuts ... N beams", each room's "clear X m under beam ..." and, in the data,
  a room's `soffit` (`kind` `beam`, `services` or `lowered`, `id`, `level`) and `clearHeight`. The
  detail chain gains a point of kind `beam`, `services` or `lowered` at that soffit.
- `grid_write_brief`: the figure `clear_height`, each room's height from its floor to the lowest
  soffit over it; a missed line names the beam, services zone or lowered ceiling it is measured to.
- No new code in the record.

### 2026-12-01: a reference set of buildings whose sections and elevations are checked (SHT-43)

- No tool answers differently and no new code in the record. New in the tolerance table:
  `drawnPitch`, `cutWeight`, `drawnJoin` and `scaleBarTrue`, read only by the reference set's
  checks. The scoreboard's detail has a new `drawings` entry (not a count).

### 2026-12-01: neighbours cut in sections with their footings, and party walls drawn as shared (SHT-44)

- `grid_change_neighbour` takes `base` (how far the neighbour's building goes below the ground)
  and `footing` (how far below the ground its foundations reach, deeper than its base; a footing
  no deeper is refused); `grid_set_party_wall` takes `underpinning` (how far below its foot each
  wall is carried down; refused with `clear`). The plan holds them as `context[].base`,
  `context[].footing` and a wall's `underpinning`, optional and never defaulted.
- `grid_view kind=section` cuts the neighbours its line crosses and lists, after the rooms and
  dimension chains, "Round the building and under it, as the plan states:" with a line for each
  neighbour cut, its footing (stated, too shallow, or none), each wall's underpinning and the party
  walls cut. Its data gains `section.context`: `neighbours` (`id`, `name`, `from`, `to`, `bottom`,
  `top`, `footing` level or null), `underpinning` (`wall`, `floor`, `top`, `bottom`), `shared`
  (`wall`, `floor`, `x`, `bottom`, `top`) and `notes` (`kind`, `ids`, `words`); left out when there
  are none. A neighbour with no height is listed and not cut.
- `grid_view kind=facade` lists the party walls a side shows in `facade.leftOut` (kind
  `party-wall`) and its text: "Every wall on this side is a party wall (…)" when all of them are,
  else "Some walls on this side are party walls (…)".
- No new code in the record.

### 2026-12-01: a stacking diagram of the floors, and sections and facades coloured by use (SHT-45)

- `grid_view kind=stack` draws the stacking diagram, with `colour` `kind` (the default), `zone` or
  `use`; its data's `stack` holds the columns, bands (floor, bottom, top, area, measure, kind,
  count, parts), colours, lift banks and totals. `kind=section` and `kind=facade` take
  `colour use`, and refuse any other colour. No new code in the record.

### 2026-12-01: finishes, saved views and branding on the client sheet (SHT-46)

- `grid_sheet layout=client` and `grid sheet`: the sheet words (`sheet`, `<plan>.sheet.json`)
  take `author`, `logo` (a PNG or JPEG path in the project), `brand` (`#rrggbb`), `disclaimer`,
  `paper` (`A3 landscape`, `A4 portrait`, `square`), `views` (`[{ view, caption? }]`, up to 12)
  and `viewsPerPage` (2 to 4); the tool's schema shows them. A missing or false logo, or a view
  the plan does not save, is refused by name. Pages gain the kinds `finishes` (when the plan names
  a finish) and `views` (when it saves a view). On a paper other than A3 landscape there are no
  elevations or sections pages. No new code in the record.

### 2026-12-01: structural grid lines in sections and elevations (SHT-47)

- `grid_view` and `grid_export` sections and elevations, and the sheet's section and elevation
  pages, draw the plan's `grids` lines with their names above the building (`data-part="grid-mark"`
  with `grid-line`, `grid-bubble`, `grid-name` in the SVG). The worked-out section and facade
  carry them as `gridMarks`. No new code in the record.

### 2026-12-01: cut windows and doors in a section show glass, frame, sill and head (SHT-48)

- A section's answer lists each door and window the line cuts under `section.openings`; each entry may now carry `outside` (`left` or `right`, the side across the section that is outside where the line cuts its wall) and `along` (the line runs along its wall). No new code in the record.

### 2026-12-01: elevations draw parts below the ground dashed and mark every floor on every side (SHT-49)

- A facade (`planFacade`, `grid_view` elevations, sheets) gains `below` (`faces` cut at the ground
  line and `ramps`), left out when nothing lies under the ground. Its `marks` list every floor of
  the building on every side; a floor with no face on the side is marked over its own outline and
  its mark has a `name`. The "left out" list no longer names a floor the elevation draws dashed.
- No new code in the record.

### 2026-12-01: elevations toned by depth, with cast shadows (SHT-50)

- `grid_view kind=facade` pictures tone each face by its depth; with `paperScale`, and on the
  sheet's elevations page, they also draw shadows (`facade-shadow` paths, by kind `eaves`,
  `parapet`, `setback` or `reveal`). The core gives them as `facadeShadows(facade)` and
  `facadeTone(depth)`; a new limit, `facadeToneDepth`, sets the depth of full tone. No new code in
  the record.

### 2026-12-01: a section's line weights graded by depth (SHT-51)

- A section picture's faces beyond the cut carry `data-tier` (0 nearest, 1 set back, 2 furthest back) and are stroked with the elevation's near, back and far pens by it. No new code in the record.

### 2026-12-01: a roof lies on walls lower than their floor's stated height (SHT-52)

- The flat roof Grid lays is at the tallest wall's height, not the floor's stated height, when the
  floor has nothing over it, shares its level with no other, states no roof and that wall is at least `storeyLowest` high and more
  than 0.005 m short of the height; `grid_measure`, sections and elevations read it so.
  `floor/wall-heights-differ` still names the figures. No new code in the record.

### 2026-12-01: a section through a rooflight cuts the roof open (SHT-53)

- `grid_section` and the sheets' sections list a rooflight the line crosses among the glazed parts
  (`glass`, id the rooflight's) and cut the roof's solid part short there. No new code in the record.

### 2026-12-01: ceilings and bulkheads drawn in a section (SHT-54)

- `grid_view kind=section` and the sections of `grid_sheet` draw each room's stated ceiling. The answer
  adds a line, `Ceilings cut`, and `section.ceilings` in its data: for each room, `room`, `floor`,
  `name` and `levels` (the underside of the flat part, `zone: null`, and of each lowered zone, in
  metres from the ground floor's floor level, lowest first). Left out when no room the line
  crosses states a ceiling. A new tolerance, `ceilingBoard` (0.02 m), is how thick a ceiling is
  drawn, in a section and in the IFC. No new code in the record. No plan field.

### 2026-12-01: stairs, lift shafts and voids in the DXF (VEW-100)

- `grid_export` with `format` `dxf` (and `grid export`) writes each stated stair on both floors it joins, a lift room's outline and cross and a void room's outline and cross, each on its own layer. The DXF profile (`dxf-layers.json`) takes ten new categories: `stairs`, `stair-treads`, `stair-walking-line`, `stair-arrows`, `stair-cut`, `stairs-above`, `stair-treads-above`, `stair-walking-line-above`, `lift-shafts`, `voids`. The DXF's extended data names a stair's entities with the part kind `stair` and its id, a shaft's or void's with `room`. A plan with no stair, lift or void writes the file it wrote before. No new code in the record.

### 2026-12-01: ramps and parking bays in the section, in 3D and in every export (VEW-101)

- A section's `parts` and `beyond` take the kind `ramp`, its `assumed` the kind `ramp` (the
  thickness Grid draws a ramp at), and `grid_view kind=section` counts the ramps it cuts.
  `buildScene` gives `ramps` and `bays` when the plan states them. The GLB and OBJ write
  `ramp_<id>` and `bay_<id>` in the new materials `ramp` and `bay`; a building's GLB groups them as
  `ramps_<floor>` and `bays_<floor>`, `gridKind` `ramp` (with `gridName` and `gridFloors`) and
  `bay` (with `gridNumber` and `gridType`, its kind). The IFC writes `IfcRamp`, `IfcRampFlight`, a
  landing `IfcSlab` per turn and the `Grid_Ramp` set, and each bay as an `IfcBuildingElementProxy`
  of `ObjectType` `parking bay` with the `Grid_ParkingBay` set. The DXF layer profile takes the
  categories `parking-bays` and `ramps`. Two new tolerances, `rampDrawnThickness` and
  `bayLineDrawn`. No new code in the record.

### 2026-12-01: a GLB says what it holds (VEW-102)

- `grid_export format=glb` answers with `contents`, one record per GLB written (a list, empty for
  other formats): `bytes`, `units` ("metres"), `upAxis` ("Y"), `north`, `origin`, `bounds` (`min`,
  `max` and `size`, in the file's axes and metres), `nodes` (`total` and `byKind`), `materials` and
  `leftOut` (`count` and `byKind`). The same record is in the file as `asset.extras.gridContents`,
  so there is no need to read the binary for them. The answer's text gives it in one line. No new
  code in the record.

### 2026-12-01: a robot map, an occupancy grid of every floor (VEW-103)

- A new tool, `grid_map`, after `grid_sheet`: a robot map, an occupancy grid. It writes `<plan>-map.pgm` (or `.png` with `format png`) and `<plan>-map.yaml` into `exports/`, with the floor's name after `map` for each floor of a plan of several, or `out` (a `.yaml`, one floor). It takes `resolution` (0.01 to 1 m), `origin` ("x,y", at or below and left of the building), `obstacles` (`walls` or `fixtures`, the default), `doors` (`open`, `closed` or `stated`, the default) and `floor`, and answers with `image`, `resolution`, `origin`, `widthCells`, `heightCells`, `obstacles`, `doors` and `maps` (each floor's `yaml`, `image`, `elevation` and its counts of `occupiedCells` and `freeCells`). Cells are 0 occupied, 254 free, 205 unknown, `trinary` mode. `grid_export` takes `format` `map` for the same map with its defaults (`doors` `open` or `closed`), with the map's answer in `map`. The tolerance table has `mapResolution`, `mapResolutionFinest`, `mapResolutionCoarsest`, `mapMargin`, `mapCellsMost`, `mapOccupiedShare` and `mapFreeShare`. No new code in the record.

### 2026-12-01: new openings through old walls drawn and exported as such, and demolished rooms named (VEW-104)

- `grid_view`, `grid_draw` and the sheets draw, on a plan with phases, `data-part="opening-cut"`
  (the dashed stretch taken out) and `data-part="new-opening"` (the mark) for each new opening in
  an existing wall, and a key entry "New opening in an existing wall"; a demolished room no room
  stands on after the work gets a label "{name}, to be demolished". A plan with no phases draws as
  before.
- `grid_export format=dxf` puts every opening read as new on `GRID-DOORS-NEW`, `GRID-WINDOWS-NEW`
  or `GRID-OPENINGS-NEW` instead of `GRID-DOORS`, `GRID-WINDOWS` or `GRID-OPENINGS`; a layers
  profile (`dxf-layers.json`) may rename them as `doors-new`, `windows-new` and `openings-new`.
  The stretch of an existing wall a new opening takes out is a closed outline on
  `GRID-WALLS-DEMOLISHED`.
- In the library, `wallCuts`, `openingCutsWall` and `clearedRooms` in `geometry/openingPhases.ts`;
  `PhaseLook.newOpening` in the viewer's looks.
- No new code in the record.

### 2026-12-01: floor plans drawn at a stated scale and paper, with a scale bar, title and north point (VEW-105)

- `grid_view kind=plan` takes `paper_scale` (`1:50`, `1:100`, `1:200`), which was for `facade` and `section` only, and a new `paper` (`A4` to `A0`, `kind=plan` only). At a paper scale the plan has the same pixels per metre as the elevations and sections at that scale and the technical look's pen set of that scale; the band under it holds the title ("Ground floor plan 1:100 on A3"), a scale bar and the north point, which is no longer drawn in the corner. The answer adds the scale, the band, the paper and its way round, and the pixels to the inch it prints at. A paper that does not hold the floor is refused naming the scales that fit or the smallest paper that takes it. Neither goes with `width`, `aspect` or `floor=all`. The refusal of `paper_scale` for another kind now names `kind=plan` too. `grid draw` takes `--paper-scale` and `--paper`, and writes the same lines to standard error. No new code in the record.

### 2026-12-01: every door leaf in a GLB on its hinge or its track, saying how it moves (VEW-106)

- `grid_export format=glb`: a swinging leaf's node `extras` add `gridHinge` (`[x, y, z]` plan metres, z up from its floor), `gridAxis` (`[0, 1, 0]`, its node's own frame), `gridOpensInto` (the rooms on the face it opens toward, only when the plan states the swing), `gridAngle` (degrees open in this file) and `gridOpenAngle`. A sliding or pocket door's leaf is now a node at its foot, its points written from there, with `gridSlideAxis` (a unit vector, glTF axes), `gridTravel` and `gridSlid` (metres). Every such leaf carries `gridLeaf` and `gridLeaves`. `doors=open` slides a sliding pair's leaf away from the end it opens toward over the other and a pocket door's leaf into its wall. Folding and rolling doors are unchanged. No new code in the record.

### 2026-12-01: collider boxes in a GLB (VEW-107)

- `grid_export` takes `colliders` (boolean, glb only, left out none); for another format it is
  refused with "colliders applies to GLB only: leave it out for this format.", and for a table as
  the other drawing arguments are. `grid export` takes `--colliders` the same way.
- With it, each floor node of the glb has one more child group, `colliders_<floor>` (`gridFloor`,
  `gridKind: collider`), of empty nodes `collider_<id>`: translation the box's middle, rotation a
  turn about up, scale the box's size, and `extras` `gridCollider: "box"`, `gridSize`, `gridId`,
  `gridKind` (`wall`, `item`, `door`), `gridFloor`, `gridPart` (`wall`, `sill`, `head`, `leaf`) and,
  on a wall's, `gridFrom` and `gridTo`. Leaf boxes only with `doors: closed`. Without `colliders`
  the file is as before.
- No new code in the record.

### 2026-12-01: a site of small flats drawn as one labelled footprint each (VEW-108)

- `grid_view` and `grid draw` of a floor that is 100 m or more across and whose flats are small
  against it (the middle flat no longer than `footprintShare`, 0.1, of the longer side) draw each
  flat as a `footprint` with `footprint-name` and `footprint-type` words, key the flat types, leave
  the flats' rooms, fixtures and chain lines out, and title the picture "Site plan, N flats each
  drawn as its footprint". The library's `PictureShow.footprints` turns it on (`true`) or off
  (`false`) whatever the size; `footprintsShown` says whether a picture draws them. `grid sheet`
  titles such a floor's drawing "Site plan". New tolerance `footprintShare`. No new code in the
  record.

### 2026-12-01: a minimap look, a bare look for thresholded maps, and rooms left out (VEW-109)

- `grid_view kind=plan` takes `look: "minimap"` and `look: "bare"`, with `px_per_metre` (exact; 20 when left out) and `leave_out` (rooms by id, stated number or unique name). `minimap`: rooms filled by use, walls solid, windows as wall, doorways in the floor colour, transparent background, no text and no caption band. `bare`: walls and windows black on white, rooms and doorways white, nothing else. Each room left out is filled as wall and every opening into it drawn as wall; the answer lists them, lists a left-out room on another floor as changing nothing, and gives no part boxes. The answer gives the size, `1 m = <n> px exactly`, the top-left corner in the plan's metres and `pixelToMetres`, and the label in its text (the picture carries it only in the PNG's metadata). Refused: another kind, `floor=all`, the drawing's other arguments (`crop`, `ids`, `width`, `aspect` and the like), `px_per_metre` or `leave_out` with another look, and a picture past 4096 px a side (with the pixels per metre that fits). New tolerance table entries `minimapPxPerMetre` and `minimapMargin`. No new code in the record.

### 2026-12-01: the preview's 3D turned, zoomed, walked and cut away in the page, and a viewer to embed (VEW-110)

- `grid_preview_sync` takes `model: true`, sent by a page that draws the model itself: in 3d its `drawing` then carries `model` (the floors with their heights and the floors a cut at each shows, and the parts, each with its plan id, kind, floor, material, points in millimetres and faces), `camera` and `eyeHeight`, and no PNG, and its revision no longer changes when only the camera, the floor or the look does; the answer carries the record's `camera` at the top. The camera the person leaves the model at is written as before, so `grid_preview` reads it. Without `model` nothing changes. No new code in the record.

### 2026-12-01: grid draw --3d takes --from, --tilt and --distance (VEW-111)

- No new code in the record. `grid_view kind=3d` is unchanged; the command line asks the same
  camera function with the same words.

### 2026-12-01: a room's floor step said and marked (VEW-112)

- `grid_describe` (rooms and walls lengths): a room a step joins to another gets, for a person,
  " Its floor is <n> mm below|above <room>'s." and, for an agent, a ` step:<room id>+<m>` or
  ` step:<room id>-<m>` token per room, explained in the KEY line.
- `grid_write_rooms` adds one line when the written plan has steps inside a floor: "Steps inside
  a floor, each drawn with a level mark beside it: "Genkan" 150 mm below "Hall"."
- The 2D picture draws a `data-part="step-level"` group (a triangle and the signed figure) for
  each pair of rooms a step joins. `PlanStep` gains `down`, `PlanDrawing` gains `stepMarks`.
- No new code in the record.

### 2026-12-01: one wall of a room drawn from inside as an interior elevation (VEW-113)

- `grid_view` takes `kind=elevation` with `room` and `wall` (a compass way the wall looks out of the room, by the plan's north else the drawing's top, or a wall id), `look` and `dimensions`. It answers with the picture, a text with the face's size, openings, items and finishes, and `elevation`: `room`, `name`, `asked`, `faces`, `northStated`, `walls`, `left`, `right`, `width`, `height`, `heightStated`, `openings`, `items`, `finishes` (each with `u0`, `u1`, `bottom`, `top`) and `dimensions` (each chain's `kind`, `axis` and `figures`). A way with no wall, or a wall not round the room, is refused with the ways its walls look. The new limit `interiorElevationReach` (0.3 m) says how near the face an item stands to be drawn. No new code in the record.

### 2026-12-01: the IFC says each element's status and writes demolished rooms (VEW-114)

- `grid_export format=ifc` of a plan with phases adds `Status` (`PEnum_ElementStatus`: NEW, EXISTING
  or DEMOLISH) to `Pset_WallCommon`, `Pset_DoorCommon`, `Pset_WindowCommon` and `Pset_SpaceCommon`,
  and writes a demolished room as an `IfcSpace` (its ceiling is still left out). `Grid_Phase` stays.
  A plan with no phases writes the file it wrote before. No new code in the record.

### 2026-12-01: every DXF layer category listed, and the office's own block names (VEW-115)

- `dxf-layers.json` takes `preset` (`grid`, `plain`, `discipline`) and `blocks` (`prefix`,
  `roomTag`, `roomTagAttributes` with `number`, `name`, `area`, and `openingAttributes` with
  `mark`, `type`, `width`, `height`, `sill`). A file with neither writes the DXF it always did. A
  wrong part refuses the export as every part of the profile does, naming where. No new code in
  the record.

### 2026-12-01: a 3D file's origin and scale are set (VEW-97)

- `grid_export` of a glb takes `origin` (`plan`, `centre`, `corner`, `door` or a point "x,y" in plan
  metres) and `modelScale` ("1:50" or a factor). Height 0 is the ground floor's level. The root node
  carries the move and the scale, and `gridExport` in its extras and in `asset.extras` says the
  origin, the ground level and the factor. Left out, the file is as before. Other formats refuse
  both; an origin `door` with no outside door on the ground floor is refused. No new code in the
  record.

### 2026-12-01: stairs marked UP and DN with their risers, and the opening drawn upstairs (VEW-98)

- Drawings of a plan that states stairs carry the marks: text "UP 14" or "DN 14" by the stair's
  end (`data-part="stair-word"`) and the opening's guard (`data-part="stair-guard"`) on the upper
  floor. `PlanStair` gains `marks`. No tool's answer changes and no new code in the record.

### 2026-12-01: colour by a fact in your own colours (VEW-99)

- `grid_view` kind plan takes `colours`, an object from each value of the fact named in `colour` to a colour (a name or a hex code). The picture and its key use them; a value left out keeps Grid's own colour and the answer names it. `colours` without `colour` set to a fact is refused. No new code in the record.

### 2026-12-01: units inside units, and a group of rooms placed mirrored (WRT-95)

- Rooms text: a unit's body may hold `place <unit> as <label> ...` and `repeat <unit> <n> ...`
  lines, placed in the unit's own frame among its rooms, as a floor places them, to any depth.
  Before, a unit held room, wall, door, window and opening lines only.
- Ids: an inner placement's label takes the outer label after it (`A1-2`), and so do its rooms'
  and openings' ids (`r-A1-2`, `e-A1-2`). In the unit, a line names an inner placement by the label
  written (`east of A4`) and its rooms as placed alone (`r-A4`); on the floor after the unit is
  placed, by the whole label (`north of A4-2`). The inner unit's lines name a room of the unit
  around it by its id there (`door e between r and hall`).
- A unit placed mirrored mirrors the units in it: rows run and line up the other way, an inner
  `at x,y` is mirrored in the unit's frame, and an inner `mirror` is mirrored again. A placement
  turned with `turn` turns the units in it as one. A flat type's flat holds the rooms of the units
  in it; each storey of a unit with floors may hold units too.
- Refused under `rooms/syntax`, each with what to write: a unit placed inside itself, directly or
  through another; a unit with floors inside a unit; a flat type inside a flat type; `turn` and
  `along arc` inside a unit (turn the unit around it); one line placing more than 500 units,
  counting those inside. The refusal of any other line in a unit now lists `place` and `repeat`
  among the lines a unit may hold.
- The rooms grammar (`grid://guide/rooms`, the `rooms` argument of `grid_write_rooms`) has the
  topic "units inside units".
- No new code in the record.

### 2026-12-01: a row of rooms by count, and a row given a new count (WRT-96)

- Rooms text: a `rooms <id> <n> "<name>" <use|-> <w> x <d> <where> [runs <side>] [fill <length> |
  fill <room>] [open to <room>] [<room words>] [door|opening to <room> <opening words>]` line
  writes rooms `<id>-1` … `<id>-<n>` and doors `<id>-<k>-door`; the row's id names the whole row on
  later lines. Each row is said in `guesses` ("row 'cub' is 20 rooms … each 2.60 m wide and 3.00 m
  deep inside, 53.90 m in all") and given in the compile result's new `roomRows` (line, row, floor,
  count, runs, rooms, width, depth, size, length, fill); a door guess said of every room of a row
  is said once for the row (`'cub-1-door' to 'cub-20-door' (20)`). A row past the room it is
  placed beside is `rooms/row-overrun`, a fill it cannot meet `rooms/fill`, both with the row's
  own words. Refusals of the line are `rooms/syntax`, `rooms/size` and `rooms/duplicate-id`.
- New tool `grid_respace_row` (after `grid_mirror`; 73 tools): `row`, `count` (1 to 500),
  `keep` (`width` | `length`), `dry_run`. Data: `written`, `dryRun`, `row`, `count`, `rows` (each
  line's `before` and `after`: count, width, depth, length, fill, rooms) and `breaks` (one
  sentence each). Refused, writing nothing, for a row the plan's rooms text does not write (naming
  the rows it does), a count that is no whole number, or a count the text is refused with (its
  sentences listed). No new code in the record.

### 2026-12-01: taped lengths and walls placed by their face in rooms text, and grid_record_taped (WRT-97)

- Rooms text: `taped <room> <side> <length> [within <m>] [id <id>]` and `taped <room> <corner> to
  <corner> <length> [within <m>] [id <id>]` add entries to the plan's `taped` (C15): a side is a
  compass word or `<side>.<k>`, counted as an opening line counts them; a corner is `ne`, `nw`,
  `se`, `sw` (the one corner where a side facing north or south meets one facing east or west) or
  two side words with a slash. A side is recorded as its first wall counter-clockwise, a corner as
  the two walls that meet there in the order written. `raw taped {...}` takes the record as it is.
  A text with taped lines replaces the file's taped lengths; one with none keeps them. Each line
  is said in `guesses`. A line that names no room, side or corner of the plan as drawn is refused
  with `rooms/taped`, naming the room's sides or corners.
- Rooms text: `face [<room>]` on `wall <room> <side>` (the room's own face) or `wall between <a>
  and <b>` (`<a>`'s unless named) writes the wall with `face` and its ends on that face; a stretch
  placed by its face places the whole wall it is part of. Refused on a dividing line (`virtual`)
  or naming a room the wall does not stand beside.
- `grid_describe as=rooms` writes `taped` lines and `face` words back (raw when the words would not
  give back the very record); a kept text a tool added taped lengths to has them added after it.
- New tool `grid_record_taped` (after `grid_set_facts`): `room` with `side`, or `from` and `to`, and
  `length` (`within`, `id`), or `lines`; `remove` by id or `#<n>`; `replace`. Its data adds
  `recorded` (each entry with its `place`) and `removed`, beside the `taped` table every change
  answers with. `grid_check`, `grid_describe` and `grid_write_rooms` name taped lengths and faces,
  and the grammar has a new topic, survey.
- No new code in the record.

### 2026-12-01: squaring a scan can turn the plan onto the page or a given angle (WRT-98)

- `grid_square_scan` takes `to_page` (walls along x and y) or `to_angle` (degrees
  counter-clockwise from the page's x axis, taken to a quarter turn), not both. The squared walls
  turn as one piece about their centre and the answer's first line says what they were turned
  onto. With neither it works as before, onto the plan's own main directions. No new code in the
  record.

### 2026-12-01: a garage given another use says what it leaves behind (WRT-99)

- `grid_rename_room`, given a room used as parking another use, adds a sentence naming its vehicle
  doors (kind `garage` or `roller`, with their widths) and one for each parking room that shares a
  wall with it (the step between their `floorOffset`s and the wall's id), and `converted.fromParking`
  (`vehicleDoors`: ids, `garages`: `room`, `walls`, `step` in metres, positive when the room stands
  above that garage). No new code in the record.

### 2026-11-30: the free wall length of each room (ARE-86)

- `grid_takeoff` (by room) gives `freeWall` in metres on every room in `rooms` and a line "free wall"
  in its text; the new `margin` argument (metres, 0 to 5, 0 when left out) is taken off each end of
  each free stretch, at an opening and at a corner. `margin` with for=estimate or for=change is
  refused. No new code in the record.

### 2026-11-30: doors and windows counted and found by kind, type and side (ARE-87)

- `grid_fields`, `grid_find`, `grid_count` and a colour view know three fields of doors and
  windows: `opening kind` (as the plan states it or its type fills it), `opening type` (the
  type's name, else its id) and `side` (the way the outside wall it is in faces, as
  `grid_measure what=facing` says it; none inside). `door kind`, `window kind`, `door type` and
  `window type` name the same fields, unless the plan holds a fact of that name; `type` alone is
  still a room's. `by` `wall` already groups openings by wall.
- No new code in the record.

### 2026-11-30: parking bays have a kind, counted by kind (ARE-88)

- A bay takes `kind` (`standard`, `ev`, `accessible`, `parent-child`, `motorcycle`, `compact`, `van`);
  set it on many bays at once with `grid_set` (`kind: "bay"`, parts by id, `set: {"kind": "ev"}`),
  so a kind is never carried in the number. `grid_takeoff` answers `bays[].kinds` (`[{kind, count}]`,
  a bay with no kind counted as standard) and says "16 on <floor> (13 standard, 3 EV)"; `grid_describe`
  adds "By kind: ..." (agent form `BAYS 16 numbers 1-16 kinds standard 13, ev 3`). Both leave the kinds
  out on a floor whose bays state none. `grid_place_bays` still gives size only; set the kind after.
  No new code in the record.

### 2026-11-30: grid_add_room adds outdoor and roofed outdoor rooms (CMD-67)

- `grid_add_room` and `grid edit add-room` take `outdoor` (the kind of outdoor space), `roofed`
  (`yes` or `no`), `edge` (`open`, the default, `railing` or `posts`) and `railing_height`, which
  a railing needs. Posts are written as square columns. The wall the space stands against stays
  an outside wall, and the answer says what the space and its edges are. `roofed`, `edge` and
  `railing_height` without `outdoor`, and `door_width` with it, are refused.
- A room added indoors against outdoor space now leaves the wall between them an outside wall,
  where it made it an inside one. No new code in the record.

### 2026-11-30: the tool server over streamable HTTP, with written files as links (CMD-68)

- Over HTTP, `grid_export` and `grid_sheet` answers end with a `resource_link` block for each
  file written (`uri`, `name` as the path in the project, `mimeType`): a plain GET of the `uri`
  fetches the file, and `resources/read` on it in the same session gives it as `blob`. The link
  serves only that file, while its session lasts. Over stdio there are no links and the answers
  are as before. A session is started by `initialize` (`Mcp-Session-Id`); a 2026-07-28 request
  with no session is served on its own. No new code in the record.

### 2026-11-30: a room given another use with the rooms and doors that serve only it (CMD-69)

- `grid_rename_room` takes `with` (rooms knocked in first, in order, as `grid_merge_rooms`
  knocks one in), `ensuites` (`keep`, the default, or `merge`), `ensuite_use`, `doors` (`one`,
  the default, or `keep`) and `type` (the room's type fact). Any change of use now names the
  rooms that serve only the room (a room used as a bathroom, toilet, store or utility room whose
  every door opens into it or a room knocked in), and answers with a line of the beds,
  bathrooms, beds per bathroom and net floor per bed before and after, and `converted`:
  `merged`, `ensuites` (`rooms`, `became`), `doorsRemoved`, `fixturesRemoved` and `figures`
  (`before`, `after`). With rooms knocked in, `items` defaults to taking out the fixtures of a
  room knocked in of another use; `keep` keeps them. A rename with no new use and none of the new
  arguments answers as before. Refused, with nothing written: the room in its own `with`,
  `ensuite_use` with `ensuites merge`, and `ensuites merge` or `ensuite_use` where no room serves
  only it. No new code in the record.

### 2026-11-30: the DXF in the plan's own units (CMD-70)

- `grid_export` and `grid export` of a DXF write the plan's `display.length` as the file's unit (`$INSUNITS`: 4 for `mm`, 5 for `cm`, 6 for `m`, 1 for `ft-in`, written in inches), with the `GRID` dimension style and the dimensions' text in it; `dxf-layers.json` `units` (`mm`, `cm`, `m`, `in`, `ft-in`) wins over the display, and a value it does not know is a problem of the profile. Grid ids and the parts' handles are unchanged. No new code in the record.

### 2026-11-30: every output field described, with its unit (CMD-71)

- `grid_help` with a tool gives its `output_schema` with a `description` on every field, and on a
  number its unit. The schema's own description says that the data is always in metres, square
  metres and degrees, whatever `units` the plan shows its text in: `ft-in` changes the text only.
  `tools/list` is as before. No new code in the record.

### 2026-11-30: first layouts of big briefs in rows, wings and courts, and options side by side (CMD-72)

- `grid_write_rooms` with `layout` takes `arrangement` (`rows`, `wings`, `court`), `floors` (a
  whole number, 1 to 50) and `options` (2 to 4); each is refused without `layout`. A brief past
  `layoutRooms` rooms, or one given `arrangement` or `floors`, is laid out in bars, up to
  `layoutWingRooms` (200) rooms. `options` writes `<plan>-option-a.json` and on, each with the
  brief beside it and its change in its own log, and leaves the plan unchanged; the answer is the
  first option's, its `layout.options` lists every option. `layout` adds `arrangement`,
  `floors`, `addedRooms` and `options` (null unless options were written).
- `grid_sheet` takes `layout: options` and `options` (up to 4 plan files; the option files beside
  the plan when left out): one A3 page, written as `<plan>-options.pdf`, `.svg` and `.png`, with
  `scale`, `paper`, `svg`, `png` and `options` (each `label`, `file`, `drawn`, `met`, `missed`,
  `notPrinted`) in the answer; every other layout answers `options: null`. Refused with no option
  to print, `options` with another layout, `sheet` words with options, and options too large for
  their panels at 1:1000.
- New limits `layoutWingRooms`, `layoutYard` and `layoutOptions` in the tolerance table.
- No new code in the record.

### 2026-11-30: Grid imported as a typed library and called in memory (CMD-73)

- The package `grid-aec` exports a library (`index.mjs`, typed by `index.d.ts`) beside the command,
  and `grid-aec/plan.schema.json`. Its functions answer `{ ok: true, ... }` or `{ ok: false, error }`,
  `error` the same error record a tool's refusal carries in `structuredContent.error`. No tool
  answers differently. No new code in the record.

### 2026-11-30: a tenancy's door into the host building's circulation (LVL-32)

- A wall's `beyond` takes `host` (C33). It is read as a common part: a way on, never an exit. The
  not-checked line for the floor is `floor/not-checked-way-out-host` when every way on is a host
  one, with `host: true` on the notice; otherwise the common-parts line as before. No other code
  changes.

### 2026-11-30: one floor of an existing building stands at its level with no gap note (LVL-34)

- `plan/level-gap` is no longer raised for a plan with one floor, whatever its level, with or
  without an elevation. A plan of several floors that skips a level is still told, unless each
  floor past the gap states its elevation.
- The guide's floor line shows `elevation <m>`: write a floor above the ground as
  `floor lounge "Lounge" level 1 elevation 6.5`.
- No new code in the record.

### 2026-11-30: a draft French message file (MSG-41)

- `language: "fr"` is shipped beside `en` and `es`: use it for a French-speaking person, and do not ask for `es` in its place. The French file is marked `draft translation, not reviewed`. Sentences of the findings, edits and descriptions not yet in French come back in English. French words that read as a pass or an approval are refused as the English and Spanish ones are. No new code in the record.

### 2026-11-30: a draft German message file (MSG-42)

- `de` joins the languages Grid ships (`language: "de"`, `--lang de`): its decimal mark is a comma,
  its status is `draft translation, not reviewed`, and a key without a German wording is said in
  English. A plan's own words for `de` (`grid_words`) still win over the file; use another tag
  (`it`, `pt`) for a language Grid ships no file for. No new code in the record.

### 2026-11-30: a draft Simplified Chinese message file, and answers that name the languages Grid has (MSG-43)

- `display.language: "zh"`, `--lang zh` and a tool's `language: "zh"` load `zh.ts`: the keys it has
  are in Chinese, any other key in English (the line at the end of an answer says how many). Words
  in the plan's `display.words` still win over the file.
- The closing lines `tool.answer.lacked` and `tool.answer.noSuchLanguage` take a `{languages}` value
  naming the languages with words. No new code in the record.

### 2026-11-30: one floor on one page, with your words and its key (SHT-28)

- `grid_sheet` with `layout` `drawing` and `floor` makes that floor's one page: the paragraphs of
  `sheet.floors[<floor id>]` (or the sheet file's) first in the foot's notes, then the key the
  floor's picture carries (uses, finishes, phases, tags, points), when it has one. The scale and
  paper that fit count the foot's key. Without `floor`, every floor is drawn as before.
- No new code in the record.

### 2026-11-30: an elevation lists what the plan states and it does not draw (VEW-95)

- `grid_view kind=facade` adds one line for each kind of stated part it does not draw (a material on a wall, door or window type, a dormer, a floor below the ground, a site thing, a context shape), after the roof line, and `data.facade.leftOut`: a list of `kind`, `ids` and `words`. A plan that states none of them gets neither. No new code in the record.

### 2026-11-30: point at several parts in the preview and hand them to the agent (VEW-96)

- `grid_preview` with no argument but `plan` returns `selection`: every part the person selected, in the order picked, each with `id`, `kind`, `name` and `floor`, and says each one in its text. `selected` stays the part picked last. `grid_preview_sync` takes `add` (a shift-click) beside `select` and `pick`. The record `<plan>.preview.json` holds `selection`; a record from before it is read as a selection of one. No new code in the record.

### 2026-11-30: the bearing of any wall in words (WRT-93)

- `grid_measure what=facing` lists "Bearing of each outside face" per wall stretch (wall, metres along it, the way it faces, bearing clockwise from the plan's stated north). It takes `wall`: one wall only; a wall with no outside face gets the bearing of both its faces in the text and in `insideWalls` (`side`, `faces`, `bearing`) in the data. An unknown wall is refused. No new code in the record.

### 2026-11-30: a unit that holds several floors and its stair, and a home that spans them (WRT-94)

- Rooms text: `floors <n>` on a unit line (2 to 10) makes the unit a home on n storeys. Its lines
  up to the first `storey 2` line are its lowest storey; `storey <k>` starts each next one, in
  order, each written in the unit's own frame. `through <k>` or `through top` on a room line of
  such a unit stands the room on every storey up to that one, in the same place, and the storeys
  above name it as their own room (in a unit with no floors `through` is still refused).
- `place` and `repeat` of such a unit stand the lowest storey on their floor and each next storey
  on the next floor written after it, moved exactly as the storey below; the floor's own lines are
  read after them and may name the placement's label. The answer's assumptions say once a line
  where each storey went (`storey 2 of the 4 units 'th', '1' to '4', stands on floor 'first'`).
- A flat type with floors writes one flat per placement whose `rooms` are those of every storey,
  the stair on each floor too (`first-stair-1`), so `grid_schedule of=flats` and `grid_areas`
  count every bedroom and the whole area.
- Refused under `rooms/syntax`: `floors` that is not a whole number from 2 to 10, a `storey` line
  in a unit with no floors or out of order, a storey with no room of its own, `through` not above
  the room's own storey or past the top, a floor that takes a storey and copies a floor, and, for
  now, a unit with floors turned (`turn`) or repeated round a circle. Refused under
  `rooms/unknown-floor`: a placement whose storeys run past the last floor written.
- No new code in the record.

### 2026-11-29: beds counted, beds in the unit mix and the area per bed (ARE-83)

- `grid_schedule of=flats`: each row has `beds`, each mix row `beds` and `perBed` (null with no
  bed), `total` has `beds` and `perBed`; the text adds "; N beds, A per bed" to the mix lines and
  the line of all flats, and the CSV a `beds` column after `bedrooms`. Where a bed is counted the
  rules gain the bed count's rule.
- `grid_areas` and `grid_compare`: with no `beds` figure given (in the call or the brief) and a bed
  drawn in the plan, the beds counted in the plan give a `people` ratio of kind `beds`, `from: "counted"`, worded "counted from
  the beds drawn and the bedrooms". A whole-building ratio of beds also has `per.support`. The
  rule of the area per person says the counted beds are used.
- `grid_compare`: each option has `beds`, and its line says "N bedrooms, M beds".
- No new code in the record.

### 2026-11-29: questions about a home or a room reached only through a bedroom or a bathroom (ARE-84)

- `grid_check` and `grid check`: under "Worth a look in the homes", new lines "The only way into
  the home goes through \"Bathroom\" (bathroom): is that meant, or should a door lead in by a
  hall or a living room?" (several rooms joined by "or") and "The only way to \"Kitchen\" in the
  home goes through \"Bedroom\" (bedroom): is that meant, or should a door lead to it from a
  hall or a shared room?" (every such room on the way, nearest the way in first, joined by
  "and"). A room reads as a bedroom, bathroom or toilet by its use, else its name; a room used or
  named as a bathroom, toilet or store, and a room of no known use, is never asked about. The
  check's record, `count` and `lines` are unchanged.
- Every edit tool that answers with the edit fields (`grid_split_room`, `grid_change_opening` and
  the like): a line "Worth a look after this change: …" after the caused notes for each such way
  the change made, and a new optional field `homesCaused` (the same sentences; empty when none).
  No new code in the record.

### 2026-11-29: Grid asks what the building is before applying home figures to rooms named for care (ARE-85)

- New code `plan/not-checked-building-kind`, kind `not-checked`, once for the whole plan; `also`
  holds the rooms so named. Ask the person what the building is, then write a `building` line in
  rooms text. Both figure checks skip every room of the floors that state no kind, with the new
  coverage reason `kind_not_said`, and `withoutPlace.usLines` counts none of them.
- Every answer to a change (the edit tools, `grid edit`, `grid_write_rooms`, `grid write`)
  asks the same question in its text while it stands. `grid_check` asks no question about homes
  of those rooms, and the drawing check holds the plan's sizes to no home limits.
- The names are read as whole words: ICU, ITU, HDU, NICU, PICU, UCI, ward, isolation,
  aislamiento, patient, triage, resus, resuscitation, and "bay" after "bed", last in the name or
  before a number or one letter. Only rooms used as `bedroom`, `living` or `dining` are read.

### 2026-11-29: a plan copied to a new option file (CMD-60)

- New tool `grid_copy_plan` (`plan`, `out`, `name`, `replace`), after `grid_start_fit_out`, in the
  `write` group: 71 tools. It writes the plan file's own bytes to `out` (with `name`, the parsed
  file with its `name` set and nothing else changed), copies `<plan>.brief.json` beside the copy
  unless the copy has one, and records the copy in the copy's change log (tool `grid_copy_plan`),
  so `grid_undo` on the copy takes back a copy written over it. Answers `written`, `from`,
  `name`, `rooms`, `floors` and `brief` (the brief copied, or null).
- Refused with nothing written: `out` not ending in `.json`, `out` the plan itself, one of Grid's
  own files or a file there that holds no plan, a plan already at `out` without `replace`, and a
  plan Grid can't read.
- No new code in the result record.

### 2026-11-29: a diff picture fit to send to a client (CMD-61)

- `grid_diff` and `grid diff --picture`: the picture carries a title (plan, floor, `marker <name> of <time>`, `commit <hash>`, `version <revision>` or the plan before its work), the turn's words in amber, a scale bar, `North not stated` when the plan states no north, and under the key the lines of `Changes` and `Issues` by the numbers the text gives them (alike lines one number, at most the 40 the text shows, with how many more). Each change's number is drawn at the parts it is about in a dark disc, each issue's as `!n` in a red box.
- A room's label on the picture: renamed, `Bedroom 2 to Study: 7.20 m²` (or with both areas when its size changed too); changed but not in size, `Hall: 5.33 m², size kept`, never `5.33 m² to 5.33 m²`; added, `Bathroom: added, 4.80 m²`. A room moved as it was gets an arrow from where it stood and its distance.
- A plan only mirrored or turned now returns a picture (it returned none), the turn said on it; the answer's picture line says what the picture holds.
- The core's `ComparisonMarks` gains `addedRooms` (labels, as `changedRooms`) and `moves` (room and how far east and north). No new code in the record.

### 2026-11-29: Grid ids in the DXF, and handles that stay put (CMD-62)

- `grid export` and `grid_export` DXF: every model-space entity that draws a part carries XDATA
  `1001 GRID`, `1000` its kind (`wall`, `room`, `door`, `window`, `opening`, `item`, `column`,
  `grid`, `site`, `sketch`, `note`, `floor`), then a `1000` per id; a joined wall outline or fill
  lists several wall ids. `GRID` is in the APPID table. Handles are no longer 1, 2, 3 in file
  order: each is worked out from the floor, part, ids and entity type, so it holds across edits
  while those do. Dimension blocks are still `*D<n>`, `n` now worked out from what is measured.
  No new code in the record.

### 2026-11-29: tools point to the take-off for columns and parking bays (CMD-63)

- `grid_areas`, `grid_find`, `grid_count` and `grid_describe` name `grid_takeoff` for parking bays and columns in the first sentence of their descriptions, which `tools/list` shows, and `grid_takeoff`'s own says it counts both. On a plan that draws either (on the `floor` asked for), the four answers' text has one more line saying what `grid_takeoff` counts. Not in CSV, with `state`, nor in `grid_describe` with `as=rooms`, `length=line` or `walk`, or `for=person`. No data field changes. The guide (`grid://guide`) has a new section, Structure and the site. No new code in the record.

### 2026-11-29: the first change that makes building work says how to make it a survey fix instead (CMD-64)

- `grid_change_opening`, `grid_change_wall`, `grid_move_room_side`, `grid_mirror`,
  `grid_merge_rooms`, `grid_split_room`, `grid_add_room`, `grid_stretch`, `grid_square_scan`,
  `grid_fill_room` and `grid_add_opening` (and their `grid edit` verbs): in a plan that states
  phases and has no part new or demolished yet, a change made without `correction` that makes
  one adds a line to `guessed` (and "Guessed: …" to the text), key `edit.phases.firstWork`: the
  change is the first building work, and `grid_undo` then the same change with `correction` makes
  it in place instead. Once work stands, or with `correction`, on a plan with no phases or a
  fit-out, and on every other tool, the answer is as before. No new code in the record.

### 2026-11-29: buildings, flats or rooms moved by an offset or to a line (CMD-65)

- New tool `grid_move` (after `grid_place_building`; 72 tools): `ids` (buildings, flats or
  rooms), and per axis one of `dx`/`west`/`east` and one of `dy`/`south`/`north` (a side puts the
  moved walls' outside faces on that line). A building moves everything on its floors, its floors'
  outlines included; a flat or a room moves the walls of its outline and holes, and the items,
  columns, bays, notes, sketch lines, context shapes and stairs standing wholly in it or its walls.
  Openings keep their place along their wall. Refused by name: an id that is no building, flat or
  room, a wall shared with a room left in place, a stair or ramp to a building left in place, and
  a move of nothing. Answered like every change, with `moved` ([dx, dy] in metres), `buildings`,
  `flats` and `rooms` in its data. `grid edit move` is the same, `--ids` split at commas. No new
  code in the record.

### 2026-11-29: every write and edit says when the outside outline moved (CMD-66)

- The verdict of every edit, `grid edit`, `grid_write_rooms` and `grid write` (dry run too) and of a scan written again ends, when the outside outline or overall size changed, with a sentence such as `The outside outline moved: out 1.30 m to the north. Overall size to the outside faces of the walls: ... → ...`; a change within the same size says the floor added or taken away; a mirror or a turn says only a change of size. `grid_undo`, `grid_restore` and the change log carry it in their verdict. Nothing is added when the outline stayed. Tell the person the new size when it is there.
- `grid_tidy` and `grid tidy --json` gain `outside`, a list of the same sentences, empty when the outline stayed.
- The core exports `outsideChange(before, after, options)`. No new code in the record.

### 2026-11-29: the items standing in a room a merge, split or new use changes (CNT-63)

- `grid_merge_rooms`, `grid_split_room` and `grid_rename_room` (with a new `use`) name the items
  standing in each room they make, counted by kind, in `guessed` when they are kept. New
  arguments: `items` (`keep`, the default, or `remove`; on `grid_split_room` also `move`, which
  sets each item the new wall runs through on the side its middle is on, clear of the wall) and
  `item_kinds` (the kinds `items` is for; the others are kept). `item_kinds` without `items`, a
  kind that stands in none of the rooms, and `items` on a rename that gives no new use are
  refused, and nothing is written. `grid_split_room` names the items its new wall runs through
  whatever `items` says.
- The answers carry `standing` when an item stands in a room the change makes: per room, `room`,
  `name`, `items` (the ids standing in it), `kept`, `removed` and `moved`.
- No new code in the record.

### 2026-11-29: a page on using Grid from code (CNT-64)

- A new resource, `grid://docs/from-code`: read it before writing a program that uses Grid. The
  tool server speaks JSON-RPC, one message a line, on standard input and output. No new code in
  the record, and no tool answers differently.

### 2026-11-29: the ground as one surface from spot levels, breaklines and pads (LVL-30)

- `grid_set_site` takes `breaklines` (each `"x,y level x,y level ..."`) and `pads` (each
  `"level x,y x,y x,y ..."`), each replacing its list (`[]` for none), and `remove` takes
  `breaklines` and `pads`. The plan file keeps them in `site.breaklines` (`{ points: [[x, y,
  level], ...] }`) and `site.pads` (`{ points: [[x, y], ...], level }`). Lines that cross, a pad
  with no area and a `fall` beside them are refused by name; a spot level stated inside a pad is
  not met, and the receipt says how far off it the pad is.
- The section and facade answers say the ground runs "through the levels the site states (its
  spot levels, breaklines and pads)", where they said "the spot levels the site states".
- `sceneGround` gives `facets`, the ground's pieces cut to the surface's planar pieces, each with
  its own tilt, when the ground passes through spot levels, breaklines or pads; the GLB's ground is
  written from them. A new limit, `groundSplitsMost`, caps the points the triangles add. No new
  code in the record.

### 2026-11-29: a roof over part of a floor (LVL-31)

- `floors[].roof` takes an optional `over`: `"open"` (the part of the floor with no floor of a
  higher level over it), `{ "rooms": [ids] }` (those rooms of the floor and their walls) or
  `{ "outline": [[x, y], ...] }` (that outline), exactly one of `rooms` and `outline`. Unstated,
  the roof stands over the whole floor, as before. The roof's eaves then run round that part's
  rectangle, so its pitch, ridge and run are the part's; only walls whose ends lie in that
  rectangle and whose middle lies in what it covers, and rooms the greater part of whose floor
  does, are cut to it. A wall with no height takes the roof's top only inside the rectangle (under
  `open`, none does: each takes its floor's height).
- `grid_set` takes `roofOver` for one floor: `open`, `rooms <id> ...`, `outline x,y x,y x,y` or
  `whole` (takes `over` off). Changing the roof's words keeps its `over`.
- The envelope's roof (`planEnvelope`) lays the stated roof over what it covers; the rest with
  nothing above is one more level facet at the floor's clear height, also in `flat` (`pieces`,
  `bottom`). `floorRoofShape` gives `cover` (null over the whole floor), and `roofOverRoom` says
  whether a room is under the roof. `roomHeadroom` of a room outside it has `underRoof: false`.
- Rooms text has no words for `over` yet: `grid describe --as rooms` gives a floor whose roof states it as a `raw floor` line, which keeps it, and writes no roof line for it.
- New code `floor/roof-over-misplaced` (`worth-a-look`): a room `over` names that is not a room of
  the floor (it is left out of what the roof covers), or a roof that covers none of its floor (it
  is not laid).

### 2026-11-29: a change re-checks only what it touched (MSG-38)

- Every tool that changes the plan answers as before, text and data, in less time on a large
  plan: the validation, the area figures and each floor's check are kept by the plan's content,
  a floor's only when it read that floor alone (a stair, a flat or a wall through floors makes
  it read another, and it is checked again). No new code in the record.

### 2026-11-29: a language Grid lacks is answered in English, and says so (MSG-39)

- A `language` that is no language tag is no longer refused (and `grid_view` and `grid_describe`
  no longer answer that something went wrong inside Grid): the call is made in English, and its
  last line quotes the word and asks for a tag (`tool.answer.noSuchLanguage`). A write made with
  one records no language on the plan. `grid_set_plan` and `grid_words`, which write the language
  into the plan, still refuse it, now both quoting the word.
- A tag Grid ships no words for closes an answer with one line that names it, never two:
  the hint about `grid_words`, else, from a tool whose own sentences are not in the message
  files, `tool.answer.lacked`. Spanish is as before.
- On an answer that is rooms text (`grid_describe as=rooms`) that closing line is a `#` comment,
  and on a CSV table (`format=csv`) a row of one quoted cell, so the answer still reads back.
- `grid check`, `describe`, `draw` and `sheet`: `--lang` with a word that is no tag runs in
  English; for it, and for words said in English for want of the language's own, one line goes to
  standard error. Standard output is as before.
- No new code in the record.

### 2026-11-29: every refusal as a record a program reads (MSG-40)

- Every tool result marked `isError` carries `structuredContent.error`: `{ code, message, line,
  ids, fix, retryable }`. `code` is always there: a refusal's own (`rooms/syntax`,
  `drawing/not-read`) is kept, and one that had none gets the code of its kind (`call/arguments`,
  `call/not-in-plan`, `call/plan-not-read`, `call/revision`, `call/busy`, `edit/refused` and the
  others in "Refusals" of the contract). `message` is the text block word for word; `line` the
  rooms text line from 1, or null; `ids` the parts the message names; `fix` what to do;
  `retryable` true only for a plan another change held. A `grid` command run with `--json`
  prints `{ "error": ... }` on standard output on a refusal, beside its `grid: ` line on standard
  error and its exit code. No refusal's wording changed. No new code in the record.

### 2026-11-29: elevations and sections at a stated scale, with a planner's title and a scale bar (VEW-92)

- `grid_view kind=facade` and `kind=section` take `paper_scale` (`1:50`, `1:100` or `1:200`):
  laid out at the sheet's pixels for that scale, so every drawing at one `paper_scale` has the
  same `pxPerMetre`; the picture carries its title and a scale bar under it, and the text a line
  "Drawn at 1:100: 1 m = … px … Title: …". Not with `width` or `aspect`; a drawing too large at
  that scale is refused with the scales that fit.
- The facade answer has a "Title: …" line: the way the side faces by the stated north, "(front)"
  where the plan's front faces it, or the side of the drawing when no north is stated.
- A facade or section left to its own shape is framed at most `drawingReadableSide` (1600 px)
  tall, a new limit in the tolerance table.
- No new code in the record.

### 2026-11-29: a presentation look for exterior 3D pictures (VEW-93)

- `grid_view kind=3d` takes `look: "presentation"`: the same camera and framing, with walls in their
  wall type's material tone, a tinted roof, a sky, a lawn on the plot, no ground grid, a soft shadow
  on the ground from the still's light (or `sun`), and each roofed outdoor space on posts (its own
  edges, and the stretch of a house wall it shares, drawn as posts no farther apart than
  `porchPostSpacing`). With no `tilt`, `tilt_by`, `camera` or `view` it looks `presentationTilt`
  (15°) down. The answer adds one line saying what the look drew and how many edges stand on posts.
  `look` with another value on `kind=3d`, and `presentation` on another kind, are refused by name.
  The plan is not changed.
- New tolerance-table entries: `porchPostSize`, `porchPostSpacing`, `shadowSpread`,
  `presentationTilt`. No new code in the record.

### 2026-11-29: the outer dimension chain from one line, rooms set back in a second chain (VEW-94)

- The outside dimensions of a side with a jog: the `opening` and `wall` chains (ids
  `opening-<side>-<n>`, `wall-<side>-<n>`) hold only the walls on the side's outermost line; the
  walls and openings of rooms set back from it are a second `wall` chain with ids
  `wall-<side>-jog-<n>`, drawn between the first and the overall size and adding up to it, and
  left out when it says no more than the first. A mark inside the faces of a thick wall meeting
  the facade is dropped. Shown in `grid draw`, `grid_view`, the sheet and the DXF's dimensions.
- No new code in the record.

### 2026-11-29: more kinds of site thing, measured, named and checked for where they stand (WRT-90)

- Plan file: C13's `site.things[].kind` takes `parking`, `bike-store`, `lawn`, `courtyard`,
  `planting`, `deck`, `steps`, `pergola`, `pond` (areas, three or more `points`), `road`, `street`
  (a middle line and `width`, as a path), `hedge`, `kerb`, `edging`, `retaining-wall` (lines, two
  or more `points`, a `width` optional), `light`, `assembly-point` (a point, `at`) and `other`
  (`at`, or two or more `points`). A kind Grid does not know is read as `other`, its word as its
  `label`. One optional field, `bays` (a whole number), on `parking` only.
- Rooms text: `site <kind> ...` for every kind, `bays <n>` on a parking line; the words `garden`,
  `grass` (lawn), `patio`, `drive`, `driveway` (paving), `bed`, `planting-bed` (planting),
  `car-park`, `carpark` (parking), `bike-shed` (bike-store), `jetty`, `boardwalk` (deck), `lamp`,
  `lighting-point` (light), `curb` (kerb), `retaining` (retaining-wall) and `muster-point`
  (assembly-point), the word kept as the label; `fence`, `hedge`, `garden` and `lawn` lines with no
  `site`. An unknown word with points or `at` after `site` is kept as `other`, with the warning
  `rooms/site-thing-other`; a car park's bays that are not a whole number are refused under
  `rooms/site`.
- `grid_measure what=site`: the things line no longer says "drawn only and never measured"; new
  lines for the external works by group (fences and gates, hedges, kerbs and edging, retaining
  walls in metres; paving and paths, roads, streets and parking, lawn and planting, pools and
  ponds, bike stores and pergolas in square metres), the parking bays stated, the soft remainder
  of the plot, and where things stand; data `things[]` gains `length`, `area` and `bays`, and new
  `estimate`, `bays`, `softRemainder` and `placing`.
- `grid_fields`, `grid_find` and `grid_count` ask of the site's things as parts of kind `site`,
  with the fields `site kind`, `label`, `length`, `area` and `bays`; `grid_measure what=between`
  takes a site thing's id for `from` or `to` (`kind: "site"` in its answer); `grid_view`'s `crop`
  frames one by its id ("site thing").
- `grid_change_site` takes `bays`, and its answer's things line no longer says "drawn only".
- New codes, worth a look: `plan/site-thing-under-building`, `plan/site-thing-past-boundary` and
  `plan/site-canopy-over-building`, from two new tolerances, `siteThingUnder` (0.05 m²) and
  `siteThingPast` (0.1 m). A road or a street is never said to reach past the boundary.
- Changed wording: `plan/site-things-drawn-only` says the things are measured as drawn and checked
  only for where they stand.

### 2026-11-29: room edits carry a curved wall that lies on one side of the change (WRT-91)

- `grid_stretch` carries a curved wall whose two ends are both beyond the line: its ends and its
  centre move by the distance, its sweep and the openings along it stay, and the answer says
  "Curved wall … moved whole". One with an end each side of the line is still refused with the
  curved-wall words.
- `grid_move_room_side` carries a curved wall in the side or with both ends on it (a bay between
  two pieces of a front, an apse on a nave's end wall), said the same way. A side that is only a
  curve, or a curve with one end on the side, is still refused. A bay in line with a straight
  side is part of that side when the side is named by its compass word, and the sides listed in
  a refusal name a curve by the way its chord faces.
- `grid_split_room` splits a rectangle with a curve in one side when the new wall stays clear of
  the curve; the curve goes to the part it lies in. A new wall on or across it is refused with
  the curved-wall words. No new code in the record.

### 2026-11-29: turned wings written square in their own frame, units round a circle, and clean walls between angled rooms (WRT-92)

- Rooms text: `place <unit> as <label> <where> ... turn <deg> [clockwise] [about x,y]` turns the
  unit once placed (degrees counter-clockwise; about the point written, else the point `at`
  names, else the south-west corner of the box round its rooms as placed); `turn` on a `repeat
  <unit> <n> <direction> ...` line turns the row as one. The unit's own door, window, opening and
  wall lines and its open sides name its sides in the unit's frame and are turned with it; lines
  outside it name the turned rooms' sides by the way they face (`se`, `nw`, ...). The answer's
  assumptions say each turn, its point and the way the unit's south side faces now.
- Rooms text: `repeat <unit> <n> along arc radius <r> as <first label> [about x,y] [from <deg>]
  [every <deg> [clockwise]] [gap <t>] [mirror ...] [settings] [first ...] [last ...]`: the middle of
  each unit's south side on the circle (about 0,0 unless written), that side facing the centre;
  the first at `from` (east 0, counter-clockwise; 90 unless written), each next `every` degrees on,
  else as far as half of each unit's width and the gap (twice the outside wall unless written)
  take as a chord. Refused under `rooms/size` when two units side by side are wider than the
  circle or the units would go more than once round it, and under `rooms/syntax` for a line it
  cannot read (`at`, `of`, `align`, `shift` or `turn` on it, a radius of 0, `every 0`).
- Walls worked out from rooms text: between faces not square to the drawing, or a little out of
  parallel, a gap within `roomsFaceSkew` (0.02 m) of a thickness the text states is a wall of
  that thickness, a wall line's first; such a pair no longer warns `rooms/wall-from-gap`.
- No new code in the record.

### 2026-11-28: walls and slabs with earth against them, and the dig, in the take-off (ARE-77)

- `grid_takeoff`: new `earth` in its data on a plan with anything in the earth (`retaining` by
  `retained` height with `area`, `length`, `count` and `floors`; `buried` with `area` and
  `cover`; `bearing`; `dig` with `depth` and `volume`; `excavation` in m³; `state: assumed`), its
  lines under "In the earth" and its rows in the CSV (`retaining wall`, `buried slab`,
  `ground-bearing slab`, `excavation`), and its rule. Each envelope line's `slab` adds `onGround`,
  a floor may add `buried`, and a roof the ground covers is null and out of `envelope.roof`. A room
  on a retaining wall adds `earthFace`, out of its `wallFace`.
- `for=estimate`: new lines `retaining_wall:<height>`, `retaining_face`, `buried_slab` and
  `excavation` (unit `m3`, a new rate unit); `external_finish`, `wall:<kind>` and
  `wall_finish:<use>` leave out what is against the earth; `slab` takes every ground-bearing slab
  ("Ground-bearing slabs (…)" when one is off the lowest level) and `upper_floor` its share less.
- New tolerance `buriedSlabAboveGround` (0.3 m) in the tolerances table. No new code in the record.

### 2026-11-28: a route between rooms on different floors (ARE-78)

- `grid_measure what=route` with `room` and `to` on different floors answers instead of refusing
  ("Both rooms of a route must be on the same floor"). It reads the stairs the way out reads (a
  stair the plan states, stair rooms one over the other) and, only when no stair joins them, lift
  rooms one over the other: such a step has `type` `lift` and `width` null, walked middle to
  middle. The answer gains `otherWays` (the ways by the other stairs or lifts off the starting
  floor, shortest first: `via`, `type`, `rooms`, `length`), and the text a line "Other ways between
  the floors: …" and, by a lift, a line saying so. `through` is null on a way up or down, as for
  the way out. A route on one floor and a route to `outside` are unchanged. No new code in the
  record.

### 2026-11-28: the measures of the work, and the area figures a country quotes (ARE-79)

- `grid_measure` takes `what=work`, with no other argument. Its `answer` says `measures: "geometry"` and `ruleApplied: false`; on a plan with phases it holds `newRooms`, `newWalls`, `footprint` (`before`, `after`, `added`), `depths` (each `faces`, `direction`, `depth`, `across`), `area` (`grossExternal`, `grossInternal` and `net`, each `existing`, `proposed`, `change`), `heights` (`wallsLowest`, `wallsHighest`, `walls`, `highest`, `underRoof`), `volume` and `rooms` (each `room`, `name`, `floor`, `area`, `volume`, `underRoof`), `plot` (`area`, `before`, `after`, or null with no boundary) and `edges` (each `edge`, `name`, `faces`, `added`, `before`, `after`); with no phases, `phased: false` and a line on how to mark them. No line says whether the work needs permission.
- `grid_areas` answers with `local` for a plan built in Spain (`country: "ES"`, `useful`, `built`, `builtShared`, and `flats`, each `id`, `name`, `useful`, `built`, `builtShared`) or the US (`country: "US"`, `aboveGround`, `floors`, `conditioned`), with its lines before the net line; elsewhere `local` is absent. No new code in the record.

### 2026-11-28: columns in openings and partitions, and columns in every clearance measure (ARE-80)

- Two new codes in the record, both warnings: `plan/column-in-opening` (the column, the opening
  in `hits`, and how far it reaches into the opening's hole) and `plan/column-in-partition` (the
  column, the wall in `hits`, how far the partition reaches into it). A column in an item is still
  `plan/column-in-item`; a column in any other wall, or a partition that stops at or in one, is
  not named.
- `grid_measure what=access` and `what=use`, a wide route, the activity zones and the firm's
  standards measure clear of the columns on the floor: corridor narrowest points, turning space,
  doorway clear widths, ways through a room and the floor beside a fixture can be smaller on a
  plan with a column in a room's free floor. A line naming what a way passes, or what stands in
  front of a doorway, names a column by its id or label.

### 2026-11-28: a route from any point, and from a room's or a floor's farthest point (ARE-81)

- `grid_measure what=route` takes `x` and `y` with no `room`: the room the point stands in is
  found, on `floor` (new, for route only) when rooms on more than one floor are under it; a point
  on no room's floor, or on several floors with no `floor`, is refused. `floor` with a `room` is
  refused.
- `start` takes `farthest point`: the point of the room's outline whose walk by its nearest way is
  the longest (`startPoint.at` is `farthest point`). With no room, every room of `floor` (or of the
  only floor) is measured. The answer adds `farthest` (`[{ room, point: {x, y}, length }]`, longest
  first), and for a floor `floor` and `unreached`; the text starts "The farthest point of ...".
  `farthest corner` answers as before. No new code in the record.

### 2026-11-28: each floor's depth below the ground, formation level, retained height and dig (ARE-82)

- `grid_measure`: new `what=ground`, taking no other argument. Its `answer.floors` lists each
  floor below the ground with `level`, `ground` and `depth` (each `low` and `high`, the lowest
  and the highest ground under its outer walls), `below` (`wholly` or `partly`), `formation`
  (`level` and `depth`, or null with no slab on the ground), `retained` by compass `side` with
  `height`, `area` and `walls`, `area` (its gross external area) and `dig` (`area`, `depth`,
  `volume`, or null); `excavation` in m³, `state: assumed`, the plan's `north` and `yAxis`, and
  its rule. A plan with no floor below the ground answers one line and `floors: []`.
- `grid_describe`: a floor below the ground adds "Its floor is 3.2 m below the ground." to its
  line for a person (a range on a slope) and `below-ground 3.2` (or `0-2.1`) after its level for
  an agent. No new code in the record.

### 2026-11-28: finishes, types and glazing in the 3D files as materials (CMD-55)

- `grid_export format=glb|obj`: materials past the kinds, `walltype_<id>`, `doortype_<id>`,
  `windowtype_<id>` and `finish_<name>` (named as nodes are), and a new kind `ceiling`; a GLB's own
  materials carry `extras.gridMaterial` (`wallType`, `doorType`, `windowType`, `finish`) with
  `gridType`, `gridTypeName`, `gridStated` or `gridFinish`. New parts `lining_<room>` (a room's
  finished wall faces in one finish) and `ceiling_<room>` (every room), in a GLB under the new
  groups `linings_<floor>` and `ceilings_<floor>` with `gridKind` `lining` and `ceiling`, `gridRooms`
  and `gridFinish`. A room floor's material is its floor finish's, a typed wall's its type's, a
  glazed wall's and a glazed door's leaves' glass. `grid.mtl` lists every kind, then every one of
  the plan's own.
- IFC: `Pset_SpaceCommon` gains `FloorCovering`, `WallCovering`, `CeilingCovering`, `SkirtingBoard`;
  a new set `Grid_Finishes` per space that names a finish; ceiling coverings associated with their
  finish as an `IfcMaterial`; glass style on glazed walls and glazed door leaves.
- No new code in the record.

### 2026-11-28: the site and the massing in the DXF and the IFC (CMD-56)

- `grid_export` and `grid export`: a floor that states an outline and has no walls counts as something the file holds, so a plan of massing is no longer refused as empty. `leftOutParts` may hold parts of the new kind `site` (a fence, gate, path, paving, tree or pool, by its id) for an IFC, an OBJ or a GLB of one floor that holds the floor the site is drawn on; the answer's line says them apart from parts that cannot be drawn ("This format holds no site things: …"). The file's note says so too, and the IFC's `Grid_LeftOut` has `SiteThings` and `SiteThingIds`.
- The DXF: new categories `site-boundary`, `setbacks`, `paving`, `paths`, `fences`, `pools`, `trees` and `massing` (`GRID-SITE-BOUNDARY`, `GRID-SITE-SETBACKS`, `GRID-SITE-PAVING`, `GRID-SITE-PATHS`, `GRID-SITE-FENCES`, `GRID-SITE-POOLS`, `GRID-SITE-TREES`, `GRID-MASSING`), which `dxf-layers.json` may rename. The site is drawn once, on the first floor of the file it is drawn on. A massing outline is an `LWPOLYLINE` with its elevation (38) and thickness (39).
- The IFC: `IfcSite.Representation` is the boundary as a `FootPrint` `GeometricCurveSet` when the plot has a sound boundary; each massing floor is an `IfcBuildingElementProxy` (`ObjectType` `Massing`, `Tag` the floor's id) with `GrossFootprintArea`, `Height` and `GrossVolume`. A plan with no boundary and no massing writes the file it did.
- No new code in the record.

### 2026-11-28: markers keep the brief, and the brief's changes are said (CMD-57)

- `grid_mark_start` keeps the brief beside the plan with the marker (`brief` in `plan.markers.json`, the brief's JSON text, or null for none) and says so; data gains `brief` (true when the marker keeps one). `grid mark` does the same.
- `grid_diff`: after the issues, `Brief, since then (<n> changed, <m> weakened or removed):` and one line per wish (`<where> weakened, it asks for less: <field> <before> → <after>; …`, `<was> removed: …`, `<where> added: …`, `… tightened: …`, `… changed: …`), or `Brief: the same wishes as then.`, or `Brief: not compared, <why>.` when the earlier version is not a marker or the marker was set before markers kept the brief. Data gains `brief`: `compared`, `why`, `changes` (`kind` `added`, `removed`, `weakened`, `tightened` or `changed`, `where`, `was`, `before`, `after`, `fields` of `field`, `before`, `after`, and `text`); null for `since: phase`.
- `grid_write_brief`: a write over a brief kept (`replace: true`, `add`, `remove` or `update`) adds `It replaced the brief kept before (<n> changed, <m> weakened or removed):` with the same lines, or `The brief kept before held the same wishes.`. Data gains `replaced`: `changes` as above and `previous`, the brief replaced in the form `brief` takes; null when no brief was replaced. No new code in the record.

### 2026-11-28: counters and joinery, straight or curved, with stools, standing in a serving pass (CNT-62)

- The plan file: three new kinds, all fixtures: `counter`, `bench` and `joinery` (drawn with its label); `bar` and `bar counter` are read as `counter`, `banquette` as `bench`. Built-in entries `counter`, `bar-counter`, `bench` and `joinery`.
- An item MAY state `curve`, `{ radius, centre }`: the radius of its middle line in metres, its centre `behind` it (unstated) or in `front`. Its `size[0]` is then its length along that line and `at` the middle of it. Its footprint, symbol, 3D blocks and DXF block follow the curve; the checks measure it by convex pieces. `stools`, a whole number: stools drawn along its front, each `stoolSize` (0.4 m) across, raised in 3D and counted as seats by `grid_measure what=seats` (`from: "stools"`); a `bench` is now one seat per seat width. `pass`, an opening id: the opening it stands in as a serving pass is no way through for the routes and is never `blocked`, and the item gives no `item/blocks-doorway`, `item/blocks-window`, `item/outside-rooms` or `item/leaves-room` for it. All optional and never defaulted (C6, no new convention).
- `grid_add_item` takes `curve` (a radius), `curve_centre` (`behind` or `front`), `stools` and `pass`; it refuses a curve the item cannot be bent to and a pass the plan has no opening for, naming the nearest. Rooms text does not write them yet.
- Two new codes: `item/bad-curve` (an error: a radius no more than half the item's depth, or a length past a whole turn; the item is left out) and `item/pass-astray` (a warning: the item names an opening as its pass whose hole it does not reach into, or one the plan does not have; the opening is read as before). `item/pass-astray` is one of the codes `grid_add_item` answers `fits: false` for.

### 2026-11-28: room floors in 3D are open over voids, stairs, lift shafts and ramps (LVL-27)

- `grid_export` GLB and OBJ files write no floor node for a void, and a floor node over a stair,
  a stair room, a lift shaft or a ramp is laid round the opening. A plan with no opening in any
  slab is written as before. No new code in the record.

### 2026-11-28: `void` on a room line in rooms text (LVL-28)

- `grid_write_rooms` takes `void` on a room line and writes the room with `void: true`; its rooms
  argument and `grid://guide/rooms` have a "voids" topic. The answer says once that a void and the
  room placed beside it are open to each other, and its rooms list the void with `apart: 'void'`.
  The refusals are `rooms/syntax`. No new code in the record.

### 2026-11-28: roof overhangs, canopies and brise-soleil (LVL-29)

- `floors[].roof` takes two optional fields: `overhang` (metres, or `{ north, east, south, west }`,
  each 0 or more) and `parts` (each `{ id, kind: "canopy" | "brise-soleil", side, depth, height,
  width?, at?, blades? }`). Rooms text writes them with `overhang` on the roof line and the
  `canopy` and `brise-soleil` lines under it; the read-back writes them back the same way.
- `grid_set`: `roof` words take `overhang`; a new argument, `roofPart`, takes a canopy or
  brise-soleil line's words for one floor and adds the part to its roof, or replaces the part with
  that id. Changing the roof's words with one floor named keeps its parts, as it keeps its roof
  lights and dormers.
- The envelope's roof (`planEnvelope`): `pieces`, `area`, `facets` and `slopeArea` include the
  overhang, and `overhangArea` says what it adds; each part is one more facet, marked `part`, at its
  own height, and `parts` counts them. `floorAbove` gives the roof's edge past the walls among its
  dashed lines.
- New code `floor/roof-part-misplaced` (`worth-a-look`): a canopy or brise-soleil whose width, round
  its `at`, takes in no outside wall on the side it names; it is left out.

### 2026-11-28: a note, warning, refusal or diff line alike on many parts or floors said once (MSG-36)

- `grid_check` and `grid check`: at least three lines of one code, kind, kind of thing, cause,
  figures and firm standard whose words and fixes match once the numbers in quoted ids are set
  aside are one line. Its `message` ends "(the same on N floors: ...)" or "(the same for N
  openings: ...)" (with "on M floors" when the parts are on several); `each` holds every part,
  `also` every other id, `held` and `fixes` every entry; `count` and `problems` count it once. A
  line that differs in a figure, and a line about the plan as a whole, stand alone. New limits
  `alikeLines` (3) and `alikeRunsShown` (12) in the tolerance table.
- A refusal of rooms text (`grid write`, `grid_write_rooms`, building edits) and the warnings of a
  write say alike problems once: the first, then "(the same for N more: 'door-102' to
  'door-104')".
- `grid_diff` and `grid diff`: the words say alike issues, change lines and openings that moved
  or stayed once; the data's `changes`, `issues`, `stayed` and `movedWith` keep every line. The
  verdict's renamed ids add the one pattern most share, "40 of them by one pattern, "l01" now
  "l02"" (or "... "f1-" added", "... taken out").
- No new code in the record.

### 2026-11-28: write and edit answers in the plan's display units (MSG-37)

- `grid_write_rooms` and `grid write`: the room sizes and areas, the total, each wall's thickness
  and length and the openings' figures are in the plan's `display`; in feet and inches a wall's
  thickness is in inches to the eighth, and square feet keep square metres beside them. The
  compiler's guesses, warnings and refusals stay in metres.
- `grid_change_opening` (width, height, sill, removed), `grid_change_wall` (thickness, each face's
  move) and `grid_move_room_side` (how far the side moved) say their figures in the plan's
  display, and the before and after line of every edit answer (`net … → …`, walls out and new,
  walls another height or thickness, a move) is in it too. `grid_compare` and `grid_diff` are as
  they were.
- In the library, `showThickness` and `plainMetres` in `types/units.ts`; `comparePlans` takes an
  optional `display`.
- No new code in the record.

### 2026-11-28: access measurements drawn, printed and found first (SHT-27)

- No new code in the record. `grid_view kind=plan` takes `access` in `marks` (the SVG's
  `data-part="access-route"`, `access-turning`, `access-door` and `access-step`, each with
  `data-short`), and its text says how many ways are drawn and how many numbers are short of the
  person's figures. `grid_sheet` takes `layout=access` (`<name>-access.pdf`; `sheet` words are
  refused for it, as for check). `grid_measure`'s description now opens with wheelchair, step-free
  and accessible access and `what=access`, so it is the call for those questions rather than
  `route`, `use` and `fit` pieced together. New keys: `drawing.access.*` and `sheet.access.*`
  (title, head, figures, doors, rooms, ways, steps and the eight `sheet.access.notLooked.<n>`,
  the same words as `what=access`'s list).

### 2026-11-28: level marks at the building, on a datum line, staggered (VEW-84)

- `planSection` gives `building` (`{from, to}` across the section, or null), each level's `from`
  and `to` (where its floor is cut) and each roof's `from`, `to` and `parapet` (the top of a parapet
  cut on it). `planFacade` gives `marks`: `{kind, floor, level, u0, u1}` with `kind` `ground`,
  `floor`, `eaves`, `ridge`, `roof` or `parapet`, lowest first; `levels` is unchanged.
- In the pictures, every level mark is a group with `data-level` and a `level-datum` path; the
  words' backing is `level-backing` (was `section-level-backing`), stepped words have a
  `level-leader`. A section adds `section-parapet-level`; an elevation's floor marks stay
  `facade-level` (their words are no longer a `facade-level-name` group) and add
  `facade-ground-level`, `facade-eaves-level`, `facade-ridge-level`, `facade-roof-level` and
  `facade-parapet-level`. No new code in the record.

### 2026-11-28: a site plan view, and the site under any floor (VEW-85)

- `grid_view` takes `kind=site`: the site plan, framed to the plot and every building. Its text
  lists each building drawn with its storeys, height and area seen from above, any building not
  drawn and why, the plot's area, the labelled things, the set-back lines and the street edges;
  its data has `site` (`buildings`, `plotArea`, `setbacks`, `streets`, `labels`, `north`,
  `scaleBar`) and `ids`, the buildings drawn. It takes `look` only, and refuses a plan with no plot,
  no site thing and no floor whose walls close an outline. `kind=plan` takes `with_site: true` to
  draw the site faint under the floor, framed with it. The plan holds no street names, so none is
  written. No new code in the record.

### 2026-11-28: sloping and stepped ground drawn as its true profile in sections and elevations (VEW-86)

- The plan file: `site.spotLevels`, a list of `{ at: [x, y], level }` in the ground floor's datum (C7 widened, no new convention number). Two levels at one point are refused, and so is a `fall` beside spot levels.
- `grid_set_site` gains `spot_levels` (each `"x,y level"`; a level at a point already stated replaces it); `remove` takes `spotLevels`. Its answer says the ground's range under the building and that the sections and elevations draw its profile.
- The section's data (`grid_view kind=section`) gives `ground.profile`, `[x, level]` points along the line, in place of `ground.fall`, and its levels line says the ground at the line's two ends, its lowest and its highest, through the spot levels. The facade's data gives `ground.profile`, `[u, level]` points across the face, and its text says the same along the face. `opening_below_ground` and the way-out checks read the ground through the spot levels at each opening and door. No new code in the record.

### 2026-11-28: a picture's format, size and shape in grid_view (VEW-87)

- `grid_view` takes `format` (`png`, the default, or `svg`: the viewer's SVG with each part's
  `data-id`, as an embedded `image/svg+xml` resource and no picture; not for 3d or eye), `width`
  (200 to 4096 px, laid out again) or `scale` (1 to 4, the same picture with more pixels; boxes,
  `pxPerMetre` and `pixelToMetres` follow it), and `aspect` (`1:1`, `4:5`, `16:9`, `3:2`, the
  whole file's shape; a 3d camera is framed for it and its record's `aspectRatio` is it). No
  side may pass 4096 px. `floor=all` takes none of them. New limits `pictureLongestSide`,
  `pictureNarrowest` and `pictureScaleMost` in the tolerances table. No new code in the record.

### 2026-11-28: street names on the site plan (VEW-88)

- `grid_set_site` takes `street_names`, each `"<edge> <name>"` with the edge a number or a side of
  the drawing (`"1 Harbour Road"`, `"south Quay Street"`); an edge named that is not on a street is
  put on one, `[]` takes the names out, and an empty name or one over 120 characters is refused
  with nothing written. A name stays while its edge is on a street and is dropped with it (said
  in what was not kept). The plan file holds them in `site.streetNames` (`edge`, `name`).
- `grid_view kind=site` writes each name along its street edge; its text lists each street edge
  with its name or "no name", and `site.streets` in its data gives each one's `name` (null when
  none). `grid_measure what=site` names the street after the edge, and `grid_describe as=rooms`
  writes `street edge 1 "Harbour Road"`. No new code in the record.

### 2026-11-28: dimension chains on sections (VEW-89)

- `grid_view kind=section` draws the chains and says each in a line of its text (its figures in
  order, their sum and what each point is at); its data adds `section.dimensions` (each chain's
  `kind`: `detail`, `levels`, `overall`, `walls` or `length`; its `axis`; its `figures`, each with
  `value`, `from`, `to` and `ends`, each end's `kind` and `id`) and `section.openings` (each door
  and window the line cuts, with its `sill` and `head` levels). It takes `dimensions` (false
  leaves the chains off, from the picture and the answer). A sheet's section pages draw them too.
  No new code in the record.

### 2026-11-28: columns in sections and elevations (VEW-90)

- `grid_view kind=section` lists cut columns in `section.cut` with `kind: "column"` and counts
  them in its text ("It cuts 4 walls, 2 columns and 1 room"); `kind=facade` adds
  `facade.columns`, the ids of the columns seen. In the core, `SectionPart` and `SectionFace` take
  the kind `column`, `FacadeFace` the kind `column` with its `column` id, and `Facade` its
  `columns`. No new code in the record.

### 2026-11-28: ponds and lakes on the site, drawn and measured (VEW-91)

- `grid_change_site` takes `kind: "water"`: `points` round the shoreline at the normal water
  level and `level`, with `bank`, `bottom`, `slope`, `shelf_width` and `shelf_depth` when known;
  move, resize and remove work on it by id, and a bank below the water, a bottom above it or a
  shelf as deep as the bottom is refused with nothing written. Its answer gives `water`, each
  body's figures. The plan file holds them in `site.water` (`id`, `points`, `level`, `bank`,
  `bottom`, `slope`, `shelf`, `label`); `grid_set_site remove` takes `water` out.
- `grid_measure what=site` lists each pond or lake: its area at its water level, its shoreline,
  the shelf band, the area inside the top of its bank, the volume from its bottom to its water and
  from its water to the top of its bank; `levels` ("low high") adds the volume between two levels.
  The data's `water` holds the same.
- `grid_view kind=site` draws its water, the shelf's edge and the top of its bank dashed, its name
  and water level; a section through it draws its water down to its bed, and the 3D views and the
  GLB its water. Rooms text does not write it. No new code in the record.

### 2026-11-28: a plan read back as the rooms text it was written from (WRT-87)

- `grid write`, `grid_write_rooms` and `grid_write_building` read `language <tag>` at the end of a
  `display` line (a line of only `display language <tag>` too). `grid write` sets the plan's
  `display.language` from it, over the language the call records; a building's text drops it, as
  the language is the whole plan's. A tag that is no language is left on the line and refused as
  before.
- The plan's `written` record gains `text`: the rooms text Grid last wrote the plan from, as
  given. Optional; a plan with none reads back as before.
- `grid describe --as rooms` and `grid_describe as=rooms` give `written.text` back when, written
  again, it gives the plan the file holds: the `based on` line set (or added after the `plan`
  line) to the plan's revision, the `plan` line to the plan's name when it changed, the display
  line's `language` to the plan's, and the comment lines an earlier read-back put above it taken
  out. Parts of `items`, `stairs`, `columns`, `grids`, `bays`, `ramps`, `annotations`, `sketch`
  and `buildings` the text has no line for are added at its end as their lines. Otherwise the
  plan is worked out as before, now with `language <tag>` on its display line (`display language
  es` when the display states nothing else).
- A read-back may open (after the label) with `# Not in this text, and kept by grid write only when the
  text is written over this plan file: <keys>.`, naming the plan file's keys the text does not
  write (`types`, `referenceImage`, `views`, `walls facts`, `openings facts`, `floors facts`,
  `display words` and the like). No new code in the record.

### 2026-11-28: a bay window in one rooms text line (WRT-88)

- `grid write` and `grid_write_rooms` read `bay in <room> <side>, [<m> from <end>,] <w> wide,
  <d> deep, curved | canted [<degrees>] [, windows <n> [<w> wide]]`. The width and depth measure
  to the room's inside faces. A curved bay is one curved wall (`arc`, C21) with id
  `<room>-bay-wall`; a canted bay is three straight walls, `<room>-bay-wall-1` to `-3` from the
  side's start (cheek, front, cheek). The walls are the floor's outside walls. Its windows are
  `<room>-bay-1`, `-2`, ... (a second bay on the same room `<room>-bay2-...`), on the plan's
  window sill and height: a canted bay takes `windows 3` (one per facet) or `windows 1` (the
  front); a curved bay any number, spread evenly along the curve. With no width each fills its
  facet or its share of the curve less 0.1 m (`bayWindowPier`) at each end, and every bay window
  is kept clear of the walls that meet its wall, so the check finds nothing to say about it.
- A canted bay's other straight sides that face the same way as its front make that side
  `<side>.1`, `<side>.2`, ...: a later `window ... in <room> south` line on the same side is
  answered with the sides to choose from, as for any side faced more than once.
- Refusals, under the existing codes: `rooms/unknown-room` (no such room above the line),
  `rooms/no-side` (no, or more than one, straight side faces that way; write `<side>.<n>`),
  `rooms/syntax` (a word the line does not read, no `curved` or `canted`, a window count a canted
  bay cannot take), `rooms/size` (no width or depth, a bay past the side's end or leaving a
  stretch shorter than the wall, a curved bay deeper than half its width, a canted bay with no
  front, windows that do not fit a facet or the curve) and `rooms/opening-fit` (a window the
  walls meeting its facet leave no room for). A `bay` line in a unit is refused as any line a
  unit cannot hold. The parking `bay <id> at ...` line is unchanged.
- Two new figures in the tolerance table: `bayCantAngle` (45 degrees) and `bayWindowPier`
  (0.1 m). No new code in the record.

### 2026-11-28: retaining walls, sloping wall tops and open cuttings in rooms text (WRT-89)

- Rooms text: `retaining [<room>]`, `height <h> to <h>` and `top <level> [to <level>]` on wall
  lines, `open above` on room lines; a new grammar topic, "Earth and wall tops", in
  `grid://guide/rooms` and `grid_write_rooms`. New refusals under `rooms/syntax` (a `top` on a
  floor whose level is not known, a top at or below its floor, `retaining` on an open edge or a
  railing, a room named that the wall does not stand beside, two rooms at one level).
- Plan file: two optional wall fields, `retains` (`left` or `right`, seen from start to end) and
  `heightEnd` (the height at its end, `height` at its start). `open above` writes C26's
  `outdoor: "other"` with `roofed: false`.
- `grid_takeoff` and `for=estimate`: a wall stating `retains` is a retaining wall (its earth from
  the floor of the room on its earth side, else the ground at its ends, down to the other side's
  floor), whatever the shell says; a face onto an open cutting holds no earth. A sloping top is
  read through `wallTopProfile`, so wall areas, sections, elevations, 3D and IFC follow it.
- Checks: `wall/above-storey` and the height questions of `wall/size-question` leave out walls
  that state `retains`, and such a wall sets its storey's height only when every wall on the floor
  holds earth. No new code in the record.

### 2026-11-27: void openings in areas and take-off (ARE-64)

- `grid_areas` deducts void openings before column deductions and excludes void rooms
  from the rooms measured to party walls. `grid_takeoff` returns a null ceiling height
  and an empty lowered-ceiling list for a void. Its output schema declares the optional
  `void` and `guard` fields, and its CSV carries a `guard` row per void. No new code in
  the record.

### 2026-11-27: escape openings follow the below-ground check (ARE-65)

- Escape candidates are excluded using the reported `opening/below-ground`
  findings. When the excluded openings leave a room without a candidate,
  the `room/no-escape-opening` result names the opening ids in `also` so they
  can be matched to the below-ground lines. No new code in the record.

### 2026-11-27: the brief reports each corridor at its narrowest point (ARE-66)

- The brief returns a `corridor_width` line for each measured corridor, with its room in
  `parts` and its width in `drawn`. Its verdict uses the same tolerance as
  `grid_measure what=access`. No new code in the record.

### 2026-11-27: seats, desks and covers counted from the furniture and held to the brief (ARE-67)

- `grid_measure` takes `what=seats` (with `room`, one room or zone): the seats, desks and covers
  counted from the furniture, in `answer.plan`, `answer.floors`, `answer.rooms`, `answer.zones` and
  each piece in `answer.items` (`seats`, `desks`, `covers`, `room`, `zone`, `from`: `kind`, `width`
  or `label`), with its rule.
- `grid_fields`, `grid_find` and `grid_count`: new fields `seats`, `desks` and `covers` on items,
  rooms and floors, and `item zone` on items; `kind` takes `item` for every fixture and piece of
  furniture, which was refused.
- `grid_write_brief`: a `rooms` wish takes `seats`, `desks` and `covers`, each also as
  `_at_least` and `_at_most`; `figures` takes `seats`, `desks` and `covers` (a whole number, the
  whole plan's, at least). Their lines carry `unit` `seats`, `desks` or `covers`. A room wish with
  none of them whose quote says a number of seats, covers or desks is counted against at least
  that many and its text says so. A wish's name also matches a room's `roomType`, and a plural name
  the rooms named in the singular. No new code in the record.

### 2026-11-27: lettable area, the core, efficiency, the area per person, frontage zones and the area as written (ARE-68)

- `grid_areas`: `data.lettable` (`lettable`, `core`, `grossInternal`, `efficiency`, `coreShare`,
  `floors` with each floor's `lettable`, `core`, `efficiency`, `coreShare`, `floorType`,
  `lettableByUse` and `coreRooms`, `floorTypes`, `lettableByUse`, `notLettable`, `chosen`,
  `states`, `rules`) on every answer; the text gives "Lettable area: …", each floor's line ends
  "; lettable … (…%), core … (…% of the plate)", and the net to gross line ends "It holds the core
  and the corridors; lettable to gross: …%.". New arguments `lettable_uses`, `lettable_tenures`,
  `people` (`pupils`, `covers`, `keys`, `beds`, `capacity`, `desks`: a whole number, or `count`
  and `rooms`) and `as_written` (each room's `asWritten`, to the middle of its walls). With a
  figure, or covers and desks counted from the furniture, `data.people` lists each `kind`, `count`,
  `from` (`asked`, `brief`, `counted`), `rooms` and `per` (`grossInternal`, `grossExternal`, `net`,
  `lettable`).
- `grid_compare`: each option has `lettable`, `core`, `efficiency`, `coreShare` and, with a
  figure, `people`; it takes `lettable_uses`, `lettable_tenures` and `people`, else each plan's
  brief's people.
- `grid_measure what=frontage` (with `room`, and `wall`, `depth`, `bands`): `answer.bands`, each
  `name`, `from`, `to`, `area` and `sqFt`, with the `wall`, how it was `found`, its `width` and the
  `area` in all.
- `grid_write_brief`: the brief takes `people`, a fact that no line measures.
- No new code in the record.

### 2026-11-27: the brief's totals per use, scoped figures and one-line changes (ARE-69)

- `grid_write_brief`: a room wish takes `total_area`, `total_at_least`, `total_at_most` (m², the
  rooms together, one line "… net area together asked …, drawn … m² in N rooms (…)"), `floor` (id
  or name), `fact` (`name`, `value`), `with_inner` (rooms whose every way in is through the room,
  named "with … inside it") and `diameter` (m, the widest circle it holds). The footprint takes
  `measure` (`outside`, `inside`). `door_width`, `corridor_width`, `turning_circle`, `step` and
  `ceiling_height` take `rooms`, `uses`, `fact` and `routes` (`from`, `to`); a way Grid cannot find
  is an open line "… Grid finds no way along it on one floor …", and the met line ends "for …".
  New figures `efficiency` (%, at least), `homes` and `storeys` (whole numbers; storeys exactly).
  Four or more missed sizes of one wish are one line "N of the M … each drawn …" or "… drawn a to
  b …", with "give total_area …" when the size asked is above twice the largest drawn. Every line
  has `where`, its wish's place (`rooms[2]`, `figures.door_width`, `footprint`, `open[0]`, null for
  a size in a room's name). New arguments `add` (wishes to append, or to replace a footprint, a
  figure or people), `remove` (places) and `update` (`where`, `with`, null takes a field out),
  each without `replace`, refused with `brief`; the answer begins "Changed the brief …". The list of
  figures in an unknown figure's refusal adds efficiency, homes and storeys. No new code in the
  record.

### 2026-11-27: a flat's front door onto the common landing is its way out (ARE-70)

- `grid_check`: a floor that no stair joins to a drawn ground floor, with a door or open side onto the common parts (a `separating` wall, or `beyond: "common"`), is checked from those ways: `floor/not-checked-way-out-common-parts` instead of `floor/not-checked-no-stairs`, no `floor/no-stair`, and `room/no-route-to-door-out` for a room cut off from them. The fix of `opening/door-out-above-ground` says how to mark a front door onto the landing.
- `grid_measure what=route to=outside`: when no way out is reached, the way onto the common parts is the way out: its last step goes `into` `common parts`, the answer carries `onto: "common parts"`, `exit` and `otherExits` as for any way out, a line that the way on is not followed, and the body or trolley measured to that door. With no way found from a floor above the ground, each door out of it is named with its height and wall, and how to mark it. No new code in the record.

### 2026-11-27: openings cut through walls that stay are priced as the work they are (ARE-71)

- `grid_takeoff` with `for: "change"`: for each new opening in an existing solid wall, a
  `demolish` line `demolish:cut:<kind>:<thickness>` (m², its hole less what an opening to be
  demolished in the same wall leaves open) and a `new` line `new:lintel:<kind>:<thickness>` (m,
  its width and `lintelBearing`, 0.15 m, at each end, `assumed: true`) when its head is below the
  wall's top; `make_good:reveals` now counts doorless openings too. A line of a change may now be
  `assumed: true`. New tolerance-table entry `lintelBearing`. No new code in the record.

### 2026-11-27: questions about homes missing rooms, odd sizes and misnamed uses (ARE-72)

- `grid_check` and `grid check`: after the report (and the brief's missed figures), brief or
  none, a heading "Worth a look in the homes (N): Grid's own questions, with no place needed, …"
  and at most 12 lines: "No bathroom in the home: …", "No kitchen in home \"Flat B\": …", "No way
  into …: no door, opening or open edge leads from its rooms to the outside or to a room that is
  not the home's.", "\"Bedroom 2\" in the home, used as bedroom, has 0.49 m² of net floor, under
  the 4 m² Grid asks about: is the size meant?", "… is 1.00 m across at its widest circle, under
  the 1.8 m …", "\"Bedroom 1\" in the home is named as bedroom but used as living: which is it?
  …". A home is each flat, or the whole plan when a room is used as a bedroom or living room. The
  check's record, `count` and `lines` are unchanged.
- The brief's lines (`grid_write_brief` and every change's answer): a line `missed (should,
  assumed): a bathroom|a kitchen|a way in in every home, Grid's assumption, missing from …`,
  `source: "assumed"`, `where: null`, for each usual room a home lacks and the brief says nothing
  of; a room wish of that use or name, at any level, ends it. With no brief and such a line, the
  heading is "Against the drawing, with no brief yet: the sizes in room names and the rooms Grid
  assumes every home has." A survey gets none.
- New limits `homeRoomSmallest` (4 m²), `homeRoomNarrowest` (1.8 m), `homeWetRoomSmallest`
  (0.8 m²) and `homeWetRoomNarrowest` (0.6 m) in the tolerances table. No new code in the record.

### 2026-11-27: activity zones in front of fixtures, measured per kind (ARE-73)

- `grid_measure` takes `what=activity`: each fixture's activity zone, a box on its centre line as
  deep as its front figure and as wide as its width figure. Figures: `per_kind`
  (`{"toilet": {"front": 0.7, "width": 0.8}, "basin": 0.6}`, kinds from the kinds registry), else
  `clearance` and `width` for every kind, else the item's own clearance, the first library entry of
  its kind, or `useClearSpace`; the width is the fixture's own when none is given. `room` is
  optional; `all: true` lists every zone, else only those short, with a fixture or door swing in
  them, or overlapping another. Its data: `zones` (each with `items`, `room`, `at`, `figure`
  with `from` = `person`, `item`, `library` or `grid`, `measured` `{front, left, right}`, `ways`
  by compass, `short`, `standing`, `doors`, `overlaps`), `measured`, `listed`, `northStated` and
  `leftOut`. Units side by side with one front, of kinds with `sides: false`, are one zone. The
  answer closes with one sentence on what it took off and what it left out.
- `firm-standards.json`: `fixture_clearance` takes `width` (in the standard's unit); the part is
  then measured as the activity zone, its figure the clear floor straight out over that width, and
  the record's `firm.standards[]` carries `width`. `kinds` takes any fixture kind the registry
  holds. No new code in the record.

### 2026-11-27: price the change between plan versions (ARE-74)

- `grid_takeoff` with `for=estimate` and `since` returns before, after and signed changes
  by estimate key, in text, structured data or CSV. With `rates`, `grid_compare` and
  `grid_diff` include the same `estimateChange` data. With `for=change` and two ordered
  `plans`, the take-off prices demolition, making good and new work between the drawings.
  No new code in the record.

### 2026-11-27: the building measured and drawn before the work (ARE-75)

- `grid_areas`, `grid_schedule`, `grid_describe`, `grid_find`, `grid_view` and `grid_export` take
  `state`: `before` or `after` reads the plan as it stands then, as a plan of that state alone,
  says so in the answer and adds `state` to the data. Left out, each answers as before.
- `grid_areas state=both` answers the area table of the work: `work.rooms` (each room's floor,
  id, name, use, phase, `existing`, `proposed`, `change`), `work.byUse`, `work.floors` and
  `work.net`, `work.grossInternal`, `work.grossExternal`, in text and CSV (`row,floor,id,name,use,
  phase,existing m2,proposed m2,change m2,change sq ft`); the rest of the data is the figures after
  the work.
- `grid_find state=both` finds among every part, demolished ones too; its `view` carries `state`.
- `grid_describe state=both` describes the building before and then after the work.
- `grid_view state=demolition` draws the demolition plan and `state=proposed` the proposed plan.
- `grid_export state=before` (or `after`) writes `<plan>-before.<ext>` (or `-after`) beside the
  export of the whole plan.
- No new code in the record.

### 2026-11-27: height, storeys and floor to floor per building, from its own ground (ARE-76)

- `grid_areas`: each building's `ground` and `from` are now the ground its height is measured from;
  `from` may be `under`, the ground under the building (the site's ground under the lowest of the
  buildings' ground floors, a building whose ground floor stands higher on ground as much higher;
  on a slope the lowest ground under its own walls). A building that stands otherwise states its
  `pad`. Each building's `storeys` adds `split`, its split levels, and its line reads "2 storeys
  with 2 split levels". The plan's `storeys` (also `grid_measure what=site`) counts per building
  and gives the most of any one; each storey record adds `building`, `split` (its floors on split
  levels, also listed in `floors`), `floorLevel` and `floorToFloor` (to the next storey over its
  footprint, or null). The storeys line now reads "counted by level in each building, the most of
  any one, a half level as a split level of the storey it stands in".
- `grid_set_levels`' and `grid_write_rooms`' levels: each floor's `floorToFloor` runs to the nearest
  floor over its footprint in its building (outlines sharing more than `sameFootprintShare`, 0.25
  of the smaller one), and `over` lists those floors; setting a floor-to-floor still stacks level
  on level. The building's height line may read "from the ground under it".
- New tolerance `sameFootprintShare` in the tolerances table. No new code in the record.

### 2026-11-27: accurate areas and opening details in edit answers (CMD-46)

- The `grid_write_rooms` verdict compares the plan before the write with the full result,
  including parts carried over from the file. `grid_split_room` considers patterned windows
  in `couldNotKeep`. The verdict for a single swing change includes the opening ID and the
  swing detail. No new code in the record.

### 2026-11-27: one building of a site of many, read and changed on its own (CMD-47)

- `grid_describe` takes `building` with `as=rooms`: that building's rooms text alone (its floors, rooms, walls, openings, stairs, items, bays and notes, and its building line), its `based on` line the building's own fingerprint. `building` without `as=rooms` is refused.
- New tool `grid_write_building`: `building`, then `rooms` or `roomsFile`, and `replace`. The building's floors and every part on them are replaced by what the text writes, and the other buildings' records are kept as the file has them. Text read from another version of the building is refused; text with no `based on` line over a building with rooms needs `replace=true`; a text with no floor line, one with a floor another building holds, or one with a plot, north or base line is refused, nothing written. Building lines in the text write those buildings in its place; with none, its floors are the building named, its name and pad kept, and an id the plan does not have adds it. An id another building holds is given its floor's id in front; the answer lists each and `renamed` in the data maps them, with `building` and `buildingsWritten`.
- New tool `grid_add_storey`: `building`, `like` (a floor of it; its top floor when left out), `id`, `name`. A floor on top, at the next level and stacked on the old top, with its walls, rooms, openings, patterns, items, columns, bays and flats copied with ids of the new floor (`c1-bed` becomes `c2-bed`, `bed` becomes `c2-bed`); walls and columns through the old top rise through it, a stair reaching the old top gets a flight on to it, and the old top's roof, parapet and `above` move up. `floor` in the data.
- New tool `grid_remove_building`: `id`. The building, its floors and everything on them, and the stairs and ramps between it and another building; a flat keeps its rooms in other buildings. `grid_set_building remove` still takes out the record only.
- New tool `grid_place_building`: `from`, `id`, `move` (`dx,dy`) or `at` (`x,y`, where the south-west corner of its walls' centre lines goes), `name`, `pad`. A copy of every floor and part, each id of its own (a floor id starting with the copied building's id takes the new one's, else the new id in front), moved and never turned; `moved` and `overlaps` (buildings whose walls' box it overlaps) in the data. A copy over another building's walls is refused by the drawing check.
- The tool server lists 63 tools; the four come after `grid_set_building` and before `grid_add_item`. No new code in the record.

### 2026-11-27: a command for every reading tool, and --fail-on for CI (CMD-48)

- No tool answers differently and there is no new code in the record. The command line's `grid areas`, `schedule`, `takeoff`, `measure`, `count`, `find`, `fields`, `compare` and `brief` with `--json` print the same record as the tool's `structuredContent` (`whole: true`, so never with `left_out`), for scripts written against either. A new exit code, 3, means the answer held the condition `--fail-on` named.

### 2026-11-27: a curved or angled side is reported as one side (CMD-49)

- `grid_measure what=room`: a curve is one side, `<facing> a curved side, radius <r>, <length> long` (or `a curved side all the way round, …`), split only where the wall under it changes; each side in the data has `curve` (`centre`, `radius`, `sweep` in degrees, counter-clockwise positive) or `null`, and the answer has `form` (`round`, `band`, `turned`, `four`, `curved` or `null`). The perimeter is measured along the curves. The size of a room not square to the drawing is said by its form: `round, <d> across`, `a curved band <l> long along its middle and <w> wide`, `<a> × <b>, turned <deg>° on the drawing`, `four sides going round, …`.
- `grid_describe`: the person's card says the same forms with the unit on every length; `for=agent` adds `round:<d>`, `band:<long>x<wide>`, `turned:<deg>:<W>x<D>`, `sides:<a>/<b>/<c>/<d>` or `curves:r<radius>/<length>,…` after the size (its key line says so); `length=walk` says a round room and a band by their shape at their stop, and its agent form adds the same token. No new code in the check record.

### 2026-11-27: edits name and move angled sides, and refuse a stretch that would distort (CMD-50)

- `grid_move_room_side`: `side` is a string, no longer the four compass words only: `north`, `east`, `south`, `west`, `ne`, `nw`, `se`, `sw` (`north-east` and `northeast` read the same), `<word>.<k>` for the k-th side facing that way counted from the west then the south, a wall id on the room's outline, or `facing <room>` (`the side facing <room>`, by id or name). An angled side moves along its own normal (`by` positive is out of the room; the receipt says `… m out` or `… m in`), a wall that ends on it at an angle slides along its own line (a `changed` line says so), and `to` is the inside size along the side's normal. A name the room has no side for, or one naming two sides not in one line, is refused with `Its sides: <word> (<length> m, wall "<id>"), …`. A side square to the drawing moves exactly as before.
- `grid_stretch`: `side` takes `ne`, `nw`, `se` and `sw` too. With no straight wall facing the way asked, the stretch runs along the building's own axis nearest it and `guessed` says `No wall of the plan faces <way>: … <deg>° from <way>.`; two axes as near (a building turned 45 degrees) is refused naming both. A stretch that would turn a wall crossing its line is refused, `Stretching the plan <way> would turn wall "<id>" by <deg>°, …`, where before it was written with the room out of shape. No new code in the check record.

### 2026-11-27: the tool server keeps worked-out geometry between calls (CMD-51)

- Answers are the same as before; later calls about the same plan revision are faster. A plan version is the plan file's content together with every file its reading looked at (a fit-out's base, the trace image), compared on each call; the last four versions are kept.
- `grid_check` with an unknown `floor` and `grid_measure` with `what` `room`, `use`, `frontage`, `fit` or `route` and no `room` are refused before the plan is validated or surveyed, in the same words as before.
- `grid_write_rooms` adds one line per room of 12 or more straight walls whose corners lie on one circle within 0.02 m: `Room '<id>' is drawn with <n> straight walls whose corners lie on one circle: … To draw it round, write 'circle <across> at <x>,<y>' in its room line in place of the polygon, to the inside faces; keep the polygon if its sides are meant.` New tolerances `polygonOnCircle` and `polygonOnCircleCorners`. No new code in the record.

### 2026-11-27: a short tool list, grid_help, and tool groups for grid mcp (CMD-52)

- `tools/list` gives each tool short: its title and hints, the first sentence of its description (the "Use this when…" one), and each argument's name, type, allowed values and range, a short first sentence and, for text, a list or an object, one short example; an object argument lists its fields' names and types only. Arguments many tools share (`plan`, `out`, `decimal`, `whole`, `page`, `language`, `based_on`, `who`) get a shorter line. No output schema is listed; every answer's `structuredContent` is as before.
- New tool `grid_help` (read-only, second in the list, after `grid_project`): with `tool`, that tool whole: its description, every argument with its description and examples, and `tool.input_schema` and `tool.output_schema` in the data; with no `tool`, `groups` and every tool (`tools`, each with its `group` and whether this server lists it). `listed_groups` is null when every group is listed. A tool name Grid does not have is refused with the nearest. Pass `whole: true` for a long tool, such as `grid_write_rooms`.
- `grid mcp --tools <groups>` and `grid serve --tools <groups>`: `view`, `areas`, `write` and `edit`, split at commas; `grid_project` and `grid_help` are always listed. An unknown group is refused, naming the four. `grid_help` says which group lists a tool the server does not.
- The tool server lists 67 tools. No new code in the record.

### 2026-11-27: columns, and items and columns by the room they stand in, in grid_find and grid_count (CMD-53)

- `grid_fields`, `grid_find` and `grid_count` take `column` in `kind`, and list the plan's columns
  after its items (a column the drawing's checks leave out is not listed; a column carries no
  facts). A column's fields: `column shape` (`square` or `round`), `width`, `depth`, `height` (how
  high it rises above its own floor), `turn`, `label`, `room`, `rooms` (every room it stands in on
  every floor it stands on) and `floors` (its own floor, then each it rises through). `floor`
  picks a column on every floor it stands on.
- New fields for items and columns: `room name` and `room use`, the name and use of the room
  `room` gives.
- `room` (the argument) now says it picks the items and columns standing in the room, as it did
  for items already. `grid_set_facts` is unchanged: it takes no `column`.
- No new code in the record.

### 2026-11-27: rooms text tried without writing a plan (CMD-54)

- `grid_write_rooms` takes `dry_run` (boolean): true compiles `rooms` or `roomsFile` against the
  plan as it is and answers as the write would (rooms, walls, guesses, warnings, the verdict
  against the plan now, `drawingProblems`, `toLookAt`, the brief's lines) and writes nothing: no
  plan file, no change log entry, no checkpoint. Its first line is `Dry run: tried the rooms
  text against "<plan>" and wrote nothing, ...`; `written` names the plan it was tried against.
  Text with problems, and text a write would refuse (stale, the plan changed, floors dropped), is
  refused as the write refuses it. With `layout`, `scan` or `from` it is refused by name. The
  data gains `dryRun` (true for a dry run, else false). `grid write --dry-run` does the same, and
  its `--json` gains `dryRun`. No new code in the record.

### 2026-11-27: the ground per side, a fall or a plot edge's levels, read at every wall (CNT-49)

- The plan file: `site.groundSides` (`north`, `east`, `south`, `west`), `site.fall` (`slope` in percent, `toward` one of the eight compass points of the drawing) and `site.groundEdges` (`edge`, `start`, `end`), all optional and never defaulted (C7 widened, no new convention number). Sides and compass points are the drawing's, north up it, as the facades name them.
- `grid_set_site` gains `ground_north`, `ground_east`, `ground_south`, `ground_west`, `slope` with `toward`, and `ground_edges` (`"<edge> <level> [to <level>]"`); `remove` takes `groundSides`, `fall` and `groundEdges`. Its answer says the ground's range under the building and its fall, and how far the slope taken is off a stated level when they lie on no one even slope.
- `grid_check`: on a slope `opening_below_ground` reads the ground at the opening's own wall, and `door_to_outside_above_ground` is also said for a door out of a floor on the ground that stands more than 2 m over the ground at its own place, with that height in `elevation`; that door is no way out. A floor whose level lies within the ground under its walls is a ground floor.
- `grid_facade` data: `ground.fall` (`at`, the level at u = 0, and `perMetre`) on a slope, and its text says the ground's level at the face's two ends. `grid_section` data: `ground.fall` (`at`, the level at x = 0, and `perMetre` along the line), and its levels line says the ground's level at the line's two ends. `grid_measure what=access` and the brief's step line read the step in at a door against the ground at that door. No new code in the record.

### 2026-11-27: the site's address and name, and the plan's language, units and north set in one call (CNT-50)

- The plan file: `site.address` and `site.name`, free text of one line, at most 120 characters each, optional and never defaulted (C7 widened, no new convention number). An unknown site field is still named as unknown.
- New tool `grid_set_plan`, after `grid_change_site`: the plan's `name`, `site_name`, `address`, `country`, `north` or `north_points`, `language` (a language tag), `units` (`m`, `cm`, `mm` or `ft-in`, written to `display.length`; the file's own `units` stays `m`), `area` (`m2` or `ft2`), `decimal_mark` (`point` or `comma`), `precision` (0 to 5) and `floor_names` (`"<floor id>=<name>"`), each only when given, and `remove`. A floor in the floors list is renamed in its own record; a plan that lists no floors gets its list, in the order its floors are read. Its answer carries `settings`, the plan's settings as it now holds them. The server has 64 tools.
- `grid_set_site` takes `address` and `site_name`, and `remove` takes `address` and `name`.
- `grid_describe` (longer forms): a person's line `The site: "<name>, <address>".` and an agent's line `SITE name "<name>"; address "<address>"`. No new code in the record.
- Left for later: a `language` word on rooms text's `display` line.

### 2026-11-27: finishes for many rooms in one call, per wall face and in height bands (CNT-51)

- New tool `grid_set_finishes` (the tool server now lists 66), after `grid_set_facts`: `rooms`
  (ids, or `all`: every room that is not a zone, a void or outdoor space), `uses`, `floor`,
  `except` (ids or uses; `wet` for bathroom, toilet and utility), `floor_finish`, `wall_finish`,
  `ceiling_finish`, `skirting_finish` (a name, `unset`, or on skirting `none` for no skirting),
  `faces` (wall id to finish, or `unset`), `band` (`finish`, `height`, `from`, and `wall` or
  `behind` an item; replaces the room's band in the same place), `clear_bands`, `out`. Its data's
  `rooms` lists each room changed with its finishes and its bands as measured.
- The plan file: a room's `finishes` may hold `skirting: false`, `faces` and `bands` (C24,
  reopened). `grid_takeoff` gives `bands` and `faces` with their areas, takes them off the walls
  finish in `finishes`, and gives a room with no skirting none; `grid_schedule of=finishes` lists
  each room's bands and faces, says "no skirting", and its CSV has a `bands and faces m2` column.
  `grid_fields`, `grid_find` and `grid_count` take `floor finish`, `wall finish`, `ceiling
  finish`, `skirting finish` (`none` for no skirting) and `band finishes`.
- `grid_rename_room` keeps a room's faces, bands and no skirting when it changes a surface, and
  says to use `grid_set_finishes` for many rooms, a face, a band or no skirting. No new code in the
  record.

### 2026-11-27: point assets, a fire and wayfinding set, item facts and tags in the key (CNT-52)

- The plan file: `POINT_KINDS` (`extinguisher`, `aed`, `call-point`, `first-aid`, `sensor`, `desk-point`, `spawn`, `camera`, `you-are-here`, `hose-reel`, `fire-door`, `exit`, `refuge`, `assembly-point`) are item kinds of the new group `point`, each with a built-in library entry of its own name. An item may carry `properties`, facts of the person's own (C6, C9 and C30 widened, no new convention number). The checks on where an item stands (`item/outside-rooms`, `item/into-wall`, `item/leaves-room`, `item/overlap`, `item/clearance-blocked`) never name a point. `item/unknown-kind` no longer says points come later.
- `grid_add_item` takes `facts` (by name: text, a number, or true or false) and places points; for a point its answer says "It is a point" in place of "It fits".
- `grid_fields`, `grid_find` and `grid_count` take `point` as a kind of part (and `item` now means fixtures, furniture and points) and read an item's facts.
- `grid_schedule` takes `of=items`: every item numbered in plan order with its kind, group, label, floor, room, place, size, height, turn and facts, the count of each kind, and what was left out; as text or CSV.
- `grid_describe` lists the points after the furniture (`Points: 2 extinguishers, 1 camera.`); the agent's line is headed `Items` when the plan has points.
- The drawing's key: one entry per point kind shown and one per tag with words (by its number); a tag listed there is not listed again under the notes, whose numbers do not change. A drawing with points or tags now has a key unless the key is turned off. Points are drawn over the walls.
- The DXF writes an item's facts on the facts layer at its middle; the IFC writes them in `Grid_Properties`. No new code in the record.
- Left for later: a point as a GLB node with no mesh; it is a small block at its height for now.

### 2026-11-27: opening phases in schedules (CNT-53)

- `grid_schedule` with `of=openings`, `of=doors` or `of=windows` gives each row a `phase`
  of `existing`, `new` or `demolished`. A type key can appear once per phase. Demolished
  rows follow the others and describe the openings before the work. Top-level `count` and
  `counts` still count the openings that stand after the work. CSV adds `phase` and
  `section` columns. No new code in the record.

### 2026-11-27: build phases in queries and views (CNT-54)

- `grid_fields` lists `phase` and its alias `stage`. Phase queries include demolished walls, rooms and openings. The returned plan view can colour the groups or pick out the matches. No new code in the record.

### 2026-11-27: sanitary and kitchen kinds, an item's height above the floor, and symbols by height (CNT-55)

- The plan file: `SANITARY_KINDS` (`bidet`, `urinal`, `vanity`, `double-basin`, `towel-radiator`, `shower-screen`) and `KITCHEN_KINDS` (`sink`, `hob`, `oven`, `fridge`, `tall-unit`, `wall-unit`, `range`, `fryer`, `prep-table`, `dishwasher`, `hood`) are fixture kinds, each with a built-in library entry of its own name; `fridge-freezer` and `wall-hung-wc` are entries too. An item's `kind` is read through `ITEM_KIND_WORDS` (plain words, any capitals: `WC` is `toilet`) and written back as the kind. An item and a library entry may state `elevation`, metres from the floor to the underside; an item's `height` is then its own. C6 and C30 widened, no new convention number.
- The checks read the elevation: `item/overlap` only where two items' heights meet; `item/too-tall` by the item's top, with its own wording for a hung item; an item hung `itemRaised` (1 m, new in the tolerances table) or more up takes no free floor and is in no `item/clearance-blocked`. A `sink`, a `hob` and a `shower-screen` are set into or onto another item and are in no `item/overlap`. `item/unknown-kind` says "did you mean" with the likely kind. No new code in the record.
- `grid_add_item` takes `elevation`, names the new kinds and reads a plain word as its kind; its answer says how high an item hangs. Rooms text item lines take `above <m>`.
- The drawing: a drawn item carries `raised` (hung above the cut: dashed, no fill, drawn after the others) and `labelled` (its label written inside it, `data-part="fixture-label"`). The DXF inserts a raised item on the new category `fixtures-above` (`GRID-FIXTURES-ABOVE`, dashed) and writes a labelled item's label at its middle.
- The IFC: an item is lifted by its elevation; the sanitary kinds (and `clinical-sink`, `safety-shower`) are `IfcFlowTerminal` typed by one `IfcSanitaryTerminalType` per kind, a `towel-radiator` by an `IfcSpaceHeaterType`; every other kind stays an `IfcFurnishingElement`.

### 2026-11-27: the site measured per building, with the density figures always given (CNT-56)

- `grid_measure what=site`: on a plan that names buildings, each face is a building's own
  (`faces[].building`) and its tape stops at the first other building (`stops` `edge` or
  `building`, `at`, `toEdge`); each edge names its nearest building (`boundary.edges[].building`);
  `buildings[]` gains `faces`, `coverage` and `rest` (the floors in no building, measured as one
  more); `apart` gives each pair's least distance. A curved face is one face with `curve`
  (`radius`, `pieces`, `closed`, `from`, `to`). Every answer adds `figures` (`plot`, `site`,
  `buildings[]`: `coverage`, `grossExternal`, `floorAreaRatio`, `homes`, `homesFrom`,
  `homesPerHectare`, `parking`, `parkingFrom`, `parkingPerHome`, `notMeasured`) and their lines.
  A set-back line names the building nearest its edge. No new code in the record.

### 2026-11-27: rooms grouped by room type, tenure and the person's own groups in every tool (CNT-57)

- `grid_count`, `grid_find`, `grid_view colour` and `crop` take `type` for the room type, unless
  a part carries a fact named `type`. `grid_fields` adds `values` and `count` to the `room type`,
  `tenure` and `flat type` fields the rooms state. `grid_count by=area` groups areas at the
  printed precision of the plan's area unit (whole square feet on a plan read in square feet)
  and its text gives them in that unit. `grid_schedule of=rooms` rows carry `roomType` and
  `tenure`, and the CSV their columns, on a plan where a room states one. A brief's `fact` scope
  reads `room type` and `tenure` as well as facts. No new code in the record.

### 2026-11-27: the sun's position and the shadows the plan casts (CNT-58)

- `grid_measure what=sun` takes `date`, `until`, `time`, `hours`, `utc_offset` and `areas`: with a
  date it answers the sun's `azimuth` and `elevation`, sunrise, solar noon and sunset, each building
  face's way and sun (`faces`: `sun`, `angle`, `footInShade`, or `sunHours` and `clearHours`
  over hours) and each open space's, paving's, pool's and named patch's share in sun (`spaces`:
  `inSun`, `byMoment`). Times are solar unless `utc_offset` is given. A plan with no latitude and
  longitude is refused. Without a date it answers the window-wall table as before; its rule now
  points to the date.
- `grid_view` takes `sun`, a moment (`"YYYY-MM-DD HH:MM"`, with an optional `+HH:MM`): `kind=plan`
  draws the shadow plan, `kind=3d` and `kind=eye` are lit from the sun then.
- `grid_view kind=eye toward=<compass word>` is turned by the plan's north when it states one, and
  says so; with no north, the top of the drawing, and it says that.
- `grid_export format=glb` takes `sun` and writes a `KHR_lights_punctual` directional light node
  named `sun` (`extras.gridSun`); every GLB of a plan stating north or a place has
  `asset.extras.gridNorth`.
- No new code in the record.

### 2026-11-27: another tool's GlobalId, name and tag kept on walls, openings, rooms and floors (CNT-59)

- The plan file: a wall, an opening, a room and a floor MAY state `identity`, `{ guid, name, tag }`, each optional (C9 widened, no new convention number). `guid` is an IFC GlobalId (22 characters) or a UUID; other text, or a misspelt field, is left out with `plan/value-left-out`. `grid_set` sets it on a wall, room or floor.
- `grid write --from <model>.ifc` and `grid_write_rooms` with `from` set each part's identity from its element (a wall's, door's, window's and opening's GlobalId, Name and Tag; a space's and storey's GlobalId and Name); a drawn wall Grid writes as several keeps it on the longest. The `guid` facts stay as they were. A DXF import sets none. Writing rooms text again keeps identities by id, and a wall the text cuts gives its identity to its longest piece on its line.
- `grid_add_room` and `grid_merge_rooms`: a wall they cut keeps its id on its longest piece (`n1` where the answer named `n1-b`); the other pieces are `<id>-a`, `<id>-c` as before, with the wall's facts and no identity. In a plan with phases, those pieces stay existing.
- `grid_export`: the IFC writes a kept GlobalId, Name and Tag on the wall, door, window, opening, space or storey (a door's or window's tag in place of its schedule mark; a space's or storey's tag as the fact `tag` in `Grid_Properties`), issues no other element a kept GlobalId, and writes one two parts state once. The DXF writes a door's or window's tag as its block's MARK, a room's as its tag's NUMBER, and each identity on `GRID-FACTS` as `GUID`, `name` and `tag` lines. No new code in the record.

### 2026-11-27: party walls and neighbours written, and the site shown in 3D (CNT-60)

- New tool `grid_set_party_wall`: `room` and `side` (as rooms text names a side) or `walls` by id;
  `beyond` `neighbour` (default) or `common`; `clear` makes them ordinary walls again. Writes
  `kind: "separating"` and `beyond` on the walls; the data adds `walls`.
- New tool `grid_change_neighbour`: `action` add, move, resize or remove one shape of the plan's
  `context`, by `points` or a box (`at`, `width`, `depth`), with `height`, `floor` and `name`; `by`
  or `to` to move it. The data adds `neighbour`.
- `grid_view kind=3d` and `kind=eye` draw the site's things and the context shapes; the 3D ground
  is cut to `site.boundary` when stated and over every pool.
- `grid_export format=glb` of the whole building holds a node `site` under `building`
  (`ground_site`, `neighbour_<id>`, `fence_<id>`, `gate_<id>`, `path_<id>`, `paving_<id>`,
  `trunk_<id>`, `crown_<id>`, `water_<id>`) and new materials `cut`, `ground`, `site`, `planting`,
  `water` and `context`; a party wall is written in `cut`. `grid.mtl` lists the new materials.
- New tolerance entries: `siteLift`, `fenceDrawnHeight`, `fenceDrawnThickness`,
  `treeDrawnHeight`, `treeDrawnCanopy`, `treeDrawnTrunk`, `poolDrawnDepth`, `poolWaterBelowEdge`.
- No new code in the record.

### 2026-11-27: many items in one call, and rooms furnished in one call (CNT-61)

- New tool `grid_furnish_rooms` (`rooms`, `sets`, `out`): each room named, or every room whose use
  has a usual set and that holds no item yet, takes a typical room's set (bedroom
  `double-bedroom` then `single-bedroom`, bathroom `bathroom` then `shower-room`, toilet
  `cloakroom`, kitchen `kitchen`, living `living-room`, dining `dining-room`; `sets` names
  another). A set is placed as it is drawn against a side of the room where the fit checks name
  none of its items; a set of fixtures that fits nowhere so is set out item by item as
  `grid_add_item` does with a typical room. Its data: `placed`, `fits`, `notFurnished` and
  `rooms` (each `room`, `set`, `how`: `as-drawn`, `item-by-item` or `not-furnished`, and
  `placed`). The tool server lists one more tool.
- `grid_place_item` takes `items`, a list of entries with the fields one call takes (`name`, `x`
  and `y` needed in each), up to 200, placed in order as one change; `name`, `x` and `y` are
  needed only without it. One entry refused refuses the list, its refusal starting
  "Entry <n> of items:", and nothing is written. `grid edit place --items` takes the list as JSON.
- New typical rooms `living-room` and `dining-room` in Grid's library (`grid_measure
  what=library`).
- `docs/tool-server.md` says that calls sent together are applied one at a time, each on the plan
  the one before left.
- No new code in the record.

### 2026-11-27: floor-to-floor heights, and warnings when heights conflict (LVL-24)

- New tool `grid_set_levels` (after `grid_place_building`; the server lists 64 tools):
  `floorToFloor` (metres, or text with its unit) on every floor, one `building`'s or the `floors`
  listed, written as the floors' `elevation`; the lowest floor at or above level 0 keeps its level,
  and the floors over a floor set move with it, keeping their own. Each floor set gets the
  floor-to-floor less the slab over it as its `height` (the answer names a height it replaces);
  `ceiling` sets the `height` of the rooms on those floors. Refused, writing nothing: a
  floor-to-floor no taller than the slab over it, a ceiling that does not fit under it, an unknown
  floor or building, and a call that changes nothing. Its answer's `levels` lists every floor's
  `level`, `floorToFloor` and `clearHeight`, with its `building`. No new field in the plan file.
- `grid_write_rooms` and `grid write` answer, for a plan of more than one level, with the levels:
  each floor's level, floor-to-floor and clear height (a run of equal storeys as one line), and the
  building's height from the ground floor's floor level, the site's ground or its pad.
- A change of a floor's field through `parts` (`grid_set` on a floor, `grid_set_levels`) now reads
  the walls that take their floor's height again, so the answer and its checks see the new height.
- New code `floor/height-past-next` (`worth-a-look`, on the lower floor): the floor states its
  `height`, and that with the slab of the floor over it (its `slab`, else 0.25 m) reaches past that
  floor's level by more than `sameFloorLevel`. The line names both floors, the height, the slab,
  where they reach, the level and the clear height that fits. Not said where
  `floor/walls-past-floor` is said for the floor.
- New code `floor/wall-heights-differ` (`worth-a-look`, on the floor): the floor states its
  `height`, and walls on it at least `storeyLowest` high state another of their own (not taller
  than `wall/above-storey` lets pass). Said once per floor, with the walls' count and figures, and
  how many walls take the floor's height. Each wall's own height wins.

### 2026-11-27: rooms numbered per floor, and floors named by their name or level (LVL-25)

- Rooms text: `{level}` or `{floor}` in a room name, a unit's room or opening name, a flat name and
  a `place`/`repeat` label is the floor's level; a label is counted as written, then filled. `copy`,
  `floor ... copy` and `repeat floors` renumber what was numbered by a level (labels, the ids made
  from them, names, flats); a label without one is kept as before. `copy` and `repeat floors from`
  take a floor's name too. `place ... as <label>` no longer refuses a label equal to a room id
  (`<side> of <x>` names the room first).
- `floor` on every tool (and `--floor`) takes a floor's id, name, level (`2`, `level 2`, `L2`,
  `3rd`), a word of its name or an ordinal; the argument is no longer held to an id's letters. A
  word several floors answer to is refused naming them (`tool.floor.among`); the refusal for an
  unknown floor lists the floors' ids in level order, never their names. `grid_find` and `grid_count`
  filter by the floor found.
- A room named by `roomCalled` in an answer (text and `name` fields) says its floor in brackets
  when a room of another floor has its name; `grid_compare`'s `rooms` rows are per name and floor
  then (`Key 122 (Second floor)`). No new code in the record.

### 2026-11-27: a room's height raises or stops its own walls, and walls of two floors in one space (LVL-26)

- `grid_write_rooms` and `grid write`: on a room line `height <h>` raises the walls only that room
  bounds to its top (its `floor` offset plus its height) or stops them there, and a wall between two
  rooms takes the taller's; written on the walls only where that is not the storey's. A wall's
  height comes from its wall line first, then its thickness's `walltype <t> <kind> height <h>`, then
  the `walls <t> [kind] height <h>` of the rooms it bounds (`height` straight after a room line's
  `walls` words is now the walls', no longer the room's), then the rooms' heights. Outdoor space,
  dividing lines and railings are unchanged. A text with none of these words writes the same plan.
- New refusal `rooms/height-into-floor`: a room whose height takes it past the level of a floor
  above it, where a room of that floor (not a void) stands over it; names both lines, the floor, the
  level and the area shared. A malformed `walltype` line is refused with `[height <h>]` in its words.
- A floor's clear height, when it states none, is its tallest wall that is not a room's own (a wall
  standing to the top of a room it bounds that states its height), unless all are; so a raised room
  lifts neither its storey nor the floors above it. A flat roof Grid lays has one facet per raised
  room at that room's top (`FloorRoof.facets`), which the 3D scene lays with `rise`.
- `wall/above-storey` and `floor/wall-heights-differ` are no longer said for a wall that stands to
  the top of a room it bounds that states its height.
- `grid_describe`: a room with its own height or floor offset says its floor level and height (the
  person form a sentence after its size, the agent form ` floor@<level> h<height>`).
- New code `wall/same-space` (`worth-a-look`, on the lower wall): a straight wall of one floor rises
  past the floor level of a floor above it, where a wall of that floor lies along it, their bodies
  overlapping, for more than `sameSpaceAlong` (0.05 m, new in the tolerance table). Walls through
  floors are left out. The line names both walls and floors, how far past and the length shared.

### 2026-11-27: every error found in one refusal (MSG-33)

- `grid_write_rooms`, `grid write` and a building's rooms text are refused with every
  independent problem of the text, each with its line and code, in line order; a line that fails
  only because a refused line before it names a room is left out. The codes are as before.
- Every tool's argument check reports all its faults in one refusal: the first line is
  `<tool> was not run: put these <n> right and call it again.`, then one `- ` line per fault, in
  the words each fault had before. A call with one fault is refused as before.
- `grid_write_brief`: a refused line's `problem` names every fault of that wish, joined by `; `.
  A top-level field the brief does not take, a list that is no list and `figures` that is no
  object are now refused lines (`where` the field) and the rest of the brief is written.
- No new code in the record.

### 2026-11-27: every tool answers in the plan's language, with one decimal mark (MSG-34)

- Every tool takes `language` (a language tag) beside its own arguments, as it takes `whole`; left
  out, the answer is in the plan's `display.language`, else English. A tool with its own
  `language` (`grid_check`, `grid_describe`, `grid_view`, `grid_export`, `grid_sheet`,
  `grid_words`, `grid_set_plan`) keeps its meaning. A word that is no language tag is refused by
  name. `language: "en"` on a plan in another language now answers `grid_check` and `grid_view` in
  English, as asked.
- `grid_areas` and `grid_schedule` (every `of`) answer in the language; their English is word
  for word as before. Figures written with the display's decimal mark throughout: circulation,
  shares and the give or take, which were always written with a point, follow it now; so do
  `grid_takeoff`'s openings off and wall heights, its assumptions and an estimate's money and
  waste. An order's quantity is in the display's units.
- A tool whose own sentences are English yet closes an answer in another language with one line
  in that language (`tool.answer.inEnglish`).
- `grid_check`'s `drawing` data: each message in the check's language.
- `grid_diff`'s picture: its key, the rooms marked removed and changed, and its label in the call's
  language, else the plan's. `grid_compare`'s sheet and `grid_describe`'s walk pictures carry the
  label in the language asked for.
- CSV: `grid_areas` writes `across <unit>` and `up <unit>`, `grid_schedule` `width <unit>`,
  `height <unit>`, `sill <unit>` (and `x`, `y`, `depth` for items) in the display's length unit,
  `ft` for feet and inches; `m` as before for a plan in metres. Cells always use a point.
- `grid_write_rooms` data: `language`, the language the write recorded as the plan's own (the
  call's `language`, or the one the rooms' names are plainly in, only when the plan states none),
  else null; its answer says why in one line.
- New limit `languageNamesLeast` (2 room names) in the tolerances table. No new code in the record.
- Not moved yet: the other tools' sentences; the rooms' uses in lettable lines and the item
  kinds' words are still English in a Spanish answer.

### 2026-11-27: find the travel distance to the nearest exit (MSG-35)

- The `grid_measure` description names travel distance, walking distance, escape, evacuation
  and nearest exit. Its example calls `what=route` with a starting room and `to=outside`.
  No new code in the record.

### 2026-11-27: faster sheets and pictures, and a sheet's progress page by page (SHT-25)

- No new code in the record. No plan field.
- `grid_sheet` reports how far it has got when the request's `_meta` carries a `progressToken`:
  one `notifications/progress` line per page (`progress` the pages done, `total` the pages,
  `message` "Page n of m", in the sheet's language), sent before the answer. A call without a
  token gets no notification, as before. The answer itself is unchanged.

### 2026-11-27: every word, unit and date on a sheet right (SHT-26)

- No new code in the record. `grid_sheet`'s PDF: on a sheet in square metres, the room schedule's
  total detail is `<n> rooms` (was `<n> rooms, <n> sq ft`). The notes under the tables are said
  from `areas.measure.*.measures`, `sheet.rule.rooms`, `sheet.rule.openings`, `sheet.rule.types`,
  `areas.rule.flat` and `schedule.rule.flats` in the sheet's language; the check sheet's limits
  are the record's `limits`. `sheet.access.more`, `report.place.give.sheet` and
  `report.place.request.sheet` name no tool or option. New keys: `sheet.rounding.shown`,
  `sheet.rule.*`, `sheet.lengthUnit.*`, `sheet.area.notKnown`. A sheet with no `date` and no
  `SOURCE_DATE_EPOCH` is dated the machine's local day; a `date` given as a time is dated the day
  it is written with.

### 2026-11-27: every floor in one DXF, at a scale that fits, with a block per schedule type (VEW-72)

- `grid_export` takes `out` (a file inside the project, as `grid export --out`) and `scale` (DXF: N in 1:N), and `floor` takes a floor's name or `all`. A dxf with no floor holds every floor: `floors` lists them all and `floorsLeftOut` is empty. The answer adds `files` (each file written and the floors it holds) and `sheets` (a DXF's scale per floor, whether stated, whether the floor fits, and `fitsAt`), and says the scale in a line unless it is 1:100, unstated, with every floor fitting. A file of one floor is named after the floor. DXF block names change: `GRID-DOOR-900x2100-W200-RH` (width by height, wall thickness, hand). The IFC door or window Tag is its schedule mark, its Name stays its id; the door styles' names say the hand in Grid's convention and their description names IFC's. No new code in the record.

### 2026-11-27: normals, UVs and a material per kind in the 3D files (VEW-73)

- `grid_export` takes `roofs` (false leaves every roof and its parapet out) and `arcSegments` (the straight pieces a whole circle of curved wall is written with, 3 to 1000), for glb and obj only; either is refused for dxf and ifc. Its answer has `materials`: the `grid.mtl` an obj export wrote beside it, else null. A GLB's primitives carry `NORMAL` and `TEXCOORD_0` and name a material by kind; an OBJ has `mtllib grid.mtl` and a `usemtl` after each `o`. Room floors in both are 5 mm above the slab's top (`floorLift`). No new code in the record.

### 2026-11-27: every floor side by side, and a crop of several rooms, a flat, a group or a box (VEW-74)

- `grid_view kind=plan` takes `floor: "all"` (unless a floor's id is `all`): every floor side by side in one PNG at one scale, each named and framed to the same part of the plan. It takes `look` and `dimensions` only; its answer has `floor: null`, `floors` (the ids, lowest first), the one `pxPerMetre` and no `boxes`, and no svg is made. Any other kind refuses it.
- `crop` takes an id (now an item's too), a room's name, a flat's id or name, a condition as `grid_find`'s `where` writes one (`household = Rose`; the rooms on the floor that meet it), or several of these joined by commas. With no `floor`, it draws the first floor holding them all. The answer says what was framed (`cropped to 2 parts together: room "a", room "b"`, `cropped to flat "f1" (3 rooms on this floor)`, `cropped to the 4 rooms where household = Rose`) and the margin.
- New `crop_box` (`{ "from": [x, y], "to": [x, y] }` in metres) frames a box, and `margin` (metres) sets the space round a crop or box: 0.5 round a crop and none round a box when left out. A single-part crop now keeps 0.5 m round the part, so its pixels per metre come out a little lower than before. No new code in the record.

### 2026-11-27: the eye view stands anywhere, with a lens and a tilt (VEW-75)

- `grid_view kind=eye` takes `at` (a door or opening of the room, an item id, or a corner:
  `north-east`, `south-east`, `south-west`, `north-west`), `look_at` (`{ x, y }`), `lens`, `tilt`
  and `perspective` (`one-point`, `two-point`); `toward` also takes an item id. `at` is not taken
  with `stand_at`, nor `look_at` with `toward`, nor `tilt` with `perspective`. `from` on kind=eye
  is refused naming `at`. A `stand_at` inside or against an item 0.3 m tall or more is refused;
  a place Grid picks there is moved and the answer says "moved … m clear of …".
- Left out, a room under 9 m² with a door is seen from that doorway, looking at the far corner;
  standing `at` a door or corner looks at the far corner too. The answer's first line now names
  where the eye stands, `looking level` or `looking N° down/up`, and `lens N mm, N° across`
  instead of the fixed "90° across"; a perspective adds its own sentence.
- The camera record of an eye view carries the lens and tilt asked for. A still whose camera
  stands in a room draws the cut floor's walls full height (`buildingLayout`'s `wholeWalls`).
- No new code in the record.

### 2026-11-27: a simple look for a picture to show a person, and a large-print form (VEW-76)

- `grid_view kind=plan` takes `look: "simple"` and `look: "large"`. The description now says to use `simple` for a picture to show a person and keep `working` for checking the drawing. In `simple`: rooms filled by use (an outdoor room keeps its own fill), each label with the area and, for a rectangular room, width × depth, in the plan's display and then the other units in brackets, the overall dimensions only (with their unit and the other units), the plan's name or the site's name and address, and under the drawing `Floor area … (…): the floor inside each room's walls, added up (net area)` and any outdoor space apart; no fault marks or list, no door warnings, no outline of the floor above. `large`: names at twice or one and a half times the size where they fit, the area under them, no dimensions, the same band at one and a half times the size. The answer's first line says what the look shows instead of "with inside sizes", and a floor with grid_check lines says they are left off the picture. A facade or a section asked for in either look is drawn in `working` and says `working (asked as simple)`; a section asked for in `dark` now says `working (asked as dark)`, which is the look it was drawn in. `grid draw --look simple|large` draws the same. No new code in the record.

### 2026-11-27: openings on curved walls follow the curve, and run on along a smooth run (VEW-77)

- `opening/out-of-wall` now holds an opening to its smooth run of walls, and to the whole length
  of a closed circle, instead of to its own wall only: past an end of its wall, `offset` and
  `width` are measured on along the next walls (a negative `offset` back past the start), when
  they meet end to end, alone, turning no more than `smoothRunTurn` (5 degrees, a new entry of
  the tolerances table), and are as thick and as high. On a closed circle `offset + width` may
  pass its length and carries on round from the start. `opening/overlap` sees an opening that runs
  onto a wall beside that wall's own. `opening/crosses-wall` and `opening/fills-wall` leave the
  walls of the run alone.
- The plan drawing's `PlanOpening` gains `path` (on a curve or across a joint: the axis points
  from edge to edge, each with its normal and its distance along the run); `from` and `to` are the
  chord across the whole run. A window's symbol follows `path`; a door's stays on the chord.
- The scene (3D view, OBJ, GLB): the lintel and sill over a curved opening follow the curve's
  stations, and a window's boxes come in facets along `path`. The IFC and the DXF still cut and
  draw the opening on its own wall's chord.
- No new code in the record.

### 2026-11-27: glass, ceilings and finish tints in the 3D view and its stills (VEW-78)

- `grid_view kind=eye` lists a door whose type is glazed with the windows ("glazed door"), and its
  `sills` entries carry `type` (`window` or `door`). It says "The room has no windows." only when
  the room has no window and no door; when its doors are not marked glazed it says they are drawn
  solid and that `grid_change_type` with `glazed` true marks a door type as glass. Its text no
  longer says the view has no ceiling or glass.
- `grid_measure what=sun` counts a door whose type is glazed (`glazed`, or a glass `material`) with
  the windows, marked "(glazed door)" and `door: true` in the data; a window whose type states
  `glazed: false` is no longer counted.
- The stills: a camera standing in a room draws its floor whole (not cut at 1.2 m as a cutaway),
  with each room's ceiling, and a sky behind the glass. New tolerance table entries `liningOnFace`
  and `liningOffset`. No new code in the record.

### 2026-11-27: curves dimensioned and drawn as curves (VEW-79)

- Plan pictures (`grid_view`, `grid draw`, sheets) have two new kinds of dimension, `data-kind="radius"` (its figure written `R 6.00`, with a `centre-mark` where its line reaches the centre) and `data-kind="chord"`; room sizes along a curve and the outside chains of straight walls set out on a curve are gone. `buildDimensions` takes `curves` (on by default), and a radius dimension carries `centre`. The DXF writes a radius as a radial `DIMENSION` (`AcDbRadialDimension`). A facade's `faces` hold one face for each run of a curved wall across the view, and a section's `beyond` one per run of each side. Three new entries in the tolerance table: `curvePieceTurn`, `curveFit`, `radiusLineLongest`. No new code in the check record.

### 2026-11-27: the plan's geometry as data, and geometry fields for grid_find (VEW-80)

- `grid_export` takes `format` `geojson` and `json`, with `floor` as for dxf, glb and obj (left out every floor, one floor, or `all` for a file each); `scale`, `roofs` and `arcSegments` are refused for them by name. A json is written as `<plan>-data.json`. The GeoJSON is one FeatureCollection with the frame in `grid`; its coordinates are plan metres, not longitude and latitude. `grid_fields`, `grid_find` and `grid_count` have the fields `polygon`, `centre` and `centroid` (coordinates; only `is set` and `is missing` test them, and `by` and `sum` refuse them), `clear width` (doors and doorless openings, the width `grid_measure what=access` gives), `glazed` (walls, doors and windows) and `door state` (doors, the fact of that name). The fact `door state` is no longer marked `shadowed`. No new code in the record.

### 2026-11-27: aligned floor pictures and pixel coordinates (VEW-81)

- Use `grid_view kind=plan frame=floor` to fit just one floor. Uncropped floor pictures otherwise share the building frame at the same settings. Orthographic picture answers and their `.view.json` give `pixelToMetres`, or a transform per panel in `panels` for `floor=all`. `worldFile` gives the `.pgw` path for a single orthographic PNG. `grid_write_rooms` reports the drawing origin, wall bounds corner and optional site reference in `origin`. No new code in the record.

### 2026-11-27: a GLB a game engine or a renderer uses as it is (VEW-82)

- `grid_export` takes `doors` (`closed`, `open`, `gaps`, `markers`; glb only, left out `closed`)
  and `walls` (`whole`, `rooms`; glb only, left out `whole`); either for another format is refused
  with "doors applies to GLB only: leave it out for this format." (or walls). `grid export` takes
  `--doors` and `--walls` the same way.
- A glb's part nodes carry `extras`: `gridId`, `gridKind`, `gridFloor`, and when stated
  `gridRooms` (a wall's and an opening's as `{ left, right }`), `gridName`, `gridNumber`,
  `gridUse`, `gridFinish`, `gridType`, `gridProperties`; a door's and window's parts `gridPart`,
  a door's `gridSwing`, `gridDoorKind`, `gridMotion` and, on a swinging leaf, `gridOpens`. Each
  floor node's children are now kind groups (`walls_<floor>` ...) holding the parts, each with
  `gridFloor` and `gridKind`. A swinging leaf's node has a translation, its hinge, and its points
  are written from it. With `walls: rooms` a wall's pieces are named
  `wall_<wall>_<left rooms>.<right rooms>` with `gridPiece`. With `doors: markers` each door is an
  empty node `door_<id>` with `gridWidth` and `gridHeight`. Each saved view is a perspective camera
  in `cameras`, its node `view_<name>` a root of the scene with `gridView`, `gridTarget` and
  `gridRoom`.
- A glb's JSON writes `<`, `>`, `&` and the characters that turn text round as `\u` escapes, the
  same strings to any JSON reader. A part that cannot be drawn has no node and no facts, as before.
- New tolerance table rows: `wallPieceShortest`, `doorOpenAngle`, `cameraNear`.
- No new code in the record.

### 2026-11-27: CSV and XLSX tables a spreadsheet reads as they are (VEW-83)

- `grid_export` takes `format: csv` or `xlsx` with `what` (`estimate`, `takeoff`, `areas`, `doors`,
  `windows`, `rooms`, `finishes`), `units` and `decimal`, and writes the table the reading tool
  gives as CSV (`grid_takeoff`, `grid_areas`, `grid_schedule`). Its answer adds `what`, `columns`,
  `rows`, `separator` and `csv`, the CSV text without its byte-order mark. `what` with a drawing
  format, a drawing option with a table, `floor: all` and a `state` for a table that takes none
  are refused.
- Every `format: csv` answer (`grid_areas`, `grid_takeoff`, `grid_schedule`) has the table's header
  on its first line and the label as its last row, in one cell, and carries the same text as `csv`
  in its data. The estimate's `amount` cells and its total are rounded to the currency's smallest
  unit. No new code in the record.

### 2026-11-27: curved rooms and walls in rooms text (WRT-78)

- `grid_write_rooms` and `grid write` take `circle`, `oval`, `band` (placed by the centre, `at x,y`) and `arc <degrees> [<chord>] <side> of <room>` on a room line, and `wall <room> <side> curve radius <r> [inward]`. The plan gets walls with `arc` (C21), never many short straight walls. An opening on a curved wall is `centred` on the curve's point that faces the side named (between two rooms, the middle of their shared curve) or `<m> from <side>` along the curve; its `offset` and `width` are along the arc. A curved room's area in the answer is its curves' true area. Refusals use `rooms/syntax`, `rooms/size` and `rooms/no-side`; a circle or oval placed beside a room is refused, with the place by its centre to write instead. `grid describe --as rooms` still gives a floor with curved walls in Grid's own JSON. No new code in the check record.

### 2026-11-27: roofs, roof lights, columns and a plinth in rooms text (WRT-79)

- `grid_write_rooms` and `grid write` take `roof <flat|gable|hip|mono-pitch> [pitch <degrees> | ridge <m>] eaves <m> [ridge runs east-west|north-south] [high <side>]` and `roof none` under a floor line (the floor's `roof`), `rooflight <id> over <room>, <w> x <l>` or `at x,y, <w> x <l>` (its `rooflights`), `column <id> [square|round] <w> [x <d>] at x,y [turn] [height] [through <floor>] [on <floor>] ["<label>"]`, `columns <group> ... at x,y, count <n> [x <m>], every <s> [x <s>]` and `raw column {...}` (the plan's `columns`, named `<group>-1` and on), and `plinth <m>` (`site.ground` = -m). Column lines replace the file's columns; a text with none keeps them. `grid describe --as rooms` writes a roof with no dormers as roof and rooflight lines, not `raw floor`, and columns as column lines. `grid_set` takes `roof`, the words of a roof line (`none` takes it off; with one floor named, its roof lights and dormers stay). Refusals use `rooms/roof`, `rooms/column`, `rooms/duplicate-id` and `rooms/unknown-floor`. No new code in the check record.

### 2026-11-27: two rooms stacked between two others are written with sizes to centre lines or outside faces (WRT-80)

- `grid_write_rooms` and `grid write` no longer answer `rooms/gap` for a stack of rooms between two others whose sizes measure to centre lines or outside faces and add up: the rooms are placed again with the walls the first placing found, as a text that writes already was, and the answer is that placing's. A stack truly shorter than the rooms beside it is still refused with `rooms/gap`. No new code in the check record.

### 2026-11-27: existing, demolished and new in rooms text (WRT-81)

- `grid_write_rooms` and `grid write` take `phase <existing|demolished|new>` on room, door, window, opening, `place`, `repeat` and `wall` lines, and alone on a line as the phase of the room and opening lines after it. The text is written as the building before the work and after it and made one plan: walls and rooms in both states state `existing`, a part only before `demolished`, only after `new`; walls at the very same place are one existing wall under the id after the work; a part with one id and two shapes keeps its id after the work, new, and the one before is `<id>-before`, demolished; an opening in both states states only what its line says, so it goes with its wall. A problem of one state starts "Read as the building before the work" or "after the work". A phase word refused (an unknown phase, on a line that takes none, in a fit-out) is `rooms/phase`. `grid_describe as=rooms` writes `phase existing` at the top of a plan with phases and the phase words of each part that is not existing, and compares phases as the plan reads them. `grid write` over a plan with phases refuses (`rooms/phases`) only a text that states no phase, with new words: such a text, and `--replace`, writes every part with none. No new code in the check record.

### 2026-11-27: curved walls by their ends and a point, a radius or a bulge; the sweep in the fix (WRT-82)

- `raw wall` takes `"arc": {"through": [x, y]}`, `{"radius": <m>, "side": "left"|"right"}` (the
  shorter arc) or `{"bulge": <b>}` (tan of a quarter of the sweep, counter-clockwise positive; also
  on the wall itself; 0 is straight), and `from`/`to` for `start`/`end`, on the wall or in its
  `arc`. The plan file holds `centre` and `sweep` as before; the answer's guesses say them
  ("raw wall 'bay' curves round 13,0 turning +180 degrees ..."). Words that name no curve, or two
  forms at once, are `rooms/raw` with the line. A top-level `bulge` is no longer refused.
- `wall/arc-ends-apart`, when the end is on the circle, is said by `issue.wall/arc-ends-apart.reach`
  and names the sweep that reaches the end to four decimals, signed ("The sweep that reaches its
  end is +102.68 (degrees, counter-clockwise positive)"). Off the circle it reads as before.
- `grid_write_rooms` adds the line `New in the drawing: <code> on "<id>": <sentence>. ...` (at
  most five, then how many more) after "To look at", and `drawingProblems.new`, a list of
  `{code, id, message}`, to its data. No new code in the record.

### 2026-11-27: structural grids, straight or radial, and columns set out on them in rooms text (WRT-83)

- `grid_write_rooms` and `grid write` take `grid <id> ["<name>"] [at x,y] [turn <deg>] x <spacing> ... [names ...] y <spacing> ... [names ...] [floors <floor> ...]` (`<n>@<s>` repeats a spacing), `grid <id> polar [at x,y] rings <radius> ... [names ...] rays <deg> ... [names ...]` (lists one by one, as `<n>@<s>` steps or `<a> to <b> every <s>`) and `raw grid {...}`, into the plan's `grids`; grid lines replace the file's grids, a text with none keeps them. `columns <group> <size> on grid <id>` (ids `<group>-<x>-<y>`), `column [<id>] <size> at grid [<grid>] <x>/<y>` (id `c-<x>-<y>` when none is written; either order) and `columns [<group>] ring <n> radius <r> [at x,y] [start <deg>] <size>` (ids `<group>-1` and on; group `ring` when none) set columns out; a grid may follow the columns on it. A column with no floor in a text whose floors include no `ground` stands on the level-0 floor (else the lowest). `module <length>` and `<n>mod` lengths. C25 gains `polar: { radius }` on a grid: `origin` its centre, `x` its rays (degrees from `turn`), `y` its rings (metres from `radius`); rays less than 360 degrees in all. `PlanGridLine` may carry `path`, `outTo` and `namedAt`, `PlanGrid` `polar`; new limit `gridArcStep` (5 degrees). Refusals use `rooms/grid`, `rooms/column`, `rooms/module`, `rooms/duplicate-id` and `rooms/unknown-floor`. No new code in the check record.

### 2026-11-27: a split does not copy counted facts, a merge adds them up (WRT-84)

- `grid_split_room` (and `grid tidy`'s split along a wall across a room) gives the new room only
  the facts whose value is text or yes-or-no; a number fact stays on the room alone, and the
  answer's guessed lines name each (`"seats" (30)`) with the `grid_set_facts` calls that give
  each part its own figure.
- `grid_merge_rooms` sums a number fact both rooms carry, with zones or without (the zones keep
  their own), and says `"seats" 10 (4 + 6)`; such a fact is no longer listed as what the second
  room said otherwise. A number only one room carried is kept and named in a guessed line, and a
  merge given a use other than the first room's names the first room's other facts it keeps.
  No new code in the record.

### 2026-11-27: a base plan's columns, grids, stairs, fixtures and floor levels read into its fit-out (WRT-85)

- In a plan that names a `base`, every reading tool (`grid_view`, `grid_areas`, `grid_count`, `grid_find`, `grid_check`, `grid_export`, `grid_sheet` and the rest) now reads the base's `columns`, `grids`, `stairs` and `items` after the fit-out's own; they carry no phase, so they stand before and after the work. A fit-out floor with a base floor's id takes the base's `level` (when the fit-out's reads 0), `elevation`, `height`, `slab`, `parapet`, `roof`, `outline`, `above` and `below` where it states none. A fit-out column, grid, stair or item with the id of the base's of the same kind refuses the plan, naming it, in the words a clashing wall id is refused in, now "the base plan's parts". `grid_move_item`, `grid_remove_item`, `grid_set` and the other changes refuse to touch a base column, grid, stair or item with "That change would touch the base plan ...", writing nothing; `grid describe --as rooms` reads none of them back as the fit-out's. Bays and ramps are not read in. No new code in the check record.

### 2026-11-27: types, finishes and curves in a comparison (WRT-86)

- `grid_diff` and `grid diff` add a change line for each type of `types` added, removed or changed,
  after the massing's and before the rooms': `Wall type "Concrete 250" ("conc") added: thickness
  0.25 m; taken by wall "ext-east"`, `... removed; it was taken by 2 walls: ...`, `... thickness
  0.30 m → 0.35 m; taken by 4 walls: ...` (at most four parts named, then how many more). The
  verdict lists them as it lists the massing's lines; with `rooms`, a type line is outside unless
  every room of its parts is named.
- A wall, door or window line adds `type "<name before>" → "<name after>"` (`none` for no type,
  the id when no type has it). The id diff (`compareBuildings().diff`) compares `wallType`,
  `doorType` and `windowType`, so a part that only took another type is a modified part, and
  `wallType` is a wall figure in a plan written rooms first.
- A room line adds `<surface> finish <before> → <after>` (`not stated`, `no skirting`), `finish of
  the face of wall <id> ...` and `finish bands <before> → <after>`; the room's status is `changed`.
- A wall line whose `arc` changed says `curve radius <r> → <r> m, bulge <b> → <b> (sweep <d>° →
  <d>°)`, `made curved: radius ..., bulge ... (sweep ...°)` or `made straight (was curved: ...)`
  instead of `curve changed`, `made curved` or `made straight`. The bulge is the tangent of a
  quarter of the sweep, to three decimals; a whole circle has none. A curve that changed, or a
  wall that took another type, is in `marks.changed.walls`, so the picture outlines its old place.
- The data gains `types` (`list`, `type`, `name`, `status`, `fields` with `field`, `before`,
  `after`, `parts` as `{type, id}`, `text`), `finishes` (`room`, `name`, `changes` with `surface`,
  `wall`, `before`, `after`, `text`) and `curves` (`wall`, `before` and `after` as `{radius, sweep,
  bulge}` or null, `text`). No new code in the record.

### 2026-11-26: a balcony is the outside to its wall, held by a test (ARE-57)

- No new code in the record. `wall/kind-differs` is not given for an outside wall with a plate on
  one side and an outdoor balcony or open air on the other; when it is given, it names the room
  on each side.

### 2026-11-26: the check counts each reason a part was left out (ARE-58)

- The short report's coverage line for a check with several reasons reads `; not looked at {total}, by
  reason: {n}, {why}; {n}, {why}`. One reason reads as before. The record's `coverage[].skipped`
  already counted per reason and is unchanged. No new code in the record.

### 2026-11-26: the areas read the plan's own country (ARE-59)

- `grid_areas` and every reader of the areas take the plan's `site.country` as `grid_check` reads it (a name or a code); the `country` argument only overrides it. A plan stating GB gets gross internal first, with no "no country was given" note. No new code in the record.

### 2026-11-26: the living area under air and the total under roof (ARE-60)

- `grid_areas` answers with `conditioned` (the living area under air) and `underRoof` (the total under roof) in all and on every floor, `notUnderAir` (the rooms the net counts that are not under air, each with `why`: `use` or `stated`), `unconditioned: true` on each such room, and `states.conditioned` and `states.underRoof`. For a US plan (its `site.country`, or `country`) the two lead the text and the CSV's totals, with their rules in `measures`; elsewhere they are in the text only when a room states `conditioned`.
- `grid_rename_room` takes `conditioned: "yes" | "no"`, and refuses it on outdoor space, a void or a zone. A room in the plan file may state `conditioned: true | false`; rooms text writes it as `conditioned` or `unconditioned`, and says `rooms/conditioned-outdoor` when it is written on outdoor space, where it is read as nothing.
- `grid_compare`'s option rows carry `conditioned`, `underRoof` and `underAirFirst`; a US option's line leads with them. No new code in the record.

### 2026-11-26: count, total and find rooms by type, tenure and flat (ARE-61)

- `grid_fields`, `grid_find` and `grid_count` take four new fields on a room: `room type`,
  `tenure`, `flat` (the id of the flat that holds it) and `flat type` (the type's name, else its
  id). A room with none is "not stated" in a count. A fact of your own with one of these names is
  asked for as `properties.<name>`. `grid_areas` adds `byRoomType` and `byTenure` (net area, "not
  said" for a room with none) to each floor and to the building, with the state of each on the
  floor's `states`, and each room says its `roomType` and `tenure` where stated; `grid_compare`
  options add the same two totals. They are left out of a plan where no room states one.
  No new code in the record.

### 2026-11-26: the ground level in rooms text, named wherever a plan states none (ARE-62)

- Rooms text: `ground <m>` (also `ground level <m>`, `ground at <m>`, `ground <m> below|above [the ground floor]`, a length with its unit) sets `site.ground`, in metres from the ground floor's floor level. `site ground <m>` reads the same; writing both is refused (`rooms/site`) with the line of the first. The read-back writes `ground <m>` in place of `site ground <m>`. `raw site` is told about the `ground` line.
- The answers that find no ground level name the `ground` line and `grid_set_site ground`: the `no_ground_level` skip reason of the below-ground check in `grid_check`, the section's "taken" note on the ground in `grid_view kind=section`, the ground line of `grid_view kind=facade`, the entrance-step "cannot tell" of `grid_measure what=access`, and the building-height rule of a brief's limits. The fix of `opening/below-ground` names them too. The drawn labels on the pictures are unchanged.
- `grid_set_site`: its description names the ground level and the `ground` line; the `ground` argument says what reads it and that a basement is set by its floor's elevation. No new code in the record.

### 2026-11-26: routes, the walk and the description agree with the way-out check (ARE-63)

- `grid_describe length=walk`: a floor's walk may start `open side` (`describe.walk.start.openSide`)
  when no door leads in but an open side to the outside does; after the doors in, the walk also
  starts from open sides to the outside and from rooms a stair joins to another floor, before
  listing rooms not reached. A room's size from its middle is taken along its own sides: the
  direction its straight sides run for the most length.
- `grid_describe` (line): a door onto the common parts (a separating wall, or `beyond: common`)
  is said as `from the building's common parts, which the plan does not draw, a door leads into …`
  (agent: `from the common parts into …`), no longer as no door in, nor as a door from outside.
- `grid_measure what=route to=outside` from a floor the check's `no_stairs` note names: the
  answer carries `notChecked: { reason: 'no_stairs', floor }`, with `found` true or false, and
  a line saying grid_check does not follow that floor's way out. No new code in the record.

### 2026-11-26: rooms named by their names in the comparison's issues (CMD-34)

- `grid_diff` and `grid diff --json`: the `message` of a `door_joins_other_rooms`,
  `room_unclosed` or room `suspected_id_churn` issue names each room by its name (its id when it
  has none), so it can be passed on as it is. The ids are in `entities`: a
  `door_joins_other_rooms` issue now lists the door and then every room on either side of it,
  after the change and then before it, by the ids of the version each stands in. A room id
  change whose two rooms share a name reads `Room "Bedroom" was removed and added again in the
  same place under another id`. No new code in the record.

### 2026-11-26: four small slips in the command (CMD-35)

- No new code in the record. `grid sheet` without `--layout` is the client sheet; `grid diff`
  takes `--out` as another name for `--picture` (both together are a usage refusal).

### 2026-11-26: the sill argument says doors, and grid diff says an opening once (CMD-37)

- `grid_change_opening`: the `sill` argument's description names doors (their threshold) as well as windows; no change to what it accepts. `grid_diff`: `stayed` and `movedWith` hold one entry for each opening. No new code in the record.

### 2026-11-26: the whole rooms grammar in the tool texts, and rooms text from a file (CMD-38)

- `grid_write_rooms`: its `rooms` argument carries the whole rooms grammar, each topic with an example, and its description names what rooms text writes beyond rectangles. A new argument, `roomsFile`, takes the rooms text from a file in the project in place of `rooms`; passing it with `rooms`, `layout` or `scan` is refused. A new resource, `grid://guide/rooms`, serves the grammar as markdown. No new code in the record.

### 2026-11-26: every answer kept to about 20 KB, with page and whole (CMD-39)

- An answer larger than about 20 KB, its text and its data together, is shortened by the server:
  runs of like lines keep their first two, then the text keeps its head and its last lines, then
  the longest lists of the data keep their first items. The line after the label says how large
  it was whole, what was left out and how to get the rest, and `left_out` in the data gives
  `whole_bytes`, `budget_bytes`, `pages`, `text_lines` and each list cut (`path`, `shown`, `of`,
  and `from` with `page`). An answer that fits is unchanged.
- Every tool but the preview's takes `whole: true` for the answer whole. The tools that only read
  take `page` (from 1): a piece of the text and a stretch of each list cut, so the pieces together
  hold the whole answer. A page the answer does not have is refused with how many there are.
  No new code in the record.

### 2026-11-26: the documentation ships with the package and is served as resources (CMD-40)

- The tool server lists every page of the documentation as a resource, `grid://docs/<page>`
  (`recipes`, `rooms-first`, `commands`, `tool-server`, `plan-file`, `conventions`, `brief`,
  `firm-standards`, `library`, `areas`, `tolerances`, `result-contract`, `languages`), beside
  `grid://guide`, `grid://guide/rooms` and `grid://schema/plan`. Read a resource with the
  protocol's `resources/read`; a host that has no way to read one can read the same pages in the
  package's `docs/` folder. No new code in the record.

### 2026-11-26: the plan's revision on every answer, and based_on on every change (CMD-41)

- Every answer about a plan carries `planRevision` in its data (listed in every output schema) and a last text block, `"plan.json" is at revision <12 hex digits>. ...`. Every tool that changes the plan takes `based_on`: when the plan is no longer at that revision the change is refused with nothing written, `The plan changed since you read it: ...`, the revision it is at now and, when the server read that version, `What changed since then: <the grid_diff verdict>`. A change holds `<plan>.lock` beside the plan while it reads and writes; one held by another process for 30 s is refused, to be tried again. No new code in the record.

### 2026-11-26: set any field of a part by id, checked by the plan schema (CMD-42)

- New tool `grid_set` (the tool server now lists 45), after `grid_tidy`: `parts` (ids of walls,
  rooms, floors, columns, stairs, ramps, bays or structural grids), `kind` (which kind, when one
  id is used by two), `set` (fields by the plan file's names, each its whole value as the file
  holds it, lengths in metres) and `unset` (field names); `out`, and `based_on` as every change.
  It answers with the receipt every edit gives, a line per field with what it was, and its data's
  `parts` lists each part changed. A value the plan schema refuses is refused naming the part,
  the field and the schema's reason; a misspelt field with the nearest one and the fields the
  kind takes; a field another tool sets (`properties`, `number`, `phase`, a room's `name`, `use`,
  `finishes`, `conditioned`, `boundary` and `holes`, a wall's `thickness`, `start`, `end` and
  `wallType`) with that tool; `id` and the fields Grid writes when it reads a plan are never set.
  A door, window or opening is referred to `grid_change_opening`. No new code in the record.

### 2026-11-26: a DXF or IFC drawing read into rooms text (CMD-43)

- `grid_write_rooms` takes `from`, a DXF or IFC drawing in the project, in place of `rooms`,
  `roomsFile`, `layout` and `scan`, with `layers` and `units` for a DXF. Its answer has a new
  field `drawing` (null otherwise): `roomsFile`, `format`, `unit`, `layers` (each layer or IFC
  class, its entity count, what it was read as and why), `areas` (each room's plan area, drawn
  area, stated area and source), `openings` (each opening's source, how it was written, its wall
  and its distance from the drawing), `factName`, `assumed` and `leftOut`. The refusals of a DXF
  or IFC file now point to `--from`; a DWG is to be saved as DXF. No new code in the record.

### 2026-11-26: undo, restore and a change log beside the plan (CMD-44)

- New tools `grid_undo` and `grid_restore`, after `grid_words` and before `grid_write_rooms` (58 tools with the annotations). `grid_undo` (`plan`, `who`) writes back the plan before the last change in the log not undone yet; data `written`, `undid` (`seq`, `at`, `by`, `tool`, `before`, `after`), `from`, `revision`, `left`, `verdict`, `changes`, `fields`. `grid_restore` (`plan`, `since` required, `force`, `who`) writes back the version `since` names; data `written`, `since`, `version` (`kind` `marker`, `git`, `revision` or `now`, `name`, `at`, `commit`, `revision`), `from`, `revision`, `forced`, `verdict`, `changes`, `fields`. Both are refused, nothing written, when the plan is not at the revision its log last wrote (`… changed outside the changes in its log …`); `grid_restore` with `force: true` restores all the same.
- Every tool that changes the plan takes `who` beside `based_on`, kept in the log's entry; every change it writes to the plan file adds one line to `<plan>.history.jsonl` (`seq`, `at`, `by`, `via`, `tool`, `before`, `after`, `verdict`, `lines`, `more`, `fields`, `fieldsMore`, and `undoes` or `restored`) and keeps the replaced text in `<plan>.checkpoints/<revision>.json` (the latest 50). `grid edit`, `grid write` and `grid tidy` log theirs too.
- `grid_diff`: `since` also takes `last`, a revision of 12 hex digits, a date (`2026-11-26`, its start) or date and time (UTC unless a zone is given), `git~N` and a commit by 7 to 40 hex digits; a marker's name is read first. New `to`, the later version, named as `since` is. `show` takes `facts` (every field that changed, `fields` in the data) and `history` (the log's entries since then, `history` in the data). Data gains `to`, `fields` (with `show: all` or `changes`, the facts and numbers only), `fieldsTotal`, `history`; `since` gains `revision`, `by` and `note`, and `kind` may be `revision` or `now`. When nothing that stands changed but fields did, the changes line is `Changes: none to what stands; <n> fields changed, <m> of them facts or numbers.`, followed by `Facts and numbers that changed (<m>):` and the count of the others (`show: facts` lists them). An unknown `since` is refused as before (`The plan has no marker "<name>": it has …`), now naming the other versions it takes.
- `grid_mark_start` takes `who` and `note`, kept with the marker; a new marker past `MARKERS_MAX` (now 20) rolls the oldest off and says `Marker "<name>", the oldest, rolled off: …`, data `rolled`. `grid_project` lists `history` and `checkpoints` beside a plan. No new code in the record.

### 2026-11-26: a change is never written over a file that is not a plan (CMD-45)

- Every edit tool given `out`, `grid_tidy` given `out`, `grid_phase_from` and
  `grid_start_fit_out` (with or without `replace`) refuse an `out` or `plan` that is one of Grid's
  own files, or an existing file that is not a JSON object with `walls`, `rooms`, `openings` or a
  `written` stamp: "<file> is not a Grid plan: it holds no walls, rooms or openings, so a plan is
  never written over it. ... Nothing was written." (one of Grid's own files is refused in the words `grid_write_rooms` uses for it)
- `grid_write_rooms` refuses `.occupancy.json`, `.sheet.json` and `firm-standards.json` by name,
  as it refused `grid.json` and the other files beside a plan.
- `grid_view kind=plan` of a plan with no walls, rooms, openings, items, floor outline, site,
  columns, bays or trace image is refused: "<file> holds nothing to draw: ...". `grid_check`
  answers it as before, with `plan/empty`.
- No new code in the record.

### 2026-11-26: fixtures set end to end read as one run (CNT-37)

- `grid_measure what=use`, `use/space-by-fixture`: a side flush against another fixture is
  `joined` (named in `detail.joined`, `left` or `right` null) instead of measured at zero; the
  least figure leaves joined sides out. A kind with no side clearance (kitchen run, shower) has
  `left` and `right` null and says no sides. `detail.frontBy` names the fixture that stops the
  front, said in the line as "an aisle to …". No new code in the record.

### 2026-11-26: a door or window that states all its sizes keeps out of the default type (CNT-39)

- A door or window with no `doorType` or `windowType` that states every size its default type
  would fill reads with no type and no `typed`; one that leaves a size out still takes the default
  and fills only that size. No new code in the record.

### 2026-11-26: room uses and building kinds beyond homes and offices (CNT-40)

- Plan format: a room's `use` takes 27 more values (`platform`, `concourse`, `ticketing`,
  `checkin`, `security`, `gate`, `ward`, `operating`, `anteroom`, `gallery`, `auditorium`, `stage`,
  `foyer`, `library`, `cafe`, `bar`, `breakout`, `print`, `comms`, `phonebooth`, `focus`,
  `wellbeing`, `training`, `lab`, `cleanroom`, `cell`, `prep`) and the `building` of a plan or floor
  five more (`flats`, `transport`, `culture`, `lab`, `custody`). Plain words are read as them
  (`bed bay`, `theatre`, `laboratory`, `hospital`, `apartments`); `parlour`, `parlor`, `sitting` and
  `box` are read as `living` and `bedroom`, the only words that are. Rooms text accepts the same
  words after `building`.
- `grid_areas` and every list by use carry the new uses; the figure checks run in `flats` as in
  `home` and skip the other new kinds with their usual "not read for" line.
- `floor/out-of-line` and `floor/set-back` are not said of a floor with a negative `level`, nor
  against floors below ground.
- No new code in the record.

### 2026-11-26: the plot, streets, set-backs and north written through tools and rooms text (CNT-41)

- New tool `grid_set_site`: sets the plot's `boundary` (corners as `"x,y"` text) or `plot_width` × `plot_depth` (at `plot_x`, `plot_y`, or centred on the building and said in `guessed`), `streets` (a side of the drawing, every edge facing it, or an edge number), `setbacks` (`"street 5"`, `"all 2"`, `"west 40 assumed"`, `"edge 3 1.5"`), `north` or `north_points`, `origin`, `latitude` and `longitude`, `elevation`, `ground` and `country`, and `remove` takes fields out. A new boundary keeps the streets and set-backs that still name one of its edges (the others in `couldNotKeep`). It answers as every change does, then with the plot as `grid_measure what=site` gives it, in `site`.
- New tool `grid_change_site`: `action` `add` (`kind`, `points` or `at`, `width`, `canopy`, `height`, `label`, `id`), `move` (`id`, `by` or `to`), `resize` (`id`, and what changes) or `remove` (`id`), one thing a call; says when a thing stands outside the plot's boundary, and answers with `thing` and `things`. The tool server lists 40 tools; the two come after `grid_tidy` and before `grid_save_view`.
- `grid_measure what=site`: with no boundary, the line names `grid_set_site` and the rooms text lines; every plot gets a line on what the coverage counts; `boundary.acres` is in the data. `what=facing` on a plan with no north names `grid_set_site` and the `north` line.
- Rooms text: the lines `plot`, `site`, `street`, `setback` and `north`; `rooms/site` refuses one it cannot read, with its line, and `rooms/plot-centred` says where a plot with no `at` was put. `raw site` is told the site has lines of its own. `grid_write_rooms` answers with the plot's line when the text writes any of the site. No new code in the record.

### 2026-11-26: more furniture kinds, a starter furniture library and items in 3D (CNT-42)

- The kinds registry holds `armchair`, `stool`, `desk`, `rug` and `plant`, in that order after
  `storage`; `grid_schedule`'s `fixtureCounts` has a count for each. The built-in `desk` and
  `armchair` entries are of kinds `desk` and `armchair` now, no longer `table` and `chair`. New
  built-in entries: `king-bed`, `bedside-table`, `coffee-table`, `stool`, `bar-stool`, `tv-unit`,
  `desk-1400`, `rug`, `rug-large` and `plant`.
- A rug (`underfoot` on its kind in the registry) is left out of `item/overlap`,
  `item/clearance-blocked`, `item/blocks-doorway`, `item/blocks-window`, the doorways a route
  finds closed, and the obstacles of `grid_measure what=use` and `what=route`.
- The OBJ and the GLB hold one object per item, `item_<id>`, after the columns. A kind's entry in
  the registry may give `solid`, the blocks it is raised as; one that gives none is raised as its
  footprint to its height.
- `item/unknown-kind`'s "needed" names the new kinds. No new code in the record.

### 2026-11-26: child-size library entries, and an item placed at its own size (CNT-43)

- `grid_place_item` takes `width`, `depth`, `height`, `clearance` and `label` for one item: they
  are written on the item beside its library name and the answer says "at the size given". A
  `name` that is no library entry but a kind (`storage`, `table`, `toilet`) places a plain item of
  that kind, and then needs width, depth and height. A typical room given any of them is refused,
  as is width without depth. New built-in entries: `wc-child`, `basin-low`, `cot`, `nap-cot`,
  `changing-table`, `coat-rail`, `coat-rail-low`. No new code in the record.

### 2026-11-26: a room or zone filled with desks or seats at a pitch in one call (CNT-44)

- New tool `grid_fill_room` (`grid edit fill`), after `grid_place_item`: `room` (a room or a zone), `name` (a library item or set), `pitch`, `aisle`, `back_to_back`, `turn`, `wall_clearance`, `door_clearance`, `count`, `group`, `label`, `replace`, `dry_run`, `correction`, `out`. Figures left out are Grid's own and listed in `guessed` (pitch the module's width, aisle 0.90 m, 0 m from the walls, 1.20 m in front of a door); with no `turn` the one that fits most is kept and the answer names the next best. It writes the modules as one group, ids `<group>-<n>` (a set's items `<group>-<n>-<m>`), and refuses a plan that already holds the group unless `replace` is true, which takes the group's earlier items out (`removed`). The data: `count`, `items`, `placed`, `asked`, `rows`, `perRow`, `turn`, `pitch`, `rowPitch`, `aisle`, `backToBack`, `wallClearance`, `doorClearance`, `area`, `perModule` (the room's area over the count), `leftOver` (`alongRows`, `acrossRows`), `givenUp` (`door`, `column`, `item`, `shape`, `checks`) and `dryRun`; a dry run writes nothing and answers without `written`. A fill where nothing fits is refused with nothing written. The tool server lists 48 tools.
- The library's typical rooms add `table-4-chairs` (1.20 × 1.80 m) and `table-6-chairs` (1.80 × 1.90 m). No new code in the record.

### 2026-11-26: fixtures and furniture written, placed, moved and taken out (CNT-45)

- New tools `grid_add_item` (name, room, against, end, from with distance, full_width, or x, y,
  turn; width, depth, height, clearance, label), `grid_move_item` (id, then a new place, turn, or
  dx and dy) and `grid_remove_item` (ids, or room). Each answers with `item`, `fits` and
  `worthALook` (`removed` for the last); 53 tools in all.
- Rooms text takes `item` lines and `raw item` (also `raw fixture`, `raw furniture`); a refusal
  of one is `rooms/item`. `grid_write_rooms` with item lines replaces the file's items, and says
  so in place of the items kept.
- Every change's answer says when an item standing against a wall that moved moved with it, and
  `drawingProblems` gains `items`: the notes on fixtures and furniture before and after, also said
  in the "To look at" line when either is not 0.
- `grid_fields`, `grid_find` and `grid_count` take `kind` `fixture` and `furniture`, with the
  fields `item kind`, `label`, `library`, `room`, `depth`, `turn` and `clearance`, and `width`,
  `height` and `rooms` for items too. `grid_set_facts` still takes the six kinds that carry facts.
- `grid_view` kind=plan lists the items drawn and gives their `boxes` (kind `fixture` or
  `furniture`). `grid_schedule` takes `of=fixtures`.
- A scan's sink, bed, table, sofa, chair, storage and appliances become items (an appliance is
  `storage`, labelled with what the scan calls it); a door the capture saw open or closed carries
  `properties.scannedOpen`. No new code in the record.

### 2026-11-26: parking bays and ramps written in rooms text and through tools (CNT-46)

- New tool `grid_place_bays`: `group` and `room`, then the module (`width` and `length`, or `kind`), and `along` (one row against that side, with `count`, `offset`, `inset`, `from`) or, without it, the room filled with rows and aisles (`aisle`, Grid's own 6 m when left out; `rows`; `from`; `count`), `numbered` and `floor`. Bays are `<group>-<k>`, numbered on from the floor's highest number unless `numbered` gives the first; placing a group again replaces its bays. It answers with how many it placed, their ids and numbers, and what Grid chose, and `bays`, `group`, `first` and `last` in the data.
- New tool `grid_add_ramp`: `from`, `to`, `width`, then `room` with `runs` and `along` (straight), `shape` helix with `at`, `radius`, `turns`, `starts` and `clockwise`, or `run` (the middle line, points as `"x,y"`); `slope`, `name`, `id` (`ramp-<n>` when left out). It answers with the rise, the length along the middle line and the slope, and `ramp`, `rise`, `length`, `slope` and `points` in the data; a ramp that does not fit its room is refused naming the room's size. The tool server lists 55 tools; the two come after `grid_remove_item` and before `grid_set_site`.
- Rooms text: the `bay`, `bays` and `ramp` lines and `raw bay`, `raw ramp`; `rooms/bay` and `rooms/ramp` refuse a line Grid cannot lay out, with its line and what the room needs. `raw` now takes `wall`, `room`, `opening`, `floor`, `stair`, `bay` or `ramp`, and `raw stall` says where a bay goes. The answer's guesses give how many bays each line placed and each ramp's rise, length and slope. The rooms grammar has a `parking` topic and the guide a car park question. No new code in the record.

### 2026-11-26: equipment items laid out in rows, with clear floor on any side (CNT-47)

- `grid_add_item` takes `repeat`, `every`, `rows`, `row_every` and `behind` to lay out rows in
  one call (ids `<id>-<n>`, or `<id>-<row>-<n>`; `placed` lists them all, `item` is the first),
  and `clear_back`, `clear_left` and `clear_right`. Still 53 tools.
- New kinds of item: `rack`, `generator`, `pump`, `tank`, `seat`, `pew`, `altar`,
  `fume-cupboard`, `lab-bench`, `safety-shower`, `kennel`, `exam-table`, `clinical-sink` (each
  also a built-in library entry of that name) and `equipment` (no entry: give width, depth,
  height and label). All are fixtures: `grid_find`, `grid_count` and `grid_schedule` take them as
  `fixture`, by `item kind`.
- Rooms text takes `row` lines and `clear back|left|right <m>` in item lines; a refusal of a row is
  `rooms/item`. The plan file's items may carry `clearSides` (`back`, `left`, `right`, metres).
- `item/clearance-blocked` is also said for the clear floor behind an item or at its left or
  right, in its own wording. No new code in the record.

### 2026-11-26: fixtures in sections, every item in the GLB and OBJ, and a room's usual fixtures in one call (CNT-48)

- `grid_add_item` with `name` a typical room (from `grid_measure what=library`) and `room`, and no
  `against`, `x` or `y`, sets out its items in that room, each where Grid's fit checks name
  nothing about it; `placed` lists the ids, `item` is the first, `fits` is false when any item
  fits nowhere and the new `notPlaced` lists those. A kind the room already holds is not added
  again. Own figures (`width`, `id`, `end` and the like) are refused with a typical room. No new
  tool: still the same count.
- The built-in library adds the typical rooms `shower-room` and `kitchen`; `grid_measure
  what=library` lists them after `bathroom` and `cloakroom`.
- `grid_view` kind=section: the section record (`planSection`) gains `items`, the cut items as
  parts of kind `item`, and `beyond` holds faces of kind `item`; `parts` and `cut` are unchanged.
  The picture draws them as `section-item`.
- `grid_view` kind=3d and kind=eye no longer say the model has no furniture: they say its
  fixtures and furniture stand as plain blocks. The tool's description says so too.
- An export's `leftOut` counts an item with no solid Grid can write as a fixture left out, with
  no code. No new code in the record.

### 2026-11-26: a stair or lift through to the roof is entered from the roof terrace (LVL-19)

- `grid_write`'s answer has a new warning, `rooms/door-carried`, naming each door carried up, with
  the floor it is written on, its new id (the floor's id in front) and the room it now leads into.
  The plan file holds the carried door like any other, and reading the plan back writes it as that
  floor's own door line.
- No new code in the record.

### 2026-11-26: sloped roofs cut in sections, dormers, and outside walls that meet the roof (LVL-20)

- `grid_view kind=section` (and `planSection`): under a sloped roof the floor states, the roof's
  cut parts follow its underside and dormers (a band 0.25 m thick, square to the slope), walls are
  cut and seen up to the top the roof leaves them, and roof edges beyond are drawn along the slope.
  `roofs[]` entries gain `shape`, `pitch` (degrees), `eaves` and `ridge` (levels of the underside)
  for a roof the floor states; `level` stays the top of the roof's cut. A room under a sloped roof
  that states no height has `height` = its highest headroom (the figure `grid_measure what=room`
  gives) and `headroom`: `[{ height, from, to }]`, the stretches across the section with at least
  each band over its floor. The `roof` note for a sloped roof now says it is drawn on its slopes.
  New `assumed` kind `wall-roof` (marked): the outside walls cut past the height they state, up to
  the roof.
- The wall rule, for every reader (`wallTopProfile`, the 3D model, the IFC, `grid_takeoff`, the
  estimate, the opening checks and the storey's height): a solid wall stated `exterior`, on its own
  floor and not round outdoor space alone, under a roof its floor states, rises to the roof's
  underside over its line. Its stated `height` is kept in the file. An opening in such a wall is
  checked against the wall's top as raised (`opening/too-tall` reads the wall's peak).
- `floors[].roof.dormers`: each `{ id, shape: "box" | "gable", at: [x, y] (the middle of its front),
  width, height (above the floor's level: a box dormer's ceiling, the top of a gable dormer's
  sides), depth? (on plan up the slope; unstated, until it meets the roof), pitch? (a gable
  dormer's own; unstated, the roof's) }`. A dormer written in any other form is refused by the
  schema, naming the field. `roomHeadroom` (the headroom bands of `grid_areas` and `grid_measure`)
  counts the floor under a dormer.
- `grid_measure what=wall`: the answer gains `cut` (`"roof"`, `"raised"` or null), `top` (the points
  where its top turns, `{ at, height }`, metres along it from its start; null when level), `low` and
  `high`, and the text says them.
- New code `floor/dormer-misplaced` (`worth-a-look`): a dormer whose front does not stand inside
  the roof on one sloped plane, higher than the roof there, or that runs back past a ridge or a hip
  or off the roof; it is left out. `floor/dormers-not-drawn` now says the dormers are drawn in
  sections and the headroom only; its `says` and `needed` changed. `opening/missing-wall`'s words for
  a wall named like the roof now say a dormer is stated in the floor's roof.
- New code `wall/under-roof` (`worth-a-look`): a solid wall on the building's outside (its sides
  worked out as outside), not stated exterior, under the roof's rectangle, whose top stops more than
  `joint` under the roof's underside somewhere along it. The line names the wall, its height, the
  underside's range over it and the largest gap.

### 2026-11-26: stairs written in rooms text and through tools (LVL-21)

- New tool `grid_add_stair`: `from` and `to` (floors, or rooms that stand for their floors), `width`, then `room`, `shape` (`straight`, `L`, `U`), `runs`, `then` and `along`, or `run` (the walking line, points as `"x,y"`); `risers`, `name` and `id` (`stair-<n>` when left out). Grid lays the walking line in the room, a landing as deep as the stair is wide at each end; an L turns on a square landing in the far corner, a U goes up one side and down the other with a short flight across the well. It answers as every change does, then with the risers, their height, the going, the pitch and the rooms at the stair's ends, and `stair` and `stairs` in the data; a stair that does not fit its room is refused naming the room's size.
- New tool `grid_change_stair`: `id`, then what changes (the same arguments; `risers` 0 leaves the count to Grid), or `remove`. The tool server lists 46 tools; the two come after `grid_set_facts` and before `grid_set_site`.
- Rooms text: the `stair` line and `raw stair`; `rooms/stair` refuses a stair line Grid cannot lay out, with its line, and `rooms/stair-end` says an end of one that lands in no room. `raw` now takes `wall`, `room`, `opening`, `floor` or `stair`. The answer's guesses give each stair's walking line and figures. The rooms grammar has a `stairs` topic. No new code in the record.

### 2026-11-26: floors copied turned, moved or scaled, and repeated so (LVL-22)

- Rooms text: `copy <floor> [with openings] [turn <deg> [clockwise]] [about x,y] [move dx,dy]
  [scale <s>]` and `repeat floors <n> from <floor> [as <first id>] [with openings] [turn <deg>
  [clockwise]] [about x,y] [move dx,dy] [scale <s>] [rise <m>]` (at most 200 floors). A turn is in
  degrees counter-clockwise unless `clockwise` follows; it is about `about`, else the middle of the
  box round the floor's rooms; the scale is about the same point and the move comes last. Ids
  count up from the floor's digits (`f00`: `f01`, `f02` ...), or from `as`. A word the copy does
  not know, a `turn` with no degrees or a repeat of more than 200 floors is refused as
  `rooms/syntax` with the form; an id the repeat would write that is already written is
  `rooms/duplicate-id`. The answer's notes say what a repeat wrote. The `floors` topic of the rooms
  grammar names the new words and a new `turned floors` topic teaches them.
- New warning `rooms/turned-roof`: a floor copied with a turn other than by quarter turns from a
  floor with a sloped roof keeps the roof as laid along the drawing's sides, and says so.

### 2026-11-26: buildings stacked on their own ground floors (LVL-23)

- New tool `grid_set_building`: `id`, then `floors` to add a building, `name`, `pad` (a length) or `floors` to change one, or `remove` (its floors stay, in no building). A floor the plan does not have, or one another building holds, is refused with nothing written. It answers as every change does, then with the building's ground floor, its storeys and its height and what it is measured from, and `building` and `buildings` in the data. The tool server lists 59 tools; it comes after `grid_change_stair` and before `grid_add_item`.
- The plan file: `buildings[].pad`, the level of the building's own ground in metres from the plan's datum (C23 widened; optional, never defaulted).
- `grid_areas`: each building in `buildings` gains `ground` (its level), `from` (`pad`, `site` or `floor`) and `storeys` (`above`, `below`), and its line says how many storeys and what its height is measured from. `grid_measure what=site` gains `buildings`, only on a plan that names some: each one's `footprint`, `why` when it has none, and its `edges`; its text lists each building and the edge it comes nearest.
- Rooms text: the building lines, refused with their line for a floor in two buildings, a floor the text does not write, a building with no floor, a word the line does not take, an `end` with nothing open, and a lone word near a kind of building. No new code in the record.

### 2026-11-26: the walk says an item far into a room by where it stands (MSG-31)

- `grid_describe length=walk`: an item against a wall that faces behind you but whose near side
  is more than 0.3 m ahead is listed under "Standing clear of the walls" (`F` in the agent form),
  not under "In the wall you stand in" (`B`). No new code in the record.

### 2026-11-26: the rules an agent must keep come first in the server's instructions (MSG-32)

- The server's instructions, on `initialize` (2024-11-05, 2025-03-26 and 2025-06-18) and on
  `server/discover` alike, hold the same paragraphs in a new order: what Grid makes, brief
  first, label and retelling, room names, the guide and schema resources, then rooms first,
  units, source of truth and the first questions. The first five fit in 2,048 characters. No
  paragraph is reworded. No new code in the record.

### 2026-11-26: Chinese, Japanese and Korean sheet text copies as itself (SHT-19)

- No new code in the record. The sheet PDF's text layer holds the unified ideograph where it used to hold a radical or compatibility form; the drawing is unchanged.

### 2026-11-26: every floor at one stated scale, and a long floor over pages (SHT-20)

- `grid_sheet` with `layout: drawing` and no `floor` draws every floor at one scale on one paper, the scale and paper every floor fits, where it drew the lowest floor alone before. `pages` lists each page with its `floor`, and `part` and `parts` when the floor is split; the new `svgs` and `pngs` list every page's files (`svg` and `png` stay the first page's), and every page's PNG comes back to look at (`image`, then `images`). The first line of the answer says how many pages there are. The new `split: true` cuts a floor too large for the paper over pages at the scale (A0 when no paper is given). A refusal for a floor too large names the floor on a plan of several and adds "or split true prints it at 1:N over K pages of A4". A plan of one floor answers as before, with `svgs` and `pngs` of its one page. No new code in the record.

### 2026-11-26: a client sheet fitted to the building's kind and size (SHT-21)

- `grid_sheet` with `layout=client` returns fewer pages for a plan with alike floors: a typical
  floor's page has the title "Typical floor" (or "Typical floor 2" and on, with several sets), its
  `floor` is the lowest of the floors it stands for, and two pages titled "Area schedule" follow
  the floors. The check layout is unchanged: one page per floor.
- The client cover's figures depend on the plan's `building` and each floor's: no figure is
  "0 bedrooms" unless the plan is a home or a block of flats. New figure labels: homes, guest
  rooms, beds, operating theatres, platforms, gates, classrooms, seats, loading doors, cells,
  parking spaces, "clear height, <room>", height to the roof, buildings and floor area ratio.
- No new code in the record.

### 2026-11-26: notes, tags, symbols, routes and sketch lines written through a tool and rooms text (SHT-22)

- New tool `grid_annotate`: one entry from `kind` (`note`, `tag`, `symbol`, `key`, `route`, `line`, `shape`, `rect`, `arc`, `text`) with `text`, `symbol`, `at` (`"x,y"`), `room`, `turn`, `points`, `category`, `radius`, `start`, `end` and `id`, or many at once in `lines`, each a rooms text line; `floor` for an entry that names none; `remove` takes entries out by id first. It answers as every change does, then with each entry placed (`<id>: <what> <where>, on floor <floor>`) and what each floor carries, and `placed`, `removed`, `annotations` and `sketch` (ids) in the data; an entry it cannot place refuses the call with nothing written, naming it (`lines[1]: ...`). The tool server lists 50 tools; it comes after `grid_place_trace` and before `grid_save_view`.
- Rooms text: the `note`, `tag`, `symbol`, `key`, `route` (or `arrow`) and `sketch line|shape|rect|arc|text` lines, and `raw note {...}` and `raw sketch {...}`; `raw` now takes `wall`, `room`, `opening`, `floor`, `stair`, `note` or `sketch`. `rooms/note` refuses a line Grid cannot place, with its line; two entries with one id are `rooms/duplicate-id`. The answer's guesses list what the lines placed, by floor. The rooms grammar has a `writing on the drawing` topic.
- A route is a sketch `line` whose last three points draw a V-shaped head at its last point (at most 0.4 m long); it is drawn and exported as every sketch line is, and `floor/sketch-drawn-only` names it as it names every sketch item. No new code in the record.

### 2026-11-26: sections and elevations on the client and check sheets (SHT-23)

- `grid_sheet` with layout client or check writes two more pages after the floors, listed in `pages` with the kinds `elevations` and `sections`. Grid chooses the section lines: A along the building's longer side and B across it, through the largest room of the lowest floor; the floor plans on the sheet mark them. The check sheet's sections page lists what the sections took that the plan does not state, and may run onto a continuation page. No new code in the record.

### 2026-11-26: claims and access notes on client sheets (SHT-24)

- `grid_sheet` checks a headline or introduction wrapped in quotes and recognizes standard claim phrases with varied spacing or hyphens. A refusal names the field and writes no PDF. On a client sheet, access shortfalls from the brief are laid out before the introduction. No new code in the record.

### 2026-11-26: a section is drawn in the technical look unless asked otherwise (VEW-60)

- `grid_view kind=section` draws in the technical look when `look` is left out, and the answer
  says `technical`. The description of `look` now names sections: it applies to plan, facade and
  section. A plan and a facade still default to working. No new code in the record.

### 2026-11-26: a gable drawn whole in elevation (VEW-61)

- `grid_view` with `kind=facade`, and `planFacade`: under a roof the floor states, an outside wall's
  face rises to the roof's underside whatever height the wall states, as a wall that states none
  does, so a gable end's face runs from the eaves to the verge and the facade's `outline` has no
  hole in the gable. A wall round outdoor space alone keeps its own top. The 3D model, the exports
  and the quantities are unchanged. No new code in the record.

### 2026-11-26: grid_view writes its picture to a file, and grid_sheet shows each page (VEW-62)

- `grid_view` takes `out`, a `.png`, `.svg` or `.pdf` name. A bare name goes into `exports/`
  beside the plan; a name with a folder is written there, inside the project. The answer's data
  gains `written` (the picture's path) and `record` (the `.view.json` beside it: `kind`, `floor`,
  `width`, `height`, `pxPerMetre` and, for a plan, `bounds` in plan metres, y up, with the rule
  from a plan point to a pixel). Both are null or absent when `out` is left out, and nothing is
  written then. `.svg` is not made for `kind` 3d or eye. The tool is now announced as one that
  writes a file (`readOnlyHint` false).
- `grid_sheet` with layout client or check answers with one small PNG per page, in page order, as
  extra images. No new code in the record.

### 2026-11-26: windows in elevation with frames, lights, sills and heads (VEW-63)

- Each window on a facade (`planFacade`, so `grid_view` with a facade and `grid draw --facade`)
  carries `window`: its `kind`, the `members` of its frame and sashes farthest first, its `lights`,
  and its `sill` and `head` (null where its wall has no room), each a rectangle in the facade's `u`
  and `z`. They are the parts the 3D view and the exports hold. Doors and doorless openings carry
  none. Two new drawing sizes in the tolerances table: `facadeSillDepth` and `facadeHeadDepth`.
  No new code in the record.

### 2026-11-26: the whole building in one GLB and one OBJ (VEW-64)

- `grid_export` with `format` `glb` or `obj` and no `floor` writes every floor of the plan into
  one file (before: the ground floor only, at height 0). The answer has two new fields: `floors`,
  the floors the file holds, lowest first, each `{ id, elevation }` with the elevation in metres
  above the ground floor's floor level, and `floorsLeftOut`, the ids of the plan's floors the file
  does not hold. For a plan of several floors the text has one line saying the same
  (`Holds all 3 floors of the plan, …` or `Holds floor "first" only, … the other 2 floors are not
  in this file: …`). In the GLB the scene's one root node is `building`, each floor a child node
  named by its id with `translation` `[0, elevation, 0]` and `extras.gridFloor` and
  `extras.gridElevation`; with a `floor`, that floor's node is the root and carries its elevation.
  A plan's site offset (HND-11) is on the root node, which `asset.extras.gridOrigin.note` names.
  The GLB's old `origin` node is gone. The OBJ marks each floor with
  `# grid-floor "<id>" elevation=<metres>`. A whole-building GLB or OBJ is named after the plan
  alone (`house.glb`). `leftOut` still counts parts that cannot be drawn, never floors. No new
  code in the record.

### 2026-11-26: the earth under the ground line in sections (VEW-65)

- `grid_view kind=section`: the section's `ground` in the data gives `earthBottom`, the level the
  earth is drawn down to, and `retaining`, the walls cut below the ground with the outside on one
  face. The ground line now stops only where the building stands through the ground, so it runs
  over a basement under the garden. The picture hatches the earth. No new code in the record.

### 2026-11-26: the ground at ground level in 3D, with the floors below it under it (VEW-66)

- `grid_view kind=3d` and the preview's 3D picture: the ground grid lies at the ground the site
  states (before, at the ground floor's level whatever the site stated), and what lies below it is
  drawn faded. The camera record is
  unchanged. No new code in the record.

### 2026-11-26: the trace image set, placed, scaled and turned by a tool, from a picture or a PDF page (VEW-67)

- New tool `grid_place_trace` (48 tools), after `grid_change_site` and before `grid_save_view`:
  `image`, `pdf_page`, `floor`, `opacity`, `at`, `rotation`, `scale`, `calibrate_from` with
  `calibrate_to` and `length`, `pin_pixels` with `pin_points`, `remove`, `out`. It keeps what a
  call does not give and answers with `referenceImage` as now stated and `trace`, the line
  `grid_view` gives on it.
- `referenceImage` (C31) takes a path ending in `.pdf` and `page` (a whole number from 1). For a
  PDF, the picture's pixels are those of the largest raster image on the page. New lines when one
  is not drawn: no such page, a page with no scanned picture, a picture stored in a kind Grid does
  not read yet (CCITT fax, JBIG2, JPEG 2000, indexed colours), or a file that is no PDF.
- `grid_preview_sync`'s 2D `drawing.svg` holds the trace image (`data-part="trace-image"`).
- The unscaled trace image's line names `grid_place_trace`.
- No new code in the record.

### 2026-11-26: room labels stay in their rooms (VEW-68)

- Plan pictures from `grid_view` lay out the labels again within a crop or tile. Room numbers stay the same across pictures of the floor. If a room has no clear place even for its number, its label waits for a closer view. No new code in the record.

### 2026-11-26: a stair's risers beyond a section's cut stand where they are (VEW-69)

- `grid_view kind=section` and `grid draw --section`: the one face a flight's risers give beyond the cut is now the risers themselves, joined, each one riser tall at its riser line, where it was a rectangle from the floor at the foot to the last tread. Seen edge-on, along the flight, it gives no line. No new code in the record.

### 2026-11-26: grid_view says which parts to be demolished are on the floor drawn (VEW-70)

- `grid_view kind=plan` on a plan with phases and more than one floor adds one line after the
  work line: "All {total} to be demolished are on this floor: …", "{here} of the {total} to be
  demolished are on this floor: …; floor "…" has {count}", or "None of the {total} to be
  demolished is on this floor: floor "…" has {count}". The work line keeps `grid_check`'s count
  for the whole plan. A plan of one floor answers as before. No new code in the record.

### 2026-11-26: pitched roof overhangs in elevations (VEW-71)

- Elevation outlines and roof lines now include a nominal 0.30 m projection at exposed pitched roof edges. Abutments stay at the building above. No new code in the record.

### 2026-11-26: a place written on a polygon room is refused (WRT-63)

- `grid_write_rooms` and `grid write`: a polygon room line that also holds `at x,y`, `<side> of
  <room>` or `inside <room> corner <c>`, before or after the points and in a unit too, is refused
  as `rooms/syntax`. For `at`, the message holds the polygon with its points moved by the `at`, in
  metres, to write in its place. No new code in the record.

### 2026-11-26: a grouped note whose rooms changed is one issue in a diff (WRT-64)

- `grid_diff` and `grid diff`: new issue code `note_changed`, between `note_added` and
  `note_gone`, for a grouped line of the drawing check (one with `each`) on both versions, of the
  same code and floor and with a part in common, that gained or lost parts. Its `message` is the
  later line's with the parts that joined and those that left by name; its `entities` are those
  parts. Such a pair was one `note_added` and one `note_gone` before. Two notes on one part each
  are still `note_added` and `note_gone`. `compareBuildings`' notes may carry `floor` and `each`,
  as `inspectPlan`'s lines do. It is the comparison's own code, not a line of the result record:
  no new code in the record.

### 2026-11-26: "opens in" and "opens out" on a door between two rooms lead with the room meant (WRT-65)

- `grid_write_rooms` and `grid write`: the `rooms/door-side` refusal of `opens in` or
  `opens out` on a `between` door lists its two `fixes` with the likely room first (out of the
  smaller room for `out`, into it for `in`, the room named second for two rooms the same size),
  and its message names that room and why. A `between` door naming a raw room is refused with
  `rooms/door-side` and both fixes where it was written before, and every refusal of a line
  naming a raw room now carries the fixes the line has. No new code in the record.

### 2026-11-26: a room cut from a corner may span a whole side (WRT-66)

- `grid_write_rooms` and `grid write` accept `inside <room> corner <c>` for a room whose width or
  depth equals the host's side there, or does with its wall; the host keeps a rectangle and one
  dividing wall. Such a size, stretched to the whole side, is listed in `guesses`
  ("'<room>' spans the whole <n> m side of '<host>' …"). The `rooms/inside-corner` refusal now
  names the width and depth under which a cut fits and the whole side's width and depth; a room
  as wide and as deep as its host is refused as filling it, and a strip whose host does not go on
  square past the side is refused with the advice to write it as a room of its own. The
  `rooms/overlap` refusal offers `inside <room> corner` to a room as wide or as deep as the other.
  No new code in the record.

### 2026-11-26: a wall from a gap says the floor it takes and how to close it (WRT-67)

- `grid_write_rooms` and `grid write`: `rooms/wall-from-gap` between two indoor rooms is also
  said when the gap is the walls line's outside thickness; only the inside thickness or one a
  line states (a room's `walls`, a `wall between` line, a `walltype`, a unit's `gap`) keeps it
  quiet. When the wall is thicker than the one the rooms would be set apart by, the warning adds
  how much thicker, the length the rooms share and the floor in the wall in m², and its fix is
  the `w x d` of either room that closes the gap, or, for rooms with no plain size, how far to
  move one. A thinner wall keeps "move a room". A wall that faces outdoor space keeps its own
  wording. No new code in the record.

### 2026-11-26: a raw line of a kind raw does not take is named, in any letter case (WRT-68)

- `grid_write_rooms` and `grid write`: a line starting `Raw` or `RAW` is answered `rooms/raw` on
  its line, no longer `rooms/syntax` "is not a word this way of writing knows". A kind raw does
  not take names that kind and the kinds raw takes (wall, room, opening or floor); a kind it does
  take written with capitals says "is read in small letters" and offers the line written in small
  letters. No new code in the record.

### 2026-11-26: a floor line's refusal names its real fault (WRT-69)

- `grid_write_rooms` and `grid write`: the `rooms/syntax` refusals of a floor line have new words. A
  number right after the id: "'0' stands where the floor's name goes, right after its id…", with
  "Write it: 'floor g level 0'" when the number can be a storey number and the line has no level.
  A quoted name after the settings: "The floor's name "Ground" is written right after its id,
  before the settings. Write it: '…'". A word with no value: "'slab' needs its value after it:
  slab <m>, the thickness of the floor it stands on, as 'slab 0.25'" (each floor word says its
  own). On a walls, doors or windows line, a known last word is "'height' needs its value after
  it. Known words: …" and `slab`, `elevation` or `level` is "'slab' is written on the floor line,
  not here: floor <id> slab <m>". Lines that were read before are read the same. No new code in
  the record.

### 2026-11-26: a part typed by the plan's default types stays typed by them when written again from rooms text (WRT-70)

- `grid_describe` with `as: "rooms"` writes `wallType`, `doorType` or `windowType` in a `raw` line
  only when the part names it in the file. `grid_write_rooms` and `grid write` keep by id only the
  types a part named, and leave out of the file a part's type and the values it gives when they
  come from `types.defaults`; the "kept" count no longer counts those parts. No new code in the
  record.

### 2026-11-26: the write answer says when the rooms were written raw (WRT-71)

- `grid_write_rooms` and `grid write`: the first line of the answer adds "(all written raw)" after
  the room count when every room was written raw, and "(<n> written raw)" when some were; a text
  with no raw room reads as before. No new code in the record.

### 2026-11-26: add a door, window or opening to a plan that already has its walls (WRT-72)

- New tool `grid_add_opening` (the tool server now lists 38): `type` (door, window or opening)
  and `room` with `side` or `between`; optional `from` and `distance`, `width`, `height`, `sill`,
  `kind`, `opens_into`, `hinged`, `seen_from`, `id`, `out`. Sizes default as rooms text's do. A
  width that does not fit, a wall that is a dividing line or curved, two rooms that share no
  wall and a taken id are refused with nothing written, the first naming the wall's free
  stretches. A door given neither `opens_into` nor a kind that needs no swing is drawn with no
  swing, and the answer says so. No new code in the record.

### 2026-11-26: phases set without hand-editing the file (WRT-73)

- Three new tools, after `grid_add_opening`: `grid_set_phase` (`phase`, and `parts` by id or
  `rooms`), `grid_start_works` (every part that states no phase becomes `existing`; one that
  states a phase keeps it) and `grid_phase_from` (`before`, `after` and `out`: one plan with
  phases from two plans, paired by id; a part that changed is `new` with its id and its old self is
  `<id>-before`, `demolished`). The first two answer as every change does; `grid_phase_from`
  answers `written`, `changed`, `counts` by phase and `kept`.
- `correction: true` on `grid_change_opening`, `grid_change_wall`, `grid_move_room_side`,
  `grid_mirror`, `grid_merge_rooms`, `grid_split_room`, `grid_add_room`, `grid_stretch`,
  `grid_square_scan` and `grid_add_opening` makes the change in place on a plan with phases,
  changing no part's phase, instead of making it the work. A mirror or turn takes what is to be
  demolished too; any other correction leaves it as it was and says so under `couldNotKeep`. `grid_mirror` takes `keep_north: true` with `how` to
  mirror the building and keep the north the plan states. The tool server now lists 41 tools.
  No new code in the record.

### 2026-11-26: set facts and room numbers through a tool and rooms text (WRT-74)

- New tool `grid_set_facts` (the tool server now lists 39), after `grid_tidy`: `set` (facts by
  name: text, a number, true or false), `unset` (names) and `number` (one room's, or `none`), on
  the parts in `parts` (ids of any kind) or picked as `grid_find` picks them (`kind`, `floor`,
  `room`, `where`), both narrowing when both are given; `out`. It answers with what changed on
  which parts and what was so already, and its data's `parts` lists each part changed. A name
  the plan spells otherwise keeps the plan's spelling; a field of Grid's (a room's `name`, `use`,
  `number`, an `area`) is refused with what sets it. A number is refused for several rooms, a
  zone and a number another room shows; stating one that moves Grid's count for other rooms
  writes them the numbers they showed, and `none` that would move them is refused.
- `grid_fields` says how facts are set, in its text and in a new `setBy` field.
- Rooms text: `number`, `dept` and `facts <name>=<value> ...` on a room line; a value in quotes
  is text, one out of quotes a number, yes or no, or text. Refused with `rooms/syntax` in a unit,
  for a fact given twice and for one with no value. No new code in the record.

### 2026-11-26: a fit-out on a base plan, written in rooms text and started by a tool (WRT-75)

- Rooms text: `base <plan>` names the base plan, from the project folder. A wall Grid works out
  whose room faces lie flush on a base wall's faces is not written; the room's boundary names
  the base wall by its id. A wall worked out that ends on one ends on the base wall's centre
  line. Refused (`rooms/base`): a door or window in a base wall, a part of the text with a base
  wall's or opening's id, a base that is not read (outside the project, missing, naming a base
  of its own, or the plan being written). Said: `rooms/base-off` (a room face near a base wall but
  not on it, with the distance), `rooms/base-partly` and `rooms/base-renamed` (a worked-out wall
  with a base id written `<id>-fit`). The write answer has a line naming the base and the base
  walls the rooms rest on; `RoomsResult.base` holds them.
- `grid write` / `grid_write_rooms`: write `base` into the plan; over a fit-out, a text on the
  same base is an ordinary rewrite, and one naming another base or none is refused with
  `rooms/phases` unless `replace`. The plan's own phases still refuse rooms text, as before.
- `grid_describe as=rooms` on a fit-out writes the `base` line and only the fit-out's own parts.
- New tool `grid_start_fit_out` (`base`, `plan`, `name`, `replace`), after `grid_phase_from`: 49
  tools. Answers `written`, `base`, `rooms`, `changed` and `toLookAt`.
- The rooms grammar has a `fit-out` topic. No new code in the result record.

### 2026-11-26: open edges and railings on outdoor rooms (WRT-76)

- Outdoor rooms can stand apart without filler rooms. Use `edge open`, `edge railing <h>` or `edge wall [<h>]` on a room line and `open <side>` on a room or unit placement. A single outside wall line accepts `virtual` or `railing`. The plan keeps railings as `railing: true` on walls, and rooms text reads those walls back. Unused wall thickness and outdoor headroom are explained in the rooms write answer. No new code in the check record.

### 2026-11-26: wide walls from rooms text and scans (WRT-77)

- A room or wall thickness can extend Grid's inferred gap limit for the
  facing rooms. Rooms at fixed positions still use the gap they leave.
  No new code in the record.

### 2026-11-25: a void adds no floor area and no floor, ceiling or skirting (ARE-16)

- `grid_areas` and `grid_describe`: a room with `void: true` is listed with its `net` and `void: true`, and is in no net, by-use, gross internal or gross external total. A floor's figures carry `voids`, its floor, which both gross figures are taken less. The rule text of the three measures says so.
- `grid_takeoff`: a void's room has `floorArea`, `ceiling` and `skirting` of 0, keeps its `wallFace`, and has `void: true` and `guard`, the metres of its edge on a dividing line or no wall plus the width of every door and doorless opening in its walls. `totals.guard` is their sum and is left out on a plan with no void. Finishes and the estimate follow, as they read the same take-off.
- The summary of a write leaves outdoor space out of "inside in all" and says how many rooms and how much floor it left out.
- No new code in the record.

### 2026-11-25: the brief's corridor width is read at the corridor's narrowest point (ARE-17)

- `grid_write_brief` and every change's brief lines: a `corridor_width` line reads the corridor's
  narrowest point, clear of fixtures, as `grid_measure what=access` does, and says "at its
  narrowest, at (x, y)". When Grid finds no two ends it falls back to the widest circle and says
  so. No new code in the record.

### 2026-11-25: routes and walks agree with the areas and the check (ARE-18)

- `grid_measure what=route` with `to=outside` follows the way-out check: across floors by the
  stairs it reads (stated stairs and stair rooms, never a lift), out only on a floor not above the
  ground. The answer has `floors` (each room's floor, in the order of `rooms`), steps of `type`
  `stair` (`width` the stated stair's, else null; never the narrowest passage), `onStairs` (metres
  along the stairs on plan, the climb left out) and `gap` (null, or `room`, `reason`
  `no outline`|`doorway`|`no line`, and `via` for a doorway) when `length` is null. The text says
  "… through the walls and 2.80 m along the stairs." and names the room and the reason in place of
  "grid_check says why". A route between rooms, and one with `width`, keep to their floor.
- `grid_describe length=walk`: a stop has `inRoom`, fixtures clear of the walls with `near`
  (`ahead`, `across`: its near side, 0 across when it is across your way); the agent form adds
  `| F <id> f +<m> X|L<m>|R<m>` to a stop that has any, and the KEY line says so. A stop where the
  walk starts with no doorway faces square to the room and its `deep` is the room's whole depth.
- `grid_describe`: an opening's side with no room is `outside` when the check reads it as an exit;
  with no door in, the line says "from outside, no door but an open side leads into …" (agent:
  "from outside across open sides into …").
- No new code in the record.

### 2026-11-25: a window below the ground is not counted as a way out (ARE-19)

- `room/no-escape-opening` now also covers a room whose outside openings were all left out for
  lying below the ground the site states (the ones `opening/below-ground` names). Its message
  and `found` say so ("... lie below the ground"), and the finding's `openings` lists those openings,
  so they can be read beside their own `opening/below-ground` notes. A room with no such opening
  keeps the earlier wording and an empty `openings`. A plan that states no ground reads as before.
  No new code in the record.

### 2026-11-25: gross figures held in order, open courtyards out of both, a building measured apart (ARE-20)

- `grid_areas`: a gross figure below one it must hold (gross internal below the net, gross external
  below gross internal or the net) is `not-proven`, and its state carries `why`, sentences that say
  which figure is short of which, by how much and why; the same sentences are in `notes`. A state
  with no reason has no `why`. An outdoor space inside the building's walls is out of gross internal
  as it was out of gross external, so a cloister's or a courtyard house's gross internal area is
  smaller than before. New argument `apart_rooms` (room ids) and, only with it, `apart`: `rooms`,
  `net`, `byFloor`, `toPartyWalls` (`grossInternal`, `grossExternal`, to the middle of each wall
  shared with the rest of the plan), `notCounted` and `state`. No new code in the record.

### 2026-11-25: a route to outside takes the nearest way out (ARE-21)

- `grid_measure what=route to=outside` answers with the way out that is shortest by walked
  length. The answer gains `exit` (the doorway's id) and `otherExits` (the other ways out,
  nearest first: `via`, `type`, `rooms`, `length`, null when not measurable), and the text a line
  "Nearest way out: …". A route between two rooms has neither field. `what=route` with `width`
  starts from the nearest way out too. No new code in the record.

### 2026-11-25: a lift shaft is counted once in net area, as a stair is (ARE-22)

- `grid_areas`: lift rooms that lie one over the other on neighbouring floors (they share at least
  half of the smaller) are one shaft. The rooms over the lowest carry `countedWith`, are in no net
  figure, no area by use and no circulation figure, and count in `overStairs`; a note says so,
  calling the shaft a lift. Lift rooms that do not line up are counted on every floor, as before.
  No new code in the record.

### 2026-11-25: a room's true width and depth in the walk (ARE-23)

- `grid_describe length=walk`: `across` and `deep` of a stop are measured along the room's own side nearest to the way you face, so they agree with the room's area. No new code in the record.

### 2026-11-25: plot coverage leaves open outdoor space out and gives both figures (ARE-24)

- `grid_measure what=site`: `coverage` and each boundary edge's `distance` are to the enclosed building
  (`coverage.openOutdoorLeftOut` says open outdoor space was left out). On a plan with open outdoor
  space, `coverageWithOpenOutdoor` (ratio, percent, covered, plot) and each edge's
  `distanceWithOpenOutdoor` give the figures with it counted; both are null when there is none. The
  text says "With the open outdoor space counted as building" and "(the enclosed building)". The brief's
  `plot_coverage` wish is measured on the enclosed building. No new code in the record.

### 2026-11-25: corridor widths measured true to the walls, quickly (ARE-25)

- `grid_measure what=access` (`corridors[].narrowest`, `at`), the brief's `corridor_width` line
  and `firm/corridor-width` give the width at the narrowest point measured to the walls and
  fixtures, not on the grid's points, so figures can rise by up to a few centimetres. A curved
  corridor gives its width across the curve where it was a few centimetres or nothing before.
  `corridors[].widest` is never less than `narrowest`. The way through a room
  (`use/passage-width`) is measured the same way, and what it is beside names only what the body
  at its narrowest point touches. Two new rows in the tolerances table: `corridorRasterAcross`
  and `corridorEndTurn`. No new code in the record.

### 2026-11-25: measures name the fixtures they leave out (ARE-26)

- `grid_measure` (`what=use`, `what=fit`, `what=access`, and `what=route` with a width) and
  `grid_areas` add one line, "Left out of this measure, so the floor they stand on is not taken
  off: …", and `fixturesLeftOut` in their data (`id`, `field`, `found`: the field that kept the item
  out and what was found there, null when grid_check holds the reason), when a fixture is left out.
  `what=use` no longer says "the room holds no fixtures" then; it says none could be measured. A
  plan with nothing left out answers as before. No new code in the record.

### 2026-11-25: one clear-width rule for doors, leaf by leaf (ARE-27)

- The clear width of a door (`use/doorway-clear-width`, `grid_measure what=access`, `firm/door-clear-width`) is measured leaf by leaf. A `double` door with `opens` is judged by that active leaf; one with no `opens` opens both leaves, each taking `useOpenLeaf`, so a 1.8 m pair leaves 1.70 m. A single door with `opens` beside a fixed panel is judged by the part that opens. A `sliding`, `pocket`, `roller` or `garage` door takes no allowance and leaves its whole hole.
- `grid_write_brief`: `door_width` takes `measure`: `clear` (left out, the default), `leaf` or `hole`. Its lines set every door against that width, the same width `grid_measure what=access` uses, and say which width they measured, with each leaf of a pair. Before, the brief set a door's hole against the figure.
- `grid_measure what=access`: each door in `doors` has `leaves` (each with `from`, `to`, `width`, `allowance`, `clear`, `active`) and `judgedBy` (`leaf`, `pair` or `hole`). An `against` entry for the person's `door_width` carries `measure`, and its line says "for its clear width" (or leaf width, or hole).
- `grid check` and `grid_check` list the person's own figures in the brief beside the plan that the drawing misses, after the report, under "The person's own figures missed". They are text lines only: the record gains no code for them.
- On a `firm/` line, `firm` carries `note`, the firm's own note on where its figure comes from (or null), and `needed` says it. No new code in the record.

### 2026-11-25: a dividing line joins two rooms and nothing else (ARE-28)

- `grid_check` and `grid check`: a virtual wall with two different rooms on its sides along any stretch is a dividing line, and along its stretches with one room only it is no way out, no open edge and no door into a space not drawn, unless the plan states its `beyond`. Plans that relied on such a stretch as their way out now get `floor/no-exit` (or `room/no-route-out`). An open edge, a virtual wall with one room all along it, leads out as before. `grid_measure what=route`, `grid describe` and the access measures read the same ways out.
- `grid write` and `grid_write`: a dividing line written from rooms text ends at the edge its two rooms share, no longer at the centre line of the wall it meets, so its `start` and `end` move by up to half that wall's thickness. Areas and room outlines are unchanged.
- `grid_measure what=route` to the outside, from a floor above the ground with no stair, lift or ramp to it: the text adds a line saying there is no way out from that floor and why (`grid check: floor/no-stair`), and `answer` carries `noStair` (`floor`, and `from`, the ground floor a stair would rise from). No new code in the record.

### 2026-11-25: rooms named outside leave both gross figures (ARE-29)

- `grid_areas` with `outside_rooms`: `grossExternal` no longer holds the named rooms' floor and
  `grossInternal` is measured with the walls round them facing outside. The rooms are still
  listed apart (`outsideRooms`). The answer to `grid write` says "N m² inside, plus M m² outdoor
  or void in K rooms (not in the inside figure)" when rooms were left out. No new code in the
  record.

### 2026-11-25: a route ends at the door of the stair room it reaches (ARE-30)

- `grid_measure what=route` takes `start` (`middle`, `door` or `farthest corner`), or `x` and `y`
  for a point on the first room's floor (not together with `start`), and `end` (`middle` or `door`).
  Left out, a route to a room whose use is `stair` or `lift` ends at its door and any other room at
  its middle; to `outside` it ends at the outside face of the door out. The answer has `startPoint`
  and `endPoint`, each `{ point: {x, y}, at }` with `at` one of `middle`, `door`, `farthest corner`,
  `given point` or `outside face of the door` (null when the length cannot be measured), and the
  text says "Walked from x, y (door) to x, y (door).". A point off the floor is refused.

### 2026-11-25: one bad taped reading keeps the others (ARE-31)

- The `taped` rows of `grid_check` and of every change's answer: an entry that cannot be read is
  a `plan/value-left-out` line at `taped[n]…` and has no row; the others keep theirs. A length
  that reaches the measuring without being a number above zero is a row with `state`
  `not-measured` and `missing` `bad-length`, never `differs`. No new code in the record.

### 2026-11-25: a wall that meets at an opening's jamb frames it (ARE-32)

- `wall/ends-in-opening` is not said of a wall whose centre line meets the other wall within `openingOverrun` (0.001 m) of the opening's jamb: it makes that jamb, though half its thickness stands beside the hole. A wall that meets anywhere else with its body in the opening is named as before. `opening/crosses-wall` and the edit commands' refusal of a new wall ending in an opening are unchanged. No new code in the record.

### 2026-11-25: a count of rooms apart from an area in a brief wish (ARE-33)

- `grid_write_brief` room wishes take `count_at_least` and `count_at_most` (whole numbers, not with
  `count`). `at_least` or `at_most` of a whole number up to 30 on a wish with `use` and no `name`,
  whose quote says no area unit, is refused with a message naming the count fields. A count line's
  `asked` reads "at least 4" and its `unit` is "rooms". No new code in the record.

### 2026-11-25: a room whose inside faces form a rectangle is read as one (ARE-34)

- Two walls in a row along a side of a room whose inner faces are within 0.2 mm of each other (`flushFaces` in the tolerances table) now show the room one face. Such a room's outline has four corners: `grid describe --for agent` writes it `WxD`, not `~WxD`; `grid_areas` gives its `size`; `grid_measure` calls it a rectangle; and `grid describe --as rooms` writes it `W x D at x,y`, not `polygon`. Faces further apart are still joined by a step. No new code in the record.

### 2026-11-25: only the floor over an open stair below comes off a level's net area (ARE-35)

- `grid_areas`: a stair or lift room only partly over the stair or lift room below it (LVL-3's
  join) no longer has `countedWith` and is in the totals: its `net` is its floor less the part over
  the open stair, and that part is added to its floor's `overStairs`, so the gross figures still
  add up. A note says it, one per room: `"<room>" on "<floor>" lies partly over the open stair
  "<room below>" on "<floor below>": only the <n> m² over it is taken off its net area, and the
  other <n> m² counts on "<floor>", the level it serves; the gross figures still hold it all.`
  ("the lift shaft" for a lift). A room wholly over the one below, to within `areaReported`, keeps
  `countedWith`, now found through rooms wholly over one another only.
- The net rule's sentence (`measures` of `net`) adds: only the part of a stair or lift room that
  lies over the one below is taken off, so a landing, or a half flight of a split level beside the
  stair below, counts on the level it serves.
- In the library, `planAreaFigures(plan).floors[].rooms[].overStair` (`area`, `floor`, `room`) on
  such a room, its `area` less that part.
- No new code in the record.

### 2026-11-25: a way in through a terrace is the entrance (ARE-36)

- `grid_describe length=walk` starts each floor at the named front, else a door into an outdoor
  space that reaches outside, else (as before) the widest door into a corridor, else the widest.
  `grid_measure what=access` reads its entrance the same way: the named front when it is a way in
  from outside, else the doors through an outdoor space, else every door out of the ground floor.
- No new code in the record.

### 2026-11-25: ground dug away in front of an opening is not below the ground (ARE-37)

- `opening/below-ground` leaves out an opening whose drawn outdoor room has its floor at or under
  the opening's foot, and a door at the foot of a ramp. Where the outdoor room's floor is above the
  foot, the finding stays and its wording names that room. No new code in the record.

### 2026-11-25: a room wish by name counts numbered names and lists the rooms counted (ARE-38)

- `grid_write_brief` and the lines `grid_check` gives for a brief: a room wish by name matches the
  name, or the name followed by a number or one letter ("Consult 1", "Consult-2", "Consult A").
  A name that only contains the stem ("Cat consult") is not counted. A count line ends its
  count with the rooms counted, `drawn 3 (Consult 1, Consult 2, Consult 3)`, at most 12 names.
  The same match serves wishes that two rooms touch. No new code in the record.

### 2026-11-25: gross internal area follows the rooms beside each wall (ARE-39)

- `grid_areas` and `grid check`: `grossInternal` takes off only the stretches of wall that face
  outside by the rooms beside them. A wall stated `exterior` with rooms on both faces is floor
  there, so the figure can be larger than before on such plans. No new code in the record.

### 2026-11-25: outdoor spaces no door reaches, and every room fails the route when nothing leads out (ARE-40)

- `room/no-door` now also reports an outdoor space (`outdoor` set) that nothing leads into; before
  it was left out. On a floor with no way out (`floor/no-exit`), each room that has some door gets a
  `room/no-route-out` line too (a room with no door keeps `room/no-door` only; outdoor spaces and
  voids get none). No new code in the record.

### 2026-11-25: taped lengths are set against the existing state (ARE-41)

- `taped` rows are measured on the existing state of a plan with phases. `grid_check` and every change's answer now agree; a length taped in a room that is new is `not-measured` with `missing: "no-room"`. No new code in the record.

### 2026-11-25: a building total with the floors that could not be measured named (ARE-42)

- `grid_areas` adds `partial` when `grossInternal` or `grossExternal` is null for the building
  but known on some floors: `partial.<measure> = { area, floors, unmeasured: [{ floor, why }] }`.
  The whole-building fields stay null, so a partial sum is never read as the building's total.
  The text line and `notes` say it too. Every failing floor is listed. No new code in the record.

### 2026-11-25: a flat entered only without a door is noted (ARE-43)

- New finding `flat/entrance-without-door`: a flat entered, from a common part, a room in no
  flat, a space not drawn or the outside, only through openings of type `opening` or open
  sides, never a door or a stair. Its thing is the flat. A flat with no way in at all still gets
  `flat/no-front-door`; the two never name the same flat.

### 2026-11-25: the brief's step line reads every change of level (ARE-44)

- `grid_write_brief` and every change's brief lines: a `step` figure also gives a missed line for
  each floor offset step between rooms (part: the opening, or the higher room along a dividing
  line) and for the entrance's step from `site.ground`. No new code in the record.

### 2026-11-25: one answer for what=route, with or without a width (ARE-45)

- `grid_measure what=route` answers with the same fields whether `width` is given or not: the route's `length`, `legs`, `steps`, `narrowestPassage`, and `code`, `figure` (`from` is `grid` with 0.9 m when no width is given), `through`, `way`, `shortest` and `narrower`. A route up or down stairs has `through: null`. The text always carries the walked length and the width lines. No new code in the record.

### 2026-11-25: a doorway an item blocks is closed for walks and routes (ARE-46)

- `grid_measure what=route` with no way through says which doorway an item closes and which item,
  and carries `answer.blocked` (`via`, `between` rooms, `by` item ids). `grid_describe` walks and
  every route, entrance and way-out reading skip such a doorway. A room whose only door is blocked
  is `room/no-route-to-exit`, not `room/without-door`. No new code in the record.

### 2026-11-25: small figures are not rounded past their verdict (ARE-47)

- `grid_measure what=access`, and the brief's lines, write a drawn length under 0.1 m to three
  decimals in metres, and "your figure of …" exactly as given in the display's unit. Larger
  figures keep their two decimals. No new code in the record.

### 2026-11-25: a wish to keep two rooms apart reads the ways between them (ARE-48)

- `grid_write_brief` and every change's brief lines: a `touch` wish at level `avoid` is missed
  when a door or open gap joins the two rooms straight, or a way through other rooms on their
  floor has open gaps only; the text names the rooms between and counts the gaps, and `parts`
  adds those rooms and openings. With a door on every way it stays met, "drawn apart, a door on
  every way between them". `must` and `should` wishes read a shared wall as before. No new code
  in the record.

### 2026-11-25: no brief reminder on a survey (ARE-49)

- `reminder` in the answer of `grid_write_rooms`, `grid write` and a scan is null for a survey: a plan whose every part is `existing`, that keeps `taped` lengths, or whose marks are all `measured` or `scanned`. No new code in the record.

### 2026-11-25: contradictory and misleading check notes fixed (ARE-50)

- `opening/size-question` is left out for a door that also has `opening/too-small-to-pass`: one note per opening. A window that is very narrow is still asked about.
- `floor/no-exit` on a floor with a door to the outside that cannot be passed says "has no door to the outside that a person can pass" and its `found` says its doors to the outside cannot be passed; the line's `also` lists the doors, which have their own notes.
- The place line, `grid_check`'s second line, reads "No place is stated, so no code figure was applied. State it in the plan as site.country, or give --country." `withoutPlace.usLines` stays in the record.
- `wall/size-question`: balustrades (solid walls under 2 m, the limit `wallBalustradeHighest`) are not counted in a floor's typical wall; a floor that states its height is the height a wall is compared with, and the note says "its floor states {height} m". No new code in the record.

### 2026-11-25: ramp lines in the take-off read cleanly (ARE-51)

- `grid_takeoff`: the text line for each ramp no longer doubles the unit and names both floors by
  name; the levels are written in the asked units. The data is unchanged. No new code in the record.

### 2026-11-25: a wrong brief line refuses only itself (ARE-52)

- `grid_write_brief` reads the brief line by line. A wrong room, touch, open or figure line, or
  a wrong footprint, is left out and returned in `refused` (`where`, `problem` and `line`, the
  line as sent); the other lines are written. Mend the refused line and send the whole brief
  again with `replace: true`. A brief with no line it can read is refused, naming each line; a
  fault in the brief as a whole (not an object, an unknown field, a wrong version) still refuses
  the call. A brief file read from disk is still read whole. No new code in the record.

### 2026-11-25: a measure between two things says when it runs through a wall (ARE-53)

- `grid_measure what=between` adds `clear` (false when the line runs through a wall) and `through`
  (the ids of the solid walls it passes, in order from the first thing) to its answer; its text
  says "overall, through wall …" rather than "clear". The things' own walls, dividing lines and
  walls passed at a door or opening are not listed. No new code in the record.

### 2026-11-25: the area answer names the phase rule when rooms are left out (ARE-54)

- `grid_areas` and `grid areas` add a note ("The phases leave … out of every total") for each room left out
  because one of its walls does not stand when it does. `PhaseClash` in the core now also carries `phase` and
  `wallPhase`. No new code in the record.

### 2026-11-25: a fit-out is taken off as a fit-out (ARE-55)

- `grid_takeoff` on a plan that names a `base`: `walls` leaves out the walls read from the base,
  and `envelope.floors` has no slab or roof, each with `why` saying they belong to the base;
  `envelope.slabs` and `envelope.roof` are null. A plan with no base answers as before. No new
  code in the record.

### 2026-11-25: a room wish meets a room by its use when the name differs (ARE-56)

- `grid_write_brief` and the brief's lines: a `rooms` wish with `name` and `use` whose name no room
  carries takes the rooms of that `use`, and its text says so. A wish with a name only answers as
  before. No new code in the record.

### 2026-11-25: the server's first line says what Grid makes (CMD-16)

- The server's instructions open with that line, on `initialize` (2024-11-05, 2025-03-26 and
  2025-06-18) and on `server/discover` alike. It names `grid_view`, `grid_areas`, `grid_export`
  and `grid_sheet`, so a host that defers tools finds Grid when asked for a plan, a picture or a
  render. No new code in the record.

### 2026-11-25: every tool answer matches its output schema (CMD-17)

- `grid_check`'s output schema no longer requires `withoutPlace`: the answer holds it only when
  no place is stated, as it always did. `grid_schedule`'s output schema is now a list of
  variants (`anyOf`), one for the grouped default and one for each `of` (rooms, openings,
  flats, doors, windows, finishes), each with the rows and totals that variant sends. The answers
  themselves are unchanged. No new code in the record.

### 2026-11-25: the first call works in any folder (CMD-18)

- 2026-11-25, CMD-18: `grid_project` (new, first of the 34 tools, no arguments) answers
  `{ folder, project, defaultPlan, defaultPlanThere, plans: [{ file, default, beside: [{ kind,
  file }] }], other, note }`. Every tool that takes `plan` now falls back to `plan.json` in the
  project folder when `grid.json` is not there; the old refusal "Pass plan: … holds no grid.json"
  is gone. When a read finds no such file it says "No plan was named, and <folder> holds no
  plan.json …". `grid_write_brief` takes `replace` (boolean) and is refused, changing nothing, when
  a brief is there and `replace` is not true. No new code in the record.

### 2026-11-25: writing into folders that do not exist yet (CMD-19)

- Tools and commands that write a file (plans, briefs, exports, pictures, sheets) make missing
  folders inside the project instead of answering with `ENOENT`. A name on the way that is a file
  is refused in one line. No new code in the record.

### 2026-11-25: a CAD, PDF or picture file is named for what it is (CMD-20)

- Every command and tool that reads a plan file recognises a DXF, DWG, IFC, PDF, PNG or JPEG file
  by its first bytes, whatever its name, and refuses it in one line naming the kind, saying Grid
  does not read it yet and pointing to `grid write` (rooms text) or, for a picture, `referenceImage`.
  No new code in the record.

### 2026-11-25: a wrong room id is answered with the nearest ids (CMD-21)

- The refusal for an unknown room, wall, opening or crop part now reads "Its nearest rooms: ..."
  (or walls, or doors, windows and openings): up to five ids ranked by nearness, a known id that
  holds the one sent first, then "and N more". An unknown floor also names the nearest floor
  when one is near. No new code in the record.

### 2026-11-25: figures in structured data are rounded, and a compact data mode (CMD-22)

- Every number in `structuredContent` is rounded once, at the edge of the answer: lengths to the
  millimetre, areas to 0.01 m², halves away from zero after the arithmetic's noise is taken
  off. Whole numbers, latitude and longitude, and figures under 0.001 are not rounded. The text
  of an answer is unchanged.
- `grid_areas`, `grid_takeoff` and `grid_schedule` take a new argument `data`: `full` (the
  default) or `compact`, which puts the label, single figures and totals first and leaves out
  null and empty values, except keys the output schema requires.
- No new code in the record.

### 2026-11-25: the roof the plan states is named in grid_view's text and answers (CMD-23)

- `grid_view`'s description says the 3d model and the facade draw the roof each floor states
  (flat, mono-pitch, gable or hip), and flat only where none is stated. Its 3d answer names each
  stated roof with its pitch or ridge, drawn or hidden (hidden, it says `roof=show` draws it). Its
  facade answer gains one sentence naming the stated roof, or saying the plan states none. No new
  code in the record.

### 2026-11-25: one id rule for rooms text, every tool and every option (CMD-24)

- `rooms/bad-id` names a plain id to write (`such as 'living'`) and, for a room or a floor, the
  line that keeps its name (`room living "客厅"`).
- `grid_describe as=rooms` of a plan whose ids have letters with no plain form writes plain ids
  (a room's from its use, `living`, `bedroom-2`; a wall's from its rooms', `w-living-bedroom`),
  says which id became which in a comment line, and stays based on the plan as the file holds it:
  pass it to `grid_write_rooms` as it is and the plan has plain ids.
- A tool refusing an id argument with such letters says to do that.
- `grid_view`'s `camera` and the preview record take the plan's own ids as the plan holds them,
  ids written before ids were plain included.
- Every id argument's schema `pattern` is the one rule's (`ID_PATTERN` in `types/planText.ts`),
  unchanged: `^[A-Za-z0-9._-]{1,64}$`.
- No new code in the record.

### 2026-11-25: no picture bytes on a terminal (CMD-25)

- No new code in the record. `grid draw` is a command, not a tool: the refusal is a usage error
  (exit 2) naming `--out`.

### 2026-11-25: exports in one encoding, named from the plan, the same twice (CMD-26)

- `grid_export` and `grid export` write IFC names with `\X4\` for characters beyond the BMP; the
  IFC project is the plan's `name`, else its `title`, else the file's name; the building is the
  plan's one named building, else the plan's name. `IFCDOOR` and `IFCWINDOW` carry `Tag` = the
  opening's id and `Pset_DoorCommon` / `Pset_WindowCommon` (`Reference`, `IsExternal`). The
  time stamp follows `--date`, else `SOURCE_DATE_EPOCH`. No new code in the record.

### 2026-11-25: grid draw takes the picture format from --out (CMD-27)

- No new code in the record. `grid draw --out <file>.png` is a PNG for a floor plan, a facade and a
  section, with `--scale` allowed; a clash between the ending and `--png` or `--3d` is a usage
  error naming both. A PNG is still never written to a terminal.

### 2026-11-25: the guide says a word that is not a use is refused by rooms text (CMD-28)

- `grid://guide` and `docs/agent-guide.md`: the section on which word is the use says that
  `kennel`, or any word not in the table, is refused by rooms text (`rooms/unknown-use`) with
  the list of uses, and nothing is written. No new code in the record.

### 2026-11-25: small protocol and packaging slips (CMD-29)

- `serverInfo.version` is Grid's version, not "1"; `grid_export` answers `gridVersion`.
- A request line over 1 MiB is answered with its own `id` when the line's top level names one.
- A refusal for a path outside the project no longer names the project folder's place on the disk.
- `grid_measure` what=route takes `from` (as `room`) and what=narrow takes `width` (as `under`);
  two different values for one are refused.
- No new code in the record.

### 2026-11-25: names and file permissions are guarded (CMD-30)

- Tool arguments that are not ids are read in NFC, and `grid_find`, `grid_count` and
  `grid_fields` compare text in NFC, so a decomposed letter in a call or in an older plan still
  matches.
- An argument holding an invisible character (U+200B, U+2060 to U+2064, U+00AD, U+FEFF inside the
  text, the Hangul fillers, tag characters and the like; ZWJ and ZWNJ stay allowed) is refused:
  `<arg> holds a control, direction or invisible character.` A plan file with one in a name or an
  id is refused when read: `holds an invisible character (U+200B), which can hide text or make one
  name look like another`.
- The answers of `grid_write_rooms` and of the tools that change the plan add at most three lines
  for names the plan did not have before: `The name of a room, "<name>", reads as an instruction
  or as a claim about the plan. …` or `The name of a room, "<name>", may hold a person's name. …
  ("<plan>.occupancy.json").` Nothing is refused for them; the data is unchanged.
- A read-only plan is refused before the change is worked out: `<plan> was not written: it is
  read-only, so Grid leaves it as it is.` from `grid_write_rooms` (rooms text or a scan), and
  `Can't write "<plan>": it is read-only, so Grid leaves it as it is` from the edits.
- No new code in the record.

### 2026-11-25: the comparison by phase judges its issues by what the work does (CMD-31)

- `grid_diff` and `grid diff` with `since: "phase"`: a `door_joins_other_rooms` issue is left out
  when every room the door no longer joins is one the work takes out, each taken by a room the
  work builds. A door that comes to join the outside, floor not drawn or a room that stood before
  the work is still one. New comparison issue code `window_between_rooms` (by phase only, after
  the doors): a window in both states that had a room on one side at most before the work and
  stands between two rooms after it; its entities are the window and the two rooms. Comparing
  with a marker or git is unchanged. `compareBuildings` takes `work: true` for this. No new code
  in the record.

### 2026-11-25: grid diff's floor is strict and narrows the answer (CMD-32)

- `grid_diff` with `floor` narrows `rooms`, `changes`, `stayed` and `movedWith` to that floor, in
  the text and the data, as well as the picture. The data has two new fields: `floor` (the floor
  asked for, or null) and `otherFloors` (the change lines left out, 0 without a floor). The text's
  change heading reads `Changes on floor "<id>" (<n> of <m>; <k> on other floors or about none,
  left out):`. `issues`, `verdict` and `scope` stay whole. No new code in the record.

### 2026-11-25: a scan of several rooms with no floor outlines (CMD-33)

- `grid_write_rooms` with a scan with no floor outlines answers a room for each closed ring of wall
  faces (`rooms`, each `from: "wall faces"`), and `leftOut` names the faces that close round no
  room by their scan ids. With several rooms on a storey, the room holding its longest face keeps
  the storey's scan key in `ids`; each other is keyed `<key>/<its longest face's id>`. The
  `scan/not-closed` refusal stays for a scan where no room closes. No new code in the record.

### 2026-11-25: items that leave their room, and columns that stand in items or each other (CNT-21)

- Three new codes in the record, all warnings: `item/leaves-room` (the item and the room, with
  the floor outside it in m²), `plan/column-in-item` and `plan/column-overlap` (both parts, with
  how far one reaches into the other, in `hits`). A new tolerance, `itemLeavesRoom` (0.005 m²). An
  item in a wall's body is still `item/into-wall` only. A column against or in a wall is not named.

### 2026-11-25: curved walls no longer break the gross internal area or the room edits (CNT-22)

- `grid_areas`, `grid_sheet` and every answer that gives a gross internal area: a floor whose
  outside walls are curved gets its gross internal area where it was often `null` before. A floor
  whose walls cannot be cut or joined says why as "the outer walls could not be cut from the floor:
  their shapes are too close to tell apart" or "the walls could not be joined: their shapes are too
  close to tell apart" (`issue.part.notJoined` has no `{error}` any more), never with the polygon
  library's message.
- `grid_merge_rooms` is refused for a curved wall only when it is the wall the two rooms share; a
  curved wall round either room, or elsewhere on the floor, is kept as it is, and the merge no
  longer fails with "something went wrong inside Grid". The edits that seat openings again
  (`grid_move_room_side`, `grid_stretch`, `grid_square_scan`) leave an opening on a curved wall they
  do not change where it is, also one kept from a room's face. No new code in the record.

### 2026-11-25: use indicators on a plan with thousands of items (CNT-23)

- `grid_measure what=use` answers in about a second of work for a room on a plan with 2,000 items
  elsewhere, and in a few seconds for a room that holds them. Only the fixtures in or against the
  room are measured against; the answer is unchanged. No new code in the record.

### 2026-11-25: grid_count groups a figure as it is printed (CNT-24)

- `grid_count` with `by` set to a number groups it at its printed precision: areas to 0.01 m²,
  lengths to the millimetre, other numbers as before. A group's `value` is that rounded figure;
  `sums` still add the true values. No new code in the record.

### 2026-11-25: a building with curved walls is checked and drawn much faster (CNT-25)

- Every tool that checks, measures or draws a plan answers a plan with curved walls, or with many
  floors, sooner; what it answers is unchanged. No new code in the record.

### 2026-11-25: garden and boundary walls read as landscape, not building (CNT-26)

- On a floor that has rooms, a wall no room lists, with no room just past either face, standing
  in no outdoor space and rising through no other floor, is loose; loose walls that touch are one
  group, and a group is landscape when it touches no wall of the building, touches it at one place
  and closes no ring of its own, or closes a ring round rooms. Walls that close a space against
  the building at two places or more stay the building's (floor no room claims). A landscape wall
  is left out of the
  spaces the walls enclose, so `grid_areas` (net, gross internal, gross external, unclaimed
  floor), the slabs and roofs in `grid_takeoff` and the exports, the outline, the section and
  the storey heights no longer count it, and a ring of such walls encloses no floor
  (`floor/unclaimed` no longer names a plot inside one). Its exposure is `detached` whatever kind
  it states, so it is no outside wall in the drawing, the 3D view, the DXF and the IFC. The
  drawing's walls carry `landscape: true` and the key "Garden or boundary wall". `grid_takeoff`'s
  `walls` has a run of kind `garden` for these walls, and they are in no other run. A floor with
  no rooms reads as before. No new code in the record.

### 2026-11-25: one rule for counting the rooms the net area counts (CNT-27)

- `grid_count`: rooms are counted as `grid_areas`' net counts them. A stair or lift room over the
  lowest room of its shaft, a void and an outdoor space are in no group and no total, as a zone
  already was; `notCounted` lists each (`id`, `floor`, `why`: `zone`, `shaft`, `void`, `outdoor`,
  and `with`, the room a shaft room is counted with) and the text names them. A room's `area` sum
  is the net. New argument `stairs`: `once` (the default) or `per floor`, which counts each
  floor's stair and lift rooms with their areas and says the sum then holds them on every floor;
  the answer gives `stairs`. A room's area is found by its floor and id.
- `grid_schedule of=rooms`: a row in no total carries `notCounted` (`why`, and `with` for a shaft
  room), the text says `in no total: …` on it, and the CSV gains a `not in totals` column when a
  row has one. Each floor's and the whole schedule's `rooms` count the rows that count, so the
  rows that count add up to the totals. "1 room", not "1 rooms".
- `grid_areas`: a void says it is in no figure in the text, and its CSV `counted` cell is `void`
  (it was `inside`); a lift room over a lift says `the lift it rises from` and `with the lift
  below`.
- The brief: a count of rooms by name or use counts a stair or lift shaft once, and says so.
- `grid_compare`: an option's `rooms` counts rooms as `grid_count` does. The verdict of every
  change (and `grid_compare` of a plan changed in place) counts a shaft that was added, taken out
  or changed in size once, on the floor it rises from.
- No new code in the record.

### 2026-11-25: a straight wall that ends on a curved wall meets it (CNT-28)

- `grid_check`, `grid check` and `grid tidy` no longer give `wall/overrun` for a straight wall
  whose free end lies on a curved wall. The wall faults now trace rooms a sound curved wall
  bounds: a straight wall in them may be given `wall/overrun`, `wall/gap`, `wall/short` (at a
  corner of two straight walls), `wall/crosses-room` or `wall/stands-in-room` as in any room. An
  overrun whose corner is with a curved wall names it among the fault's `walls`, and its fix and
  message never move the curved wall.
- No new code in the record.

### 2026-11-25: a low seat before floor-to-ceiling glass is not a blocked window (CNT-29)

- `item/blocks-window` and `use/window-blocked` judge a window against the glass left clear above the item, with a new limit `windowGlassKept` (1.2 m) beside `useApproachDepth`. No new code in the record.

### 2026-11-25: straight walls join curved walls at the curve's face (CNT-30)

- The plan drawing, `grid draw`, `grid sheet`, the previews and the exports give a straight wall
  that meets a curved wall corner points on the curve's faces: the straight wall's and the curved
  wall's shapes share their end points. A partition ending on a curved wall's centre line, the
  curve's furthest point included, is joined to it and cut back to its face.
- No new code in the record.

### 2026-11-25: the estimate words every use, reads back its own rate card and measures roofs, walls and floors as built (CNT-31)

- `grid_takeoff for=estimate`: new lines `ridge`, `eaves`, `verge` and `hip` (m, assumed, with `floors`) for the sloped roofs the floors state. `roof` is on the slope where a floor states a sloped roof (its `what` reads "Roof, on its slope, …" with each floor's shape and pitch), and none is laid where the plan states more of the building above, as `grid_takeoff` does.
- `wall:<kind>:<thickness>` and `wall-type:<id>:<thickness>` lines are the walls' lengths between the faces of the walls they meet (the centre line at a corner), so interior walls and partitions that butt into others come out shorter than before. `upper_floor` takes off each slab opening over a stair, a stair room, a lift or a ramp; `slab`, `upper_floor` and `roof` come from the same envelope as the take-off, so an open outdoor space has none, and `ceiling` leaves it out.
- A rates file's key is a word in small letters (now with `-`, as in `wall-type`), then anything after a colon, up to 200 characters: every key the rate card writes is taken. No new code in the record.

### 2026-11-25: a curved wall placed by its face stays as taped, and a taped corner on a curve is a corner (CNT-32)

- `grid_check`, `grid check` and every change's answer: a taped corner (`from`, `to`) naming a
  curved wall is now measured (`agrees` or `differs`, with `drawn`) instead of `not-measured` with
  `no-corner`, unless the two walls do not meet or meet at two corners the order does not tell
  apart. A wall named twice in a corner (`["c", "c"]`) still makes no corner. A taped side along
  a curved wall (`wall`) counts only the outline round that wall's own stretch of its circle.
- A curved wall placed by its face keeps its `start` and `end` as written through `grid write`,
  `grid_write_rooms`, `describe --as rooms` and the edits that re-read the plan.
- No new code in the record.

### 2026-11-25: a column on a room line comes off every room it stands in (CNT-33)

- `grid_areas`, `grid_describe`, `grid_check`: a column is clipped to every room on its floor it overlaps, and each of those rooms lists it under `columns` with its own share. The shares add up to the column's floor inside the rooms. A column wholly inside one room measures as before.
- No new code in the record.

### 2026-11-25: wall faces under a gable are measured under the roof in the estimate and wall-type totals (CNT-34)

- `grid_takeoff for=estimate` has `wall_gable` and `external_finish_gable` lines (m², not assumed),
  only where a roof cuts a wall; the `wall:`, `wall-type:` and `external_finish` lines take the rest.
  Each wall-type run in `grid_takeoff` has `gable` (inside `face`, which is now under the roof), and
  each room's take-off has `gable` (inside `wallFace`). No new code in the record.

### 2026-11-25: a demolished and a new opening in the same place are no overlap when written (CNT-35)

- `rooms/openings-overlap` now reads a plan that states a phase once before the work and once
  after it, so a demolished opening and a new one that share a stretch of a wall are not a clash;
  a plan with no phase is checked as before. No new code in the record.

### 2026-11-25: dividing lines and walls on angled shared sides (CNT-36)

- `grid_write_rooms` and `grid write`: two room faces that run the opposite way face each other
  when their distance apart changes by no more than 0.02 m along the shorter (`roomsFaceSkew`),
  so rooms written to the centimetre on an angled side share it: a dividing line, an inside wall
  or the gap's refusals apply there as on a square side, where before each room got its own
  outside wall across it. Rooms opened to each other (`open` or a `virtual` wall line) that share
  no side are refused with `rooms/no-shared-wall`, the code a door between such rooms has, with
  both rooms and the rooms each shares a side with; before, the line was ignored. The check reads
  two walls of one side of a room whose directions differ by a sine below 0.001
  (`writtenParallel`) as parallel, so an angled side written to a tenth of a millimetre is traced
  as a square one is. No new code in the record.

### 2026-11-25: a part floor is said as a set-back, not as a floor out of line (LVL-10)

- New code `floor/set-back` (`worth-a-look`, on the floor): a floor wholly inside the floors one
  level below, with nothing reaching past them. Its message names each side it sits back on
  (north, east, south, west) and by how much, the sides it lines up with, its box and the box of
  the floor below, and ends with the same fix as `floor/out-of-line`. Such a floor no longer gets
  `floor/out-of-line`. Neither is given for a floor marked `overhang: "meant"`.
- `floor/out-of-line` calls a stretch "all round" only when it goes round the floor; a strip
  along one side is named by its side and how far it reaches toward it.

### 2026-11-25: a split level is said once, and each floor is set against what lies under it (LVL-11)

- New code `floor/split-level` (`worth-a-look`, on the floor): one line for the whole plan, on its
  first half level, naming each floor that stands a half level up beside a lower floor of its
  building with no floor under it, how far up and on which side (north, east, south or west) of
  the floor it steps from (the first three, the rest counted). A half level marked
  `overhang: "meant"` is left out of it, and no line is given when every one is. Such a floor gets
  no `floor/out-of-line` or `floor/set-back`.
- `floor/out-of-line` and `floor/set-back` now set a floor against the floors of its own building
  (each building in `buildings`, and the floors none names together) that stand below it, by their
  floor levels when a floor states its `elevation` (else by `level`), and that lie under its
  outline by more than a wall they share; a floor covered by a nearer one is left out. The line
  names those floors. A floor with nothing under it that is no half level is set against the
  floors of its building at the nearest level below it, as before.

### 2026-11-25: courtyards open to the sky, and canopies roofed (LVL-12)

- `floor/unclaimed` is no longer said for floor open to the sky: a space no room claims that a
  window in a room's wall looks into, or whose greater part lies over an unroofed outdoor space
  (or such open floor) on the floor below. A wall beside it reads `exterior` in every exposure
  (2D, 3D, DXF layers, IFC `IsExternal`), and the slabs and roofs (`grid_measure`'s take-off, the
  3D, the IFC, the section) leave it out. The areas still count it as floor no room claims.
- An outdoor `courtyard` or `light-well` with no roof, above the lowest level and over open sky
  below, has no slab under it; other outdoor kinds above the lowest level keep theirs.
- `grid_write_rooms` and `grid write`: a wall rooms text works out between a room and an outdoor space
  is `exterior`, and a room placed beside one is set off by the outside thickness when no line
  states it. Rooms placed after it move by the difference.
- A floor whose only roofed part is outdoor space (a canopy) has a roof: at the space's `height`,
  else its tallest column's, else the storey's. No new code in the record.

### 2026-11-25: no assumed roof under the ground or over a terrace's walls (LVL-13)

- `grid_takeoff`'s roof lines, the section's `roofs` and parts, the 3D, the GLB and the IFC
  (`IfcRoof`) have no assumed flat roof over a floor whose roof's top would be at or under the
  ground (`site.ground`, else 0), and none over the stretches of wall that bound unroofed outdoor
  space and no room. The roof area and the section's notes change with them. A floor's stated
  `roof` is unchanged. No new code in the record.

### 2026-11-25: a floor above the ground with no stair is a finding (LVL-14)

- New finding `floor/no-stair` (rule `floor-has-exit`), whose thing is the floor: a floor above
  the ground, in a plan that draws a ground floor, with a room that is not a void, where no room is
  used as a `stair` or a `lift` and no stair or ramp in the plan's `stairs` or `ramps` has the
  floor as its `from` or `to`. Its `fix` is the rooms-text line that adds a stair room on the
  ground floor rising `through` the floor, or a stair stated from the ground floor to it; the
  line's `values` carry `floorId` and `belowId`. The core's finding carries `stairFrom`, the ground
  floor's id.
- On such a floor, `floor/not-checked-no-stairs` is no longer listed beside the finding; the
  coverage of "Every room has a route to a way out" still skips its rooms, and `floor-has-exit` now
  counts the floor as looked at. A floor with a stair room that no stair room below lines up with
  keeps its `floor/not-checked-no-stairs` line.
- The answer of `grid write` and `grid_write_rooms` has one more line per such floor, after the
  drawing problems, naming it with `floor/no-stair` and the line that adds a stair.

### 2026-11-25: roofs worked out from the floors' elevations, not their order (LVL-15)

- `grid_view` (its sections, facades and 3D), `grid_takeoff` and every export read roofs from the
  envelope, which now takes off every floor whose floor level stands higher (by more than
  `sameFloorLevel`), lowest first, instead of only the floors on the next `level`. A plan whose
  floors stack in order gives the same roofs as before.
- A roof's `under`, in the library's `planEnvelope`, lists the floors that took a part of it off,
  rather than every floor on the next level. A floor above whose outline cannot be worked out
  makes a roof unknown only when its walls stand over that floor's outline.
- A flat roof's `bottom`, on a floor that shares its level with another and states no `height`,
  is its floor level plus its own tallest wall.
- No new code in the record.

### 2026-11-25: copied and through floors keep everything they copy (LVL-16)

- `grid_write`'s answer has a new warning, `rooms/copy-no-openings`: the floors copied without
  `with openings` that hold no opening of their own, by the floor they copy, in one line.
- `rooms/id-changed` now says the first floor that writes an id keeps it: `'bath' is kept on floor
  'ground' and is 'first-bath' on floor 'first'`, and lists at most three other floors per id and
  ten ids, counting the rest. Ids written this way differ from before on the first floor that
  writes them (`bath`, was `ground-bath`); flats placed on several floors likewise keep their label
  on the first.
- A floor copied from another now carries `outline`, `roof`, `parapet`, `homes` and `parking` in
  the plan file, and an opening between two rooms that both rise `through` floors is on each of
  those floors, with the floor's id in front of its id.
- No new code in the record.

### 2026-11-25: a door onto a floor much higher than its own is not a way through (LVL-17)

- New finding `opening/between-levels` (rule `door-leads-somewhere`): a door or doorless opening
  between two rooms of one storey whose `floorOffset`s differ by more than `passableRise` (0.3 m),
  neither room used as a `stair`. The thing is the opening; `also` holds both rooms, the lower
  first. The report's finding carries `levels` (`lower` and `upper`, each `room` and `at` in m from
  the storey's floor, and `rise`). The opening is not a way through: the way-out check and
  `grid_measure` no longer route through it, so a room whose only door it is gets
  `room/no-route-out`, never `room/no-door`.
- New limit `passableRise` in the tolerances table.

### 2026-11-25: a storey under 2 m and a stair or lift door under 1.8 m are questioned (LVL-18)

- `floor/size-question` is now asked about a floor whose stated `height` is under `storeyLowest`
  (2 m; a floor with a `roof` keeps `wallLowest`), and about a floor with a higher `level` over it,
  no `height` and no `roof`, whose tallest solid wall (outdoor and garden walls left
  out) is under it. Its line's wording is now "{thing} has a height that may not be meant".
- `opening/size-question` is now asked about a door or doorless opening on a wall of a room used
  as a `stair` or a `lift` lower than `stairDoorLowest` (1.8 m); the message names that room.
- The fix of `opening/too-tall` and the refusal `rooms/opening-too-high` say to raise the wall
  (or the floor's height and the elevation of any floor over it) if the storey is taller, before
  lowering the opening; under `storeyLowest` the refusal says the walls are lower than a storey.
- New limits `storeyLowest` and `stairDoorLowest` in the tolerances table. No new code in the record.

### 2026-11-25: every seen mark Grid writes is read back (MSG-19)

- `grid_check` and `grid check`: `marksProblem` and the line "The seen marks were not all read"
  now also appear when only some marks were unreadable; the readable marks still set their
  notes as seen. `grid_mark_seen` refuses, as before, to write over a file with marks Grid
  cannot read, and refuses to answer "Marked" for a mark it cannot read back.
- No new code in the record.

### 2026-11-25: a plan with one bad note, sketch item or trace image still reads (MSG-20)

- `loadPlan` no longer refuses a plan for its trace image. A `referenceImage.path` that leads out of the project folder (another folder, `..`, an absolute path, a web or `javascript:` address, a link out of the folder), that does not end in `.png`, `.jpg` or `.jpeg`, or that names a picture not in the folder yet is never followed. `grid check` and `grid_check` give one new `plan/trace-left-out` line (`left-out`, about the plan, at `referenceImage.path`) whose message says the path and why, and the folder for a refused path; a picture's answer (`grid_view`, `grid draw`) says why it is not drawn. The plan file keeps `referenceImage` as written, so a change written back loses nothing.
- A note's or a sketch item's text, a fact's name or value, and the trace image's path that break the text rule (too long, a line break, a control or direction character) no longer refuse the plan: the reader leaves out that note, sketch item or fact alone, or the trace image, with one `plan/value-left-out` line at its place. The names and ids of walls, rooms, openings, floors and the other building parts are still refused, as before.
- Every list of the plan the reader does not read part by part (`annotations`, `sketch`, `stairs`, `views`, `flats`, `columns` and the like) loses only its entries that cannot be read, each with its own `plan/value-left-out` line at its place in the file (`sketch[4].points`). Before, the whole list was left out in one line.

### 2026-11-25: a mirrored plan written rooms first diffs as a mirror (MSG-21)

- `grid_diff` of a plan written rooms first that is the earlier one mirrored answers `issues: []`
  and every room `unchanged`, with the mirror said first. The comparison's mirrored copy of the
  earlier plan now prints each room's boundary again for its new order, as the mirror edit does,
  so no room reads as `room/derived-edited`; a room already edited by hand before the mirror
  still does.
- No new code in the record.

### 2026-11-25: floor names, ids and use words in other languages (MSG-22)

- `grid_write_rooms` warns `rooms/id-folded` when it wrote an id in plain letters, naming each
  (`'baño' is 'bano'`): use the plain id in later calls. It refuses `rooms/bad-id` for an id with
  a letter that has no plain form, on its line. These are rooms text codes, not record codes.
- Every tool reads an id argument with accents in plain letters: `room: "baño"` reaches `bano`.
- The `use` arguments of `grid_merge_rooms`, `grid_split_room`, `grid_add_room` and
  `grid_rename_room`, and a brief room's `use`, take a word that plainly means a use in the
  person's language (`cocina`, `Flur`, `卫生间`) and keep the use it means; their schemas list no
  closed set of words any more. An unknown word is refused with the uses.
- `language` takes a region tag (`es-MX`); its schema lists no closed set of words any more.
- A record, a description, a drawing, a view or a sheet in Spanish names the floor of a plan with
  no floor list "Planta baja", where it said "Ground floor". In the record this is the one value
  that differs by language: it is Grid's own word, not the plan's (`values`, `docs/result-contract.md`).
- No new code in the record.

### 2026-11-25: grid diff pairs rooms by where they stand first, also in a rewrite (MSG-23)

- `grid_diff` (and the verdict every change answers with) pairs rooms in this order: the same
  walls or the same size in the same place; then the same id; then, under any ids, two rooms on
  one floor that share at least three quarters of the larger one's floor (`diffRoomOverlapShare`),
  read as one room reshaped; and, in two plans written rooms first, the same name last. There, a
  room keeps its id or name only for a room that shares at least half of the smaller one's floor
  (`diffRoomKeptShare`); before, the id came first and was trusted wherever the room stood. A room
  paired by place under another id says it in its line (`"Bed 1" (id "bed1" → "bed3") renamed
  "Bed 3"`), and its `idBefore` is set. No new code in the record, no new field.

### 2026-11-25: Grid's printed words in any language, supplied by the agent (MSG-24)

- New tool `grid_words` (after `grid_write_brief`): with `language` and `output` (`drawing`,
  `sheet`, `check`, `describe`) it lists the keys that output prints for this plan, each with its
  English wording, placeholders and current word, and writes nothing; with `words` (a map from key
  to wording) it checks each word against the English key's placeholders, refuses a bad one by
  name with none written, and writes them into `display.words[language]`; `plan_language` and
  `decimal` set the plan's display. 37 tools.
- `language` on `grid_check`, `grid_describe`, `grid_view`, `grid_sheet` and `grid_export`, and
  `--lang`, take any BCP-47 tag, read as its primary language; a word that is no tag is refused.
- An answer that printed some of Grid's words in a language with no word for them ends with one
  line saying how many and that `grid_words` gives them.
- A plan word the reader cannot take (a key Grid does not have, a placeholder that differs from
  the English key's) is a reading line at `display.words.<language>.<key>`; no new code in the record.
- New message key `floor.ground`, the name of the floor a plan with no floor list stands on.

### 2026-11-25: grid_diff between two versions lists a part whose phase changed (MSG-25)

- `grid_diff` with `since` a marker or `git`: a wall, opening or room whose phase (existing,
  demolished, new) changed is a change line, `<part> now <phase> (was <phase>)`, with the part in
  `entities`, and is among the walls, openings or rooms the picture marks as changed. A wall's
  phase is one of its own figures, so a plan written rooms first lists it too. An opening that
  states no phase follows its wall and has no line of its own. `since: "phase"` answers as before.
  No new field and no new code in the record.

### 2026-11-25: a curved wall that changed is never the same building (MSG-26)

- `grid_diff` and `grid diff`: two curved walls stand in the same place only when their centres
  do too, once the drawing is moved; the shifted origin is taken from the curves' full extent; a
  curved wall's centre moves with its ends when the earlier plan is laid on the later one, and a
  wall drawn the other way round turns the other way, so it is no change. A room whose floor
  changed names the curved walls on its outline whose radius changed (`walls` in its record), and
  a curved wall's change line says `radius {before} → {after} m` instead of `reshaped`. A curved
  wall is never taken as a piece of a straight one. No new code in the record.

### 2026-11-25: walls paired by their line, the massing and the site compared (MSG-27)

- `grid_diff`'s data gains `massing`: `lines` (each change to the massing or the site, also among
  `changes`), `figures` (`grossExternal`, `plot`, `coverage`, `far`, `homes`, `parking`, each
  `{ before, after }`, and `edges`, each `{ edge, name, before, after }`) and `sideBySide` (the
  sentence the verdict ends with, or null). `grid_compare`'s comparisons gain the same `massing`,
  its lines in the verdict.
- In the library, `compareBuildings(...).marks.stretches` lists the stretches a wall in both
  versions gained (`added`, on the later wall) or lost (`removed`, on the aligned earlier wall),
  `{ wall, kind, from, to, thickness }`; such a wall is no longer in `marks.changed.walls` for its
  length alone. A wall whose later centre line left its earlier thickness is in both
  `marks.removed.walls` and `marks.added.walls`. `marks.changed.openings` holds only the openings
  a change line or `movedWith` names. A room merged into another is not in `marks.removed.rooms`,
  and the room it went into is labelled with its sum. `compareBuildings(...).massing` and
  `compareMassing` give the massing and the site. `alignPlans` pairs walls left free along the
  line they share, and cuts several walls of one line as the later version cuts them (listed in
  `redrawn`).
- No new code in the record.

### 2026-11-25: an opening moved to another wall says so (MSG-28)

- `grid_diff`'s change line for an opening moved to another wall reads `moved from wall {from},
  between {sides}, to wall {to}, between {sides}` after its other changes, with no distance along
  its wall and no hinge or swing words, and its `rooms` are the rooms on both walls that are in
  the later plan. An opening whose own wall was replaced keeps its words (stayed where it was,
  moved with its wall).
- `grid_change_opening` with room and side ends with `It was between {before}; it is now between {after}.`,
  read from the plan after the change; before, its "It is between" line read the plan before it.
- The id comparison's summary of an opening on another wall is `moved to another wall`, with no
  distance along it.
- No new code in the record.

### 2026-11-25: a change names the seen notes it made new again (MSG-29)

- Every tool that changes the plan (the `EDIT_OUTPUT` tools) and `grid_diff` add `seenNew`: each
  note whose seen mark held before and holds no more, as `{ number, code, thing, country, by, at,
  reason, changed, text }`; empty when none came back, and always empty for a change written to
  another file with `out`. Its `text` is printed after the "To look at" line of a change, and after
  the issues of a diff: "Seen note {number} is new again[, counted for {country} as when it was
  marked]: {note} It was seen {by}; {parts} changed since." At most ten are printed; the data holds
  them all.
- A seen mark in `<plan>.seen.json` may hold `country`, the code of the country the check was given
  when the note was marked (`grid_mark_seen` with `country`, `grid check --country … --seen`). The
  file stays version 1, and a mark without it reads as before.
- No new code in the record.

### 2026-11-25: the label said once where no figure is applied (MSG-30)

- `grid_describe`, `grid_view`, `grid_compare`, `grid_fields`, `grid_find` and `grid_count` no
  longer begin their text with the label; their data still carries `label`. Give the label once,
  where you first give a figure or a check, not at the head of every message. The instructions
  and the guide say so. No new code in the record.

### 2026-11-25: a client sheet refuses claim words and lists what is under your access figures (SHT-12)

- `grid_sheet` with layout `client`, and `grid sheet`, refuse `sheet` words (the argument or
  `sheet.json`) that hold an approval word (MSG-3) or an access claim (accessible, wheelchair
  friendly, barrier-free, "meets the standard" and their Spanish kin): the refusal reads
  `The sheet words: <field> says "<word>", which Grid does not print as a claim...`. Reword with
  what the plan holds, or quote the words.
- The client sheet's first page gains notes `Under your figure of <figure>: ...` for each door,
  corridor and turning space under the person's own `door_width`, `corridor_width` or
  `turning_circle` in the brief beside the plan (at most six, then one line pointing to
  `grid_measure what=access`). No brief or none under: no note.
- No new code in the record.

### 2026-11-25: the "not shown" note lists only what is left out (SHT-13)

- The sheet's note reads "Drawn from the plan alone. Not shown: ..." with the things that floor
  does not draw (furniture, stairs, structure, services, landscape), in the sheet's language. No
  new code in the record.

### 2026-11-25: the plan keeps the name of its rooms text (SHT-14)

- The plan file has an optional `name`. `grid write` and `grid_write_rooms` set it from the
  `plan` line and leave the file's name when the text has none; `grid describe --as rooms` writes
  it back. Sheet pages and the IFC project use it before the file's name. No new code in the
  record.

### 2026-11-25: a drawing sheet's file name carries its scale and paper (SHT-15)

- `grid_sheet` with `layout: drawing` answers `written`, `svg` and `png` paths that end
  `-drawing-1-<N>-<paper>`, the scale and paper the sheet was made at, chosen or asked for. No
  new code in the record.

### 2026-11-25: the date on a sheet can be set (SHT-16)

- `grid_sheet` takes `date`: 2026-01-31 or a time such as 2026-01-31T09:00:00Z, else `SOURCE_DATE_EPOCH`, else today. A value it cannot read is refused by name. No new code in the record.

### 2026-11-25: the sheet words are kept per plan (SHT-17)

- `grid_sheet` and `grid sheet` read `<plan>.sheet.json` beside the plan when no sheet is
  given. `sheet.json` is read only for `plan.json`. A file named with `sheet` / `--sheet` is
  unchanged. No new code in the record.

### 2026-11-25: a drawing's project name and title from the sheet words (SHT-18)

- `grid_sheet` with `layout: drawing` reads the `sheet` words as the CLI's `--sheet` does: `name` is the project in the title block and the new `drawing` field (at most 120 characters) is the drawing's title there, Grid's own title when left out. The tool's description and the `sheet` argument now say so; before, the argument read "Client only". A client sheet ignores `drawing`; a check sheet still takes no words. No new code in the record.

### 2026-11-25: stairs cut in a section with their waist and soffit (VEW-11)

- A section's stair part (`grid_view` with a section, `grid draw --section`) is one shape per
  flight cut, its treads and risers over the waist, and a slab per landing, not a block per tread
  solid from the floor. Its list of what Grid takes gains one line, `waist`, for every stair cut.
  No new code in the record.

### 2026-11-25: a sloped roof drawn in elevation as a roof (VEW-12)

- `grid_view` with `kind=facade` and `grid draw --facade` draw each sloped roof plane facing the
  side with its covering, roof lines and gutter; the answer's text and `facade` data are as
  before. In the core, every face of `planFacade` gains `edge` (for a band along a sloped roof's
  edge: `eaves`, `ridge`, `hip`, `verge` or `abutment`; else null) and `roofLines` (for a roof
  plane: its edges as seen, each with its kind; else empty). A hip roof's four planes are all in
  `planEnvelope`'s roof facets. No new code in the record.

### 2026-11-25: room labels stay inside their rooms (VEW-13)

- Pictures from `grid_view`, `grid_preview`, `grid draw` and `grid sheet` keep each room's label in its
  room: a label that does not fit whole is turned, smaller, wrapped or the room's number, and
  the picture's key band lists the numbered rooms under "Rooms". Labels no longer fly outside
  the building on long, crossing leaders, so a picture no longer names the wrong room. No new
  code in the record.

### 2026-11-25: grid_view draws the parts to be demolished (VEW-14)

- `grid_view kind=plan` draws the plan as stated, so parts to be demolished are in the picture and
  in its `boxes`, and its text gains one line on a plan with phases: how many parts are to be
  demolished (walls, openings, rooms), the same count `grid_check` gives, and how many are new.
- `highlight` accepts the id of a part to be demolished. Measures and checks still read the
  building after the work. No new code in the record.

### 2026-11-25: a drawing's notes are the check's notes (VEW-15)

- `grid draw`, `grid_view` and `grid_diff` number notes from the same input as `grid check`
  (the plan file as written), so a note on a drawing carries the number `grid check` gives it
  and `grid_diff` no longer opens with `note_added` issues for `unstated`, `typed`, `fromLibrary`
  or `placedBy`. A file that writes one of those fields itself is still told it is not read.
  No new code in the record.

### 2026-11-25: the walls carried down to the stated ground in sections and facades (VEW-16)

- `planFacade` has a new face kind, `plinth` (`wall: null`): a band along each edge of the lowest
  floor's outline that faces the side, from `ground.level` up to the underside of its base slab,
  when that underside stands more than `plinthLeast` (0.005 m) above the stated ground. It is drawn
  first of the faces at its depth, and the facade's `outline` and `extent.bottom` reach the ground.
- `planSection` has a new part and face kind, `plinth` (its `id` the floor's): the band of the
  floor's outside walls, cut from the ground to the slab's underside, and its faces beyond the cut.
  `ground.segments` now also runs under a floor that stands on a plinth, so the plinths stand on
  it. `plinthUnder` (`@ongrid/floorplan/geometry`'s ground module) is the one rule both read.
- A floor that states `below` other than `ground`, or one off the lowest level, has no plinth.
  The 3D view and the exports are unchanged. No new code in the record.

### 2026-11-25: notes and the label stay off the drawing (VEW-17)

- Pictures are taller than before by the caption band (about 26 px on a plan, more on a wide
  still): the `height` of a picture answer includes it, and the drawing's own pixels, `boxes` and
  `pxPerMetre` are unchanged because the band is only below. Notes in the SVG carry `data-number`
  on a `note-note` or `note-tag` group, and their words are in the band's `notes-text` lines.
  The `label` still comes with every answer. No new code in the record.

### 2026-11-25: Arabic and Hebrew names draw as letters on plans and sheets (VEW-18)

- No change to what a tool answers: only the pixels of a PNG or a sheet's PDF with a name in
  Arabic or Hebrew. No new code in the record.

### 2026-11-25: the roof drawn in every 3D still (VEW-19)

- `grid_view kind=3d` takes `roof`: `show` or `hide`. Left out, the roof is shown from a camera
  outside every room or when a floor states its roof, and hidden with a floor cut away. Its answer
  no longer says "The model has no roof" over a picture of one: it names the stated roof by shape
  and floor ("It is drawn with the roof the plan states, a gable roof over …"), says every part
  with nothing above has a flat roof, or says the model is drawn open, without its roof, and that
  `roof=show` draws it. `roof` on another kind is refused by name. `kind=eye` is unchanged. No new
  code in the record.

### 2026-11-25: levels written one way, in the plan's units, in section and elevation (VEW-20)

- `grid_view` with `kind` `section` or `facade` now follows `units` and `decimal` (else the plan's
  display) for the levels in the picture and in the answer's text, which lists them as the picture
  does. The `data` stays in metres. The elevation's level labels were `Level 29 +94.90`; they are
  now `+94.900 Level 29`, as in a section. No new code in the record.

### 2026-11-25: Simplified Chinese names draw as glyphs in every picture (VEW-21)

- `grid_view`, `grid_draw` and the plan on `grid_sheet` pick a Chinese face first for Han text with
  no kana or Hangul in it, so Simplified-only characters are no longer boxes. The SVG file is
  unchanged. No new code in the record.

### 2026-11-25: drawings of angled plans, wedge rooms and wide doors read right (VEW-22)

- Floor plan pictures (`grid_view kind=plan`, `grid draw`, the sheet) dimension each wing and
  each angled facade along itself; such a dimension carries `chain`, the line of chains it adds
  up in, with `side` in the wing's own directions. Three new tolerances: `chainSliver` (0.01 m),
  `chainThinWall` (0.12 m) and `wingShare` (0.25). A guessed door's opening carries
  `data-kind-guess="true"` and is drawn from the guessed kind.
- `opening/wide-single-leaf` now says the door "is checked as one swinging leaf this wide and
  drawn as Grid's guess, a pair or a sliding door". No new code in the record.
- `grid_mirror` with `turn` or `how` keeps a plan's coordinates to the micrometre instead of
  rounding them to millimetres.
- `grid_view`'s `look` says that a picture is always on light paper, so `dark` draws the working
  look, as it already did.

### 2026-11-25: a glazed wall type is cut as glass in a section (VEW-23)

- `planSection` marks a wall part of a glazed type `glazed: true` and lists those parts in the new
  `glass`; `cut` holds only the solid parts. The section picture draws `glass` as
  `section-glass` groups (frame, glass line, mullions). No new code in the record.

### 2026-11-25: a section through a sunken room is one solid (VEW-24)

- `grid_draw` sections and `planSection`: for a room with a negative `floorOffset`, the cut parts
  include the walls carried down to its slab and a step of slab at each end of it, so `cut` is one
  piece with the floor's. No new code in the record.

### 2026-11-25: every wall that faces the viewer in an elevation (VEW-25)

- A facade (`grid_view` with a facade, `grid draw --facade`) lists among its faces, `walls` and
  `openings` the walls round outdoor space and the building's own walls behind a terrace, each
  once, whole. A wall or opening that nearer faces hide whole is left out of `faces`, `walls` and
  `openings`; the tiers are counted over what is left, so the front is still tier 0. No new code
  in the record.

### 2026-11-25: 3D views framed to the building, and long floors drawn in pieces (VEW-26)

- `grid_view kind=3d` takes `fit`: `building` or `room`, what fills the frame. With no `camera`,
  `view` or `distance`, Grid fits the room named, else the building: the distance comes from the
  box of what is drawn, the bearing, tilt and lens, not from 2.2 times the building's largest side,
  and `target.point` is the middle of what is seen. `fit` with `camera` or `view` frames that
  camera again; `fit` with `distance`, and `fit=room` with no room, are refused. A building taller
  than it is wide comes back with `aspectRatio` 0.666667 and an 800 × 1200 picture. `eye_height`
  alone, pointed at no room, gives `tilt` 0, the camera at that height, standing back until the
  building fits. The answer adds a line naming what the picture was framed to.
- `grid_view kind=plan` says when a floor is far longer than it is wide and too small to read
  whole, with how many pieces it is drawn in, and takes `tile` (1 to that count) to draw one, each
  overlapping the next, at 12 px a metre or more. `tile` on a floor drawn whole, past the count,
  not a whole number, or with `crop`, is refused. No new code in the record.

### 2026-11-25: assumed parts in a section are dashed, not hatched (VEW-27)

- `grid_view` `kind=section` and `grid draw --section`: the picture's assumed parts are
  `data-part="section-assumed"` (was `section-hatch`), with the same `data-kind` and `data-ids`, and
  no hatch pattern. The text answer lists them as `dashed:` (was `hatched:`); the `hatched` flag in
  `section.assumed` keeps its name and means marked on the cut. No new code in the record.

### 2026-11-25: slab edge bands only where the floor states its slab (VEW-29)

- `grid_draw` facades and sections: a floor's slab edge is a face of its own only when the floor
  states `slab`; otherwise its walls stand down over the edge. `planFacade` has no `slab` face for
  such a floor, and the section's beyond faces none. No new code in the record.

### 2026-11-25: the eye view stands on the room's own floor (VEW-30)

- `grid_view` with `kind=eye` measures `eye_height` from the room's own floor: its storey's level plus its floor offset, and its text says so. It takes `stand_at` ({ x, y } in metres) to stand on a point of the room's floor; a point outside the floor is refused. With none it stands on the room's middle line, never in a hole of the room. No new code in the record.

### 2026-11-25: dimension chains, grid bubbles and view marks keep clear of each other (VEW-31)

- Pictures (`grid_draw`, `grid draw`, `grid sheet`) lay out dimension chains, grid bubbles and view
  marks against each other. A thin wall's figure that has no room between its ticks is left out of
  the picture, as a figure with no room already was. The dimensions the tools report are unchanged.
  No new code in the record.

### 2026-11-25: bay rows labelled once, site things named, site pictures less crowded (VEW-32)

- Plan pictures: bays that do not fit their numbers share one `bay-range` label; named site things
  have a `site-label`; a drawing 100 m or more across has no `room` dimension and no opening chain
  of more than six marks. No new code in the record.

### 2026-11-25: a storey's walls meet the slab over them, and a gap is said (VEW-33)

- New code `floor/gap-under-slab` (`worth-a-look`, on the lower floor): the floor's tallest drawn
  wall stops short of the underside of the slab of a floor over it (that floor's level less its
  `slab`, else 0.25 m) by more than `sameFloorLevel`. The line names both floors, the gap, the
  walls' top and the slab's underside. The floors paired are those `floor/out-of-line` and
  `floor/set-back` set against each other; a floor marked `overhang: "meant"` is paired too.
- New code `floor/walls-past-floor` (`worth-a-look`, on the lower floor): that wall rises past
  the floor level of the floor over it, into the storey above, by more than `sameFloorLevel`.
  Walls that run into the slab and stop in it get neither line.
- `grid_view kind=section` (and `grid draw --section`): a wall at its storey's full height (its floor's
  tallest drawn wall, or one whose height nothing states) that stops short of the slab of another
  floor over it, or of the flat roof Grid lays over it, is cut and seen up to its underside. New
  `assumed` kind `wall-top`, marked (`hatched: true`): per floor and what is over it, the walls
  raised and the largest rise, its `pieces` the strips added. Facades (`grid_view kind=facade`)
  draw those walls' faces to the same top.

### 2026-11-25: a room under a void is as high as the space over it, in section (VEW-34)

- `grid_view kind=section` (and `grid draw --section`): a room cut that states no height, under
  a void over more than half of its stretch on the line, has its `height` from its floor up to the
  top of the void's storey (the slab or roof over the void), through every void stacked over it,
  and "Rooms cut, floor to ceiling" says that height. The core's `SectionRoom` has `through`, the
  void rooms it rises through, and its `from`/`to` are then the part under them. Those voids are
  left out of the rooms cut. Such rooms are listed in their own `room-height` note ("stand under a
  void … drawn up through it to what is over it"), not in the note for rooms drawn up to their
  storey. No new code in the record.

### 2026-11-25: a balcony's low walls stay low in a facade (VEW-35)

- The facade of a side of the building: walls that bound outdoor space and no room keep their
  own top instead of rising to the slab or roof over them. No new code in the record.

### 2026-11-25: a facade draws the straight walls between curved corners (VEW-36)

- `grid_view` with `kind=facade`, `grid draw` facades and every reader of `planFacade`: the straight walls
  between curved walls are listed in a facade's `walls` with their openings, and walls the
  outside wall hides are not. No new code in the record.

### 2026-11-25: grid_compare's picture draws every floor of each option (VEW-37)

- With `picture: true` and no `floor`, the sheet holds every floor of each plan stacked in its
  column; with `floor`, that floor of each plan, as before. The stated scale (`1 m = … px`) is
  the one every floor is drawn at. No new code in the record.

### 2026-11-25: a section line that misses the building, or ends inside it, says so (VEW-38)

- `grid_view kind=section` answers with a sentence when the line starts or ends inside the
  building, and its data has `section.reach`: `missesBuilding`, `startInside`, `endInside`. A line
  that cuts nothing keeps the answer's existing "cuts nothing of the building" line.
- No new code in the record.

### 2026-11-25: sliding doors drawn as panels, frame squares inside the wall (VEW-39)

- No new code in the record. The plan symbol of a sliding door (`openingSymbol`) now has
  `leaf` lines for each panel's four edges, a `glass` line down each panel and an arrow (three `arrow` lines) toward the middle for each;
  the DXF block of a sliding door carries them.

### 2026-11-25: describe leaves out a line with nothing in it (VEW-40)

- `grid_describe` leaves out the `NOT IN PLAN` line of the agent's form, and the "Not in the plan"
  line of the person's form, when nothing is unsaid. No new code in the record.

### 2026-11-25: a stair seen beyond a section's cut is one profile (VEW-41)

- `grid_section` and `grid draw` sections: the faces beyond the cut of a flight give its two sides, its top end and one face for its risers seen from the foot, where each riser gave a face of its own. No new code in the record.

### 2026-11-25: pictures, exports and the footprint open on the ground floor (VEW-42)

- `floor` left out now means the ground floor (the floor at level 0, else the lowest floor
  above ground, else the lowest) in `grid_view`, `grid_export`, `grid_sheet`, `grid_preview`
  and the footprint line of `grid_write_brief`; it was the lowest floor, a basement first. A
  plan that is all basement still opens on its lowest floor. No new code in the record.

### 2026-11-25: describe counts outdoor rooms by kind (VEW-43)

- `grid_describe`'s room summary counts a room marked outdoor by its outdoor kind, after bedrooms and
  bathrooms, and leaves it out of "do not say what they are for". No new code in the record.

### 2026-11-25: a label left off takes its leader with it (VEW-44)

- No new code in the record. A leader (`data-part="label-leader"`) is drawn only to a label
  inside the picture's view.

### 2026-11-25: a door with no swing is said as it is drawn and checked (VEW-45)

- The write answer's note for a door written `no-swing` now reads "no swing stated (Grid does not
  check its sweep; a drawing sheet marks it with a dashed line and "?", the working picture leaves
  a plain gap)" instead of "swing not decided (Grid draws a plain gap)". No new code in the record.

### 2026-11-25: a grid's spacing is dimensioned to the millimetre (VEW-46)

- The pictures write a grid dimension in metres with three decimals. No new code in the record.

### 2026-11-25: a window through two floors is drawn as one (VEW-47)

- A wall that states `through` gives one face in a facade, from its own floor's bottom to the top
  floor's top, and a window it carries is one opening there, listed once. No new code in the record.

### 2026-11-25: a room's notes stack under its label (VEW-48)

- No new code in the record. The 2D picture places each room note's mark one row lower than the
  last in that room; the marks' `data-number` and the band's list are as before.

### 2026-11-25: a doorless opening in elevation is a void with reveals (VEW-49)

- Each opening of a facade (`planFacade`) carries `reveal`, the thickness in metres of the wall it is cut in. A doorless opening lets the face behind it show, so a door on a deeper wall is kept. No new code in the record.

### 2026-11-25: section labels sit in clear space (VEW-50)

- Section pictures place `section-room` labels away from lines and solid parts; a `section-room-halos`
  group sits under them. No new code in the record.

### 2026-11-25: room size lines keep clear of stairs, doors and labels (VEW-51)

- No new code in the record. The pictures `grid draw` and `grid_draw` give may show fewer room
  size lines; the sizes are still in `grid_measure`.

### 2026-11-25: a column in a wall is drawn joined to it (VEW-52)

- The plan picture draws each column's outline under the walls and its fill over them
  (`data-part="column-outline"` and `data-part="column"`). No new code in the record.

### 2026-11-25: every room a dividing line borders is named as open to it (VEW-53)

- `grid describe` and `grid_describe`: a dividing line lists one open side per pair of rooms that meet along it (`line v>b1`, `line v>b2`, ...), not the pair at its middle only; a wall line in the walls length lists each pair. No new code in the record.

### 2026-11-25: DXF walls drawn as one outline per run, and one wall dimension for walls that touch (VEW-54)

- `grid export --format dxf` and `grid_export`: the straight walls of one layer are written as joined outlines (one closed polyline and one hatch per piece, holes as further loops of the same hatch); a curved wall keeps its own runs. The walls chain of `grid_dimensions` and the PDF sheet merges thick walls that meet a facade and touch within `chainSliver` into one stretch, so its marks are the stretch's two outer faces. No new code in the record.

### 2026-11-25: a key on every floor, sketch categories by name, tags kept when notes are hidden (VEW-55)

- `grid_view` and `grid draw`: `hide: notes` drops notes only; tags and symbols stay on the drawing and in the band's list. A key annotation is on every floor. The key's line for a sketch category is the category as written. No new code in the record.

### 2026-11-25: open-air rooms and voids get no height in section labels (VEW-56)

- `grid_section` and the section picture: a room of the section with `open: true` (a void, or an outdoor space with no roof) is drawn with its name and no height, and is left out of the note on heights taken from the storey. A single-line label is the room's name when it fits, else its height.
- No new code in the record.

### 2026-11-25: a section joins a stair to the wall it stands beside (VEW-57)

- `grid_section` and `grid draw` sections: a flight or landing within 5 cm of a wall or slab it
  faces is drawn on its edge, so `cut` holds one shape, and holes under 0.00001 m² are dropped. No
  new code in the record.

### 2026-11-25: the 3D cutaway cuts the walls of a floor, one storey or several (VEW-58)

- `grid draw --3d --floor <id>`, a saved view's `cut` and `grid_draw` with a floor cut away give a picture with that floor's walls at 1.2 m (the plan's own cut height), doors and windows cut with them, for a plan of one storey as well as of several. No new code in the record.

### 2026-11-25: a camera inside a wall says so (VEW-59)

- `grid_view` kind=3d and kind=eye, add one line to the camera lines when the camera stands inside a wall the picture draws: the wall's id and a distance from the target that clears every wall (none for a camera looking straight down). A camera in a door or window opening is not inside the wall. No new code in the record.

### 2026-11-25: two rooms stacked between two others are written, not refused as a gap (WRT-10)

- `grid_write_rooms` and `grid write` no longer answer `rooms/gap` for a strip no wider than a
  wall that is the end of the wall between two other rooms; such rows are written. No new code
  in the record.

### 2026-11-25: change answers report true areas and counts (WRT-11)

- The `verdict` of every changing tool counts rooms by floor and id, not by name, in the kinds
  renamed, used differently, differ in size, added and taken out ("1 room renamed", "92 rooms (2 on
  each of 46 floors) differ in size"), and counts openings ("1 opening changed", "1 new opening").
  Its net area is `grid_areas`' net, measured the same way before and after, so writing the same
  rooms again is "the same building". `grid_split_room` answers each room's net area as
  `grid_areas` gives it, also on a plan written rooms first, where it used to answer "→ 0.00 m²"
  and "no window now". Only `grid_mirror` and `grid_turn` say a plan is mirrored or turned.
  `grid_compare` and `grid_diff` take their net area from the same rule. No new code in the record.

### 2026-11-25: openings in a comparison said where they went (WRT-12)

- `grid_diff` answers `movedWith`: the openings with no change of their own that moved with
  their wall or with a room that moved as it was, each with `opening`, `with` (`wall` or
  `room`), `by` (east and north on the drawing, in metres) and `text` (`Window "win-bath" moved
  with its wall, 0.50 m east on the drawing, in "Bathroom"`). They are listed in the text under
  "Openings that moved with their wall or room", and the verdict counts them (`2 openings moved
  with their walls`). They are not change lines.
- `stayed` holds only openings that did not move in the building while their wall moved or was
  replaced; the text's heading for them is now "Openings that stayed where they were".
- Openings are paired by their place along a paired wall that moved, after the pairing by place
  in the building and before the pairing by id.
- The picture's sentence reads "what changed in amber (a wall or opening at its new place with
  its old place outlined, a room with its old and new area)": green is only what is new.
- No new code in the record.

### 2026-11-25: a plan is told by what it holds, and Grid's own files are never written as one (WRT-13)

- 2026-11-25, WRT-13: `grid_write_rooms` (rooms, layout or scan) answers an error, and writes
  nothing, when `plan` names `grid.json` or a file Grid keeps beside a plan, or an existing JSON
  file with no list of walls, rooms or openings and no `written` stamp; `replace=true` does not
  override it. Every tool that reads a plan answers the same for such a file: "… is not a Grid
  plan: it holds no walls, rooms or openings." A plan whose lists are empty is still a plan.
  No new code in the record.

### 2026-11-25: the floor line of rooms text, hard to get wrong (WRT-14)

- `grid_write` and `grid write`: a floor line's name is optional and, when given, in quotes (or
  `name <text>`); an unquoted name, a name that reads as a setting (`"elevation=0"`), a word
  written twice, a word with no value and a level that is a length or neither whole nor a half
  are refused as `rooms/syntax`, each message ending with the whole form of the line and what
  level, elevation, height and slab measure. `key=value`, `key:value`, `key: value` and
  `key = value` are read as `key value` for the floor line's own words. `grid describe --as rooms`
  gives a level that is neither whole nor a half in `raw floor`, which now takes `level`. No new
  code in the record.

### 2026-11-25: room edits on a plan with phases write the work (WRT-15)

- `grid_merge_rooms`, `grid_split_room`, `grid_add_room`, `grid_stretch` and
  `grid_move_room_side` on a plan with phases: what stood before and the change takes out or
  reshapes is written with `phase: "demolished"` (a moved wall, a reshaped room and their doors as
  a copy with the id `<id>-before`, `-before-2` and on; a stretch cut off a wall as `<id>-before`),
  what it makes with `phase: "new"` (a stretch added to a wall as `<id>-new`); the part after the
  work keeps its id. The answer has two new lines, "Stood before the work and stays in the plan,
  to be demolished: …" and "New work in their place: …", and no longer "Could not keep: … changed
  in place" for these edits (a curved wall moved still says it). A door whose place along its wall
  changes only because the wall's start moved stays as it is, not new work. `doors` lists the
  doors of the building after the work. `grid_diff` with `since: phase` reads a room kept as
  `<id>-before` as the room `<id>` it became, so a merge reads as a room made bigger. No new code
  in the record.

### 2026-11-25: grid write no longer drops floors the rooms text does not mention (WRT-16)

- `grid_write_rooms` refuses rooms text whose floors leave out a floor the plan file holds, in one
  line naming each floor with its rooms, outline, homes and parking; nothing is written.
  `replace=true` drops them and the answer's lines say "Floors dropped, as asked: ...". Rooms text
  with no rooms is refused with and without `replace`. No new code in the record.

### 2026-11-25: what rooms text writes passes the drawing's own check (WRT-17)

- `grid_write_rooms` and `grid write`: the answer's problems and warnings have new codes. `rooms/openings-overlap` is now a problem (it was a warning), by the check's own rule: any shared stretch of one wall, a window above a door too, and its line is the opening the check would leave out. `rooms/check` is a problem when the check would find an error on a part the writer worked out, and a warning for any other note the check makes on the plan as written (a part written `raw` is never refused), each with the check's code and words. `rooms/hole` warns of floor the rooms close round that no room claims, with where it is and the rooms round it. `rooms/wall-from-gap` warns of a wall whose thickness is the gap two rooms leave and no line states.
- The check: a wall stated exterior is said to have rooms on both its sides (`wall/kind-differs`) only where rooms are; a face that looks into another wall's body at a joint is not a room. A short wall overlapping the end of an angled one still faces outside past it.
- No new code in the record.

### 2026-11-25: every change refuses a new drawing problem, and a side move offers the move that fits (WRT-18)

- `writeChange`, behind every tool that changes the plan, refuses a change whose drawing has a
  problem the plan did not have, of any severity, matched by code and part (`validatePlan`); a
  problem that only changes its figures is not new. Still written: a fixture's fit (`item/`
  warnings, answered by `grid_place_item`), a floor that sits back from the one below
  (`floor/out-of-line`, as an extension does), a wall's stated kind read otherwise
  (`wall/kind-differs`), and a warning left on a part whose error the change clears. The refusal names up to three problems in
  their own words and how many more.
- `grid_move_room_side` refused says `The largest move that fits is by <m> m, to <m> m inside.`
  (or `No move that way fits.`): call it again with that `by`. A move that would leave a room on
  the moved wall less than 0.30 m across is refused the same way. A wall that ends on the moved
  wall's face, not only on its centre line, follows it and is named among the walls that followed.
- No new code in the record.

### 2026-11-25: grid diff lists walls whose own figures changed, and names them in the rooms they changed (WRT-19)

- 2026-11-25, WRT-19: `grid_diff` (and `grid diff --json`) on a plan written rooms first lists in
  `changes` every wall whose thickness, height, kind, virtual, curve or floor changed, with the
  wall line `grid_diff` gives a plan drawn wall by wall, and every floor that changed; a wall whose
  only change there is its line is still left to the room lines. The verdict counts them as "wall
  or opening change". Each room in `rooms` has `walls`: the walls, by id, whose face on the room's
  side moved and which its area changed by (a wall another thickness, or in a plan drawn wall by
  wall one that moved), and its `text` ends `, because wall "<id>" went from <a> to <b> m thick`,
  `, because walls "<a>" and "<b>" went from …` or `, because wall "<id>" moved <d> m`. No new
  code in the record.

### 2026-11-25: grid diff says a floor added or removed, with its rooms and their area (WRT-20)

- `grid_diff` and `grid diff`: a floor added or removed is the first change line, `Floor added:
  "<name>", <n> rooms, <area> m²` (or `no rooms`), its area the floor's net area as `grid_areas`
  gives it, and the verdict says it first instead of each room on it (they keep their own change
  lines and their entries in `rooms`, status `added` or `removed`); it is no longer counted as a
  "wall or opening change". A room whose floor was unstated and is now `ground`, or the other
  way round, is `unchanged`, not `changed` with "moved to floor "ground"". No new code in the
  record.

### 2026-11-25: a door keeps its sill when its width or swing changes (WRT-21)

- `grid_change_opening` changes only what was asked: a door's `sill` stays unless you pass `sill` or turn another opening into a door. No new code in the record.

### 2026-11-25: written units believed, and size limits by kind of building (WRT-22)

- `grid_write` (rooms text) answers a bare room side longer than `roomsSideAsked` (200 m; 50 m in
  a home; 1000 m in a hall) with the warning `rooms/size-question` instead of refusing it: "Line
  2: room 'hall' is 250 m in width, written with no unit: is that meant? …". The same warning
  names a side stretched with `*` ("stretches with '*' to … m") and a polygon ("is a polygon … m
  across"). A length written with its unit is never asked about. `rooms/size` still refuses a
  bare side past `roomsSideBare` (2000 m), naming the unit-written form that is taken (`3600m`).
- The plan's kind of building for the plausibility limits (`buildingKind`) is now `hall` when the
  plan, or a floor of it, says `building assembly`, `sport`, `industry` or `warehouse`, before the
  home uses. In a hall `plan/units-question` reads walls up to 30 m high as metres, and
  `wall/size-question` and `room/size-question` ask past 80 m and 500000 m², saying "in a building
  of large halls".
- `readLength` reads `km` and kilometres, so every `length: true` tool argument takes them.
- `grid_split_room` `door_width`, `grid_add_room` `opening_width` and `door_width`,
  `grid_change_opening` `width` and `grid_change_type` `width` take up to `openingWidest`
  (1000 m) in their input schemas, where they stopped at 5, 50, 50, 20 and 20 m; the edit still
  refuses an opening that does not fit its wall or the new room's side.
- New tolerance entries: `roomsSideAsked`, `roomsSideBare` and `openingWidest`; `wallHighest`,
  `roomLargest` and `typicalHeightHighest` gain a hall figure (`docs/tolerances.md`).
- No new code in the record: `rooms/size-question` is a rooms-text warning, as `rooms/size` is a
  rooms-text refusal.

### 2026-11-25: door and window marks and room numbers stay put across edits (WRT-23)

- `grid_schedule` (openings): an opening's mark is its stated fact `mark`, else its id when that
  is its type's letter and a number (`D2`, `W3`, `O1`), else the next free count of its letter.
  A mark two openings claim is the first's.
- A change that would move a room's shown number (a room added, split, merged or taken out) now
  writes `number` on every numbered room, with the new room taking the next free whole number.
  A change that moves none writes none.
- No new code in the record.

### 2026-11-25: a stretch carries the columns, grids, bays and site things beyond its line (WRT-24)

- `grid_stretch` writes the columns' and bays' `at`, the stairs' and ramps' `run` (a run written
  as `start` and `end` is written as `run`), a grid's `origin` and spacing, the site's things'
  `points` and `at`, and a pattern's `margins.start` (its wall grew at its start) or `spacing`
  (a pattern of a count alone whose wall grew at its end: the pitch it had). Only those fields
  change; the rest of each record stays as the file had it.
- Its `changed` lines gain "{parts} beyond the line moved with it." (counts by kind), one line per
  grid spacing that changed ("Grid "main": lines 3 and 4 are 24 m apart now, 12 m more, so it
  still reaches the walls that moved.") and one per pattern kept at its pitch. `couldNotKeep`
  names a stair or ramp across the line or on a floor that was not stretched, and a grid turned
  across the stretch or drawn on such a floor, saying its lines no longer reach the walls that
  moved; `guessed` says the site's boundary stays where it was. A stretch that would leave two
  grid lines no distance apart is refused.
- The patch in the library's edits (`packages/cli/src/edit/edits.ts`) gains `parts`: fields set in
  the file's own records of the columns, grids, bays, stairs, ramps, patterns and site things.
- No new code in the record.

### 2026-11-25: a floor moved up or down is a change, in the write verdict and in grid diff (WRT-25)

- `grid_write_rooms`, `grid write` and every change answered with a verdict: a floor in both
  versions that moved up or down, or changed its level, elevation, height, slab or name, is named
  with its figures. With every wall, opening and room in its place the verdict is `<after> has the
  walls, openings and rooms of <before>, each in its place, but floor "<name>" moved down <m> m:
  elevation <old> m → <new> m.`, never "the same building"; moved, mirrored or turned on the
  drawing, the floor follows "but"; otherwise it is a part of the list. `grid_compare`'s
  comparisons carry `floorsChanged` (floors paired by id, then by name).
- `grid_diff` and `grid diff`: such a floor is a floor line, first, and in the verdict (`Floor
  "<name>" moved up|down <m> m: …`, or `Floor "<name>" <changes>` when it did not move), never
  counted as a "wall or opening change"; `sameBuilding` is false. A floor stating no elevation
  says `standing at <old> → <new> m`, worked out as the 3D view stacks it. The answer's data has
  `floors`: `floor`, `name`, `renamedFrom`, `level`, `elevation`, `height`, `slab` (each
  `{before, after}` or null, a figure not stated is null) and `stands` (`{before, after}` in
  metres, or null). No new code in the record.

### 2026-11-25: moving a side past a wall in line with it (WRT-26)

- `grid_move_room_side` no longer refuses with "ends on it at an angle" for a wall in line with the side. With no wall across to carry its end, it refuses by naming that wall. No new code in the record.

### 2026-11-25: raw lines on the floor they are written under, and counted (WRT-27)

- `grid_write_rooms` and `grid write`: a raw wall or room with no `floor`, under a floor
  line, is written with that floor's id. One whose `floor` is no floor of the text is refused
  with `rooms/unknown-floor` and its line ("Line 7: raw wall 'p1' names floor 'roof', which this
  text does not write. Floors written: ground, upper. …"). A raw opening whose wall is on
  another floor than the floor line it is written under (and has no `through`) is refused with
  `rooms/raw` and its line. With no floor line nothing changes: a raw part gets no `floor`.
- The answer's first line counts the floors that hold a room or a wall, every room (raw rooms
  too) and their inside area by Grid's own measure; "walls … worked out" and "openings placed"
  count the ones Grid worked out. When parts were written raw a second line says "Written raw
  and kept as written: walls 4, rooms 1, openings 0. …". In the listing a raw room, wall or
  opening ends "written raw".
- `grid_write_rooms`' structured answer: `rooms` lists raw rooms with their sizes and areas, and
  `walls` and `openings` count the raw ones too. The core's `RoomsResult` gains `raw` (the
  counts), and its room and wall facts a `raw` mark.
- No new code in the record: `rooms/unknown-floor` and `rooms/raw` are rooms-text refusals.

### 2026-11-25: merge and split keep the flats right (WRT-28)

- `grid_merge_rooms` and `grid_split_room` now update the plan's `flats` and say so in `said`:
  a merged room replaces its rooms in the flat (the first room's flat when they were in two, the
  other flat's change is in `couldNotKeep`; a flat left with no room is taken out), and a split-off
  room joins the flat of the room it came from. No new code in the record.

### 2026-11-25: an opening that moved is said to have moved, in change verdicts and grid_compare (WRT-29)

- The verdict of every change, of `grid_write_rooms` and `grid write`, and `grid_compare`'s
  comparisons pair openings as `grid_diff` does: by place, then at their place along a wall that
  moved, then by id. An opening under its id in another place is no longer "where it was": the
  plans are not the same building, and the verdict names the move with how far, one opening by id
  (`door "front" moved 2.88 m along its wall`), more counted (`3 windows moved 0.30 m along their
  walls`, `4 openings moved 0.30 to 1.00 m`). "N openings changed" counts the other changes only.
- Each entry of `openingsChanged` in `grid_compare` carries `moved`: how far the opening's middle
  moved on the drawing, in metres, or null; its `changes` say `moved 2.88 m along its wall`,
  `moved 0.60 m with its wall` or `moved 1.20 m`, and `was a door` for an opening of another type
  under the same id.
- No new code in the record.

### 2026-11-25: a split keeps the outdoor marks on both halves (WRT-30)

- `grid_split_room` copies `outdoor` and `roofed` from the room to the new room. No new code in
  the record.

### 2026-11-25: a wall that faces outdoor space is an outside wall, however the rooms are placed (WRT-31)

- `grid_write_rooms` and `grid write`: a room placed beside outdoor space, or outdoor space
  placed beside a room, a unit's rooms (`place`, `repeat`) or into a room's corner
  (`inside <room> corner`), is set off by the outside thickness unless a `wall between` line or
  the building room's own `walls` states it; an outdoor space's own `walls` no longer sets that
  wall. The wall is `exterior` in the file, its worked-out exposure and the IFC's `IsExternal`.
- `rooms/inside-window` is no longer said for a window between a room and outdoor space.
- `rooms/wall-from-gap` is also said, in its own wording, when rooms placed by hand leave a gap
  between a room and outdoor space that is neither the outside thickness nor one a line states.
  No new code in the record.

### 2026-11-25: a room in both versions says every change it went through (WRT-32)

- `grid_diff`'s `rooms` gain `by` (metres east and north on the drawing, or null), `idBefore` (the
  earlier id when it changed, or null), `mergedWith` (the earlier rooms merged into it),
  `wallsTakenOut` (the walls taken out between them) and `mergedInto` (for a room `removed`, the
  later room it was merged into, or null). `moved` is now set for a `changed` room that kept its
  size and moved too, and its text says `moved ... on the drawing` after its other changes. The
  statuses are unchanged: a room merged into another stays `removed`, with `mergedInto`.
- A room whose id changed says it after its name, `"Bedroom 1" (id "bed1" → "study") ...`; the
  verdict names up to three such rooms after the renamed ids, `the id of "Bedroom 1" is now
  "study" (was "bed1")`. An id change alone is still no change line.
- A merge is one change line, the room that took the other in, with both rooms among its
  `entities`; the room that went is no line of its own and its verdict text is `"Kitchen" merged
  into "Living room", 13.20 m²`. `marks.removed.rooms` still lists it.
- Two plans written rooms first pair a room left unpaired by id and by place with the one room of
  the same name on its floor (`alignPlans`), and a wall under a new id there raises no
  `suspected_id_churn` issue: its walls are named after its rooms.
- `grid_compare`'s comparisons gain `roomsMoved` (`name`, `moved`, `by`, `text`), and each room row
  `moved` and `by`; the text prints the rooms that moved beside the count of those that keep their
  name and size. The edit's verdict (`grid_change_*`, `grid edit`) names them too.
- No new code in the record.

### 2026-11-25: a merge says when the merged room's type no longer fits, and offers the doubled door (WRT-33)

- `grid_merge_rooms` takes `type`: the merged room's type, written to the type fact its rooms carry
  (a fact whose name ends in "type"), or to a fact named `type` when they carry none. Left out, the
  answer's "Guessed" lines say the merged room keeps the first room's type and its new area. Two
  or more doors on one wall of the merged room are named in the answer, with the
  `grid_change_opening` call (`remove: true`) that takes one out. No new code in the record.

### 2026-11-25: plain numbers in rooms text read in the plan's unit, and 12-6 refused in feet (WRT-34)

- `grid_write_rooms` and `grid write`: the display line takes `numbers <m|cm|mm|ft>`, what a number with no unit is; it is how the text is written and is not stored in the plan. Under a display that is not metres and no `numbers`, a plain number other than 0 is refused as `rooms/units`, naming the number with its unit and `display <unit> numbers <unit>`. Before, it was read as metres. A text with no display line, or `display m`, reads plain numbers as metres as before.
- In a text read in feet (`display ft-in`, or `numbers ft`), a word such as `12-6` is refused as `rooms/units`, naming `12'6"`, `12ft6in` and `(12-6)`. Before, it was read as the sum 12 minus 6, in metres.
- `grid_describe as=rooms` writes `numbers m` on the display line of a plan whose display is not metres, since it writes its lengths in metres; writing the reading gives the same plan.
- No new code in the record.

### 2026-11-25: a room line's refusal names every word it takes, and the one meant (WRT-35)

- `grid_write_rooms` and `grid write`: the `rooms/syntax` refusal of a word a room line does not
  understand now lists `floor <m>`, `height <m>`, `wall <t> [kind]` and `first-wall <wall id>`
  with the other room-line words, and adds "Did you mean '<word> <value>'?" when a word is likely
  meant: `level`, `elevation` and `offset` are `floor`, `ceiling` and `headroom` are `height`,
  `thickness` is `walls`, and a near spelling of any room-line word is that word. No new code in
  the record.

### 2026-11-25: tidy cuts a corner as a corner, warns before sealing a space, and is a tool (WRT-36)

- A new tool, `grid_tidy`, after `grid_place_item`: with no `apply` and no `all` it lists the faults where walls meet (`faults`: `id`, `kind`, `floor`, `walls`, `rooms`, `message`, `fix`, `seals`) and writes nothing; with `apply` (fault ids) or `all=true` it makes those fixes on the plan or `out` and answers `applied`, `skipped` (`id`, `why`), `left` and `written`. The tools are 35.
- `crosses-room`: for a solid wall across a corner of a room at an angle, with the room's own outside walls round the corner, the fix now takes the corner outside ("take the corner beyond it outside: …") in place of the split; the openings on the corner move onto the wall, spaced evenly in the order they stood, with hinge and swing turned when it runs the other way, and a wall wholly beyond it is taken out.
- A split that leaves a part with no way in ends its fix with "Look before making it: it leaves room … with no way in, …", and `grid tidy --json` and `grid_tidy` list those rooms in the fault's `seals` (empty otherwise). `tidy --apply all` and `grid_tidy all=true` still make it.
- The `grid check` fix lines of the wall faults name `grid_tidy` beside `grid tidy`. No new code in the record.

### 2026-11-25: wall ids stay put when a building is added elsewhere (WRT-37)

- `grid write` and `grid_write_rooms` name the walls they work out per building: on a floor with
  rooms that share no wall, the building of the text's first room keeps the names it had, and
  every other building's outside walls and walls named by place carry its first room's id
  (`ext-<room>-south`, `w-<room>-x12.5`, `w-<room>-angled`). Ids on a floor of one building
  are as before. No new code in the record.

### 2026-11-25: walls placed by a face stay true through edits, and one wall's thickness (WRT-38)

- New tool `grid_change_wall` (after `grid_change_opening`; the server lists 36): `wall` and
  `thickness` set that wall's own thickness. A wall placed by its face keeps the face and grows or
  shrinks on its other side; any other wall keeps its centre line. Walls that ended in it and
  would end short of the thinner wall are carried to its new centre line; the answer names them.
  It refuses a dividing line, a curved wall and the thickness the wall already has.
- `grid_move_room_side` now carries the walls placed by their faces that end on the moved side
  (`changed` names them among the walls that followed); before, they were left where they were.
- Every change's answer (`verdict`, `taped`, `brief`, the refusal for new drawing problems) is
  measured on the plan as the written file reads: a wall placed by its face that takes a type's
  thickness keeps its face in the answer as in the file. No new code in the record.

### 2026-11-25: thick outside walls meet at their corners when written rooms first (WRT-39)

- `grid_write_rooms` and `grid write`: a wall end reaches the centre line of the wall it meets however thick the two are, and at the end of a dividing line where the outside turns a corner the outside walls meet each other. The `room/space-mismatch` of about 0.04 m² those corners gave is gone; do not patch them with corner walls. `grid_check`: `wall/gap` no longer names a gap in a room's side that the body of a wall across the side closes, where one of the side's pieces ends in it. No new code in the record.

### 2026-11-25: the rooms read-back writes the height walls state, never a roof's ridge (WRT-40)

- `grid_describe` and `grid describe --as rooms`: the `walls outside … inside …` line's `height` is the most common height among the walls that state their own; a height a wall takes from its floor's `height` or rises to under its floor's `roof` is left to the floor line and `raw floor`. A wall line says `height` only for a wall that states one. Floors that were written as `raw` lines only because of that height are now rooms text, and `prefer: 'rooms'` no longer lists those walls as changed. No new code in the record.

### 2026-11-25: a room keeps its written size when a side of it is opened (WRT-41)

- `grid_write_rooms` and `grid write`: a room placed beside another (`east of`, `north of` and the like) that a `wall between ... virtual` line on the same floor opens to it is placed against it with no wall's width between them, wherever the line is written; a unit placed beside a room goes against it when every room on its facing side is opened to that room; a `gap` on the place line still wins. The rooms placed after move by that width. The `rooms/area-differs` note these rooms gave is gone. Rooms placed `at x,y` or as polygons are not moved. No new code in the record.

### 2026-11-25: the rooms read-back names what it gives raw, and one opening no longer takes its floor with it (WRT-42)

- `grid_describe` and `grid describe --as rooms`: when writing the read-back again is refused on an opening line, that opening is given as `raw opening` on its own (and listed in `rawOpenings`) instead of its whole floor going raw. Every raw opening given on its own has a `# Opening '<id>' is written in Grid's own terms: <why>.` line above it. A floor given raw has `# Written in Grid's own terms, as rooms text does not give this floor back as it is: <why>.`, where `<why>` names the wall or room and what would change (`wall '<id>' stands elsewhere`), or the writing's refusal without line numbers; `rawFloors[].why` is the same. An opening on one of two room sides on one line is written on the side it is in (`in <room> east.2, …`). When writing is refused on lines that are not opening lines, every floor a refused line is on is given raw in the same round, so a plan of many floors no longer runs out of rounds and gives back text that cannot be written; a read-back that still does not settle gives the floors it would change raw. No new code in the record.

### 2026-11-25: a room with no name is drawn and measured by its id (WRT-43)

- A room whose `name` is missing, `null` or not text was `plan/part-left-out` and in no view or
  measure. It is now read with its id as its name, under `plan/value-left-out` with the id as the
  value used (`fix`: write the name, or leave it out to keep the id). A command that writes the
  plan still reads it whole and refuses it with that line. A blank name (`""`) is read as written.
- The drawing labels a room with a blank name with its id; `grid_schedule`, `grid_takeoff`,
  `grid_measure` (rooms, access, use, fit, route, facing, sun) and the estimate name such a room by
  its id, never as `""`, and their `name` fields carry the id too. `grid_view`'s list of nearest
  rooms marks a room with no name `(no name)`.
- `grid_view` with `crop`, or with `room` for `kind=eye` or `kind=3d`, that names a room in no view
  now refuses by saying why: `names room "<id>", which was left out when the plan was read: <the
  reader's fault>`, or `which cannot be drawn: <the check line> (<code>)`. It said the plan had no
  such room before.
- No new code in the record.

### 2026-11-25: every rooms read-back writes back, and a wall with no length never stops Grid (WRT-44)

- `grid_write_rooms` and `grid write`: a worked-out wall whose two ends are one point is left out of the plan (the walls beside it cover the place); the other walls keep their ids. An opening that lands in such a place is refused with its line (`rooms/opening-fit`), and a `raw wall` line whose start and end are one point is refused with its line (`rooms/raw`) where the writing used to throw. `grid write --replace` over a plan holding a wall with no length compares the plans without throwing.
- `grid_describe` and `grid describe --as rooms`: a plan holding a wall with no length reads back without it and without the openings in it, each named in a `# Left out: …` line at the top, and the reading lists them in `leftOut`; the `based on` line still names the file's revision. An opening that runs past its room's side by no more than two tenths of a millimetre is written to fit the side (`0 from north, 1.82875 wide`). Room places and sizes are written to a hundredth of a millimetre when the plan's walls fall there. A dividing line shared by more than two rooms is written `wall between <a> and <b> virtual` for each two rooms across it. A refusal with no line that names a part (an id given twice, a room the check cannot close) gives that part's floor raw, not the first floor still in rooms text. No new code in the record.

### 2026-11-25: door and window lines that name a raw room are placed or refused by name (WRT-45)

- `grid_write_rooms` and `grid write`: a `door|window|opening` line naming a `raw room` on its floor is placed on the room's walls, from the plan's own boundaries and outlines: `between <a> and <b>` in the one wall both rooms' boundaries name, `in <room> <side>` in the one wall whose outside face looks that way (within 45 degrees); `centred` or `<m> from <side>`, measured along the wall (its arc when curved) from the end that lies that way. Swing and hinge are worked out as for any door line, and the answer lists the opening (`d1: door 0.90 m in m, joins west and east; …`). A line that does not say which wall is refused with its line by the codes rooms text already uses: `rooms/no-shared-wall` (no wall in common), `rooms/two-shared-walls` (more than one), `rooms/no-side` (no wall, or several, facing the side; a place measured `of` another room), `rooms/raw` (a room Grid cannot draw), each with the `raw opening {…}` line to write, the wall and offset filled in when known. A floor whose rooms are all raw reads its opening lines, so a line naming no room on it is refused (`rooms/unknown-room`, listing the raw rooms) where it was dropped. No new code in the record.

### 2026-11-25: a rewrite from rooms text says which items it kept, and a taken id names its holder (WRT-46)

- `grid_write_rooms` (and `grid write`) answer a line "Kept the plan's N items where they stood"
  naming each (at most ten, then a count), saying that their ids stay taken and that they are
  changed in the plan file's `items`; then "Worth a look: …" with the check's own sentence for each
  kept item that runs into a wall (`item/into-wall`) or stands in no room (`item/outside-rooms`),
  at most five. Its data has `itemsKept`: each item's `id`, `kind`, `at`, `floor`, `room` (its name,
  or null) and `worthALook`; an empty list for a plan with none and for a scan. `grid write --json`
  has it too.
- `drawingProblems.after` of a rooms-text write counts the plan as written, with the items,
  columns and other parts the file keeps, as `before` always did.
- `grid_place_item` with an `id` a part holds is refused before the library looks, naming the part
  and where it is (an item by its kind, place and room; a room by its name and id; a wall by its
  ends; an opening by its wall; a column by its place). `grid_add_room` and `grid_split_room` name
  the holder of a taken id the same way, and now take an item's or a column's id as taken too.
- No new code in the record.

### 2026-11-25: the walls line holds for rooms sized to centre lines, and on every floor after it (WRT-47)

- `grid_write_rooms` and `grid write`: `at x,y` on a room sized `centre` or `outside` (or under
  `sizes centre`, `sizes outside`) names the south-west corner its size measures to, no longer its
  inside corner, and the first room with no place puts that corner at 0,0. Two such rooms placed
  by their corners whose sizes meet on a line have the wall a `wall between` line, the rooms'
  `walls` or the walls line gives between them, centred on that line; two sized to outside faces
  give up half that wall each. Their inside sizes in the answer come from those walls.
- A walls line applies to the floor it is written on while that floor has no rooms, and to every
  floor after it; a copied floor keeps the walls of the floor it copies. Written after a floor's
  rooms it is said as `rooms/walls-late`, naming the floor and the walls it keeps. A floor whose
  stated `height` differs from the walls line's is said as `rooms/walls-height`; its walls still
  take the floor's height. Both are warnings of the rooms-text answer. No new code in the record.

### 2026-11-25: unknown or misplaced raw input in rooms text is refused by name (WRT-48)

- `grid_write_rooms` and `grid write`: a raw wall, room or opening with a field Grid's plan file does not have (on the part, or inside one of its fields, such as `"center"` in `"arc"`) is refused with its line (`rooms/raw`), the field, the nearest field Grid knows, and the fields that place has; a curve word on a raw wall is answered with the `arc` form, and a facts word with `properties`. A `raw floor` field other than `roof`, `parapet`, `outline`, `homes`, `parking` and `level` is refused the same way (`rooms/raw`), with the floor line for `height`, `elevation`, `slab`, `name` and `building`. A raw floor written with no floor line applies to the ground floor, and the plan then writes `floors` with that one floor. Any `raw <word>` other than `wall`, `room`, `opening` or `floor` (and `pattern`, refused as before) is refused with `rooms/raw` and where that part goes (`raw opening` for a door or window; the plan file's `stairs`, `columns`, `items`, `site`, `bays`, `ramps` or `grids`), where it was `rooms/syntax` with a list of line words. A `plan` line with words after its one name is refused (`rooms/syntax`) with the line written right. `wall between <a> and <b>` and `wall <room> <side>` naming no room of their floor once every line is read are refused (`rooms/unknown-room`) with the nearest room id and the floor's rooms. Each of these is one problem per field or name, all at once. No new code in the record.

### 2026-11-25: a split's new room takes the room's use (WRT-49)

- `grid_split_room` and `grid edit split`: the new room has the use the room had before the split when `new_use` is left out, and the answer's guessed list says so. A room with no use gives the new room none. No new code in the record.

### 2026-11-25: a merge takes out every wall the two rooms share (WRT-50)

- `grid_merge_rooms` (and `grid edit merge`): rooms that share several walls are merged in one call, each shared wall cut where the walls round it meet it, with the doors and windows in the stretches; the answer has a "Took out wall" line for each. With `zones: true`, each stretch is a dividing line (`<wall>-line`). A fact the two rooms state differently is in `notKept` as `"desks" ("28" kept, "40" not)`. A pair whose meeting would leave the merged room with a hole or two parts is refused by name; it was refused for any second wall before. To merge three rooms, call it twice. No new code in the record.

### 2026-11-25: a door on a side with several walls is refused by name, or taken onto the room outside its unit (WRT-51)

- `grid_write_rooms` and `grid write`: an opening line `in <room> <side>` where several of the
  room's sides face `<side>` and no `.k` is written is refused with `rooms/no-side` (it was
  placed in the longest side, with a guess only when two were equally long). The message names
  each side by the word that picks it, its length and the rooms or the outside beyond it, and
  the problem's `fixes` hold the line rewritten with each side that then writes. A `.k` that
  names no side is refused the same way. In a unit, when exactly one such side looks onto
  something other than the placement's own rooms, it is used and `guesses` says so with the
  words for the others; no fix is offered for a line written in a unit. `rooms/two-shared-walls`
  now carries `fixes` too: the line with `in <room> <side>` in place of `between <a> and <b>`,
  one per shared wall the opening is then placed in. A `rooms/no-side` refusal for a side no
  side faces lists the sides by those same words. No new code in the record.

### 2026-11-25: a dividing line takes no wall's width beside a unit, so opened bays keep their module (WRT-52)

- `grid_write_rooms` and `grid write`: the gap between a room or unit and the room or unit it is placed beside is worked out for the rooms that will face each other across it, two by two: the wall between each two (none for a dividing line or `open`, else the wall a line states or their walls), less how far each stands back from its side's face, and the most any two need. A unit's rooms that face nothing across the gap no longer count. A `gap` on the place line still wins. Rooms sized to centre lines or outside faces placed beside rooms sized the same way line up by their sizes as written, not their inside faces, and give no `rooms/out-of-line` note for the half wall each takes off. Rooms sized to inside faces whose opened and walled rooms cannot both keep their sizes still give `rooms/area-differs`. No new code in the record.

### 2026-11-25: a room cut out of a corner against a neighbouring room closes it with its own walls (WRT-53)

- `grid_write_rooms` and `grid write`: a room placed with `inside <room> corner <ne|nw|se|sw>` in a corner the host shares with another room writes with no `rooms/wall-from-gap` warning and no `rooms/gap` refusal naming the host and that room, at any size: the end of the cut-out's wall seen across the corner is read as that wall's end, never as a wall or a gap between the rooms either side of it. Plans that used to get such a warning now get walls of the thicknesses the text states, and pass the drawing's own check where a small cut-out left a room not enclosed or a wall standing in a room. No new code in the record.

### 2026-11-25: an opening becomes a handed door in one call (WRT-54)

- `grid_change_opening` with `type: "door"` and `opens_into` or `hinged` applies the type first,
  so the handing is no longer refused with "Only a door has a handing". Its refusals say "an
  opening". No new code in the record.

### 2026-11-25: rooms-text refusals say what is wrong, and placement edge cases come out as written (WRT-55)

- `grid_write_rooms` and `grid write`: a room line with two places (`at`, `<side> of`,
  `inside ... corner`) or two sizes is refused with `rooms/syntax` naming both. `until` runs to
  the named room's near face, less the wall between, when that room lies across the stretch, and
  with `until near`; elsewhere to its far face as before. A `*` across the placement with no
  `until` takes the extent of the room it is placed beside, and `guesses` says so.
  `repeat ... <setting>=* fill <length>` works out that setting; a row that cannot come out that
  long is refused with `rooms/fill`, and `fill` without one `*` setting with `rooms/syntax`. A row
  whose first unit is placed across a room, or a fixed-length room placed beside a row, that runs
  past that room's end gives `rooms/row-overrun` once, first in `warnings`, and first in
  `problems` when the text is refused. A repeat label ending in digits counts from them and keeps
  their width (`as 001`: `001`, `002`; `as A01`: `A01`, `A02`).
- Rooms sized `outside` placed one beside another give up half the wall between them, so the two
  sizes add up; a room of a unit sized `centre` or `outside` and placed `at x,y` is placed by the
  corner its size measures to and gets the inside thickness from its neighbour (it got the
  round's gap, 0.3 m).
- An opening line may carry a name after its id; it is written to the opening's
  `properties.name`. `opens in` or `opens out` on a door between two rooms is refused with
  `rooms/door-side` and `fixes` holding the line with `opens into` each room. A between-door's
  `<m> from <side>` that misses the shared wall when measured along the side is measured along
  the shared stretch, with a guess. A window `in <room> <side>` that does not stand in the
  side's outside stretch is moved into it, with a guess.
- `open` takes a room (`open <room>`); a bare `open` is said in `guesses` with the room it
  opened to, refused (`rooms/syntax`) on a room placed `at x,y`, and on `inside <room> corner`
  opens the room to its host. A `wall between` line for two rooms placed touching makes that wall
  on their shared line and warns `rooms/wall-on-line`. `rooms/gap` names the size of each room
  that closes the gap to a wall; `rooms/touching` offers `open` only to a room placed beside the
  other, else `open <room>`; `rooms/overlap` offers a corner only to a room that fits.
  `outdoor` or an outdoor kind as the use is refused with `rooms/unknown-use` and `fixes`; a
  room line's `floor <name>` with `rooms/syntax` pointing to floor lines. A wall line's unknown
  word lists the thickness as a bare number. A quote mark inside quotes may be written `\"`.
  No new code in the record.

### 2026-11-25: polygon rooms whose sides are a few degrees out of parallel share one wall (WRT-56)

- `grid_write_rooms` and `grid write`: faces of polygon rooms that run the opposite way within `roomsFaceTurn` (the sine of 5 degrees) and whose gap stays between nothing and `roomsWallWidest` at both ends of what they share are one wall's two faces. The wall runs along the middle line between them; all its pieces between the same two rooms are one thickness, a thickness the text states (the `wall between` line first, then the walls line and any stated thickness) when the gap passes through it, else the gap on average, which `rooms/wall-from-gap` says as before. A new warning, `rooms/faces-turned`, once a floor and in the rooms writer's own codes, names up to six pairs of rooms, the largest turn in degrees and how far a wall's face is off a room's side in millimetres. Sides within CNT-36's `roomsFaceSkew` write as before. No new code in the record.

### 2026-11-25: an entrance door stays leading outside when a room is carved beside it (WRT-57)

- `grid_write_rooms` and `grid write`: a `rooms/no-side` refusal of a `door` or `opening` line
  written in a side partly onto the outside no longer offers, as its only `fixes`, lines that
  place it in a wall to a room; it then offers none and says that the door would lead into that
  room, not outside, with the side's word for a door meant so. A window is offered as before.
  The answer over an existing plan has `toLookAt` (`before`, `after`: the check's `count`, as
  an edit's answer has it; null for a scan) and `doors` (each door that now joins other rooms,
  as an edit's `doors`, one that no longer leads outside first, starting "No longer leads
  outside:"; empty for a scan). The line "Problems in the drawing: a → b." of a rooms-text write
  is now "To look at: c → d, of them problems in the drawing a → b."; `drawingProblems` is as
  it was. No new code in the record.

### 2026-11-25: an edit says which use it read a word as (WRT-58)

- The tools that change the plan answer with one extra line, `Read "<word>" as the use <use>.`, for
  each use word they read as another use (`gym` as `sport`, `cocina` as `kitchen`). A use given as
  it is, in any capitals, adds nothing. The data is unchanged.
- No new code in the record.

### 2026-11-25: one rule for edits on imperfect plans, and answers that lead with what the edit caused (WRT-59)

- The tools that change the plan read a plan with parts the reader leaves out and write it back
  with them as written. The answer says `Left out of the reading, and kept in the file as
  written: …`; data `leftOut` lists them. `grid_mirror` refuses such a plan, naming them.
- The text opens with `This change caused …` when the plan's checks give notes after the edit that
  they did not before, boundary notes first; data `caused` lists each as `{ code, message }`.
- `grid_rename_room` also renames the brief's wishes that name the room and says so.
- `grid_move_room_side` moves a side made of several walls in one line as one.
- `grid_mirror` works on massing; with no walls and no outline it is refused.
- `grid_change_type` with `default` on a wall type with no kind is refused: give interior or exterior.
- No new code in the record.

### 2026-11-25: a default type says how many parts take it (WRT-60)

- `grid_change_type` with `default: true` answers with the count of parts that take the type,
  including parts that name no type. With none, the answer says "No wall takes it", counts the
  interior and exterior walls and offers the other kind. No new code in the record.

### 2026-11-25: rooms laid out from an area get a usable shape (WRT-61)

- `grid_write_rooms` with `layout`: a room the brief gives only an area (or `at_least`,
  `at_most`) keeps its row's depth only while that leaves it no side under `layoutNarrowest`
  and, keeping its area, no more than `layoutLongest` times as long as wide (both Grid's own, in
  `docs/tolerances.md`). In a deeper row it is as narrow as that allows: with `sizes` it keeps its
  area and the outline steps; with `tidy` it is as deep as the row and is listed in `notKept`.
  No row is shallower than its area rooms' shortest side. No new code in the record.

### 2026-11-25: polygon points read with their unit (WRT-62)

- `grid_write_rooms` and `grid write`: polygon points take `10ft,0ft`, `12'6",4m`, `360cm,0` and the like.
  A point with a length Grid cannot read is refused as `rooms/units` or `rooms/syntax` naming the
  word. A polygon with a unit in any point is taken as meant, so no `rooms/size-question` is asked of
  it; a long polygon reads back (`describe --as rooms`) with `m` on its points. No new code in the
  record.

### 2026-11-23: a guide for agents, sample plans, a quick-start and the plan's JSON Schema (CMD-7)

- The server's instructions are sent on `initialize` too, not only on `server/discover`, and now
  carry the answers to the first questions (a stair, the use words, inside sizes, dividing lines,
  L-shaped rooms) and point to the guide and the schema. The README, the guide, the skill and the
  instructions share these paragraphs word for word.
- `resources/list` offers `grid://guide` (`text/markdown`) and `grid://schema/plan`
  (`application/schema+json`) after the preview page. The MCP Apps extension in the capabilities
  still lists only the preview page's type.
- No new code in the record.

### 2026-11-22: areas to the party walls, outdoor space by a stated rule and free floor (ARE-14)

- `grid_areas` takes `outdoor_rules`: by kind of outdoor space (`garden`, `courtyard`, `terrace`,
  `balcony`, `light-well`, `porch`, `carport`, `other`), `{ share, rule }`, the share from 0 to 1
  and the person's rule with where it comes from; an unknown kind, a share outside 0 to 1, an
  empty rule or another field is refused by name.
- Its data gains, on a plan that lists flats, each flat's `toPartyWalls` (`grossInternal`,
  `grossExternal`; null when its rooms could not be joined) and `notInFlatsToPartyWalls` for the
  rooms in no flat; on a flat that holds outdoor space, `outdoor` (`area`, `weighted`). On a plan
  with fixtures it gains `fixtures` and `free`, and so does each floor and flat with fixtures in
  the rooms it counts; a zone (CNT-8) that holds a fixture's middle gives its own `fixtures` and
  `free`. On a plan with outdoor space the data now holds `outdoor`, whose `weighted` adds `kinds`
  (each kind a rule counts: `kind`, `area`, `share`, `counted`, `rule`) and `withNet`.
- `measures` lists `partyWall` ("Area to the party walls") on a plan that lists flats and
  `freeFloor` ("Free floor") on a plan with fixtures; `MEASURES` in the library holds both. The
  text prints each flat's area to the party walls after its net in the gross measures asked for,
  the common parts' after "In no flat", the rule's sentence after the flats, a free floor line,
  and after the outdoor space either "No rule you stated counts any of it, so it is left out of
  every total." or each kind counted by the stated rule and the net with it.
- In the library, `planAreaFigures(plan).flats[].toPartyWalls` and `notInFlatsToPartyWalls`, and
  `partyWallArea` in `geometry/partyWalls.ts`.
- No new code in the record.

### 2026-11-22: the unit mix, the door and window schedules by type, and marks on the drawing (ARE-15)

- `grid_schedule` takes `of=doors` and `of=windows`: `rows`, one per type in kind, width and
  height order, each with `number`, `basis` (`kind-and-size`; CNT-15's named types will be
  `named`), `key` (`door:0.9x2.1`, `door:sliding:2.2x2.1`, with `:opens:<w>x<h>` when the plan
  states the part that opens), `type`, `kind`, `width`, `height`, `opens`, `sills`, `count`,
  `marks` and `items` (each `mark`, `id`, `floor`, `floorName`, `sill`, `handing`, `between`);
  `count`; `rule`. Its CSV has one row per type, its marks joined by `; `.
- With `of=openings`, each row has `mark` (`D1`, `W1`, `O1`: its type's letter and its place among
  that type's openings in the schedule of every floor) and `typeKey` (null for a doorless
  opening); the CSV has a `mark` column after `number`, and the text starts each line with it.
  With `of=rooms`, each row has `mark`, the room's number in the schedule of every floor. A mark
  is the same when one floor is asked for.
- With `of=flats`, each `mix` row has `bedrooms` (the bedrooms of each flat of the type when they
  all have as many, else null), in the text (`1 bedroom each`) and the CSV's `bedrooms` column.
- `grid_view` kind=plan takes `schedule` in `marks` (up to 4 marks): each room's and opening's
  mark, drawn in a box, one for each row of the room and opening schedules on that floor.
- No new code in the record.

### 2026-11-22: named wall, door and window types, materials and room finishes (CNT-15)

- The plan format holds `types` (convention C24): `walls`, `doors` and `windows`, each type an
  `id`, a `name` and optional values, and `defaults` (`walls` by kind, `door`, `window`). A wall
  names its type in `wallType`, a door in `doorType`, a window in `windowType`; a room or zone may
  state `finishes` (`floor`, `walls`, `ceiling`, `skirting`). The reading fills what a part leaves
  out from its type and lists it in the part's `typed`, which is Grid's reading only and never
  written back.
- New tool `grid_change_type`, after `grid_change_opening`: `of` (`wall`, `door`, `window`),
  `type`, the values to set (`name`, `thickness`, `height`, `width`, `sill`, `kind`, `glazed`,
  `material`), `clear`, `parts`, `default`, `out`. It answers as every change does. 32 tools.
- `grid_rename_room` takes `floor_finish`, `wall_finish`, `ceiling_finish` and `skirting_finish`
  (`none` takes one out). `grid_merge_rooms` refuses to merge two rooms that name different
  finishes for one surface unless `zones: true`, and a merged room takes a finish only the second
  room names.
- `grid_schedule` takes `of=finishes`: `rows` (each room, then each zone with a finish of its
  own: `id`, `name`, `floor`, `zoneOf`, `surfaces` with each surface's `finish` and `quantity`),
  `totals` (`surface`, `finish`, null when not stated, `unit`, `quantity`, `rooms`) and `rule`.
  With `of=doors` or `of=windows`, a row of a named type has `basis: 'named'`, `key`
  `door-type:<id>` (the size after it for openings that state their own), `typeId`, `name`,
  `material` and `glazed`, and comes first; every other row has those four null. The CSV gains
  `name` and `material` columns after `type` when a row is named. An opening schedule row's
  `typeKey` is the named type's key for an opening of one.
- `grid_takeoff` gives `wallTypes` (`type`, `name`, `kind`, `material`, `glazed`, `count`,
  `gross`, `net`, `face`) and `finishes` (each finish's total) on a plan that names any, and both
  rules in `rules`; its CSV adds `wall type` and `finish` rows. With `for=estimate`, walls of a
  named type are keyed `wall-type:<id>:<thickness>`, doors and windows `door-type:<id>` and
  `window-type:<id>`, and each named finish `floor:finish:<name>`, `wall_finish:finish:<name>`,
  `ceiling:finish:<name>` and `skirting:finish:<name>`; the other lines are as before, less what
  those take.
- The IFC: every wall material layer whose material the plan does not state is of the material
  `Not stated` (was one per kind, `Exterior wall`); a named type's wall type, door style and
  window style take its name and its tag `wall-type:<id>:<thickness>`, `door-type:<id>`,
  `window-type:<id>`, and its material.
- New codes `type/unknown`, `type/duplicate-id` and `type/wrong-part`, each worth a look.

### 2026-11-22: columns and a structural grid (CNT-16)

- Plan format (C25): `columns` (`id`, `shape` `square` or `round`, `width`, `depth` for a square
  one only, `at`, `turn`, `height`, `floor`, `through`, `label`) and `grids` (`id`, `name`,
  `origin`, `turn`, `floors`, `x` and `y`, each `spacing` and `names`). All optional and never
  defaulted; version 1. A round column with a `depth`, a set of grid lines whose `names` do not
  match its lines, more than 100 lines in a set and two lines of one grid with one name are
  refused by the schema.
- A room's net area is less the floor its columns cover (inside its outline); the net area's rule
  (`MEASURES.net`, and the IFC's `AreaRule` and `NetFloorArea` description) now says so.
  `grid_areas` gives each room's `columns` (`area` and `ids`) and each floor's `columns`, and a
  note when columns are taken off. On every floor the gross external area is the net area plus
  the floor under columns, the stair rooms counted below, the rooms named outside, the walls and
  the floor no room claims, less what is off its space.
- New left-out lines `plan/column-too-large`, `plan/column-duplicate-id` and
  `plan/column-unknown-floor`: the column is in no view, measure or export. New warnings
  `plan/column-through-floor` (its `through` reaches no floor above its own: it stands on its own
  floor only) and `plan/grid-unknown-floor` (a grid names a floor the plan does not have; it is
  drawn on the others). Each line's thing is the plan, its `also` the column's or the grid's id.
- `grid_takeoff` adds `columns`: per shape the count, the metres of column and the volume, with
  its rule. The describe card says each floor's columns; its agent form writes them as
  `COLUMNS id shape size @x,y`.
- The DXF has two new layer categories, `columns` (`GRID-COLUMNS`) and `structural-grid`
  (`GRID-STRUCTURAL-GRID`, a chain line), which a DXF profile may name. The OBJ and GLB name each
  column `column_<id>`. Dimensions of kind `grid` measure a structural grid's spacing.

### 2026-11-22: parking bays and ramps (CNT-19)

- Plan format (C29): `bays` (`id`, `number`, `at`, `width` across, `length` along, `turn`,
  `floor`) and `ramps` (`id`, `name`, `from`, `to`, `width`, `run` or `start` and `end`, `slope` in
  percent). All optional and never defaulted; version 1. A ramp's `run` with more than 64 points is
  refused by the schema, as a stair's is.
- `grid_takeoff` adds `bays` (per floor: `floor`, `floorName`, `count`, `numbers` in number order,
  `unnumbered`) and `ramps` (`id`, `name`, `from`, `to`, `lower` and `upper` each `{ floor, level }`
  in metres, `width`, `rise`, `length`, `slope` in percent, `oneIn`, `statedSlope`), and the rule
  `takeoff.rule.parking`, only on a plan that states bays or ramps. Its description says so.
- A ramp opens its upper floor's slab: a slab opening of the new kind `ramp`, its `via` the ramp's
  id. The IFC names that opening "Ramp".
- `grid describe` says each floor's bays (`Parking bays (16): 1 to 16.`; agent form
  `BAYS 16 numbers 1-16`) and ramps (`RAMP id lower->upper rise <m> length <m> slope <percent>%`).
- New left-out lines (errors; the bay or ramp is in no view, count or export):
  `plan/bay-too-large`, `plan/bay-duplicate-id`, `plan/bay-unknown-floor`, `plan/ramp-too-large`,
  `plan/ramp-duplicate-id`, `plan/ramp-unknown-floor`, `plan/ramp-same-floor`,
  `plan/ramp-no-rise`, `plan/ramp-no-run`. New warnings: `plan/bay-number-repeated`,
  `plan/bays-overlap` (both bays are still counted) and `plan/ramp-slope-differs` (both slopes are
  kept). Each line's thing is the plan, its `also` the bay's or the ramp's id.
- `grid_measure what=access` now says, in the list of what it does not look at, that a ramp the
  plan states between floors is for vehicles and is not measured there.

### 2026-11-22: a library of fixtures, furniture and typical rooms, placed by name, and one registry of kinds (CNT-20)

- The plan format holds `library` (convention C30): entries `{ name, kind, size, height,
  clearance?, label?, source? }`. An item may name one in `library` and leave out its `kind`,
  `size`, `height`, `clearance` and `label`: the reading fills them from the plan's own entry,
  else Grid's built-in one, and lists them in the item's `fromLibrary`, which is Grid's reading
  only and never written back. An item may state `clearance`, metres of clear floor kept in front
  of it, as wide as it is.
- The item kinds are now `toilet`, `basin`, `shower`, `bath`, `kitchen-run` (fixtures) and `bed`,
  `table`, `chair`, `sofa`, `storage` (furniture), and any kind another program adds through the
  kinds registry. A table or a chair is no longer `item/unknown-kind`.
- New tool `grid_place_item`, after `grid_square_scan`: `name`, `x`, `y`, `turn`, `floor`, `id`,
  `out`. It answers as every change does, with `placed` (the new ids), `fits` and `worthALook`.
  33 tools. New verb `grid edit place`.
- `grid_measure` takes `what=library` (the entries, with `name` one of them) and `name` for
  `what=fit` instead of `width` and `depth`.
- The fixture schedule's rows carry `group` (`fixture` or `furniture`) and `library`. Furniture
  takes no free floor.
- The DXF's fixtures are block inserts (`GRID-DOUBLE-BED-1400x2000`, `GRID-TOILET-400x650`) on
  the fixtures layer, no longer loose polylines.
- New codes, all worth a look: `item/unknown-library` (an item names an entry no library holds;
  it is drawn from what it states), `item/overlap` (an item stands in another) and
  `item/clearance-blocked` (a wall or an item stands in the clear floor an item keeps). A kind
  added through the registry may give lines of its own codes, worded in its own words.

### 2026-11-22: a plan that is part of a larger building: separating walls, what lies beyond, buildings and context (CNT-6)

- Plan format (C23): wall `kind: "separating"`; wall `beyond` (`outside`, `common`,
  `neighbour`); floor `above` (`outside`, `common`, `neighbour`) and `below` (`ground`,
  `outside`, `common`, `neighbour`); `buildings` (`id`, `name`, `floors`); `context` (`id`,
  `name`, `floor`, `points`, `height`). All optional and never defaulted; version 1.
- New finding `opening/between-homes`: a door, a doorless opening or an open side between rooms
  of two different flats, or a door through a wall with a neighbour beyond it. Its `also` holds
  the other home's room. It is never a route, so the rooms behind it may also get
  `room/no-route-out`.
- New finding `flat/no-front-door`: a flat none of whose doors opens onto a room in no flat, a
  common part not drawn, a space not drawn or the outside. Its thing is the flat.
- New not-checked line `floor/not-checked-way-out-common-parts`: the floor's ways on are all onto
  common parts the plan does not draw (a flat's front door through a separating wall, a stand's
  open side with a common part beyond). It takes the place of
  `floor/not-checked-way-out-not-drawn` there, and no `opening/to-undrawn-space` line is given for
  those doors. A rule's `skipped` names the floor under `way_out_through_common_parts`.
- A virtual wall with a room on one side only is an open edge, never a door: one into floor no
  room claims no longer gives `opening/to-undrawn-space`.
- `opening/door-out-above-ground` on a floor that is above the ground only because it states
  something other than `ground` below it says no height (`found` reads "a floor with more of the
  building below it"), and its `values.height` is 0.
- New warnings `plan/building-unknown-floor`, `plan/building-floor-in-two`,
  `plan/building-duplicate-id`: the buildings list's own faults; the building is read without
  what they name.
- `grid_areas` adds `buildings` on a plan that names them: each building's `floors`, `net`,
  `grossInternal`, `grossExternal` and `height`. Each building stacks its own floors from 0.
- A separating stretch of wall reads `separating` in `wallSides`; such a wall is not external in
  the IFC, never a way out or an escape window, and is taken off the gross internal area as an
  outside wall is. The gross external area takes off the half past its middle.
- The describe card's agent form writes a separating wall's kind as `s`.

### 2026-11-22: outdoor space, roofed or open (CNT-7)

- Plan format (C26): a room's `outdoor` (`garden`, `courtyard`, `terrace`, `balcony`,
  `light-well`, `porch`, `carport`, `other`, or `true`, read as `other`) and `roofed` (true or
  false; unstated, a porch and a carport are roofed and every other kind open). Both optional and
  never defaulted; version 1.
- An outdoor space is in no net, gross internal or gross external area, no area by use and no
  flat's area. `grid_areas` marks each one's room with `outdoor` (`kind`, `roofed`), adds the plan's
  `outdoor` (`area`, `byKind`, `roofed`, `open`, `rule`, `weighted`), lists `MEASURES.outdoor` among
  its measures, prints the outdoor space apart, and adds a note; its CSV's `counted` column says
  `outdoor`. A flat's `notCounted` gives `outdoor` as the reason. In the library,
  `planAreaFigures(plan, { outdoorWeights })` weights a kind by a rule the caller states; Grid
  states none. The net and gross internal rules' `cannotSay` now name outdoor space.
- A wall between a room and an outdoor space is worked out as `exterior` (`wallSides`), so
  `wall/kind-differs` no longer fires on a house's outer walls with a garden drawn beside them; a
  wall that bounds outdoor space and no room is outside too. Such walls (`outdoorOnlyWalls`) are in
  no area and set no storey height.
- `grid check`: an outdoor space gets no `room/no-door` and no `room/no-route-to-door-out`; a route
  may pass through it, so a door onto it is a way out only when it leads on to the outside. No
  figure check reads an outdoor space; a bedroom window onto one is a window to the open air.
- Slabs and roofs (`planEnvelope`): on the lowest level an outdoor space has no slab; only a
  roofed one has a roof. The IFC writes an outdoor space as an `EXTERNAL` space with
  `Pset_SpaceCommon.IsExternal` true and `Grid_Space.Outdoor` and `Roofed`; the GLB puts
  `extras.gridOutdoor` and `extras.gridRoofed` on its floor's node; the OBJ writes
  `# grid-outdoor <kind> roofed=<true|false>` before its floor. A plan with no outdoor space
  exports byte for byte as before.
- No new code in the record.

### 2026-11-22: a trace image placed, scaled and drawn under the plan (HND-10)

- `grid_view` (`kind=plan`) draws the plan's trace image under the floor it lies under, and its
  text gains one line on it: its size in pixels, its scale and where that came from, where its
  top-left corner lies and how pixel (u, v) maps to a point of the plan; or why it is not drawn
  (not in the folder yet, not a PNG or JPEG, too large, under another floor or a floor the plan
  does not have). The view frames the picture with the drawing.
- Every tool and command that reads a plan refuses one whose `referenceImage.path` does not end
  in `.png`, `.jpg` or `.jpeg`, naming the path and the project folder.
- `referenceImage` takes `floor`, `at`, `rotation`, `scale` and `calibration` (C31). A
  calibration with two equal points, a length of 0, or a scale beside a calibration is read as
  `plan/value-left-out` on that field alone; the image keeps its path.
- No new code in the record.

### 2026-11-22: a way out leads to open air, and a let is left through common parts (MSG-17)

- New finding `opening/into-closed-court` (rule `door-leads-somewhere`): a door or doorless
  opening through a wall stated `exterior` onto outside floor the walls close in on every side and
  no room claims, with no door on from it to open air, on a floor (or floors joined by stairs) that
  has no other way out. It comes with `floor/no-exit`. The door is never a way out, a route never
  leaves through it, and `grid_measure` no longer routes through it. A piece of floor bounded by a
  dividing line, claimed by a room or narrower than `passableWidth` is not a courtyard.
- New finding `room/through-another-let` (rule `room-reaches-exit`): a let whose every route to a
  way out, up and down the stairs, goes through a room another let holds. A let is a flat (CNT-4),
  or a room with `tenure: "private"` in no flat when some room of the plan is `common` or `shared`;
  a private bathroom, toilet, storage or utility room in no flat is no let and no route passes it.
  The thing is the let's first room; `also` holds its other rooms and the rooms it goes through.
  The report's finding carries `lets` (`own`, `through`) and `flat` for a flat.
- `opening/door-out-above-ground` keeps its code, thing and values, and is now a `not-checked`
  line, not a `finding`. Its wording reads "Where a door from "{name}" leads, {height} m above the
  ground, was not checked: it is not taken as a way out" (and "…on a floor with more of the
  building below it…" with no height).
- `tenure` (CNT-5) is now read by one check, the one above.

### 2026-11-22: walls by kind, detail at 1:50, tints with a key, light files and contrast (SHT-10)

- No new code in the record. No plan field: these are drawing options of the looks (C27 is unused).
- `grid_view` with `look` `dark` now draws the working look, on light paper, and says
  `working (asked as dark)`; a 3D picture is always light. `grid_view` with `colour` `use` now
  draws the key it lists. `grid_preview_sync` still draws the page's own 2D drawing in `dark` for
  a dark page, and hands on a light picture.
- In an SVG, each wall carries `data-wall-kind` (`outside`, `inside`, `partition`) and a window
  above the plan's cut `data-above="true"`; at 1:50 and larger in the technical look, a drawing
  adds `wall-hatches` (each `wall-hatch` with its `data-material`) and `opening-detail` (each
  `frame` and `sill`), and a window's glass is two `window-glass` lines.
- New tolerance entry `sillProjection` (0.03 m); `frameFace`, `frameDepth` and `glassThickness`
  now also size the plan's detail.

### 2026-11-22: one printable sheet at a true scale (SHT-6)

- No new code in the record. No plan field (C32 is unused).
- `grid_sheet` takes layout `drawing`, with `scale` (N in 1:N), `paper` (`A4` to `A0`), `floor`
  and `roomSizes`; these four are refused with layout `client` or `check`. It writes
  `exports/<name>-drawing.pdf`, `.svg` and `.png` and answers with the PNG as its image; its data
  adds `svg`, `png`, `scale` and `paper` (null for a client or check sheet), and `pages` holds one
  page of kind `drawing`.

### 2026-11-22: kinds of door and window, their handing and the part that opens (CNT-14)

- A door or window may state its `kind` and the part of it that opens (`opens`); see
  [Kinds of door and window](plan-file.md#kinds-of-door-and-window-their-handing-and-the-part-that-opens).
  A door with no kind is one swinging leaf, as before; nothing changes for a plan that states none.
- The door-swing check knows the kinds: a pair sweeps a quarter disc from each jamb, a folding
  door a strip one panel deep, and a sliding, pocket, roller or garage door sweeps nothing, so it
  is never `opening/door-blocked`, `opening/door-hits-item` or `opening/doors-collide`, and needs
  no swing. A pair needs only its `swing`: `opening/hinge-without-swing` is given for a pair that
  states a hinge and no swing, never `opening/swing-without-hinge`.
- New code, not checked: `floor/not-checked-door-swings`, one line per floor naming the doors
  (in `also`) whose kind swings or folds and that state neither `hinge` nor `swing`. Before, they
  were left out in silence. It follows from nothing and is no problem (`problems`).
- New codes, worth a look: `opening/wide-single-leaf` (a door 1.5 m wide or more, `wideSingleLeaf`,
  that states no kind; on a plan that may not be in metres it follows from `plan/units-question`),
  `opening/kind-not-for-type` (a kind its type does not take, read as no kind) and
  `opening/part-too-large` (a part that opens larger than the opening, or on a fixed window or a
  doorless opening, read as the whole opening). They are door warnings in the drawing too.
- The escape check measures a window by the part that opens when the plan states one, and a
  `fixed` window as opening nothing. The limit it states now reads "Windows are measured by the
  part that opens where the plan states it, else as drawn: the part that opens may be smaller".
- `grid_change_opening` takes `kind`, `hinged` (`left` or `right`, as seen from a room) and
  `seen_from` (a room id or `outside`; the room it opens into when left out). `grid_write_rooms`
  reads a kind word, `hinged left|right [seen from <room>]` and `part <w> [x <h>]` on a door or
  window line, and `grid_describe as=rooms` writes them back.
- `grid_schedule`: grouped, a row has `kind` (null when not stated) and each kind and size is a
  row of its own, `2 × sliding door …`; the CSV adds a `kind` column only when some opening
  states one. With `of=openings`, each row has `kind`, `opens` (`width`, `height`, or null) and
  `handing` (`opens into "Hall", hinged on the left`, or null), in the text too; the CSV adds
  `kind`, `opens width m`, `opens height m` and `handing` columns only when some row has one.
- The 3D files (OBJ, GLB) hold each door's and window's `frame_`, `leaf_` and `glass_` objects,
  the glass in a material of its own; the IFC fills each door and window with its frame, leaves
  and glass (the glass styled), and types it by kind (`door:sliding:2.2x2.1`, IFC operation
  `DOUBLE_DOOR_SLIDING`, `ROLLINGUP`, …). A door's leaves hang closed from the face of the wall it
  opens toward.
- `grid_diff` names a door or window of another kind (`now sliding (was double)`) and another part
  that opens (`part that opens the whole of it → 0.5 m`) among its change lines.
- A door or window pattern (LVL-8) carries its opening's `kind` and `opens`, with its `hinge` and
  `swing`, into every opening it makes.
- In the DXF (with HND-1's blocks), a door or window of a kind other than one leaf, or one that
  states its part, is a block of its own named with its kind (`GRID-DOOR-SLIDING-2400x200`), and
  what its symbol shows above the cut or hidden in the wall is dashed on `GRID-OPENINGS-ABOVE`
  (the profile's category `openings-above`), a layer listed only when something is drawn on it.
- With MSG-11, CNT-14's four codes are said in every language Grid writes, from the message
  files like every other code: `opening/wide-single-leaf`'s `values` hold `wide` (1.5, in metres)
  and `floor/not-checked-door-swings`' hold `count` (the doors are in `also`). The sheet's
  schedule of doors and windows names each kind (`puerta corredera`) and says the part that opens
  and a door's handing in the sheet's language; `grid_schedule`'s `handing` stays English, as the
  other measures do.
- With CNT-18, a door or window of any kind may stand on a curved wall: it is drawn, checked
  and swept from its straight hole (the chord between its edges), and its frame, leaves and glass
  stand square to that chord in 3D, the OBJ, the GLB and the IFC. A handing said in rooms
  (`opens_into`, `hinged`) reads the curve's faces as it reads a straight wall's.

### 2026-11-22: a curved wall (CNT-18)

- A wall may state `arc`: `{ centre: [x, y], sweep }`, the angle in degrees it turns through
  round `centre` from `start` to `end` (counter-clockwise positive; 360 is a whole circle, its
  `start` and `end` one point). Offsets, widths and lengths along it are along the curve, and an
  opening's hole is the straight chord between its edges. Every figure (areas, lengths, routes,
  facing) follows the curve; a plan with no curved wall answers exactly as before.
- New codes, errors about a wall (`thing.kind` `wall`), which leave the wall out of every view,
  measure and export: `wall/arc-ends-apart`, its end is not on the circle where the sweep takes
  its start (further than `arcEnds`, 5 mm), and `wall/arc-too-tight`, its radius is no more than
  half its thickness. An `arc` the reader cannot read (no centre, a sweep of 0) is read as not
  stated, as a hinge is (`plan/value-left-out`), and the wall is drawn straight.
- `grid_export` adds `approximated`: each curved wall, and each room along one, that the file
  writes with its curve as straight pieces, as `{ kind: "wall" | "room", id, floor }`, and a
  line in its text that says so. The DXF writes a curved wall's faces as true arcs and names only
  the rooms; the IFC writes its axis as a true arc and names the walls and the rooms; the OBJ and
  the GLB name both. The file says it too, beside what it leaves out: `Grid_Approximated` in an
  IFC, the left-out layer in a DXF (`GRID-LEFT-OUT`, or the profile's), comment lines in an OBJ,
  `asset.extras.gridApproximated` in a GLB. In the DXF a curved wall's outline and its fill (HND-1's
  hatch) have their faces as true arcs, on HND-1's wall layers and pens. A plan with no curved wall gets none of it, and its files are as they were.
- `grid_describe` gives a curved wall's centre and sweep (`arc(5,5 360°)` for an agent, "curving
  360° anticlockwise round 5, 5 (radius 3, 18.85 along the curve)" for a person). Read back as
  rooms text, a floor with a curved wall is given in Grid's own terms (`raw` lines), which keep
  the curve.
- The edits that move, cut or measure from a side of a room refuse a curved wall, naming it
  (`isError: true`): rooms text and the room edits draw straight walls. `grid_change_opening`
  changes an opening on a curved wall along the curve, measured from its start or its end;
  `grid_mirror` mirrors a curved wall's centre and turns its sweep the other way.
  `grid_square_scan` leaves a curved wall as it is, says so among what it guessed, and refuses to
  square a wall whose end meets one.
- The IFC's base quantities (HND-2) measure a curved wall along its curve: `Length` is its length
  along the arc, `GrossFootprintArea` and the volumes its body by the straight pieces.
- With VEW-9, CNT-10 and VEW-4: `grid_measure what=route` and `grid_describe length=walk` walk
  through a door in a curved wall square to its straight hole, and cross a curved dividing line
  at the middle, along the curve, of the stretch the two rooms share; `grid_takeoff for=change`
  measures a curved wall to be demolished or new along its curve, and a whole circle has no ends
  to make good; a click on the preview's 3D picture meets a curved wall along its curve. A curved
  wall in a plan with phases is drawn and exported on its phase's layer, with its arc.
- With MSG-11: `wall/arc-ends-apart` and `wall/arc-too-tight` are said in every language, as
  the other wall codes are; `grid_describe` gives a curved wall in the language asked
  for ("en curva de 180° en sentido antihorario…"). The refusals of an edit on a curved wall, the
  export's line on its approximations and the files' notes stay English, from keys of the message
  files, as the other edits' and exports' words do.

### 2026-11-22: every language, starting with Spanish (MSG-11)

- `inspectPlan(raw, { language })`, `grid check --lang`, and a `language` argument on `grid_check`,
  `grid_describe`, `grid_view` and `grid_sheet`: `en` (the default) or `es`. Left out, the plan's
  own `display.language`. The codes, kinds, things, ids, figures, `fixes` and `values` are the
  same in every language; the `label`, each line's `message`, `found`, `needed` and `fix`, the
  checks' titles, the coverage reasons and the limits are said in the language. A Spanish record
  writes figures with a decimal comma unless the plan's `display.decimal` says otherwise.
- The record has `language` when it is not English. Each line has `values` when its words name a
  figure, a name, an id or a place: the values its wording was made with, by the names the
  wording gives them (`{width}` is `width`), a figure as a number rounded as the words give it.
- A room's use may be written by its label in any language Grid writes: `dormitorio` is
  `bedroom`, and is checked as one. A room's name is never translated.
- The Spanish words are a draft translation, not reviewed by a person yet. Retell from the codes
  and values when in doubt; the label is "Orientación general, no sus normas locales".
- No line in Spanish uses cumple, aprobado, conforme, homologado, certificado, válido, autorizado
  or their kin (`approvalWords`).
- The codes the same day's MSG-5, COD-3, CNT-8, LVL-6 and LVL-8 add (`plan/no-walls`,
  `opening/above-roof`, `room/zone-not-in-room`, `floor/rooflight-misplaced`,
  `floor/dormers-not-drawn`, and the six `pattern/…` codes) are said in every language too, and so
  is a facade's caption. A line for several rooms (MSG-5) has its own wording for many in each language
  (`check.<wording>.many`), the same English as before. So are BRF-3's: the plot check's title,
  limit and skip reasons, `plan/setback-short`, `plan/over-boundary`, `plan/boundary-crosses`,
  `plan/not-checked-boundary` and `plan/site-things-drawn-only`, the boundary's edges by name
  (`the east boundary` is `la linde este`), and `grid describe`'s lines on the plot. Their lines'
  `values` hold `edge`, `distance`, `past` and `asked`.
- CNT-17's `plan/not-checked-access` is said in every language too (its counts of rooms and
  routes by key), and LVL-9's section picture in `grid_view` (`kind=section`) and `grid draw
  --section` takes the language: its title, level names, heights and list of what Grid took. The
  section's data keeps `assumed[].words` in English, as the tool's text; `grid_measure
  what=access` answers in English, as the other measures do.
- COD-8's `firm/` lines are said in every language too: their message, found, needed and fix,
  the heading "The firm's own standards" over them in `grid check` and `grid_check`'s text
  (`Las normas propias del estudio`), the counts and the full report's list of the standards.
  Their `values` hold `figure`, `measured` and `file`; the record's `firm.heading` stays the
  English heading, as data. Where a part was measured (`found`) is said by key too; why a firm's
  file was not read (`firm/not-read`'s found) keeps the reader's English.
- HND-11's `room/taped-differs` and `plan/taped-not-measured` are said in every language too,
  and so are `plan/far-from-origin`'s new words (the site's origin it measures from) and the
  "Taped against drawn" table in `grid check` and `grid_check`'s text (`Con cinta frente al
  dibujo`). Their lines' `values` hold `taped`, `drawn`, `off` and `within`, in metres; the
  record's `taped` rows are data and the same in every language. The table in every change's
  answer stays English, as the rest of that answer.
- CNT-10's `plan/read-after-work`, `opening/phase-wall` and `room/phase-wall` are said in every
  language too, and so are the drawing key's phases (`Muro existente`, `Muro nuevo`, `A demoler`)
  and `grid_describe`'s sentence on the work. `plan/read-after-work`'s `values` hold `existing`,
  `demolished` and `new` (counts of walls, openings and rooms together) and `base`. VEW-9's walk
  (`grid_describe length=walk`, for a person) takes the language, its pictures named in it
  (`imagen 1`); the agent's form of the walk stays as it is. WRT-7's sheet in the person's units
  takes the language too: Spanish words, the display's units, and the language's decimal mark
  unless the display states one. `grid_measure what=route`, `grid_takeoff for=change` and the
  preview answer in English, as the other measures and tools do.
- BRF-4's `floor/past-outline` is said in every language too, and so is a floor outline too far
  from the origin to join. HND-12's scan notes and refusals (`grid write --scan`, `grid_write_rooms
  scan`) and BRF-4's site limits (`grid_measure what=site`) answer in English, as rooms text and
  the other measures do.
- CNT-4's six `flat/` codes are said in every language too, a flat is named by key (`Vivienda
  "A"`), and so are the sheet's flat schedule and its mix by type (`Cuadro de viviendas`, its areas
  with the language's decimal mark). `grid_areas`' and `grid_schedule of=flats`' answers stay
  English, as the other measures do.
- LVL-5's `wall/through-floor`, `floor/out-of-line`, `room/stair-shifted` and `room/lift-shifted`
  are said in every language too, and so are `floor/not-checked-doors-not-drawn`'s wordings by
  the openings' type (`esta ventana`, `estas puertas`) and `room/cross-floor`'s new `needed` and
  `fix`. A shifted stair's or shaft's lines have `values` `ways` (east or north, in metres) or
  `sideWays` (its sides, for a shaft not moved as a whole); the finding's `shift` is data and the
  same in every language. A coordinate pair in Spanish is written `(1,20; 0,00)`.
- BRF-6's first layout (`grid_write_rooms layout`, `grid write --layout`) and the alignment offered
  for a door between rooms that share no wall answer in English, as rooms text does.

### 2026-11-22: a first layout from the brief, and a door's alignment (BRF-6)

- `grid_write_rooms` takes `layout` (`tidy` or `sizes`) in place of `rooms`, which is no longer
  required: one of three, with HND-12's `scan`. A call with none of them, or more than one, is
  refused naming them (`Pass layout or scan, not both.` for those two). It writes a first layout
  of the brief beside the plan as rooms text, refused when there is no brief, it can't be read, or
  it holds no room with a size. Its receipt adds `layout`: null when rooms text or a scan was
  passed (and a layout's receipt carries `scan: null`); else `shape`, `rooms` (the rooms
  text written, to change and send back), `outline` (east-west by north-south, m), `added` (the
  hall Grid added, by name, or null), `notKept` (each size not kept: `room`, `name`, `text`, the
  brief's own line for it with how much its area changed, and `by`, that change in m²),
  `notPlaced` (each room of the brief not placed, with why) and `touch` (`wished`, `held`). The
  text adds the same, then the rooms text. `grid write --layout tidy|sizes` does the same, and its
  `--json` adds `layout`; it refuses `--layout` with a rooms file or with `--scan`.
- A door between two rooms that share no wall (`rooms/no-shared-wall`) is refused, when one
  room's other alignment would make them share one, with `With line 3 written '…', they share a
  wall.` at the end of the message. The core's `compileRoomsText` gives the same as data on the
  problem: `fixes`, each `{ line, text }`. A refusal of the tool stays text, as every refusal is.
- A wall height the rooms text does not state is no longer written into the plan file as Grid's
  default with an `unstated` beside it, which the check then named as a field it does not know;
  the reading fills it, as for any wall written without one.
- No new code in the record.

### 2026-11-22: walls through floors, and floors that line up (LVL-5)

- The plan format takes a wall's `through` (C19): the highest floor it rises through. A room on
  any floor it stands on may list it, so `room/cross-floor` is no longer given for such a wall.
  An opening in it may reach as high as the wall rises, measured from the wall's own floor, so
  `opening/too-tall` compares with that height; openings one over the other in it are not
  `opening/overlap`. `plan/unknown-field`'s list of a wall's fields now names `through` after
  `floor`.
- A floor and a room take `overhang: "meant"`: the floor's outline, or the stair room or lift
  shaft, does not line up with the floor below on purpose.
- New codes: `wall/through-floor` (`worth-a-look`): `through` names a floor the plan does not have
  or one not above the wall's own, and the wall stands on its own floor only.
  `floor/out-of-line` (`worth-a-look`): a floor's outline reaches past the floor below, or sits back
  from it, by more than `stackShift` (0.05 m); its message names the side, how far and the box of
  each stretch, up to three, then how many more. `room/stair-shifted` and `room/lift-shifted`
  (`finding`, under the check `stairs-line-up`): a stair room or lift shaft that joins the one below
  but is moved from it; the finding carries `shift` (`east`, `north`, in metres, `sides` for a shaft
  not moved as a whole, and the `upper` and `lower` boxes), and its message says which way, how far
  and where both stand. None is given for a floor or room marked `overhang: "meant"`.
- Wording changed: `floor/not-checked-doors-not-drawn` names its openings by their type ("this
  window could not be drawn, so it and what rests on it were not checked: …", "these doors and
  windows …"), and so do its `found`, `needed` and `fix`; the notice carries `openingKinds`. It no
  longer calls a window "doors or windows" (lab A-16). `room/cross-floor`'s `needed` and `fix`
  mention a wall that rises through floors.
- With VEW-4 and CNT-10: `grid_preview`'s `parts` list a wall through floors, and an opening in
  it, on each floor it is drawn on, and a click on the 3D picture meets the wall up to its whole
  rise; `grid_takeoff for=change` takes a wall through floors off once, whole, its height its whole
  rise, and `floors` takes it in when it stands on any floor named.
- With BRF-4: a floor that states an outline and has a wall rising through it from below is not
  massing, so `grid_check` gives its `floor/unclaimed`, as `grid_areas` measures it.
- `resultVersion` stays 1.

### 2026-11-22: flats, flat types and the mix (CNT-4)

- The plan format takes `flatTypes` (each `id` and `name`) and `flats` (each `id`, `name`,
  `type`, `rooms` by id, at least one, on one floor or several, and `mirrored`), C18. Both are
  optional and never defaulted; `plan/unknown-field`'s list of the plan's fields now names them
  after `taped`.
- A new kind of thing, `flat`, and six codes, all worth a look and none leaving out more than the
  ids they name: `flat/unknown-room`, `flat/room-in-two` (the room stays in the flat whose
  id comes first), `flat/unknown-type`, `flat/duplicate-id` (the first flat with the id is read),
  `flat/duplicate-type` (about the plan, its `also` naming the type) and
  `flat/zone-without-room`. A plan with no flats gets no new line. `resultVersion` stays 1.
- `grid_areas`, only on a plan that lists flats: `data.flats`, each flat's `id`, `name`, `type`,
  `typeName`, `mirrored`, `floors`, `net`, `byFloor`, `rooms` (counted), `notCounted` (`id`,
  `why`: `zone`, `outside` or `stair-below`), `leftOut` and `state`; and `data.notInFlats`, the
  net area of the rooms in no flat. The text adds "Flats, as the plan lists them:" with a line
  per flat and "In no flat", and the rule for a flat's area. The CSV adds a row per flat
  (`counted` is `flat`) and one for the rooms in no flat, before the totals.
- `grid_schedule` takes `of=flats`: `rows` (each flat numbered in id order, with `type`,
  `typeName`, `mirrored`, `floors` by name, `rooms`, `bedrooms`, `area`, `state`), `mix` (each
  type: `type`, `name`, `flats`, `mirrored`, `share`, `area`, `each`), `total`, `notInFlats` and
  `rules`. With `of=rooms` on a plan that lists flats, each row has `flat` (the flat's id, or
  null), the text says the flat, and the CSV gains a `flat` column after `state`.
- The drawing (`grid_view`, `grid draw`, the sheet) draws each flat's outline, a chain line in
  the paper's colour along the middle of the walls round its rooms (`data-part="flat"`). The IFC
  writes an `IfcZone` per flat with an `IfcRelAssignsToGroup` of its spaces and a `Grid_Flat`
  property set. `grid sheet --layout check` ends with a flat schedule page on such a plan.

### 2026-11-22: a plan from a phone room scan (HND-12)

- `grid_write_rooms` takes `scan`, a room scan file in the project (Apple's room model as JSON),
  in place of `rooms`; `rooms` is no longer required, and passing both or neither is refused.
  The answer's data gains `scan`: `null` for rooms text, else `evidence` (the file kept beside
  the plan, `<plan>.scan.json`), `paired` (each wall made from two faces: `wall`, `faces`,
  `thickness`), `oneSided` (the walls with a face on one side only), `areas` (each room's `area`
  beside the scan's `scanArea`, `from` `floor outline` or `wall faces`, and `difference`, a
  fraction), `assumed` (`text`, `parts` with `part` and `id`, and `value` or null), `leftOut` and
  `match` (`kept`, `fresh`, and `gone` with `scanId`, `part` and `id`). `rooms`, `walls`,
  `openings`, `warnings`, `verdict`, `drawingProblems`, `brief`, `reminder` and HND-11's `taped`
  are as for rooms text; `guesses` is empty.
- A plan written from a scan marks every part `scanned` and each assumed value `assumed`, so
  `grid_check` gives one `plan/value-assumed` line (`to-confirm`) for each outside wall's
  thickness and each fixture's turn. No new message code and no new tool.
- A refusal of the scan has a code of its own in its text's place (`scan/not-read`,
  `scan/no-walls`, `scan/same-id`, `scan/not-closed`, `scan/outline`, `scan/plan-changed`,
  `scan/same-file`, or a rooms-writing code such as `scan/gap`), and names the part and the
  limit, never the scan's text.

### 2026-11-22: massing before walls, and the person's site limits (BRF-4)

- A floor may state its `outline` (C17), its outside face before any wall, and how many `homes`
  and `parking` spaces it holds ([plan-file.md](plan-file.md#a-floor-outline-before-the-walls)).
  The outline is joined with what the floor's walls enclose: the slab, the roof, the gross
  external area, the plot's footprint and the floor-above line all take it. A floor with an
  outline and no walls is massing. A plan that states no outline answers as before.
- On a massing floor, `grid_areas` gives `grossExternal` and a null `grossInternal` with the
  floor's `why`; its floor carries `massing: true` (left out on every other floor), and the
  notes name the massing floors. `grid_areas` adds `storeys` (`above`, `below`, `storeys` by
  level with their `floors` and `below`, `empty`), and a "Storeys:" line when a floor is massing.
- A new worth-a-look line, `floor/past-outline`: the floor's walls reach past the outline it
  states, with the area past it. A massing floor gives no `floor/unclaimed` and no
  `floor/empty-top`, and a plan whose only content is outlines no `plan/empty`. A floor whose
  walls and outline leave floor no room claims gives `floor/unclaimed` for it, as before.
- The brief's `figures` take the person's site limits: `plot_coverage` (a percentage),
  `floor_area_ratio` (with `measure`, `gross_external` or `gross_internal`), `building_height`
  (metres) and `parking_per_home`. Their brief lines are met, missed or open, as the others.
- `grid_measure what=site` adds to its `answer`: `storeys`, `limits` (each with `limit`, `edge`,
  `state` `met`, `missed` or `not-measured`, `used`, `allowed`, `most`, `unit`, `rule`, `why`,
  `assumed`, `source`) and `brief`, and its text the massing lines and "Site limits". The
  plan's set-backs are among the limits, edge by edge.

### 2026-11-22: the preview, shared with the person (VEW-4)

- `grid_preview` writes the preview record beside the plan (`<plan>.preview.json`), so its hint
  is now write-file (`readOnlyHint` false, `destructiveHint` false). It takes `highlight` (ids,
  an empty list for none) and `camera` (a record `grid_view` returned), and `room` now frames the
  room. Its answer carries the picture the preview shows, as `grid_view` draws it, and its data
  gains `highlight`, `selected`, `camera`, `revision`, `planFile`, `previewFile` and `shown`;
  `view` is now the view shown (`2d` when none was set) where it was null when left out. With no
  argument but `plan` it no longer refuses: it reads what the person selected and writes nothing.
- A new tool after it, `grid_preview_sync`, the preview page's own call, which an MCP Apps host
  lists for the page only (`_meta.ui.visibility: ["app"]`). 31 tools.
- The server offers resources: `resources/list` and `resources/read` give the preview page,
  `ui://grid/preview`, of type `text/html;profile=mcp-app`. `initialize` and `server/discover`
  say `resources: {}` and `extensions: { "io.modelcontextprotocol/ui": { "mimeTypes": [...] } }`.
  An unknown resource is refused with -32002, without repeating its address.
- `@ongrid/floorplan/geometry` exports `pickInModel` and `pictureRay`: the part of the model a
  point on a 3D picture shows, through its camera record.

### 2026-11-22: a route's length, and the walk-through (VEW-9)

- `grid_measure what=route`'s `answer` adds `length` (metres walked, null when a room on the way
  has no outline) and `legs` (`room`, `length`: each room's share, in order; the holes through
  the walls are the rest). The text adds "Walked, …: each room's share, and … through the walls."
  and the rule it is walked by. With `width`, `way` and `shortest` each add `length`.
- `grid_describe` takes `length=walk`, `floor` (with `walk` only; an unknown floor is refused
  naming the plan's floors, whatever the length) and `pictures` (with `walk` only). Its data adds
  `pictures`: `picture`, `room`, `floor`, `eyeHeight`, `heading`, one per picture, which come
  after the text as image content, at most 12. Every other length answers as before.
- An answer may now carry several pictures (`images`), after the one `image` some tools give.

### 2026-11-22: existing, demolished and new, and a fit-out on a fixed shell (CNT-10)

- A wall, an opening and a room may state `phase`: `existing`, `demolished` or `new`, and a plan
  may name a `base` plan it is fitted out in ([phases](plan-file.md#existing-demolished-and-new)).
  A plan with neither answers exactly as before.
- In a plan with phases, every measuring tool (`grid_areas`, `grid_measure`, `grid_schedule`,
  `grid_takeoff`, `grid_describe`, `grid_find`, `grid_count`, `grid_compare`) and every check
  read the building as it will be after the work. `grid_areas` adds a first note saying so;
  `grid_describe` adds a sentence (person) or a `WORK` clause (agent) with the counts by phase.
- New codes: `plan/read-after-work` (`not-checked`, one line on a plan with phases, with the
  counts and the base), `opening/phase-wall` and `room/phase-wall` (`left-out`: an opening or a
  room that stands when its wall does not). The drawing check reads each state on its own, so a
  widened door's old and new openings, or a wall rebuilt where one is demolished, are no
  `opening/overlap` or `wall/duplicate`; a fault of a part to be demolished is reported as it
  stands before the work. `resultVersion` stays 1.
- `grid_diff` takes `since: "phase"`: the plan before its work against after it. `since` in its
  data is `{ kind: "phase", name: null, at: null, commit: null }`.
- `grid_takeoff` takes `for: "change"`: the work as three lists, each line with a new `list`
  (`demolish`, `make good`, `new`) and keys a rates file prices (`demolish:wall:interior:0.1`,
  `make_good:infill:exterior:0.3`, `new:door:0.9x2.1`). The answer's shape is `for=estimate`'s.
- The tools that change a plan: in a plan with phases what they add is `new`, a door, window,
  wall or room they take out of what stood before stays, `demolished`, and an opening they
  change keeps its old self beside it as `<id>-before`, demolished; a wall or room that stood
  before and is moved, cut or reshaped is changed in place and named in `couldNotKeep`. In a
  fit-out, a change that touches a base wall or opening is refused, naming them, and nothing is
  written.
- `grid_view` and `grid_export`: walls and openings to be demolished are drawn dashed, new walls
  filled, and the key lists the phases; the DXF puts each wall on `GRID-WALLS-EXISTING`,
  `-NEW` or `-DEMOLISHED` and the openings to be demolished on `GRID-OPENINGS-DEMOLISHED`; the
  IFC gives each element a `Grid_Phase` set.

### 2026-11-22: the person's own units, from rooms text to the sheet (WRT-7)

- Rooms text takes a length with its unit in one word (`360cm`, `12ft`, `12ft6in`, `12'6"`); a
  plain number is still metres. A unit it cannot read is refused as `rooms/units`, with the
  forms it takes.
- A `display` line in rooms text (`display ft-in`, `display mm decimal comma`) writes the plan's
  `display`, and `grid_describe as=rooms` writes it back. The plan file stays in metres.
- `grid_sheet` writes its figures, area tables and schedules in the plan's `display`: square feet
  with feet and inches, and a decimal comma when chosen. A plan with no `display` is unchanged.
- The server's instructions ask the agent to settle the person's units with the brief and to ask
  only when the person's words and place do not say. No field of the result record changes.

### 2026-11-22: a survey drawn from its own numbers (HND-11)

- A wall may be placed by a face (`face`, `left` or `right` walking from start to end), with its
  thickness stated or left out; Grid reads it on its centre line and writes it back by its face.
  Nothing in the record changes for a plan with no `face`.
- A plan may keep lengths taped on site in `taped`. The record gains `taped`, only on a plan
  that keeps some: each one taped against drawn ("Taped against drawn"). Two new codes, both
  worth a look: `room/taped-differs` and `plan/taped-not-measured`. `grid_check`'s receipt, every
  change's and `grid_write_rooms`' gain `taped`, empty for a plan that keeps none; their text adds
  the table.
- `plan/far-from-origin` measures from `site.origin` where the plan states one, else from (0, 0)
  as before; its message then names the site's origin, and its `needed` and `fix` say to keep
  survey coordinates with a stated origin rather than move them.
- The exports of a plan far from (0, 0) write it from `site.origin` where one is stated: the IFC
  puts its building on the site's point, and the GLB holds the model in one node, `origin`,
  moved by that offset, with `asset.extras.gridOrigin`. A plan near (0, 0) exports as before.
  `resultVersion` stays 1.

### 2026-11-22: a firm's own standards as checks (COD-8)

- A firm's standards file beside the plan, `firm-standards.json`, is read by `grid check`,
  `grid_check` and `grid_mark_seen`. Each part short of one of the firm's figures is a new
  `finding` line with a `firm/` code: `firm/corridor-width`, `firm/door-clear-width`,
  `firm/turning-circle`, `firm/fixture-clearance`, `firm/room-area` and `firm/room-width`; a
  file that cannot be read is `firm/not-read`, `not-checked`. The codes are the first outside
  `<thing>/<what>`: `firm/` is the family, the part is in `thing`.
- A line gains an optional `firm` (the firm's figure it was set against), and the record an
  optional `firm` (the file, whether it was read, each standard with `lookedAt` and `notes`).
  `grid_check`'s data carries both. The text sets the firm's lines under the heading "The firm's
  own standards", apart from the code figures, and says they are not tied to a place.
- With no firm's file, nothing changes. `resultVersion` stays 1: no field changed meaning.

### 2026-11-22: accessibility measurements, as numbers (CNT-17)

- The plan format takes `accessible` (C14): `rooms` by id and `routes` (`to` a room, `from` a
  room or, left out, the entrance). It is optional and never defaulted; `plan/unknown-field`'s
  list of the plan's fields now names it after `views`.
- `grid_measure` takes `what=access`, with no argument but `plan`, `units` and `decimal`. Its
  `answer` holds `marked`, `rooms`, `routes`, `unknown` (ids the mark names that are no room),
  `entrance` (`floor`, `doors`, `front`), `doors`, `corridors`, `turning`, `ways`, `figures`
  (`yours`, each with `label: "your figure"`, and `code`, the confirmed code figures used, empty
  today), `notLookedAt` and `brief` (the brief file read, or null). Each measure carries
  `against`: `{ figure, short }`, where `figure.from` is `yours` (with `label: "your figure"`) or
  `code` (only a figure a named person confirmed, `confirmedFigure`). Every step on a way has
  `kind` (`sill`, `level`, `ground`, `stair`), `at`, `height` (null where Grid cannot tell),
  `count`, `up`. The text starts with the label, then "Accessibility measurements:", and ends
  with "Not looked at:" and the rule.
- A new not-checked line, `plan/not-checked-access`, on a plan that marks any room or route:
  what is marked was not checked, as Grid holds no figure for it that a named person has
  confirmed. Its `also` lists the rooms the mark names. A plan that marks nothing gets no new
  line. `resultVersion` stays 1.
- `@ongrid/rules` exports `confirmedFigure`, `isConfirmed` and `CONFIRMED_STATUSES`: a figure is
  confirmed only with status `checked-once` or `checked-twice` and every check by a named person.

### 2026-11-22: sections, and the marks on a plan (LVL-9)

- `grid_view` takes `kind` `section`: a cut along `cut` (`{ "from": [x, y], "to": [x, y] }`, in
  metres) through every floor, looking to the `toward` side of it (`left`, the default, or
  `right`, walking from `from` to `to`), in `look`. The answer's `data` gains `section`: the
  line, `levels` (each floor's `level` and `source`, `stated`, `datum` or `worked-out`), `roofs`,
  `ground` (`level`, `stated`), `rooms` (`floorLevel`, `height`, `heightStated`), `cut` (each part
  cut: `kind`, `id`, `floor`), `shapes` (how many connected shapes they join into) and `assumed`
  (`kind`, `ids`, `words`, `hatched`). The text says the same, and lists every line of `assumed`.
- `grid_view` with `kind` `plan` takes `marks` (`levels`, `elevations`, `section`); `section`
  needs `cut`, and `cut` and `toward` are refused on a plan without it. A plan with no `marks`
  is drawn as before.
- `grid draw` takes `--section`, `--toward` and `--marks` the same way.
- `kind=section` refuses VEW-3's camera arguments (`bearing`, `tilt`, `distance`, `eye_height`,
  `lens`, `room`, `camera`, `view`, `turn`, `tilt_by`) by name, and `kind=3d` refuses `cut`,
  `toward` and `marks`; `grid draw` refuses `--section` and `--marks` with `--view`. A section's
  `data` has `view` null.
- After LVL-8: `kind=facade` refuses `cut`, `toward` and `marks`, and `kind=section` refuses
  `side`; `grid draw` refuses `--section` and `--marks` with `--facade`.
- No new code in the result record: a section and its marks are pictures. `resultVersion`
  stays 1.

### 2026-11-22: repeat, mirror and turn, and a mirrored plan recognised (WRT-4)

- `grid_diff` data gains `turn`: null, or `id` (`mirror-left-right`, `mirror-top-bottom`,
  `turn-90`, `turn-180`, `turn-270`, `mirror-diagonal`, `mirror-other-diagonal`), `mirrored`,
  `degrees` (counter-clockwise, after any mirror) and `text`, the line the text answer gives
  right after "Compared with". The verdict then starts with that line. A mirrored or turned plan
  has `sameBuilding` false, and gets no picture when nothing else changed. The core's
  `compareBuildings` gives the same `turn` and `turnLine`.
- `grid_mirror` takes `turn` (90, 180, 270 or -90) in place of `how`, which is no longer
  required: one of the two, never both. Its title is "Mirror or turn the plan". The answer's
  fields are as for every change.
- `grid_write_rooms`: rooms text's `repeat` may say where its first placement goes and take
  `first` and `last` settings; a `floor` line may end with `copy <floor> [with openings]`; a room
  line may say `through <floor>`. A room that rises through a floor not written after its own is
  refused with `rooms/unknown-floor`. No new message code and no new tool.
- With LVL-8's opening patterns: `grid_mirror` swings a pattern's door the other way with every
  plain door's, and its text, mirror or turn, adds `Its opening pattern stays a pattern, and the
  openings it places follow its wall.` when the plan has patterns. `grid_write_rooms` adds one
  line when the plan file has patterns, `Kept the plan's opening pattern as the file has it: …`,
  ending with the first thing the walls just written keep a pattern from placing, if any; its
  `drawingProblems.after` counts the plan with its kept patterns, as `before` does. A `pattern`
  line in rooms text is refused (`rooms/syntax`), saying where a pattern goes.

### 2026-11-22: the plot, its set-backs and the distances to it (BRF-3)

- The plan's `site` may hold `boundary`, `streets`, `setbacks` and `things`
  ([plan-file.md](plan-file.md#the-plot-its-boundary-set-backs-and-what-is-on-it)). A street,
  a set-back or a thing the format cannot read is left out alone (`plan/value-left-out`), the
  rest of the site kept.
- A new plan check, `site-boundary`, looks at the edges of the boundary (`looksAt: "edge"`, ids
  the edges' numbers as text, on `floor` `""`), with two new skip reasons, `no_building_outline`
  and `boundary_not_closed`. Its findings are about the plan (`thing` `{ kind: "plan" }`), on the
  floor whose outline comes nearest the edge, and carry `boundary` (`edge`, `faces`, `street`,
  `name`, `distance`, `past`, `asked` with `distance`, `from` and `source`, and `northStated`):
  `plan/setback-short`, the building nearer an edge than the set-back the person asked for, and
  `plan/over-boundary`, the building past an edge. Every record lists one more check in
  `coverage` and one more line in `limits`.
- New codes: `plan/boundary-crosses` (worth a look: the boundary crosses itself or encloses no
  ground), `plan/not-checked-boundary` (not checked: the building has no outline to measure
  from), and `plan/site-things-drawn-only` (not checked: the site's things are drawn only).
- `floor/sketch-drawn-only`'s fix now offers the site's things (`site.things`) for a fence, a
  path, a tree or a pool drawn as a sketch.
- `grid_measure` takes `what=site`, with no other argument: `answer` holds `measures`, `north`
  and `yAxis` as `what=facing` gives them, `boundary` (each edge with its distance, set-back and
  shortfall), `setbacksAre`, `footprint`, `why`, `coverage` (`ratio`, `percent`, `covered`,
  `plot`), `faces` and `things`. `grid describe` adds the plot's area, its coverage and the edge
  the building comes nearest. `grid_mirror` mirrors the boundary and the things with the walls.
- The plan's drawing holds `site` and `siteBounds` (`PlanDrawing`), on the ground floor's plan.

### 2026-11-22: a DXF a drafter can keep working in (HND-1)

- `grid_export` adds `dxfProfile`: for a DXF, the profile file in the project folder its layers
  and pens came from (`dxf-layers.json`), else null; the text adds `Layers and pens from
  dxf-layers.json.` when one was used. A profile that is there and wrong is refused, naming each
  part that is wrong (`layers.doors.colour must be a whole number from 1 to 255`); no file is
  written. No new code in the record: it is a refusal of the tool, as an empty export is.
- The DXF itself changed: AutoCAD 2013's version (`AC1027`) in UTF-8, in metres
  (`$INSUNITS` 6), with doors, windows and openings as blocks, filled wall outlines, dimension
  entities, a tag block per room and an A3 layout. The old layer names stay, with new ones beside
  them (`GRID-WALLS-FILL`, `GRID-DOORS`, `GRID-WINDOWS`, `GRID-ROOM-TAGS`, `GRID-DIMENSIONS`,
  `GRID-SHEET`, `GRID-VIEWPORT`); a room's name and area are attributes of its tag, no longer
  texts on `GRID-LABELS`, which now holds the label only. A layer is listed only when something is
  drawn on it. See [what the DXF holds](commands.md#what-the-dxf-holds-hnd-1).

### 2026-11-22: facades, and opening patterns (LVL-8)

- `grid_view` takes `kind: "facade"` with `side` (`north`, `east`, `south` or `west`, the sides
  of the drawing, north its top) and `look`: one side of the building in elevation, every floor
  at its level. Its data: `kind` `facade`, `floor` and `camera` null, `pxPerMetre`, `ids` (the
  openings it shows) and a new optional `facade`: `side`, `compass` (`{ bearing, faces }` by the
  plan's north, or null), `ground` (`{ level, stated }`), `levels` (`floor`, `name`, `level`,
  `height`), `walls`, `openings` and `extent` (`u0`, `u1`, `bottom`, `top`, or null when nothing
  faces that side). `side` with any other kind is refused, as the other kinds' arguments are.
- A plan may state opening patterns, `patterns`. Every tool and check reads the plain openings
  they expand into, with ids `<pattern>-<floor>-<n>`, as if written by hand: `grid_check`'s
  escape and route checks count them, the schedules list them, the exports hold them. The tools
  that change the plan keep the patterns as patterns.
- A new kind of thing, `pattern`, and six codes for what kept a pattern's openings from being
  placed, each `left-out`: `pattern/unknown-wall`, `pattern/does-not-fit`,
  `pattern/unknown-floor`, `pattern/no-wall-above`, `pattern/overlaps-opening` and
  `pattern/id-clash`. A pattern the reader cannot read is `plan/part-left-out`, named
  `Opening pattern "id"`. `resultVersion` stays 1: no field changed meaning.
- `plan/unknown-field`'s `needed` on the plan lists `patterns` among the plan's fields.

### 2026-11-22: a camera an agent can set, saved as a named view (VEW-3)

- `grid_view` `kind=3d` takes `bearing`, `tilt`, `distance`, `eye_height`, `lens`, `room`,
  `camera`, `view`, `turn` and `tilt_by` beside `floor` and `from`; a refusal of an argument
  another kind takes lists them all. `eye_height` is now 0 to 10,000 m in the schema, and
  `kind=eye` still refuses one outside 0.3 to 3.
- `camera` in `grid_view`'s data is the camera record for `kind=3d` and `kind=eye` (null for
  `plan`), in place of `{ at, heading, tilt, fov }`: `target` (`room`, `point`), `bearing`,
  `bearingFrom` (`north` or `plan up`), `north`, `tilt`, `distance`, `eyeHeight`, `floor`, `lens`
  (`focalLength` in mm, `sensor` 36 × 24 mm), `cut`, `floors`, `standingIn` (`room`, `name`,
  `floor`, `words`: `outside any room` when it stands in none), `position`, `direction`, `up`,
  `fieldOfView` (vertical, degrees) and `aspectRatio`. The old `at` is `position`, the old
  `heading` is `direction` on the drawing, the old `tilt` (negative looking down) is `tilt`
  (positive looking down), the old `fov` is `fieldOfView`. Data adds `view`, the saved view's
  name or null. The text adds the camera in two lines, how to move it, and the plan's saved
  views. The 3D view's default `from` is read as before.
- A new tool, `grid_save_view`, the last of the 30: saves a camera record by name in the plan's
  `views` ([plan-file.md](plan-file.md#saved-views-and-the-camera-record)), with `replace` and
  `remove`. Its receipt is the change receipt with `view`, `removed`, `camera` and `views`.
- `grid_mirror` mirrors the plan's saved views and says so in `changed`.

### 2026-11-22: which rooms get the sun, as a table (BRF-5)

- `grid_measure` takes `what=sun`, with `room` for one room: `answer` holds `measures`
  (`"geometry, not a daylight result"`), `north` and `yAxis` as `what=facing` gives them, and
  `rooms`, each with `id`, `name`, `floor`, `floorArea` (net, m²), `windowArea` (m²),
  `windowToFloor` (the ratio of the two, or null for a room with no floor area) and
  `windowWalls`. Each window wall has `wall`, `from` and `to` (metres along the wall), `faces`
  (one of the eight points), `bearing` (degrees clockwise from north), `windows` (`id`, `width`,
  `height`, `area`), `windowArea` and `depth`: metres, square to the wall, from its inside face
  to the farthest point of the room's floor. A room with no window in an outside wall has an
  empty `windowWalls`. Every line of the table in the text starts "Geometry,"; a plan that
  states no north says so on the line after the label. No new message code and no new tool.

### 2026-11-22: sloped ceilings and roofs (LVL-6)

- A floor may state its `roof` (flat, mono-pitch, gable or hip, with `eaves` and a `pitch` or a
  `ridge`). Its walls are cut to it, so a wall's top may slope: the new refusal
  `opening/above-roof` names a door or window whose top lies above the roof over its stretch of
  wall, with the height that fits at its sill as its fix (`height`), as `opening/too-tall` does.
- New refusal `floor/rooflight-misplaced`: a rooflight (`floors[].roof.rooflights`) outside the roof
  or across a ridge or a hip is left out. New warning `floor/dormers-not-drawn`: a roof that lists
  `dormers` is drawn and measured without them; dormers are not supported yet.
- `opening/missing-wall` on an opening whose wall names the roof, a room or a floor adds that a
  window in the roof is a rooflight in its floor's roof, and that dormers are not supported yet.
- `grid_areas` answers `headroom`: the floor by headroom band (at least `headroomLow`, 1.5 m, and
  `headroomFull`, 2.2 m, Grid's own figures) over the floors that state their roof, else null;
  such a floor's rooms carry `headroom` (`bands`, `lowest`, `highest`), and `measures` holds the
  rule `headroom`.
- `grid_takeoff`'s roof lines gain `shape` (null for the flat roof Grid lays on the walls), `pitch`,
  `slopeArea` and `rooflights`; a room's `wallFace` is measured under the top the roof leaves each
  wall. `grid_measure`'s room height under a stated roof comes `from: "roof"`, with `roof`
  (`lowest`, `highest`).
- The IFC writes a wall the roof cuts, and a space under the roof, as a clipped solid
  (`Clipping`), and a sloped roof as an `IfcRoof` of its type over one clipped `ROOF` slab, with
  each rooflight an `IfcOpeningElement` filled by an `IfcWindow`.

### 2026-11-22: the brief beside the plan, met or missed after every change (BRF-1)

- A new tool, `grid_write_brief`, writes what the person asked for into `<plan>.brief.json`
  beside the plan, never the plan, in one call and before the first room if need be: room wishes
  (`name` or `use`, `count`, `area`, `at_least`, `at_most`, `inside`), `footprint`, `touch`, the
  person's own `figures` (`door_width`, `corridor_width`, `turning_circle`, `step`,
  `ceiling_height`, under the heading "The person's own figures: theirs, not from any code or
  standard.") and `open`. Each wish has a `level` (`must`, `should`, `avoid`) and a `source`
  (`given`, which needs `quote`, or `assumed`). A figure Grid does not know is refused with the
  ones it knows. Left without `brief`, it reads the brief and writes nothing. With WRT-6's `grid_square_scan`, CNT-9's three reading tools and WRT-8's `grid_diff` and `grid_mark_start`, the tools are 29.
- Every change to the plan, and `grid_write_rooms`, adds `brief` to its receipt: `{ file,
  problem, lines }`, each line met, missed, open or differs, with `asked` and `drawn` in words.
  The text adds the lines, at most 12, missed first. A brief that can't be read is one line and
  never refuses the change.
- Until the brief gives a room a size, a size in the room's name (m², ft², mats) is read against
  the room, as a line `differs` when it is more than 2% off (`nameSize`).
- `grid_write_rooms` adds `reminder`: one line when a plan is first written with no brief beside
  it, never a refusal.
- No new code in the result record: the brief's lines are in the change receipts, not in
  `grid_check`. `resultVersion` stays 1.

### 2026-11-22: zones inside one room (CNT-8)

- A room may state `partOf`, the id of the room it is a zone of. A zone is drawn and measured, and
  counted in no total. New code, worth a look: `room/zone-not-in-room`, a room marked as a zone
  of a room that is not on its floor, is a zone itself, or does not hold it. It also makes a
  room's area `not-proven`.
- The size and escape checks look at a room with zones as a whole. New skip reason in
  `coverage`: `part_of_room`, a zone; the route checks skip zones the same way. A figure check
  that looked at a room with zones adds `wholeRooms`, each with the use applied and the zone it
  was read from. A `room/too-small` line about such a room names its zone in `also`, and its
  `found` ends ", the whole room with its zones, checked as a bedroom, the use of its zone
  "Sleeping corner"". The report's finding adds `use` and `zone`. Nothing changes on a plan
  with no zones.
- `grid_merge_rooms` takes `zones` and `new_room`. Two rooms of different uses with neither
  `use` nor `zones` are refused, asking for one (lab AB-9). Every edit's `verdict`, and
  `grid_compare`'s, ends with any use no room or zone has any more: "The plan now has no room or
  zone used as kitchen, which the plan before had."
- `grid_areas` adds `zoneOf` on a zone, and its CSV says `zone` in the `counted` column; the room
  schedule adds `zones` on a room with zones, and a zone is no row of its own.
- With CNT-5, CNT-13 and SHT-11 (merged from `main`): a zone may have any of the 27 room uses. The
  size and escape checks read a room with zones by the uses in their `coverage.uses`, in that
  order; on a floor the plan says is a kind of building a check does not run in, its zones are
  skipped as `not_for_building` with every other room. A zone is in no stair stack, so it never
  has `countedWith`. `grid_measure` with `what=use` on a zone, or `what=route` from or to one,
  measures its room as a whole and says so; the answer names the zone (`zone`, `fromZone`,
  `toZone`).
- With LVL-4 (merged from `main`): a zone has no ceiling, slab, void or opening of its own. In
  `grid_takeoff` its room's ceiling and the floor's `envelope` are the same as for the room drawn
  without zones, and a zone used as a stair or lift opens no slab.
- With WRT-6 and HND-2 (merged from `main`): a zone's `sureness` in `grid_areas` is its own, and
  is added into no floor's or plan's `sureness`, so those are the same as for the room drawn
  without zones. In the IFC a zone has no space and no number (`roomNumbers` numbers rooms
  only), so the room schedule and the spaces number every other room as without zones.
- With CNT-9 and MSG-5 (merged from `main`): a zone keeps its facts of the person's own, and any
  number it states stays in the plan but is not read: `roomNumbers`, the schedule, the IFC, the
  DXF and `grid_find`'s `number` give a zone none. A zones merge gives the merged room what a
  merged room gets without zones (the first room's number and facts, with the second's it does
  not carry), and both rooms keep theirs as zones. `grid_count` counts no zone in a group or the
  total, and its text names the zones left out. The schedule lists each zone's facts under its
  room. No message code changed.

### 2026-11-22: what a change did, by what stands where (WRT-8)

- New tool `grid_diff`, second in the list after `grid_compare`: the plan against a start marker
  or its last commit. Data: `since` (`kind` `marker` or `git`, `name`, `at`, `commit`),
  `verdict`, `sameBuilding`, `roomsFirst`, `shift`, `renamed` (`count`, `walls`, `openings`,
  `rooms`), `issues` (`code`, `message`, `entities`), `rooms` (`room`, `name`, `status`
  `unchanged`, `changed`, `moved`, `added` or `removed`, `before`, `after`, `moved`, `text`),
  `changes` (`text`, `entities`, `rooms`), `stayed` (`opening`, `text`), `scope` (`checked`,
  `rooms`, `outside`) and `picture` (`floor`, `width`, `height`, `pxPerMetre`, or null). Issue
  codes: `door_joins_other_rooms`, `opening_crossed`, `room_unclosed`, `dangling_host`,
  `invalid_base`, `invalid_head`, `unknown_target`, `note_added`, `note_gone`,
  `suspected_id_churn`. They are the comparison's own, not lines of the result record.
- New tool `grid_mark_start`, before `grid_mark_seen`: writes `plan.markers.json` beside the plan
  and never the plan. Data: `written`, `name`, `at`, `replaced`, `removed`, `markers`. With
  WRT-6's and CNT-9's tools, the tools are 28.
- `diffPlans` in `@ongrid/floorplan` reads a room's walls as a ring: the same walls from another
  wall, or the other way round, are no change (lab U-4). Walls in another order still are.

### 2026-11-22: the place stored with the plan (COD-3)

- The plan may state its place, `site.country`: a country's name or its two- or three-letter
  code on Grid's list. `grid_check` reads it on its own; its `country` argument names another
  for one call and now takes the same names and codes (`US`, `USA`, `United States`, `Spain`),
  up to 60 characters. A place not on the list is refused, naming the argument, never the text.
- **With no place stated, no figure is applied.** Before, the US figures applied to every plan
  that named no country. Now neither figure check runs: no `room/too-small` or escape line, no
  figure in `figures`, and their `coverage` skips every room with the new reason `no_place`.
  Pass `country: "US"`, or write `site.country`, for the US figures.
- The record and `grid_check`'s data gain `place` (`{ country, name, from }`, or `null`) and,
  with no place, `withoutPlace: { usLines }`, the lines the US figures would have given.
- The text's second line, after the label, says the place and the figures applied, or that none
  was and how many lines the US figures would have given.
- `plan/not-checked-sizes-for-place` and `plan/not-checked-escapes-for-place` name the place by
  Grid's name for it ("this plan is for Spain", "for the United Kingdom"), never as it was given
  ("for ES").
- The short report says the two figure checks that did not run for want of a place in one line,
  and the kind of building the figures were read for in the place line, in place of the line
  "Both checks that use figures read them for …".

### 2026-11-22: facts of the person's own, and asking across them (CNT-9)

- Three new reading tools, after `grid_schedule`: `grid_fields` (what can be asked: `kinds`,
  `fields` with their `unit`, and `facts` with `count`, `kinds`, `type` and `values`),
  `grid_find` (`count`, `ids`, `rows` holding `id` and only the fields named, `more`, `floors`,
  `view`, `rule`) and `grid_count` (`by`, `groups` each with `value`, `count`, `sums`, `missing`
  and `ids`, `total`, `units`, `view`, `rule`). `view` holds the arguments of `grid_view` that
  show the answer. A field or fact the plan does not have is refused with the nearest name.
  The tools are 26.
- `grid_view` takes `highlight` (ids to pick out) and a field or fact in `colour` (any name
  besides `use`), and then answers `painted`: each colour with what it stands for and its ids.
  `colour` is now text of at most 120 characters, no longer only `use`.
- `grid_schedule` with `of=rooms`: each row has `roomNumber` (the plan's, or null) and
  `properties`; a room that states its number is listed first on its floor and shown by it, in
  the text and the CSV's `number` column. `number` is still Grid's count. With `of=openings`,
  each row has `properties`. The CSVs add a column per fact, after the others.
- Edits keep the facts: `grid_split_room` gives the new room the room's facts (not its number),
  and `grid_merge_rooms` says in `notKept` what the second room said otherwise and the number
  that is gone. `grid_write_rooms` keeps each part's facts and number by id, and says so.
- No new message code: a fact the format cannot read is `plan/value-left-out`, at its own place
  (`walls[0].properties.<name>`), and the part keeps its other facts.

### 2026-11-22: notes traced to their cause (MSG-5)

- A line that follows from another carries `causedBy` (`{ code, id }`) and comes right under it,
  whatever its kind; the record adds `problems`, the lines that follow from no other, `not-checked`
  aside. See "Causes and follow-ons". The kinds keep their order for the lines that follow from
  nothing; `count` and `counts` are as before. On the lab's 26 fault plans (group E), 90 lines are
  30 problems with 43 lines beneath them.
- A note that rests on a part that could not be drawn is no longer given: a way out, a route, "no
  door", a door into a space not drawn and the escape notes, by the lab's rule (W-6). The floor's
  "could not be drawn" line names the part and keeps each note under `held`. The plan with one
  undrawable corridor gives 0 notes and that one line, where it gave 16 notes. `coverage` lists
  those parts as skipped, `waits_for_part`. A door the reader left out, or on a wall the plan does
  not have, now gives that line too (lab M-9: before, nothing was listed as not checked).
- A fixture said to stand in no room (`item/outside-rooms`) because the room it stands in could
  not be drawn, or was left out by the reader, follows from that room's line. `item/blocks-doorway`
  and `item/blocks-window` follow from nothing, and are not given for an opening or a wall that
  cannot be drawn: the floor's "could not be drawn" line names the opening.
- Identical notes are one line listing the rooms, with `each` (lab MS-14: twelve hotel rooms,
  one line). Its message lists the names where the one name goes, the verb agreeing.
- New code `plan/no-walls` (`left-out`): the plan has no walls, but its rooms and openings name
  walls. Every room and opening line follows from it.
- Wordings changed: `floor/not-checked-rooms-not-drawn` now reads "these rooms could not be
  drawn, so they and what rests on them were not checked: …"; `floor/not-checked-doors-not-drawn`
  "these doors or windows could not be drawn, so they and what rests on them were not checked: …",
  naming them. Their `found` lists the notes held back, their `fix` says those come back.
- `grid check` sets a follow-on under its cause with "follows from", and the notes held back
  under their line; `grid_check` returns `problems`, and its text says how many lines follow.
- A line for several rooms is one note to mark seen (MSG-10): the mark holds every room in it,
  and a mark on one room's note, made before they were one line, brings the line back as new
  (`seen.state` `back`) rather than holding.

### 2026-11-22: what was given and what was assumed (WRT-6)

- A new kind of line, `to-confirm`, listed last, and a new code, `plan/value-assumed`: one line
  for each value, or whole part, the plan's `marks` say was assumed, about that part. `counts`
  has the new kind; `count` holds these lines too. `grid check` prints them under "To confirm",
  and `grid_check`'s text names them even past its first 12 lines.
- `plan/mark-no-part` (`worth-a-look`): a mark that names a part the plan does not have.
- `grid_areas` gives `sureness` (`source`, `plusMinus` in m², `percent`) on each room whose walls
  the plan marks, on each floor and on the plan (null on the plan when no wall is marked), and its text says "from a scan, about ± 1.6%".
  `plusMinus` and `percent` are null when a scanned wall states no tolerance.
- A new tool, `grid_square_scan`, after `grid_rename_room`: it squares the walls marked scanned,
  and its receipt adds `moves` and `leftAsTheyAre`. With `grid_mark_seen` (MSG-10), the tools are 23.
- A `to-confirm` line can be set aside as seen like any other (MSG-10): it is then listed under
  "Seen", not "To confirm". Each assumed value of a part is its own note, so marking one leaves
  the others listed, and a change to the part's marks brings a seen one back.
- A wall that states no height is described as "wall height not stated (drawn 2.7 m high)" by
  `grid_describe`, and its rooms text (`as=rooms`) states no height for it.

### 2026-11-22: slabs, roofs, ceilings and the ground (LVL-4)

- New finding `opening/below-ground`, under the new plan check `openings-above-ground`: a door,
  window or doorless opening in an outside wall that lies below the ground level the site states
  (`site.ground`, beside CNT-3's fields of `site`), wholly or in part. The finding carries `belowGround` (`foot`, `top`, in metres
  under the ground, and `wholly`). With no ground stated the check skips every door and window with
  the new reason `no_ground_level` and is not among the checks run; every report's limits gain one
  line saying so.
- With a ground level stated, the ground floor is the floor nearest it, and a floor stands above the
  ground by its height over that level: `opening/door-out-above-ground` gives that height.
  Unstated, both are as before.
- A room marked `void` needs no door and has no route to check: it is no room to stand in.
- `grid_takeoff` answers `envelope`: per floor the slab (as built, less its openings over stairs,
  lifts and voids), the roof over every part with nothing above, and each figure's `assumed` list,
  what Grid took that the plan does not state. Room lines gain `ceilingHeight` and `lowered`.
- The 3D still (`grid_view`) and the exports draw a slab under every floor and a roof over every
  part with nothing above; a still of one floor alone still has no roof.

### 2026-11-22: use indicators round the fixtures (CNT-13)

- A fixture is an obstacle to a door's swing: `opening/door-hits-item` (worth a look) names the
  door, has the fixtures' ids in `also`, and words each by its label, kind and id:
  `Door "d1" hits "Table 2" (kitchen run "table-2") when it opens`. A wall in the way is still
  `opening/door-blocked`.
- New codes, worth a look, about a fixture (`thing.kind` `item`) with the opening's id in
  `also`: `item/blocks-doorway`, a fixture within `useApproachDepth` (0.3 m) in front of a
  doorway's hole, and `item/blocks-window`, one higher than a window's sill in front of it. Each
  `found` says what was measured, with what depth, and that it is an indicator, not a rule. A
  plan without fixtures gets none of them.
- `grid_measure` takes `what=use` (with `room`, and optionally `width`, `diameter` and the new
  `clearance`): `answer.indicators` lists each indicator as `{ code, about, measured, figure:
  { value, from: "person" | "grid" }, under, at?, detail? }`, with `code` one of
  `use/turning-space`, `use/doorway-clear-width`, `use/passage-width`, `use/space-by-fixture`
  and `use/window-blocked`. Each text line starts `Indicator,`.
- `what=route` takes `width`, a body or a trolley: `answer` holds `through`, `width`, `figure`,
  `way` (the way it gets through by, or null), `shortest` (the way with the fewest rooms,
  measured: each room's `width` with `at`, `beside` and `atDoorway`, each step's `clear` width
  and `narrowedBy`) and `narrower` (what on it is narrower than `width`). Without `width`, the
  route answer is as before.

### 2026-11-22: stairs counted once, and the drawing's symbols (SHT-11)

- `grid_areas`: rooms used as a stair that lie one over the other on neighbouring floors are one
  stair, counted once, on the floor it rises from. Each stair room over it keeps its own `net`
  and gains `countedWith` (`floor`, `room`: the lowest stair room); it is in no net total, area by
  use or circulation figure. Each floor gains `overStairs`, their area. A note names the stair and
  the floors over it, the text says "counted once with …" on each such room, and the CSV's
  `counted` column says `with the stair below`. The net rule's sentence says so. A plan with no
  stair rooms stacked so is unchanged. `grid sheet`'s area table prints "counted below" for them.
- `grid_takeoff` with `for=estimate`: the `floor:<use>` lines leave those stair rooms out as the
  net area does, so `floor:stair` counts the stair once; the `floor` rule's sentence says so. The
  wall faces, skirting and ceilings still count every room.
- `grid_view` (kind plan) and `grid draw` take `above` in `hide`: the dashed outline of the floor
  above. No code is added and no check changes.

### 2026-11-22: what kind of building it is, and more room uses (CNT-5)

- A plan may say what kind of building it is (`building`: `home`, `office`, `shop`, `food`,
  `hotel`, `school`, `health`, `sport`, `assembly`, `industry`, `warehouse`, `parking` or
  `other`), and a floor may say otherwise for itself (`floors[].building`). Unstated, nothing
  changes.
- The figure checks (room size, escape openings) run only where the building, or its floor, is
  a home, or where the plan does not say. Elsewhere their rooms are skipped as
  `not_for_building`, and one line says so: about the plan (`plan/not-checked-sizes-for-building`,
  `plan/not-checked-escapes-for-building`) when the plan's own kind is the reason on every
  floor, else about each floor (`floor/not-checked-sizes-for-building`,
  `floor/not-checked-escapes-for-building`). New codes and a new reason, all `not-checked`;
  `resultVersion` stays.
- `coverage` adds `uses` and `buildings` on each figure check: the room uses it looks at and the
  kinds of building it runs in.
- Room uses run to 27: `toilet`, `utility`, `study`, `office`, `meeting`, `reception`, `retail`,
  `classroom`, `treatment`, `waiting`, `sport`, `changing`, `staff`, `worship`, `assembly`,
  `plant` and `parking` join the ten (LVL-3 added `lift`), and `other` is listed last. A drawing
  coloured by use (SHT-7) gives each its own pale fill. A word that plainly means a use
  (`WC`, `staff room`, `warehouse`, `bryggers`) is read as it and gives no `plan/unknown-use`
  line; no word is read as `bedroom`, `living` or `dining`. The tools' `use` arguments take the
  new uses.
- A room may say who it is for (`tenure`: `private`, `shared`, `common` or `commercial`) and carry
  the firm's own room type (`roomType`). No check reads either yet.
- A note or sheet line that used a figure, on a floor the plan says is a home, ends "and the plan
  says this is a home" instead of COD-2's "the plan does not say what kind of building it is, so
  Grid applied them as they are", which stays where the plan does not say.

### 2026-11-22: a short report, and notes set aside as seen (MSG-10)

- `grid_check`'s text is short by default: the label, the lines, what each check looked at in
  counts, and one line on what `full: true` adds. `full: true` adds the checks run, every figure
  (as "The figure used here for …", with its basis and status), each check's skipped parts and
  what these checks never look at. Before, the text always ended with the never-looked-at lines;
  they are still in `limits` in the data, which is unchanged but for the fields below.
- `grid_check` takes `full`, and its data gains `seenCount`, `marksFile`, `marksProblem`, and
  `seen` on each line the person marked: `{ state: "seen" | "back", reason, by, at, changed? }`.
- A new tool, `grid_mark_seen`, sets a note aside as seen with the person's reason and the name
  or role they give, or takes the mark off (`unmark`). It takes the note's number and code as
  `grid_check` gave them, and refuses a number that now names another code. It writes only
  `<plan>.seen.json` beside the plan. The tools are 22.
- A seen note is listed under "Seen" in the text, and still counted. When one of its parts
  changes, it is listed with the others again, saying so.

### 2026-11-22: north, front and where the building is (CNT-3)

- The plan may hold `north`, `yAxis`, `front` and `site` ([plan-file.md](plan-file.md#north-front-and-where-the-building-is)).
  A plan that states none gets every answer as before.
- `grid_measure` takes `what=facing`, with `room` for one room: `answer` holds `north` (`stated`,
  and `degrees` counter-clockwise from the top of the drawing, or the `assumed` north), `yAxis`,
  `front`, and `rooms`, `walls` and `openings`, each with the compass point it `faces`
  (`north`, `north-east`, … `north-west`) and, for walls and openings, its `bearing` in degrees
  clockwise from north. A plan that states no north is answered with north as the top of the
  drawing, and the text's first line says so.
- New codes, worth a look: `plan/front-not-said`, a front that names a part the plan does not
  have or a wall that does not face outside, naming it in `also`; `plan/y-down`, a plan whose y
  runs down the page.
- `grid_view`'s text for a plan that states its north says where the north arrow points, in
  place of "the plan holds no real north". `grid_describe` adds a few lines on north and the
  ways the rooms face for a plan that states its north or its front, and leaves "north" out of
  what is not in the plan. `grid_mirror` mirrors the stated north and the site's origin, and
  says so in `changed`.
- The IFC export writes the stated north as `TrueNorth`, and none for a plan that states none
  (it wrote +y before), and the site's origin, latitude, longitude and elevation when stated.

### 2026-11-22: sizes along the walls, in chains (SHT-4)

- No line, code or wording of the record changes.
- The floor plan picture (`grid draw`, `grid_view` kind plan, the sheet) dimensions each room
  along its walls' faces: width and depth for a room with four square corners, one size per
  side for any other, each line inside its room. Outside the plan, each side has a chain of
  openings, a chain of walls and the overall size, along the plan's own main directions, and
  each chain adds up to the overall size. In the technical look the lines end in 45-degree
  ticks with the numbers along them.
- In an SVG, each dimension's group carries `data-measured-to`, what its two ends measure to
  (`face`, `centre-line` or `finish`), and `data-kind` is `overall`, `wall`, `opening` or
  `room`.

### 2026-11-22: quantities for a first estimate (ARE-13)

- `grid_takeoff` takes `for` and `rates`. With `for=estimate` its data holds `label`, `lines`
  (each with `key`, `what`, `quantity`, `unit` of `m2`, `m` or `nr`, `rule`, `assumed`, and
  `floors` for the slab, upper floors and roof), `notes` and `rules`; then either `rateCard`
  (no rates file: `{label, currency, rates: {key: {rate: null, unit}}}`, ready to fill) or `cost`
  (`file`, `label`, `currency`, `total`, `complete`, `missing`, `wrongUnit`, `unused`,
  `wholeBuilding`) with `orders` and `orderProblems`, and each line adds `state` (`priced`,
  `no rate`, `wrong unit`, `alternative`), `rateKey`, `given`, `rate`, `priced` and `amount`.
  `format=csv` gives the bill as one table. Without `for` the answer is as before, with one more
  line saying `for=estimate` exists.
- The rates file is `rates` (a path inside the project) or `rates.json` beside the plan. One
  that names no currency, holds a negative rate, a unit Grid does not take, a key that is not a
  key or a field Grid does not read is refused (`isError: true`, one line naming the file and the
  part). `rates` without `for=estimate`, and `rooms` with it, are refused.

### 2026-11-22: the label first, and no line reads as approval (MSG-3)

- Every tool answer leads with the label, and its data carries `label`; every output schema
  lists it as required. A CSV's first row is the label in one cell; rooms text from
  `grid_describe` as=rooms starts with it as a comment, which writing it back ignores.
- `needed` on `room/too-small`, `room/escape-window-too-small` and `room/escape-window-too-high`
  gives the figure as "the figure used here", with its basis and status.
- `opening/too-small-to-pass` keeps its code; its wording, `needed` and `fix` say "get through".
- `grid check` gives each figure as "The figure used here for … is …", with its basis and
  status, and a check that looked at nothing as "Nothing was checked for …". `grid_check` says
  the same in its text.
- The tool server's instructions tell an agent how to retell a report: the label first, none of
  the forbidden words, and each figure with its basis and status.

### 2026-11-22: where each opening stands (MSG-16)

- Five new warnings, `worth-a-look`, in `grid check` and `grid_check`. None of them leaves
  anything out: the opening is still drawn, cut through its own wall only.
  - `opening/crosses-wall`: the opening runs into the body of a wall that meets its wall (a
    corner, a junction, a wall passing through). `also` names that wall and the opening's wall;
    the line gives the offsets that keep it clear.
  - `wall/ends-in-opening`: a wall ends on another inside one of its openings. The line is about
    the wall that ends; `also` names the opening and the wall it lands on.
  - `opening/fills-wall`: the opening is as long as its wall.
  - `opening/on-dividing-line`: a door or a window on a dividing line. `also` names the line.
  - `opening/window-between-rooms`: a window in a wall with rooms on both sides, which may be a
    borrowed light. `also` names the wall and the two rooms.
- `grid_split_room` refuses a new wall whose end would land inside a door or window of the wall
  it meets, and names the nearest place along the room where it would not.

### 2026-11-22: units at the edge (WRT-7)

- Every length argument takes a number in metres, or text with its unit (`"12'6\""`, `"900 mm"`,
  `"381 cm"`); with `decimal: "comma"`, a decimal comma (`"3,81"`). Its schema is
  `["number", "string"]`. A length Grid cannot read is refused by the argument's name.
- `grid_areas`, `grid_takeoff`, `grid_schedule`, `grid_measure` and `grid_view` take `units`
  `m`, `cm`, `mm` or `ft-in` (`ft` is the same as `ft-in`) and `decimal`; left out, the plan's
  `display`. Feet and inches are written `12'-6"` (they were `12' 6"`), a window's sill in inches.
- A plan file with `"units": "mm"`, `"cm"`, `"ft"` or `"in"` is read in that unit, with a
  `plan/read-as-meant` line, and a change writes it in metres. No new code.

### 2026-11-22: what would be right (MSG-7)

- A line gets `fixes` where a change to one part would clear it, and in `grid_check` the
  `calls` that make them, ready to send: `opening/out-of-wall` (the offset that fits keeping its
  width, and the width that fits keeping its offset), `opening/too-tall` (the height that fits at
  its sill), `opening/negative-sill` (a sill of 0) and `opening/missing-wall` (the wall most
  likely meant, as data only). `grid_check`'s text says how many lines carry a call.
- Wordings changed, each in `found` (the check's sentence) and, where named, in `needed` and `fix`:
  - `wall/zero-length`: "starts and ends at the same point, (x, y), so it has no length", in
    place of "has start === end".
  - `opening/missing-wall` and `room/unclosed` for a wall the plan does not have: "which is not
    in the plan", with ": did you mean "…"?" when one is near, in place of "which does not
    exist". `needed` and `fix` name the wall meant.
  - `opening/out-of-wall`: `found` adds "at its offset of 0.50 m, a width up to 3.80 m fits";
    `needed` and `fix` give the offset and width that fit, in metres, in place of "as the line
    found says".
  - `opening/too-tall`: `found` adds the height that fits at its sill; `needed` and `fix` give it.
  - `opening/negative-sill`: `found` says how far below the floor, and that a sill of 0.00 m or
    above fits.
  - `room/escape-window-too-small`: `found` names the measure that fails against what it needs
    first ("0.6 m high, under the 0.61 m needed"), then the ones that are enough. The figures,
    their sources and status, and the label are unchanged.
- The nearest id is worked out one way everywhere (`likelyMeant`, `likelyId` and `closestId` in
  `@ongrid/floorplan/types/nearest`): MSG-4's unknown words, the drawing check's walls, the
  floor ids, and the tool server's refusals. A refusal now names "the nearest known id" only when
  one is near (a shortening, other capitals or joins, or one slip); `grid_measure`'s refusal of a
  wall that is not there lists the plan's walls when none is near.

### 2026-11-22: writing on the drawing, and the sketch layer (SHT-7)

- The plan may hold `title`, `annotations` and `sketch`. None of them changes an area, a check or
  a wall count. A field the format does not have on a note or a sketch item is a
  `plan/unknown-field` line, as on any other part.
- New code, not checked: `floor/sketch-drawn-only`, one line per floor with a sketch, naming its
  items in `also`: the sketch is drawn and exported, and never measured or checked.
- New code, worth a look: `plan/note-no-place`, a note in a room the plan does not have, naming
  the note and the room in `also`. The note is not drawn.
- `grid_view` (kind plan) takes `hide`, `colour` and `key`.

### 2026-11-22: a problem report the person files (CMD-13)

- New tool `grid_report_problem`, read-only, last of the reading tools: a draft issue from a
  failure you met, with the call, its answer, the record's line for a code you pass, Grid's
  version and the smallest plan that shows it, cleared of names, ids, addresses and paths. It
  returns `title`, `body`, `labels`, `link` (the issue form), `linkHasBody`, `code`, `plan`,
  `kept` and `sent: false`. Grid sends nothing: show the person the draft.
- A tool call now sees the protocol version a 2026-07-28 request names. No other answer changes.

### 2026-11-22: an export says what it leaves out (HND-6)

- `grid_export` adds `leftOutParts`: each part of the plan the file leaves out, with its kind,
  id, place, floor and the code of the line that leaves it out. The file says it too: the
  property set `Grid_LeftOut` in an IFC, the layer `GRID-LEFT-OUT` in a DXF, comment lines in an
  OBJ, `asset.extras.gridLeftOut` in a GLB. A file that leaves nothing out is as it was.
- `leftOut` counts what this file leaves out: the parts the reader left out (`plan/id-clash`,
  `plan/part-left-out`) and the parts its floors cannot draw. Before, it counted the ids
  `grid_check` calls broken in the whole plan, which named walls a file holds (a wall id used
  on several floors is drawn on each) and missed parts the reader left out.
- An export that would hold no wall, room or fixture is refused (`isError: true`, one line that
  starts "Nothing to export"), and nothing is written. Before, it wrote a valid empty file.

### 2026-11-22: schedules (ARE-12)

- `grid_schedule` takes `of`: `rooms` gives the room schedule, `openings` each door, window and
  doorless opening once. Its data then holds `rows` (each numbered by Grid, in one order whatever
  the file's), and for rooms `floors` (each floor's total, with its name) and `total` (all floors),
  each total with its state, and `rules`. Without `of` the answer is as before. With `of`, `types`
  and `narrower_than` are refused. A row that cannot be written is an error naming the row.
- `grid sheet --layout check` ends with two pages, "Room schedule" and "Door and window schedule".

### 2026-11-22: which kind of building a figure was read for (COD-2)

- Every figure, in `figures` and on a finding, adds `readFor`: the kind of building it was read
  for. Every figure today is `homes`. A plan cannot say yet what kind of building it is, so a
  figure is applied whatever the building, and every note and pass that used one says so.
- `coverage` adds `readFor` on a figure check that looked at something, so a pass with no
  finding says it (lab CH-2: a café's seating marked "dining" passed against a home's figure
  without a line).
- `needed` on `room/too-small`, `room/no-escape-opening`, `room/escape-window-too-small` and
  `room/escape-window-too-high` ends "; this check's figures were read for homes (houses and
  flats people live in)". No code changes meaning, so `resultVersion` stays.
- `grid check` prints it after each such check's findings and on each figure used; `grid_check`
  prints `Needed:` on those lines and the kind on each such check; the notes on a plan and the
  check sheet add the sentence.

### 2026-11-22: version 1 (WRT-3)

- Five changes to the plan are new tools and `grid edit` verbs: `grid_merge_rooms`,
  `grid_split_room`, `grid_add_room`, `grid_stretch` and `grid_rename_room`.
  `grid_change_opening` moves and places an opening (`room`, `side`, `from`, `distance`);
  `grid_move_room_side` takes an inside size (`to`).
- Every edit receipt adds `guessed` and `couldNotKeep`. No new message code: refusals of an
  edit are one line, as before.
- An opening may state `anchor` in the plan file: what Grid's edits keep its place from.

### 2026-11-22: version 1 (MSG-4)

- New codes, all worth a look: `plan/unknown-field`, `plan/unknown-use` and `plan/empty`. A
  field or a use Grid does not read was dropped in silence before. `{}` gives `plan/empty`,
  beside MSG-2's `plan/not-checked-no-rooms`.
- A room use is read whatever its capitals: `Bedroom` is `bedroom`.
- `grid check` and `grid_check` read the plan file as written, so they name these words. The
  edit tools' `toLookAt` counts the file as written, before and after: a change keeps a field
  Grid does not know, and it is counted on both sides.

### 2026-11-22: a fault stays local (MSG-6)

- A value Grid cannot read inside a wall, room, opening, floor or fixture no longer refuses the
  plan. Each line's `found` says the place and the value as read (`-0.3 at openings[1].offset`,
  `NaN, which JSON does not hold as a number at …`), and `needed` what the format takes there.
  The plan is read part by part: new codes `plan/part-left-out` (`left-out`),
  `plan/value-left-out` and `plan/read-as-meant` (`worth-a-look`). The record is `read: true`,
  and every check runs on the rest. Of the scoreboard's 3,000 damaged plans, the 504 the format
  refused are each read now, with the damaged value named by its part and place.
- New refusal `plan/unfinished-merge`: a file with git's conflict markers is named as an
  unfinished merge, with the line of the first conflict and what each side adds or changes, by
  id. `plan/not-json` now says the line and column where the text stops being JSON.
- New `plan/blank-id`, `plan/similar-id` and `plan/id-clash` (`left-out`). A room and a wall that
  share an id now leave out only the room; the rooms on the wall are measured. Before, both were
  left out with every room on the wall.
- `plan/duplicate-id` (two walls with one id) names how many parts share the id and an id to
  rename one to. `room/broken-wall` and `opening/broken-wall` name the wall when it was left out
  when the plan was read.
- The `plan/missing-field`, `plan/wrong-type`, `plan/unknown-word`, `plan/out-of-range` and
  `plan/not-in-format` refusals are now only given for the plan's top level.

### 2026-11-22: people kept out of hand-over files (HND-9)

- The server's instructions and the descriptions of `grid_write_rooms`, `grid_export` and
  `grid_sheet` say that room names and ids go into every export and sheet: never put a
  person's name in one. Who sits where belongs in `plan.occupancy.json` beside the plan, which
  no tool reads and no export carries. No answer changes.

### 2026-11-22: what is never looked at (COD-4)

- `limits` adds two lines: "Ceiling height is not checked, in any room or under a sloping
  roof" and "Which walls carry load is not known: the plan does not record it, so nothing here
  looks at structure". There are eight lines now. A ceiling-height check, when there is one,
  takes the first away.
- `grid_check` returns `limits` and ends its text with "Never looked at, whatever the plan (N):"
  and the lines.

### 2026-11-22: what each check looked at (MSG-2)

- The record adds `coverage`: for each check, the floors, rooms or doors it looked at and those
  it skipped, with the reason and a count (lab CH-1, CH-4).
- `checks` lists only the checks that looked at something, and `figures` only their figures. A
  plan whose rooms state no use no longer lists the room-size and escape checks as applied.
- Two new `not-checked` codes: `floor/not-checked-above-escape-storeys`, for the bedrooms of a
  floor above the third storey, which the escape check used to pass in silence, and
  `plan/not-checked-no-rooms`, for a plan with no rooms (`{}` among them).
- `grid check` prints "Looked at by at least one check: N of M rooms" and what each check
  looked at. `grid_check` returns `coverage`.
- `grid_areas` marks every area and total with a state, and names the rooms a total left out.
  See "Numbers and their state".

### 2026-11-22: MSG-18

- New finding `opening/too-small-to-pass`: a door or doorless opening narrower than 0.4 m,
  lower than 1.2 m, or with its sill more than 0.3 m above its floor is named and is no longer
  a way through. These are Grid's own sizes (`passableWidth`, `passableHeight`,
  `passableSill` in the tolerance table), not code figures. A room or floor that had only such
  an opening now also gets `room/no-door` or `floor/no-exit`. The finding carries `passage`:
  what it falls short of, its size there as drawn and the passable size.
- The limits line "Which way a door opens, and how wide doors and corridors are, are not
  checked" now ends ", beyond whether a person fits through a door at all".

### 2026-11-22: fixtures (CNT-12)

- A line can be about a fixture: `thing.kind` is `item`, its id the item's id, and `{thing}` its
  kind and id (`Toilet "wc1"`). Version 1 still: a kind of thing was added, none changed.
- New codes, all from the plan's `items`: `item/too-large`, `item/no-size`, `item/unknown-kind`,
  `item/duplicate-id` and `item/unknown-floor` leave the fixture out; `item/outside-rooms`,
  `item/into-wall` and `item/too-tall` are worth a look. A kind the plan does not hold yet (a
  table, a chair) is `item/unknown-kind`: the fixture is left out and nothing else changes.
- A refusal inside `items` names the item (`thing.kind` `item`) when its id can be read.

### 2026-11-22: what went wrong, on the drawing (MSG-8)

- No field changed. `grid check` and `grid_check` print each line's number, its place in
  `lines` from 1, in place of a dash; `grid check --json` adds `numbers`, each line's number,
  which on one floor is still its place in the whole record.
- `grid draw` and `grid_view` (kind plan) mark every line of the floor drawn with its number on
  its part, print its words beside the mark, and list the floor's lines under the drawing. A
  room that cannot be drawn is the dashed box round its walls with its name and the reason.

### 2026-11-22: stairs (LVL-3)

- New codes: `stair/unknown-floor`, `stair/same-floor`, `stair/no-rise`, `stair/run-too-short`,
  `stair/too-few-risers`, `stair/duplicate-id` (left out) and `stair/end-in-no-room` (worth a
  look), on a new thing kind `stair`; findings `room/stair-out-of-line` and `room/lift-out-of-line`.
- `floor/not-checked-no-stairs` now reads "no stair joins it to the ground floor": a floor a stair
  joins to the ground floor is checked down the stair.

### 2026-11-21: version 1 (MSG-1)

- `inspectPlan` and the record are new. `grid check` prints the record as one list, "To look
  at (N)", in place of the separate "Findings", "Not checked" and "Problems in the drawing"
  sections; door sweeps are in it for the first time. `grid check --json` adds `result`.
- `grid_check` returns `count` and `lines`; its text leads with "To look at". It keeps
  `findings`, `notChecked` and `drawing`, which a later version may remove.
- The edit tools' receipts add `toLookAt`.
- The plan-only check in `@ongrid/floorplan` is now `checkPlanSanity`. Only `@ongrid/rules`
  exports `checkLocalRules`, so importing the wrong one no longer compiles.
- Notes a person reads now carry the report's wording as their title ("has no route to a
  door to the outside", no longer "has no way out").
- Codes from LVL-1 and LVL-7 have their entries: `plan/level-gap`, `plan/same-level`,
  `wall/above-storey`, `room/offset-question`, `floor/empty-top`, `floor/size-question` and
  the finding `opening/door-out-above-ground`. `plan/same-level` is about the floor it names.
- Two notices have one wording for one room or many: "On "Ground floor", rooms that could not
  be drawn were not checked: …" and "On "Ground floor", room sizes were not checked in rooms
  with no use stated: N".
