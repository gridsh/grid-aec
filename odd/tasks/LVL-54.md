# LVL-54: an inclined lift and a stair-lift, and a stack of lift rooms counted as one lift

## Outcome

1. **An inclined lift and a stair-lift.** A stair the plan states may be of kind `inclined-lift`
   (a car on a track up a slope, as on a hillside block) or `stair-lift` (a chair on a rail up a
   stair of treads). Each joins its two named floors along its line on the slope, as any stair
   does, and is laid out the same way:
   - an inclined lift is drawn in plan as its track (two rails) and its car at its foot, with no
     treads and no walking line; a section cuts it as a smooth track on the slope, not as steps;
     in 3D it stands on its track. It is a lift: never a way out, never asked about its going,
     and a route that needs no stair takes it as it takes a lift.
   - a stair-lift is a stair of treads with its rail drawn along one side: it is still a stair,
     a way out and asked about its going.
2. **A stack of lift rooms is one lift.** Lift rooms drawn on floor after floor, one over the
   other, are one lift: Grid names it (by the name its rooms share, else its lowest room's) and
   says the floors it serves. `grid describe` says each lift with its name and its floors, not one
   run per pair of floors (two shafts no longer read as one, nor six rooms as six lifts), and a
   brief that asks for a number of lifts is met by lifts, not by lift rooms. An inclined lift is a
   lift there too.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `STAIR_KINDS` takes `inclined-lift` and
  `stair-lift`. No new numbered convention: stairs (LVL-3) have none, and LVL-35 added kinds the
  same way. Optional and never defaulted (version 1).
- `packages/floorplan/src/geometry/lifts.ts` (new, the change's own module): `isLiftKind`, which
  kinds of stair are lifts, and `liftsOfPlan`, the plan's lifts: lift rooms joined floor to floor by
  `floorJoins` (its `lift` joins, read as a chain, so a stack is one lift however many floors), a
  lone lift room as a lift of one floor, and each inclined lift. Each lift has an id (its lowest
  room's, or the stair's), a name, its rooms and its floors from lowest to highest.
- Small hooks in shared files:
  - `stairSymbol.ts`: an inclined lift's symbol (outline, two rails, its car at the foot, the
    arrow; no risers, no walking line); a stair-lift's rail along its left side.
  - `stairSection.ts`: an inclined lift's flight profile is smooth (`smooth` on `FlightProfile`),
    its top on the slope line and its track `inclinedLiftTrack` deep under it; `profileRing`
    follows the slope where the profile is smooth.
  - `scene3d.ts`: an inclined lift's pieces stand on its track, as an escalator's do.
  - `stairs.ts`: a stair-lift is asked about its going as a stair is.
  - `floorJoins.ts`: the join of an inclined lift carries `lift: true` (its kind stays `stair`, its
    `via` the stair's id), and `rules/check.ts`, the CLI's route search (`measure.ts`), its access
    ways (`access.ts`) and the describe facts read it as a lift: never a way out.
  - `tolerances.ts` and `docs/tolerances.md`: `inclinedLiftTrack`, a drawing size.
- `packages/cli/src/describe/facts.ts` and `card.ts`: the connections carry the lifts
  (`liftsOfPlan`); a lift of two floors or more is said by name with its lowest and highest floor.
- `packages/cli/src/brief/lines.ts`: a count asked of rooms used as a lift counts lifts: one
  room per lift, the inclined lifts added when the wish names no room.
- Messages in `messages/en.ts` (and `es.ts`, the draft) for the new describe line and the brief's
  words; the stair tools' `kind` text names the new kinds.

Decisions taken alone: a stair-lift stays a stair (people walk it, so it is a way out); an inclined
lift is never a way out, like a lift room. A lift's name is the name all its rooms share, else its
lowest room's name, else that room's id. Rooms text's `stair` line still has no kind (as LVL-35
left it).

## Done

- `packages/floorplan/src/geometry/__tests__/lifts.test.ts`: six stacked lift rooms are one lift
  named by their name, serving six floors; two shafts side by side are two lifts; an inclined lift
  is a lift; its join is never a way out; its symbol has rails and a car and no risers; its
  section is a smooth track; a stair-lift keeps its treads and draws its rail.
- CLI tests: describe says each lift by name; a brief asking for 2 lifts with two shafts of six
  rooms each is met.
- Checks: typecheck, lint, build, vitest on the folders touched plus ownWords, tolerances and the
  contract test, and the scoreboard no worse.
