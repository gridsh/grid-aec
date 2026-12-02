# 2026-12-02: every plan-file property is described (MSG-46)

## For people

- The plan file's JSON Schema now says what every property means, including what `at`, `length`
  and `turn` of a parking bay and the `run` of a ramp measure, so a program or an agent that reads
  it does not have to guess (MSG-46).

## For agents

- `grid://schema/plan` and `plan.schema.json`: every property now has a `description`, from one
  table (`types/planDescriptions.ts`) written from the same doc comments as the plan-file page.
  A property that is a reference carries its description beside the `$ref`. What validates does
  not change.
- No new code in the record.
