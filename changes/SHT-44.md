# 2026-12-01: neighbours cut in sections with their footings, and party walls drawn as shared (SHT-44)

## For people

- A section now cuts the neighbouring buildings its line crosses, from their basement (or the
  ground) up to their height, with a stated footing drawn dashed under them, and draws a party
  wall's underpinning as a part of its own and each party wall as shared. A neighbour's basement
  depth and footing depth, and a wall's underpinning, can now be stated. An elevation of a side
  that is all party wall says so (SHT-44).

## For agents

- `grid_change_neighbour` takes `base` (how far the neighbour's building goes below the ground)
  and `footing` (how far below the ground its foundations reach, deeper than its base; a footing
  no deeper is refused); `grid_set_party_wall` takes `underpinning` (how far below its foot each
  wall is carried down; refused with `clear`). The plan holds them as `context[].base`,
  `context[].footing` and a wall's `underpinning`, optional and never defaulted.
- `grid_view kind=section` cuts the neighbours its line crosses and lists, after the rooms and
  dimension chains, "Round the building and under it, as the plan states:" with a line for each
  neighbour cut, its footing (stated, too shallow, or none), each wall's underpinning and the party
  walls cut. Its data gains `section.context`: `neighbours` (`id`, `name`, `from`, `to`, `bottom`,
  `top`, `footing` level or null), `underpinning` (`wall`, `floor`, `top`, `bottom`), `shared`
  (`wall`, `floor`, `x`, `bottom`, `top`) and `notes` (`kind`, `ids`, `words`); left out when there
  are none. A neighbour with no height is listed and not cut.
- `grid_view kind=facade` lists the party walls a side shows in `facade.leftOut` (kind
  `party-wall`) and its text: "Every wall on this side is a party wall (…)" when all of them are,
  else "Some walls on this side are party walls (…)".
- No new code in the record.
