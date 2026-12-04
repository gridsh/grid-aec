# CMD-85: a fit-out that alters its base, and bases on bases

## Outcome

A fit-out is the work of a later phase on a shell an earlier phase built. Today that shell is
untouchable from the fit-out: a base plan that names a base of its own is refused, a change that
would take out a base wall or widen a base door is refused and told to change the base (which
rewrites what the earlier phase built), and every base room has to be stated again in the
fit-out. When this is done:

- A base may name a base of its own. A fit-out on phase 2, itself fitted out on phase 1, reads
  phase 1 and phase 2 as they stand after their own work, as existing. A chain that comes back
  to a plan already in it is refused, naming the plans in order.
- A fit-out may restate one of its base's walls or doors by its id with a phase. The fit-out's
  own record is read in the base part's place: `demolished` takes it out as the fit-out's work,
  `existing` keeps it with what the fit-out changed, `new` builds it again. The base file is
  never written. A part with a base part's id that states no phase is still refused as a clash,
  so an id taken by accident is still caught.
- The edits do this themselves: taking out a base door, widening it, demolishing or moving a base
  wall in a fit-out writes the restated parts into the fit-out file as the work (the old door kept
  as demolished, the new one new), as a plan with phases already does for its own existing parts.
  A change that would cut a base wall into pieces, or move a base fixture, column, grid or stair,
  is still refused.
- The base's rooms are read in as existing (as they stand after its own work), unless the fit-out
  states a room with the same id or a room over the same floor. A base room on a base wall the
  fit-out demolishes is read as demolished.

## Design

- `packages/floorplan/src/geometry/baseWork.ts` (new, pure): what a fit-out does to its base.
  `restatedIds(plan, shell)` gives the base walls and openings the fit-out restates (same id, same
  kind of part, a stated phase); `baseRooms(plan, merged, shell)` gives the base rooms read in, each
  `existing` or `demolished`, leaving out a room the fit-out replaces by id or by overlapping floor
  (`roomOverlaps` on a trial plan, so the overlap rule is the drawing check's own).
- `packages/floorplan/src/geometry/phases.ts`: `mergeBase` uses both; `BaseMerge` gains `rooms`
  (ids read in from the base) and leaves restated parts out of the read-only sets and the clashes.
  The C16 header in `types/floorplan.ts` gets a CMD-85 sentence (an amendment to C16, as WRT-85's
  was; no new field and no new convention number). If a field were needed, this part would stop.
- `packages/cli/src/command/plan.ts`: `loadBase` no longer refuses a base with a base; the base is
  read with its own base merged in, carrying the chain of files read so far, and a file already in
  the chain is refused. Each base file is only read.
- `packages/cli/src/edit/baseWork.ts` (new): `fitOutWork(plan, base, patch)` turns a patch that
  touches base walls, openings or rooms into the fit-out's own work: `phasedPatch` on the plan
  read flat (every part's phase stated), then each change to a base part becomes a restated
  record added to the fit-out file. What it cannot restate (a base wall taken out in pieces, the
  base's fixtures, columns, grids, stairs) keeps the old refusal. `writeTools.ts` calls it in place
  of the refusal.
- Base rooms read in are stripped again wherever the fit-out's own parts are written back or read
  as rooms text (the CLI side of `write`, `describe --as rooms`), so they never land in the file.
- New sentences go in `messages/en.ts` (and `es.ts`), keyed under `base.*`.

Decisions: restating by id with a stated phase uses fields the schema already has, so no plan that
read before reads differently (those were refused as clashes). Rooms replace by id or by overlap
so fit-outs written before (which restate every base room, often under new ids) read as before.
Chains are refused only for going round; there is no depth limit, so no new tolerance.

## Done

- `geometry/__tests__/baseWork.test.ts`: a restated demolished wall and a widened door read in the
  base parts' place; an unphased same id is still a clash; base rooms read in, replaced by id and by
  overlap, demolished on a demolished wall.
- `command/__tests__` (plan loading): a three-plan chain reads phase 1 and 2 as existing; a chain
  that goes round is refused; no base file changes.
- `edit/__tests__/baseWork.test.ts` and a tool test: removing and widening a base door, and
  demolishing a base wall, write restatements into the fit-out only; the base file's bytes are the
  same after.
- Checks: typecheck, lint, build, vitest on the folders touched plus ownWords, tolerances and the
  result contract, the scoreboard (no figures written).
