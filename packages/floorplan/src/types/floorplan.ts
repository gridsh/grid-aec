/**
 * FloorPlan — data model v1
 *
 * Closed conventions (do not change without team consensus):
 *
 * C1 · Wall thickness
 *   Grows symmetrically from the axis: thickness/2 on each side of the start→end line.
 *   The wall axis IS the reference line.
 *
 *   Reopened by HND-11 (lab WR-14): a wall MAY say its start→end line is one of its faces,
 *   `face: "left"` or `"right"` as you walk from start to end, so a survey taped to the inside
 *   faces is drawn from its own numbers, and a thickness guessed later, or left out, grows away
 *   from the room. The reading moves the line half the thickness to the wall's centre (the
 *   derived layer), so every reader still reads C1, and says so in `placedBy`; `statedWall`
 *   writes the face line back. Optional and never defaulted (version 1).
 *
 * C2 · Opening position
 *   `offset` is the distance from wall.start to the NEAR edge of the opening,
 *   measured along the wall axis.
 *   Invariant: offset >= 0 && offset + width <= wall_length.
 *
 *   Reopened by WRT-3 (lab WR-4): an opening MAY state an `anchor`, what Grid's edits keep its
 *   place from when its wall changes: an end of the wall, or a named room's inside face.
 *   `offset` is still where it is drawn from. Optional, never defaulted (version 1).

  Reopened by VEW-119: a door or window MAY state `set`, where its frame stands in the depth of
  its wall: `inside` or `outside` (flush with that face), `middle`, or a depth in metres from the
  outside face to the frame. Unstated, it stands as before. Optional, never defaulted (version 1).
 *
 * C3 · Room boundary
 *   Area is measured from INNER FACES (usable area — what the user walks on).
 *   Wall IDs in `boundary` must be ordered counter-clockwise (top view).
 *
 * C4 · Coordinate system
 *   Floor plan: +X right, +Y forward (up in 2D view). Units: meters.
 *   Three.js mapping: (plan_x, height, -plan_y). Three.js Y is vertical.
 *
 * C5 · Floors
 *   A plan is a stack of floors sharing ONE origin and one coordinate system.
 *   Every wall and room names the floor it belongs to; an unstated floor means
 *   the ground floor, which is what a single-floor plan is. Openings inherit
 *   their wall's floor and never state one of their own.
 *   Floors are NEVER offset in XY to "stack" them, and there is no z in the
 *   file: 3D stacks floors on slabs, at heights derived from their walls
 *   (`floorElevations` in the geometry core). Each floor's own geometry still
 *   rises from z = 0 (C4); stacking only translates it.
 *   `Floor.level` orders floors (0 ground, 1 above, -1 basement). It is an
 *   ordering index, NOT an elevation — it sets the order of the stack, never
 *   a height. It need not be a whole number: a half level sorts between two.
 *
 *   Reopened by LVL-1 (lab VE-2, VE-3): a floor MAY state where it stands and how
 *   high it is, in metres, apart from its order. `elevation` is the top of its
 *   floor slab above the ground floor's (0), `height` its clear height, which a
 *   wall on it that states no height of its own takes, and `slab` the thickness
 *   of the slab it stands on. All three are optional and never defaulted, so a
 *   plan that states none reads and stacks exactly as before (version 1).
 *
 * C6 · Items (CNT-12, on CNT-11's decision)
 *   A placed item has a kind, a place (`at`, the middle of its footprint), a turn (degrees,
 *   counter-clockwise), a size (width along its back × depth to its front), a height and a label.
 *   Items are one list, never walls and never rooms: they add no area and close no outline. The
 *   room an item is in is found from the outlines (the smallest room on its floor that holds its
 *   middle), never named. This version holds fixed fixtures only (`ITEM_KINDS`); loose furniture,
 *   points and seats are later, in the same shape. CNT-55: an item MAY state `elevation`, metres
 *   from its room's floor to its underside (a wall unit, a wall-hung WC); its `height` is then its
 *   own. Unstated, it stands on the floor, as before.
 *   CNT-62: an item MAY state `curve` (bent to a radius, its width then its length along its
 *   middle line), `stools` (how many stand along its front) and `pass` (the opening it stands in
 *   as a serving pass, which is then no way through and which it does not block). Unstated, it is
 *   straight, has no stools and stands in no pass, as before.
 *   CNT-68: an item MAY state `shelving`: `shelves`, how many shelves high it is, and `sides`, 1
 *   (its front only) or 2 (a double-sided run, reached from its front and its back); its shelf
 *   metres are its width (its length along its middle line) times its shelves times its sides.
 *   `sides` unstated is read as 1. Unstated, the item has no shelves counted, as before.
 *   CNT-69: an item MAY state `hollow`, a hollow set into its room's floor (a pool, a tank in the
 *   floor, a pit): `depth` from the room's floor down to its bottom, `water` over its bottom,
 *   `coping` above the floor, and `outline`, its edge in metres from `at` along its width and
 *   towards its front, turned with it (unstated, its footprint). It opens its floor's slab and is
 *   no floor: its outline comes off its room's area. Its `height` is not read; with `size` it may
 *   be left out (read as its depth, and the box round its outline). Unstated, it has no hollow.
 *   CNT-73: an item MAY state `run`, a run of fitted units: the item is its first leg, and each
 *   of its `legs` turns a right angle at the far end of the one before, in or out; its `units`
 *   stand along its back by width, and it states its worktop, plinth and cornice. Unstated, it is
 *   one straight item, as before.
 *   CNT-77: an item MAY state `deck`, a deck's own figures: `joists`, metres between its joists
 *   middle to middle; `posts`, the farthest apart its posts stand; and `steps`, the `side` its
 *   steps go down from (`front`, `left`, `right` or `back`) and their `width`. Each unstated is
 *   Grid's own drawing size; with no `steps`, it has none. Unstated, nothing changes, as before.
 *
 * C7 · North, front and where the building is (CNT-3)
 *   C4 names the sides of the drawing (+Y is called north, as rooms text and the edits do); the
 *   plan MAY also state its real north. `north` is the way north lies on the drawing, in degrees
 *   counter-clockwise from +Y, as a north symbol's `turn` is: 0 north is up the drawing, 90 it
 *   points to -X, -90 to +X. `yAxis` says which way +Y runs on the drawing as the building is
 *   seen from above, with +X to the right: `up` is C4, `down` says the coordinates are the
 *   building's mirror image (as a screen or an image's pixels run). `front` names the part whose
 *   outside face is the front: a wall, or an opening (the front door) by its wall. `site` says
 *   where the building sits: `origin`, a point of the plan, and where that point is on the earth
 *   (`latitude` and `longitude` in degrees, `elevation` in metres); stated without `origin`, the
 *   point is (0, 0) (ARE-129). LVL-4 adds `site.ground`, the ground's level from the ground floor's (no `origin`
 *   needed). CNT-49 adds the ground on a slope: `site.groundSides`, a level for any of C4's four
 *   sides of the building; `site.fall`, a slope in percent `toward` one of the eight compass
 *   points of the drawing, through `ground` (else 0) at the middle of the building; and
 *   `site.groundEdges`, the levels at the two corners of an edge of the plot (C13), a falling
 *   street. Grid takes the one even slope that fits every stated level. VEW-86 adds
 *   `site.spotLevels`, the ground's level at points of the plan; with them the ground passes
 *   through every stated level instead. LVL-30 adds `site.breaklines` (a level at each point of a
 *   line: a bank's top or toe, a kerb) and `site.pads` (an area flat at one level), which the
 *   ground's triangles follow with the spot levels. ARE-93 adds an opening's `ontoGround`, the
 *   level of the ground a door opens onto, in the same datum: it is read before the site's ground
 *   at that door, and the door `front` names is read as opening onto the ground at its floor
 *   unless its own level or the slope says otherwise. CNT-50 adds
 *   `site.address` and `site.name`, the site's address and its own name in the person's words:
 *   one line each, kept as written and never looked up or checked against a map. ARE-91 adds
 *   `site.datums`, named levels the site is designed against (a street's crown, the person's own
 *   design flood level, the grade), each in metres from the ground floor's floor level, and
 *   `site.datumReference`, the person's own survey reference and that floor's level in it, which
 *   changes only how a level is said. All of them are
 *   optional and never defaulted, so a plan that states none reads exactly as before (version 1):
 *   it has no north, and its y runs up (C4).
 *
 * C8 · Where a value came from (WRT-6, lab WR-15, AE-4, AU3-6)
 *   A value may say where it came from: given by the person, measured, scanned or assumed, and
 *   how sure it is (`tolerance`, metres). It says so in the plan's `marks`, one list beside the
 *   parts, by part, id and value: no number becomes an object and no part changes shape.
 *   A value a wall leaves out stays not stated: the reading fills its thickness, height and kind
 *   for the geometry (the derived layer: a height from the wall's floor, else `WALL_DEFAULTS`)
 *   and says which in `unstated`, which is never written back (`statedWall`). Version 1.
 *
 * C9 · Facts of the person's own (CNT-9)
 *   A wall, an opening, a room, a floor and (CNT-52) an item MAY carry facts of the person's own in `properties`:
 *   a name and a value, text, a number or true or false (a fire rating, a department, a head
 *   count). They sit in that one object, never as loose fields, so a misspelt field of the
 *   format is still named (MSG-4). A room MAY state its room number in `number`. Grid checks
 *   nothing against a fact. Optional and never defaulted (version 1).
 *   CNT-59 widens it: a wall, an opening, a room and a floor MAY state what another tool calls
 *   it in `identity` (`guid`, an IFC GlobalId or a UUID; `name`; `tag`), kept from an import and
 *   written into the IFC and the DXF in place of Grid's own. The id stays Grid's. Optional and
 *   never defaulted (version 1).
 *
 * C10 · The place (COD-3)
 *   `site.country` names the country the building will be built in, by a name or a code on
 *   Grid's list (`places.ts`); any other text is refused, naming the field and never the text.
 *   It picks the figures the checks apply (`@ongrid/rules`); a plan that states no place gets
 *   no figure applied, and its report says so. Optional and never defaulted (version 1).
 *
 * C11 · Saved views (VEW-3, lab SE-4, SE-7, S-16)
 *   A plan MAY keep named views in `views`: each a camera, by what it is pointed at (`target`: a
 *   point, and the room it is in), the compass bearing to the camera from the north the plan
 *   states (`bearingFrom: 'north'`, with that `north`) or from the top of the drawing (`'plan
 *   up'`), its tilt, distance and lens (focal length in millimetres on a sensor), the floor shown
 *   cut away and the floors drawn; and the same camera as the open BCF format writes one:
 *   `position`, `direction`, `up`, `fieldOfView` (vertical, degrees) and `aspectRatio`, in plan
 *   metres with z up from the ground floor's floor level. Grid writes both and reads the setting
 *   (`geometry/camera.ts`). Optional and never defaulted (version 1).
 *
 * C12 · Opening patterns (LVL-8)
 *   A facade's rhythm may be stated once, in the plan's `patterns`: one opening (its type, width,
 *   height, sill and door fields), a wall, a `count` or a `spacing` (or both), the `margins` kept
 *   clear at the wall's start and end (measured along its axis, as C2's offset is), and the
 *   `floors` above it is repeated on, onto the wall in the same line on each. A pattern is never an
 *   opening: it is expanded into plain openings (`expandPatterns` in the geometry core), with ids
 *   `<pattern>-<floor>-<n>`, before anything is drawn, measured, checked or exported, so every
 *   exporter and check reads plain openings only. The file keeps the pattern, not its openings.
 *   Optional and never defaulted (version 1).
 *
 * C13 · The plot (BRF-3, lab EL-16)
 *   `site.boundary` is the plot's outline, its corners in plan metres in order round it (either
 *   way round); edge n runs from point n to point n + 1, the last back to the first. `streets`
 *   names the edges on a street by number (`streetNames` the street each is on, VEW-88), and
 *   `setbacks` the set-backs the person asked for,
 *   from every edge, the street edges or one edge: the person's own figures, never a code's.
 *   `things` are the site's own fences, gates, paths, paving, trees and pools: never walls,
 *   rooms or fixtures, so they add no wall, area, note or storey height. The site is the ground:
 *   it is drawn on the ground floor's plan, and the building is measured to it from its outside
 *   face, every floor at or above the ground floor seen from above. All four are optional and
 *   never defaulted (version 1).
 *   ARE-90: a thing MAY state its `level` in C7's ground datum (an area or a path flat at it, a
 *   line along it, a point on it: the ground passes through it as through a pad, a breakline or a
 *   spot level); steps and a path the `levels` at the first and last point of their walking line
 *   (a path between two levels is a ramp), and steps their `risers`; a retaining wall the ground's
 *   level on its two `sides`; a pool its `depth`. Optional and never defaulted (version 1).
 *   ARE-95: `lots`, the lots of a community: each a shape with its id, the person's words for
 *   its status, type and view, facts of their own (C9) and a `house`, a plan file of the project
 *   placed on it by reference, turned and mirrored, never copied in. Lots are never rooms: they
 *   add no wall or floor area, and the ground between them is never asked to be filled.
 *   Optional and never defaulted (version 1).
 *
 * C14 · What needs to be accessible (CNT-17, lab EL-15, C-14, J-15)
 *   A plan MAY say which rooms and routes need to be accessible, in `accessible`: `rooms`, by id,
 *   and `routes`, each `to` a room and `from` a room or, unstated, from the entrance. It is a
 *   mark of what is needed, never a finding: Grid measures the marked rooms and the ways to them
 *   (`grid_measure what=access`) and holds no figure they are checked against. Ids the mark names
 *   that are no room are said and not measured, never refused. Optional and never defaulted
 *   (version 1).
 *
 * C15 · Taped lengths (HND-11, lab WR-14)
 *   A plan MAY keep what was taped on site, beside the drawing, in `taped`: a room's side along
 *   one of its walls, or the distance between two of its corners (a diagonal), each with the
 *   length taped. They are checks, never geometry: nothing is drawn or placed from them, and
 *   every run says each one taped against drawn. Optional and never defaulted (version 1).
 *   WRT-107 widens it: a reading MAY state its `kind` (`length`, `diagonal`, `height`, `angle`,
 *   `overall`; unstated, a side is a length and two corners a diagonal) and the `unit` it was read
 *   in. A height is the room's, floor to ceiling; an angle is the room's inside angle at a
 *   `corner`, in degrees; a side MAY be measured on its wall's `outside` face, along the floor's
 *   outline; an overall is between two `faces`, each a room's wall and its face toward the room
 *   or its outside one. Optional and never defaulted (version 1).
 *
 * C16 · Phases, and a fit-out on a base plan (CNT-10, lab EL-10, CP4-4)
 *   A wall, an opening, a room, a fixture (an item, CNT-74) and a column MAY state its `phase`:
 *   `existing` (it stands before the work and stays), `demolished` (it stands before the work and is taken out) or `new` (the work builds
 *   it). One plan then holds two states of the building: before the work (existing and
 *   demolished parts) and after it (existing and new parts). An opening that states no phase is
 *   in its wall's, when its wall is demolished or new. In a plan that states a phase anywhere, a
 *   part that states none stands before and after, as an existing one does; a plan that states
 *   none is read exactly as before. A plan MAY name a `base` plan, by its path from the project
 *   folder: the shell it is fitted out in. The base's walls and openings, as they stand after its
 *   own work, are read into the plan as existing and are never written back to it; the plan's own
 *   parts that state no phase are new. WRT-85: the base's columns, structural grids, stairs and
 *   fixtures are read in with its walls, and a floor the plan lists by a base floor's id takes the base's levels, slab,
 *   outline and roof where it states none. CMD-85: a base MAY name a base of its own, read as it stands after its own work;
 *   a chain that comes back to a plan in it is refused. A wall or opening of the plan with a base wall's or opening's id
 *   that states its phase restates that base part and is read in its place; without a phase it is a clash, refused. The
 *   base's rooms are read in as existing unless the plan has a room with the same id or over the same floor; one on a wall
 *   the plan restates as demolished is demolished. Both optional and never defaulted (version 1).
 *
 * C17 · Floor outlines (BRF-4, lab FD-1)
 *   A floor MAY state its `outline`: its outside face, its corners in plan metres in order round
 *   it, either way round, as `site.boundary` is written (C13). It is the one shape a floor's slab
 *   covers, its roof is cut from and its gross external area is measured to: joined with what
 *   the floor's walls enclose, so a floor with walls and no outline reads exactly as before. A
 *   floor with an outline and no walls is massing: its level, height (C5) and kind of building
 *   (`building`, CNT-5) give its gross area and its storey, and nothing inside it is checked.
 *   Floor inside the outline that no room claims is floor no room claims. A floor MAY also state
 *   how many `homes` it holds and how many `parking` spaces: the agent's proposal, which Grid
 *   counts against the person's own limits and never brings a figure for. All three are optional
 *   and never defaulted (version 1).
 *
 * C18 · Flats (CNT-4, lab EL-1, WR-6, AR-7, CP3-6)
 *   A plan MAY say which rooms make each flat (a dwelling, a unit), in `flats`: each with an id, a
 *   name, the `type` it is, by id, and its `rooms`, by id, on one floor or several (a duplex). A
 *   flat type is stated once, in `flatTypes` (an id and a name), and placed many times: a flat
 *   that is its type's mirror image says so (`mirrored`). A flat is a named group of rooms, never
 *   a room: it adds no floor and closes no outline, and a room is in one flat at most. The areas
 *   per flat, the mix by type, the flat's outline on the drawing and the IFC's zones are worked
 *   out from the list (`geometry/flats.ts`), never from the rooms' names. Ids a flat names that
 *   are no room or no type are named and left out of its figures, never refused. Both optional
 *   and never defaulted (version 1). ARE-108: a type MAY state its `keys`, how many keys a flat
 *   of it is for a hotel's count; unstated, one. WRT-110: a type MAY be a variant of a product (one
 *   house type in several layouts): it states the product's id, `product`, which every variant of
 *   it states, and its own name as a variant, `variant`; the mix counts the product with its
 *   variants. A product is no type of its own and is never placed.
 *
 * C19 · Walls through floors, and floors that line up (LVL-5, lab VE-9, WR-9)
 *   C5 put every wall on one floor. Reopened: a wall MAY state `through`, the highest floor it rises
 *   through. It stands on its own `floor` and on every floor above it up to that one, in order of
 *   `level`: one wall, shared by those floors, so one edit moves it on all of them, and a room on
 *   any of them may list it. Its `height` is how high it stands above the `through` floor's level,
 *   as a wall of that floor; below that it runs up through each floor and slab between. An opening
 *   in it states its sill and height from the wall's own floor, as always (C2), and may reach as
 *   high as the wall does: a stair window through two storeys is one window. LVL-38: an opening
 *   MAY state `floor`, one of the floors its wall stands on; its sill is then measured from that
 *   floor's level, so a core rising through every floor holds a door on each, and a pattern's
 *   `floors` (C12) place a copy on each floor of the wall at that floor's level. It is read into a
 *   plain opening with the patterns (`withOpeningFloors`); a floor the wall does not stand on is
 *   said, and the sill read from the wall's own floor. Each floor's slice
 *   holds the part of the wall and of its openings on that floor (`planForFloor`); the 3D view,
 *   the exports and the sections draw it once, whole.
 *   A floor whose outline does not lie over the floor below it, and a stair or lift room that does
 *   not lie over the one below, are said, unless the floor or room states `overhang: "meant"`.
 *   All optional and never defaulted (version 1): a plan that states none reads as before.
 *
 * C20 · Kinds of door and window (CNT-14)
 *   A door or window MAY state its kind (`DOOR_KINDS`, `WINDOW_KINDS`) and the part of it that
 *   opens (`opens`). Its handing stays in the wall's terms (`hinge`, `swing`, C2): the person's
 *   terms, the room it opens into and the side it is hinged on as seen from a room, are turned
 *   into them when written (`handingFromRooms`). For a door that slides, rolls or lifts, `hinge`
 *   names the end it opens toward and `swing` the face it runs on. A door with no kind is a single
 *   swinging leaf. WRT-109: a window MAY state `toRoof`: its top follows its wall's top under the
 *   roof (`geometry/roofOpenings.ts`), a trapezoid or a pentagon in a gable, and its `height` is its
 *   highest reach. Optional and never defaulted (version 1).
 *
 * C21 · A curved wall (CNT-18)
 *   A wall MAY be an arc of a circle: `arc.centre` is the circle's middle and `arc.sweep` the
 *   angle the wall turns through from `start` to `end` round it, in degrees, counter-clockwise
 *   positive as `turn` and `north` are; 360 (or -360) is a whole circle, whose `start` and `end`
 *   are one point. The radius is the distance from the centre to `start`, and `end` must lie on
 *   the circle where the sweep takes `start` (`wall/arc-ends-apart`). C1 holds about the curve:
 *   the wall grows thickness/2 on each side of it, `left` is the side on the left going from
 *   `start` to `end`. C2 holds along the curve: an opening's `offset` and `width` are measured
 *   along it; a window follows the curve, and a door's leaf is straight between its two edges.
 *   An opening may run on past an end of its wall along a smooth run of walls, and round a whole
 *   circle's start (VEW-77). Optional and never defaulted, so a plan with no curved wall reads
 *   exactly as before (version 1).
 *
 * C23 · A plan that is part of a larger building (CNT-6, lab EL-4, R-10, S-3, EL-17, AC-7)
 *   A wall MAY be `separating`: a party wall, or a wall between a home and the building's common
 *   parts. A door through it into another home is refused as a route; one into a common part is a
 *   front door. A wall MAY state what lies `beyond` it where no room is drawn on one side, along
 *   whatever stretch of it has a room on one side only (MSG-13): `outside`, a `common` part of the
 *   building that is not drawn, a `neighbour`, another home or property, or the `host` building's
 *   circulation (C33). A separating wall
 *   with nothing drawn beyond it and no `beyond` stated is read as one to a common part. A virtual
 *   wall with a room on one side only is an open edge, never a door: its `beyond` says where it
 *   leads, and unstated it leads where the drawing says (the outside, or floor no room claims).
 *   A floor MAY state what lies `above` it (`outside`, `common`, `neighbour`) and `below` it
 *   (`ground`, `outside`, `common`, `neighbour`): a floor with more of the building above it has
 *   no roof, and one with more of it below has no ground slab and is not a ground floor.
 *   A plan MAY name several `buildings`, each an id, a name and the floors that are its own, each
 *   floor in one building at most; each building stacks its own floors and has its own areas and
 *   height. A building MAY state its `pad` (LVL-23): the level of its own ground, in metres from the
 *   plan's datum (the 0 a floor's `elevation` is measured from). Its floors that state no elevation
 *   stack from it, and its ground floor, way out and height are read against it. A plan MAY draw `context`: shapes round it (a neighbour's house, the hall a stand stands
 *   in), each an outline on a floor, with a name and a height. A context shape is never a wall, a
 *   room or a part of any building: it is drawn and is in no measure, check or count. All optional
 *   and never defaulted (version 1): a plan that states none reads exactly as before.
 *   SHT-44: a context shape MAY state its `base`, how far its building goes below the ground, and
 *   its `footing`, how far below the ground its foundations reach; a wall MAY state its
 *   `underpinning`, how far below its foot it is carried down. In metres, drawn only (a section
 *   cuts them), in no measure, check or count; optional and never defaulted (version 1).
 *   Reopened by LVL-33: a building MAY be made of volumetric modules, boxes made in a factory. A
 *   plan MAY hold `moduleTypes`, each a box's outside `width` (across its own x) and `length`
 *   (along its own y), its `height` from the underside of its floor to the top of its ceiling,
 *   the thickness of its own walls, floor and ceiling (`wallThickness`, `floorThickness`,
 *   `ceilingThickness`), all in metres, and MAY state its `joint`, the gap it keeps from the next
 *   module. A plan MAY hold `modules`, each one box of a type it names: `at` is its middle on the
 *   plan, `turn` turns it counter-clockwise about it in degrees, and it stands on its `floor`
 *   (C5), its underside at that floor's level; modules stack by standing on the floors above. A
 *   module is a part of its own, never a wall, a room or a fixture: its walls are its own, so two
 *   side by side keep two walls and the joint between them is a gap, never a wall and never floor
 *   area. Its gross area is its outside footprint and its net area the floor inside its walls. A
 *   module whose type the plan does not hold is left out and said, never refused. Optional and
 *   never defaulted: a plan with none reads exactly as before (version 1).
 *
 * C24 · Named wall, door and window types, and room finishes (CNT-15)
 *   A plan MAY hold a short list of named types in `types`: `walls` (each a name, and any of a
 *   thickness, a height rule, a kind, whether it is glazed and a material), `doors` and `windows`
 *   (a name, and any of a width, a height, a window's sill, a kind (C20), the part that opens, whether
 *   it is glazed and a material). A wall names its type in `wallType`, a door in `doorType` and a
 *   window in `windowType`, by id. A value the part states itself wins over its type's: the type
 *   fills only what the part leaves out, and the reading records which in `typed`, which is never
 *   written back (`statedWall`, `statedOpening`), so one change to a type changes every part that
 *   takes it. A type's height is metres, or `floor`: as high as a wall on its floor that states none
 *   (C5, LVL-6). `types.defaults` names the type a wall of each kind, a door or a window takes when
 *   it names none: the template an office keeps. A dividing line takes no type. A room or a zone
 *   (CNT-8) MAY name its `finishes`: floor, walls, ceiling and skirting, by the person's own names;
 *   a zone's finish is its part of its room. Reopened by CNT-51: `skirting` MAY be `false`, no
 *   skirting, measured as none; `faces` MAY finish one wall's face in the room other than its walls
 *   (a wall id and a finish); `bands` MAY lay a finish `height` metres high from `from` metres above
 *   the floor on every face of the room, on one wall's face (`wall`) or behind an item (`behind`)
 *   over the length of its back, from the item's top unless `from` says. A band and a face take
 *   their area off the room's walls finish. Grid checks no finish and no material. An id a part
 *   names that no type has is said and read as no type, never refused. Optional and never
 *   defaulted: a plan with none reads exactly as before (version 1).
 *
 *   Reopened by SHT-70: the types drive the drawing. A wall is hatched on the plans by its own
 *   build-up's chief material (C35) when it names one, else by its type's `material`, else by its
 *   type's build-up's chief material; the plan's materials keep their order (the types' own
 *   materials first, then the build-ups'), so a material keeps its hatch on every floor and on
 *   the construction set's wall types sheet, which draws each type with the hatch the plans give
 *   it. Nothing is added to the file: a plan reads as before, and only a wall whose type states no
 *   material and whose build-up does is newly hatched (version 1).
 *
 * C25 · Columns and a structural grid (CNT-16, lab EL-6)
 *   A plan MAY hold `columns`: each a thing of its own, never a wall, a room or a fixture. A column
 *   is `square` or `round`; `width` is a square column's side along its own x and a round one's
 *   diameter, and `depth` a square column's side along its own y (unstated, as wide: a square; a
 *   round column states none). `at` is its middle on the plan and `turn` turns a square column
 *   counter-clockwise about it, in degrees. It stands on its `floor` (C5) and MAY rise `through`
 *   floors above it as a wall does (C19): one column, shared by those floors. `height` is how high
 *   it stands above the floor it rises through; unstated, it rises to that floor's storey height.
 *   The room a column stands in is found from the outlines (the smallest room on its floor whose
 *   floor holds its middle, zones aside), never named, and the floor it covers there is taken off
 *   that room's area.
 *   A plan MAY hold `grids`: each a named structural grid, its lines set out from `origin` and
 *   turned by `turn` (degrees, counter-clockwise): `x` lines, which run along the grid's y, each
 *   `spacing` metres past the one before it, and `y` lines, which run along its x. A set's
 *   `names` name its lines in order, one each; unstated, x lines are numbered 1, 2, 3 and y lines
 *   lettered A, B, C. A grid is drawn on the `floors` it names (unstated, every floor) with its
 *   names and the spacing between its lines, and is in no measure or check. All optional and
 *   never defaulted (version 1): a plan that states none reads exactly as before.
 *   WRT-83: a grid MAY be radial, stating `polar` with its first ring's `radius`. Its `origin` is
 *   then its centre; its `x` lines are rays out from it, the first at `turn` degrees and each
 *   `spacing` degrees counter-clockwise past the one before, less than a full turn in all,
 *   numbered 1, 2, 3; its `y` lines are rings round it, the first `radius` metres out and each
 *   `spacing` metres past the one before, lettered A, B, C. It is drawn and named as a straight
 *   grid is. A grid with no `polar` reads exactly as before.
 *   SHT-42: a set of a grid's lines MAY carry downstand beams (`beam`): `depth` metres down from
 *   the underside of the slab or flat roof over the floor, `width` across, on the `lines` it names
 *   (unstated, every line of the set) and under the ceilings of the `floors` it names (unstated,
 *   the grid's). A beam runs along its line from the first line across it to the last (a ray from
 *   the first ring to the last, a ring from the first ray to the last), is drawn in section and
 *   is the soffit a room's clear height is measured to. A floor or a room MAY keep a services
 *   zone (`servicesZone`), metres under that underside. A set with no `beam` reads as before.
 *   Reopened by SHT-73: structure as it is drawn for the engineer, never sized or worked out. A
 *   wall MAY state `loadBearing: true`: it carries load, and the plans draw its cut hatched apart
 *   from the partitions. A plan MAY hold `structure`, with any of: `beams`, each a beam from
 *   `from` to `to` on the plan under the ceiling of its `floor` (C5), drawn `width` metres wide
 *   (unstated, the tolerance table's `beamWidth`) and dashed as what lies over the cut; `spans`,
 *   each the way the slab a floor stands on spans (`way`: `north-south` or `east-west`, read from
 *   the north the plan states, else the top of the drawing; or degrees counter-clockwise from the
 *   plan's x), over the panels it names: its `outline`, else its `rooms` by id, else every room
 *   of its `floor` that is not outdoor, each panel drawn with one arrow along that way; and
 *   `foundations`, each a foundation's `outline`, drawn dashed on its `floor`, unstated the
 *   lowest. A grid line's beam (SHT-42) is drawn dashed too. These are drawn only: no size, load
 *   or reinforcement is stated, worked out or checked, and none is in any measure. An id a span
 *   names that is no room of its floor is read as nothing, never refused. All optional and never
 *   defaulted (version 1): a plan that states none reads exactly as before.
 *
 * C26 · Outdoor space, roofed or open (CNT-7, lab EL-8, EL-18, R-8)
 *   A room MAY be an outdoor space: `outdoor` names its kind (`OUTDOOR_KINDS`: a garden, a
 *   courtyard, a terrace, a balcony, a light well, a porch, a carport, or `other`; `true` is one of
 *   no named kind), and `roofed` says whether a roof covers it. Unstated, a porch and a carport are
 *   roofed and every other kind is open (`outdoorRoofed`); `roofed` on a room that is not outdoor
 *   is read as nothing. An outdoor space is drawn and measured as a room, and to the building it is
 *   the outside: it is in no net, gross internal or gross external area but listed apart, weighted
 *   only by an area rule the caller states; it needs no door and no route; a wall between it and a
 *   room faces outside; and a wall that bounds outdoor space and no room (a fence, a parapet, the
 *   plot's edge drawn as a line) is no part of the building: it adds no area and sets no storey
 *   height. A route may pass through it: a door onto it is a way out when the space leads on to the
 *   outside. An outdoor space on the lowest level stands on the ground, with no slab, and only a
 *   roofed one has a roof. Its `use`, when stated, is kept, and no check reads it. Optional and
 *   never defaulted: a plan with none reads exactly as before (version 1).
 *   WRT-76: an outdoor space's edges are its own walls. A virtual wall with outdoor space on its
 *   one side is an open edge. A wall MAY state `railing` to draw it as a line in plan. A solid
 *   wall below the plan cut is drawn in outline.
 *   SHT-60: a railing MAY state `guard`, the kind of guard it is (`GUARD_KINDS`: `rail`, `glass`
 *   or `solid`); a wall stating it is a railing. Unstated, a railing is a rail. Sections and
 *   facades draw it as a guard of that kind, as high as the wall, never as a wall.

 *
 * C29 · Parking bays and ramps (CNT-19, lab EL-11)
 *   A plan MAY hold `bays`: each a parking bay, a thing of its own, never a room or a wall. `at` is
 *   its middle on the plan, `width` its size across (side to side) and `length` its size along
 *   (the way a car drives in), in metres; unturned its length runs along the plan's y, and `turn`
 *   turns it counter-clockwise about its middle, in degrees. `number` is the bay's own number as
 *   marked (text: `12`, `B1-07`). It stands on its `floor` (C5). Bays are counted per floor; a bay
 *   takes nothing off a room's area, and two bays of one floor may not share a number.
 *   A plan MAY hold `ramps`: each a way for vehicles between two floors, stated once across them
 *   as a stair is: `from` and `to` are the floors it joins (either may be the higher), `width` its
 *   width across its middle line, and `run` that middle line on the plan, from its edge on `from`
 *   to its edge on `to` (a straight ramp may say `start` and `end` instead); each point between is
 *   a turn. The two levels it joins are the floors' levels in metres (C5) and its slope, in
 *   percent (metres of rise per 100 metres along its run), is worked out from them. `slope` MAY
 *   state the slope the design means, also in percent; Grid keeps it and says when the levels and
 *   the run give another. LVL-45: `profile` MAY state how it climbs: its stretches from its edge
 *   on `from` along the run, each with its `slope` in percent and its `length` in metres along the
 *   run; one stretch MAY leave its length out, and Grid works it out from the rise the others
 *   leave. The floors at its ends are level, so its grade changes there by its first and last
 *   stretch's slope. A ramp MAY state `use` (CMD-107): `vehicle` (as one that states none),
 *   `pedestrian` or `shared`; a pedestrian or shared ramp is a way through for people, as a stair is,
 *   joining the rooms its two ends stand in. A ramp opens the slab of its upper floor over it. Whether a car can turn
 *   into a bay or up a ramp is a swept-path check these make possible and Grid does not make. All
 *   optional and never defaulted (version 1): a plan that states none reads exactly as before.
 *
 * C30 · A library of fixtures, furniture and typical rooms, placed by name (CNT-20)
 *   An item's kind is one the kinds registry holds (`geometry/itemKinds.ts`): Grid's fixtures
 *   (`FIXTURE_KINDS`), its furniture (`FURNITURE_KINDS`, which takes no free floor: it can be
 *   moved) or a kind another program registers. An item MAY name a library entry in `library`,
 *   by name; the entry fills what the item leaves out, its `kind`, `size`, `height`, `clearance`,
 *   `clearSides` and `label`, and the reading records which in `fromLibrary`, which is never written back
 *   (`statedItem`). The entry is the plan's own, in its top-level `library` (each `name`, `kind`,
 *   `size`, `height`, and any of `clearance`, `clearSides` (CNT-66), `label` and `source`), else Grid's built-in one
 *   (`library/builtIn.ts`), whose sizes never change once released. An office's entry is copied
 *   into the plan's `library` when an item is placed from it, so the plan reads the same without
 *   the office's folder. An item MAY state `clearance`: metres of clear floor it keeps in front of
 *   it, as wide as it is, and (CNT-47) `clearSides`, the same behind it and at its left and
 *   right. A name no entry has fills nothing and is said, never refused. Optional and never
 *   defaulted: a plan with none reads exactly as before (version 1).
 *
 * C31 · A trace image under the plan (HND-10, lab AU2, WR-13, AE-11)
 *   `referenceImage` is a scan, photo or sketch to trace over. Its `path` starts from the project
 *   folder, stays inside it and ends in `.png`, `.jpg`, `.jpeg` or `.pdf` (VEW-67: a PDF's
 *   `page`, the first unstated, whose largest raster image is the picture). Its pixels run from its
 *   top-left corner with y down; `at` is the point of the plan that corner lies on ([0, 0]
 *   unstated), `rotation` turns it about that corner, in degrees counter-clockwise (0 unstated),
 *   and its scale is metres per pixel: stated as `scale`, or set from two points on it and the
 *   length between them on the building (`calibration`), never both. Pixel (u, v) lies at
 *   `at + turn(rotation)(u·scale, -v·scale)`. With neither it has no scale, and is drawn at one
 *   centimetre a pixel and said to be unscaled. It lies under one floor: `floor`, else the lowest,
 *   the floor a picture draws when none is asked for. It is drawn under that floor's plan in the pictures an agent gets, and is
 *   in no measure, check, export or sheet. All optional and never defaulted: a plan that states
 *   only `path` reads as before (version 1).
 *
 * C32 · Grid's words in any language, kept in the plan (MSG-24)
 *   `display.language` MAY name any language by a BCP-47 tag (`de`, `pt-BR`), read as its primary
 *   subtag in lower case (`pt`). `display.words` MAY give the plan's own words for Grid's keys:
 *   a map from a language, as that subtag and never `en`, to a map from a key of Grid's messages
 *   (`messages/en.ts`) to its wording in the language, with exactly the English key's named
 *   placeholders and keeping to the text rule. Grid writes a key in a language from the plan's
 *   word, else from the file it ships for the language (`es.ts`), else in English. A word the
 *   reader cannot take is left out on its own, with a reading line, and the English is said. The
 *   decimal mark is the display's (`decimal`), never the words'; room names are never words.
 *   Optional and never defaulted: a plan with none reads exactly as before (version 1).
 *
 * C33 · A tenancy's door into the host building's circulation (LVL-32)
 *   A wall's `beyond` (C23) MAY be `host`: the door, doorless opening or open side through it
 *   leads into the circulation of the building that hosts this one (a corridor, a lobby, a
 *   protected stair the plan does not draw). It is read as a `common` part, a way on and never an
 *   exit, and every answer that rests on it says it was taken as the host's circulation. A named
 *   host building is not stated. Optional and never defaulted (version 1).
 *
 * C34 · Typical floors and unit types, kept linked (LVL-37)
 *   A plan MAY name typical floors in `floorTypes`: each an id, a name and the `floors` that are
 *   copies of one another, by id, and MAY name `rooms` of its first floor: then only those rooms
 *   are typical (a core), with their walls, openings and fixtures. A plan MAY name unit types in
 *   `unitTypes`: each an id, a name and its `placements`, each an id, its floor and its `rooms`
 *   by id, and `mirror` (`east-west` or `north-south`) when it is the first placement's mirror
 *   image. The parts themselves stay in the plan's lists as they are, every copy whole: the types
 *   only say which parts are copies of which. Two parts on two floors of a type are copies when
 *   they stand in the same place; on two placements of a unit, when one stands where the other
 *   does carried from the box round its rooms' walls to the other's (and mirrored in it). A change
 *   to a part is made to each of its copies (`geometry/linked.ts`); a part a type lists as `own`
 *   has no copies, so a copy may differ on purpose, and a copy changed apart is no copy any more.
 *   Ids a type names that are no floor, room or part are left out, never refused. Optional and
 *   never defaulted: a plan with none reads and changes exactly as before (version 1).
 *
 * C35 · Build-ups a plan states, layer by layer (SHT-65)
 *   A plan MAY hold named `buildUps`: each an id, a name and its `layers` in order, each a
 *   `material` by the person's own name, a `thickness` in metres and MAY state its `kind`
 *   (`solid`, unstated; `cavity`, `insulation`, `screed`, `covering` or `membrane`). A wall's
 *   layers run from its outside face in, a slab's and a roof's from the top down. Only a membrane
 *   MAY be 0 thick. A wall names one in `buildUp`, else takes its wall type's (`buildUp` on a type,
 *   C24); a floor names the build-up of the slab it stands on in `slabBuildUp` and of the roof over
 *   it in `roofBuildUp`. Nothing is filled in from a build-up: the part's own thickness (a wall's,
 *   a floor's `slab`, else Grid's) is the one drawn and stacked, the layers are drawn as their
 *   shares of it, and the check says when the two disagree. The take-off measures each layer at
 *   its own thickness. An id no build-up has is said and read as none, never refused. Optional and
 *   never defaulted: a plan with none reads exactly as before (version 1).
 *
 *   Reopened by SHT-70: a build-up's chief material is its thickest solid layer's (a layer that
 *   states no kind is solid), else its thickest layer's; the first of two as thick wins. It is
 *   the hatch of the walls made of it (C24). The build-ups walls, slabs and roofs name are the
 *   plan's wall, floor and roof types: the construction set draws each to scale, layer by layer
 *   (the wall types sheet), and draws the layers where the plan's parts meet (the details). Grid
 *   ships three neutral examples of the format, named as examples (`EXAMPLE_BUILD_UPS`), and no
 *   country's build-ups. Nothing is added to the file (version 1).
 *
 * C36 · A sloping ceiling (LVL-57)
 *   A room's `ceiling` MAY state its `slope`: two or three marks, each a point on the plan (C4)
 *   `at` and the ceiling's `height` there in metres from the room's floor. Two marks: the ceiling
 *   rises steadily from the first's height to the second's along the line between them and is
 *   level square to it. Three: the plane through them. The marks stand `ceilingSlopeSpread`
 *   apart, a third that far off the other two's line. The ceiling is the slope, never higher than
 *   the room's stated `height` (a flat top) and never higher than the roof its floor states; it
 *   is not cut to the storey's clear height, as a stated height is not. Lowered zones (LVL-4) stay
 *   under it. Where the slope reaches the floor the room has no air. Optional and never defaulted,
 *   so a plan with none reads exactly as before (version 1).
 *
 * C37 · Ellipse and free-curve walls (ARE-133)
 *   A wall MAY be part of an ellipse, `ellipse`: its `centre`, its two `radii` (the first along
 *   the direction `turn` degrees counter-clockwise from +X, the second across it), and the angles
 *   `from` and `to` it starts and ends at, in degrees, the ellipse's own parameter: a point is the
 *   centre plus `cos t` of the first radius and `sin t` of the second, as a CAD ellipse is written.
 *   It runs counter-clockwise when `to` is more than `from`; 360 apart is a whole ellipse. `start`
 *   and `end` must be where the angles put them (`wall/curve-ends-apart`). A wall MAY instead be
 *   a smooth curve, `spline`, from `start` `through` its points to `end` (smooth all round when
 *   `start` and `end` are one point), or a CAD polyline, `polyline`, from `start` `through` its
 *   points to `end`, one `bulges` value per piece (0 straight, 1 a half circle, the tangent of a
 *   quarter of the piece's turn, negative clockwise). At most one of `arc`, `ellipse`, `spline`
 *   and `polyline` on a wall, and none with `face`. The reading (`geometry/freeCurves.ts`) follows
 *   each with tangent arcs (C21) within `freeCurveFit` of the true curve, as walls `<id>.1`,
 *   `<id>.2`, ... from its start, and the rooms, openings and finishes that name the wall name
 *   those; the file keeps the wall as stated. C1 and C2 hold along the curve. Optional and never
 *   defaulted, so a plan with none reads exactly as before (version 1).
 *
 * C38 · The plan's own colours for a field (VEW-139)
 *   A plan MAY keep `palettes`: each names a `field`, a field of Grid's or a fact of the person's
 *   as `grid_fields` names it, and its `colours`, a map from each value of the field, as its words
 *   are written, to a colour as a hex code (`#rrggbb`). A picture coloured by that field draws
 *   each value the palette names in its colour, values and fields matched in any letter case; a
 *   value it leaves out keeps Grid's own colour, and colours a call gives in its place are used
 *   instead. One palette a field. A list that cannot be read is read as unstated, never refused.
 *   Optional and never defaulted: a plan with none draws exactly as before (version 1).
 *
 * C39 · Stages of the work, kept in the plan (CMD-82, CMD-138)
 *   A plan MAY list the stages its work is done in, in `stages`, in the order they are done: each
 *   an `id`, a `name`, the days it `start`s and `end`s (`YYYY-MM-DD`) when known, and the walls,
 *   openings and rooms it `builds` and `removes`, by id. Built on C16, never beside it: a part no
 *   stage names keeps its phase as the first stage's work (no phase or `existing` stands from the
 *   start and stays, `demolished` is taken out in the first stage, `new` is built in it), and an
 *   opening stands only while its wall does. A part is built in one stage and taken out in one at
 *   most, never before it is built; the stage reading refuses one that is not. Seen from one stage,
 *   the plan is read with that stage's work as its phases. Two stages with one id, a day that is no
 *   day and a stage that ends before it starts are refused; ids a stage names that are no wall,
 *   opening or room are said and read as nothing, never refused. Optional and never defaulted: a
 *   plan with none reads exactly as before (version 1).
 *
 * C40 · A new wall that names the wall it replaces (CMD-139)
 *   A new wall (C16) MAY state `replaces`: the id of the wall it takes the place of, one that
 *   stands before the work and is demolished. The pair it states is read before any pairing by
 *   place: where the two stand in one place (CMD-88's reading), the wall is rebuilt there and what
 *   stands against it stands before and after the work; where they do not, the old wall is taken
 *   down and the new one replaces it, and a comparison of the work reads them as one wall. A
 *   `replaces` that names no wall, the wall itself, a new wall or a wall another wall already
 *   names, or one stated on a wall that is not new, is an error; one naming a wall that stays
 *   (existing) is a warning. Optional and never defaulted: a plan with none reads exactly as
 *   before (version 1).
 *
 * C47 · Sheet settings in the plan file (SHT-66)
 *   A plan MAY keep `sheets`, the settings of its construction set, versioned with the design:
 *   the `template` (`iso`: A sizes, metric, sheets numbered `A-01`; `us`: ANSI sizes, feet and
 *   inches, `A-101`), the `paper`, the `scales` of plans, elevations and sections (N in 1:N),
 *   whether plans carry a `north` arrow, which `dimensions` the plans carry (`overall`, `rooms`),
 *   which `schedules` the set prints (`doors-windows`, `rooms`), and the title block's `status`,
 *   `drawnBy` and `checkedBy`. A field the plan leaves out is taken from the words file beside the
 *   plan (`<plan>.sheet.json`), then from the project's `firm-standards.json`, then from the
 *   template; a field the plan states wins over both. The settings change no geometry and no
 *   figure. One that cannot be read is read as unstated. Optional and never defaulted: a plan
 *   with none reads exactly as before (version 1).
 *
 * C48 · Accepted design choices (QAR-23)
 *   A plan MAY list, in `accepted`, the design findings its person keeps on purpose: each the
 *   `code` of the finding, `where` it is (the id of the room, floor, wall or opening it names, or
 *   an edge of the plot's boundary as `edge:<number>` or `edge:<way it faces>`) and the `reason`,
 *   in the person's words. `grid ci` reports a design finding that matches one as accepted, with
 *   its reason, and it does not fail: a set-back kept short (`plan/setback-short`), a building over
 *   its boundary (`plan/over-boundary`), a room or floor reached by choice from no entrance
 *   (`room/no-route-out`, `room/no-route-to-door-out`, `room/no-door`, `floor/no-exit`,
 *   `floor/no-stair`). A contradiction (a chain that does not add up, an open wall junction, an
 *   opening past its wall) is never a choice: listed, it still fails, and `grid ci` says it
 *   cannot be accepted. An entry is a note about the plan: it changes no geometry, no drawing and
 *   no figure, and one matching no finding accepts nothing. An entry that cannot be read is left
 *   out on its own. Optional and never defaulted: a plan with none reads exactly as before
 *   (version 1).
 *
 * C49 · Section cuts kept in the plan (SHT-71)
 *   A plan MAY state its `sections`: each a `name` (one to three letters or digits, as a section
 *   is lettered: A, B, C), the line it is cut along, `from` one point of the plan (C4) `to`
 *   another, and the side it is `looking` at, `left` or `right` of that line walking from `from`
 *   to `to` (`left` when unstated). The sheets and the construction set cut their sections there,
 *   in that order, and every floor's plan marks them. With none stated Grid chooses its own: one
 *   along each wing of the building through its largest room, one across the stair along its
 *   flight when it has one, at least two in all, each moved off any wall that runs along it, and
 *   it gives the cuts it chose in the plan's own form, to copy into the plan and move. A cut
 *   that misses the building is drawn as one that cuts nothing, and said. They change no
 *   geometry and no figure. An entry that cannot be read is left out on its own. Optional and
 *   never defaulted: a plan with none reads exactly as before (version 1).
 *
 * C50 · Roof drainage (SHT-69)
 *   A floor's roof (LVL-6) MAY state its `drainage`: the `gutters`, by the sides of the drawing
 *   (C4: north, east, south, west) whose eaves carry one, and the `downpipes`, each a point of the
 *   plan (C4) where one drops. A gutter runs along every eaves line of the roof that faces its
 *   side; a side with no eaves carries none, and the roof plan says so. A downpipe is drawn where
 *   it is stated. They are drawn on the roof plan only: no area, no check and no export reads
 *   them, and nothing is placed or sized from them. The site's levels are C7's `site.spotLevels`,
 *   so this adds none. Optional and never defaulted: a roof with none reads exactly as before
 *   (version 1).
 *
 * C51 · The model's own drawings, in viewports on the construction set (SHT-70)
 *   A plan MAY hold `viewports`: drawings of its author's own, each an `id`, a `title`, the
 *   `sheet` family of the construction set it is printed with (`details` when unstated), its
 *   `scale` (N in 1:N), its `width` and `height` in metres, and its `paths` and `notes`. A path
 *   is SVG path data (`d`) in metres in the viewport's own frame: x to the right and y up from
 *   its bottom left corner, as the plan's own axes run (C4); it MAY name its `weight`, one of the
 *   set's four pens (`cut`, `medium`, `fine`, `finest`; `fine` when unstated), and be `dashed`.
 *   A note is a line of text whose start is `at`, a point of the same frame. The set prints each
 *   viewport true to its scale with its title and scale under it, on a page of its family after
 *   the family's own, and clips it to its frame: what falls outside is left off and the sheet's
 *   report says so. That is the one check made: nothing is measured, checked or exported from a
 *   viewport, and it changes no geometry. An entry that cannot be read is left out on its own.
 *   Optional and never defaulted: a plan with none reads exactly as before (version 1).
 */
