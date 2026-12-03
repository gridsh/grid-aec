# SHT-60: handrails, balustrades and guards drawn in sections and elevations

## Outcome

A section through a gallery, a void, a stair opening or a balcony shows the guard along its open
edge, and a facade shows the guard along a balcony's or a terrace's open edge, each at its height
and drawn as what it is: a rail (a top rail on posts), glass (a pane in a frame) or solid (a low
wall). A railing the plan states (WRT-76) is drawn as that guard, no longer as a short wall, and
may state its kind. Where the plan states no guard but a floor stands open to a drop, Grid draws
one at its own drawing height and lists it as taken, so a gallery or a stair opening no longer
shows a bare slab edge.

## Design

- `packages/floorplan/src/geometry/guards.ts` (new): `planGuards(plan)` works out every guard,
  floor by floor, with its line on the plan, the level it stands on, its height, its kind and
  whether the plan states it.
  - Stated: a wall marked `railing` (C26, WRT-76) or stating `guard`. Its height is the wall's;
    its kind its `guard`, else a rail.
  - Worked out: an open edge (a virtual wall) with a room to stand in on one side and, on the
    other, a void (a gallery's edge) or, on a floor standing above the ground, nothing (a
    balcony's or a mezzanine's open edge); and the edges of a stated stair's opening in the floor
    it arrives at, less the edge it arrives over and less what a wall already stands along.
    Height `guardHeight` and kind rail. An open edge between two rooms is no drop and gets none.
- Schema (C26, reopened, no new number): a wall MAY state `guard`, `rail`, `glass` or `solid`, the
  kind of guard a railing is. Optional and never defaulted; a wall stating it is a guard.
- `section.ts`: guard walls are no longer cut as walls; `section.guards` gives each guard the line
  cuts (`cut`, its stretch across and its height) and each one beyond the cut, facing the person
  looking (with its depth). A guard Grid took is listed in `assumed` (`guard`), not hatched.
- `facade.ts`: guard walls are no longer wall faces; `facade.guards` gives each guard on a floor's
  outside edge that turns toward the side, as seen.
- Viewer: `picture/section.ts` and `picture/facade.ts` draw `guards` by kind, over the cut and
  the faces. They draw from the rectangles the core gives and work out nothing of their own.
- Tolerances: `guardHeight` and `guardThickness`, Grid's own drawing figures, cite no document
  and judge nothing.
- English for the assumption goes in `messages/en.ts` (and a draft in `es.ts`).

## Done

- `geometry/__tests__/guards.test.ts`: a gallery round a void, a stair opening and a balcony on an
  upper floor each get guards where open and none where walled; a balcony on the ground gets none;
  an open edge between two rooms gets none; a stated railing keeps its height and kind.
- Section and facade tests: the guards are in `guards`, the railing wall is not in the cut, and
  the picture draws a `section-guard` / `facade-guard` node of each kind.
- tolerances, ownWords, contract tests; typecheck, lint, build, scoreboard.
