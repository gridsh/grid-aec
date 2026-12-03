# SHT-45: a stacking diagram of the floors, and sections and facades coloured by use

## Outcome

A developer's stacking diagram is one call: `grid_view kind=stack` (and `grid draw --stack`)
draws every floor as one band at its own level and floor-to-floor height, coloured by the kind
of building it is, by the `zone` fact its rooms (or the floor) carry, or by room use
(`colour kind|zone|use`, kind when left out). Each band is labelled with its floor's name, its
level, its area and its keys (a hotel floor) or units (any other floor), and the lift banks
stand beside the bands, each from the lowest floor it serves to the highest, with how many
lifts it holds. A plan with several buildings draws one stack for each, side by side. The answer
lists every band and bank in words and data, so an agent never draws one as ASCII art again.

`grid_view kind=section` and `kind=facade` take `colour use`, and `grid draw --section` and
`--facade` take `--colour use`: a section fills each room it cuts by its use, a facade tints
each face by the use of the room behind it, each with the uses in a key.

## Design

- `packages/floorplan/src/geometry/stackDiagram.ts` (new, pure): `stackDiagram(plan, colour)`
  works out the columns (one per building the plan lists, and the floors in no building), the
  bands (each floor with something on it, from `floorElevations`: its level to the next level
  up in its column, else its clear height; floors at one level share the band's width), each
  band's area (`planAreaFigures`: gross external, else gross internal, else net), its parts by
  the colour asked (kind: `floorBuilding`; zone: a room's `zone` fact, any capitals, else the
  floor's; use: each counted room's use), its count (keys on a hotel floor, units elsewhere:
  the flats with their lowest room on it, else the floor's stated `homes`, else on a hotel floor
  its bedrooms), and the lift banks (the shafts `floorJoins` joins, grouped by the floors they
  serve). No new number is a tolerance: the shaft join is `floorJoins`' own.
- `packages/viewer/src/picture/stack.ts` (new): `stackPicture` draws it in pixels, the bands'
  heights true to scale, with the key and the totals in the band under it (`writingBand`).
  `useColour.ts` (new) holds the use tints and key entries a section and a facade share, and
  stacks two key bands; `section.ts` and `facade.ts` take `colourBy: 'use'` and nothing else
  changes in them.
- `packages/cli/src/mcp/stackAnswer.ts` (new): `grid_view kind=stack`'s answer, loaded only
  for a stack, as `siteAnswer` is. `readTools.ts` gains `stack` in `kind`, `colour` for stack,
  section and facade, and the lines that route them; `views.ts` is not touched: the stack's
  view is drawn in `draw/stackView.ts`.
- `grid draw --stack` with `--colour kind|zone|use`; `--colour use` with `--section` and
  `--facade` (refused before, now drawn). Their help and refusals are message keys.
- Decisions: the kind colours and zone colours are pale tints of their own in `stack.ts`; past
  ten zones the last colour stands for the others, said in the key. A duplex counts as a unit
  on its lowest floor only. Floors with nothing drawn are left out. The ARE-120 branch's
  grouping is not read: zones are read from the `zone` fact as main has it.

## Done

- `packages/floorplan/src/geometry/__tests__/stackDiagram.test.ts`: bands at their levels and
  heights, parts by kind, zone and use, keys and units, lift banks, buildings side by side.
- `packages/viewer/src/picture/__tests__/stack.test.ts`: the bands, labels, banks and key are
  in the SVG; a section and a facade with `colourBy: 'use'` carry the tints and the key.
- `packages/cli` tests: `grid_view kind=stack` answers with its bands and banks; `colour use`
  on a section and a facade is drawn, other colours refused by name; `grid draw --stack` writes
  an SVG.
- ownWords, tolerances and contract tests; typecheck, lint, build and scoreboard once at the end.
