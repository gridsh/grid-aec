# 2026-12-01: ceilings and bulkheads drawn in a section (SHT-54)

## For people

- A room that states a ceiling now shows it in its section, as the IFC writes it: the ceiling at its
  height, stepping down to each bulkhead and back up, with the space above it up to the top of the
  storey tinted and dashed. A bulkhead standing beyond the cut is seen as its face, between its
  height and the ceiling's. A kitchen with a 2.6 m ceiling and a 2.2 m bulkhead no longer loses
  both in its section (SHT-54).

## For agents

- `grid_view kind=section` and the sections of `grid_sheet` draw each room's stated ceiling. The answer
  adds a line, `Ceilings cut`, and `section.ceilings` in its data: for each room, `room`, `floor`,
  `name` and `levels` (the underside of the flat part, `zone: null`, and of each lowered zone, in
  metres from the ground floor's floor level, lowest first). Left out when no room the line
  crosses states a ceiling. A new tolerance, `ceilingBoard` (0.02 m), is how thick a ceiling is
  drawn, in a section and in the IFC. No new code in the record. No plan field.
