# LVL-49: check the headroom over every stair flight

## Outcome

Every flight of a stair that is laid out has a headroom line: the clear height from each of its
nosings up to what lies above it. Where that is less than a person needs (Grid's own figure,
`stairHeadroomLeast`, not a code figure; a caller that applies a code's figure passes it in), the
stair is questioned (`stair/headroom-short`, a warning) and the clash is named: the slab of the
floor over it that is not opened for it, or the flight or landing of a stair over it. A loft stair
that starts over the main stair's top treads, or a stair that climbs two floors through the slab of
the one between, no longer passes without a word.

## Design

- `packages/floorplan/src/geometry/stairHeadroom.ts` (new): `stairHeadroom(plan, stairs, least?)`
  gives, for each flight of each stair (ladders and escalators are not walked), the line of its
  nosings (the middle of each riser line, at the top of that riser) with the clear height over
  each and what it is under. What lies above: every floor slab as built, openings cut
  (`planEnvelope`), its underside at its top less its thickness; every other flight's soffit and
  every landing's underside (`stairSection.ts`, the same profiles the section draws). Only what lies
  above the nosing counts. `stairHeadroomIssues` words the flights under the least.
- `validate.ts`: `validateStairs` also asks it, on the whole plan only (a floor's slice does not see
  the floors above). `stairs.ts` is not changed, so the envelope, which reads the stairs, is not
  asked from inside them.
- New limit `stairHeadroomLeast` (2 m, Grid's own) in the tolerance table and `docs/tolerances.md`.
- Words in `en.ts` and `es.ts` (`issue.stair/headroom-short.slab` and `.stair`, and the `line.`
  forms), the code in the rules catalogue, `docs/plan-file.md`.
- Decisions: a warning, as the going question is; the plan states no headroom (that would need a new
  schema field, left to a person); roofs over a stair are not asked here (a stair under a roof is
  measured by the headroom areas); nothing in a frozen plan is changed, the check only reads.

## Done

- `geometry/__tests__/stairHeadroom.test.ts`: a loft stair over the main stair's top treads is
  named with the stair it clashes with; a stair through a slab it does not open is named with the
  floor; an ordinary stair, a stair under the slab it opens, a ladder, and a caller's lower figure
  stay quiet.
- The tolerances, own-words and contract tests, the stairs tests, typecheck, lint, build and the
  scoreboard.
