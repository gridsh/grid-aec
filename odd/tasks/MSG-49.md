# MSG-49: describe a home from its front door, in front, back, left and right

## Outcome

- A person who knows their home from its front door, and does not read drawings, gets it said
  that way: `grid describe --length front` and `grid_describe length=front` say each room from
  the front door, with front, back, left and right as you stand at the front door facing in.
  No compass point, no coordinate and no "up the drawing" appears in it.
- Each room says where it lies in the home ("at the front, on the left", "at the back, across
  the whole width"), how wide it is from left to right and how deep from front to back, its
  area, how you reach it (through the front door, from the Hall through a door), and what is in
  each of its walls, by the wall's side: its front wall, its back wall, its left wall, its right
  wall, the front door called the front door. Fixtures standing clear of the walls are said too.
- The rooms come in the order the walk (VEW-9) takes them from the front door, so the words
  follow the way a person goes round the home. Upper floors keep the same front, back, left
  and right.
- A plan that names no front door is said from the door the walk comes in by, and the person is
  told so; a plan with no way in from outside says it cannot be said from a front door.

## Design

- New `packages/cli/src/describe/fromFront.ts`: `frontFrame` works out the way into the home
  from the plan's `front` (C7): the outward face of the front door's stretch of wall, or the
  longest outside stretch of the front wall, from `planFacing`; else the first door the walk
  comes in by from outside. `frontText` words the walk's rooms in that frame. Left and right are
  the building's: a plan whose y runs down the page is read the right way round, as the walk is.
- A room's place is its middle's place between the floor's front and back and its left and right
  sides, in thirds; a room that runs over two thirds of the floor's depth or width is said to run
  from front to back or across the whole width. These shares are words for a person, not checks
  or tolerances, so they live in the module, as the walk's own word figures do.
- The things in each wall come from the walk's `thingsIn`, asked from the room's middle facing
  from the front to the back: three private helpers of `walk.ts` (`thingsIn`, `fixtureSpots`,
  `personThing`) are exported, nothing else there changes.
- `DESCRIBE_LENGTHS` gains `front`; `describePlan` sends it to the new module, as it does
  `walk`. `front` is in a person's words whatever `for` says, because that is what it is for.
  The tool's `length` argument and description, and the command's `--length` help, say it.
- The words are message keys `describe.home.*` (`describe.front` is taken by the facing lines) in `en.ts` and a draft in `es.ts`; the things in
  a wall reuse the walk's keys.

## Done

- `packages/cli/src/describe/__tests__/fromFront.test.ts`: on a house with a named front door,
  the text says front, back, left and right, places each room right, names the front door, and
  holds no compass word (N, S, E, W, north...) and no coordinate; a plan whose y runs down says
  left and right the same way round; a front wall in place of a door; a plan with no front
  takes its way in and says so; one with no door in from outside says it cannot.
- `grid_describe length=front` answers in those words (tool test), and `grid describe --length
  front` takes it.
- `ownWords.test.ts`, `contract.test.ts`, the message files' tests, typecheck, lint, build and
  the scoreboard (no count moves).
