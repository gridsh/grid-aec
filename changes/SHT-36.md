# 2026-12-01: a clear height to the structure, stated and dimensioned in section (SHT-36)

## For people

- A floor or a room can state its clear height, `clearHeight`: the height free to use up to the
  underside of the structure over it, such as 12 m clear under a warehouse's 13.5 m eaves. The
  section dimensions it beside the eaves (or the underside over the storey when the floor states
  no roof), with the depth the structure takes between; `grid describe` says it, and the sheet's
  cover gives it in place of the tallest room's height (SHT-36).

## For agents

- `clearHeight` (metres, optional) on a floor and on a room; a room's own is read before its
  floor's and is measured from its own floor. Set it with `grid_set`. A section's detail chain
  gains the points `clear` (the room's id) and `eaves` or `underside` (the floor's id) where one is
  stated, and `grid_view`'s section answer lists them with the other points. `grid describe`
  gives a person "Clear height to the underside of the structure: …" and an agent a line
  `CLEAR <floor or room> <m> under eaves|underside <m> depth <m or ->`. The sheet's cover figure
  is "clear height to the structure". Rooms text does not write it yet. No new code in the record.