import { z } from 'zod'
import { SheetSettingsSchema } from './sheet'
import { limit, tolerance } from '../geometry/tolerances'
import { BOUNDARY_MAX, PARTS_MAX, PROPERTIES_MAX, textProblem, type TextKind } from './planText'
import { isOutsideGuid } from './identity'
import { factKey } from './facts'
import { ServesSchema } from './serves'
import { placeProblem } from './places'
import { inRoofFrame, roofFrame, roofTop, type RoofFrame } from './roofFrame'
import { en } from '../messages/en'
import { readLanguage } from '../messages/languages'
import { roomUseOfLabel } from '../messages/uses'
import { english, name as saidName, said } from '../messages/say'
import { ringProblem } from '../geometry/ring'
import { MAT_KINDS } from './units'
import { builtInItem } from '../library/builtIn'

export * from './planText'
export * from './facts'
export * from './identity'

/**
 * The error `parseFloorPlan` throws and one problem it lists. Callers take them from here and
 * never import the schema library themselves, so they always meet the copy the schema uses.
 */
export { ZodError as PlanSchemaError } from 'zod'
export type { ZodIssue as PlanSchemaIssue } from 'zod'

/**
 * A name, an id or a path from the plan (MSG-9): one line, no control or direction characters,
 * no lone half of a character pair, and no longer than its limit (`planText.ts`). A refusal
 * names the part and the limit, never the text.
 */
/** MSG-24 (C32): a language as `readLanguage` writes it, its primary subtag in lower case. */
const LANGUAGE_TAG = /^[a-z]{2,3}$/

export const text = (kind: TextKind) =>
  z.string().superRefine((value, ctx) => {
    const problem = textProblem(value, kind)
    if (problem !== null) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem })
  })

/** COD-3: a place, by a name or a code on Grid's list. A refusal names the field and the rule, never the text. */
const placeText = () =>
  z.string().superRefine((value, ctx) => {
    const problem = textProblem(value, 'name') ?? placeProblem(value)
    if (problem !== null) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem })
  })

/** A list of parts, at most `PARTS_MAX` long (MSG-9). */
const parts = <T extends z.ZodTypeAny>(item: T, noun: string) =>
  z.array(item).superRefine((list, ctx) => {
    if (list.length <= PARTS_MAX) return
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `has ${list.length.toLocaleString('en-US')} entries; a plan may have at most ${PARTS_MAX.toLocaleString('en-US')} ${noun}`,
    })
  })

/**
 * Every number in a plan is finite (MSG-15). JSON reads a number too large to hold,
 * such as 1e400, as infinity; `z.number()` alone would accept it, and every area and export
 * built on it would hold "Infinity". How large a finite number may be is the geometry's
 * question (`largest` in `geometry/tolerances.ts`), not the schema's.
 */
const finite = (): z.ZodNumber =>
  z.number().finite({ message: 'Expected a finite number: this one is too large to hold and reads as infinity' })

// Coordinate pair [x, y] in meters (floor plan space, see C4)
const Vec2 = z.tuple([finite(), finite()])

/**
 * CNT-9 (C9): facts of the person's own, by name: text (one line, at most a name's length), a
 * finite number, or true or false. A name is one line and not blank; two names one part carries
 * may not differ only in capitals, spaces, dashes or underscores (`factKey`), and a part carries
 * at most `PROPERTIES_MAX`. A fact the schema refuses is left out on its own, not with the others
 * (`readParts.ts`). Grid checks nothing against a fact.
 */
export const PropertiesSchema = z
  .record(
    text('name').pipe(z.string().refine((name) => name.trim().length > 0, { message: 'is blank: a fact needs a name' })),
    z.union([text('name').pipe(z.string().min(1)), finite(), z.boolean()]),
  )
  .superRefine((facts, ctx) => {
    const names = Object.keys(facts)
    if (names.length > PROPERTIES_MAX) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `has ${names.length.toLocaleString('en-US')} facts; one part may carry at most ${PROPERTIES_MAX}` })
      return
    }
    const seen = new Map<string, string>()
    for (const name of names) {
      const key = factKey(name)
      const first = seen.get(key)
      if (first === undefined) seen.set(key, name)
      else ctx.addIssue({ code: z.ZodIssueCode.custom, path: [name], message: 'names the same fact as another name on this part, in other capitals or spaces' })
    }
  })

/**
 * CNT-59 (C9): what another tool calls the part: its GlobalId (IFC's 22-character form or a
 * UUID), its name and its tag, each optional, kept from an import and written into the IFC and
 * the DXF in place of Grid's own. Strict, so a misspelt field is named. Grid's id stays the id.
 */
export const IdentitySchema = z
  .object({
    guid: text('id').pipe(z.string().refine(isOutsideGuid, { message: 'is not a GlobalId: give IFC\'s 22-character form or a UUID' })).optional(),
    name: text('name').pipe(z.string().min(1)).optional(),
    tag: text('id').pipe(z.string().min(1)).optional(),
  })
  .strict()

/** C5: the floor an entity belongs to when it does not name one. */
export const DEFAULT_FLOOR_ID = 'ground'

/**
 * CNT-5: what kind of building the plan is, or a floor of it is (`Floor.building`). A figure
 * check runs only in the kinds of building its figures were read for (`packages/rules`). One
 * kind for each, in Grid's own words (`BUILDING_TYPE_TEXT`); a building of mixed use says so
 * floor by floor.
 */
export const BUILDING_TYPES = [
  'home',
  'office',
  'shop',
  'food',
  'hotel',
  'school',
  'health',
  'sport',
  'assembly',
  'industry',
  'warehouse',
  'parking',
  // CMD-121: a ship, a boat or another vessel.
  'vessel',
  // CNT-40: a block of flats (the home figures cover it), stations and terminals, museums, galleries,
  // libraries and theatres, labs and cleanrooms, and prisons and police custody.
  'flats',
  'transport',
  'culture',
  'lab',
  'custody',
  'other',
] as const

export const BuildingTypeSchema = z.enum(BUILDING_TYPES)

export type BuildingType = z.infer<typeof BuildingTypeSchema>

/** Each kind of building as a sentence names it, with its article: "this plan is an office" (MSG-11: `check.building.*`, in English). */
export const BUILDING_TYPE_TEXT: Readonly<Record<BuildingType, string>> = Object.fromEntries(
  BUILDING_TYPES.map((type) => [type, en[`check.building.${type}`]])
) as Record<BuildingType, string>

/**
 * CNT-40: words for a kind of building that plainly mean one (`hospital` is `health`, `apartments`
 * `flats`), folded as `foldUseWord` folds them. A kind written as one of these, or in other capitals,
 * is read as the kind; any other word is left as it is, for the schema to refuse.
 */
export const BUILDING_WORDS: Readonly<Record<string, BuildingType>> = {
  house: 'home', dwelling: 'home', residence: 'home', residential: 'home',
  flat: 'flats', apartment: 'flats', apartments: 'flats', maisonette: 'flats', maisonettes: 'flats',
  blockofflats: 'flats', studenthousing: 'flats', studentresidence: 'flats', hallsofresidence: 'flats', coliving: 'flats',
  hospital: 'health', clinic: 'health', surgery: 'health', carehome: 'health', hospice: 'health', medical: 'health', healthcare: 'health',
  station: 'transport', terminal: 'transport', airport: 'transport', metro: 'transport', railway: 'transport', train: 'transport',
  trainstation: 'transport', busstation: 'transport', port: 'transport',
  museum: 'culture', gallery: 'culture', library: 'culture', theatre: 'culture', theater: 'culture', cinema: 'culture',
  concerthall: 'culture', cultural: 'culture',
  laboratory: 'lab', laboratories: 'lab', labs: 'lab', cleanroom: 'lab', research: 'lab',
  prison: 'custody', jail: 'custody', police: 'custody', policestation: 'custody', courthouse: 'custody',
  restaurant: 'food', cafe: 'food', bar: 'food', pub: 'food',
  nursery: 'school', kindergarten: 'school', college: 'school', university: 'school',
  gym: 'sport', stadium: 'sport', church: 'assembly', cathedral: 'assembly', factory: 'industry', workshop: 'industry',
  garage: 'parking', carpark: 'parking',
  ship: 'vessel', boat: 'vessel', ferry: 'vessel', yacht: 'vessel', liner: 'vessel', cruiseship: 'vessel',
}

/**
 * A kind of building as Grid reads it (CNT-40): one of `BUILDING_TYPES` in any capitals, or a word that
 * plainly means one (`BUILDING_WORDS`), so `Hospital` is `health` and `apartments` is `flats`. Anything
 * else is left as it is.
 */
export function readBuilding(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const lower = value.trim().toLowerCase()
  if ((BUILDING_TYPES as readonly string[]).includes(lower)) return lower
  const folded = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
  return Object.hasOwn(BUILDING_WORDS, folded) ? BUILDING_WORDS[folded] : value
}

/** The four sides of the drawing: north is +Y (C4). */
export const COMPASS_SIDES = ['north', 'east', 'south', 'west'] as const

/** LVL-6: the shapes a roof over a floor can take. */
export const ROOF_SHAPES = ['flat', 'mono-pitch', 'gable', 'hip'] as const

/** LVL-6: the two ways a gable's ridge can run, along the sides of the drawing (C4). */
export const RIDGE_RUNS = ['east-west', 'north-south'] as const

/**
 * LVL-6: a window in the roof's slope. `at` is its middle on the plan (C4); `width` runs along the
 * slope's eaves and `length` up the slope, both measured on the slope, as a rooflight's size is
 * given. It lies in one plane of the roof, wholly inside the roof.
 */
export const RooflightSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  at: Vec2,
  width: finite().positive(),
  length: finite().positive(),
})

/** LVL-20: the two shapes of dormer: a flat-roofed box, or one with a small gable roof of its own. */
export const DORMER_SHAPES = ['box', 'gable'] as const

/**
 * LVL-20: a dormer standing out of one slope of the roof. `at` is the middle of its front on the
 * plan (C4) and `width` its front's width, along the slope's eaves. `height` is metres above the
 * floor's level: a box dormer's flat ceiling, the top of a gable dormer's sides, from which its own
 * two slopes rise at its `pitch` (unstated, the roof's) to its ridge. `depth` is metres on plan from
 * its front up the slope; unstated, the dormer runs back until it meets the roof.
 */
export const DormerSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  shape: z.enum(DORMER_SHAPES),
  at: Vec2,
  width: finite().positive(),
  height: finite().positive(),
  depth: finite().positive().optional(),
  pitch: finite().gt(0).lt(90).optional(),
})

/** LVL-29: the parts a roof may have on its sides: a level slab, or a row of blades. */
export const ROOF_PART_KINDS = ['canopy', 'brise-soleil'] as const

/**
 * LVL-29: how far a roof runs past its walls, in metres on plan: one figure all round, or one per
 * side of the roof's rectangle (north, east, south, west, as the roof frame turns them); a side
 * left out has none. Measured from the outline (the walls' outside faces); the roof's planes carry
 * on over it, so a pitched roof's eaves are lower at the overhang's edge than on the walls.
 */
export const RoofOverhangSchema = z.union([
  finite().nonnegative(),
  z.object({
    north: finite().nonnegative().optional(),
    east: finite().nonnegative().optional(),
    south: finite().nonnegative().optional(),
    west: finite().nonnegative().optional(),
  }),
])

/**
 * LVL-29: a part of the roof standing out from one side of the building: a `canopy`, a level slab,
 * or a `brise-soleil`, a row of `blades` parallel to the side across its depth. `depth` is metres
 * out from the outline on that side; `height` metres above the floor's level to its underside;
 * `width` metres along the side (unstated, the whole side), round `at`, a point on the plan whose
 * place along the side is read (unstated, the side's middle). Its back edge stands on the outline's
 * furthest edge within its width.
 */
export const RoofPartSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  kind: z.enum(ROOF_PART_KINDS),
  side: z.enum(COMPASS_SIDES),
  depth: finite().positive(),
  height: finite().positive(),
  width: finite().positive().optional(),
  at: Vec2.optional(),
  blades: z.number().int().positive().max(PARTS_MAX).optional(),
})

/**
 * BRF-4 (C17): an outline on the plan, its corners in order round it, either way round; a last point
 * on the first closes it. LVL-31: a roof's `over` takes one too.
 */
const outlineRing = () =>
  z
    .array(Vec2)
    .min(3)
    .max(BOUNDARY_MAX)
    .superRefine((points, ctx) => {
      const open = boundaryEdgeCount(points) === points.length ? points : points.slice(0, -1)
      const problem = ringProblem(open.map(([x, y]) => ({ x, y })))
      if (problem !== null) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `is not an outline: ${problem}` })
    })

/** LVL-31: the word `over` takes for a roof over only the part of its floor with nothing above it. */
export const ROOF_OVER_OPEN = ['open'] as const

/**
 * LVL-31: the part of its floor a roof stands over (`geometry/roofCover.ts`): `open`, the part with
 * no floor of a higher level over it; `rooms`, those rooms of the floor and their walls; or
 * `outline`, that outline on the plan. Exactly one of `rooms` and `outline` in the object form.
 */
export const RoofOverSchema = z.union([
  z.enum(ROOF_OVER_OPEN),
  z
    .object({
      rooms: z.array(text('id').pipe(z.string().min(1))).min(1).max(PARTS_MAX).optional(),
      outline: outlineRing().optional(),
    })
    .refine((over) => (over.rooms === undefined) !== (over.outline === undefined), { message: 'needs rooms or outline, one of the two' }),
])

/** LVL-47: the two shapes of vault a roof may raise over a room: a dome, or a barrel vault. */
export const VAULT_SHAPES = ['dome', 'barrel'] as const

/**
 * LVL-47: a vault over one `room` of the roof's floor (`geometry/vaults.ts`); the roof is open
 * under it. Heights are metres above the floor's level, to its underside.
 *
 * - `dome`: round its `centre` (unstated, the middle of the room) with its `radius` (unstated, the
 *   largest circle round that centre inside the room), it springs at `springing` and rises `rise`
 *   to its crown. A `drum`, metres of upright round wall under the springing, raises it off the
 *   roof; unstated `springing` is the roof's eaves plus the drum.
 * - `barrel`: along the room's longer sides, or along its `axis` (as the roof frame turns them), it
 *   springs at `springing` (unstated, the roof's eaves) and rises to its `crown` over the middle.
 */
export const VaultSchema = z
  .object({
    id: text('id').pipe(z.string().min(1)),
    shape: z.enum(VAULT_SHAPES),
    room: text('id').pipe(z.string().min(1)),
    springing: finite().nonnegative().optional(),
    rise: finite().positive().optional(),
    drum: finite().positive().optional(),
    centre: Vec2.optional(),
    radius: finite().positive().optional(),
    crown: finite().positive().optional(),
    axis: z.enum(RIDGE_RUNS).optional(),
  })
  .superRefine((vault, ctx) => {
    const add = (path: string, message: string): void => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })
    const dome = vault.shape === 'dome'
    if (dome && vault.rise === undefined) add('rise', 'is needed on a dome: metres from its springing up to its crown')
    if (!dome && vault.crown === undefined) add('crown', 'is needed on a barrel vault: its underside\'s height over the middle, in metres above the floor\'s level')
    for (const field of ['rise', 'drum', 'centre', 'radius'] as const) if (!dome && vault[field] !== undefined) add(field, 'belongs to a dome')
    for (const field of ['crown', 'axis'] as const) if (dome && vault[field] !== undefined) add(field, 'belongs to a barrel vault')
    if (vault.crown !== undefined && vault.springing !== undefined && !(vault.crown > vault.springing)) add('crown', 'must be higher than the springing: the vault rises from its springing to its crown')
    if (vault.drum !== undefined && vault.springing !== undefined && vault.drum > vault.springing) add('drum', 'must stand on the floor or above it: it is no taller than the springing is high')
  })

/**
 * LVL-47: a tower rising past the roof: its `outline` on the plan (C4), or a round one by its
 * middle `at` and `radius`. Its walls rise from `base` (unstated, the roof's eaves where it stands
 * on the floor's outline, else the floor's level) to `top`, metres above the floor's level, and a
 * pointed `spire` rises that many metres over its top.
 */
export const TowerSchema = z
  .object({
    id: text('id').pipe(z.string().min(1)),
    outline: outlineRing().optional(),
    at: Vec2.optional(),
    radius: finite().positive().optional(),
    base: finite().nonnegative().optional(),
    top: finite().positive(),
    spire: finite().positive().optional(),
  })
  .superRefine((tower, ctx) => {
    const add = (path: string, message: string): void => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })
    if ((tower.outline === undefined) === (tower.at === undefined)) add('outline', 'needs an outline, or at and radius for a round tower, one of the two')
    if (tower.at !== undefined && tower.radius === undefined) add('radius', 'is needed on a round tower: metres from its middle to its outside face')
    if (tower.radius !== undefined && tower.at === undefined) add('radius', 'belongs to a round tower, with its at')
    if (tower.base !== undefined && !(tower.top > tower.base)) add('top', 'must be higher than the base: the tower rises from its base to its top')
  })

/**
 * SHT-69 (C50): a roof's drainage, drawn on the roof plan: the sides of the drawing whose eaves
 * carry a gutter, and the points of the plan where a downpipe drops.
 */
export const RoofDrainageSchema = z
  .object({
    gutters: z.array(z.enum(COMPASS_SIDES)).min(1).max(COMPASS_SIDES.length).optional(),
    downpipes: z.array(Vec2).min(1).max(PARTS_MAX).optional(),
  })
  .superRefine((drainage, ctx) => {
    const sides = drainage.gutters ?? []
    sides.forEach((side, i) => {
      if (sides.indexOf(side) !== i) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['gutters', i], message: english(said('read.roof.drainage.twice')) })
    })
    if (drainage.gutters === undefined && drainage.downpipes === undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['gutters'], message: english(said('read.roof.drainage.none')) })
  })

