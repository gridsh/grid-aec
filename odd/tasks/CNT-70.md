# CNT-70: light fixtures, hung in every room in one call and exported as lights

## Outcome

An agent making a house for a walk-through in an engine puts lights in it as items of the plan and
gets a model that is lit when it is opened:

- Grid holds three light kinds of its own: `ceiling-light` (a fitting on the ceiling),
  `pendant` (a shade hung on a cord) and `wall-light` (a fitting on a wall). The plain words
  `light`, `lamp`, `downlight`, `sconce`, `chandelier` and the like are read as one of them, so a
  lamp is no longer refused as an unknown kind.
- A light is an item of the group `point`, as an extinguisher is: it takes no floor and the checks
  on where an item stands do not apply to it, so a wall light on a wall is said nothing of. Its
  mounting height is the item's `elevation`, metres from its room's floor to its underside, and
  it is still checked against its room's height (`item/too-tall`).
- `grid_add_item name=ceiling-light every_room=true` hangs one light in every room (or the rooms
  listed in `rooms`, or the rooms of one `floor`), in one call: a ceiling light or a pendant at the
  room's middle (the point farthest from its walls), hung from the room's ceiling; a wall light
  against the side `against` names, at its library height. Outdoor spaces and rooms that hold a
  light of that kind already are left out and said. A single ceiling light or pendant added with no
  elevation hangs from its room's ceiling, never stands on the floor.
- Each is drawn in plan with its own symbol (dashed when hung above the cut, as a wall unit is) and
  keyed, raised in 3D as its own solid, counted by kind (`grid_describe`, `grid_count`,
  `grid_schedule of=items`), written to IFC as an `IfcFlowTerminal` typed by an
  `IfcLightFixtureType`, and written to a GLB as a punctual light (`KHR_lights_punctual`): the
  light item's node carries a point light at its middle, so an engine shows the room lit.

## Design

- `packages/floorplan/src/types/floorplan.ts`: `LIGHT_KINDS`, added to `ITEM_KINDS` after the
  points, and their plain words in `ITEM_KIND_WORDS`. They widen C6 and C30, which already define
  kinds and an item's elevation: no new convention number.
- `packages/floorplan/src/geometry/lightKinds.ts` (new): the light kinds' entries of the kinds
  registry (group `point`, symbols, solids, IFC type), whether a kind hangs from the ceiling
  (`hangsFromCeiling`), and `itemLight`, the light an item gives: where it shines from, above its
  floor, and its output in lumens (Grid's own plain figure for each kind, not a product's). Kept
  out of `itemKinds.ts` and `items.ts` but for the registry's list, the IFC type union and one
  export of the room height, so the other item work changes those files alone.
- `packages/floorplan/src/geometry/scene3d.ts`: a scene item carries its light (`light`), lifted as
  its blocks are.
- `packages/floorplan/src/geometry/export/gltf.ts`: a light item's node is set at its light's
  point (the existing pivot) and carries a point light; the document lists the lights in
  `KHR_lights_punctual`, the sun after them when there is one.
- `packages/floorplan/src/geometry/export/ifc.ts`: no change but its comment; the kind's `ifc`
  states `IFCLIGHTFIXTURETYPE` and `POINTSOURCE`.
- `packages/floorplan/src/library/builtIn.ts`: one entry per light kind, Grid's own sizes; the wall
  light's at a height on the wall.
- `packages/floorplan/src/messages/en.ts`, `es.ts`: each kind's words, its key entry and its
  about, and the unknown-kind sentence names the lights.
- `packages/viewer/src/picture/writing.ts`: the key names the lights by their own words.
- `packages/cli/src/edit/lights.ts` (new): `addLights` (every room, or the rooms named) and
  `ceilingElevation` (one light hung from its room's ceiling). `mcp/itemTools.ts`: `every_room`
  and `rooms` on `grid_add_item`, and the light kinds in its description; no new tool.
- Decisions: no new tool (the brief prefers the item tools); a light is a point, not a fixture,
  so a wall light is not said to run into its wall; the ceiling's height is read when the light is
  placed, so a later change of the room's height does not move it (rooms text writes its `above`).
  A light's output is a figure of Grid's own per kind, not read from the plan.

## Done

- `packages/floorplan/src/geometry/__tests__/lights.test.ts`: the kinds' group, symbols, solids,
  words, library entries and plain words; a light in no one's way; the IFC flow terminal and its
  type; the GLB's lights on the light items' nodes, with the sun after them.
- `packages/cli/src/edit/__tests__/lights.test.ts`: one in every room, hung from each room's
  ceiling at its middle; outdoor spaces and lit rooms left out; a wall light against a side; a
  single ceiling light hung, not on the floor; refusals.
- The point test widened to the lights' group; ownWords counts; `npm run typecheck`, `lint`,
  `build`, the touched folders' tests and the scoreboard.
