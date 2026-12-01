# 2026-12-01: glazed walls drawn as curtain walls in elevation (SHT-30)

## For people

- A wall of a glazed type is now drawn on an elevation as glass, divided by mullions and transoms,
  not as a blank solid wall like brick. A wall type may state `mullionSpacing` and `transomSpacing`
  (metres); one that states none is drawn with members 1.5 m apart (SHT-30).

## For agents

- `grid_change_type` takes `mullionSpacing` and `transomSpacing` for a wall type. A facade's wall face of a
  glazed type carries `curtain` (its two spacings), and the elevation draws `facade-mullion` and
  `facade-transom` lines over a glass-toned face. No new code in the record.