/**
 * LVL-6: the roof over a floor, as planes its walls and rooms are cut to. Heights are metres
 * above the floor's level, to the roof's underside (the ceiling under it), measured on the lines
 * of the floor's outside walls: the roof's eaves lie along the sides of the smallest rectangle
 * that holds those lines, turned to the floor's longest outside wall.
 *
 * - `flat`: the underside is level at `eaves`.
 * - `mono-pitch`: one plane, from `eaves` on the side opposite `highSide`, rising to that side.
 * - `gable`: two planes from `eaves` on the two sides along `ridgeRuns` (unstated, along the
 *   rectangle's longer sides), meeting at the ridge over the middle.
 * - `hip`: four planes from `eaves` on all four sides, at one pitch.
 *
 * A sloped roof states its `pitch` in degrees, or its `ridge`, the underside's height at the top
 * (the high side of a mono-pitch roof), never both. `rooflights` are its windows. `dormers`
 * (LVL-20, `DormerSchema`) raise its underside where they stand: sections, headroom, elevations
 * and the 3D model read them (SHT-63); the IFC and DXF files and the take-off do not yet, and the
 * check says so. `overhang` and
 * `parts` (LVL-29, `RoofOverhangSchema`, `RoofPartSchema`) carry it past the walls.
 *
 * LVL-31: `over` (`RoofOverSchema`) says what part of the floor the roof stands over; its eaves then
 * run round that part's rectangle (its walls' lines, or the outline's edges), and only the walls and
 * rooms under it are cut to it. Optional and never defaulted: unstated, the roof stands over the
 * whole floor (version 1).
 *
 * LVL-47: `vaults` (`VaultSchema`) raise a dome or a barrel vault over a room, and `towers`
 * (`TowerSchema`) rise past the roof. Optional and never defaulted (version 1).
 *
 * SHT-69 (C50): `drainage` (`RoofDrainageSchema`) states its gutters and downpipes, drawn on the
 * roof plan only. Optional and never defaulted (version 1).
 */
export const RoofSchema = z
  .object({
    shape: z.enum(ROOF_SHAPES),
    eaves: finite().positive(),
    pitch: finite().gt(0).lt(90).optional(),
    ridge: finite().positive().optional(),
    ridgeRuns: z.enum(RIDGE_RUNS).optional(),
    highSide: z.enum(COMPASS_SIDES).optional(),
    rooflights: parts(RooflightSchema, 'rooflights in one roof').optional(),
    dormers: parts(DormerSchema, 'dormers in one roof').optional(),
    overhang: RoofOverhangSchema.optional(),
    parts: parts(RoofPartSchema, 'parts of one roof').optional(),
    over: RoofOverSchema.optional(),
    vaults: parts(VaultSchema, 'vaults in one roof').optional(),
    towers: parts(TowerSchema, 'towers in one roof').optional(),
    // SHT-69 (C50): its gutters and downpipes, drawn on the roof plan. Optional and never defaulted.
    drainage: RoofDrainageSchema.optional(),
  })
  .superRefine((roof, ctx) => {
    const add = (path: string, message: string): void => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })
    const sloped = roof.shape !== 'flat'
    if (!sloped && (roof.pitch !== undefined || roof.ridge !== undefined)) add(roof.pitch !== undefined ? 'pitch' : 'ridge', 'belongs to a sloped roof: a flat roof states only its eaves, the height of its underside')
    if (sloped && (roof.pitch === undefined) === (roof.ridge === undefined)) add('pitch', 'needs the pitch in degrees or the ridge height in metres, one of the two: either gives the slope')
    if (roof.ridge !== undefined && !(roof.ridge > roof.eaves)) add('ridge', 'must be higher than the eaves: the roof rises from its eaves to its ridge')
    if (roof.ridgeRuns !== undefined && roof.shape !== 'gable') add('ridgeRuns', 'belongs to a gable roof: only a gable says which way its ridge runs')
    if (roof.shape === 'mono-pitch' && roof.highSide === undefined) add('highSide', 'is needed on a mono-pitch roof: the side of the drawing it rises to, north, east, south or west')
    if (roof.highSide !== undefined && roof.shape !== 'mono-pitch') add('highSide', 'belongs to a mono-pitch roof: only it has one high side')
  })

/**
 * SHT-63: the parts of a facade a floor may state: a chimney stack through its roof, and on one
 * side of its walls a fascia, a sign band, a pilaster, a stall riser or a louvre.
 */
export const FACADE_PART_KINDS = ['chimney', 'fascia', 'sign-band', 'pilaster', 'stall-riser', 'louvre'] as const

/**
 * SHT-63: a part of a floor's facade (`geometry/facadeParts.ts`). Heights are metres above the
 * floor's level: `height` its top, `base` its foot. The sides are the floor's frame's, as a roof
 * part's (LVL-29).
 *
 * - `chimney`: a stack at `at` (its middle on the plan), `width` along the frame's east-west sides
 *   and `depth` across them; unstated, `base` is the roof's underside where it stands.
 * - any other kind: on `side`, standing `depth` out from the walls' outside face, `width` along the
 *   side round `at` (unstated, the whole side); unstated, `base` is the floor's level, except on a
 *   fascia, a sign band and a louvre, which state it. A louvre's `blades` (unstated, one every
 *   `louvreBladeSpacing`) are spread up its height.
 */
export const FacadePartSchema = z
  .object({
    id: text('id').pipe(z.string().min(1)),
    kind: z.enum(FACADE_PART_KINDS),
    side: z.enum(COMPASS_SIDES).optional(),
    at: Vec2.optional(),
    width: finite().positive().optional(),
    depth: finite().positive(),
    height: finite().positive(),
    base: finite().optional(),
    blades: z.number().int().positive().max(PARTS_MAX).optional(),
  })
  .superRefine((part, ctx) => {
    const add = (path: string, message: string): void => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })
    if (part.kind === 'chimney') {
      if (part.side !== undefined) add('side', 'belongs to a part on a side of the walls: a chimney stands where its at point says')
      if (part.at === undefined) add('at', 'is needed on a chimney: the middle of the stack on the plan')
      if (part.width === undefined) add('width', 'is needed on a chimney: its size along the eaves')
    } else if (part.side === undefined) add('side', 'is needed: the side of the walls the part stands on, north, east, south or west')
    if (part.base === undefined && (part.kind === 'fascia' || part.kind === 'sign-band' || part.kind === 'louvre')) add('base', 'is needed: the height of its foot above the floor\'s level')
    if (part.base !== undefined && !(part.height > part.base)) add('height', 'must be higher than the base: a part rises from its foot to its top')
    if (part.blades !== undefined && part.kind !== 'louvre') add('blades', 'belongs to a louvre: only it has blades')
  })

/**
 * LVL-5 (C19): the one word `overhang` takes, on a floor or on a room used as a stair or a lift:
 * it does not line up with the floor below on purpose.
 */
export const OVERHANG_MEANT = ['meant'] as const

/** CNT-6 (C23): what lies above a floor: the open air (it has a roof), or more of the building. */
export const ABOVE_FLOOR = ['outside', 'common', 'neighbour'] as const
/** CNT-6 (C23): what lies below a floor: the ground, the open air, or more of the building. */
export const BELOW_FLOOR = ['ground', 'outside', 'common', 'neighbour'] as const

export const FloorSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').pipe(z.string().min(1)),
  // Ordering only: 0 = ground, 1 = the floor above it, -1 = basement, 0.5 a half level
  // between them. NOT an elevation: that is `elevation` (C5).
  level: finite().default(0),
  // LVL-1 (C5, reopened). Optional and never defaulted: unstated, the floor stands where the
  // stacking rule puts it (`floorElevations`), as in a plan written before LVL-1.
  // Metres from the ground floor's floor level (0) to the top of this floor's slab.
  elevation: finite().optional(),
  // Metres from this floor's level to its ceiling: what a wall on it with no height takes.
  height: finite().positive().optional(),
  // Metres: the thickness of the slab this floor stands on.
  slab: finite().nonnegative().optional(),
  // SHT-36: metres from this floor's level up to the underside of the structure over it (the
  // roof's beams, trusses or frame): the height free to use, under the eaves. Grid models no
  // structure: it keeps the figure, dimensions it in section and says it. Optional and never
  // defaulted (version 1).
  clearHeight: finite().positive().optional(),
  // LVL-4: metres the outside walls of this floor rise above the roof over it, where it has one
  // (every part of the floor with nothing above it). Optional and never defaulted: unstated, the
  // roof has no parapet (version 1).
  parapet: finite().positive().optional(),
  // LVL-6: the roof over this floor (RoofSchema): flat, mono-pitch, gable or hip, which its walls
  // and rooms are cut to. Optional and never defaulted: unstated, the roof is flat on the floor's
  // walls, as LVL-4 made it (version 1).
  roof: RoofSchema.optional(),
  // SHT-42: metres under the slab or roof over this floor kept for services (ducts, sprinklers,
  // a ceiling's void), measured from that underside: its lower edge is a soffit the clear height
  // is measured to. Optional and never defaulted: unstated, the floor keeps none (version 1).
  servicesZone: finite().positive().optional(),
  // SHT-63: the facade's own parts (FacadePartSchema): chimneys, fascias, sign bands, pilasters,
  // stall risers and louvres. Optional and never defaulted: unstated, the floor has none (version 1).
  facadeParts: parts(FacadePartSchema, 'facade parts on one floor').optional(),
  // CNT-5: what kind of building this floor is, when it is not the plan's (`FloorPlan.building`):
  // the shop on the ground floor of a block of flats. Optional and never defaulted: unstated, the
  // floor is the plan's kind (version 1).
  building: z.preprocess(readBuilding, BuildingTypeSchema).optional(),
  // LVL-5 (C19): the floor's outline overhangs or sits back from the floor below it on purpose, so
  // Grid does not say it does not line up. Optional and never defaulted (version 1).
  overhang: z.enum(OVERHANG_MEANT).optional(),
  // CNT-9 (C9): facts of the person's own. Optional and never defaulted (version 1).
  properties: PropertiesSchema.optional(),
  // CNT-59 (C9): what another tool calls it (IdentitySchema). Optional and never defaulted (version 1).
  identity: IdentitySchema.optional(),
  // BRF-4 (C17): the floor's outside face, its corners in order round it, either way round; a
  // last point on the first closes it. Joined with what the walls enclose for the slab, the roof
  // and the gross external area. Optional and never defaulted (version 1).
  outline: outlineRing().optional(),
  // BRF-4 (C17): how many homes the floor holds, and how many parking spaces: the agent's
  // proposal, counted against the person's own limits. Optional and never defaulted (version 1).
  homes: z.number().int().min(0).max(PARTS_MAX).optional(),
  parking: z.number().int().min(0).max(PARTS_MAX).optional(),
  // CNT-6 (C23): what lies above and below the floor, when the plan is part of a larger building.
  // Optional and never defaulted: unstated, the floor's roof and slab are worked out as before.
  above: z.enum(ABOVE_FLOOR).optional(),
  below: z.enum(BELOW_FLOOR).optional(),
  // SHT-65 (C35): the build-ups of the slab it stands on and of the roof over it, by id in
  // `buildUps`. Optional and never defaulted (version 1).
  slabBuildUp: text('id').pipe(z.string().min(1)).optional(),
  roofBuildUp: text('id').pipe(z.string().min(1)).optional(),
})

// CNT-6 (C23): `separating` is a party wall, or a wall between a home and the common parts.
export const WallKindSchema = z.enum(['exterior', 'interior', 'partition', 'separating'])

/**
 * CNT-6 (C23): what lies past a wall's side with no room drawn on it, or past an open edge:
 * the outside, a common part of the building that is not drawn (a landing, a stair, a hall's
 * aisle), or a neighbour (another home or property). Words of the plan's own, never inferred.
 */
export const BEYOND_WALL = ['outside', 'common', 'neighbour', 'host'] as const
export const BeyondWallSchema = z.enum(BEYOND_WALL)

/**
 * CNT-10 (C16): what the work does to a wall, an opening or a room: it stands before and stays
 * (`existing`), it stands before and is taken out (`demolished`), or the work builds it (`new`).
 */
export const PHASES = ['existing', 'demolished', 'new'] as const
export const PhaseSchema = z.enum(PHASES)

/** CNT-10: the fields that carry a phase, for whatever must place each (the sheet's `PHASE_COVERAGE`). */
export const PHASE_FIELDS = ['walls.phase', 'openings.phase', 'rooms.phase', 'items.phase', 'columns.phase'] as const
export type PhaseField = (typeof PHASE_FIELDS)[number]

/**
 * What a wall that does not state its thickness or height gets. A virtual wall is a
 * dividing line on the floor (an open-plan room contour, e.g. a kitchen open to the
 * dining room): it has no material, so it takes no floor and stands no height, and
 * 0 is both what it may state and what it gets.
 */
export const WALL_DEFAULTS = {
  solid: { thickness: 0.2, height: 2.7 },
  virtual: { thickness: 0, height: 0 },
} as const

/**
 * WRT-6 (lab AU3-6): what a solid wall may leave out, which the reading fills (`WALL_DEFAULTS`,
 * or its floor's stated height) and records in `unstated`, so a value left out stays "not
 * stated" for everything that reads the plan back or writes it again.
 */
export const UNSTATED_WALL_VALUES = ['thickness', 'height', 'kind'] as const
export type UnstatedWallValue = (typeof UNSTATED_WALL_VALUES)[number]

/**
 * Set by `withFloorHeights` on a wall whose height it took from the wall's floor, so that
 * `withWallDefaults` records the height as not stated. A symbol, so no file can write it.
 */
const HEIGHT_FROM_FLOOR = Symbol('height from the floor')

/**
 * CNT-15 (C24): set by `withTypes` on a wall or an opening, the values it took from its type, so
 * that its schema records them in `typed`. A symbol, so no file can write it, and a part read
 * twice is filled once.
 */
const FROM_TYPE = Symbol('values from its type')

/** CNT-15: the values of a wall, a door or a window that its type may fill, and `typed` may name. */
export const TYPED_VALUES = ['wallType', 'doorType', 'windowType', 'thickness', 'height', 'kind', 'width', 'sill', 'opens'] as const
export type TypedValue = (typeof TYPED_VALUES)[number]

/**
 * Fills the thickness and height a wall leaves out, by whether it is virtual, and records what a
 * solid wall left out in `unstated` (WRT-6). A file's own `unstated` is not read: it is the
 * reading's, and `readingNotes` names it as a field Grid does not know.
 */
function withWallDefaults(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw
  const wall: Record<string, unknown> = { ...(raw as Record<string, unknown>) }
  delete wall.unstated
  // CNT-15 (C24): what the wall's type filled in (`withTypes`), as the reading's own `typed`.
  delete wall.typed
  const typed = (raw as Record<symbol, unknown>)[FROM_TYPE]
  if (Array.isArray(typed) && typed.length > 0) wall.typed = typed
  const virtual = wall.virtual === true
  const defaults = virtual ? WALL_DEFAULTS.virtual : WALL_DEFAULTS.solid
  const left: UnstatedWallValue[] = []
  if (!virtual) {
    if (wall.thickness === undefined) left.push('thickness')
    if (wall.height === undefined || (raw as Record<symbol, unknown>)[HEIGHT_FROM_FLOOR] === true) left.push('height')
    if (wall.kind === undefined) left.push('kind')
  }
  const filled: Record<string, unknown> = {
    ...wall,
    thickness: wall.thickness === undefined ? defaults.thickness : wall.thickness,
    height: wall.height === undefined ? defaults.height : wall.height,
    ...(left.length > 0 ? { unstated: left } : {}),
  }
  // HND-11: a wall placed by its face stands, in the reading, on its centre line, and says which
  // face its file gave (`placedBy`). A face, a thickness or an end that cannot be read is left
  // for the schema to name, as it is.
  const face = filled['face']
  const thickness = virtual ? 0 : filled['thickness']
  if (isFace(face) && isEndPair(filled['start']) && isEndPair(filled['end']) && typeof thickness === 'number' && Number.isFinite(thickness) && thickness >= 0) {
    const [start, end] = centreFromFace(filled['start'], filled['end'], face, thickness, arcOf(filled))
    delete filled['face']
    return { ...filled, start, end, placedBy: face }
  }
  return filled
}

/**
 * HND-11 (C1, reopened): which face of a wall its start→end line is, as you walk from its start
 * to its end. The wall's body lies on the other side of the line.
 */
export const WALL_FACES = ['left', 'right'] as const
export type WallFace = (typeof WALL_FACES)[number]

type Pair = readonly [number, number]

const isFace = (value: unknown): value is WallFace => value === 'left' || value === 'right'
const isEndPair = (value: unknown): value is Pair =>
  Array.isArray(value) && value.length === 2 && Number.isFinite(value[0]) && Number.isFinite(value[1])

/** A written number without the arithmetic's last digits: a face moved there and back reads as it was stated. */
const written = (value: number): number => {
  const clean = Number(value.toPrecision(15))
  return Object.is(clean, -0) ? 0 : clean
}

/**
 * The line `start`→`end` moved `by` metres to its left (to its right when negative), or null for
 * a line of no length, which has no left.
 */
function shiftedLine(start: Pair, end: Pair, by: number): [[number, number], [number, number]] | null {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const length = Math.hypot(dx, dy)
  if (!(length > 0) || !Number.isFinite(length)) return null
  const nx = (-dy / length) * by
  const ny = (dx / length) * by
  return [
    [start[0] + nx, start[1] + ny],
    [end[0] + nx, end[1] + ny],
  ]
}

/** CNT-18 (C21): a curved wall's arc, as a file states it, when it can be read. */
export interface WallCurveOf {
  readonly centre: Pair
  readonly sweep: number
}

/** CNT-18: a wall's `arc`, as its file states it or as Grid reads it, or undefined when it has none it can read. */
function arcOf(wall: Readonly<Record<string, unknown>>): WallCurveOf | undefined {
  const arc = wall['arc']
  if (typeof arc !== 'object' || arc === null || Array.isArray(arc)) return undefined
  const { centre, sweep } = arc as Record<string, unknown>
  return isEndPair(centre) && typeof sweep === 'number' && Number.isFinite(sweep) && sweep !== 0 ? { centre, sweep } : undefined
}

/**
 * CNT-18: the curve `start`→`end` round `arc.centre` moved `by` metres to its left (to its right
 * when negative): each end along its own radius, since a curve's faces are circles round the same
 * centre. Going counter-clockwise the left is toward the centre. Null when an end is on the
 * centre or the move would take it through the centre.
 */
function shiftedArc(start: Pair, end: Pair, by: number, arc: WallCurveOf): [[number, number], [number, number]] | null {
  const at = (p: Pair): [number, number] | null => {
    const r = Math.hypot(p[0] - arc.centre[0], p[1] - arc.centre[1])
    const to = r - Math.sign(arc.sweep) * by
    if (!(r > 0) || !(to > 0)) return null
    return [arc.centre[0] + ((p[0] - arc.centre[0]) * to) / r, arc.centre[1] + ((p[1] - arc.centre[1]) * to) / r]
  }
  const s = at(start)
  const e = at(end)
  return s === null || e === null ? null : [s, e]
}

/** A wall's line moved to its left: along its radius for a curve, square to it for a straight line. */
function shifted(start: Pair, end: Pair, by: number, arc: WallCurveOf | undefined): [[number, number], [number, number]] | null {
  return arc === undefined ? shiftedLine(start, end, by) : shiftedArc(start, end, by, arc)
}

/**
 * HND-11: a wall's centre line from the face its file gives: half the thickness away from that
 * face, into the wall's body. A left face has the body on its right. A line of no length is
 * returned as it is.
 */
export function centreFromFace(start: Pair, end: Pair, face: WallFace, thickness: number, arc?: WallCurveOf): [[number, number], [number, number]] {
  return shifted(start, end, (face === 'left' ? -1 : 1) * (thickness / 2), arc) ?? [[start[0], start[1]], [end[0], end[1]]]
}

/** HND-11: the face line a file gives a wall placed by its face, from the wall's centre line. */
export function faceFromCentre(start: Pair, end: Pair, face: WallFace, thickness: number, arc?: WallCurveOf): [[number, number], [number, number]] {
  const [s, e] = shifted(start, end, (face === 'left' ? 1 : -1) * (thickness / 2), arc) ?? [[start[0], start[1]], [end[0], end[1]]]
  return [
    [written(s[0]), written(s[1])],
    [written(e[0]), written(e[1])],
  ]
}

const otherFace = (face: WallFace): WallFace => (face === 'left' ? 'right' : 'left')

/** The thickness a wall's line is moved by: none for a dividing line, else the one stated or the default. */
function movingThickness(wall: Readonly<Record<string, unknown>>): number {
  if (wall['virtual'] === true) return 0
  const stated = wall['thickness']
  const value = typeof stated === 'number' ? stated : typeof stated === 'string' ? Number.parseFloat(stated) : Number.NaN
  return Number.isFinite(value) && value > 0 ? value : WALL_DEFAULTS.solid.thickness
}

/**
 * HND-11: a wall, as a file states it or as Grid reads it, with its centre line's ends moved to
 * `ends` (either may be left out), and turned over left to right when `mirrored`. A wall its file
 * places by its face (`face`) keeps that face, and the line written is the face's; one Grid read
 * so (`placedBy`) keeps saying so. Every change that moves a wall end goes through here, so no
 * centre point ever lands in a file as a face.
 */
export function wallWithEnds<T extends Record<string, unknown>>(wall: T, ends: { readonly start?: Pair | undefined; readonly end?: Pair | undefined; readonly arc?: WallCurveOf | undefined }, mirrored = false): T {
  const face = wall['face']
  if (isFace(face) && isEndPair(wall['start']) && isEndPair(wall['end'])) {
    const thickness = movingThickness(wall)
    // CNT-18: a curved wall's face is found from its arc as it was, and written from its new one.
    const before = arcOf(wall)
    const [s, e] = centreFromFace(wall['start'], wall['end'], face, thickness, before)
    const now = mirrored ? otherFace(face) : face
    const [start, end] = faceFromCentre(ends.start ?? s, ends.end ?? e, now, thickness, ends.arc ?? before)
    return { ...wall, start, end, face: now }
  }
  const placed = wall['placedBy']
  const moved: Record<string, unknown> = { ...wall }
  if (ends.start !== undefined) moved['start'] = [...ends.start]
  if (ends.end !== undefined) moved['end'] = [...ends.end]
  if (isFace(placed) && mirrored) moved['placedBy'] = otherFace(placed)
  return moved as T
}

/**
 * A wall as its file states it (WRT-6): without the values the reading filled in and without
 * `unstated`, for whatever writes a wall back, so a default never lands in a file that stated
 * none. HND-11: a wall Grid read from its face (`placedBy`) is given back by that face, with
 * `face`, as its file gave it, round its curve for a curved wall (CNT-32). CNT-15 (C24): without the values its type filled in (`typed`), so a
 * change to the type still reaches it. A wall that left nothing out is returned as it is.
 */
export function statedWall<T extends { readonly unstated?: readonly UnstatedWallValue[]; readonly placedBy?: WallFace | undefined; readonly typed?: readonly TypedValue[] | undefined }>(wall: T): Omit<T, 'unstated' | 'placedBy' | 'typed'> {
  if (wall.unstated === undefined && wall.placedBy === undefined && wall.typed === undefined) return wall
  const { unstated, placedBy, typed, ...rest } = wall
  const left: readonly string[] = [...(unstated ?? []), ...(typed ?? [])]
  const out: Record<string, unknown> = { ...rest }
  if (placedBy !== undefined && isEndPair(out['start']) && isEndPair(out['end'])) {
    // CNT-32: a curved wall's face is written back round its own curve, as it was read, so its
    // ends stay on their circle however often it is written.
    const [start, end] = faceFromCentre(out['start'], out['end'], placedBy, movingThickness(out), arcOf(out))
    const ordered: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(out)) {
      ordered[key] = key === 'start' ? start : key === 'end' ? end : value
      if (key === 'end') ordered['face'] = placedBy
    }
    for (const key of left) delete ordered[key]
    return ordered as Omit<T, 'unstated' | 'placedBy' | 'typed'>
  }
  for (const key of left) delete out[key]
  return out as Omit<T, 'unstated' | 'placedBy' | 'typed'>
}

/**
 * CNT-15 (C24): an opening as its file states it: without the values its door or window type
 * filled in (`typed`), for whatever writes an opening back. One that took nothing is returned as it is.
 */
export function statedOpening<T extends { readonly typed?: readonly TypedValue[] | undefined }>(opening: T): Omit<T, 'typed'> {
  if (opening.typed === undefined) return opening
  const { typed, ...rest } = opening
  const out: Record<string, unknown> = { ...rest }
  for (const key of typed) delete out[key]
  return out as Omit<T, 'typed'>
}

/** Whether a wall's height was left out of its file, so the reading filled it (WRT-6). */
export function heightStated(wall: { readonly unstated?: readonly UnstatedWallValue[] }): boolean {
  return !(wall.unstated ?? []).includes('height')
}

/**
 * WRT-6 (lab AU3-6): whether a solid wall's height is stated by nothing, not by the wall and not
 * by its floor, so the reading gave it Grid's default (`WALL_DEFAULTS`). A height its floor
 * states is stated, once, on the floor. A dividing line has no height to state.
 */
export function heightByDefault(
  plan: { readonly floors?: readonly { readonly id: string; readonly height?: number | undefined }[] | undefined },
  wall: { readonly virtual?: boolean | undefined; readonly floor?: string | undefined; readonly through?: string | undefined; readonly unstated?: readonly UnstatedWallValue[] | undefined },
): boolean {
  if (wall.virtual === true || heightStated(wall)) return false
  // LVL-5: a wall through floors takes its height from the floor it rises through.
  const floor = wall.through ?? wall.floor ?? DEFAULT_FLOOR_ID
  return (plan.floors ?? []).find((f) => f.id === floor)?.height === undefined
}

/**
 * CNT-18 (C21): what makes a wall a curve. `sweep` is degrees, counter-clockwise positive, never 0
 * and never more than a whole turn.
 */
export const WallArcSchema = z.object({
  centre: Vec2,
  sweep: finite().refine((value) => value !== 0 && Math.abs(value) <= 360, {
    // MSG-11: its words are a key of the message files, said in English as the schema's are.
    message: english(said('read.arc.sweep')),
  }),
})

/**
 * ARE-133 (C37): a wall that is part of an ellipse. `from` and `to` are degrees of the ellipse's
 * own parameter, never equal and at most a whole turn apart.
 */
export const WallEllipseSchema = z
  .object({
    centre: Vec2,
    radii: z.tuple([finite().positive(), finite().positive()]),
    turn: finite().optional(),
    from: finite(),
    to: finite(),
  })
  .refine((e) => e.from !== e.to && Math.abs(e.to - e.from) <= 360, { message: english(said('read.ellipse.angles')), path: ['to'] })

/**
 * ARE-134: what a piece of a followed free curve says of the whole wall (`curveShape`, reading
 * only): the kind, the ellipse as stated, the two ends and the length along the curve.
 */
export const WallCurveShapeSchema = z.object({
  kind: z.enum(['ellipse', 'spline', 'polyline']),
  ellipse: WallEllipseSchema.optional(),
  from: Vec2,
  to: Vec2,
  length: finite(),
})

/** ARE-133 (C37): a smooth curve from the wall's start through these points to its end. */
export const WallSplineSchema = z.object({
  through: z.array(Vec2).min(1).max(limit('freeCurvePointsMost')),
})

/** ARE-133 (C37): a CAD polyline from the wall's start through these points to its end, one bulge per piece. */
export const WallPolylineSchema = z
  .object({
    through: z.array(Vec2).max(limit('freeCurvePointsMost')),
    bulges: z.array(finite()),
  })
  .refine((p) => p.bulges.length === p.through.length + 1, { message: english(said('read.polyline.bulges')), path: ['bulges'] })

/** ARE-133: the fields that make a wall a curve; a wall states one at most. */
const WALL_CURVE_FIELDS = ['arc', 'ellipse', 'spline', 'polyline'] as const
/** SHT-60 (C26): the kinds of guard: a rail on posts, a glass balustrade, a solid upstand. */
export const GUARD_KINDS = ['rail', 'glass', 'solid'] as const
export const GuardKindSchema = z.enum(GUARD_KINDS)
export type GuardKind = z.infer<typeof GuardKindSchema>

/**
 * SHT-61: the wall a dividing line carries above it (an arcade open below, a clerestory wall
 * above), in metres from the line's floor: from `from` up to `to`, `thickness` thick. `to` and
 * `thickness` left out are worked out (`carriedWall` in `geometry/carriedWall.ts`).
 */
export const WallAboveSchema = z.object({
  from: finite().positive(),
  to: finite().positive().optional(),
  thickness: finite().positive().optional(),
})
export type WallAbove = z.infer<typeof WallAboveSchema>

export const WallSchema = z.preprocess(
  withWallDefaults,
  z
    .object({
      id: text('id'),
      start: Vec2,
      end: Vec2,
      // C1: grows thickness/2 on each side of the start→end axis. A virtual wall's
      // written thickness is never used: it is a line, measured on its axis.
      thickness: finite(),
      height: finite(),
      // Explicit field — do not infer from thickness; an interior wall can be thick
      kind: WallKindSchema.default('interior'),
      // Boundary wall with no physical material (open-plan room contour, e.g. kitchen open to dining)
      virtual: z.boolean().optional(),
      // WRT-76 (C26): the wall is a railing or balustrade, drawn as a line in plan.
      railing: z.boolean().optional(),
      // SHT-60 (C26, reopened): the kind of guard the railing is, drawn in sections and facades.
      // Optional and never defaulted: unstated, a railing is a rail (version 1).
      guard: GuardKindSchema.optional(),
      // C5: unstated means the ground floor. Optional, not defaulted — a plan written
      // before floors existed must round-trip with no key added to it.
      floor: text('id').pipe(z.string().min(1)).optional(),
      // LVL-5 (C19): the highest floor the wall rises through, from its own floor: it is one wall
      // on each floor between, and its height is measured from this floor's level. Optional and
      // never defaulted: unstated, the wall stands on its own floor only (version 1).
      through: text('id').pipe(z.string().min(1)).optional(),
      // CNT-18 (C21): the wall is an arc round `centre`, turning `sweep` degrees from start to end.
      // Optional and never defaulted: unstated, the wall is straight (version 1).
      arc: WallArcSchema.optional(),
      // ARE-133 (C37): the wall is part of an ellipse, a smooth curve or a CAD polyline, followed in
      // the reading by tangent arcs. Optional and never defaulted (version 1).
      ellipse: WallEllipseSchema.optional(),
      spline: WallSplineSchema.optional(),
      polyline: WallPolylineSchema.optional(),
      // ARE-133: the ellipse or free-curve wall this one is a piece of (`expandFreeCurves`). Grid's
      // reading only, never in a file.
      curveOf: text('id').optional(),
      // ARE-134: the whole curve each piece belongs to, for the drawing's dimensions. Reading only.
      curveShape: WallCurveShapeSchema.optional(),
      // CNT-9 (C9): facts of the person's own. Optional and never defaulted (version 1).
      properties: PropertiesSchema.optional(),
      // CNT-59 (C9): what another tool calls it (IdentitySchema). Optional and never defaulted (version 1).
      identity: IdentitySchema.optional(),
      // CNT-10 (C16): what the work does to it. Optional and never defaulted (version 1).
      phase: PhaseSchema.optional(),
      // CMD-139 (C40): the wall a new wall takes the place of, by id. Optional and never defaulted (version 1).
      replaces: text('id').pipe(z.string().min(1)).optional(),
      // CNT-6 (C23): what lies past its side with no room drawn on it, along every stretch with a
      // room on one side only. Optional and never defaulted (version 1).
      beyond: BeyondWallSchema.optional(),
      // SHT-44 (C23): how far below its foot the wall is carried down by underpinning, in metres.
      // Optional and never defaulted (version 1).
      underpinning: finite().positive().optional(),
      // WRT-89: the wall holds earth back on this side, seen from its start to its end; how much
      // it holds is worked out from the ground (`planEarth`). Optional and never defaulted (version 1).
      retains: z.enum(['left', 'right']).optional(),
      // WRT-89: its height at its end: `height` is then its height at its start, and its top runs
      // straight between (`wallTopProfile`). Optional and never defaulted (version 1).
      heightEnd: finite().positive().optional(),
      // SHT-61: on a dividing line only, the wall it carries above a height. Optional and never
      // defaulted (version 1): unstated, the line carries nothing.
      above: WallAboveSchema.optional(),
      // HND-11 (C1, reopened): start→end is this face of the wall, not its centre line. The
      // reading moves the wall to its centre line (`withWallDefaults`), so a wall Grid read has
      // `placedBy` in its place. Optional and never defaulted (version 1).
      face: z.enum(WALL_FACES).optional(),
      // HND-11: the face its file placed it by. Grid's reading only, written back as `face`.
      placedBy: z.enum(WALL_FACES).optional(),
      // WRT-6: what the file left out and the reading filled in (`withWallDefaults`). Grid's
      // reading only: never in a file, and written back by `statedWall` without those values.
      unstated: z.array(z.enum(UNSTATED_WALL_VALUES)).optional(),
      // CNT-15 (C24): the wall type it takes, by id in `types.walls`: it fills what the wall leaves
      // out. Optional and never defaulted (version 1); `types.defaults` may give one in the reading.
      wallType: text('id').pipe(z.string().min(1)).optional(),
      // CNT-15: what its type filled in (`withTypes`). Grid's reading only, never written back.
      typed: z.array(z.enum(TYPED_VALUES)).optional(),
      // SHT-65 (C35): the build-up it is made of, by id in `buildUps`, else its type's. Optional and
      // never defaulted (version 1).
      buildUp: text('id').pipe(z.string().min(1)).optional(),
      // SHT-73 (C25, reopened): the wall carries load, drawn hatched apart from the partitions.
      // Drawn only, never sized. Optional and never defaulted (version 1).
      loadBearing: z.boolean().optional(),
    })
    .superRefine((wall, ctx) => {
      // A solid wall needs some thickness and height; a dividing line may have none.
      const virtual = wall.virtual === true
      for (const key of ['thickness', 'height'] as const) {
        const value = wall[key]
        if (virtual ? value >= 0 : value > 0) continue
        // The same issue `.positive()` gave before, so its message and path do not change.
        ctx.addIssue({ code: z.ZodIssueCode.too_small, type: 'number', minimum: 0, inclusive: virtual, exact: false, path: [key] })
      }
      // ARE-133 (C37): one curve at most, and a free curve is placed by its centre line.
      const curves = WALL_CURVE_FIELDS.filter((key) => wall[key] !== undefined)
      if (curves.length > 1) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [curves[1]!], message: english(said('read.wall.oneCurve', { fields: curves.join(', ') })) })
      if ((wall.placedBy !== undefined || wall.face !== undefined) && curves.some((key) => key !== 'arc')) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['face'], message: english(said('read.wall.curveFace')) })
      }
      // SHT-61: a wall carried above is a dividing line's; its top, when stated, is above its foot.
      const above = wall.above
      if (above === undefined) return
      if (!virtual) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['above'], message: english(said('read.above.virtual')) })
      if (above.to !== undefined && above.to <= above.from) {
        ctx.addIssue({ code: z.ZodIssueCode.too_small, type: 'number', minimum: above.from, inclusive: false, exact: false, path: ['above', 'to'] })
      }
    }),
)

