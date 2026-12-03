# 2026-12-01: elevations toned by depth, with cast shadows (SHT-50)

## For people

- Elevations show depth: a face set back from the front is drawn in greyer lines with a wash,
  more so the further back it stands, and an elevation at a paper scale (the sheet's elevations
  page) carries shadows under the eaves, below parapets, in door and window reveals and across a
  wall set back behind a nearer part, so an extension no longer reads as one flat wall with the
  house behind it (SHT-50).

## For agents

- `grid_view kind=facade` pictures tone each face by its depth; with `paperScale`, and on the
  sheet's elevations page, they also draw shadows (`facade-shadow` paths, by kind `eaves`,
  `parapet`, `setback` or `reveal`). The core gives them as `facadeShadows(facade)` and
  `facadeTone(depth)`; a new limit, `facadeToneDepth`, sets the depth of full tone. No new code in
  the record.
