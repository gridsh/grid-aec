# 2026-12-11: a raised door needs a way down drawn in front of it, an open edge over a drop a guard, a raised deck steps of its own (SHT-95)

## For people

- `grid ci` fails a door to the outside whose floor stands more than a step (0.18 m) and at most
  2 m above the ground outside it, with no steps, ramp, deck or landing drawn in front of it: a
  cabin on piles whose front door is 0.45 m up with nothing in front of it. The line names the
  door, the height and the steps that would reach the ground: "Door "front": its floor 0.45 m
  above the ground outside it, on Floor "Ground floor", with no steps, ramp, deck or landing in
  front of it; steps down to the south: 3 risers of 0.15 m". A door kept so on purpose may be
  listed in the plan's `accepted` (SHT-95).
- `grid ci` warns on an edge of a floor, a gallery, a loft, a balcony, a terrace or a deck open to
  a drop of more than 0.60 m with no wall, railing or glass along it (a loft over a double-height
  living room with no railing), and on a deck more than a step up that is walled or guarded on
  every side with no steps: it is reached only from inside. `grid check` names all three (SHT-95).

## For agents

- `grid_ci` and `ciPlan` run one check more, after "glass meets solid walls at a face or a post":
  "doors and edges above the ground reach it or are guarded". It fails with
  `opening/door-no-steps` (`where` the door's id then its room's; a design finding, which
  `accepted` may keep, C48) and warns with `floor/edge-unguarded` (`where` the room's or the
  deck's id, then the dividing line's) and `item/deck-no-way-down` (`where` the room's or the
  deck's id).
- `grid_check` and `checkPlan` give the three codes as `worth-a-look` lines, each `found` the
  check's own sentence with its figures: "Door "front" opens 0.45 m above the ground outside it,
  to the south, …", "The edge of room "loft" from (3.00, 0.10) to (3.00, 2.90), 2.80 m long, is
  open over a drop of 2.66 m, …", "Terrace "landing" stands 0.40 m above the ground, …".
- New limits `outsideStepMost` (0.18 m) and `edgeDropGuarded` (0.6 m), each Grid's own size.
- `groundReach` and `groundReachIssues` in `@ongrid/floorplan/geometry` give the doors, edges and
  decks as data.

## Codes

| `opening/door-no-steps` | {label} opens above the ground with no steps in front of it | steps, a ramp, a deck or a landing drawn down to the ground in front of a door whose floor stands more than {step} m above it |
| `floor/edge-unguarded` | {label} has an edge open to a drop with no guard along it | a wall, a railing or glass along an edge open to a drop of more than {most} m, with a gap only where steps go down |
| `item/deck-no-way-down` | {label} stands above the ground with no way down but through the building | steps, a ramp or a gate to them from a deck that stands more than {step} m above the ground |