// What a room is for. Explicit, like `Wall.kind`: nothing infers it from the
// room's name, shape or area. CNT-5: the list reaches past homes, in groups: rooms of a home,
// rooms people work, buy, learn, are treated or train in, rooms for moving between floors and
// rooms, and rooms for services. `assembly` is a room people gather in: a hall, an auditorium,
// a function room. The person's own word for a room is its name ("Pooja room",
// "Bryggers"); its use is the one of these it is.
export const ROOM_USES = [
  'bedroom',
  'living',
  'dining',
  'kitchen',
  'bathroom',
  'toilet',
  'utility',
  'study',
  'office',
  'meeting',
  'reception',
  'retail',
  'classroom',
  'treatment',
  'waiting',
  'sport',
  'changing',
  'staff',
  'worship',
  'assembly',
  'corridor',
  'stair',
  // LVL-3: a lift shaft, drawn as a room on every floor it serves. The drawing checks line the
  // shafts up from floor to floor; a lift is never taken as a way out.
  'lift',
  // LVL-50: a shaft, riser or duct, drawn as a room on each floor it passes. The drawing checks
  // line the shafts up from floor to floor; it joins no floors and is never a way out.
  'shaft',
  'storage',
  'plant',
  'parking',
  // CNT-40: stations and terminals, wards and theatres, galleries and libraries, labs, cells and
  // back of house, and the rooms of an open-plan workplace.
  'platform',
  'concourse',
  'ticketing',
  'checkin',
  'security',
  'gate',
  'ward',
  'operating',
  'anteroom',
  'gallery',
  'auditorium',
  'stage',
  'foyer',
  'library',
  'cafe',
  'bar',
  'breakout',
  'print',
  'comms',
  'phonebooth',
  'focus',
  'wellbeing',
  'training',
  'lab',
  'cleanroom',
  'cell',
  'prep',
  'other',
] as const

export const RoomUseSchema = z.enum(ROOM_USES)

/**
 * CNT-5: words people and agents write for a room's use that plainly mean one of `ROOM_USES`,
 * local words among them (`bryggers`, Danish for a utility room; `pooja`, a prayer room), folded
 * as `foldUseWord` folds them. A use written as one of these words is read as its use; the word
 * stays the room's name, which is where the person's own word belongs.
 *
 * No word here is read as `bedroom`, `living` or `dining`: the figure checks look at rooms of
 * those uses (`packages/rules`), so a room comes under them only by its author's own choice of
 * use, never by a word Grid read for them. `bed` or `lounge` stays a suggestion (`nearestUse`).
 * Nor does a word that means two things (`hall`, `studio`) read as either.
 */
export const USE_WORDS: Readonly<Record<string, RoomUse>> = {
  wc: 'toilet',
  loo: 'toilet',
  lavatory: 'toilet',
  restroom: 'toilet',
  washroom: 'toilet',
  shower: 'bathroom',
  showers: 'bathroom',
  ensuite: 'bathroom',
  kitchenette: 'kitchen',
  laundry: 'utility',
  scullery: 'utility',
  bryggers: 'utility',
  offices: 'office',
  workspace: 'office',
  boardroom: 'meeting',
  conference: 'meeting',
  shop: 'retail',
  sales: 'retail',
  servery: 'retail',
  teaching: 'classroom',
  consulting: 'treatment',
  consultation: 'treatment',
  examination: 'treatment',
  gym: 'sport',
  fitness: 'sport',
  locker: 'changing',
  lockers: 'changing',
  staffroom: 'staff',
  prayer: 'worship',
  pooja: 'worship',
  puja: 'worship',
  chapel: 'worship',
  hallway: 'corridor',
  passage: 'corridor',
  landing: 'corridor',
  lobby: 'corridor',
  circulation: 'corridor',
  stairs: 'stair',
  staircase: 'stair',
  stairwell: 'stair',
  elevator: 'lift',
  riser: 'shaft',
  duct: 'shaft',
  chase: 'shaft',
  store: 'storage',
  stockroom: 'storage',
  warehouse: 'storage',
  closet: 'storage',
  cupboard: 'storage',
  pantry: 'storage',
  larder: 'storage',
  wardrobe: 'storage',
  plantroom: 'plant',
  boiler: 'plant',
  garage: 'parking',
  carpark: 'parking',
  // CNT-40: plain words for the uses past homes. `clean` and `ante` are `cleanroom` and `anteroom`
  // with the last "room" taken off.
  platforms: 'platform',
  tickets: 'ticketing',
  ticketing: 'ticketing',
  tickethall: 'ticketing',
  bagdrop: 'checkin',
  screening: 'security',
  gates: 'gate',
  boarding: 'gate',
  wards: 'ward',
  bedbay: 'ward',
  bedbays: 'ward',
  surgery: 'treatment',
  theatre: 'operating',
  operatingtheatre: 'operating',
  ante: 'anteroom',
  airlock: 'anteroom',
  galleries: 'gallery',
  exhibition: 'gallery',
  exhibit: 'gallery',
  lecture: 'auditorium',
  cinema: 'auditorium',
  foyers: 'foyer',
  libraries: 'library',
  reading: 'library',
  archive: 'storage',
  cafes: 'cafe',
  cafeteria: 'cafe',
  coffee: 'cafe',
  buffet: 'bar',
  pub: 'bar',
  bars: 'bar',
  printing: 'print',
  printer: 'print',
  copy: 'print',
  server: 'comms',
  servers: 'comms',
  comm: 'comms',
  phone: 'phonebooth',
  phonepod: 'phonebooth',
  quiet: 'focus',
  wellness: 'wellbeing',
  laboratory: 'lab',
  labs: 'lab',
  laboratories: 'lab',
  clean: 'cleanroom',
  cells: 'cell',
  detention: 'cell',
  foodprep: 'prep',
  preparation: 'prep',
  // CNT-40: old and regional words for a room, read as the use the person means by them; the word
  // stays the room's name. The one place a word is read as a use the figure checks look at (`OLD_USE_WORDS`).
  parlour: 'living',
  parlor: 'living',
  sitting: 'living',
  box: 'bedroom',
}

/** CNT-40: the words of `USE_WORDS` read as `bedroom`, `living` or `dining`: old and regional words only. */
export const OLD_USE_WORDS: readonly string[] = ['parlour', 'parlor', 'sitting', 'box']

/**
 * A use word as `USE_WORDS` holds it: lower case, letters and digits only, and a last "room"
 * taken off, so `Pooja room`, `staff_room` and `Plant-room` are `pooja`, `staff` and `plant`.
 */
export function foldUseWord(word: string): string {
  const folded = word.toLowerCase().replace(/[^a-z0-9]/g, '')
  return folded.length > 4 && folded.endsWith('room') ? folded.slice(0, -4) : folded
}

/**
 * A use as Grid reads it (MSG-4, CNT-5): whatever its capitals, so `Bedroom` is `bedroom`; the
 * use's label in a language Grid writes (MSG-11, `USE_LABELS`), so `dormitorio` is `bedroom`;
 * and a word that plainly means a use (`USE_WORDS`), so `WC` is `toilet` and `staff room` is
 * `staff`. Anything else is left as it is, for the schema to read as unstated and
 * `readingNotes` to name.
 */
export function readUse(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const lower = value.toLowerCase()
  if ((ROOM_USES as readonly string[]).includes(lower)) return lower
  const labelled = roomUseOfLabel(value)
  if (labelled !== null) return labelled
  const folded = foldUseWord(value)
  if ((ROOM_USES as readonly string[]).includes(folded) && !FIGURE_READ_USES.includes(folded)) return folded
  return Object.hasOwn(USE_WORDS, folded) ? USE_WORDS[folded] : value
}

/** The uses no word is read as (`USE_WORDS`): written as they are, or not at all. */
const FIGURE_READ_USES: readonly string[] = ['bedroom', 'living', 'dining']

/**
 * CNT-5: who a room is for. `private`: one household's or one tenant's own (a flat's bedroom, an
 * office let to one firm). `shared`: shared by some households or tenants and not others (a
 * kitchen shared by four student rooms). `common`: the building's, for everyone in it (the
 * stair, the entrance lobby, the bin store). `commercial`: let or run as a business (a shop).
 * Optional and never defaulted; no check reads it yet.
 */
export const ROOM_TENURES = ['private', 'shared', 'common', 'commercial'] as const

export const RoomTenureSchema = z.enum(ROOM_TENURES)

/**
 * CNT-7 (C26): the kinds of outdoor space a room may be. `other` is one of no kind on the list (a
 * driveway, a side passage); a room that states `outdoor: true` is read as one too.
 */
export const OUTDOOR_KINDS = ['garden', 'courtyard', 'terrace', 'balcony', 'light-well', 'porch', 'carport', 'other'] as const

export const OutdoorKindSchema = z.enum(OUTDOOR_KINDS)

/** CNT-7 (C26): the kinds a roof usually covers, so one that does not state `roofed` is roofed. */
export const ROOFED_BY_KIND: ReadonlySet<OutdoorKind> = new Set<OutdoorKind>(['porch', 'carport'])

/** A list of wall ids round a room or one of its holes, at most `BOUNDARY_MAX` long (MSG-9). */
const wallList = () =>
  z.array(text('id')).superRefine((list, ctx) => {
    if (list.length <= BOUNDARY_MAX) return
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `lists ${list.length.toLocaleString('en-US')} walls; a room may list at most ${BOUNDARY_MAX.toLocaleString('en-US')}`,
    })
  })

/** LVL-4: the most points a lowered zone of a ceiling may have. */
export const CEILING_ZONE_MAX = BOUNDARY_MAX

/**
 * LVL-4: a part of a room's ceiling that is lower than the rest: a bulkhead over a kitchen, a
 * strip lowered for ducts. `points` is its outline on the plan (C4), three points or more; `height`
 * is metres from the room's floor to its underside.
 */
export const LoweredZoneSchema = z.object({
  name: text('name').optional(),
  points: z
    .array(Vec2)
    .min(3)
    .superRefine((list, ctx) => {
      if (list.length <= CEILING_ZONE_MAX) return
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `has ${list.length.toLocaleString('en-US')} points; a lowered zone may have at most ${CEILING_ZONE_MAX.toLocaleString('en-US')}`,
      })
    }),
  height: finite().positive(),
})

/** LVL-57 (C36): one mark of a sloping ceiling: a point on the plan (C4) and the ceiling's height there, metres from the room's floor. */
export const CeilingMarkSchema = z.object({
  at: Vec2,
  height: finite().positive(),
})

/**
 * LVL-57 (C36): a sloping ceiling, by two or three marks. Two: the ceiling rises steadily from the
 * first mark's height to the second's along the line between them and is level square to it.
 * Three: the plane through them. The marks stand `ceilingSlopeSpread` apart at least, and a third
 * that far off the line through the other two, or they give no slope.
 */
export const CeilingSlopeSchema = z
  .array(CeilingMarkSchema)
  .min(2)
  .max(3)
  .superRefine((marks, ctx) => {
    const spread = tolerance('ceilingSlopeSpread')
    const [a, b, c] = marks.map((mark) => mark.at)
    if (a === undefined || b === undefined) return
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (ab < spread) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'has its first two marks at one point, which gives no slope', path: [1, 'at'] })
      return
    }
    if (c === undefined) return
    // The third mark's distance off the line through the first two.
    const off = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / ab
    if (off < spread) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'has its three marks in one line, which gives no plane', path: [2, 'at'] })
  })

/**
 * LVL-4: a room's ceiling. It is flat, at the room's `height` (ARE-10) above its floor, or, when
 * the room states none, as high as its storey; `lowered` are the zones under it at their own
 * heights. Stating `ceiling` says the room has one: the IFC writes it, and a ceiling plan, lights
 * and grilles come later.
 *
 * LVL-57 (C36): `slope` makes it a sloping ceiling (`geometry/ceilingSlope.ts`).
 */
export const CeilingSchema = z.object({
  lowered: parts(LoweredZoneSchema, 'lowered zones in one ceiling').optional(),
  slope: CeilingSlopeSchema.optional(),
})

/**
 * LVL-41: the car of a lift, as the person states it on a room used as a lift (LVL-3), in metres:
 * its inside width (across its door) and depth, the clear width of its car door, and the clear
 * width of its landing doors, for a plan that draws none. Grid holds no car size of its own; the
 * access measure says these and sets them against the person's figures only.
 */
export const LiftCarSchema = z
  .object({
    width: finite().positive(),
    depth: finite().positive(),
    door: finite().positive().optional(),
    landingDoor: finite().positive().optional(),
  })
  .refine((car) => car.door === undefined || car.door <= car.width, { message: 'has a car door wider than the car', path: ['door'] })

/**
 * LVL-43: a raked floor, in rows (`geometry/rake.ts`): the rows run along the `front` wall, one of
 * the room's boundary walls, the first nearest it. Each row is `rowDepth` deep and stands `rise`
 * above the one in front; the first stands on the room's floor, after `start` metres of flat floor
 * from the front wall's face (none when unstated). The floor behind the last row stays at its
 * level. The room stays one room.
 */
export const RakeSchema = z.object({
  front: text('id').pipe(z.string().min(1)),
  rows: z.number().int().positive().max(PARTS_MAX),
  rowDepth: finite().positive(),
  rise: finite().positive(),
  start: finite().nonnegative().optional(),
})
export type Rake = z.infer<typeof RakeSchema>

/**
 * CNT-15 (C24): the four finishes a room or a zone may name, each by the person's own name for it
 * ("Oak boards", "Porcelain tile"): the floor, the walls' inside faces, the ceiling and the
 * skirting. Grid checks none of them; it measures each and groups the quantities by name.
 */
export const FINISH_SURFACES = ['floor', 'walls', 'ceiling', 'skirting'] as const
export type FinishSurface = (typeof FINISH_SURFACES)[number]

const finishName = () => text('name').pipe(z.string().refine((value) => value.trim().length > 0, { message: 'is blank: leave the finish out instead' }))

/** CNT-51 (C24): one wall's face in the room finished other than the room's walls: a feature wall. */
export const FinishFaceSchema = z.object({
  wall: text('id'),
  finish: finishName(),
})

/**
 * CNT-51 (C24): a band of finish on the room's wall faces, `height` metres high from `from` metres
 * above its floor: on every face of the room, on one wall's face (`wall`), or behind an item
 * (`behind`) over the length of its back, from the item's top unless `from` says.
 */
export const FinishBandSchema = z.object({
  finish: finishName(),
  height: finite().positive(),
  from: finite().nonnegative().optional(),
  wall: text('id').optional(),
  behind: text('id').optional(),
})

export const FinishesSchema = z.object({
  floor: finishName().optional(),
  walls: finishName().optional(),
  ceiling: finishName().optional(),
  // CNT-51: false says the room has no skirting, so none is measured.
  skirting: z.union([finishName(), z.literal(false)]).optional(),
  // CNT-51: wall faces finished other than the room's walls, and bands of finish on its faces.
  faces: parts(FinishFaceSchema, 'finished faces').optional(),
  bands: parts(FinishBandSchema, 'finish bands').optional(),
})

export const RoomSchema = z.object({
  id: text('id'),
  name: text('name'),
  // C3: ordered wall IDs in counter-clockwise order (top view), inner-face contour
  boundary: wallList(),
  // ARE-6: the holes in the room, one list of walls each, in the order they are met going
  // round the hole: a courtyard in a ring gallery, a core in a car park. The room's floor is
  // its outline less each hole, measured to the faces of the hole's walls that look into the
  // room, so the hole's walls are not floor either. Optional and never defaulted, so a plan
  // written before ARE-6 reads with no key added (version 1).
  holes: parts(wallList(), 'holes in one room').optional(),
  // C5: unstated means the ground floor. Every wall in `boundary` must stand on this
  // same floor — a cross-floor boundary is a validation error. LVL-5 (C19): a wall that rises
  // through floors stands on each of them.
  floor: text('id').pipe(z.string().min(1)).optional(),
  // Unstated means "not said", never a default, so an old plan gains no key. An
  // unknown value is read as unstated instead of rejecting the whole plan: `use`
  // only feeds advisory checks, and a parse error means no preview at all. MSG-4: a use is
  // read whatever its capitals, and one Grid does not know is named (`readingNotes`).
  use: z.preprocess(readUse, RoomUseSchema).optional().catch(undefined),
  // ARE-5: the room sits inside another room on its floor, as a wardrobe pod, a lift shaft or
  // an en-suite drawn inside a bedroom. The room it sits in is found from the outlines, never
  // named here: the smallest room on the same floor that holds it. Its floor, with its own
  // walls, is taken off that room, so every square metre is counted once. Optional and never
  // defaulted, so a plan written before ARE-5 reads with no key added (version 1).
  inside: z.boolean().optional(),
  // CNT-8: the room is a zone of another room on its floor, the one with this id: where you
  // sleep, cook or sit in an open-plan room. The zone is drawn and measured, and lies inside its
  // room on purpose: the room is measured, counted and checked as a whole, and the zone is
  // counted in no total (`geometry/zones.ts`). Optional and never defaulted, so a plan written
  // before CNT-8 reads with no key added (version 1).
  partOf: text('id').pipe(z.string().min(1)).optional(),
  // ARE-10: the room's height, floor to ceiling, in metres. Optional and never defaulted, so
  // a plan written before it reads with no key added (version 1). Unstated, the room is as
  // high as the lowest solid wall round it (`roomHeight` in the command's measuring).
  height: finite().positive().optional(),
  // SHT-36: the room's clear height, metres from its own floor up to the underside of the
  // structure over it, read before its floor's `clearHeight`. Optional and never defaulted
  // (version 1).
  clearHeight: finite().positive().optional(),
  // LVL-7: how far the room's floor stands above (positive) or below (negative) its storey's
  // floor level, in metres: a genkan, a sunken wet area, a stage. A platform inside a room is
  // a room marked `inside` with its own offset, so one field says both. The step is drawn at
  // the openings to rooms at another level, and along a dividing line between them. Optional
  // and never defaulted: unstated, the room stands on its storey's floor (version 1).
  floorOffset: finite().optional(),
  // LVL-43: the room's floor rises in rows from one of its walls (RakeSchema): a lecture hall, a
  // cinema, tiered seating. Optional and never defaulted (version 1).
  rake: RakeSchema.optional(),
  // SHT-42: the room's own services zone, metres under the slab or roof over it, read before its
  // floor's `servicesZone`. Optional and never defaulted (version 1).
  servicesZone: finite().positive().optional(),
  // LVL-53: spot levels on the room's floor, two or more, each a point of the plan (C4) and its
  // level in metres above (+) or below (-) the room's own floor level (its storey's floor and its
  // `floorOffset`). The floor is the one even plane that fits them (`geometry/floorFall.ts`): it
  // falls to a drain or along an old floor, its level at each door is read from the plane, and its
  // ceiling stays level. Optional and never defaulted (version 1).
  spotLevels: z
    .array(z.object({ at: Vec2, level: finite(), label: text('name').optional() }))
    .min(2)
    .max(BOUNDARY_MAX)
    .optional(),
  // LVL-4: the room is a void, open to the floor below: it has no floor, so its storey's slab is
  // open over it and the room below rises through it. It adds no floor area and needs no door.
  // Optional and never defaulted (version 1).
  void: z.boolean().optional(),
  // LVL-4: the room's ceiling (CeilingSchema): it stands at the room's `height`, with any zones
  // lowered under it. Optional and never defaulted (version 1).
  ceiling: CeilingSchema.optional(),
  // CNT-5: who the room is for (`ROOM_TENURES`). Optional and never defaulted (version 1).
  tenure: RoomTenureSchema.optional(),
  // LVL-5 (C19): a room used as a stair or a lift that does not lie over the one below on
  // purpose, so Grid does not say it is shifted. Optional and never defaulted (version 1).
  overhang: z.enum(OVERHANG_MEANT).optional(),
  // LVL-41: a room used as a lift states its car (LiftCarSchema); any room of the shaft may, and
  // the access measure reads it on every way through the lift. Read only on a lift. Optional and
  // never defaulted (version 1).
  liftCar: LiftCarSchema.optional(),
  // LVL-46: the floors and places a room used as a lift serves, by name, drawn or not
  // (`types/serves.ts`). Optional and never defaulted (version 1).
  serves: ServesSchema.optional(),
  // CNT-5: the firm's own type for the room, as its room data sheets name it ("B2 double
  // bedroom", "Consult A"), beside the fixed `use`. Grid keeps it and reads nothing from it.
  // Optional and never defaulted (version 1).
  roomType: text('name').optional(),
  // CNT-9 (C9): the room's number as the person states it, text: "101", "G.04", "B-12a". The
  // schedules give it in place of the number Grid counts, and the IFC space takes it as its name.
  // Optional and never defaulted (version 1).
  number: text('id').pipe(z.string().refine((value) => value.trim().length > 0, { message: 'is blank: leave the number out instead' })).optional(),
  // CNT-9 (C9): facts of the person's own. Optional and never defaulted (version 1).
  properties: PropertiesSchema.optional(),
  // CNT-59 (C9): what another tool calls it (IdentitySchema). Optional and never defaulted (version 1).
  identity: IdentitySchema.optional(),
  // CNT-10 (C16): what the work does to it. Optional and never defaulted (version 1).
  phase: PhaseSchema.optional(),
  // CNT-15 (C24): its floor, wall, ceiling and skirting finishes, by the person's own names. A
  // zone's are its part of its room. Optional and never defaulted (version 1).
  finishes: FinishesSchema.optional(),
  // CNT-7 (C26): the room is an outdoor space of this kind (`true`: of no named kind), and whether
  // a roof covers it. Both optional and never defaulted (version 1); `roofed` is read only with
  // `outdoor`.
  outdoor: z.union([OutdoorKindSchema, z.literal(true)]).optional(),
  roofed: z.boolean().optional(),
  // ARE-60: whether the room is heated or cooled, so in the living area under air. Unstated, a
  // room is conditioned unless its use is parking (`isConditioned` in `geometry/areas.ts`). On an
  // outdoor space (C26: to the building, the outside), a void (no floor) or a zone (its room's
  // floor) it is read as nothing. Optional and never defaulted (version 1).
  conditioned: z.boolean().optional(),
})

export const OpeningTypeSchema = z.enum(['door', 'window', 'opening'])

/** What an opening's anchor measures from: an end of its wall, or a side of the drawing. */
export const ANCHOR_FROM = ['start', 'end', ...COMPASS_SIDES] as const

/**
 * WRT-3 (C2, reopened; lab WR-4): what an opening's place is kept from when Grid's edits change
 * its wall. `offset` stays the one place the opening is drawn from (C2); the anchor only tells
 * an edit what to keep. `from` is an end of the wall (`start`, `end`, or the end toward a side
 * of the drawing, so the wall's direction need not be known) or, with `room`, that room's
 * inside face on that side: the opening keeps the distance from it to its own nearer edge, as
 * rooms text writes `0.4 from west of hall`. Unstated, an edit keeps the opening where it is in
 * the building. Optional and never defaulted (version 1).
 */
export const OpeningAnchorSchema = z
  .object({
    from: z.enum(ANCHOR_FROM),
    room: text('id').pipe(z.string().min(1)).optional(),
  })
  .superRefine((anchor, ctx) => {
    if (anchor.room !== undefined && (anchor.from === 'start' || anchor.from === 'end')) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['from'], message: 'measures from a side of the room it names: north, east, south or west, not an end of the wall' })
    }
  })

/**
 * CNT-14 (C20): the kinds of door, and of window, a plan may state. A door with no kind is a
 * single swinging leaf, as every door was before (version 1). `single` and `double` are one or
 * two hinged leaves; `sliding` slides along its wall, `pocket` into it; `folding` folds to one
 * side in panels; `roller` rolls up and `garage` lifts overhead; `double-acting` (WRT-104) is one
 * leaf that swings both ways, into the rooms on both faces of its wall. A window may be `single` or
 * `double` (one or two hinged casements), `sliding`, `fixed` (nothing opens) or `high-level` (set
 * high in its wall, above the plan's cut), or `hatch` (WRT-109): a serving hatch, a lined hole
 * with its sill and head and no glass, between two rooms by design. A window with no kind is drawn
 * and measured as before. WRT-113: a door may be a `shopfront`, one glazed screen the opening's
 * width and height holding one swinging leaf (its `opens`, at `opens.at` along it), with a solid
 * stall riser under the fixed glazing (`riser`) and a transom light over the leaf.
 */
export const DOOR_KINDS = ['single', 'double', 'sliding', 'pocket', 'folding', 'roller', 'garage', 'double-acting', 'shopfront'] as const
export const WINDOW_KINDS = ['single', 'double', 'sliding', 'fixed', 'high-level', 'hatch'] as const
export const OPENING_KINDS = ['single', 'double', 'sliding', 'pocket', 'folding', 'roller', 'garage', 'double-acting', 'fixed', 'high-level', 'hatch', 'shopfront'] as const
export type DoorKind = (typeof DOOR_KINDS)[number]
export type WindowKind = (typeof WINDOW_KINDS)[number]
export type OpeningKind = (typeof OPENING_KINDS)[number]

/**
 * CNT-14: the part of a door or window that opens, when it is not the whole of it: a door's leaf
 * beside a fixed panel, the main leaf of a pair, a window's casement. `width` is along the wall and
 * `height` from its foot; unstated, the height is the opening's. It is at the end the door hangs
 * from (`hinge`), else at the wall's start end. Unstated, the whole opening opens (version 1).
 */
export const OpeningPartSchema = z.object({
  width: finite().positive(),
  height: finite().positive().optional(),
  // WRT-113 (C20): a shopfront's leaf, from the opening's edge nearer its wall's start (C2) to the
  // leaf's nearer edge. Optional and never defaulted (version 1): unstated, the part is at an end.
  at: finite().nonnegative().optional(),
})

/**
 * ARE-104: the states a door or doorless opening may be in, when it is not simply in use.
 * `locked` and `out-of-use` (closed for a time: works, a stair shut for repairs) are passed by
 * nobody, either way; `exit-only` is passed on a way out only, never on a way in or between two
 * rooms. A window's state is read as nothing.
 */
export const DOOR_STATES = ['locked', 'out-of-use', 'exit-only'] as const

/**
 * VEW-119 (C2): the words for where a door's or window's frame stands in the depth of its wall:
 * flush with its inside face, in its middle, or flush with its outside face. A number in their
 * place is a depth in metres from the outside face to the frame.
 */
export const OPENING_SET_PLACES = ['inside', 'middle', 'outside'] as const
export type OpeningSetPlace = (typeof OPENING_SET_PLACES)[number]
export type DoorState = (typeof DOOR_STATES)[number]

/** CNT-15 (C24): an opening's own `typed` from what `withTypes` marked; a file's own is not read. */
function withOpeningTyped(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw
  const typed = (raw as Record<symbol, unknown>)[FROM_TYPE]
  const record = raw as Record<string, unknown>
  if (!Object.hasOwn(record, 'typed') && !(Array.isArray(typed) && typed.length > 0)) return raw
  const opening: Record<string, unknown> = { ...record }
  delete opening.typed
  if (Array.isArray(typed) && typed.length > 0) opening.typed = typed
  return opening
}

/** An opening's fields, as an object. Read an opening with `OpeningSchema`, which also records `typed`. */
export const OpeningFieldsSchema = z.object({
  id: text('id'),
  wall: text('id'),
  type: OpeningTypeSchema,
  // C2: distance from wall.start to the NEAR edge of the opening, along the wall axis (m)
  offset: finite().nonnegative(),
  width: finite().positive(),
  // Height from the floor to the bottom of the opening; 0 for doors (sill at floor)
  sill: finite().nonnegative().default(0),
  height: finite().positive(),
  // Doors only. Optional and never defaulted: absent means "not decided",
  // and an undecided door draws no swing. `hinge` names the end of the opening
  // along the wall axis; `start` is the end nearer wall.start (the C2 datum).
  // `swing` names the face the door opens toward; `left` is the face the wall
  // normal points at (90 degrees counter-clockwise from start->end), as in
  // geometry/wall.ts `wallFaces`.
  hinge: z.enum(['start', 'end']).optional(),
  swing: z.enum(['left', 'right']).optional(),
  // CNT-14 (C20): its kind (`DOOR_KINDS`, `WINDOW_KINDS`) and the part of it that opens
  // (`OpeningPartSchema`). Optional and never defaulted (version 1): a door that states no kind is
  // one swinging leaf, and the whole of an opening opens.
  kind: z.enum(OPENING_KINDS).optional(),
  opens: OpeningPartSchema.optional(),
  // WRT-109 (C20): a window whose top follows the roof over its wall (its wall's top, less
  // `roofGlazingHead`), its `height` then its highest reach above its sill. Optional and never
  // defaulted (version 1): unstated, its top is level at its sill plus its height.
  toRoof: z.literal(true).optional(),
  // WRT-113 (C20): a shopfront's stall riser, the solid panel under its fixed glazing, its height
  // from the opening's foot. Optional and never defaulted (version 1): unstated, glass to the foot.
  riser: finite().positive().optional(),
  // WRT-3: what its place is kept from when an edit changes its wall (OpeningAnchorSchema).
  anchor: OpeningAnchorSchema.optional(),
  // LVL-38 (C19): on a wall through floors, the floor its sill is measured from: one the wall
  // stands on. Optional and never defaulted (version 1): unstated, the wall's own floor.
  floor: text('id').pipe(z.string().min(1)).optional(),
  // ARE-93 (C7): the level of the ground a door opens onto, in metres from the plan's datum (the
  // one `site.ground` and a floor's `elevation` use): a street door on a hillside house's top
  // floor. Optional and never defaulted (version 1): unstated, the site's ground is read.
  ontoGround: finite().optional(),
  // CNT-9 (C9): facts of the person's own. Optional and never defaulted (version 1).
  properties: PropertiesSchema.optional(),
  // CNT-59 (C9): what another tool calls it (IdentitySchema). Optional and never defaulted (version 1).
  identity: IdentitySchema.optional(),
  // CNT-10 (C16): what the work does to it; unstated, its wall's when that is demolished or new.
  // Optional and never defaulted (version 1).
  phase: PhaseSchema.optional(),
  // CNT-15 (C24): a door's type, by id in `types.doors`, and a window's, by id in `types.windows`:
  // each fills what the opening leaves out. Optional and never defaulted (version 1).
  doorType: text('id').pipe(z.string().min(1)).optional(),
  windowType: text('id').pipe(z.string().min(1)).optional(),
  // VEW-119 (C2): where its frame stands in the depth of its wall (OPENING_SET_PLACES, or metres
  // in from the outside face; `geometry/openingSet.ts`). Optional and never defaulted (version 1).
  set: z.union([z.enum(OPENING_SET_PLACES), finite().nonnegative()]).optional(),
  // ARE-104: whether a door or doorless opening can be passed (DOOR_STATES). Read by the route
  // graph alone (`floorGraph`). Optional and never defaulted (version 1): unstated, it is in use.
  state: z.enum(DOOR_STATES).optional(),
  // CNT-15: what its type filled in (`withTypes`). Grid's reading only, never written back.
  typed: z.array(z.enum(TYPED_VALUES)).optional(),
})

export const OpeningSchema = z.preprocess(withOpeningTyped, OpeningFieldsSchema)

/** LVL-8: the most floors above its own that one opening pattern may be repeated on. */
export const PATTERN_FLOORS_MAX = 200

/**
 * LVL-8 (C12): the one opening a pattern repeats: an opening without its id, wall and place, which
 * the pattern gives each copy.
 */
export const PatternOpeningSchema = z.object({
  type: OpeningTypeSchema,
  width: finite().positive(),
  sill: finite().nonnegative().default(0),
  height: finite().positive(),
  hinge: z.enum(['start', 'end']).optional(),
  swing: z.enum(['left', 'right']).optional(),
  // CNT-14 (C20): its kind and the part of it that opens, carried into every opening it makes.
  kind: z.enum(OPENING_KINDS).optional(),
  opens: OpeningPartSchema.optional(),
  // CNT-15 (C24): its door or window type, carried into every opening it makes; the type fills
  // what the pattern's opening leaves out.
  doorType: text('id').pipe(z.string().min(1)).optional(),
  windowType: text('id').pipe(z.string().min(1)).optional(),
})

/**
 * LVL-8 (C12): a facade's rhythm, stated once. On `wall`, between `margins.start` metres from its
 * start and `margins.end` from its end (each 0 when unstated), along its axis:
 *
 * - `count` alone: that many openings, spread evenly, the first at the start margin and the last
 *   at the end margin (one alone sits in the middle);
 * - `spacing` alone: an opening every `spacing` metres, centre to centre, from the start margin,
 *   as many as fit before the end margin;
 * - both: `count` openings `spacing` apart, from the start margin.
 *
 * `floors` names the floors above to repeat it on: on each, the openings stand where they stand on
 * this wall, on the wall in the same line. Optional and never defaulted (version 1).
 */
