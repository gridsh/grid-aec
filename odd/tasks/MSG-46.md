# MSG-46: describe every plan-schema property

## Outcome

Every property in the plan's JSON Schema (`plan.schema.json`, `grid://schema/plan`) carries a
`description` in Grid's own words, so an agent that reads the schema no longer guesses what a
figure measures. A parking bay's `at` is its middle, its `length` runs along the plan's y until
`turn` turns it counter-clockwise; a ramp's `run` is its middle line from its edge on `from` to its
edge on `to`. This holds for the file's top, every part, and the properties inside a property
(`Item.clearSides.back`, `View.lens.sensor.width`).

## Design

- `packages/floorplan/src/types/planDescriptions.ts` (new, its own module): one table,
  `PROPERTY_DESCRIPTIONS`, keyed by the part's name in the schema's `definitions` and the property
  (`Bay.turn`), `(root).walls` for the file's top, and a dotted path inside a property. The words
  come from the doc comments beside each schema in `types/floorplan.ts` and from `docs/plan-file.md`
  and `docs/conventions.md`, so the schema and the page say the same.
- `planSchema.ts` gets one small hook, `described`, that walks the schema it has written and puts
  each entry beside its property. A property that is a reference keeps its description beside the
  reference. A property with no entry gets none, and the test names it.
- Not in the zod schemas: adding `.describe()` there would touch about a hundred shared lines that
  other branches are changing. The table is one new file.
- The words are English sentences for the agent that reads the schema, so the file is listed in
  `ownWords.test.ts` under `agent` with its count.

## Done

- `types/__tests__/planDescriptions.test.ts`: every property has a description, no entry is for a
  property that does not exist, a bay's and a ramp's words say what `at`, `length`, `turn` and
  `run` mean, and the schema is the same every time.
- `planSchema.test.ts` still validates the lab's plans against the schema.
- `ownWords`, tolerances and contract tests, typecheck, lint, build and the scoreboard.
