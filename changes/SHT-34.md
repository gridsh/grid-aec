# 2026-12-01: a set of sections in one call, each with its own letter and title, marked on the plans (SHT-34)

## For people

- A building's sections can be drawn as a set: each with its own letter and title, such as "Section B–B: Through the stair", and every line marked on the plan with its letter. `grid draw` takes `--section` more than once, each as `[<letter>[ <title>]=]x1,y1:x2,y2`; with `--marks section` it marks them all on the plan (SHT-34).

## For agents

- `grid_view` takes `cuts`, a list of up to 12 sections, each `{from, to}` with its own `toward`, `label` (its letter: the next free one of A, B, C… when left out) and `title`. With `kind=section` it answers one picture per section in order (`image`, then `images`), each titled by its letter and title, the words of each, and `sections`, each section's data as `section` gives it; `section` now also carries `label` and `title`. With `kind=plan marks=[section]` it marks every line with its own letter. `cuts` is refused beside `cut` or `toward`, with two sections of one letter, and with `out` or `format=svg` for more than one section. A single `cut` is Section A–A as before. A set is not kept in the plan: pass the same `cuts` again. No new code in the record.
