# 2026-12-13: the types and details sheets of a metric plan state that their figures are in millimetres, and grid ci holds each sheet to the unit it states (FIX-12)

## For people

- On a plan shown in metres, centimetres, shaku or ken, the types sheet and the details sheet say
  once, under their note, `Thicknesses and dimensions in mm` (in Spanish `Espesores y dimensiones
  en mm`). Layers were always written in millimetres; now the sheet says so. A plan in feet and
  inches keeps inches and a plan in millimetres needs no line.
- The types sheet no longer prints a wall type's length in its quantity line on such a plan (`Walls: 4, 46.89 m² of face less openings`; the take-off gives the length), and
  its quantities' areas in the plan's area unit alone (a plan in square feet no longer prints the
  square metres in brackets there).
- `grid ci` no longer fails Grid's own types and details sheets on a metric plan with
  `sheet/unit-mixed`. A sheet that states millimetres is held to millimetres: a figure in metres on
  it still fails. Every other sheet is held to the plan's unit as before. See
  [docs/ci.md](../docs/ci.md#the-sheets) and
  [docs/construction-set.md](../docs/construction-set.md#types-and-details).

## For agents

- No new codes. `sheet/unit-mixed` accepts the unit a types or details sheet states: its `fits`
  part then reads "every length in mm, the unit the sheet states, and every area in m², the plan's
  unit". Only Grid's own line (a text of part `sheet-unit` on the types or details sheet) states a
  unit; a line in the sheet's words file cannot silence the check.
- `pages/unit-mixed` (`grid ci --composed`) reads the pages you composed, which state no unit, and
  is unchanged.
