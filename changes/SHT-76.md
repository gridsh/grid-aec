# 2026-12-11: sections drawn as a drafter draws them, hatched by what each part is made of, never in a flat grey (SHT-76)

## For people

- The sections of the construction set and of the client sheet are no longer solid grey (SHT-76).
  Each wall, slab, roof, stair and footing the line cuts is white inside the set's heaviest pen
  and hatched by what it is made of: masonry diagonally, concrete crossed, timber diagonally at
  twice the spacing, read from the material its wall type or build-up names, else from the part.
  At 1:50 and larger a part that names a build-up is drawn in its layers, every one however thin,
  each hatched as the wall, floor and roof types sheet hatches it; at 1:100 and smaller each part
  is one hatched piece. A glazed wall is two thin lines. Nothing in a section on paper is tinted:
  an assumed slab or roof keeps its dashed outline only. See
  [the construction set](docs/construction-set.md#how-the-sections-are-drawn).

## For agents

- The technical look's section pictures (the sheets, and `grid_view` in that look) draw each cut part as a `section-cut-part` (with `data-material`: `masonry`,
  `concrete` or `timber`) over a paper `section-cut`, and a glazed part as a `section-glass-face`
  of two lines; at 1:50 and larger every layer is a `section-layer` with its `data-thickness`.
  The screen looks are unchanged. No new code in the record.
