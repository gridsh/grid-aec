# 3D files: GLB and OBJ

Read this before you open a GLB or OBJ from Grid in a game engine, a renderer, a headset or a
3D program, or write code that reads one: which way is up, the units, what each node and object
is called, the materials, the normals and UVs, and how to make the file lighter.

`grid_export` with `format` glb or obj writes them (`exportPlan` in code; [the tool server](tool-server.md)). Both hold
what the 3D view draws, from the same triangles. A USDZ, for a phone's AR view, is the GLB's model written as USD ([USDZ](#usdz-for-a-phones-ar-view-vew-126)).

## Axes and units

Both files are in metres, 1 unit to 1 m. Neither is scaled.

| | OBJ | GLB |
|---|---|---|
| Up | +Z | +Y (glTF is always Y up) |
| The plan's x | +X | +X |
| The plan's y | +Y | -Z |
| A point (x, y) at height h | `v x y h` | `(x, h, -y)` |

The GLB's frame is the OBJ's turned, not mirrored: faces keep facing out and nothing needs
re-winding. An importer that wants Y up from the OBJ turns it, as for any Z-up file (Blender's
OBJ importer does it with its Up axis set to Z).

Heights are above the ground floor's floor level. A building of several floors has each floor at
its elevation ([every floor in one 3D file](commands.md#every-floor-in-one-3d-file-vew-64)). A
plan at survey coordinates is moved near zero in the GLB and moved back by one node (`origin`, or
the root), because a 32-bit point holds only about seven digits; `asset.extras.gridOrigin` says by
how much. The OBJ writes its numbers as they are.

## Plan coordinates in each 3D format

Read this before you place something of your own in a Grid file, or write a hand-off that says
where a fixture or a door goes. The plan's x and y are metres on the ground, y up the drawing
(north, [C4 in the plan file](plan-file.md)); an angle is in degrees, counter-clockwise seen from
above, 0 along +X.

| | Plan | OBJ | GLB | DXF | IFC |
|---|---|---|---|---|---|
| East | +x | +X | +X | +X | +X |
| North | +y | +Y | -Z | +Y | +Y |
| Up | height h | +Z | +Y | +Z | +Z |
| A point (x, y) at height h | | `v x y h` | `(x, h, -y)` | `x, y, h` | `(x, y, h)` |
| Unit | metres | metres | metres | the plan's display unit, or the one `dxf-layers.json` names ([an office's own layers](commands.md#an-offices-own-layers-and-pens-dxf-layersjson)) | the plan's display unit ([IFC4 and units](commands.md#ifc4-the-plans-units-and-layers-vew-121)) |

A turn that is counter-clockwise on the plan stays counter-clockwise seen from above in every
format. Work a position out by the point rule in the table, not by the sign of an angle in the
GLB, whose Y is up.

### An item: `at`, `size` and `turn`

- `at` is the middle of the item's footprint on the plan, not a corner and not the middle of its
  back.
- `size` is `[width, depth]`: the width runs along the item's back (left to right seen from its
  front) and the depth from its back to its front.
- `turn` is how far the item is turned about `at`, counter-clockwise. At turn 0 its width runs
  along +x and its front faces +y (north); at 90 its width runs along +y and its front faces -x.
  Its back is always on the side the front is not.
- `elevation`, when the plan states it, is the height of its underside above its room's floor;
  without it the item stands on the floor.

A GLB holds each item's place, size and turn (MOD-4), so a program can swap an item's blocks for a model of its own. The node `item_<id>` stands at the middle of the item's footprint, at its underside: its translation is `at`, with the height of its underside above the storey's z = 0, which is its room's floor under it and its elevation. Its rotation is the item's `turn` about up (counter-clockwise seen from above, as the plan turns it) and half a circle more, so that the item's front faces +z as a glTF model's does; it is never scaled. Its mesh is in the item's own frame: the middle of its footprint at x = 0 and z = 0, its underside at y = 0, its width along x and its depth along z, its front toward +z. The plan's own turn, without the half circle, is in the node's `gridTurn`.

A hollow set into the floor (a pool, a tank, a pit) is drawn at its floor and below it whatever `elevation` it states, so its node stands at its room's floor and its `gridAboveFloor` is 0. Items of one shape (the same kind, size, height and the rest the plan states of its shape) share one mesh, whatever their places and turns, and an item hung up high shares with the same item on the floor. Items of one shape whose solids differ in their own frames do not share: a counter's stools stand on the plan's axes, so counters with stools turned differently each have a mesh of their own. Grid has no mirror on an item, so a mirrored flat's items stand where the plan puts them, as their own `at` and `turn`, and no node is mirrored.

The node's extras say the same (see the table below): `gridAt`, `gridSize`, `gridTurn`, `gridAboveFloor`, `gridItemKind` and, when the plan names one, `gridEntry`. An OBJ has no nodes, so a comment line before each `item_<id>` object says it:
`# grid-item "<id>" kind="<kind>" at=<x>,<y> size=<width>,<depth>,<height> turn=<degrees> above-floor=<metres>`,
with `entry="<name>"` at the end when the plan names a library entry. The OBJ's points are where the item stands, as before. A DXF draws the item's symbol as a block inserted at `at`, turned by
`turn`; an IFC places it at `at`, turned the same.

### A door: `hinge` and `swing`

A door's `offset` is the distance from the wall's start to the nearer edge of the opening, along
the wall from `start` to `end`. Both words are given in the wall's terms, not a room's:

- `hinge` is `start` or `end`: the jamb the leaf hangs from, the one nearer the wall's start or
  its end.
- `swing` is `left` or `right`: the face the leaf opens toward. `left` is the face 90 degrees
  counter-clockwise from the wall's start to its end, which on the plan is the side you see to
  your left walking from `start` to `end`. A door that does not say is not decided and draws no
  swing on the plan; a GLB opens such a leaf toward `left`.

In a GLB each swinging leaf is a node whose origin is its hinge, on the leaf's centre line at its
foot, in the world, so its translation is the hinge `(x, h, -y)`. The leaf is shut along the wall.
`gridOpens` is +1 or -1: the sign of the turn about the node's Y axis that opens the leaf toward
its swing, so rotate by `gridOpens` times a positive angle. `hinge: start` with `swing: left` gives
+1, and so does `end` with `right`; `start` with `right` and `end` with `left` give -1. With
`--doors open` the leaf is already turned open by `doorOpenAngle` ([the tolerances](tolerances.md)).
The leaf's free end then lies on the swing's face of the wall, in the room the door opens into.

An IFC states the same handing in the door's operation type. A sliding, pocket, folding or rolling door has no hinge to turn on: its `hinge` names
the end it opens toward and its `swing` the face it runs on, and a GLB writes its leaf shut where
it is.

## Railings and glass walls

A railing wall is drawn as its guard, never as a solid wall, and so is every guard Grid places
itself along a drop: a void's edge, an open edge of a balcony, a stair's opening. A guard is what
the wall's `guard` says (MOD-3):

- `rail` (the default): posts `guardPostSize` square, no more than `guardPostSpan` apart, one at each
  end, and a top rail `facadeHandrailDepth` square, with uprights `guardUprightSize` square between
  them leaving no gap wider than `guardUprightGap`.
- `glass`: panels `guardGlassThickness` thick, none wider than `facadeBalustradePanel`, with
  `guardGlassGap` between them, on a shoe `facadeBalustradeBase` high and a top rail.
- `solid`: the upstand as the wall states it, thickness and height.

A guard up a stair rakes with the treads it stands on: its rail rises and its posts stay upright.
A gate in a railing leaves a gap: each stretch beside it has posts of its own at its ends. A curve
is one guard for each straight piece. A railing shorter than one bay has a post at each end and
uprights between. Each guard's part carries `gridGuard` (its kind), `gridSource` and `gridStated`.

A glass wall is drawn as its panes, and its mullions and transoms. Each pane lies on the wall's
centre line as a single sheet in the scene, and in a GLB, OBJ and USDZ as a closed two-faced pane
as thick as `glassThickness` and no thicker, whatever the wall's thickness; the wall is seen
through and shows no thickness. Mullions and transoms are `mullionWidth` by `mullionDepth` unless the wall
type states them (`mullionWidth`, `mullionDepth` in [the plan file](plan-file.md)); a wall that
runs through floors has a transom at the middle of each slab it passes. A window in a glass wall
keeps its own frame and sashes; a door keeps its frame and leaf, and leaves a hole in the panes.
A glass wall's panes are one part, `pane_<wall id>`, however many they are: a tower's repeated bay
is not written once; the scene's `glassWalls` lists each bay of one size once for a program that reads
the scene, not the file.

## Decks, kitchen runs, rooflights, beams and porch posts (MOD-5)

The plan's own parts are drawn as themselves, from convex solids the scene holds (`Scene3D.fittings`),
in the 3D view, the preview page and the stills, and in a GLB asked for them. An item that is drawn
so is marked `detailed` in the scene and keeps its blocks for everything that reads blocks (the
drawings, the colliders).

- A deck: boards `deckBoard` wide across its depth with `deckBoardGap` between them, the last one
  ripped to end flush with the deck's front, joists at the
  centres its layout gives (the two at the ends drawn whole, flush with the deck's sides), posts
  under its frame and the treads of its steps.
- A kitchen run: a carcass for each unit with 3 mm between neighbours, none at the run's ends, on a
  plinth that stands back from the fronts; a worktop at the thickness the run states, with the
  overhang it states (none when it states none, as the cut list has it), in pieces of the stock length it states, butt-jointed where two legs meet (the earlier leg's piece runs through, the later one butts into it, and the stock cuts fall where the cut list puts them) and cut for each
  sink and hob (the size the unit states, else the unit's width and depth less a margin); and a
  cornice along the line of the wall units' fronts, hung from the room's ceiling. A curved run has
  its carcasses, plinth and worktop in facets along its curve, with no mitre and no cut.
- A rooflight: a kerb round the hole, a frame on the kerb, the glass in the frame, and the reveal's
  lining down through the roof, on the roof's slope. Its portal is the glass's outline.
- A downstand beam (a structural grid's beam): a box along each of its pieces, from its underside to
  the underside of the slab or roof it hangs from. A beam shows where it hangs over a room and stops
  at the face of a wall, so one laid on an outside wall's line is not drawn through the wall.
- A roofed outdoor space stands on posts, with its own edges as dividing lines, in every 3D scene
  (`SceneOptions.porch`); the scene the drawings read has none.

A pitched roof that states no overhang reaches the facade's default projection (`facadeRoofProjection`)
past the walls in the 3D model, as the elevations draw it; a stated overhang wins. The roof's area in
the measures is unchanged.

A size the plan does not state is Grid's own, and the fitting says so: `fallbacks` lists each by
name with the size in metres, once. In a GLB with `detail` each part's node carries `gridFitting`,
`gridLod` (the element of the level-of-development scheme the part stands for), `gridFallbacks` and,
for a rooflight, `gridPortal`; each material of a fitting is a node of its own, named for the part
and the item or rooflight it is drawn for. A GLB without `detail` writes the items' blocks as it did.

## A window that follows the roof (MOD-5)

A window whose top follows the roof (`toRoof`) in a straight wall is drawn from its exact glazing in
the 3D view and the files: its glass is the shape of its hole drawn in by the frame's face, and its
frame is a mitred piece along each edge of that shape, so the glass and the frame together fill the
hole with no gap, on a gable of any pitch. Where the apex is so sharp that a mitre would run a long
way in, the glass is cut short square to the bisector and the tip is capped in frame. A shape that is
not convex is cut into convex pieces of glass. The drawings keep the strips the scene's `parts` give;
the exact solids are `SceneOpening.shaped`.

## Faces from the plan's build-ups (MOD-5)

A plan's build-ups say what each face is made of, and a GLB written with them (`BuildingGlbOptions.layerMaterials`
and a `builds` for each storey, from `surfaceMaterials` and `storeyBuilds`) draws it so:

- A wall's outside is its build-up's first layer (a wall's layers run from its outside face in). Its
  inside is the finish of the room it faces, else the last layer. The sides come from the rooms on
  the wall's left and right and its exposure: a wall with no room on either side, or standing apart,
  shows its outside on both.
- A roof's top is the first layer of its floor's roof build-up; a room's floor is the first layer of
  its floor's slab build-up, unless the room states a floor finish. A porch, a terrace or a balcony is
  the outside: a wall with one against it keeps its outside face, and the space takes no slab covering.
- A window's reveal is split at the cladding: the outside layer's thickness from the outside face in
  the outside material, the rest in the inside's, and a board (`joinery`) covers the sill's inside.
- A layer's material is `layer_<words>`, its colour read from its words as a finish's is. A wall
  that names no build-up keeps its type's material, and a plan with none changes nothing.

The material of a face that is not its part's is `Mesh.faceMaterials`, and the GLB writes one
primitive for each material a mesh's faces take.

## Nodes and objects

Every part is one node (GLB) or one `o` object (OBJ), named `<kind>_<id>` from the plan's id, with
anything but letters, digits, `_`, `.` and `-` turned into `_`, and `_2`, `_3` added when two ids
would give one name.

| Name | What it is |
|---|---|
| `wall_<wall id>` | A wall, a closed solid, its doors and windows cut out; a curved wall is its straight pieces. A railing wall and a glass wall have none: see `guard_<id>` and `pane_<wall id>` |
| `guard_<id>` | A guard's posts, top rail, uprights and shoe, in the `railing` material (MOD-3). `<id>` is the railing wall's id, or the open edge's; a curved railing is one part for each straight piece |
| `guardglass_<id>` | A glass balustrade's panels, in the glass material (MOD-3) |
| `guardsolid_<id>` | A solid guard's upstand: a stated railing's in its wall type's material, as the wall was, a guard Grid places in `wall` (MOD-3) |
| `mullion_<wall id>`, `transom_<wall id>` | A glass wall's mullions and transoms, in the frame's material (MOD-3) |
| `pane_<wall id>` | A glass wall's panes, in the wall type's glass, each a closed pane as thick as `glassThickness` and no thicker, on the wall's centre line (MOD-3) |
| `floor_<room id>` | A room's floor, a surface facing up |
| `lining_<room id>` | A room's finished wall faces in one finish, a surface a hair into the room (CMD-55); `_2`, `_3` for its other finishes |
| `ceiling_<room id>` | A room's ceiling, a surface facing down a hair under its height, every lowered zone with it (CMD-55) |
| `stair_<stair id>` | A stair's treads and landings |
| `column_<column id>` | A column, once, whole |
| `item_<item id>` | A fixture or a piece of furniture, as plain blocks in its own frame, its node placed and turned where the plan puts it (MOD-4); see [An item](#an-item-at-size-and-turn) |
| `ramp_<ramp id>` | A ramp between two floors, on its lower floor: a sloping slab from that floor's level to the other's, `rampDrawnThickness` thick, a level square at each turn (VEW-101) |
| `bay_<bay id>` | A parking bay's painted lines, `bayLineDrawn` wide inside its footprint, a thin ring on the floor (VEW-101) |
| `frame_<opening id>`, `leaf_<opening id>`, `glass_<opening id>` | A door's or window's frame, its leaves and its glass |
| `slab_<floor id>`, `roof_<floor id>`, `parapet_<floor id>` | The slab a floor stands on, its roof and the parapet round it |
| `strip_<wall id>` | The sides of the slab, roof and parapet that lie on that outside wall, in the wall's material (a glass wall's: the frame's) |
| `ground_site` | The ground, cut to the plot, over every pool and over the floors that go down into it (GLB of the whole building, with a plot stated) |
| `neighbour_<id>` | A neighbouring building or other shape of context, from the ground or its floor to its height |
| `fence_<id>`, `gate_<id>`, `path_<id>`, `paving_<id>`, `courtyard_<id>` | The site's fences and gates at their height, its paths, paving and courtyards on the ground. Paving and a courtyard are open over a pool or pond inside them |
| `hedge_<id>` | A hedge: a box of its own height and width, its top rounded in three tiers (MOD-2) |
| `lawn_<id>` | A lawn, a surface on the ground cut round every path, paving, road, planting bed and pool in it, never overlapped (MOD-2) |
| `planting_<id>` | A bed of planting: its soil, `plantingDrawnHeight` high (MOD-2) |
| `deck_<id>` | A deck: its boards (`deckBoard` wide, a gap between) on an underside, `deckDrawnHeight` high unless the plan states a height (MOD-2) |
| `steps_<id>` | Steps: a block for each riser, over the levels the steps state, else `stepRisersDrawn` risers of `deckRiser`; with levels and no risers, as many as keep each within `deckRiser` (MOD-2) |
| `pergola_<id>`, `bike-store_<id>` | A pergola's posts (no span longer than `pergolaSpan`), beams and slats, drawn as an item pergola is; a bike store's roof on posts, over its hoops. Both stand level at their middle on a slope (MOD-2) |
| `road_<id>`, `street_<id>`, `lane_<id>` | The surface of a road, a street or a lane (MOD-2). Its kerbs are in `kerb_<id>` and its dashed centre line in `marking_<id>`; a lane driven one way has no centre line |
| `kerb_<id>`, `edging_<id>`, `marking_<id>` | A kerb, edging and a painted marking, each at its own size (MOD-2) |
| `parking_<id>` | A car park's surface, and its bays' lines, `bayLineDrawn` wide, in `bay_<id>`, one more line than there are bays (MOD-2) |
| `retaining-wall_<id>` | A retaining wall: from the lower of the two ground levels it holds to the higher, else its height from the ground (MOD-2) |
| `light_<id>`, `lamp_<id>` | A site light's post and its lamp (MOD-2) |
| `assembly-point_<id>` | An assembly point's post and sign (MOD-2) |
| `trunk_<id>`, `crown_<id>` | A tree's trunk and its crown, in a material each |
| `water_<id>`, `pond_<id>` | A pool's water, and a pond's, sunk into the ground below its edge |
| `navmesh_<floor id>` | The floor's walkable floor, a surface facing up (GLB with `--walkable` only, ARE-117) |

In a GLB of the whole building the root node is `building`, with a child node per floor named by
the floor's id (`extras.gridFloor`, `extras.gridElevation`), and each floor's parts under it,
grouped by kind (VEW-82): `walls_<floor>`, `guards_<floor>`, `rooms_<floor>`, `linings_<floor>`, `ceilings_<floor>`, `stairs_<floor>`, `columns_<floor>`,
`items_<floor>`, `ramps_<floor>`, `bays_<floor>`, `doors_<floor>`, `windows_<floor>`, `shell_<floor>` (slab, roof, parapet, strip) and, when
asked, `walkable_<floor>`, each with `extras.gridFloor` and `extras.gridKind`, and only the kinds the floor has. A GLB of one floor
has that floor's node as its root. CNT-60: a GLB of the whole building holds
the site too, in one node `site` under `building`, at the datum: the ground at the site's level
(`site.ground`, on a slope as the site states it) when the plot is stated, and the neighbours,
fences, gates, paths, paving, trees, pools, and every other kind of site thing drawn as what it is
(hedges, lawns, planting, decks, steps, pergolas, roads, streets, lanes, kerbs, edging, markings,
parking, bike stores, retaining walls, lights and assembly points), each on the ground at its middle,
a long line, and a surface laid on the ground (a lawn, planting, paving, a courtyard, a car park), in pieces `siteDrawnStep` long that each follow a sloping ground; a deck, a pergola, a bike store and steps with no levels stand level at their middle. A thing of a kind Grid does not know is drawn by its
shape: an area as paving. Where the site states no height, depth or canopy, the figures drawn are
Grid's own (`fenceDrawnHeight`, `hedgeDrawnHeight`, `treeDrawnHeight`, `treeDrawnCanopy`,
`poolDrawnDepth` and the others in [tolerances.md](tolerances.md)). A GLB of one floor holds no site. The OBJ has no nodes: each floor's objects
follow a comment line `# grid-floor "<id>" elevation=<metres>`.

What the file leaves out, and the curves it writes as straight pieces, are in the GLB's
`asset.extras` (`gridLeftOut`, `gridApproximated`) and in the OBJ's header comments.

## For a game engine or a renderer

A GLB carries what Grid knows of each part in its node's `extras` (VEW-82), which Godot, Unity
(glTFast), Unreal and Blender keep as the node's metadata or custom properties:

| Key | What it is |
|---|---|
| `gridId` | The part's id in the plan; a door's or window's frame, leaves and glass carry the opening's, a slab, roof or parapet its floor's |
| `gridKind` | `wall`, `room` (a room's floor), `lining`, `ceiling`, `door`, `window`, `stair`, `column`, `item`, `ramp`, `bay`, `slab`, `roof`, `parapet`, `strip`, `guard` (a railing or an open edge's guard) or `glass-wall` (a glass wall's mullions, transoms and panes) |
| `gridFloor` | The floor it stands on |
| `gridRooms` | The rooms it stands in (a room, an item, a column) or between: a wall's and an opening's as `{ "left": [...], "right": [...] }`, by the wall's faces, `left` the face 90 degrees counter-clockwise from its start to its end |
| `gridPart` | A door's or window's `frame`, `leaf` or `glass` |
| `gridGlassWall` | A glass wall's part: `mullion`, `transom` or `pane` (MOD-3) |
| `gridGuard`, `gridSource`, `gridStated` | A guard's kind (`rail`, `glass` or `solid`), what it stands for (`railing`, `edge`, `void` or `stair`) and whether the plan states it (MOD-3) |
| `gridAt`, `gridSize`, `gridTurn`, `gridAboveFloor`, `gridItemKind`, `gridEntry` | An item's own place (MOD-4): the middle of its footprint on the plan, `[x, y]`; `[width, depth, height]`; its turn in degrees as the plan states it (0 for none); the metres from its room's floor to its underside (0 for none); its kind; the library entry it was placed from, when the plan names one. In the file's own frame, as the node's translation is, so `asset.extras.gridOrigin` says where the plan's zero is for a plan far from zero. |
| `gridName`, `gridNumber`, `gridUse` | A room's name, the number the plan states and its use; an item's or a column's label |
| `gridFinish` | A room's finishes as the plan states them; a wall's, the finish of its face in each room beside it, by room id |
| `gridType` | The wall, door, window or room type it takes; an item's kind; a column's shape |
| `gridProperties` | The person's own facts on it (`grid_set_facts`) |
| `gridSwing`, `gridDoorKind`, `gridMotion`, `gridOpens` | A door's side it swings to and its kind as the plan states them, how its leaves move (`swings`, `slides`, `folds`, `rolls`), and for a swinging leaf which way it opens |
| `gridOutdoor`, `gridRoofed` | An outdoor space's kind and whether a roof covers it |

A key is there only when the plan states it.

### Doors

A swinging leaf (a single or a pair) is a node of its own whose origin is its hinge, on the leaf's
centre line at its foot: turning the node about its Y axis swings the leaf, and turning it by a
positive angle times `gridOpens` (+1 or -1) opens it toward the face the door swings to (the
wall's left face for a door that does not say).

VEW-106: a sliding leaf (each of a sliding pair, a pocket door's one leaf) is a node of its own too,
whose origin is its foot, the middle of its footprint on the floor: moving the node along its
`gridSlideAxis` by `gridTravel` opens it. A leaf of a pair slides toward the other until it lies
over it; a pocket door's leaf slides into its wall toward the end the door opens toward (`hinge`;
the start when the plan does not say), by its own length. A pair's leaves are two nodes,
`leaf_<opening id>` and `leaf_<opening id>_2`. A folding or rolling door's leaves stay one mesh. Every
leaf on a hinge or a track says how it moves:

| Key | What it is |
|---|---|
| `gridLeaf`, `gridLeaves` | Which leaf of the door it is (its node's name says the same: none, `_2`) and how many it has |
| `gridHinge` | A swinging leaf's hinge on the plan: `[x, y, z]` in plan metres, z up from its floor; the point its node stands on |
| `gridAxis` | The axis a swinging leaf turns about, in its node's own frame: `[0, 1, 0]` |
| `gridOpensInto` | The rooms on the face a swinging leaf opens toward, `[]` for outside; only when the plan states the swing |
| `gridAngle`, `gridOpenAngle` | The angle, in degrees, a swinging leaf stands open in this file (0, or `doorOpenAngle` with `--doors open`) and the angle Grid opens it to |
| `gridSlideAxis` | The way a sliding leaf slides open, a unit vector in its node's frame (glTF's axes, Y up) |
| `gridTravel`, `gridSlid` | How far a sliding leaf slides to open, and how far it stands slid in this file, in metres |

`--doors` (`doors` for `grid_export`) chooses what a door is in the file:

| `--doors` | A door is |
|---|---|
| `closed` (left out) | Its frame and its leaves, shut, each swinging leaf on its hinge |
| `open` | The same, each swinging leaf turned open 90 degrees (`doorOpenAngle` in [the tolerances](tolerances.md)), a sliding pair's leaf away from the end it opens toward slid over the other, and a pocket door's leaf slid into its wall, for renders and walk-throughs |
| `gaps` | Its frame alone: no leaves and no door glass, a level to walk through |
| `markers` | No geometry: an empty node `door_<opening id>` at the middle of its threshold, turned so its +X runs along the wall, with `gridWidth`, `gridHeight` and the door's other extras, for the engine to place a door of its own |

### Walls split at their rooms

`--walls rooms` (`walls: rooms`) writes each straight wall as a piece for each stretch between the
rooms beside it, so a game engine gets the walls of each room, not one mesh as long as the
building. A piece is named `wall_<wall id>_<left rooms>.<right rooms>` (`outside` for none, `+`
between two rooms on one face, written `_`) and carries `gridRooms` as `{ left, right }` and
`gridPiece` (`from` and `to` along the wall). Each piece is a closed solid; where another wall
meets the wall, the cut runs down that wall's centre line. A cut never runs through a door or a
window, and a stretch shorter than `wallPieceShortest` joins its neighbour. A curved wall stays
whole. `--walls whole`, the default, keeps every wall one mesh.

### The walkable floor (ARE-117)

`--walkable` (`walkable: true`) writes each floor's walkable floor, the one `grid_measure
what=walkable` gives ([the tool server](tool-server.md#the-walkable-floor-as-polygons-are-117)), as
one mesh, `navmesh_<floor>`, in a node `walkable_<floor>` under the floor, for an engine to build
its navigation from. It faces up, each room's part at that room's floor level and each doorway's at
the lower of its two rooms, `walkableLift` above the room floor so the two never flicker. Its
material, `walkable`, is a see-through green, and its extras carry `gridKind` `walkable`,
`gridFloor`, `gridArea` (m²) and `gridRooms`. It is written only when asked, and never into an
OBJ: a viewer draws every mesh, so the floor would be drawn twice.

### Colliders

`--colliders` (`colliders: true` for `grid_export`) adds simple boxes to stand for what is solid,
so an engine need not put a mesh collider on the whole model, which blocks every doorway with its
closed leaf. Each floor gets one more group, `colliders_<floor>` (`gridKind: collider`), holding a
box for:

| Box | Where |
|---|---|
| `gridPart: wall` | Each stretch of a wall between its openings, its full height; at the wall's ends it reaches to the farther face's corner, so corners are closed |
| `gridPart: sill`, `gridPart: head` | The wall under and over each opening, where it has height there; a door has no sill, so its doorway is open from the floor up to its head |
| `gridKind: item` | Each fixture or piece of furniture, the tightest box round its blocks |
| `gridKind: door`, `gridPart: leaf` | Each leaf of a closed door, with `--doors closed` (the default) only |
| `gridKind: guard` | Each stretch of a guard that stands, a gate leaving a gap, as thick as the guard and from its foot to its top (to the top of its rake up a stair); a railing wall and a guard Grid places alike (MOD-3) |

A box is an empty node named `collider_<id>` (a wall piece's name with `--walls rooms`) with no
mesh: its translation is the box's middle, its rotation a turn about up and its scale the box's
size, so a unit cube collider (1 m each way, centred on the node) put on it in the engine is the
box. Its extras say `gridCollider: "box"`, `gridSize` (along, up, across, metres), `gridId`,
`gridKind`, `gridFloor`, and for a wall `gridFrom` and `gridTo` along it. A sloped wall top is boxed
to its highest point; a curved wall is boxed by its straight pieces. A leaf's box stands where the
closed leaf stands and does not turn with the leaf's node: an engine that opens the door drops or
moves it. No physics extension is written; the floors, stairs and columns get no box, so an engine
gives those their own.

### Lights

Each light item (CNT-70: a `ceiling-light`, a `pendant-light` or a `wall-light`) is a point light of
`KHR_lights_punctual` on its own node, `item_<item id>`: the node stands at the light's point (the
middle of its footprint, at its underside, or halfway up a wall light) and its mesh is written
from there, turned as the plan turns it in the world and not by the node, so a light's node has no
rotation; its extras give the footprint (`gridAt`, `gridSize`, `gridTurn`, `gridAboveFloor`). The light is a warm white, its intensity in candela its output spread all round, and
its output in lumens in the light's `extras.gridLumens`: Grid's own figure for its kind (800 for a
ceiling light or a pendant, 400 for a wall light), so the model is lit when an engine opens it. A
sun asked for (`sun` on `grid_export`) is listed after the lights. The OBJ has no lights.

### Saved views as cameras

Each of the plan's saved views (`grid_save_view`) is a perspective camera, `view_<name>`, a root of
the scene: it stands where the view stands, looks where it looks (a glTF camera looks down its
-Z, its +Y up), with the view's vertical field of view and aspect ratio and a near plane of
`cameraNear`. Its extras name the view (`gridView`), the point it is pointed at (`gridTarget`, plan
metres, z up) and its room (`gridRoom`).

## Materials

Every part is drawn in a material named for its kind, so a material swapped once in your program
reaches every part of that kind:

| Material | Parts |
|---|---|
| `wall` | Walls and parapets, and a solid guard Grid places (a stated railing keeps its wall type's material) |
| `floor` | Room floors |
| `door` | Door leaves |
| `frame` | Door and window frames, and window sashes, and a glass wall's mullions and transoms |
| `glass` | Glass, seen through (blended, double-sided), and a glass balustrade's panels |
| `railing` | A rail's posts, top rail and uprights, and a glass balustrade's shoe and handrail (MOD-3) |
| `slab` | Slabs |
| `roof` | Roofs |
| `stair` | Stairs |
| `column` | Columns |
| `item` | Fixtures and furniture |
| `ramp` | Ramps between floors |
| `bay` | Parking bays' painted lines |
| `ceiling` | Room ceilings that name no finish |
| `cut` | Party walls (CNT-60: a separating wall, or one with a neighbour beyond it), drawn as cut |
| `ground` | The ground |
| `site` | Not used now: every kind of site thing has a material of its own (kept in the table so material numbers do not move) |
| `fence`, `gate`, `path`, `paving`, `courtyard` | Fences, gates, paths, paving and courtyards (MOD-2: one each) |
| `grass`, `hedge`, `soil` | Lawns, hedges and planting beds |
| `deck`, `steps`, `pergola`, `bike-store` | Decks, steps, pergolas and bike stores |
| `road`, `street`, `lane`, `kerb`, `edging`, `marking`, `parking` | Roads, streets, lanes, their kerbs and markings, edging, and car parks (a car park's bay lines are `bay`) |
| `retaining-wall`, `light`, `lamp`, `assembly-point` | Retaining walls, a light's post and lamp, an assembly point's post and sign |
| `planting` | A tree's crown |
| `trunk` | A tree's trunk |
| `water`, `pond` | A pool's and a pond's water, seen through |
| `context` | Neighbouring buildings and other shapes of context |
| `joinery`, `worktop`, `timber` | A kitchen run's carcasses, plinth, cornice and a window's board; its worktop; a deck's joists and posts (MOD-5) |

The colours are plain and only tell the kinds apart; no material is metallic.

### The plan's own materials (CMD-55)

Past the kinds, the file has one material for each of the plan's wall, door and window types and
each finish its rooms name, so a renderer swaps the oak floor once and every oak floor changes:

| Material | Parts |
|---|---|
| `walltype_<type id>` | The walls of that type; glass (blended, double-sided) for a glazed type |
| `doortype_<type id>` | The leaves of the doors of that type; glass for a glazed type |
| `windowtype_<type id>` | The frames and sashes of the windows of that type (their glass stays `glass`) |
| `finish_<finish>` | Room floors in that floor finish, the linings of wall faces in that finish, ceilings in that ceiling finish |

The name is written as a node's is: anything but letters, digits, `_`, `.` and `-` turned into
`_` (`finish_Oak_boards`). Its colour is read from the words of its name, as the 3D view tints a
finish: a colour word first ("Grey porcelain tile"), then a material word ("Oak boards"); a name
with neither takes its kind's colour. In a GLB its `extras` say what it stands for:
`gridMaterial` (`wallType`, `doorType`, `windowType` or `finish`), and `gridType`, `gridTypeName`
and the material the type states (`gridStated`), or `gridFinish`. A part with no type or finish
of its own keeps its kind's material; a glazed wall or door is `glass` when the file is made
from a scene with no plan behind it.

Every room has a ceiling (`ceiling_<room id>`), in its ceiling finish or `ceiling`, and every wall
face a room finishes (the room's walls, a wall's own face, a band) is lined in that finish
(`lining_<room id>`), open over its doors and windows, as the 3D view draws them: a lining stands
`liningOffset` into the room (a band twice as far) and a ceiling as far under its height
([the tolerances](tolerances.md)). Both face into the room, so seen from outside they are culled
in a viewer that hides back faces. A curved wall's faces and a glass wall are not lined.

A GLB lists only the materials it uses, the kinds in the order above, then the plan's own in
theirs: types in the plan's order, walls, doors, windows, then finishes by name. An OBJ names them
with `usemtl <material>` after each `o` line and reads them from `grid.mtl` (`mtllib grid.mtl` in
its header), which the export writes beside it, in `exports/` or beside the `--out` file:
every kind, then every one of the plan's own, so each floor of one plan writes the same
`grid.mtl`. Two plans exported into one folder share that file, and the last one written wins.

## Normals and UVs

Every GLB primitive has `POSITION`, `NORMAL` and `TEXCOORD_0`:

- Normals are flat: each face's corners carry the face's normal, so a wall's edge stays sharp and
  a flat face shades flat. A point is written once for each plane it lies on.
- UVs are in metres, so a texture made for 1 m repeats once a metre, and each part has axes of its
  own. On a wall, u runs along the wall from its start and v up from the floor it stands on, so
  courses start level at a corner. Where outside walls meet, the next wall's u starts where the
  last one ended, once round the building; the join falls at the back corner, the one farthest
  from the default camera. Reveals carry on from the face. On a curved wall u is the length along
  the face. A roof has u along the eaves and v up the slope; a floor has u along the room's
  longest side from its lowest corner; a barrel vault has u along its length and v along its arc.
  A texture is not mirrored seen from outside.
- Where a slab's or a roof's edge lies on an outside wall (within 20 mm), that edge is a part of
  its own, `strip_<wall id>`, in the wall's material (a glass wall's in the frame's), so the
  wall's colour runs unbroken from the ground to the roof. A wall type with `exposedSlabs: true` keeps the slab's colour there. A side that lies 20 to 150 mm off a wall's face is not flush with it and keeps its own colour; the OBJ names it in a comment line (`Edges left in their own colour`) and the GLB in `asset.extras.gridEdgesLeft`.

The OBJ writes no normals or UVs: an OBJ reader works out flat normals itself.

## Room floors and the slab

A room's floor stands 5 mm above the slab under it (`floorLift` in
[the tolerances](tolerances.md)), so the two never share a plane and flicker in a viewer. A room
set above or below its floor (a stage, a sunken room) is raised from its own level the same way.

## Lighter files

- `--no-roofs` (`roofs: false` for `grid_export`) leaves out every roof and the parapets on it, to
  look into the model or walk through it.
- `--arc-segments <n>` (`arcSegments`) writes a whole circle of curved wall with n straight
  pieces, from 3 to 1000, and an arc with its share of them. Left out, a curve is written as
  finely as Grid measures it, 210 pieces to a circle or more; 32 is light enough for a game
  and still reads as round. The file says how far the pieces stand off the curve. Room floors
  along the wall keep the finer outline, which runs into the wall, so no gap shows.

Neither applies to DXF or IFC, and both are refused for them. `--doors`, `--walls` and `--walkable` apply
to a GLB and a USDZ only.

## Where the model's zero is, and how big it is (VEW-97)

A GLB is written from the plan's own coordinates, so its zero is the plan's (0, 0). A GLB asked
for an origin or a scale carries both on its root node, and says them in `gridExport` in the
root node's extras and in `asset.extras`.

- `--origin <where>` (`origin`): `plan` (the default), `centre` or `corner` (the middle, or the
  lowest x and y, of the ground floor's walls), `door` (the middle of the widest door in an
  outside wall of the ground floor, the lowest id among equals; `gridExport.origin.door` names it)
  or a point as `x,y` in plan metres. Height 0 is the ground floor's level.
- `--model-scale <size>` (`modelScale`): `1:50` or a factor such as `0.02`, from 1:1000 to 1000
  times. The root node's scale holds it, so a mesh keeps the plan's true size: read a size off a
  mesh and multiply by the factor. (`--scale` is the DXF's sheet scale and keeps that meaning.)
- A saved view's camera moves and scales with the model. OBJ, DXF and IFC refuse both.

## USDZ for a phone's AR view (VEW-126)

`grid_export format=usdz` writes a `.usdz`, the file a phone opens in
its AR view (AR Quick Look on an iPhone or iPad opens it from Files, Messages or Mail as it is).
Grid writes the GLB of the same request and writes it again as USD, so the two are one model:

- Metres and Y up (`metersPerUnit = 1`, `upAxis = "Y"`), the points the GLB's own 32-bit values.
- The same nodes with the same names, under the GLB's root (`building`, or the one floor), the
  default prim. Each node is an `Xform` with its translation, rotation and scale, and each part a
  `Mesh` of triangles with its flat normals and its UVs in metres (`primvars:st`, v running up).
- The same materials, named as the GLB names them, each a `UsdPreviewSurface` of its colour,
  opacity and roughness, under `Materials` in the root; glass stays see-through.
- A name USD cannot take (USD names are letters, digits and `_`, not starting with a digit) is
  made into one, `_2` added when two would be the same, and the name the GLB gives stays as the
  prim's `displayName`.
- Each node's extras are in its `customData` as `gridExtras`, and `asset.extras` (the label, what
  the file leaves out, `gridNorth`, `gridExport`) in the layer's `customLayerData` as `gridAsset`,
  both as JSON text.
- `--origin` and `--model-scale`, `--no-roofs`, `--arc-segments`, `--doors`, `--walls` and
  `--walkable` shape it as they shape the GLB. `grid_export`'s `sun` is the GLB's only: an AR
  view lights the model with the room's own light, and the saved views' cameras are left out for
  the same reason.
  A model of a building at 1:1 is the building's size in the room; `--model-scale 1:50` puts it on
  a table.

The package is a zip of the one layer, `model.usda`, stored and not compressed, its data on a
64-byte boundary, as a USDZ must be.

## An OBJ by surface class, for acoustic and render tools (VEW-125)

`--profile acoustic` (`profile: acoustic` for `grid_export`) writes an OBJ whose parts are grouped
by what they are as surfaces, so an acoustic program or a renderer that reads groups as layers
gets one layer per class and gives each its absorption or shader at once. Each object is an `o`
with its class as its `g` and its material as its `usemtl`, the classes in this order, each floor
by floor after its `# grid-floor` line:

| Class | What it holds | Material |
|---|---|---|
| `floor` | each room's floor, its top only | the room's floor finish, else `floor` |
| `riser` | the edge of a raised or sunk room's floor, down or up to the storey's floor: the steps of a raked hall laid out as tiers | the room's floor finish, else `floor` |
| `wall` | each wall, a closed solid, a solid railing's upstand (not a rail or a balustrade, which stop no sound worth a surface), and each finished wall face's lining. A glass wall is a block here, as thick as the wall | the wall's type, the lining's finish |
| `ceiling` | each room's ceiling | its ceiling finish, else `ceiling` |
| `seating` | the seats and pews | `seating` |
| `opening` | each door's and window's frame, leaves and glass | as in the plain OBJ |
| `stair`, `column` | the stairs and the columns | their kinds' |
| `furniture` | every other fixture and piece of furniture | `item` |
| `structure` | each floor's slab, roof and parapet | their kinds' |

The header says `# grid-profile acoustic seats=<mode>` and how many objects each class holds,
`# grid-classes floor=<n> riser=<n> ...`. `grid.mtl` beside it adds `seating`. Left out, or
`parts`, the OBJ is as above, by part.

`--seats volumes` (`seats: volumes`) writes one closed seating volume per block of seats in
place of each seat, as an acoustic model takes an audience: the seats standing nearer than
`seatBlockGap` (0.6 m, [the tolerances](tolerances.md)) to each other at one level are one block,
so the rows of a block join and an aisle wider than that parts two blocks; a tier's seats are a
block of their own. A block's volume is the convex hull of its seats' footprints, from their
floor to their top, after a `# grid-seating-block seats=<n> first="<id>"` line, named by its
first seat. On a tight curve the hull also covers some floor on the rows' inner side. Left out,
or `blocks`, each seat is written as its own blocks.

The walls stay closed solids with their linings a hair inside them, as in the plain OBJ: Grid
does not say the room's surfaces are watertight. Both options apply to an OBJ only and are
refused for any other format; `--seats` needs `--profile acoustic`.
