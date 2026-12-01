# SHT-34: a set of sections in one call, each with its own letter and title, marked on the plans

## Outcome

An agent drawing a building's sections for a person can ask for the whole set at once, and the
drawings and the plans say the same thing:

- `grid_view kind=section` takes `cuts`, a list of cut lines, each with its own letter (`label`,
  A, B, C… in order when left out) and an optional `title` ("Through the stair"). It answers with
  one picture per section, in order, each named "Section B–B: Through the stair", and the words and
  data of every section, each under its letter.
- `grid_view kind=plan marks=[section]` takes the same `cuts` and marks every line on the plan with
  its own letter, instead of one line always named A.
- A single `cut` still draws and marks Section A–A, as before.
- `grid draw` takes `--section` more than once, each `[<letter>[ <title>]=]x1,y1:x2,y2`: with
  `--marks section` every line is marked on the plan with its letter; without, one section is
  drawn under its own letter and title. Several sections without `--marks section` are refused by
  name, because `grid draw` writes one picture: grid_view's `cuts` draws them all.

Two letters the same, a letter that is not one to three letters or digits, a title that is not
one plain line, or more sections than `SECTION_SET_MAX` are refused by name.

## Design

- `packages/cli/src/command/sectionSet.ts` (new, light like `section.ts`): a set of named cuts
  (`SectionCut`: a `NamedSectionLine` with an optional title), read from the tool's `cuts` list
  and from `--section` given several times; letters assigned in order, skipping the ones given.
- `packages/cli/src/command/options.ts`: an option may be marked `repeats`; its values are kept in
  order in `ParsedArgs.lists`. Every other option is refused when repeated, as before.
- `packages/cli/src/mcp/sectionSetAnswer.ts` (new): the set's answer, made of `sectionAnswer`'s
  for each cut, its pictures in order (`image`, then `images`) and `data.sections`, one per cut.
- `sectionAnswer`, `sectionView`, `drawSection` and the viewer's `sectionPicture` take the letter
  and title through; the title is drawn in the band under the section (`sectionTitle`), in the
  drawing's language (`drawing.section.named`).
- `readTools.ts` (`grid_view`): the `cuts` argument and a few lines that hand it to the set's
  answer or to the plan's marks (`DrawingMarksAsked.sections`, SHT-23's, which the viewer draws
  already). `draw.ts`: `--section` repeated, read through `sectionSet.ts`.

Decision: a saved set of sections that the plan keeps is not built. The plan file has no place
for it (saved views, C11, are cameras), and keeping one would be a new convention in
`types/floorplan.ts`, which this change may not take. Until a person gives it one, an agent keeps
the set by passing the same `cuts` again; the sheet keeps choosing its own A and B.

## Done

- `command/__tests__/sectionSet.test.ts`: letters in order and skipping given ones, titles,
  repeated and bad letters, too many cuts, the `--section` text with and without a letter.
- `command/__tests__/options.test.ts`: a repeatable option keeps every value in order; others are
  still refused when repeated.
- `mcp/__tests__/sectionSet.test.ts`: `grid_view kind=section cuts=[…]` answers one picture per
  cut with its letter and title in the words and data; `kind=plan marks=[section] cuts=[…]` marks
  each letter; `cut` and `cuts` together are refused.
- `command/__tests__/drawSections.test.ts`: `grid draw --section … --section … --marks section`
  marks both letters; one named `--section` is titled by its letter; two without marks refused.
- The viewer's test: a section's title is drawn with its letter and title.
- `npm run typecheck`, `npm run lint`, the tests of the folders changed, ownWords, tolerances and
  the contract test, `npm run build` and `npm run scoreboard` (no count worse).
