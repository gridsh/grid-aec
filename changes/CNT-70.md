# 2026-12-01: light fixtures, a light in every room in one call, and lights in the GLB and IFC (CNT-70)

## For people

- Lights: a ceiling light, a pendant and a wall light, each drawn with a symbol of its own, keyed, raised in 3D and counted. A lamp, a light, a downlight, a chandelier or a sconce is read as one of them instead of being refused (CNT-70).
- `grid_add_item name=ceiling-light every_room=true` puts a light in every room in one call: a ceiling light or a pendant at each room's middle, hung from its ceiling; a wall light against the side you name. Outdoor spaces and rooms that have that light already are left out.
- A GLB export now carries each light as a light the engine shows (`KHR_lights_punctual`), so a house opened in a game engine or a renderer is lit; the IFC writes each as a light fixture.

## For agents

- The plan file: `LIGHT_KINDS` (`ceiling-light`, `pendant-light`, `wall-light`) are item kinds of the group `point`, each with a built-in library entry of its own name; `light`, `lamp`, `downlight`, `spotlight` are read as `ceiling-light`, `chandelier`, `pendant light` as `pendant-light`, `sconce`, `wall lamp` as `wall-light`. A light's mounting height is its `elevation` (C6 and C30 widened, no new convention number). `item/unknown-kind` names the lights.
- `grid_add_item` takes `every_room` (one light in every room, or every room of `floor`) and `rooms` (the rooms named), and `room` alone for a ceiling light or a pendant: each at the room's middle, its `elevation` the room's height less its own; a wall light needs `against`. It answers with `placed` (the ids) and `notPlaced` (each room left out and why). A ceiling light or pendant given no `elevation` at a point is hung from its room's ceiling.
- `grid_export format=glb`: each light item's node `item_<id>` stands at its light's point and carries a point light of `KHR_lights_punctual`, listed in the document's lights in item order with `extras.gridLumens`; a `sun` comes after them. The IFC writes a light as an `IfcFlowTerminal` typed by an `IfcLightFixtureType` (`POINTSOURCE`).
- `grid_describe` counts lights among the points. No new code in the record.