export const OpeningPatternSchema = z
  .object({
    id: text('id'),
    wall: text('id'),
    opening: PatternOpeningSchema,
    count: z.number().int().positive().max(PARTS_MAX).optional(),
    spacing: finite().positive().optional(),
    margins: z.object({ start: finite().nonnegative().optional(), end: finite().nonnegative().optional() }).optional(),
    floors: z.array(text('id').pipe(z.string().min(1))).max(PATTERN_FLOORS_MAX).optional(),
  })
  .superRefine((pattern, ctx) => {
    if (pattern.count === undefined && pattern.spacing === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['count'], message: 'needs a count, a spacing or both: how many openings, or how far apart' })
    }
  })

/**
 * HND-10 (C31): how a trace image's scale is set from two points on it and the length between
 * them: `from` and `to` in the picture's own pixels, from its top-left corner with y down, and
 * `length`, the length they lie apart on the building, in metres.
 */
export const TraceCalibrationSchema = z.object({
  from: Vec2,
  to: Vec2,
  length: finite().positive(),
}).superRefine((calibration, ctx) => {
  if (calibration.from[0] === calibration.to[0] && calibration.from[1] === calibration.to[1]) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: english(said('read.trace.samePoint')) })
  }
})

export const ReferenceImageSchema = z.object({
  // Path relative to the project directory
  path: text('path'),
  opacity: finite().min(0).max(1).default(0.4),
  // Bumped on every write. The destination filename is stable
  // (assets/reference.<ext>), so replacing an image with one of the same
  // extension changes no other field — without this the renderer would keep
  // showing the previous picture until a reload.
  updatedAt: finite().optional(),
  // HND-10 (C31): the floor it is traced on, where its top-left corner lies on the plan, its turn
  // and its scale, stated (`scale`, metres per pixel) or set from two points (`calibration`).
  // Optional and never defaulted (version 1).
  floor: text('id').pipe(z.string().min(1)).optional(),
  at: Vec2.optional(),
  rotation: finite().optional(),
  scale: finite().positive().optional(),
  calibration: TraceCalibrationSchema.optional(),
  // VEW-67 (C31): for a PDF, the page whose picture is traced, from 1. Optional (version 1).
  page: finite().int().positive().optional(),
}).superRefine((image, ctx) => {
  if (image.scale !== undefined && image.calibration !== undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['scale'], message: english(said('read.trace.scaleAndCalibration')) })
  }
})

/** LVL-3: the most points a stair's walking line may have: a foot, a head and the turns between. */
export const STAIR_RUN_MAX = 64

/**
 * LVL-3 (decided in LVL-2): a stair is a designed object, stated once across the two floors it
 * joins. The plan says what is meant (where it starts and ends, how wide it is, and the line a
 * person walks up it) and Grid works out the rest: the rise from the floors' levels (LVL-1), the
 * number of risers, their height, the going and the pitch (`planStairs` in the geometry core),
 * and which room it leaves from and arrives in, which joins the two floors for the way-out check.
 * Optional and never defaulted, so a plan written before LVL-3 reads with no key added (version 1).
 */
/**
 * A straight stair said by its two ends, `start` and `end`, as the lab's agents first wrote one
 * (lab H-1, h01a), is read as the walking line `[start, end]`. Only when it states no `run`.
 */
export function withRunFromEnds(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw
  const stair = raw as Record<string, unknown>
  if (stair.run !== undefined || stair.start === undefined || stair.end === undefined) return raw
  const { start, end, ...rest } = stair
  return { ...rest, run: [start, end] }
}

/** LVL-35: the most a curved stair may turn, either way, in degrees: three whole turns. */
export const STAIR_SWEEP_MAX = 1080

/**
 * LVL-35: what makes a stair curved or spiral. Its walking line is the arc round `centre` from
 * the stair's first point, turning `sweep` degrees (counter-clockwise positive, as a curved wall's
 * C21), to its second; its radius is the distance from the centre to the first point. A sweep
 * may pass a whole turn: a spiral that turns more than once between its two floors.
 */
export const StairArcSchema = z.object({
  centre: Vec2,
  sweep: finite().refine((value) => value !== 0 && Math.abs(value) <= STAIR_SWEEP_MAX, {
    message: english(said('read.stair.arcSweep', { most: STAIR_SWEEP_MAX })),
  }),
})

/**
 * LVL-35: what a stair is: a `stair` of treads (unstated), a `ladder` of rungs, or an
 * `escalator`, moving steps on a truss. Each is laid out the same way and joins its floors for
 * routes; each has its own symbol, section and 3D, and only a stair is asked about its going.
 * LVL-54: an `inclined-lift`, a car on a track up a slope, is a lift: drawn as its track and car,
 * never a way out and never asked about its going; a `stair-lift` is a stair of treads with a
 * chair on a rail along it, a stair in every other way.
 */
export const STAIR_KINDS = ['stair', 'ladder', 'escalator', 'inclined-lift', 'stair-lift'] as const

export const StairSchema = z.preprocess(withRunFromEnds, z.object({
  id: text('id'),
  name: text('name').optional(),
  // The floor the walking line starts on and the floor it ends on. Either may be the higher.
  from: text('id').pipe(z.string().min(1)),
  to: text('id').pipe(z.string().min(1)),
  // Metres: the width of the flight, measured across the walking line, which runs down its middle.
  width: finite().positive(),
  // The walking line, in plan coordinates (C4): from the edge of the stair on `from` (the middle
  // of its first riser there) to its edge on `to`. A straight flight has two points; each point
  // between is a turn, with a square landing as wide as the flight centred on it. A straight
  // stair may say its two points as `start` and `end` instead (`withRunFromEnds`).
  run: z
    .array(Vec2)
    .min(2)
    .superRefine((list, ctx) => {
      if (list.length <= STAIR_RUN_MAX) return
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `has ${list.length.toLocaleString('en-US')} points; a stair's walking line may have at most ${STAIR_RUN_MAX}`,
      })
    }),
  // How many risers, when the design has chosen. Unstated, Grid works it out from the rise and
  // the walking line's length. Optional and never defaulted.
  risers: z.number().int().positive().optional(),
  // LVL-35: a curved or spiral stair: its walking line runs from `run`'s first point round
  // `arc.centre` by `arc.sweep` to its second, one curved flight with no landing. Its `run` has
  // two points. Optional and never defaulted (version 1).
  arc: StairArcSchema.optional(),
  // LVL-35: a ladder or an escalator; a stair when unstated. Optional and never defaulted.
  kind: z.enum(STAIR_KINDS).optional(),
  // LVL-46: the floors and places it serves, by name, drawn or not (`types/serves.ts`). Optional
  // and never defaulted (version 1).
  serves: ServesSchema.optional(),
}).superRefine((stair, ctx) => {
  if (stair.arc !== undefined && stair.run.length !== 2) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['run'], message: english(said('read.stair.arcRun')) })
  }
}))

/**
 * CNT-12: the fixtures an item may be. CNT-11 decided fixtures first, because the checks need
 * them. `kitchen-run` is a run of base units with its worktop, the sink and hob in it.
 */
export const FIXTURE_KINDS = ['toilet', 'basin', 'shower', 'bath', 'kitchen-run'] as const

/**
 * CNT-20 (C30): the furniture an item may be, Grid's own plain symbols: a bed, a table (a side
 * table is a small one), a chair, a sofa and a storage unit (a wardrobe, a cupboard, shelves).
 * CNT-42: and an armchair, a stool, a desk, a rug (which lies on the floor, so things stand on
 * it) and a plant, each counted as its own kind. Furniture is drawn, exported and checked as a
 * fixture is, and takes no free floor: it can be moved.
 */
export const FURNITURE_KINDS = ['bed', 'table', 'chair', 'sofa', 'storage', 'armchair', 'stool', 'desk', 'rug', 'plant'] as const

/**
 * CNT-47 (C30): the equipment an item may be: a server rack, a generator, a pump, a tank, a fixed
 * seat, a pew, an altar, a fume cupboard, a lab bench, a safety shower, a kennel, an exam table, a
 * clinical sink, a pendant (CNT-66: a ceiling pendant or boom beside a bed's head), and `equipment`, any other thing, drawn as a plain box at the size and height it
 * is given and called by its label. Equipment is a fixture: it takes the floor it stands on.
 */
export const EQUIPMENT_KINDS = ['rack', 'generator', 'pump', 'tank', 'seat', 'pew', 'altar', 'fume-cupboard', 'lab-bench', 'safety-shower', 'kennel', 'exam-table', 'clinical-sink', 'pendant', 'equipment'] as const

/**
 * The kinds Grid holds itself, fixtures first. Another kind is added through the kinds registry
 * (`registerItemKind` in `geometry/itemKinds.ts`), never by adding to this list alone.
 */
/**
 * CNT-52 (C30): the things an item may be that stand at a point: an extinguisher, a defibrillator
 * (`aed`), a fire alarm call point, a first aid point, a sensor, a desk position (`desk-point`;
 * `desk` is the furniture), a game's spawn point and a camera, then the fire and wayfinding set:
 * you are here, a hose reel, a fire door's mark, an exit, a refuge and an assembly point. A point
 * takes no floor and is in no item's way; its `size` is the size its symbol is drawn at and its
 * `height` the height it is shown at.
 */
/**
 * CNT-55 (C30): the bathroom's own kinds besides Grid's first fixtures: a bidet, a urinal, a vanity
 * (a basin in a counter unit), a double basin, a towel radiator and a shower screen (a glass panel,
 * set on a tray's edge). All are fixtures.
 */
export const SANITARY_KINDS = ['bidet', 'urinal', 'vanity', 'double-basin', 'towel-radiator', 'shower-screen'] as const

/**
 * CNT-55 (C30): the kitchen's own kinds: a sink and a hob (each set into a worktop), an oven, a
 * fridge (a fridge-freezer is a tall one), a tall unit and a wall unit (hung above the floor, at
 * its `elevation`), then a commercial kitchen's pieces, drawn with their label: a range, a fryer,
 * a prep table, a dishwasher and a hood (hung above the floor). All are fixtures.
 */
export const KITCHEN_KINDS = ['sink', 'hob', 'oven', 'fridge', 'tall-unit', 'wall-unit', 'range', 'fryer', 'prep-table', 'dishwasher', 'hood'] as const

/**
 * CNT-55 (C30): the plain words a kind may be written in, read as the kind (`readItemKind`), as a
 * word that plainly means a use is read as the use (`USE_WORDS`). Folded first: lower case,
 * letters and digits only, so `WC`, `W.C.` and `wc` are one word.
 */
export const ITEM_KIND_WORDS: Readonly<Record<string, string>> = {
  wc: 'toilet',
  loo: 'toilet',
  lavatory: 'toilet',
  watercloset: 'toilet',
  toiletpan: 'toilet',
  tub: 'bath',
  bathtub: 'bath',
  washbasin: 'basin',
  handbasin: 'basin',
  washhandbasin: 'basin',
  lavabo: 'basin',
  showertray: 'shower',
  kitchenette: 'kitchen-run',
  worktop: 'kitchen-run',
  baseunit: 'kitchen-run',
  baseunits: 'kitchen-run',
  kitchensink: 'sink',
  cooktop: 'hob',
  stovetop: 'hob',
  cooker: 'oven',
  fridgefreezer: 'fridge',
  refrigerator: 'fridge',
  freezer: 'fridge',
  tallunit: 'tall-unit',
  larder: 'tall-unit',
  wallunit: 'wall-unit',
  wallcabinet: 'wall-unit',
  wallcupboard: 'wall-unit',
  vanityunit: 'vanity',
  doublebasin: 'double-basin',
  twinbasin: 'double-basin',
  towelrail: 'towel-radiator',
  towelradiator: 'towel-radiator',
  showerscreen: 'shower-screen',
  cookingrange: 'range',
  deepfryer: 'fryer',
  preptable: 'prep-table',
  worktable: 'prep-table',
  extracthood: 'hood',
  cookerhood: 'hood',
  couch: 'sofa',
  bar: 'counter',
  barcounter: 'counter',
  banquette: 'bench',
  // CNT-72: the garden's.
  gardenbench: 'bench',
  parkbench: 'bench',
  waterfeature: 'fountain',
  raisedbed: 'planter',
  plantbox: 'planter',
  arbour: 'pergola',
  arbor: 'pergola',
  // CNT-77
  decking: 'deck',
  wardrobe: 'storage',
  cupboard: 'storage',
  // CNT-68
  bookcase: 'shelving',
  bookshelf: 'shelving',
  bookshelves: 'shelving',
  shelves: 'shelving',
  // CNT-70: the lights.
  light: 'ceiling-light',
  lamp: 'ceiling-light',
  ceilinglamp: 'ceiling-light',
  downlight: 'ceiling-light',
  spotlight: 'ceiling-light',
  pendantlight: 'pendant-light',
  pendantlamp: 'pendant-light',
  chandelier: 'pendant-light',
  walllamp: 'wall-light',
  sconce: 'wall-light',
  // SHT-73: the electrical points.
  lightswitch: 'switch',
  outlet: 'socket',
  powersocket: 'socket',
  powerpoint: 'socket',
  receptacle: 'socket',
  datasocket: 'data-point',
  dataoutlet: 'data-point',
  networkpoint: 'data-point',
  swimmingpool: 'pool',
  plungepool: 'pool',
  sump: 'pit',
  servicepit: 'pit',
  inspectionpit: 'pit',
}

/** CNT-55: a kind as `ITEM_KIND_WORDS` holds it: lower case, letters and digits only. */
export const foldKindWord = (word: string): string => word.toLowerCase().replace(/[^a-z0-9]/g, '')

/**
 * CNT-55: a kind as Grid reads it: one of its own, whatever its capitals (`Toilet`); or a plain
 * word for one (`WC`, `loo`, `tub`, `fridge-freezer`). Anything else is left as it is, for the
 * check to name (`item/unknown-kind`) with the kind it most likely means, or for a kind another
 * program registers.
 */
export function readItemKind(value: unknown): unknown {
  if (typeof value !== 'string') return value
  if ((ITEM_KINDS as readonly string[]).includes(value)) return value
  const lower = value.trim().toLowerCase()
  if ((ITEM_KINDS as readonly string[]).includes(lower)) return lower
  const folded = foldKindWord(value)
  const own = ITEM_KINDS.find((kind) => foldKindWord(kind) === folded)
  if (own !== undefined) return own
  return Object.hasOwn(ITEM_KIND_WORDS, folded) ? ITEM_KIND_WORDS[folded] : value
}

/**
 * CNT-62 (C30): the counters and built-in joinery an item may be: a `counter` (a counter or a bar,
 * a top on a solid base, with its stools along its front), a `bench` (a built-in bench seat) and
 * `joinery` (any other built-in unit, drawn as a box and called by its label). Each is a fixture,
 * straight or curved (`curve`), its width its length.
 */
export const JOINERY_KINDS = ['counter', 'bench', 'joinery'] as const

/**
 * CNT-68 (C30): a run of shelving, a library's stack or a store's racking: a fixture, its width its
 * length along the run, its shelves and sides stated in `shelving` and counted as shelf metres.
 */
export const SHELVING_KINDS = ['shelving'] as const

/**
 * CNT-69 (C6): the hollows an item may be: a `pool` (a swimming pool, a plunge pool) and a `pit`
 * (a service pit, a sump), set into the room's floor and described by the item's `hollow`. A tank
 * set into the floor is a `tank` with a `hollow`. Both are fixtures.
 */
export const HOLLOW_KINDS = ['pool', 'pit'] as const

/**
 * CNT-72 (C30): the garden's things an item may be: a `fountain` (a basin with its jet), a
 * `pergola` (posts, beams along its length and slats across it, open beneath) and a `planter`
 * (a box of earth). Each may stand in the open, in no room; a `bench` serves as a garden bench.
 */
export const GARDEN_KINDS = ['fountain', 'pergola', 'planter'] as const

/**
 * CNT-77 (C30): a timber deck, a raised platform of boards on joists and posts: furniture that
 * may stand in the open, its height the top of its boards, its figures stated in `deck`.
 */
export const DECK_KINDS = ['deck'] as const

/** CNT-77: the sides of a deck its steps may go down from, seen from its front. */
export const DECK_SIDES = ['front', 'left', 'right', 'back'] as const
export type DeckSide = (typeof DECK_SIDES)[number]

export const POINT_KINDS = ['extinguisher', 'aed', 'call-point', 'first-aid', 'sensor', 'desk-point', 'spawn', 'camera', 'you-are-here', 'hose-reel', 'fire-door', 'exit', 'refuge', 'assembly-point'] as const

/**
 * CNT-70 (C30): the lights an item may be: a fitting on the ceiling, a shade hung from it on a cord
 * (`pendant-light`, its height its drop from the ceiling) and a fitting on a wall. Each is a point, as an
 * extinguisher is: it takes no floor and is in no one's way; its `elevation` is its mounting
 * height, metres from its room's floor to its underside.
 */
export const LIGHT_KINDS = ['ceiling-light', 'pendant-light', 'wall-light'] as const

/**
 * SHT-73 (C30): the electrical points an item may be, for a lighting and sockets layout: a light
 * switch, a socket and a data point. Each is a point, as a light is: it takes no floor and is in
 * no one's way; its back is against the wall it is on and its `elevation` its mounting height.
 * Placed and drawn only: no circuit, rating or load is stated or worked out.
 */
export const SERVICE_KINDS = ['switch', 'socket', 'data-point'] as const

export const ITEM_KINDS = [...FIXTURE_KINDS, ...FURNITURE_KINDS, ...EQUIPMENT_KINDS, ...SANITARY_KINDS, ...KITCHEN_KINDS, ...JOINERY_KINDS, ...SHELVING_KINDS, ...GARDEN_KINDS, ...HOLLOW_KINDS, ...DECK_KINDS, ...POINT_KINDS, ...LIGHT_KINDS, ...SERVICE_KINDS] as const

export type ItemKind = (typeof ITEM_KINDS)[number]

/**
 * CNT-20 (C30): set by `withLibrary` on an item, the values it took from its library entry, so
 * that its schema records them in `fromLibrary`. A symbol, so no file can write it.
 */
const FROM_LIBRARY = Symbol('values from its library entry')

/** CNT-20: the values of an item that its library entry may fill, and `fromLibrary` may name. */
export const LIBRARY_VALUES = ['kind', 'size', 'height', 'elevation', 'clearance', 'clearSides', 'label'] as const
export type LibraryValue = (typeof LIBRARY_VALUES)[number]

/** CNT-20 (C30): an item's own `fromLibrary` from what `withLibrary` marked; a file's own is not read. */
function withItemFromLibrary(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw
  const filled = (raw as Record<symbol, unknown>)[FROM_LIBRARY]
  const record = raw as Record<string, unknown>
  if (!Object.hasOwn(record, 'fromLibrary') && !(Array.isArray(filled) && filled.length > 0)) return raw
  const item: Record<string, unknown> = { ...record }
  delete item.fromLibrary
  if (Array.isArray(filled) && filled.length > 0) item.fromLibrary = filled
  return item
}

/**
 * CNT-20 (C30): a named size in a library: a kind, its footprint (width along its back, depth to
 * its front), its height and the clear floor it keeps in front of it, all in metres. `source`
 * says where the size comes from: the document, its edition and clause, or the office's own
 * words. Grid's built-in entries are its own sizes, not a code's (`library/builtIn.ts`).
 */
export const LibraryItemSchema = z.object({
  name: text('id'),
  kind: text('id'),
  size: z.tuple([finite().positive(), finite().positive()]),
  height: finite().positive(),
  // CNT-55: metres from the floor to its underside, for a thing hung on a wall (a wall unit).
  elevation: finite().nonnegative().optional(),
  clearance: finite().nonnegative().optional(),
  // CNT-66: the clear floor kept behind it and at its left and right, as an item's `clearSides`.
  clearSides: z
    .object({ back: finite().nonnegative().optional(), left: finite().nonnegative().optional(), right: finite().nonnegative().optional() })
    .strict()
    .optional(),
  label: text('name').optional(),
  source: text('name').optional(),
})

/** CNT-73 (C6): the most legs a run may turn into past its own length. */
export const RUN_LEGS_MAX = 16

/** CNT-73 (C6): what a unit along a run may be: an appliance is a slot for one (a dishwasher), a filler a strip. */
export const RUN_UNIT_KINDS = ['cupboard', 'drawers', 'sink', 'hob', 'corner', 'appliance', 'filler'] as const
export type RunUnitKind = (typeof RUN_UNIT_KINDS)[number]

/** CNT-73 (C6): which way a leg turns from the leg before it: toward the run's front (in) or its back (out). */
export const RUN_CORNERS = ['in', 'out'] as const

/**
 * CNT-73 (C6): a run of fitted units along walls. The item itself is its first leg: `size[0]` that
 * leg's length along its back, `size[1]` the run's depth. Each of `legs` turns a right angle at the
 * far end of the leg before it (its right, facing out of its front), `in` toward the run's front
 * (a room's inside corner, unstated) or `out` toward its back, and runs `length` metres along its
 * back. `units` stand along the run's back from its start, in order, each `width` wide; a sink or
 * hob unit's `cutout` is the hole in the worktop over it, width along the run by depth. `worktop`:
 * its `thickness`, its `overhang` past the units' front (none, unstated) and `stock`, the longest
 * length a piece is cut from. `plinth` is the plinth's height and `cornice` the depth of the wall
 * units a cornice runs along. Every figure is the author's: unstated, the cut list says so.
 */
export const RunSchema = z
  .object({
    legs: z
      .array(z.object({ length: finite().positive(), corner: z.enum(RUN_CORNERS).optional() }).strict())
      .max(RUN_LEGS_MAX)
      .optional(),
    units: z
      .array(
        z
          .object({
            width: finite().positive(),
            kind: z.enum(RUN_UNIT_KINDS).optional(),
            label: text('name').optional(),
            cutout: z.tuple([finite().positive(), finite().positive()]).optional(),
          })
          .strict()
      )
      .max(PARTS_MAX)
      .optional(),
    worktop: z
      .object({ thickness: finite().positive().optional(), overhang: finite().nonnegative().optional(), stock: finite().positive().optional() })
      .strict()
      .optional(),
    plinth: finite().positive().optional(),
    cornice: finite().positive().optional(),
  })
  .strict()

/**
 * CNT-69 (C6): a hollow set into the floor of the room an item stands in: a pool, a tank, a pit.
 * `depth` is metres from the room's floor down to its bottom; `water` metres of water over its
 * bottom (unstated, it is dry); `coping` metres its coping's top stands above the room's floor
 * (unstated, flush with it); `outline` its edge, each point metres from the item's `at` along its
 * width (to its right, seen from its front) and towards its front, turned with it (unstated, its
 * footprint).
 */
export const HollowSchema = z
  .object({
    depth: finite().positive(),
    water: finite().nonnegative().optional(),
    coping: finite().nonnegative().optional(),
    outline: z.array(Vec2).min(3).max(PARTS_MAX).optional(),
  })
  .strict()

/**
 * CNT-69: an item that states a hollow may leave out its `height`, read as the hollow's depth (a
 * hollow's height is never read), and with an outline its `size`, read as the box round the
 * outline, its middle at `at`. What it states is kept.
 */
function withHollowFilled(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw
  const record = raw as Record<string, unknown>
  const hollow = record['hollow']
  if (typeof hollow !== 'object' || hollow === null || Array.isArray(hollow)) return raw
  const depth = (hollow as Record<string, unknown>)['depth']
  const outline = (hollow as Record<string, unknown>)['outline']
  const fillHeight = record['height'] === undefined && typeof depth === 'number' && depth > 0
  let size: [number, number] | null = null
  if (record['size'] === undefined && Array.isArray(outline) && outline.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && Number.isFinite(v)))) {
    const points = outline as [number, number][]
    const across = Math.max(0, ...points.map((p) => Math.abs(p[0])))
    const front = Math.max(0, ...points.map((p) => Math.abs(p[1])))
    if (across > 0 && front > 0) size = [2 * across, 2 * front]
  }
  if (!fillHeight && size === null) return raw
  return { ...record, ...(fillHeight ? { height: depth } : {}), ...(size === null ? {} : { size }) }
}

/**
 * CNT-12 (C6): a fixture placed on a floor. It is never a wall and never a room: it adds no
 * floor area, closes no room and takes no part in a room's outline.
 *
 * `at` is the middle of its footprint on the plan. `size` is its width, along its back, and its
 * depth, from its back to its front. Unturned, its back faces -Y (down the 2D view) and its front
 * +Y; `turn` turns it counter-clockwise about `at`, in degrees. `height` is from the floor of the
 * room it stands in to its top. Every figure is the author's: Grid gives a fixture no size of its
 * own. `kind` is read as written, so a kind this version does not hold (a table) is left out with
 * a note (`item/unknown-kind`) instead of refusing the whole plan.
 */
export const ItemSchema = z.preprocess(
  (raw) => withHollowFilled(withItemFromLibrary(raw)),
  z.object({
    id: text('id'),
    // CNT-55: a plain word for a kind is read as it (`readItemKind`): `WC` is a toilet.
    kind: z.preprocess(readItemKind, text('id')),
    at: Vec2,
    size: z.tuple([finite().positive(), finite().positive()]),
    height: finite().positive(),
    // CNT-55 (C6): metres from the floor of the room it stands in to its underside: a wall unit
    // hung 1.45 m up, a wall-hung WC. Its `height` is then its own, underside to top. Optional and
    // never defaulted: unstated, it stands on the floor.
    elevation: finite().nonnegative().optional(),
    // Optional and never defaulted: unstated, the item is not turned.
    turn: finite().optional(),
    // What the drawing and an export call it: "WC", "Island". Unstated, its kind.
    label: text('name').optional(),
    // C5: unstated means the ground floor.
    floor: text('id').pipe(z.string().min(1)).optional(),
    // CNT-20 (C30): the library entry it was placed from, by name: the plan's own `library`,
    // else Grid's built-in one. The entry fills what the item leaves out (`withLibrary`).
    library: text('id').optional(),
    // CNT-20 (C30): metres of clear floor kept in front of it, as wide as it is. Optional and
    // never defaulted: unstated, nothing is kept clear and nothing checks it.
    clearance: finite().nonnegative().optional(),
    // CNT-47 (C30): metres of clear floor kept behind it (as wide as it is) and at its left and
    // right (as deep as it is): its own left, facing out of its front, the side its width starts from. Each optional and never
    // defaulted: unstated, nothing is kept clear there.
    clearSides: z
      .object({ back: finite().nonnegative().optional(), left: finite().nonnegative().optional(), right: finite().nonnegative().optional() })
      .strict()
      .optional(),
    // CNT-62 (C6): the curve it is bent to, a curved bar or bench: `radius` metres from the
    // curve's centre to its middle line, the centre `behind` it (its front bows out, the default)
    // or in `front` of it. Its width is then its length along its middle line, and `at` the
    // middle of that line, halfway along. Optional and never defaulted: unstated, it is straight.
    curve: z
      .object({ radius: finite().positive(), centre: z.enum(['behind', 'front']).optional() })
      .strict()
      .optional(),
    // CNT-62 (C6): how many stools stand along its front, a counter's or a bar's, drawn there and
    // counted as seats. Optional and never defaulted: unstated, none.
    stools: z.number().int().nonnegative().max(PARTS_MAX).optional(),
    // CNT-62 (C6): the opening it stands in as a serving pass, by id: that opening is then a pass,
    // never a way through, and the item does not block it. Optional and never defaulted.
    pass: text('id').pipe(z.string().min(1)).optional(),
    // CNT-68 (C6): its shelves, how many high, and its sides, 1 (its front) or 2 (front and back):
    // a run of shelving's shelf metres. Optional and never defaulted: unstated, no shelves are
    // counted; `sides` unstated is read as 1.
    shelving: z
      .object({ shelves: z.number().int().positive().max(PARTS_MAX), sides: z.union([z.literal(1), z.literal(2)]).optional() })
      .strict()
      .optional(),
    // CNT-69 (C6): a hollow set into its room's floor: a pool, a tank in the floor, a pit. Optional
    // and never defaulted: unstated, the item stands on the floor as before.
    hollow: HollowSchema.optional(),
    // CNT-73 (C6): a run of fitted units, a kitchen's: the legs it turns into past its own
    // length, its units by width, its worktop, plinth and cornice. Optional and never
    // defaulted: unstated, it is one straight item, as before.
    run: RunSchema.optional(),
    // CNT-77 (C6): a deck's own figures: its joists' spacing, its posts' farthest span and its
    // steps' side and width. Optional and never defaulted: unstated, Grid's own drawing sizes.
    deck: z
      .object({
        joists: finite().positive().optional(),
        posts: finite().positive().optional(),
        steps: z.object({ side: z.enum(DECK_SIDES), width: finite().positive().optional() }).strict().optional(),
      })
      .strict()
      .optional(),
    // CNT-52 (C9): facts of the person's own: an extinguisher's type, a sensor's address.
    properties: PropertiesSchema.optional(),
    // CNT-74 (C16): what the work does to it: an old bath `demolished`, its replacement `new`.
    phase: PhaseSchema.optional(),
    // CNT-20: what its library entry filled in (`withLibrary`). Grid's reading only, never written back.
    fromLibrary: z.array(z.enum(LIBRARY_VALUES)).optional(),
  })
)

/**
 * SHT-7: what writing on the drawing can be. A `note` is text, a `tag` short text in a box, a
 * `symbol` one of `ANNOTATION_SYMBOLS`, and a `key` the drawing's key, listing what it shows.
 */
export const ANNOTATION_KINDS = ['note', 'tag', 'symbol', 'key'] as const
export type AnnotationKind = (typeof ANNOTATION_KINDS)[number]

/** SHT-7: the symbols a drawing can carry: a north arrow, and the way in. */
export const ANNOTATION_SYMBOLS = ['north', 'entrance'] as const

/**
 * SHT-7: writing on the drawing. It is drawn and exported as text, and never measured or checked.
 *
 * It is placed at a point (`at`, in plan metres) or in a room (`room`, by id: under the room's
 * name), never both; a key placed by neither goes under the drawing. `floor` is the floor a note
 * placed at a point is on (C5: unstated, the ground floor); a note in a room is on its room's.
 * `turn` turns a symbol, in degrees counter-clockwise: a north arrow points up the drawing when
 * unturned. One object for every kind, so a field the format does not have is named (MSG-4).
 */
export const AnnotationSchema = z
  .object({
    id: text('id'),
    kind: z.enum(ANNOTATION_KINDS),
    text: text('name').optional(),
    symbol: z.enum(ANNOTATION_SYMBOLS).optional(),
    at: Vec2.optional(),
    room: text('id').optional(),
    floor: text('id').pipe(z.string().min(1)).optional(),
    turn: finite().optional(),
  })
  .superRefine((note, ctx) => {
    const say = (message: string, path: string): void => ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: [path] })
    if (note.at !== undefined && note.room !== undefined) say('is placed both at a point and in a room: give one, at or room', 'room')
    if ((note.kind === 'note' || note.kind === 'tag') && (note.text === undefined || note.text.trim() === '')) say(`a ${note.kind} needs its text`, 'text')
    if (note.kind === 'symbol' && note.symbol === undefined) say(`a symbol needs which one: ${ANNOTATION_SYMBOLS.join(' or ')}`, 'symbol')
    if (note.kind !== 'key' && note.at === undefined && note.room === undefined) say(`a ${note.kind} needs a place: at, a point, or room, a room's id`, 'at')
  })

/** SHT-7: what a sketch item is: a line through points, an arc, a rectangle, a closed shape, or text. */
export const SKETCH_KINDS = ['line', 'arc', 'rect', 'shape', 'text'] as const
export type SketchKind = (typeof SKETCH_KINDS)[number]

/**
 * SHT-7: a sketch item, drawn in every plan view and exported on a layer of its own, and never
 * measured, checked or taken as a wall, a room or anything Grid understands: a garden, a street,
 * a fence, a hatch, an option's outline.
 *
 * `category` is the author's word for what it is ("garden", "street"): it names its layer in an
 * export and its entry in the key. `points` for a line (two or more) and a shape (three or
 * more); `from` and `to`, two opposite corners, for a rect; `at`, `radius`, `start` and `end`
 * (degrees counter-clockwise from +X, the arc running counter-clockwise) for an arc; `at` and
 * `text` for text. `floor`: C5, unstated is the ground floor.
 */
export const SketchItemSchema = z
  .object({
    id: text('id'),
    kind: z.enum(SKETCH_KINDS),
    category: text('id').pipe(z.string().min(1)),
    floor: text('id').pipe(z.string().min(1)).optional(),
    points: z.array(Vec2).max(BOUNDARY_MAX).optional(),
    from: Vec2.optional(),
    to: Vec2.optional(),
    at: Vec2.optional(),
    radius: finite().positive().optional(),
    start: finite().optional(),
    end: finite().optional(),
    text: text('name').optional(),
  })
  .superRefine((item, ctx) => {
    const need = (ok: boolean, message: string, path: string): void => {
      if (!ok) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `a sketch ${item.kind} needs ${message}`, path: [path] })
    }
    if (item.kind === 'line') need((item.points?.length ?? 0) >= 2, 'points, two or more', 'points')
    if (item.kind === 'shape') need((item.points?.length ?? 0) >= 3, 'points, three or more', 'points')
    if (item.kind === 'rect') {
      need(item.from !== undefined, 'from, one corner', 'from')
      need(item.to !== undefined, 'to, the opposite corner', 'to')
    }
    if (item.kind === 'arc') {
      need(item.at !== undefined, 'at, its centre', 'at')
      need(item.radius !== undefined, 'radius', 'radius')
      need(item.start !== undefined && item.end !== undefined, 'start and end, in degrees', 'start')
    }
    if (item.kind === 'text') {
      need(item.at !== undefined, 'at, where the text goes', 'at')
      need(item.text !== undefined && item.text.trim() !== '', 'its text', 'text')
    }
  })

