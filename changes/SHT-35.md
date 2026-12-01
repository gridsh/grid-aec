# 2026-12-01: wall materials drawn on elevations, with a key (SHT-35)

## For people

- An elevation draws each wall in the material its wall type names, as the plan already hatches
  it: brick as courses with staggered joints, blockwork and stone as larger coursed blocks, render
  as a stipple, cladding as close level boards, concrete as panel joints, and any other material
  with the plan's hatch. On the screen each also takes a light tone. A key under the elevation
  names each material drawn, so a brick house is no longer drawn with blank white walls (SHT-35).

## For agents

- `grid_view kind=facade`, `grid draw --facade` and the sheet's elevations draw
  each wall face of a material with its pattern (`data-part="facade-material"`, with
  `data-material` and `data-family`: `brick`, `block`, `stone`, `render`, `cladding`, `concrete`
  or `other`) and add a key band under the picture. A facade's `leftOut` no longer lists the
  walls it draws in their material: its `material` entry names only doors', windows' and glass
  walls' materials, and its sentence ends "the elevation draws no material for them". No new
  code in the record.
