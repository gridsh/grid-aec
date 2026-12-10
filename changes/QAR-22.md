# 2026-12-10: grid ci checks the whole set against itself (QAR-22)

## For people

- `grid ci` checks the whole project in one go and fails when the set contradicts itself: a room
  that states an area its walls do not enclose, totals that do not add up, a door or window type
  the schedule cannot list, a take-off that leaves a wall out, a room that is not closed, an
  opening that does not fit its wall, an item drawn into a wall, a room the brief asks for that
  the plan does not draw, or a family the firm's sheet list (`sheets.list`) names that the set does not hold. Each
  line says the figure that would fit ("2.28 m fits", "move 0.03 m"); the last line is `ci: pass`
  or `ci: fail (n)`, and the command exits 3 when anything fails. It checks no building code
  (QAR-22).
- `grid ci --install-hook` writes a git pre-commit hook that runs it on the plans each commit
  holds, so a commit of a plan that contradicts itself stops. A hook the repository already has is
  left as it is: Grid gives the one line to add to it (QAR-22).
- A change made through the tool server that makes the set contradict itself ends its answer with
  what is new and `ci: fail (n)`. The change is made either way (QAR-22).

## For agents

- `grid://docs/ci` is new: what `grid ci`, `grid_ci` and `ciPlan` check.

- New tool `grid_ci` (read only): the plan, the brief beside it and the firm's sheet list in
  `firm-standards.json` checked against each other. Its data: `pass`, `fails`, `warns`,
  `findings` (each with `code`, `severity` `fail` or `warn`, `where` ids, `about`, `found`,
  `fits`, `fix` and its `line`) and `checks`. Its text is one line per finding, the ones that fail
  first, and last `ci: pass` or `ci: fail (n)`. A room states its area as the fact `area stated`.
- `ciPlan(plan, { brief, project: { firmStandards } })` in the library gives the same answer in
  memory; `grid ci [<plan.json>]` on the command line, exit 3 on a failing finding.
- A change tool's answer, after the revision line, ends with `grid_ci`'s new failing findings (at
  most three) and `ci: fail (n)` when the change made the set fail where it did not before.
- New codes `set/` and `brief/`, below. `grid_ci` also reports, as failing, these codes it reuses:
  `room/unclosed`, `room/out-of-order`, `room/inside-out`, `room/hole-outside`,
  `room/holes-overlap`, `room/not-enclosed`, `room/empty`, `room/space-mismatch`,
  `opening/out-of-wall`, `opening/crosses-wall`, `wall/ends-in-opening`, `item/into-wall` and
  `type/unknown`.

## Codes

| `set/area-mismatch` | {thing} states its area as {stated}, but measures {measured} inside its walls | the area it states the same as the area it measures, to {within} |
| `set/total-mismatch` | {thing}: its {measure} is {total}, but its parts add up to {sum} | a total the same as the sum of its parts, to {within} |
| `set/tag-mismatch` | {thing} is tagged {tag} on the plan, but the schedule lists it as {mark} | one tag for each opening, the same on the plan and in the schedule |
| `set/count-mismatch` | {thing} holds {held} {what}, but the schedule counts {counted} | each one the plan holds in the schedule |
| `set/type-unused` | {thing} is in the plan's types, but no {part} names it | each type in the plan's types named by a part |
| `set/takeoff-mismatch` | {thing}: the take-off gives {takenOff} of {kind} wall, but the plan's {kind} walls are {drawn} long | the take-off's wall the same length as the plan's, kind by kind, to {within} |
| `set/sheet-missing` | {thing} lists {family}, which the set does not hold | every family the firm's sheet list names held by the set |
| `set/sheets-not-read` | {thing} in {file} could not be read, so the set was not checked against it | a sheet list Grid reads: the set's families, each named once |
| `brief/room-missing` | {thing} asks for {room}, which the plan does not draw | every room the brief asks for drawn in the plan |
| `brief/not-read` | {thing} in {file} could not be read, so the rooms it asks for were not checked | a brief Grid reads |