/** CNT-3 (C7): which way +Y runs on the drawing, with +X to the right. `up` is C4. */
export const Y_AXES = ['up', 'down'] as const
export type YAxis = (typeof Y_AXES)[number]

/**
 * CNT-3 (C7): the front of the building: the outside face of a wall, or of the wall an opening
 * (the front door) is in. Exactly one of the two.
 */
export const FrontSchema = z
  .object({
    wall: text('id').pipe(z.string().min(1)).optional(),
    opening: text('id').pipe(z.string().min(1)).optional(),
  })
  .superRefine((front, ctx) => {
    if ((front.wall === undefined) === (front.opening === undefined)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['wall'], message: 'names the front by one part: wall, a wall\'s id, or opening, an opening\'s id' })
    }
  })

/**
 * BRF-3 (C13): what the site holds on the ground: fences, gates, paths, paving, trees and pools.
 * Each kind is the site's own, never a wall, a room or a fixture: it adds no wall, no area, no
 * storey height, and is drawn in its own style on the ground floor's plan.
 *
 * WRT-90: and the rest of the ground round a building: parking (its `bays` counted), a bike
 * store, lawn, a courtyard, a planting bed, a deck, steps, a pergola, a pond, a road and a street
 * (a middle line and a width, as a path), a hedge, a kerb, edging, a retaining wall (lines), a
 * lighting point and an assembly point. `other` is a thing of a kind Grid does not know, kept with
 * its word as its label rather than dropped.
 *
 * ARE-89: a vehicle `lane` (a centre line and a width, as a road, where vehicles queue or drive:
 * a ferry's marshalling lane, a lorry park's row, a drive-through) and a `marking` painted on the
 * ground (a line: a stop line, a lane line, a hatched area's edge).
 */
export const SITE_THING_KINDS = [
  'fence', 'gate', 'path', 'paving', 'tree', 'pool',
  'parking', 'bike-store', 'lawn', 'courtyard', 'planting', 'deck', 'steps', 'pergola', 'pond',
  'road', 'street', 'hedge', 'kerb', 'edging', 'retaining-wall', 'light', 'assembly-point', 'other',
  'lane', 'marking',
] as const
export type SiteThingKind = (typeof SITE_THING_KINDS)[number]

/**
 * WRT-90: the shape each kind is drawn and measured by: a `line` through two or more points (a
 * gate its two posts), a `strip` a middle line with its width, an `area` a closed shape of three or
 * more points, a `point` where it stands. `other` takes any of them: a point `at`, a line of two
 * points, or an area of three or more.
 */
export type SiteThingShape = 'line' | 'strip' | 'area' | 'point' | 'any'
export const SITE_THING_SHAPES: Readonly<Record<SiteThingKind, SiteThingShape>> = {
  fence: 'line', gate: 'line', hedge: 'line', kerb: 'line', edging: 'line', 'retaining-wall': 'line',
  path: 'strip', road: 'strip', street: 'strip', lane: 'strip', marking: 'line',
  paving: 'area', pool: 'area', parking: 'area', 'bike-store': 'area', lawn: 'area', courtyard: 'area', planting: 'area', deck: 'area', steps: 'area', pergola: 'area', pond: 'area',
  tree: 'point', light: 'point', 'assembly-point': 'point',
  other: 'any',
}

/**
 * ARE-130: the kinds that may say they stand on `piles`: the ground the site holds that people
 * walk on or build on, which a check notes when it reaches over water unless it says so.
 */
export const PILE_KINDS: readonly SiteThingKind[] = ['deck', 'paving', 'courtyard', 'path', 'steps', 'pergola', 'bike-store']

/** ARE-89: the ways a lane is driven: along its points only, or both ways. */
export const LANE_DIRECTIONS = ['one-way', 'two-way'] as const
export type LaneDirection = (typeof LANE_DIRECTIONS)[number]

/** WRT-90: a thing of a kind Grid does not know is read as `other`, its word kept as its label. */
function withKnownThingKind(input: unknown): unknown {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return input
  const thing = input as Record<string, unknown>
  const kind = thing['kind']
  if (typeof kind !== 'string' || kind.trim() === '' || (SITE_THING_KINDS as readonly string[]).includes(kind)) return input
  return { ...thing, kind: 'other', label: thing['label'] ?? kind }
}

/** ARE-90: a retaining wall's ground on each side, looking from its first point to its second. */
export const RetainedSidesSchema = z.object({ left: finite(), right: finite() })

/**
 * BRF-3 (C13): one thing on the site. A `fence` is a line through `points` (two or more), a
 * `gate` the line between its two posts (two points), a `path` a line (two or more) with its
 * `width`, `paving` and a `pool` a closed shape (three or more points), and a `tree` its trunk
 * `at` a point, with the `canopy`, its crown's width across (its diameter), if known. `height` (a fence's, a gate's, a
 * tree's) is drawn only: it is never a storey's or a roof's. `label` is the person's word for it.
 * WRT-90: every other kind by its shape (`SITE_THING_SHAPES`); `bays`, the parking bays a
 * car park holds, as the person counts them.
 * ARE-89: a lane's `direction`, `one-way` along its points (first to last) or `two-way` (unstated:
 * two-way), and `vehicle`, the length in metres of the vehicle it queues, which its capacity is
 * counted by unless the measure is asked for another. Both are for a lane only.
 *
 * ARE-90: the garden's levels, in the site's ground datum (metres from the ground floor's floor
 * level). `level` on any thing: an area or a path flat at it (the ground is cut or filled to it, as
 * on a pad), a line along it, a point on it. `levels` on steps or a path: the level at the first and
 * at the last point of its walking line, so a path between two levels is a ramp; `risers`, the
 * steps' number of risers when the person states it. Steps may be drawn by their walking line: two
 * or more points with a `width`. `sides` on a retaining wall: the ground's level on its left and on
 * its right, looking from its first point to its second. `depth` on a pool: how deep it is under
 * its level.
 *
 * ARE-130: `piles`, true on a deck, paving, courtyard, path (a jetty), steps, pergola or bike store
 * that stands on piles over water, not on a ground-bearing slab: the check does not note it for
 * reaching over a water body.
 */
export const SiteThingSchema = z.preprocess(
  withKnownThingKind,
  z
    .object({
      id: text('id').pipe(z.string().min(1)),
      kind: z.enum(SITE_THING_KINDS),
      points: z.array(Vec2).max(BOUNDARY_MAX).optional(),
      at: Vec2.optional(),
      width: finite().positive().optional(),
      canopy: finite().positive().optional(),
      height: finite().positive().optional(),
      bays: z.number().int().min(0).max(100000).optional(),
      // ARE-89: a lane's direction and the length of the vehicle it queues.
      direction: z.enum(LANE_DIRECTIONS).optional(),
      vehicle: finite().positive().optional(),
      label: text('name').optional(),
      // ARE-90: the garden's levels (see above).
      level: finite().optional(),
      levels: z.tuple([finite(), finite()]).optional(),
      risers: z.number().int().min(1).max(1000).optional(),
      sides: RetainedSidesSchema.optional(),
      depth: finite().positive().optional(),
      // ARE-130: stands on piles over water, not on a ground-bearing slab.
      piles: z.boolean().optional(),
    })
    .superRefine((thing, ctx) => {
      const need = (ok: boolean, message: string, path: string): void => {
        if (!ok) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `a ${thing.kind} needs ${message}`, path: [path] })
      }
      const only = (field: 'levels' | 'risers' | 'sides' | 'depth', kinds: readonly SiteThingKind[]): void => {
        if (thing[field] !== undefined && !kinds.includes(thing.kind)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `is for ${kinds.join(' or ')} only, not a ${thing.kind}`, path: [field] })
      }
      const points = thing.points?.length ?? 0
      const shape = SITE_THING_SHAPES[thing.kind]
      // ARE-90: steps drawn by their walking line, with their width.
      const walked = thing.kind === 'steps' && thing.width !== undefined
      if (thing.kind === 'gate') need(points === 2, 'points, its two posts', 'points')
      else if (shape === 'line') need(points >= 2, 'points, two or more, along its line', 'points')
      if (shape === 'strip') {
        need(points >= 2, 'points, two or more, along its middle', 'points')
        need(thing.width !== undefined, 'its width', 'width')
      }
      if (walked) need(points >= 2, 'points, two or more, along its walking line', 'points')
      else if (shape === 'area') need(points >= 3, 'points, three or more, round its edge', 'points')
      only('levels', ['steps', 'path'])
      only('risers', ['steps'])
      only('sides', ['retaining-wall'])
      only('depth', ['pool'])
      if (thing.piles !== undefined && !PILE_KINDS.includes(thing.kind)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `is for ${PILE_KINDS.join(', ')} only, not a ${thing.kind}`, path: ['piles'] })
      if (thing.level !== undefined && thing.levels !== undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'is stated with levels: give one level, or the two it joins', path: ['level'] })
      if (thing.kind === 'tree') need(thing.at !== undefined, 'at, where its trunk stands', 'at')
      else if (shape === 'point') need(thing.at !== undefined, 'at, where it stands', 'at')
      if (shape === 'any') need(thing.at !== undefined || points >= 2, 'at, a point, or points, two or more', 'points')
      if (thing.bays !== undefined && thing.kind !== 'parking') ctx.addIssue({ code: z.ZodIssueCode.custom, message: `is for parking only, not a ${thing.kind}`, path: ['bays'] })
      for (const field of ['direction', 'vehicle'] as const) {
        if (thing[field] !== undefined && thing.kind !== 'lane') ctx.addIssue({ code: z.ZodIssueCode.custom, message: english(said('read.site.laneOnly', { kind: thing.kind })), path: [field] })
      }
    }),
)

/**
 * VEW-91: a shelf under the water round a water body's edge: `width` across, level, at `depth`
 * below its normal water level.
 */
export const WaterShelfSchema = z.object({ width: finite().positive(), depth: finite().positive() })

/**
 * VEW-91: a pond or lake on the site, the site's own and never a room: `points` (three or more)
 * its shoreline at its normal water `level`, in the site's ground datum (metres from the ground
 * floor's floor level). Above it the bank rises at `slope` (metres across per metre up) to `bank`,
 * the level of its top; below it the side falls at `slope` to the `shelf`, which runs level inward,
 * and on at `slope` to the `bottom`. With no slope the sides are upright. `label` is the person's
 * word for it.
 */
export const WaterBodySchema = z
  .object({
    id: text('id').pipe(z.string().min(1)),
    points: z.array(Vec2).min(3).max(BOUNDARY_MAX),
    level: finite(),
    bank: finite().optional(),
    bottom: finite().optional(),
    slope: finite().min(0).optional(),
    shelf: WaterShelfSchema.optional(),
    label: text('name').optional(),
  })
  .superRefine((water, ctx) => {
    const say = (path: string, message: string): void => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })
    if (water.bank !== undefined && water.bank < water.level) say('bank', `is below the water's level (${water.level}): the top of the bank is at or above it`)
    if (water.bottom !== undefined && water.bottom >= water.level) say('bottom', `is not below the water's level (${water.level})`)
    if (water.shelf !== undefined && water.bottom !== undefined && water.level - water.shelf.depth <= water.bottom) say('shelf', 'is as deep as the bottom or deeper: a shelf lies above it')
  })

/**
 * ARE-95 (C13): a house on a lot, placed by reference: `plan`, a plan file of the project (its
 * path from the project folder, as a fit-out's `base` is), never copied into this plan. `mirror`
 * flips it left to right (across the drawing's up line through the middle of its footprint),
 * then `turn` turns it, degrees counter-clockwise, about that middle, and `at` is where that
 * middle stands: the middle of the lot when left out.
 */
export const LotHouseSchema = z.object({
  plan: text('path').pipe(z.string().min(1)),
  at: Vec2.optional(),
  turn: finite().min(-360).max(360).optional(),
  mirror: z.boolean().optional(),
})

/**
 * ARE-95 (C13): a lot of the site, never a room: `points` (three or more) its corners in order
 * round it, either way. `status`, `type` and `view` are the person's words for it ("sold",
 * "corner", "lake"), kept as written and never read from a fixed list; `label` its name on the
 * drawing ("Lot 12"); `properties` any other fact of the person's own (C9). `house` is the house
 * that stands on it (`LotHouseSchema`). Lots may touch and may leave ground between them: neither
 * is a fault, and they add no wall, room or floor area.
 */
export const LotSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  points: z.array(Vec2).min(3).max(BOUNDARY_MAX),
  label: text('name').pipe(z.string().min(1)).optional(),
  status: text('name').pipe(z.string().min(1)).optional(),
  type: text('name').pipe(z.string().min(1)).optional(),
  view: text('name').pipe(z.string().min(1)).optional(),
  properties: PropertiesSchema.optional(),
  house: LotHouseSchema.optional(),
})

/** BRF-3: who a set-back is from, in WRT-6's words (`MARK_SOURCES`): `given` by the person, or `assumed`, for them to confirm. */
export const SETBACK_SOURCES = ['given', 'assumed'] as const

/** VEW-88: the name of the street one edge of the boundary is on, in the person's words. */
export const StreetNameSchema = z.object({
  edge: z.number().int().min(1),
  name: text('name').pipe(z.string().min(1)),
})

/**
 * BRF-3 (C13): a set-back the person asked for: how far the building is to stand `from` the
 * boundary: `all` its edges, the `street` edges, or one edge by its number. A figure of the
 * person's own, never a code's: Grid compares the drawing with it and applies no figure of its
 * own. `source` says whether the person gave it or it was assumed for them to confirm.
 */
export const SetbackSchema = z.object({
  from: z.union([z.enum(['all', 'street']), z.number().int().min(1)]),
  distance: finite().min(0),
  source: z.enum(SETBACK_SOURCES).optional(),
})

/** CNT-49 (C7): the eight compass points of the drawing a fall runs toward, north up it (C4). */
export const FALL_TOWARD = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const
export type FallToward = (typeof FALL_TOWARD)[number]

/** CNT-49 (C7): the ground at the building's sides, each a level from the ground floor's floor level. */
export const GroundSidesSchema = z
  .object({ north: finite().optional(), east: finite().optional(), south: finite().optional(), west: finite().optional() })
  .refine((sides) => Object.values(sides).some((v) => v !== undefined), { message: 'names no side: give a level for north, east, south or west' })

/** CNT-49 (C7): a fall of the ground, `slope` in percent, falling `toward` a compass point of the drawing. */
export const GroundFallSchema = z.object({ slope: finite().min(0).max(1000), toward: z.enum(FALL_TOWARD) })

/** CNT-49 (C7): the ground along an edge of the plot: its level at the edge's first corner and its second. */
export const GroundEdgeSchema = z.object({ edge: z.number().int().min(1), start: finite(), end: finite().optional() })

/** VEW-86 (C7): the ground's level at a point of the plan, a spot level. */
export const SpotLevelSchema = z.object({ at: Vec2, level: finite(), label: text('name').optional() })

/**
 * LVL-30 (C7): a breakline, a line along the ground with its level at each point (`[x, y, level]`,
 * two or more): the top of a bank, its toe, a kerb, the edge of a lake bed. The ground bends along
 * it and runs straight between its points. `label` is the person's word for it.
 */
export const BreaklineSchema = z.object({
  points: z.array(z.tuple([finite(), finite(), finite()])).min(2).max(BOUNDARY_MAX),
  label: text('name').optional(),
})

/**
 * LVL-30 (C7): a level pad, an area of the ground cut or filled flat at one `level`: its corners
 * `points` (three or more) in order round it. The ground inside it is at its level and falls or
 * rises from its edge to the levels round it. `label` is the person's word for it.
 */
export const GroundPadSchema = z.object({
  points: z.array(Vec2).min(3).max(BOUNDARY_MAX),
  level: finite(),
  label: text('name').optional(),
})

/**
 * ARE-91 (C7): the kinds of level a site is designed against: the crown of the street, the design
 * flood level, the finished grade, or another level the person works to.
 */
export const DATUM_KINDS = ['street-crown', 'flood', 'grade', 'other'] as const
export type DatumKind = (typeof DATUM_KINDS)[number]

/**
 * ARE-91 (C7): one named level of the site, in the person's own figure: its id, its kind, its level
 * in metres from the ground floor's finished floor (the datum of every site level) and its name as
 * the person calls it. Grid never supplies one.
 */
export const SiteDatumSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  kind: z.enum(DATUM_KINDS),
  level: finite(),
  name: text('name').pipe(z.string().min(1)).optional(),
})

/** ARE-91 (C7): the person's own survey reference ("NAVD88") and the ground floor's finished floor in it. */
export const DatumReferenceSchema = z.object({
  name: text('name').pipe(z.string().min(1)),
  zero: finite(),
})

/** LVL-30: whether two pieces of line cross each other at a point inside both (touching at an end is not crossing). */
function piecesCross(a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], d: readonly [number, number]): boolean {
  const side = (p: readonly [number, number], q: readonly [number, number], r: readonly [number, number]): number => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
  const [s1, s2, s3, s4] = [side(a, b, c), side(a, b, d), side(c, d, a), side(c, d, b)]
  return s1 * s2 < 0 && s3 * s4 < 0
}

/** LVL-30: the pieces of the site's breaklines and pad edges, each with where it is stated. */
function groundLinePieces(site: { breaklines?: readonly { points: readonly (readonly [number, number, number])[] }[] | undefined; pads?: readonly { points: readonly (readonly [number, number])[] }[] | undefined }): { a: readonly [number, number]; b: readonly [number, number]; path: (string | number)[]; name: string }[] {
  const out: { a: readonly [number, number]; b: readonly [number, number]; path: (string | number)[]; name: string }[] = []
  site.breaklines?.forEach((line, i) => {
    for (let k = 1; k < line.points.length; k++) out.push({ a: [line.points[k - 1]![0], line.points[k - 1]![1]], b: [line.points[k]![0], line.points[k]![1]], path: ['breaklines', i, 'points'], name: `breakline ${i + 1}` })
  })
  site.pads?.forEach((pad, i) => {
    const n = boundaryEdgeCount(pad.points)
    for (let k = 0; k < n; k++) out.push({ a: pad.points[k]!, b: pad.points[(k + 1) % n]!, path: ['pads', i, 'points'], name: `pad ${i + 1}` })
  })
  return out
}

/**
 * BRF-3: how many edges a boundary has: one per point, the last running back to the first. A
 * last point written on the first again closes the shape and adds no edge.
 */
export function boundaryEdgeCount(points: readonly (readonly [number, number])[]): number {
  const first = points[0]
  const last = points.at(-1)
  const closed = points.length > 1 && first !== undefined && last !== undefined && first[0] === last[0] && first[1] === last[1]
  return closed ? points.length - 1 : points.length
}

/**
 * CNT-3 (C7): where the building sits. `origin` is a point of the plan, in metres; `latitude` and
 * `longitude` (degrees, north and east positive, given together) and `elevation` (metres above
 * sea level) say where that point is on the earth. Each is optional, and a field Grid does not
 * hold is named (MSG-4). ARE-129: stated without `origin`, they are where (0, 0) is.
 *
 * HND-11 (lab MS-12): a plan may keep survey or map coordinates as they are and state, as
 * `origin`, a point near the building: the far-from-origin check measures from it, and every export
 * writes the geometry from it, near zero, with the origin as its offset.
 *
 * LVL-4: `ground` is the level of the ground outside, in metres from the ground floor's floor
 * level (0), the same datum as a floor's `elevation` (not `site.elevation`, which is above sea
 * level): -0.15 for a floor 15 cm above the ground. It needs no `origin`. With it stated, a door
 * or window in an outside wall that lies below the ground is named, and the ground floor is the
 * floor nearest it.
 *
 * CNT-49: the ground on a slope, in the same datum. `groundSides` gives the ground at any of the
 * building's four sides (C4: north is up the drawing, as the facades name them); `fall` a slope,
 * in percent (rise over run, times 100), falling `toward` a compass point of the drawing, through
 * `ground` (else 0) at the middle of the building; `groundEdges` the ground along edges of the
 * plot, at the edge's first corner (`start`) and its second (`end`, else the same). Every check,
 * the site measure and the pictures read the ground at each wall from the one even slope that fits
 * them all (`geometry/groundSurface.ts`).
 *
 * VEW-86: `spotLevels`, the ground's level at points of the plan (a corner of the building, a line
 * of them down a street), in the same datum. With them stated the ground passes through every
 * stated level, a surface of triangles, not one slope, and the sections and elevations draw it as
 * its true profile. They state the ground's shape, so a `fall` beside them is refused.
 *
 * LVL-30: `breaklines`, lines along the ground with a level at each point (the top of a bank, its
 * toe, a kerb), and `pads`, areas of the ground flat at one level (a house pad, a terrace), in the
 * same datum. With the spot levels they make one surface of triangles: every breakline and pad
 * edge is an edge of the triangles, so the ground bends along them and lies flat on each pad, and
 * the sections, the elevations, the 3D ground and the ground-floor rule all read it. Two of their
 * lines that cross are refused (the ground cannot take two levels there), and so is a `fall`.
 *
 * BRF-3 (C13): `boundary`, `streets`, `setbacks` and `things`, the plot and what is on it.
 * A fault in one street, set-back or thing leaves that one out alone (`readParts.ts`).
 *
 * VEW-88: `streetNames`, the name of the street an edge is on ("Harbour Road"), each on an edge
 * `streets` names, once; plan text kept as written. The site plan writes it along the edge.
 *
 * VEW-91: `water`, the ponds and lakes on the site (`WaterBodySchema`), drawn as water in the site
 * plan, the sections and 3D, and measured by `geometry/water.ts`. Their ids and the things' are one
 * set.
 *
 * CNT-50: `address` and `name`, the site's address and its own name ("Harbour House") as the
 * person gives them, free text kept as written. Grid never looks an address up: `latitude` and
 * `longitude` are the only place on the earth it reads. *
 * ARE-91: `datums`, the named levels the site is designed against (`SiteDatumSchema`), in the same
 * datum, and `datumReference`, the person's own reference with the ground floor's finished floor in
 * it, which changes only how a level is said. Grid sets each floor's finished floor against them
 * (`geometry/datums.ts`) and checks nothing against a code.
 * ARE-95: `lots`, the lots of a community (`LotSchema`), each with its facts and the house plan
 * placed on it by reference. Their ids and the things' and water's are one set.
 */
export const SiteSchema = z
  .object({
    origin: Vec2.optional(),
    latitude: finite().min(-90).max(90).optional(),
    longitude: finite().min(-180).max(180).optional(),
    elevation: finite().optional(),
    ground: finite().optional(),
    // COD-3: the country the building will be built in, by its name or its two- or three-letter
    // code (ISO 3166-1), as Grid's list (`places.ts`) has it. It picks the figures the checks
    // apply; with none stated, no figure is applied. Kept as written; a report names the place
    // from the list, never from this text.
    country: placeText().optional(),
    // CNT-50: the site's address and its own name, in the person's words, never looked up.
    address: text('name').pipe(z.string().min(1)).optional(),
    name: text('name').pipe(z.string().min(1)).optional(),
    // BRF-3 (C13): the plot's boundary, its corners in plan metres, in order round it; edge 1
    // runs from the first point to the second, and the last edge back to the first point.
    boundary: z.array(Vec2).min(3).max(BOUNDARY_MAX).optional(),
    // BRF-3: the edges of the boundary that are on a street, by number.
    streets: z.array(z.number().int().min(1)).max(BOUNDARY_MAX).optional(),
    // VEW-88: the names of the streets those edges are on, in the person's words.
    streetNames: z.array(StreetNameSchema).max(BOUNDARY_MAX).optional(),
    // BRF-3: the set-backs the person asked for, their own figures.
    setbacks: z.array(SetbackSchema).max(BOUNDARY_MAX).optional(),
    // BRF-3: the site's own things: fences, gates, paths, paving, trees and pools; WRT-90: and the rest.
    things: z.array(SiteThingSchema).max(PARTS_MAX).optional(),
    // VEW-91: the ponds and lakes on the site.
    water: z.array(WaterBodySchema).max(PARTS_MAX).optional(),
    // ARE-95: the lots of a community, each with its facts and the house on it.
    lots: z.array(LotSchema).max(PARTS_MAX).optional(),
    // CNT-49: the ground at the building's sides, a fall, and the ground along edges of the plot.
    groundSides: GroundSidesSchema.optional(),
    fall: GroundFallSchema.optional(),
    groundEdges: z.array(GroundEdgeSchema).max(BOUNDARY_MAX).optional(),
    // VEW-86: the ground's level at points of the plan: a corner of the building, a line of them.
    spotLevels: z.array(SpotLevelSchema).min(1).max(BOUNDARY_MAX).optional(),
    // LVL-30: breaklines and level pads, the ground's shape with the spot levels.
    breaklines: z.array(BreaklineSchema).min(1).max(BOUNDARY_MAX).optional(),
    pads: z.array(GroundPadSchema).min(1).max(BOUNDARY_MAX).optional(),
    // ARE-91: the named levels the site is designed against, and the person's own reference.
    datums: z.array(SiteDatumSchema).min(1).max(BOUNDARY_MAX).optional(),
    datumReference: DatumReferenceSchema.optional(),
  })
  .superRefine((site, ctx) => {
    const say = (path: (string | number)[], message: string): void => ctx.addIssue({ code: z.ZodIssueCode.custom, path, message })
    if ((site.latitude === undefined) !== (site.longitude === undefined)) {
      say([site.latitude === undefined ? 'latitude' : 'longitude'], 'needs latitude and longitude together: one alone places nothing')
    }
    const edges = site.boundary === undefined ? 0 : boundaryEdgeCount(site.boundary)
    if (site.boundary !== undefined && edges < 3) say(['boundary'], 'has fewer than three corners once its last point, which closes it, is set aside')
    const edgeProblem = (edge: number): string | null =>
      site.boundary === undefined ? 'names an edge, but the site states no boundary' : edge > edges ? `names edge ${edge}, but the boundary has ${edges} edges` : null
    const streets = new Set<number>()
    site.streets?.forEach((edge, i) => {
      const problem = edgeProblem(edge)
      if (problem !== null) say(['streets', i], problem)
      else if (streets.has(edge)) say(['streets', i], `names edge ${edge} twice`)
      else streets.add(edge)
    })
    // VEW-88: a street's name is on an edge the site names as on a street, once.
    const named = new Set<number>()
    site.streetNames?.forEach((street, i) => {
      if (!streets.has(street.edge)) say(['streetNames', i, 'edge'], `names the street on edge ${street.edge}, but the site does not name edge ${street.edge} as on a street`)
      else if (named.has(street.edge)) say(['streetNames', i, 'edge'], `names the street on edge ${street.edge} twice: give one name`)
      else named.add(street.edge)
    })
    const asked = new Set<string>()
    site.setbacks?.forEach((setback, i) => {
      const key = String(setback.from)
      const problem = typeof setback.from === 'number' ? edgeProblem(setback.from) : setback.from === 'street' && streets.size === 0 ? 'is from the street, but the site names no street edge' : site.boundary === undefined ? 'is from the boundary, but the site states no boundary' : null
      if (problem !== null) say(['setbacks', i, 'from'], problem)
      else if (asked.has(key)) say(['setbacks', i, 'from'], `asks a second set-back from ${typeof setback.from === 'number' ? `edge ${key}` : key === 'all' ? 'every edge' : 'the street'}: give one`)
      else asked.add(key)
    })
    // CNT-49: a ground edge is an edge of the boundary, named once.
    const leveled = new Set<number>()
    site.groundEdges?.forEach((g, i) => {
      const problem = edgeProblem(g.edge)
      if (problem !== null) say(['groundEdges', i, 'edge'], problem)
      else if (leveled.has(g.edge)) say(['groundEdges', i, 'edge'], `names edge ${g.edge} twice`)
      else leveled.add(g.edge)
    })
    // VEW-86: one level at a point, and the ground's shape stated one way.
    const spots = new Set<string>()
    site.spotLevels?.forEach((spot, i) => {
      const key = `${spot.at[0]},${spot.at[1]}`
      if (spots.has(key)) say(['spotLevels', i, 'at'], `gives a second level at ${key}: give one level at a point`)
      spots.add(key)
    })
    if (site.spotLevels !== undefined && site.fall !== undefined) say(['fall'], 'is stated with spot levels, which give the ground its shape: give one or the other')
    // LVL-30: breaklines and pads give the ground its shape too; a pad has an area; no two lines cross.
    else if ((site.breaklines !== undefined || site.pads !== undefined) && site.fall !== undefined) say(['fall'], 'is stated with breaklines or pads, which give the ground its shape: give one or the other')
    site.pads?.forEach((pad, i) => {
      const n = boundaryEdgeCount(pad.points)
      let twice = 0
      for (let k = 0; k < n; k++) twice += pad.points[k]![0] * pad.points[(k + 1) % n]![1] - pad.points[(k + 1) % n]![0] * pad.points[k]![1]
      if (!(Math.abs(twice) > 0)) say(['pads', i, 'points'], 'has no area: give its corners in order round it')
    })
    const pieces = groundLinePieces(site)
    let crossing = false
    for (let i = 0; i < pieces.length && !crossing; i++) {
      for (let j = i + 1; j < pieces.length && !crossing; j++) {
        const [p, q] = [pieces[i]!, pieces[j]!]
        if (!piecesCross(p.a, p.b, q.a, q.b)) continue
        crossing = true
        say(q.path, p.name === q.name ? 'crosses itself: the ground cannot take two levels where it crosses' : `crosses ${p.name}: the ground cannot take two levels where they cross; end both at the crossing, with one level there`)
      }
    }
    const ids = new Set<string>()
    site.things?.forEach((thing, i) => {
      if (ids.has(thing.id)) say(['things', i, 'id'], 'is the id of another of the site\'s things: give each its own')
      ids.add(thing.id)
    })
    site.water?.forEach((water, i) => {
      if (ids.has(water.id)) say(['water', i, 'id'], 'is the id of another of the site\'s things or water: give each its own')
      ids.add(water.id)
    })
    // ARE-91: each datum its own id.
    const datumIds = new Set<string>()
    site.datums?.forEach((datum, i) => {
      if (datumIds.has(datum.id)) say(['datums', i, 'id'], 'is the id of another datum: give each its own')
      datumIds.add(datum.id)
    })
    site.lots?.forEach((lot, i) => {
      if (ids.has(lot.id)) say(['lots', i, 'id'], 'is the id of another of the site\'s things, water or lots: give each its own')
      ids.add(lot.id)
    })
  })

/**
 * WRT-6 (lab WR-15, AE-4): where a value came from. `given` by the person, `measured` (taped or
 * lasered), `scanned` (from a capture of the building) or `assumed` by whoever wrote the plan.
 */
export const MARK_SOURCES = ['given', 'measured', 'scanned', 'assumed'] as const
export type MarkSource = (typeof MARK_SOURCES)[number]

/** WRT-6: the parts a mark can be on, and the values of each it can name. */
export const MARKED_VALUES = {
  wall: ['start', 'end', 'thickness', 'height', 'kind'],
  room: ['name', 'use', 'height', 'floorOffset'],
  opening: ['type', 'offset', 'width', 'height', 'sill', 'hinge', 'swing'],
  floor: ['name', 'level', 'elevation', 'height', 'slab'],
  item: ['kind', 'at', 'size', 'height', 'turn'],
} as const satisfies Record<string, readonly string[]>
export type MarkedPart = keyof typeof MARKED_VALUES
export const MARKED_PARTS = Object.keys(MARKED_VALUES) as MarkedPart[]

/** The values a mark's tolerance can be on: lengths. A word (a kind, a use, a name) has none. */
export const MARKED_LENGTHS: ReadonlySet<string> = new Set(['start', 'end', 'thickness', 'height', 'floorOffset', 'offset', 'width', 'sill', 'elevation', 'slab', 'at', 'size'])

/**
 * WRT-6: a mark on one value of one part, or on the part as a whole (no `value`): where it came
 * from and, where that matters, how sure it is. `tolerance` is in metres, give or take, on each
 * length the mark covers: a scanned wall within 0.02 m. A mark on a value wins over a mark on its
 * part. The marks are one list beside the parts, so no part and no number changes shape: a plan
 * with none reads exactly as before. Optional and never defaulted (version 1).
 */
export const MarkSchema = z
  .object({
    part: z.enum(MARKED_PARTS as [MarkedPart, ...MarkedPart[]]),
    id: text('id').pipe(z.string().min(1)),
    value: text('id').pipe(z.string().min(1)).optional(),
    source: z.enum(MARK_SOURCES),
    tolerance: finite().positive().optional(),
  })
  .superRefine((mark, ctx) => {
    const values: readonly string[] = MARKED_VALUES[mark.part]
    if (mark.value !== undefined && !values.includes(mark.value)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['value'], message: `names a value a ${mark.part} mark cannot be on: one of ${values.join(', ')}, or none for the whole ${mark.part}` })
    }
    if (mark.tolerance !== undefined && mark.value !== undefined && !MARKED_LENGTHS.has(mark.value)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['tolerance'], message: `is on ${mark.value}, which is not a length: a tolerance is in metres, on a length` })
    }
  })

/** C11: a point in plan metres, z up from the ground floor's floor level. */
const Vec3 = z.tuple([finite(), finite(), finite()])

/** VEW-3 (C11): what a saved view's bearing is read from. */
export const VIEW_BEARING_FROM = ['north', 'plan up'] as const

/**
 * VEW-3 (C11): a named view, saved with the plan. The setting (`target` to `cut`) is what Grid
 * reads; `floors` and the BCF camera (`position` to `aspectRatio`) are what it worked out, for
 * other programs. Optional and never defaulted (version 1).
 */
