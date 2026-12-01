# SHT-32: a works sheet, before and after

## Outcome
An agent asked for the drawings of building work (a builder's pack, a works set to price or to
apply with) makes them in one call, `grid_sheet layout=works` (`grid sheet --layout works`), on
a plan with phases, instead of drawing each state with `grid_view` and writing its own pages:

- a first page that says what the work does: the floor area before, after and gained (net and
  gross), how many walls, doors and windows and rooms are demolished and new, by floor, and the
  key the drawings use;
- for each floor, three plans at one scale and frame: as it stands before the work (existing),
  what is to be demolished (demolition), and the building after the work (proposed), each with
  its key drawn on it and the floor's parts of the work listed beside it;
- the elevations before the work and after it;
- the change take-off as its three lists (demolish, make good, new), as
  `grid_takeoff for=change` gives them, each line with its quantity, unit and rule;
- the schedules of the work: rooms before and after with each one's change, the doors and
  windows to be demolished and the new ones, and the notes (the plan's own notes and Grid's
  notes on how the work is read and measured).

The drawings use a works look: what stays in its usual tone, what goes dashed, what is new
filled. Its colours follow a regional convention: on a plan built in Spain, or written in
Spanish with no country stated, demolition in yellow and new work in red; elsewhere black and
grey. The key on each plan names every phase drawn on it, new openings included.

A client sheet of a plan with phases says on its cover that the plan holds building work, the
drawings show the building after it, and how much floor area the work gains (or loses).

A plan with no phases is refused for a works sheet, naming the tools that mark the work.

## Design
- `packages/cli/src/sheet/worksSheet.ts` (new, pure): the works sheet's bodies, built from code
  that exists: `phaseAreas` (the areas before and after), `planChange` (the take-off),
  `openingSchedule` with `stated` (the doors and windows of the work), `partPhases`; the
  convention (`worksConvention`, from `site.country` then the sheet's language), the works look
  (`worksLook`, the technical look with its phase colours), the key per plan and the client
  sheet's lines. Nothing is measured or drawn here.
- `packages/cli/src/sheet/worksKey.ts` (new): draws a plan page's key, swatch by swatch, in the
  corner of the plan box; `pdf.ts` calls it.
- Small hooks in `pages.ts`: `SheetLayout` gains `works`; a plan picture may carry `works`
  (which state of the plan it draws, the look and the key) and a drawings picture a `state`;
  `planPictureOptions` takes the works look; `sheetPages` routes the layout; the client cover
  adds the work lines. `pdf.ts` draws each picture from the plan in its state
  (`planInState`, `planAsItStands`), and the elevations of each state. `sheetFile.ts` refuses a
  plan with no phases and words with a works sheet.
- `grid_sheet`'s `layout` gains `works` (`writeTools.ts`), and `grid sheet`'s help.
- Words in `packages/floorplan/src/messages/en.ts`, Spanish drafts in `es.ts`.
- Decided: the regional convention is chosen by the plan, not asked for (no new argument); a
  colour is not a tolerance. No new convention in `types/floorplan.ts`, no message code. Sections
  stay off the works sheet (the client and check sheets have them).

## Done
- Tests (`packages/cli/src/sheet/__tests__/worksSheet.test.ts`): the refurbishment plan's works
  sheet has the summary, three plan pages per floor in the states asked, the take-off lists
  matching `planChange`, the schedules and notes; the key names existing, demolished and new; a
  Spanish plan gets yellow and red, another black; the client sheet of a phased plan says it
  holds work and gives the area gained, and one with no phases does not; a plan with no phases
  is refused; `grid_sheet layout=works` writes the PDF.
- `npm run build`, `typecheck`, `lint`; vitest on `packages/cli/src/sheet`, `cli/src/mcp`
  tool-list tests, `ownWords`, tolerances and contract tests; `npm run scoreboard` no worse.
