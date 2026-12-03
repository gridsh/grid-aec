# 2026-12-02: each opening's box, size and levels in the facade answer (SHT-57)

## For people

- An elevation's answer now says where each door and window is on the picture, how big it is, and
  how high its sill and head stand above the ground, so a window in an elevation can be pointed
  at or captioned (SHT-57).

## For agents

- `grid_view kind=facade` fills `boxes` with each opening seen (id, `kind` door, window or opening,
  `box` in pixels from the top-left corner) and gives `facade.openingFigures`: per opening `id`,
  `type`, `wall`, `box`, `width`, `height`, `sill` and `head` above the ground at its middle,
  `bottom` and `top` as levels from the ground floor's floor level, all in metres, and `phase`
  (null when the plan states none). `facade.openings` is still the list of ids. No new code in the
  record.
