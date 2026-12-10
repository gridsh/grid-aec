# Grid rules

The full plan check of Grid, the firm's own figures set against a plan, and the one result
record both are told in.

Grid is country-agnostic. It applies no figure from a building code or a standard, and no
country, place or kind of building turns a check on or off. A check here is about the drawing
(a door that opens into a wall, a room with no way in) or about a figure the person wrote down
in their own file.

## What the checks are

`@ongrid/floorplan` runs the checks on the drawing itself. They need no figure and cite no
document: a way out of the ground floor, a door on every room, a route from every room to a way
out, doors that lead somewhere, stairs that reach the floor above, and the like.

Which rooms a door or a dividing line joins is read from where it stands, never from the wall
it names: a dividing line joins the rooms beside it all along its length, stretch by stretch,
so lines that cross join every room round the crossing. A door leads outside when no room and
no enclosed floor lies past it, or its wall is stated exterior; a door into floor the walls
enclose and no room claims "leads to a space that is not drawn", on every floor. When the only
way out of a floor is such a door, the rooms that reach neither it nor an exit are still named.
`doorsThatChangedRooms(before, after)` (in `@ongrid/floorplan/geometry`) names each door that
joins other rooms after an edit: "door-living joined hall and living; it now joins hall and
kitchen".

This package runs those checks floor by floor with `checkLocalRules(plan)`, says what each one
looked at and what it left out, and returns one report. Only this package exports a
`checkLocalRules`; the plan-only check in `@ongrid/floorplan` is called `checkPlanSanity`.

## The front door

`inspectPlan(raw, options)` reads a plan (parsed JSON or its text), runs every check and
returns one result record: the refusals, the drawing's problems, the door sweeps, the findings,
the firm's own findings and what was not checked, in one list with one count, each line with
its code, thing, floor, what was found and needed, and the fix. It never throws.
`docs/result-contract.md` is its contract; `src/result/catalogue.ts` holds the one wording of
every code.

## The firm's own figures

A firm keeps its least sizes in `firm-standards.json` beside the plan (`docs/firm-standards.md`).
`inspectPlan` takes them and the measures of the drawing, and each part short of a figure is a
line with a `firm/` code. `src/result/firm.ts` holds the measures a firm can name
(`FIRM_MEASURES`) and each one's bound: a least, or a most for a door's step. A figure of the
firm's carries no document, no clause and no status: it is the firm's own.

## What they are not

- **Not a finding that a plan complies.** No findings means these checks found nothing. Every
  report lists what the checks never look at, and no message says a plan complies or is
  approved.
- **Not advice.** The local authority and a licensed professional decide.
- **Not tied to a place.** `site.country` is a plain fact the plan keeps, for units, default
  words and the currency. No check reads it.

`planNotes(plan, report)` turns a report into notes a person reads on the plan. The atomic
writer, which writes files, is a separate entry: `@ongrid/rules/atomicWrite`.

## Layout

| Path | Contents |
|---|---|
| `src/checks/check.ts` | The full check: the core's plan checks, in one report |
| `src/checks/coverage.ts` | What each check looked at and what it left out |
| `src/checks/areaDocuments.ts` | The names of the documents an area is measured by, for the area tools |
| `src/notes` | The report as notes a person reads on the plan |
| `src/result` | The front door `inspectPlan`, its catalogue of codes and the firm's measures |
| `src/store/atomicWrite.ts` | A file written whole or not at all |

## Adding or changing a check

1. **Make it about the drawing.** A check that needs a figure takes the figure from the person
   (their brief or their firm's file), never from a code. Never paste a sentence, a table, a
   definition or an image from a code or a standard.
2. **Add its code** to `src/result/catalogue.ts` with its one wording, and say in
   `docs/result-contract.md` what it means.
3. **Test it** with a known answer: a plan that has the fault gives the line, a plan without it
   gives none.
4. **Check for false alarms.** Run the check on ordinary, correct plans before adding it. A
   check that flags plans that are fine is worse than no check.