export const ViewSchema = z
  .object({
    name: text('name').pipe(z.string().min(1)),
    target: z.object({
      room: text('id').pipe(z.string().min(1)).optional(),
      point: Vec3,
    }),
    bearing: finite().min(0).lt(360),
    bearingFrom: z.enum(VIEW_BEARING_FROM),
    north: finite().optional(),
    tilt: finite(),
    distance: finite(),
    lens: z.object({
      focalLength: finite(),
      sensor: z.object({ width: finite().positive(), height: finite().positive() }),
    }),
    cut: text('id').pipe(z.string().min(1)).optional(),
    floors: parts(text('id'), 'floors').optional(),
    position: Vec3,
    direction: Vec3,
    up: Vec3,
    fieldOfView: finite().positive().lt(180),
    aspectRatio: finite().positive(),
  })
  .superRefine((view, ctx) => {
    const most = limit('cameraTilt')
    if (Math.abs(view.tilt) > most) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['tilt'], message: `is more than ${most} degrees from level: a camera looking straight down or up has no up` })
    if (!(view.distance >= limit('cameraClosest'))) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['distance'], message: `is less than ${limit('cameraClosest')} m, the least distance a camera may stand from what it is pointed at` })
    const [shortest, longest] = [limit('lensShortest'), limit('lensLongest')]
    if (!(view.lens.focalLength >= shortest && view.lens.focalLength <= longest)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['lens', 'focalLength'], message: `takes a focal length from ${shortest} to ${longest} mm` })
    if (view.bearingFrom === 'north' && view.north === undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['north'], message: 'is needed when the bearing is from north: the north it was read from' })
  })

/** WRT-107 (C15): the kinds of reading a taped entry may be. */
export const TAPED_KINDS = ['length', 'diagonal', 'height', 'angle', 'overall'] as const
export type TapedKind = (typeof TAPED_KINDS)[number]
/** WRT-107 (C15): the units a reading may have been taken in; `ft-in` is feet and inches. */
export const TAPED_UNITS = ['m', 'cm', 'mm', 'ft-in', 'deg'] as const
export type TapedUnit = (typeof TAPED_UNITS)[number]

/** WRT-107 (C15): one face of an overall: a room, one of its walls, and that wall's outside face (`outside`) or its face toward the room. */
export const TapedFaceSchema = z.object({
  room: text('id').pipe(z.string().min(1)),
  wall: text('id').pipe(z.string().min(1)),
  outside: z.literal(true).optional(),
})

/**
 * HND-11 (C15, lab WR-14): a length taped on site, kept beside the drawing as a check. `room` is
 * the room it was taped in; then either `wall`, the room's side along that wall (its inside face,
 * corner to corner), or `from` and `to`, two corners of the room, each named by the two walls
 * that meet there (a diagonal, or any corner to corner). `length` is the length taped, in
 * metres; `tolerance`, how far the drawing may be from it and still agree (unstated,
 * `tapedAgree`). `id` is optional, for the person's own reference. Nothing is drawn or placed
 * from it: every run says it taped against drawn.
 */
export const TapedSchema = z
  .object({
    id: text('id').pipe(z.string().min(1)).optional(),
    room: text('id').pipe(z.string().min(1)),
    // WRT-107: what kind of reading it is; unstated, a side is a length and two corners a diagonal.
    kind: z.enum(TAPED_KINDS).optional(),
    wall: text('id').pipe(z.string().min(1)).optional(),
    // WRT-107: the side measured on its wall's outside face, along the floor's outline.
    outside: z.literal(true).optional(),
    from: z.tuple([text('id').pipe(z.string().min(1)), text('id').pipe(z.string().min(1))]).optional(),
    to: z.tuple([text('id').pipe(z.string().min(1)), text('id').pipe(z.string().min(1))]).optional(),
    // WRT-107: an angle's corner, the two walls that meet there.
    corner: z.tuple([text('id').pipe(z.string().min(1)), text('id').pipe(z.string().min(1))]).optional(),
    // WRT-107: an overall's two faces.
    faces: z.tuple([TapedFaceSchema, TapedFaceSchema]).optional(),
    // In metres; WRT-107: an angle's in degrees.
    length: finite().positive(),
    tolerance: finite().positive().optional(),
    // WRT-107: the unit it was read in, to say it back in; the figure stays in metres (degrees).
    unit: z.enum(TAPED_UNITS).optional(),
  })
  .superRefine((taped, ctx) => {
    const corners = taped.from !== undefined || taped.to !== undefined
    // WRT-107: a height, an angle and an overall name what they name, and nothing else.
    const kind = taped.kind
    if (kind === 'height' || kind === 'angle' || kind === 'overall') {
      const own = { height: [], angle: ['corner'], overall: ['faces'] }[kind] as readonly string[]
      const stray = (['wall', 'outside', 'from', 'to', 'corner', 'faces'] as const).find((key) => taped[key] !== undefined && !own.includes(key))
      if (stray !== undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [stray], message: `is not part of a taped ${kind}: ${kind === 'height' ? 'a height names its room only' : kind === 'angle' ? 'an angle names its corner, the two walls that meet there' : 'an overall names its two faces'}` })
      for (const key of own) if (taped[key as 'corner' | 'faces'] === undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: `is needed: a taped ${kind} names ${key === 'corner' ? 'its corner, the two walls that meet there' : 'its two faces'}` })
      if (kind === 'angle' && !(taped.length < 360)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['length'], message: 'is an angle in degrees, less than 360' })
      if (taped.unit !== undefined && (kind === 'angle') !== (taped.unit === 'deg')) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['unit'], message: kind === 'angle' ? 'is deg for an angle' : 'is a length unit for a length' })
      return
    }
    if (taped.unit === 'deg') ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['unit'], message: 'is deg only for an angle' })
    for (const key of ['corner', 'faces'] as const) if (taped[key] !== undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: `is part of a taped ${key === 'corner' ? 'angle' : 'overall'}: give kind ${key === 'corner' ? 'angle' : 'overall'}` })
    if (taped.outside !== undefined && taped.wall === undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['outside'], message: 'is on a side: give wall too' })
    if (taped.wall !== undefined && corners) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['wall'], message: 'names a side and corners at once: give wall, or from and to' })
    } else if (taped.wall === undefined && !corners) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['wall'], message: 'says neither what was taped along nor between: give wall, the side along that wall, or from and to, two corners' })
    } else if (corners && (taped.from === undefined || taped.to === undefined)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [taped.from === undefined ? 'from' : 'to'], message: 'needs both corners, from and to, each named by the two walls that meet there' })
    }
  })

/**
 * CNT-17 (C14): a route that needs to be accessible: `to` a room, by id, and `from` a room or,
 * unstated, from the entrance (the front door the plan names, else its doors to the outside on
 * the ground floor).
 */
export const AccessibleRouteSchema = z.object({
  from: text('id').pipe(z.string().min(1)).optional(),
  to: text('id').pipe(z.string().min(1)),
})

/**
 * CNT-17 (C14): the rooms and routes that need to be accessible. A mark of what is needed, never
 * a finding. Optional and never defaulted (version 1).
 */
export const AccessibleSchema = z.object({
  rooms: parts(text('id').pipe(z.string().min(1)), 'rooms').optional(),
  routes: parts(AccessibleRouteSchema, 'routes').optional(),
})

/**
 * CNT-4 (C18): a kind of flat, stated once and placed many times: an id the flats name in their
 * `type`, and a name to read it by ("One bedroom"). Optional and never defaulted (version 1).
 */
export const FlatTypeSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').optional(),
  // ARE-108: how many keys a flat of the type is (a suite with a lock-off room is two), for a
  // hotel's or serviced flats' key count; unstated, one. Optional and never defaulted (version 1).
  keys: z.number().int().min(1).optional(),
  // WRT-110: a variant of a product (a house type in 2, 3 and 4 bedroom layouts): the product's id,
  // which every type of it names, and the variant's name. Optional and never defaulted (version 1).
  product: text('id').pipe(z.string().min(1)).optional(),
  variant: text('name').optional(),
})

/**
 * CNT-4 (C18): a flat (a dwelling, a unit): an id, a name, the type it is (an id in `flatTypes`),
 * its rooms by id (on one floor or several: a duplex), and whether it is its type's mirror image.
 * A group of rooms, never a room. Optional and never defaulted (version 1).
 */
export const FlatSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').optional(),
  type: text('id').pipe(z.string().min(1)).optional(),
  rooms: parts(text('id').pipe(z.string().min(1)), 'rooms').pipe(z.array(z.string()).min(1, { message: 'A flat lists at least one room' })),
  mirrored: z.boolean().optional(),
})

/** LVL-37: a list of ids a typical floor or a unit type names, at most `PARTS_MAX` long. */
const idList = (noun: string) => parts(text('id').pipe(z.string().min(1)), noun)

/**
 * LVL-37: a typical floor, stated once over the floors that are its copies: an id, a name, its
 * `floors` by id (the first is the one it is read from), the `rooms` of that floor that are
 * typical when only some are (a core), and the parts that are each copy's `own`, never changed
 * with the others. Optional and never defaulted (version 1).
 */
export const FloorTypeSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').optional(),
  floors: idList('floors').pipe(z.array(z.string()).min(1, { message: 'A floor type lists at least one floor' })),
  rooms: idList('rooms').optional(),
  own: idList('parts').optional(),
})

/** LVL-37: the two ways a unit's placement may be its type's mirror image, as rooms text's `place ... mirror` words them. */
export const UNIT_MIRRORS = ['east-west', 'north-south'] as const

/** LVL-37: one placement of a unit type: an id, its floor, its rooms by id, and its mirror. */
export const UnitPlacementSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  floor: text('id').pipe(z.string().min(1)).optional(),
  rooms: idList('rooms').pipe(z.array(z.string()).min(1, { message: 'A unit placement lists at least one room' })),
  mirror: z.enum(UNIT_MIRRORS).optional(),
})

/**
 * LVL-37: a unit type, stated once and placed many times: an id, a name, its placements, and the
 * parts that are their placement's `own`, never changed with the others. Optional and never
 * defaulted (version 1).
 */
export const UnitTypeSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').optional(),
  placements: parts(UnitPlacementSchema, 'unit placements').refine((list) => list.length > 0, { message: 'A unit type has at least one placement' }),
  own: idList('parts').optional(),
})

/** CMD-138 (C39): whether a day is written `YYYY-MM-DD` and is one (no 2027-02-30). */
export function isWorkDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const at = new Date(`${text}T00:00:00Z`)
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === text
}

const workDay = () => z.string().refine(isWorkDay, { message: 'is not a day written YYYY-MM-DD' })

/**
 * CMD-138 (C39): one stage of the work: an id, a name, its start and end days when known, and the
 * walls, openings and rooms it builds and takes out, by id. A stage that ends before it starts is
 * refused. Optional and never defaulted (version 1).
 */
export const WorkStageSchema = z
  .object({
    id: text('id').pipe(z.string().min(1)),
    name: text('name').pipe(z.string().refine((value) => value.trim().length > 0, { message: 'is blank: give the stage a name' })),
    start: workDay().optional(),
    end: workDay().optional(),
    builds: idList('parts').optional(),
    removes: idList('parts').optional(),
  })
  .superRefine((stage, ctx) => {
    if (stage.start !== undefined && stage.end !== undefined && stage.end < stage.start) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['end'], message: `is before the stage's start (${stage.start})` })
  })

/** CMD-138 (C39): the stages in the order the work is done, each with an id of its own. */
const workStages = parts(WorkStageSchema, 'stages').superRefine((list, ctx) => {
  const ids = new Set<string>()
  list.forEach((stage, i) => {
    if (ids.has(stage.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, 'id'], message: 'is the id of another stage: give each its own' })
    ids.add(stage.id)
  })
})

/** CNT-15 (C24): the one word a wall type's height may be instead of metres: as high as a wall on its floor that states none. */
export const WALL_TYPE_HEIGHTS = ['floor'] as const

/** CNT-15: a material, by the person's own name for it ("Brick", "Glass", "Limestone"). */
const materialName = () => text('name').pipe(z.string().refine((value) => value.trim().length > 0, { message: 'is blank: leave the material out instead' }))

/**
 * CNT-15 (C24): a named wall type. It fills what a wall that names it leaves out: its thickness,
 * its height (metres, or `floor`: as high as a wall on its floor that states none) and its kind.
 * `glazed` says the wall is glass (a glazed partition, a curtain wall); `material` is what it is
 * made of, which the IFC writes, as one layer. Layered build-ups are not held.
 */
export const WallTypeSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').pipe(z.string().min(1)),
  thickness: finite().positive().optional(),
  height: z.union([finite().positive(), z.enum(WALL_TYPE_HEIGHTS)]).optional(),
  kind: WallKindSchema.optional(),
  glazed: z.boolean().optional(),
  /** Whether the slab's and roof's edge on a wall of this type keeps its own colour, not the wall's. */
  exposedSlabs: z.boolean().optional(),
  /** SHT-30: for a glazed wall, the spacing of its upright members (mullions) and cross members (transoms) in elevation, in metres. */
  mullionSpacing: finite().positive().optional(),
  transomSpacing: finite().positive().optional(),
  /** MOD-3: for a glazed wall, how wide and how deep its mullions and transoms are drawn in 3D, in metres. */
  mullionWidth: finite().positive().optional(),
  mullionDepth: finite().positive().optional(),
  material: materialName().optional(),
  // SHT-65 (C35): the build-up a wall of this type is made of, by id in `buildUps`.
  buildUp: text('id').pipe(z.string().min(1)).optional(),
})

/** SHT-65 (C35): what a layer of a build-up is. `solid`, unstated. */
export const BUILD_UP_LAYER_KINDS = ['solid', 'cavity', 'insulation', 'screed', 'covering', 'membrane'] as const

/** SHT-65 (C35): one layer of a build-up: its material, its thickness in metres and its kind. Only a membrane may be 0 thick. */
export const BuildUpLayerSchema = z
  .object({
    material: materialName(),
    thickness: finite().nonnegative(),
    kind: z.enum(BUILD_UP_LAYER_KINDS).optional(),
  })
  .superRefine((layer, ctx) => {
    if (layer.thickness > 0 || layer.kind === 'membrane') return
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['thickness'], message: 'must be more than 0: only a membrane may be 0 thick' })
  })

/**
 * SHT-65 (C35): a named build-up: its layers in order, a wall's from its outside face in, a
 * slab's and a roof's from the top down. Parts name it by id.
 */
export const BuildUpSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').pipe(z.string().min(1)),
  layers: z.array(BuildUpLayerSchema).min(1).max(PARTS_MAX),
})

/**
 * CNT-15 (C24): a named door type. It fills what a door that names it leaves out: its width and
 * height (the hole in the wall, as a door states them), its kind (C20) and the part that opens.
 */
export const DoorTypeSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').pipe(z.string().min(1)),
  width: finite().positive().optional(),
  height: finite().positive().optional(),
  kind: z.enum(DOOR_KINDS).optional(),
  opens: OpeningPartSchema.optional(),
  glazed: z.boolean().optional(),
  material: materialName().optional(),
})

/** CNT-15 (C24): a named window type: a door type's fields, a window's kinds, and its sill. */
export const WindowTypeSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').pipe(z.string().min(1)),
  width: finite().positive().optional(),
  height: finite().positive().optional(),
  sill: finite().nonnegative().optional(),
  kind: z.enum(WINDOW_KINDS).optional(),
  opens: OpeningPartSchema.optional(),
  glazed: z.boolean().optional(),
  material: materialName().optional(),
})

const typeId = () => text('id').pipe(z.string().min(1))

/**
 * CNT-15 (C24): the types a part takes when it names none: a wall by its kind (unstated, the
 * kind a wall reads as, interior), a door and a window. The template an office keeps.
 */
export const TypeDefaultsSchema = z.object({
  walls: z.object(Object.fromEntries(WallKindSchema.options.map((kind) => [kind, typeId().optional()])) as Record<WallKind, z.ZodOptional<ReturnType<typeof typeId>>>).optional(),
  door: typeId().optional(),
  window: typeId().optional(),
})

/** CNT-15 (C24): the plan's named types, and the defaults. */
export const PartTypesSchema = z.object({
  walls: parts(WallTypeSchema, 'wall types').optional(),
  doors: parts(DoorTypeSchema, 'door types').optional(),
  windows: parts(WindowTypeSchema, 'window types').optional(),
  defaults: TypeDefaultsSchema.optional(),
})

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** CNT-15: the types of one list that the schema reads, by id; the first of an id wins, as `validatePlan` says. */
function typesById<T extends { id: string }>(list: unknown, schema: z.ZodType<T>): Map<string, T> {
  const out = new Map<string, T>()
  if (!Array.isArray(list)) return out
  for (const entry of list) {
    const read = schema.safeParse(entry)
    if (read.success && !out.has(read.data.id)) out.set(read.data.id, read.data)
  }
  return out
}

/**
 * CNT-15 (C24): each wall, door and window filled from its type, done on the file as read before
 * anything else, so every reader sees a wall's thickness and a door's size wherever they came from.
 * A value the part states is kept; what the type filled is marked (`FROM_TYPE`), and the part's
 * schema records it in `typed`. A part that names no type takes the default for it, and its type's
 * id is then filled too. A type that cannot be read, or an id no type has, fills nothing, and
 * `validatePlan` says so. A dividing line takes no type. An opening pattern's opening is filled the
 * same way, so every opening it makes is.
 */
export function withTypes(raw: unknown): unknown {
  if (!isRecord(raw) || !isRecord(raw['types'])) return raw
  const types = raw['types']
  const walls = typesById(types['walls'], WallTypeSchema)
  const doors = typesById(types['doors'], DoorTypeSchema)
  const windows = typesById(types['windows'], WindowTypeSchema)
  const read = TypeDefaultsSchema.safeParse(types['defaults'])
  const defaults = read.success ? read.data : {}
  if (walls.size === 0 && doors.size === 0 && windows.size === 0) return raw
  const out: Record<string, unknown> = { ...raw }
  if (Array.isArray(raw['walls']) && walls.size > 0) {
    out['walls'] = raw['walls'].map((wall) => {
      if (!isRecord(wall) || (wall as Record<symbol, unknown>)[FROM_TYPE] !== undefined || wall['virtual'] === true) return wall
      const named = typeof wall['wallType'] === 'string' ? wall['wallType'] : undefined
      const kind = typeof wall['kind'] === 'string' && (WallKindSchema.options as readonly string[]).includes(wall['kind']) ? (wall['kind'] as WallKind) : 'interior'
      const id = named ?? defaults.walls?.[kind]
      const type = id === undefined ? undefined : walls.get(id)
      if (type === undefined) return wall
      const filled: TypedValue[] = []
      const next: Record<string | symbol, unknown> = { ...wall }
      const fill = (key: TypedValue, value: unknown): void => {
        if (value === undefined || wall[key] !== undefined) return
        next[key] = value
        filled.push(key)
      }
      fill('wallType', type.id)
      fill('thickness', type.thickness)
      fill('height', typeof type.height === 'number' ? type.height : undefined)
      fill('kind', type.kind)
      next[FROM_TYPE] = filled
      return next
    })
  }
  const fillOpening = (opening: Record<string, unknown>, mark: boolean): Record<string, unknown> => {
    const door = opening['type'] === 'door'
    const window = opening['type'] === 'window'
    if (!door && !window) return opening
    const field = door ? 'doorType' : 'windowType'
    const named = typeof opening[field] === 'string' ? (opening[field] as string) : undefined
    const id = named ?? (door ? defaults.door : defaults.window)
    const type = id === undefined ? undefined : door ? doors.get(id) : windows.get(id)
    if (type === undefined) return opening
    // CNT-39: a part that names no type and states every size its default type would fill is not
    // of that type: it stays as it is, so a schedule never lists it as one.
    if (named === undefined && ['width', 'height', 'sill'].every((size) => !(size in type) || type[size as 'width'] === undefined || opening[size] !== undefined)) return opening
    const filled: TypedValue[] = []
    const next: Record<string | symbol, unknown> = { ...opening }
    const fill = (key: TypedValue, value: unknown): void => {
      if (value === undefined || opening[key] !== undefined) return
      next[key] = value
      filled.push(key)
    }
    fill(field, type.id)
    fill('width', type.width)
    fill('height', type.height)
    if ('sill' in type) fill('sill', type.sill)
    fill('kind', type.kind)
    fill('opens', type.opens)
    if (mark) next[FROM_TYPE] = filled
    return next
  }
  if (Array.isArray(raw['openings']) && (doors.size > 0 || windows.size > 0)) {
    out['openings'] = raw['openings'].map((opening) => (!isRecord(opening) || (opening as Record<symbol, unknown>)[FROM_TYPE] !== undefined ? opening : fillOpening(opening, true)))
  }
  if (Array.isArray(raw['patterns']) && (doors.size > 0 || windows.size > 0)) {
    out['patterns'] = raw['patterns'].map((pattern) => (!isRecord(pattern) || !isRecord(pattern['opening']) ? pattern : { ...pattern, opening: fillOpening(pattern['opening'], false) }))
  }
  return out
}

/**
 * CNT-6 (C23): a building of the plan: an id, a name, and the floors that are its own, by id. A
 * floor is in one building at most; a floor no building names is in none. A named group of
 * floors, never a floor: each building stacks its own floors, from its `pad` when it states one
 * (LVL-23), and has its own areas, ground floor and height (`geometry/buildings.ts`). Ids that are
 * no floor are named and left out, never refused.
 */
export const PlanBuildingSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').optional(),
  floors: parts(text('id').pipe(z.string().min(1)), 'floors').pipe(z.array(z.string()).min(1, { message: english(said('read.building.floors')) })),
  // LVL-23: the level of the building's own ground, in metres from the plan's datum (0). Optional
  // and never defaulted: unstated, its ground is the site's, else its own ground floor's level.
  pad: finite().optional(),
})

/**
 * CNT-6 (C23): a shape drawn round the plan for context: a neighbour's house, the hall a stand
 * stands in. Its outline's corners in plan metres, in order round it, either way round, on a floor
 * (unstated, the ground floor), with a name and a height. Drawn only: it is never a wall or a room,
 * and is in no measure, check or count.
 */
export const ContextShapeSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').optional(),
  floor: text('id').pipe(z.string().min(1)).optional(),
  points: z
    .array(Vec2)
    .min(3)
    .max(BOUNDARY_MAX)
    .superRefine((points, ctx) => {
      const open = boundaryEdgeCount(points) === points.length ? points : points.slice(0, -1)
      const problem = ringProblem(open.map(([x, y]) => ({ x, y })))
      if (problem !== null) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `is not an outline: ${problem}` })
    }),
  height: finite().positive().optional(),
  // SHT-44 (C23): how far its building goes below the ground (a basement), and how far below the
  // ground its foundations reach, in metres. Optional and never defaulted (version 1).
  base: finite().nonnegative().optional(),
  footing: finite().positive().optional(),
})

/** CNT-16 (C25): the shapes a column may be. */
export const COLUMN_SHAPES = ['square', 'round'] as const
export type ColumnShape = (typeof COLUMN_SHAPES)[number]

/**
 * CNT-16 (C25): a column, a thing of its own: never a wall, a room or a fixture. `width` is a
 * square column's side along its own x and a round one's diameter; `depth` a square column's side
 * along its own y (unstated, as wide). `at` is its middle, `turn` turns a square one about it in
 * degrees, counter-clockwise. It stands on `floor` (C5: unstated, the ground floor) and may rise
 * `through` floors above it, as a wall does (C19). `height` is how high it stands above the floor
 * it rises through; unstated, it is that floor's storey height. `label` is what the drawing and
 * an export call it.
 */
export const ColumnSchema = z
  .object({
    id: text('id').pipe(z.string().min(1)),
    shape: z.enum(COLUMN_SHAPES),
    width: finite().positive(),
    depth: finite().positive().optional(),
    at: Vec2,
    turn: finite().optional(),
    height: finite().positive().optional(),
    floor: text('id').pipe(z.string().min(1)).optional(),
    through: text('id').pipe(z.string().min(1)).optional(),
    label: text('name').optional(),
    // CNT-74 (C16): what the work does to it.
    phase: PhaseSchema.optional(),
  })
  .superRefine((column, ctx) => {
    if (column.shape === 'round' && column.depth !== undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['depth'], message: english(said('read.column.roundDepth')) })
    }
  })

/**
 * SHT-42 (C25): the downstand beams a set of grid lines carries, one along each line: `depth`
 * metres down from the underside of the slab or flat roof over the floor, `width` across
 * (unstated, the tolerance table's `beamWidth`). `lines` names the lines that carry one (by the
 * names the grid gives them; unstated, every line of the set) and `floors` the floors whose
 * ceiling they hang under (unstated, the floors the grid is drawn on).
 */
export const GridBeamSchema = z
  .object({
    depth: finite().positive(),
    width: finite().positive().optional(),
    lines: z.array(text('name').pipe(z.string().min(1))).min(1).optional(),
    floors: parts(text('id').pipe(z.string().min(1)), 'floors').optional(),
  })
  .strict()

/**
 * CNT-16 (C25): one set of a structural grid's lines: the `spacing` from each line to the next, in
 * metres, and their `names`, one per line, in order. A set with no spacing is one line. At most
 * `gridLinesMost` lines.
 */
export const GridLinesSchema = z
  .object({
    spacing: z.array(finite().positive()),
    names: z.array(text('name').pipe(z.string().refine((value) => value.trim().length > 0, { message: english(said('read.grid.blankName')) }))).optional(),
    // SHT-42 (C25): the downstand beams the set's lines carry (`GridBeamSchema`).
    beam: GridBeamSchema.optional(),
  })
  .superRefine((set, ctx) => {
    if (set.spacing.length + 1 > limit('gridLinesMost')) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['spacing'], message: english(said('read.grid.tooMany', { most: limit('gridLinesMost') })) })
    }
    if (set.names !== undefined && set.names.length !== set.spacing.length + 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['names'], message: english(said('read.grid.namesCount', { lines: set.spacing.length + 1, names: set.names.length })) })
    }
  })

/** SHT-42: a y line's name by its place when its set names none, as the drawing letters it: A to Z, then AA. */
function lineLetter(index: number): string {
  let n = index
  let out = ''
  do {
    out = String.fromCharCode(65 + (n % 26)) + out
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return out
}

/** WRT-83: a whole turn, in degrees: a radial grid's rays go round less than it. */
export const FULL_TURN = 360

/**
 * CNT-16 (C25): a named structural grid. Its lines are set out from `origin`, turned by `turn`
 * (degrees, counter-clockwise): the `x` lines run along the grid's y, the first through `origin`,
 * and the `y` lines along its x. Unnamed, x lines are numbered 1, 2, 3 and y lines lettered A, B,
 * C. Drawn on the `floors` it names (unstated, every floor); in no measure or check. No two of its
 * lines share a name. WRT-83: with `polar`, a radial grid round `origin`: its `x` lines are rays,
 * the first at `turn` degrees and each `spacing` degrees counter-clockwise past the one before,
 * less than a full turn in all; its `y` lines are rings, the first `polar.radius` metres out and
 * each `spacing` metres past the one before.
 */
export const StructuralGridSchema = z
  .object({
    id: text('id').pipe(z.string().min(1)),
    name: text('name').optional(),
    origin: Vec2,
    turn: finite().optional(),
    floors: parts(text('id').pipe(z.string().min(1)), 'floors').optional(),
    x: GridLinesSchema,
    y: GridLinesSchema,
    // WRT-83 (C25): a radial grid, its first ring's radius. `origin` is then its centre, `x` its
    // rays (spacing in degrees) and `y` its rings (spacing in metres outwards).
    polar: z.object({ radius: finite().positive() }).strict().optional(),
  })
  .superRefine((grid, ctx) => {
    const names = [...(grid.x.names ?? []), ...(grid.y.names ?? [])].map((value) => value.trim())
    const twice = names.find((value, i) => names.indexOf(value) !== i)
    if (twice !== undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, message: english(said('read.grid.sameName')) })
    // WRT-83: a radial grid's rays go round less than a full turn, so no two of them are one line.
    if (grid.polar !== undefined && grid.x.spacing.reduce((sum, step) => sum + step, 0) >= FULL_TURN) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['x', 'spacing'], message: english(said('read.grid.polarTurn')) })
    }
    // SHT-42: a beam's lines are lines of its set, by the names the grid gives them.
    for (const which of ['x', 'y'] as const) {
      const set = grid[which]
      const count = set.spacing.length + 1
      const names = set.names !== undefined && set.names.length === count ? set.names.map((value) => value.trim()) : Array.from({ length: count }, (_, i) => (which === 'x' ? String(i + 1) : lineLetter(i)))
      for (const [i, line] of (set.beam?.lines ?? []).entries()) {
        if (!names.includes(line.trim())) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [which, 'beam', 'lines', i], message: english(said('read.grid.beamLine', { lines: names.join(', ') })) })
      }
    }
  })

/**
 * SHT-73 (C25): a beam drawn on a plan, from `from` to `to`, under the ceiling of its `floor` (C5:
 * unstated, the ground floor), `width` metres wide (unstated, `beamWidth`). Drawn dashed, as what
 * lies over the plan's cut; never sized, and in no measure.
 */
export const StructureBeamSchema = z
  .object({
    id: text('id').pipe(z.string().min(1)),
    from: Vec2,
    to: Vec2,
    floor: text('id').pipe(z.string().min(1)).optional(),
    width: finite().positive().optional(),
  })
  .strict()
  .superRefine((beam, ctx) => {
    if (beam.from[0] === beam.to[0] && beam.from[1] === beam.to[1]) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: english(said('read.structure.beamPoint')) })
  })

/** SHT-73: what is wrong with an outline's corners, its last left out when it repeats its first; null when nothing is. */
function outlineProblem(points: readonly (readonly [number, number])[]): string | null {
  const open = boundaryEdgeCount(points) === points.length ? points : points.slice(0, -1)
  return ringProblem(open.map(([x, y]) => ({ x, y })))
}

/** SHT-73 (C25): the ways a slab may be said to span by name, read from the plan's north. */
export const SPAN_WAYS = ['north-south', 'east-west'] as const
export type SpanWay = (typeof SPAN_WAYS)[number]

/**
 * SHT-73 (C25): the way the slab a floor stands on spans: `way`, by name (read from the north the
 * plan states, else the top of the drawing) or in degrees counter-clockwise from the plan's x,
 * over its panels: its `outline`, else each of its `rooms` by id, else each room of its `floor`
 * (C5: unstated, the ground floor) that is not outdoor. Drawn only: an arrow along the way on each
 * panel.
 */
export const SlabSpanSchema = z
  .object({
    id: text('id').pipe(z.string().min(1)),
    way: z.union([z.enum(SPAN_WAYS), finite()]),
    floor: text('id').pipe(z.string().min(1)).optional(),
    rooms: z.array(text('id').pipe(z.string().min(1))).min(1).max(PARTS_MAX).optional(),
    outline: z.array(Vec2).min(3).max(BOUNDARY_MAX).optional(),
  })
  .strict()
  .superRefine((span, ctx) => {
    if (span.rooms !== undefined && span.outline !== undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['rooms'], message: english(said('read.structure.spanBoth')) })
    if (span.outline !== undefined) {
      const problem = outlineProblem(span.outline)
      if (problem !== null) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['outline'], message: english(said('read.structure.notOutline', { problem })) })
    }
  })

/**
 * SHT-73 (C25): a foundation's outline on the plan, its corners in order, drawn dashed on its
 * `floor` (unstated, the lowest floor). Drawn only: never sized, and in no measure.
 */
export const FoundationSchema = z
  .object({
    id: text('id').pipe(z.string().min(1)),
    outline: z
      .array(Vec2)
      .min(3)
      .max(BOUNDARY_MAX)
      .superRefine((points, ctx) => {
        const problem = outlineProblem(points)
        if (problem !== null) ctx.addIssue({ code: z.ZodIssueCode.custom, message: english(said('read.structure.notOutline', { problem })) })
      }),
    floor: text('id').pipe(z.string().min(1)).optional(),
  })
  .strict()

/** SHT-73 (C25): the structure a plan draws besides its columns and grids: beams, slab spans and foundations. */
export const StructureSchema = z
  .object({
    beams: parts(StructureBeamSchema, 'beams').optional(),
    spans: parts(SlabSpanSchema, 'slab spans').optional(),
    foundations: parts(FoundationSchema, 'foundations').optional(),
  })
  .strict()

/**
 * CNT-19 (C29): a parking bay, a thing of its own: never a room or a wall. `at` is its middle,
 * `width` its size across and `length` its size along, in metres; unturned, its length runs along
 * the plan's y, and `turn` turns it about its middle in degrees, counter-clockwise. `number` is its
 * number as marked, as text. It stands on `floor` (C5: unstated, the ground floor). ARE-88:
 * `kind` says what the bay is for (`BAY_KINDS_STATED`); a bay that states none counts as standard,
 * and counts by kind come from it, never from the number.
 */
export const BAY_KINDS_STATED = ['standard', 'ev', 'accessible', 'parent-child', 'motorcycle', 'compact', 'van'] as const
export type BayKindStated = (typeof BAY_KINDS_STATED)[number]

export const BaySchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  number: text('id').pipe(z.string().refine((value) => value.trim().length > 0, { message: english(said('read.bay.blankNumber')) })).optional(),
  at: Vec2,
  width: finite().positive(),
  length: finite().positive(),
  turn: finite().optional(),
  floor: text('id').pipe(z.string().min(1)).optional(),
  kind: z.enum(BAY_KINDS_STATED).optional(),
})

/** CNT-19: the most points a ramp's middle line may have, as a stair's walking line. */
export const RAMP_RUN_MAX = STAIR_RUN_MAX

/** CMD-107 (C29): who a ramp is for: vehicles (as a ramp that states none), people on foot, or both. */
export const RAMP_USES = ['vehicle', 'pedestrian', 'shared'] as const
export type RampUse = (typeof RAMP_USES)[number]

/**
 * LVL-45 (C29): one stretch of a ramp's profile: its slope in percent (0 for a level stretch) and
 * its length along the ramp's run in metres, which one stretch of a profile may leave to Grid.
 */
