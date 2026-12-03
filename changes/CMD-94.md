# 2026-12-01: two-way counts, ratios, dates, headcounts and colour by any fact (CMD-94)

## For people

- "Area per department per floor" and "square metres per seat" are one question: `grid_count`
  splits each group by a second field (`then_by`) and divides each sum by the group's total of
  another (`per`). A sum that meets text, such as a head count of "TBC", names it (CMD-94).
- How many people sit in each room, and on each floor, is the new field `occupants`, counted from
  the occupancy file beside the plan; no name leaves that file (CMD-94).
- A date written as 2026-05-01 is compared as a date: `moved in < 2026-06-01` (CMD-94).
- Two rooms that state the same number are a note of `grid check`, worth a look (CMD-94).
- `grid draw --colour department` colours the plan by any field or fact, as `grid_view` does, and
  `grid_view colour=finish` tints rooms by their floor finish, as `grid draw` does. A field of
  numbers is coloured on a ramp from light to dark, its key in value order (CMD-94).

## For agents

- `grid_count` takes `then_by` (only with `by`) and `per` (only with `sum`, a field of numbers).
  Each group gains `split` (its cells, each `value`, `count`, `sums`, `missing`, `ids`) with
  `then_by`, and `ratios` (by summed field, the sum over the group's total of `per`, null where
  that is 0) with `per`, as does `total`. New `thenBy`, `per` and `notNumbers` (by summed field,
  the text values not added, each `{ value, count }`); the text says them.
- New field `occupants` on rooms and floors for `grid_fields`, `grid_find` and `grid_count`: the
  people the occupancy file seats there, a count; not stated with no occupancy file or one Grid
  cannot read. A fact called `occupants` is asked for as `properties.occupants`.
- A condition's `<`, `<=`, `>`, `>=` and `=` compare two ISO dates (`YYYY-MM-DD`, optionally with
  a time) as dates; a value that is no date does not meet an ordering test with a date.
- `grid_view colour` and `grid draw --colour` share one colouring: a field whose every value on the
  floor is a number is on a seven-step ramp, keyed lowest first, in bands of equal width past seven
  values (`"10 to 20"`). `grid_view colour=finish` is the floor finish tint, no longer refused.
  `grid draw --colour <field>` refuses a name the plan has no field or fact for, with the nearest.
- New code `room/number-twice`, worth a look, on each room after the first that states a number.

## Codes

| `room/number-twice` | {label} states a room number another room states | a number of its own on each room |
