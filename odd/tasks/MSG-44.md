# MSG-44: Grid's default sizes, words and currency follow the plan's place

## Outcome

A plan in feet, or a plan that says it will be built in the United States, gets the sizes and
words a person there expects whenever Grid fills in something the person left out:

- A door left without a size is 3 ft wide and 6 ft 8 in high; a window 4 ft by 4 ft on a 3 ft
  sill; an inside wall 4 1/2 in thick and an outside wall 6 1/2 in thick. Today it is Grid's
  metric 0.9 × 2.1 m door (shown as 6 ft 11 in) and a 0.1 m inside wall (shown as 4 in).
- The floor at ground level, when the plan names none, is the "First floor"; the skirting is
  "baseboard" in the take-off and the estimate.
- The estimate's rate card offers the place's currency (USD) instead of an example in euros.

Any other place keeps Grid's metric sizes, and a plan in another language keeps its own word for
the ground floor (`groundFloorName`). A place with a known currency (Germany: EUR, Mexico: MXN)
offers that currency in the rate card. Every size here is a plain convention, labelled as Grid's
own: never a code figure, never a rule. A loaded (frozen) plan is never changed in place, and a
plan that states its sizes keeps them.

## Design

- `packages/floorplan/src/messages/place.ts` (new): the plan's place, read from what the plan
  states: `site.country` first; with no country, a display in feet (`ft-in` or `ft2`) is read as
  the United States. `placeOf(plan)` gives the conventions: `sizes` (door, inside door, window,
  walls), `words` (the ground floor's name, the skirting's word), `currency` (a small table of
  country to currency code, facts written as data), and `why` (what the place was read from).
  Two sets of sizes: Grid's metric ones (the rooms text's own) and the American ones, in exact
  inches. Pure, no file.
- Small hooks in shared files, each reading `placeOf`:
  - `geometry/floors.ts` `groundFloor`: an English plan placed in the United States names its
    unlisted floor "First floor".
  - `cli/src/command/write.ts`: rooms text with no `walls`, `doors` or `windows` line, written for
    an American place, has those lines put before its first line (`cli/src/command/placeLines.ts`,
    new), so the compiler (which this change does not touch) writes the American sizes and the
    read-back states them. The text is compiled as written first; problems, warnings and guesses
    keep the person's own line numbers. The answer says which sizes were taken and why.
  - `cli/src/edit/addOpening.ts`, `addRoom.ts`, `split.ts`: a door or window added with no size
    takes the place's.
  - `cli/src/quantities/estimate.ts` and the take-off's text in `mcp/readTools.ts`: the skirting's
    word; the estimate's rate card and its hint: the place's currency, or no example code when the
    place has none.
- A first layout from a brief (`brief/wings.ts`) keeps its metric sizes and floor names: it has
  no plan to read a place from, and a brief's layout is a starting point to be written again.
- Decisions: the United States is the one place with its own sizes today, and feet with no
  country count as the United States (feet are rarely a plan's unit anywhere else). Canada and
  the United Kingdom, which also read feet, keep metric sizes when they state the country. The
  sizes are written in the place's units, so `walls outside 6.5in inside 4.5in` reads as typed.

## Done

- `packages/floorplan/src/messages/__tests__/place.test.ts`: the place from the country, from
  feet with no country, metric otherwise; the American sizes in exact inches; the currency table;
  `groundFloor` naming "First floor" for an American English plan and "Ground floor" otherwise.
- `packages/cli/src/command/__tests__/placeLines.test.ts`: rooms text in feet written with 6 ft
  8 in doors, 4 1/2 in inside walls, problems on the person's line numbers, and a text with its
  own `walls` line untouched; a metric text unchanged.
- Edit tests: a door added to an American plan with no size is 3 ft × 6 ft 8 in.
- Estimate: the rate card's currency is USD for an American plan and the skirting is a
  baseboard; EUR for a German one; empty with no place.
- Typecheck, lint, build, the touched folders' tests, ownWords, tolerances and contract tests,
  and the scoreboard no worse.
