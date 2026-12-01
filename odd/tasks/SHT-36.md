# SHT-36: a clear height stated, and dimensioned in section under the eaves

## Outcome

A person can say that a floor, or one room, has a clear height: the height free to use, from its
floor up to the underside of the structure over it (the roof's beams, trusses or frame), which
is lower than the eaves. A warehouse of 13.5 m to the eaves with 12 m clear under its frame is
written as it is said, with no line invented to stand for it. The section dimensions the clear
height beside the eaves, so the 1.5 m the structure takes is read off the drawing; `grid
describe` says it for a person and for an agent; the sheet's cover gives it as a figure and its
section pages carry the dimension.

## Design

- Schema (`types/floorplan.ts`): `clearHeight`, optional and never defaulted, on a floor and on a
  room; a room's own is read before its floor's. Metres from the floor (a room's from its own
  floor, its `floorOffset` taken in) to the underside of the structure. It is a field like
  `parapet` or a room's `height`, so it takes no convention number. Grid models no structure:
  the figure is kept, drawn and said. `grid_set` sets it already, as it reads the schema.
- `geometry/clearHeight.ts`, a module of its own: the clear heights a plan states, each with
  what it is set under: the eaves of the roof the floor states, else the underside of the slab
  or roof over the storey, and the depth between (the structure's zone); a clear height above
  that underside is kept and said so, with no depth.
- The section: `SectionRoom` gains `clear` (the clear height's level and the level it is set
  under, from the module), one line where the rooms are pushed. `sectionDimensions.ts` adds two
  points to the detail chain through the module, `clear` and `eaves` (or `underside` when the
  floor states no roof), for the same room the chain already takes its ceiling from. The chain
  and the tool server's section answer name them as they name every point.
- `grid describe`: one line after the heights, per floor or room stating one, in the person's
  words (`messages/en.ts`, `es.ts`) and a terse `CLEAR` line in the agent's form; the facts carry
  them from the module.
- The sheet: the cover gives "clear height under the structure" when one is stated.
- Rooms text writes no clear height yet (another change owns the compiler); reading a plan
  with one back as rooms text is left as it is, and said in the report.

## Done

- `geometry/__tests__/clearHeight.test.ts`: the module's figures for a floor and a room, under a
  stated roof and under a slab, and one above the underside.
- `geometry/__tests__/sectionDimensions.test.ts`: the warehouse's section gives 12 clear and
  1.5 to the eaves at 13.5 in its detail chain; a plan with none gives the chains as before.
- `cli/src/describe/__tests__`: the person's and the agent's line; `sheet` cover figure.
- ownWords, tolerances, contract; typecheck, lint, build, scoreboard.
