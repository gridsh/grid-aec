# SHT-40: existing and proposed in elevations and sections

## Outcome
- An elevation or a section of a plan with phases (CNT-10) can be drawn in either state of the
  building: before the work (the existing building) or after it (proposed). After is the default,
  as before.
- Before the work, the walls and openings to be demolished are drawn dashed with no fill, in the
  plan's demolished colour. After it, the new walls and openings are toned, with heavier edges on
  an elevation; in a section the cut walls are filled as the plan fills each phase (existing in its
  tone, new in its own), so a section and its plan read the same.
- The picture carries a key under it: the state it draws ("Existing, before the work" or
  "Proposed, after the work") and an entry for each phase it shows. A plan with no phases draws
  exactly as it did, with no key.
- `grid_view kind=facade` and `kind=section` with `state=demolition` draw the building before the
  work with its demolished parts dashed, and `state=proposed` after it with its new parts marked
  (before and after still draw that building alone, with no phase). `grid draw --facade` and
  `--section` take `--state before|after`.

## Design
- Core: `planFacade(plan, side, state = 'after')` and `planSection(plan, line, state = 'after')`
  read the plan in that state (`planInState`) instead of always after; the state is part of their
  kept key. Nothing else in the core changes.
- Viewer: one new module, `packages/viewer/src/picture/phaseSides.ts`, holds all of the phase
  styling for elevations and sections: it restyles the finished node tree by the ids the faces,
  openings and cut parts already carry (`data-wall`, `data-id`), adds the phased cut walls of a
  section over the joined cut, and makes the key band (`writingBand`, stacked under any band the
  picture has with `stackBands`). `facade.ts` and `section.ts` each get one small hook at the end
  of their picture function and a `state` option, so the branches that change those files heavily
  meet as little of this as possible.
- Colours: a section uses the look's own `phases` (as the plan does); an elevation tones new
  work with `PHASE_COLOURS.new` on screen and a light grey on paper, edges at the outline's
  weight, and dashes what is to be demolished with the look's `demolished` dash and colour.
- CLI: `grid_view` passes the plan with its phases kept and the state for `demolition` and
  `proposed` (`viewLoadedFor`'s drawn plan); `views.ts` threads the state to the picture and its
  paper sizing; `grid draw` reads `--state` for a facade or a section only, refusing it elsewhere.
- Words: the key's state titles and entries are new keys in `en.ts` and `es.ts` (draft).
- Decision: the facade's outline against the sky stays solid in the before state; a dashed
  silhouette over a demolished wing would need the core to split the outline by phase.
- Decision: no new convention in `types/floorplan.ts`; the phases are CNT-10's.

## Done
- Viewer tests: a plan with an extension to be demolished and a new one: its before elevation
  shows the demolished wall dashed and no new wall; its after elevation shows the new wall toned
  and heavier and no demolished wall; each has the key with its state; a plan with no phases draws
  the same nodes and no key. The same for a section cut through both.
- CLI tests: `grid_view kind=facade state=demolition` and `kind=section state=proposed` draw the
  phases; `grid draw --facade south --state before` draws the demolished wall; `--state` on a
  floor plan is refused.
- Core test: `planFacade` and `planSection` before the work hold the demolished wall and after it
  the new one.
- typecheck, lint, the touched test folders, ownWords and contract tests, scoreboard unchanged.