export const RampSegmentSchema = z
  .object({
    slope: finite().nonnegative(),
    length: finite().positive().optional(),
  })
  .strict()

/**
 * CNT-19 (C29): a ramp for vehicles between two floors, stated once across them as a stair is.
 * `from` and `to` are the floors it joins, either the higher; `run` is its middle line from its
 * edge on `from` to its edge on `to` (a straight one may say `start` and `end`); `width` is its
 * width across that line. `slope` is the slope the design states, in percent; Grid works the
 * slope out from the floors' levels and the run, and says when the two differ.
 */
export const RampSchema = z.preprocess(withRunFromEnds, z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').optional(),
  from: text('id').pipe(z.string().min(1)),
  to: text('id').pipe(z.string().min(1)),
  width: finite().positive(),
  run: z
    .array(Vec2)
    .min(2)
    .superRefine((list, ctx) => {
      if (list.length <= RAMP_RUN_MAX) return
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: english(said('read.ramp.tooManyPoints', { count: list.length, most: RAMP_RUN_MAX })),
      })
    }),
  slope: finite().positive().optional(),
  // CMD-107: who it is for; a ramp that states none is for vehicles.
  use: z.enum(RAMP_USES).optional(),
  // LVL-39: an end that is not its floor's level. `fromLevel` and `toLevel` are in metres from the
  // ground floor's floor level (as a floor's `elevation`); `fromGround` and `toGround` are the
  // ground's level at that end of the middle line; `fromPoint` and `toPoint` name a spot level of
  // the site (its `label`). The end's `from` or `to` still names the floor it is drawn on.
  fromLevel: finite().optional(),
  toLevel: finite().optional(),
  fromGround: z.literal(true).optional(),
  toGround: z.literal(true).optional(),
  fromPoint: text('name').pipe(z.string().min(1)).optional(),
  toPoint: text('name').pipe(z.string().min(1)).optional(),
  // LVL-45 (C29): how it climbs, stretch by stretch from its edge on `from`.
  profile: z
    .array(RampSegmentSchema)
    .min(1)
    .superRefine((list, ctx) => {
      if (list.length > RAMP_RUN_MAX) ctx.addIssue({ code: z.ZodIssueCode.custom, message: english(said('read.ramp.profileTooLong', { count: list.length, most: RAMP_RUN_MAX })) })
      const open = list.filter((segment) => segment.length === undefined)
      if (open.length > 1) ctx.addIssue({ code: z.ZodIssueCode.custom, message: english(said('read.ramp.profileOpenTwice', { count: open.length })) })
      if (open.some((segment) => segment.slope === 0)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: english(said('read.ramp.profileOpenFlat')) })
    })
    .optional(),
}).superRefine((ramp, ctx) => {
  for (const end of ['from', 'to'] as const) {
    const stated = [`${end}Level`, `${end}Ground`, `${end}Point`].filter((key) => (ramp as Record<string, unknown>)[key] !== undefined)
    if (stated.length > 1) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [stated[1]!], message: english(said('read.ramp.endTwice', { end: saidName(end), first: saidName(stated[0]!), second: saidName(stated[1]!) })) })
  }
}))

/**
 * LVL-33 (C23): a volumetric module type, a box made in a factory. `width` is its outside size
 * across its own x and `length` along its own y, `height` from the underside of its floor to the
 * top of its ceiling; its own walls, floor and ceiling are as thick as stated. `joint` is the gap
 * it keeps from the next module, in metres. All in metres.
 */
export const ModuleTypeSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  name: text('name').optional(),
  width: finite().positive(),
  length: finite().positive(),
  height: finite().positive(),
  wallThickness: finite().positive(),
  floorThickness: finite().positive(),
  ceilingThickness: finite().positive(),
  joint: finite().nonnegative().optional(),
})

/**
 * LVL-33 (C23): one volumetric module, a box of the type it names (`type`). `at` is its middle on
 * the plan; unturned, its width runs along the plan's x and its length along its y, and `turn`
 * turns it about its middle in degrees, counter-clockwise. It stands on `floor` (C5: unstated, the
 * ground floor), its underside at that floor's level. `label` is its mark as the person writes it.
 */
export const ModuleSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  type: text('id').pipe(z.string().min(1)),
  at: Vec2,
  turn: finite().optional(),
  floor: text('id').pipe(z.string().min(1)).optional(),
  label: text('name').optional(),
})

/**
 * LVL-1: a solid wall that states no height takes its floor's stated `height`. Done on the file
 * as read, before the wall's own default (2.7 m) fills the gap. WRT-6 (lab AU3-6): either way the
 * wall records its height as not stated (`unstated`), so the reading is the derived layer and a
 * stated 2.7 can still be told from one that said nothing. A floor that states no height, or a
 * plan with no floor list, leaves every wall as it was.
 *
 * LVL-6: on a floor that states its `roof`, such a wall rises to the roof instead: it takes the
 * roof's top (its ridge, or a flat roof's eaves), and the roof cuts it to its slope. A gable drawn
 * with no height is then the gable's shape. Its height is recorded as not stated all the same.
 */
function withFloorHeights(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw
  const plan = raw as Record<string, unknown>
  if (!Array.isArray(plan.floors) || !Array.isArray(plan.walls)) return raw
  const heights = new Map<string, number>()
  const roofs = new Map<string, Roof>()
  const seen = new Set<string>()
  for (const floor of plan.floors as unknown[]) {
    if (typeof floor !== 'object' || floor === null) continue
    const { id, height, roof } = floor as Record<string, unknown>
    // The first entry wins, as in `planFloors`; a height the schema refuses is left to refuse.
    if (typeof id !== 'string' || seen.has(id)) continue
    seen.add(id)
    if (typeof height === 'number' && Number.isFinite(height) && height > 0) heights.set(id, height)
    if (roof !== undefined) {
      const read = RoofSchema.safeParse(roof)
      if (read.success) roofs.set(id, read.data)
    }
  }
  if (heights.size === 0 && roofs.size === 0) return raw
  const floorOfRaw = (w: Record<string, unknown>): string => (typeof w.floor === 'string' ? w.floor : DEFAULT_FLOOR_ID)
  // LVL-5: a wall through floors stands as a wall of the floor it rises through.
  const heightFloorOfRaw = (w: Record<string, unknown>): string => (typeof w.through === 'string' && seen.has(w.through) ? w.through : floorOfRaw(w))
  // LVL-31: a roof over part of its floor gives its top only to the walls in its rectangle.
  const tops = new Map<string, { readonly top: number; readonly within: RoofFrame | null }>()
  const rawLine = (w: Record<string, unknown>): { start: [number, number]; end: [number, number] } | null => {
    if (!isPair(w.start) || !isPair(w.end)) return null
    // HND-11: a wall placed by its face frames the roof on its centre line, as it is read.
    const [start, end] = isFace(w.face) ? centreFromFace(w.start, w.end, w.face, movingThickness(w), arcOf(w)) : [w.start, w.end]
    return { start, end }
  }
  const rawWalls = (plan.walls as unknown[]).flatMap((wall) => (typeof wall !== 'object' || wall === null || Array.isArray(wall) ? [] : [wall as Record<string, unknown>]))
  for (const [id, roof] of roofs) {
    // LVL-31: over the part with nothing above, which needs the floors' outlines, no wall takes it.
    if (roof.over === 'open') continue
    const lines = rawWalls.flatMap((w) => {
      if (w.virtual === true || floorOfRaw(w) !== id) return []
      const line = rawLine(w)
      return line === null ? [] : [{ ...line, outside: w.kind === 'exterior' }]
    })
    const outside = lines.filter((l) => l.outside)
    const whole = roofFrame(outside.length > 0 ? outside : lines)
    const over = roof.over === undefined ? null : overLines(plan, id, roof.over, rawWalls, rawLine)
    const frame = over === null ? whole : roofFrame(over)
    if (frame !== null) tops.set(id, { top: roofTop(roof, frame), within: over === null ? null : frame })
  }
  const walls = (plan.walls as unknown[]).map((wall) => {
    if (typeof wall !== 'object' || wall === null || Array.isArray(wall)) return wall
    const w = wall as Record<string, unknown>
    if (w.height !== undefined || w.virtual === true) return wall
    const floor = heightFloorOfRaw(w)
    const roofed = tops.get(floor)
    const line = roofed?.within == null ? null : rawLine(w)
    const under = roofed !== undefined && (roofed.within === null || (line !== null && inRoofFrame(roofed.within, line.start, tolerance('gap')) && inRoofFrame(roofed.within, line.end, tolerance('gap'))))
    const height = under ? roofed.top : heights.get(floor)
    return height === undefined ? wall : { ...w, height, [HEIGHT_FROM_FLOOR]: true }
  })
  return { ...plan, walls }
}

/**
 * LVL-31: the lines a roof's `over` frames it on, from the file as read: the walls the rooms it
 * lists name in their boundaries, on its floor, or the outline's edges.
 */
function overLines(
  plan: Record<string, unknown>,
  floor: string,
  over: Exclude<RoofOver, 'open'>,
  walls: readonly Record<string, unknown>[],
  lineOf: (w: Record<string, unknown>) => { start: [number, number]; end: [number, number] } | null,
): { start: readonly [number, number]; end: readonly [number, number] }[] {
  if (over.outline !== undefined) return over.outline.map((start, i) => ({ start, end: over.outline![(i + 1) % over.outline!.length]! }))
  const listed = new Set(over.rooms ?? [])
  const named = new Set<string>()
  for (const room of Array.isArray(plan.rooms) ? (plan.rooms as unknown[]) : []) {
    if (typeof room !== 'object' || room === null) continue
    const r = room as Record<string, unknown>
    if (typeof r.id !== 'string' || !listed.has(r.id) || (typeof r.floor === 'string' ? r.floor : DEFAULT_FLOOR_ID) !== floor || !Array.isArray(r.boundary)) continue
    for (const wall of r.boundary) if (typeof wall === 'string') named.add(wall)
  }
  return walls.flatMap((w) => {
    if (typeof w.id !== 'string' || !named.has(w.id)) return []
    const line = lineOf(w)
    return line === null ? [] : [line]
  })
}

const isPair = (value: unknown): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every((v) => typeof v === 'number' && Number.isFinite(v))

/** VEW-139 (C38): the most values one palette colours, and the most palettes a plan keeps. */
export const PALETTE_VALUES_MOST = 40
export const PALETTES_MOST = 50

/** VEW-139 (C38): a field's colours, kept in the plan: each value of the field, as written, to a hex colour. */
export const PaletteSchema = z.object({
  field: text('name').pipe(z.string().min(1)),
  colours: z.record(z.string().min(1), z.string().regex(/^#[0-9a-f]{6}$/i)).refine((map) => {
    const count = Object.keys(map).length
    return count >= 1 && count <= PALETTE_VALUES_MOST
  }, { message: `A palette colours 1 to ${PALETTE_VALUES_MOST} values` }),
})

/** QAR-23 (C48): how a finding's code is written, as the result contract lists it: `plan/setback-short`. */
export const ACCEPTED_CODE = /^[a-z]+\/[a-z0-9-]+$/

/**
 * QAR-23 (C48): a design finding the plan's person keeps on purpose: its code, where it is (an
 * id the finding names, or a boundary edge as `edge:2` or `edge:north`) and why, in their words.
 */
export const AcceptedChoiceSchema = z.object({
  code: text('id').pipe(z.string().regex(ACCEPTED_CODE, { message: 'is not a finding\'s code: write it as grid ci gives it, such as plan/setback-short' })),
  where: text('id').pipe(z.string().refine((where) => where.trim().length > 0, { message: 'is blank: name the room, floor, wall, opening or boundary edge the finding is about' })),
  reason: text('name').pipe(z.string().refine((reason) => reason.trim().length > 0, { message: 'is blank: say why the choice is kept' })),
})

/** SHT-70 (C51): the pens a viewport's path may be drawn in, heaviest first: the set's four line weights. */
export const VIEWPORT_WEIGHTS = ['cut', 'medium', 'fine', 'finest'] as const
export type ViewportWeight = (typeof VIEWPORT_WEIGHTS)[number]
/** SHT-70 (C51): the most characters of one path's data, the most paths and notes one viewport holds, and the scales it may be drawn at. */
export const VIEWPORT_PATH_MAX = 20_000
export const VIEWPORT_PATHS_MOST = 2_000
export const VIEWPORT_NOTES_MOST = 200
export const VIEWPORT_SCALE = { least: 1, most: 1000 } as const
/** SHT-70: what SVG path data may hold: its commands, numbers and the space and commas between them. */
const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]*$/

/** SHT-70 (C51): one path of a viewport: SVG path data in metres, y up, and its pen. */
export const ViewportPathSchema = z.object({
  d: z
    .string()
    .max(VIEWPORT_PATH_MAX)
    .regex(PATH_DATA, { message: 'holds something that is no SVG path data: only the commands M, L, H, V, C, S, Q, T, A and Z, numbers, spaces and commas' })
    .refine((d) => /[Mm]/.test(d), { message: 'draws nothing: path data starts with a move, M' }),
  weight: z.enum(VIEWPORT_WEIGHTS).optional(),
  dashed: z.boolean().optional(),
})

/** SHT-70 (C51): a note of a viewport: one line of text starting at a point of its frame. */
export const ViewportNoteSchema = z.object({
  at: Vec2,
  text: text('name').pipe(z.string().refine((value) => value.trim().length > 0, { message: 'is blank: leave the note out instead' })),
})

/** SHT-70 (C51): a drawing of the plan's author, printed in a viewport of the construction set. */
export const ViewportSchema = z.object({
  id: text('id').pipe(z.string().min(1)),
  title: text('name').pipe(z.string().min(1)),
  sheet: text('id').pipe(z.string().min(1)).optional(),
  scale: finite().min(VIEWPORT_SCALE.least).max(VIEWPORT_SCALE.most),
  width: finite().positive(),
  height: finite().positive(),
  paths: z.array(ViewportPathSchema).max(VIEWPORT_PATHS_MOST).optional(),
  notes: z.array(ViewportNoteSchema).max(VIEWPORT_NOTES_MOST).optional(),
})

/** SHT-71 (C49): the sides a section may look at, walking its line from `from` to `to`. */
export const SECTION_LOOKING = ['left', 'right'] as const
/** SHT-71 (C49): a section's name: one to three letters or digits, in any script, as a section is lettered. */
export const SECTION_NAME = /^[\p{L}\p{N}]{1,3}$/u

/** SHT-71 (C49): a section cut the plan keeps: its name, its line on the plan and the side it looks at. */
export const SectionCutSchema = z.object({
  name: z.string().trim().regex(SECTION_NAME, { message: 'is no section name: one to three letters or digits, as A, B or C1' }),
  from: Vec2,
  to: Vec2,
  looking: z.enum(SECTION_LOOKING).optional(),
}).refine((cut) => Math.hypot(cut.to[0] - cut.from[0], cut.to[1] - cut.from[1]) > tolerance('noLength'), { message: 'has no length: its from and to are one point' })

/** The plan's fields, as an object. Read a plan with `FloorPlanSchema`, which also applies `withFloorHeights`. */
export const FloorPlanFieldsSchema = z.object({
  version: z.literal('1').default('1'),
  units: z.literal('m').default('m'),
  // CNT-5: what kind of building the plan is (`BUILDING_TYPES`). A floor may say otherwise for
  // itself (`Floor.building`). Optional and never defaulted: unstated, the plan does not say,
  // and the figure checks run as they did before CNT-5 (version 1).
  building: z.preprocess(readBuilding, BuildingTypeSchema).optional(),
  // QAR-5: the project's own id, which the IFC builds every element's identity from (with the
  // element's kind, floor and id), so a re-export of the project is recognised as the same
  // model whatever the file is called. `grid init` writes it. Keep it, and the parts' ids,
  // stable: a new id reads as a new element. Optional and never defaulted (version 1).
  projectId: text('id').pipe(z.string().min(1)).optional(),
  // SHT-14: the plan's name, as the `plan "<name>"` line of rooms text gives it. The sheet's
  // cover and the IFC project carry it. Optional and never defaulted (version 1).
  name: text('name').pipe(z.string().min(1)).optional(),
  walls: parts(WallSchema, 'walls').default([]),
  rooms: parts(RoomSchema, 'rooms').default([]),
  openings: parts(OpeningSchema, 'openings').default([]),
  // LVL-8 (C12): opening patterns, each expanded into plain openings before anything reads the
  // plan (`expandPatterns`). Optional and never defaulted (version 1).
  patterns: parts(OpeningPatternSchema, 'opening patterns').optional(),
  // C5: names and orders the floors. Advisory — a floor named only by a wall or
  // room still counts as a floor of the plan, so geometry can never become
  // unreachable because a registry entry was forgotten. See geometry/floors.ts.
  floors: parts(FloorSchema, 'floors').optional(),
  // LVL-3: stairs, each stated once across the floors it joins. Optional and never defaulted.
  stairs: parts(StairSchema, 'stairs').optional(),
  referenceImage: ReferenceImageSchema.optional(),
  // CNT-10 (C16): the plan this one is fitted out in, by its path from the project folder. Its
  // walls and openings are read in as existing and never written back. Optional and never
  // defaulted (version 1).
  base: text('path').pipe(z.string().min(1)).optional(),
  // CNT-12: the fixtures (C6). Optional and never defaulted, so a plan written before it reads
  // with no key added (version 1).
  items: parts(ItemSchema, 'items').optional(),
  // CNT-20 (C30): the library entries the plan holds itself, copied in from an office's library
  // folder when an item was placed from it, so the plan reads the same without the folder.
  // Optional and never defaulted (version 1).
  library: parts(LibraryItemSchema, 'library items').optional(),
  // SHT-7: writing on the drawing: the title over it, then notes, tags, symbols and a key, and a
  // sketch layer that is drawn only. Optional and never defaulted (version 1).
  title: text('name').optional(),
  annotations: parts(AnnotationSchema, 'annotations').optional(),
  sketch: parts(SketchItemSchema, 'sketch items').optional(),
  // CNT-3 (C7): the plan's real north (degrees counter-clockwise from +Y), which way its y runs,
  // its front and where it sits; LVL-4 adds the site's ground level (`site.ground`). Optional
  // and never defaulted (version 1).
  north: finite().optional(),
  yAxis: z.enum(Y_AXES).optional(),
  front: FrontSchema.optional(),
  site: SiteSchema.optional(),
  // WRT-6 (C8): where values came from, given, measured, scanned or assumed, and how sure each is
  // (`MarkSchema`). Optional and never defaulted (version 1).
  marks: parts(MarkSchema, 'marks').optional(),
  // VEW-3 (C11): named views, each a camera saved with the plan (`ViewSchema`). Optional and never
  // defaulted (version 1).
  views: parts(ViewSchema, 'views').optional(),
  // CNT-17 (C14): the rooms and routes that need to be accessible (`AccessibleSchema`). Optional
  // and never defaulted (version 1).
  accessible: AccessibleSchema.optional(),
  // HND-11 (C15): lengths taped on site, kept as checks beside the drawing (`TapedSchema`).
  // Optional and never defaulted (version 1).
  taped: parts(TapedSchema, 'taped lengths').optional(),
  // CNT-4 (C18): the flat types, each stated once (`FlatTypeSchema`), and the flats, each a group
  // of rooms by id (`FlatSchema`). Optional and never defaulted (version 1).
  flatTypes: parts(FlatTypeSchema, 'flat types').optional(),
  flats: parts(FlatSchema, 'flats').optional(),
  // LVL-37: the typical floors and the unit types, each naming the parts that are copies of one
  // another (`FloorTypeSchema`, `UnitTypeSchema`). Optional and never defaulted (version 1).
  floorTypes: parts(FloorTypeSchema, 'floor types').optional(),
  unitTypes: parts(UnitTypeSchema, 'unit types').optional(),
  // CMD-138 (C39): the stages of the work in order (`WorkStageSchema`), each naming the parts it
  // builds and takes out. Optional and never defaulted (version 1).
  stages: workStages.optional(),
  // CNT-6 (C23): the plan's buildings, each a named group of its own floors (`PlanBuildingSchema`),
  // and shapes drawn round it for context, in no measure (`ContextShapeSchema`). Optional and
  // never defaulted (version 1).
  buildings: parts(PlanBuildingSchema, 'buildings').optional(),
  context: parts(ContextShapeSchema, 'context shapes').optional(),
  // CNT-15 (C24): the named wall, door and window types the parts name, and the defaults
  // (`PartTypesSchema`). Optional and never defaulted (version 1).
  types: PartTypesSchema.optional(),
  // SHT-65 (C35): the build-ups walls, slabs and roofs name (`BuildUpSchema`). Optional and never
  // defaulted (version 1).
  buildUps: parts(BuildUpSchema, 'build-ups').optional(),
  // CNT-16 (C25): the columns, each a thing of its own (`ColumnSchema`), and the structural grids,
  // each its named lines (`StructuralGridSchema`). Optional and never defaulted (version 1).
  columns: parts(ColumnSchema, 'columns').optional(),
  grids: parts(StructuralGridSchema, 'structural grids').optional(),
  // SHT-73 (C25, reopened): beams, slab spans and foundations, drawn only (`StructureSchema`).
  // Optional and never defaulted (version 1).
  structure: StructureSchema.optional(),
  // CNT-19 (C29): the parking bays (`BaySchema`) and the ramps between floors (`RampSchema`).
  // Optional and never defaulted (version 1).
  bays: parts(BaySchema, 'parking bays').optional(),
  ramps: parts(RampSchema, 'ramps').optional(),
  // LVL-33 (C23): the volumetric module types (`ModuleTypeSchema`) and the modules placed from
  // them (`ModuleSchema`). Optional and never defaulted (version 1).
  moduleTypes: parts(ModuleTypeSchema, 'module types').optional(),
  modules: parts(ModuleSchema, 'modules').optional(),
  // WRT-2:the plan was last written from rooms text (`grid write`). `revision` is its
  // fingerprint as Grid wrote it, `boundaries` each room's boundary fingerprint: a boundary is
  // derived from where the rooms are, and one edited by hand is refused (`room/derived-edited`).
  // Optional and never defaulted (version 1). One that cannot be read is read as unstated.
  // WRT-7: how the person reads lengths and areas: the unit, the area unit, the decimal mark and
  // the precision (`types/units.ts`). It never changes a stored number: the file is in metres.
  // Optional and never defaulted (version 1). One that cannot be read is read as unstated.
  // MSG-11: `language` is the language Grid writes its words in for this plan (`en`, `es`); a
  // language with a decimal comma writes one unless `decimal` says otherwise. With a language,
  // `length` may be left out: then lengths are in metres. MSG-22: a language with a region
  // (`es-MX`, `es-ES`) is read as its language. MSG-24 (C32): any language, and `words`, the plan's
  // own words for Grid's keys in a language (`messages/words.ts`), each word checked by the reader.
  // ARE-109: areas in `tsubo` or `jo`; `mat` is the mat a jo is counted by, a kind (`MAT_KINDS`)
  // or the square metres one covers. A jo with no mat is read as square metres (`statedDisplay`).
  display: z
    .object({
      length: z.enum(['m', 'cm', 'mm', 'ft-in']).optional(),
      language: z.preprocess((value) => readLanguage(value) ?? value, z.string().regex(LANGUAGE_TAG)).optional(),
      words: z.record(z.string(), z.record(z.string(), z.string())).optional().catch(undefined),
      area: z.enum(['m2', 'ft2', 'jo', 'tsubo']).optional(),
      mat: z.union([z.enum(MAT_KINDS), z.number().positive()]).optional(),
      decimal: z.enum(['point', 'comma']).optional(),
      precision: z.number().int().min(0).max(5).optional(),
    })
    .optional()
    .catch(undefined),
  // VEW-139 (C38): the colours a picture coloured by a field draws its values in, one palette a
  // field. Optional and never defaulted (version 1). One that cannot be read is read as unstated.
  palettes: z
    .array(PaletteSchema)
    .max(PALETTES_MOST)
    .refine((list) => new Set(list.map((p) => factKey(p.field))).size === list.length, { message: 'Two palettes name one field' })
    .optional()
    .catch(undefined),
  // SHT-66 (C47): the construction set's settings (`SheetSettingsSchema`). Optional and never
  // defaulted (version 1). One that cannot be read is read as unstated.
  sheets: SheetSettingsSchema.optional().catch(undefined),
  // QAR-23 (C48): the design findings kept on purpose (`AcceptedChoiceSchema`), which `grid ci`
  // reports as accepted. Optional and never defaulted (version 1). An entry that cannot be read is
  // left out on its own (MSG-20).
  accepted: parts(AcceptedChoiceSchema, 'accepted choices').optional(),
  // SHT-70 (C51): the author's own drawings, each printed in a viewport of the construction set
  // (`ViewportSchema`). Optional and never defaulted (version 1). An entry that cannot be read is
  // left out on its own (MSG-20).
  viewports: parts(ViewportSchema, 'viewports').optional(),
  // SHT-71 (C49): the section cuts the sheets and the construction set draw and the plans mark
  // (`SectionCutSchema`); with none, Grid chooses them. Optional and never defaulted (version 1).
  // An entry that cannot be read is left out on its own (MSG-20).
  sections: parts(SectionCutSchema, 'sections')
    .refine((list) => new Set(list.map((cut) => cut.name.toUpperCase())).size === list.length, { message: 'Two sections share one name' })
    .optional(),
  written: z
    .object({
      from: z.literal('rooms'),
      revision: z.string().regex(/^[0-9a-f]{16}$/),
      boundaries: z.record(text('id'), z.string().regex(/^[0-9a-f]{8}$/)),
      // WRT-87: the rooms text Grid last wrote the plan from, as it was written. The read-back
      // gives it again while it still writes the plan as the file holds it. Optional (version 1).
      text: z.string().optional(),
      // CMD-106: the version of Grid that wrote the plan. Optional (version 1); not in `revision`.
      gridVersion: z.string().max(64).optional(),
    })
    .optional()
    .catch(undefined),
})

// CNT-15: the types fill first, so a wall's type height is stated before its floor's is taken.
/**
 * CNT-20 (C30): each item that names a library entry (`library`) filled from it, done on the file
 * as read, so every reader sees a placed bed's size wherever it came from. The plan's own
 * `library` is looked in first, then Grid's built-in one (`BUILT_IN_ITEMS`). A value the item
 * states is kept; what the entry filled is marked (`FROM_LIBRARY`) and the item's schema records
 * it in `fromLibrary`, which is never written back (`statedItem`). A name no entry has fills
 * nothing, and the drawing's check says so (`item/unknown-library`).
 */
export function withLibrary(raw: unknown): unknown {
  if (!isRecord(raw) || !Array.isArray(raw['items'])) return raw
  const items = raw['items']
  if (!items.some((item) => isRecord(item) && typeof item['library'] === 'string')) return raw
  const own = new Map<string, LibraryItem>()
  if (Array.isArray(raw['library'])) {
    for (const entry of raw['library']) {
      const read = LibraryItemSchema.safeParse(entry)
      if (read.success && !own.has(read.data.name)) own.set(read.data.name, read.data)
    }
  }
  return {
    ...raw,
    items: items.map((item) => {
      if (!isRecord(item) || typeof item['library'] !== 'string' || (item as Record<symbol, unknown>)[FROM_LIBRARY] !== undefined) return item
      const entry = own.get(item['library']) ?? builtInItem(item['library'])
      if (entry === undefined) return item
      const filled: LibraryValue[] = []
      const next: Record<string | symbol, unknown> = { ...item }
      for (const key of LIBRARY_VALUES) {
        if (entry[key] === undefined || item[key] !== undefined) continue
        next[key] = key === 'size' ? [...entry.size] : key === 'clearSides' ? { ...entry.clearSides } : entry[key]
        filled.push(key)
      }
      next[FROM_LIBRARY] = filled
      return next
    }),
  }
}

/**
 * CNT-20 (C30): an item as its file states it: without the values its library entry filled in
 * (`fromLibrary`), for whatever writes an item back. One that took nothing is returned as it is.
 */
export function statedItem<T extends { readonly fromLibrary?: readonly LibraryValue[] | undefined }>(item: T): Omit<T, 'fromLibrary'> {
  if (item.fromLibrary === undefined) return item
  const { fromLibrary, ...rest } = item
  const out: Record<string, unknown> = { ...rest }
  for (const key of fromLibrary) delete out[key]
  return out as Omit<T, 'fromLibrary'>
}

// CNT-20: then the items from their library entries, which no type touches.
export const FloorPlanSchema = z.preprocess((raw) => withFloorHeights(withLibrary(withTypes(raw))), FloorPlanFieldsSchema)

export type Vec2 = z.infer<typeof Vec2>
export type Floor = z.infer<typeof FloorSchema>
export type WallKind = z.infer<typeof WallKindSchema>
export type Phase = z.infer<typeof PhaseSchema>
export type Wall = z.infer<typeof WallSchema>
export type WallArc = z.infer<typeof WallArcSchema>
export type RoomUse = z.infer<typeof RoomUseSchema>
export type RoomTenure = z.infer<typeof RoomTenureSchema>
export type OutdoorKind = z.infer<typeof OutdoorKindSchema>
export type Room = z.infer<typeof RoomSchema>
export type OpeningType = z.infer<typeof OpeningTypeSchema>
export type Opening = z.infer<typeof OpeningSchema>
export type OpeningPattern = z.infer<typeof OpeningPatternSchema>
export type PatternOpening = z.infer<typeof PatternOpeningSchema>
export type Stair = z.infer<typeof StairSchema>
export type StairKind = (typeof STAIR_KINDS)[number]
export type Ceiling = z.infer<typeof CeilingSchema>
export type CeilingMark = z.infer<typeof CeilingMarkSchema>
export type LiftCar = z.infer<typeof LiftCarSchema>
export type Roof = z.infer<typeof RoofSchema>
export type Rooflight = z.infer<typeof RooflightSchema>
export type Dormer = z.infer<typeof DormerSchema>
export type RoofPart = z.infer<typeof RoofPartSchema>
export type FacadePart = z.infer<typeof FacadePartSchema>
export type RoofOverhang = z.infer<typeof RoofOverhangSchema>
export type RoofOver = z.infer<typeof RoofOverSchema>
export type Vault = z.infer<typeof VaultSchema>
export type Tower = z.infer<typeof TowerSchema>
export type RoofShape = (typeof ROOF_SHAPES)[number]
export type LoweredZone = z.infer<typeof LoweredZoneSchema>
export type OpeningAnchor = z.infer<typeof OpeningAnchorSchema>
export type OpeningPart = z.infer<typeof OpeningPartSchema>
export type ReferenceImage = z.infer<typeof ReferenceImageSchema>
export type Item = z.infer<typeof ItemSchema>
export type Run = z.infer<typeof RunSchema>
export type LibraryItem = z.infer<typeof LibraryItemSchema>
export type Annotation = z.infer<typeof AnnotationSchema>
export type SketchItem = z.infer<typeof SketchItemSchema>
export type Front = z.infer<typeof FrontSchema>
export type Site = z.infer<typeof SiteSchema>
export type SiteThing = z.infer<typeof SiteThingSchema>
export type WaterBody = z.infer<typeof WaterBodySchema>
export type Lot = z.infer<typeof LotSchema>
export type LotHouse = z.infer<typeof LotHouseSchema>
export type Setback = z.infer<typeof SetbackSchema>
export type Mark = z.infer<typeof MarkSchema>
export type View = z.infer<typeof ViewSchema>
export type Accessible = z.infer<typeof AccessibleSchema>
export type AccessibleRoute = z.infer<typeof AccessibleRouteSchema>
export type Taped = z.infer<typeof TapedSchema>
export type TapedFace = z.infer<typeof TapedFaceSchema>
export type FlatType = z.infer<typeof FlatTypeSchema>
export type Flat = z.infer<typeof FlatSchema>
export type FloorType = z.infer<typeof FloorTypeSchema>
export type UnitType = z.infer<typeof UnitTypeSchema>
export type WorkStage = z.infer<typeof WorkStageSchema>
export type UnitPlacement = z.infer<typeof UnitPlacementSchema>
export type UnitMirror = (typeof UNIT_MIRRORS)[number]
export type PlanBuilding = z.infer<typeof PlanBuildingSchema>
export type ContextShape = z.infer<typeof ContextShapeSchema>
export type Column = z.infer<typeof ColumnSchema>
export type StructuralGrid = z.infer<typeof StructuralGridSchema>
export type GridLines = z.infer<typeof GridLinesSchema>
export type Bay = z.infer<typeof BaySchema>
export type Ramp = z.infer<typeof RampSchema>
export type ModuleType = z.infer<typeof ModuleTypeSchema>
export type VolumetricModule = z.infer<typeof ModuleSchema>
export type RampSegment = z.infer<typeof RampSegmentSchema>
export type BeyondWall = (typeof BEYOND_WALL)[number]
export type WallType = z.infer<typeof WallTypeSchema>
export type BuildUp = z.infer<typeof BuildUpSchema>
export type BuildUpLayer = z.infer<typeof BuildUpLayerSchema>
export type Viewport = z.infer<typeof ViewportSchema>
export type ViewportPath = z.infer<typeof ViewportPathSchema>
export type DoorType = z.infer<typeof DoorTypeSchema>
export type WindowType = z.infer<typeof WindowTypeSchema>
export type PartTypes = z.infer<typeof PartTypesSchema>
export type Finishes = z.infer<typeof FinishesSchema>
export type FinishFace = z.infer<typeof FinishFaceSchema>
export type FinishBand = z.infer<typeof FinishBandSchema>
export type FloorPlan = z.infer<typeof FloorPlanSchema>

export const EMPTY_FLOOR_PLAN: FloorPlan = {
  version: '1',
  units: 'm',
  walls: [],
  rooms: [],
  openings: [],
}

export function parseFloorPlan(raw: unknown): FloorPlan {
  return FloorPlanSchema.parse(raw)
}

export function safeParseFloorPlan(raw: unknown): FloorPlan | null {
  const result = FloorPlanSchema.safeParse(raw)
  return result.success ? result.data : null
}
