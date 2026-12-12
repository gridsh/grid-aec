# Tolerances and limits

Read this when a check asks whether a size is meant, when you need the exact figure behind a
check, or when a survey needs looser tolerances.

Every check reads one table of tolerances and limits: `TOLERANCES` in
`packages/floorplan/src/geometry/tolerances.ts`, exported from `@ongrid/floorplan/geometry`.
Each figure in it is Grid's own, chosen for checking a drawing. None comes from a building code
or a standard, none cites a document, and none says what a building must be: a limit only
decides when Grid asks whether a size is meant.

A survey or a scan is less exact than a drawing. `validatePlan(plan, index, { tolerances })`, or
`withTolerances(changes, run)` around any other call, loosens the tolerances and limits for that
run, each to a positive number. The arithmetic guards (what floating-point numbers can tell
apart, and the grids a length is rounded to, at the end of the table) cannot be changed.

Every number in a plan must be finite: JSON reads a number too large to hold, such as `1e400`, as
infinity, and the schema refuses it. A coordinate or size past `largest` is refused with
`wall/too-large` or `opening/too-large`, and what rests on it is left out. No export ever holds
"Infinity" or "NaN".

Sizes far outside a building's are asked about as questions, never refused (warnings). A plan
whose typical wall height, thickness and door width read as a building in feet, inches,
centimetres or millimetres, and not in metres, gets one `plan/units-question` instead of a line
per wall. Otherwise a wall, an opening or a room past a limit gets `wall/size-question`,
`opening/size-question` or `room/size-question`, for example "Wall w1 is 27.00 m high, the
others on its floor typically 2.70 m: is that meant?". A door or a doorless opening onto a room
used as a stair or a lift lower than `stairDoorLowest` is asked about with the stair or lift it
opens onto (LVL-18). Where the plan says it is a home (a room
in it is used as a `bedroom` or a `living` room) the home figures apply. Where the plan, or a
floor of it, says it is a building of large halls (`building assembly`, `sport`, `industry` or
`warehouse`) the hall figures apply, the units question among them: a warehouse with 12 m walls
is not asked whether it was typed in feet.

| Entry | Kind | Value | What it decides |
|---|---|---|---|
| `openingOverrun` | tolerance | 0.001 m | How far an opening may run past either end of its wall, below the floor, above its wall or into the next opening, and still fit; also how far it may run into a wall that meets its wall (MSG-16), and how near a jamb the centre line of a wall that ends on its wall may meet it and be taken for that jamb (ARE-32). A refusal states the overrun and the offset that fits |
| `arcEnds` | tolerance | 0.005 m | How far a curved wall's end may lie from where its sweep takes its start, and its two ends differ in radius, and still be one arc (CNT-18); further, `wall/arc-ends-apart` names it |
| `arcSagitta` | tolerance | 0.001 m | How far the straight pieces a curved wall is traced, checked and drawn with may stand off its curve at their middle |
| `arcStep` | tolerance | 0.03 radian | The most a curved wall turns along one straight piece, so a small round room still measures within a few hundredths of a percent of its true area |
| `arcPiecesMost` | limit | 1000 count | The most straight pieces one curved wall is traced with; a longer curve is traced with this many, a little further off it |
| `freeCurveFit` | tolerance | 0.001 m | How far the tangent arcs an ellipse or smooth curve wall is followed by may stand off its true curve (ARE-133); a stretch further off is halved and fitted again |
| `freeCurvePiecesMost` | limit | 400 count | The most arcs and straight pieces one ellipse, smooth curve or polyline wall is followed by; a curve that needs more is left straight, and `wall/curve-not-drawn` says why |
| `freeCurvePointsMost` | limit | 200 count | The most points a smooth curve or polyline wall may name between its start and its end |
| `polygonOnCircle` | tolerance | 0.02 m | How far each corner of a room drawn with straight walls may lie off one circle and still read as a curve written as a polygon, whose answer says how to write it as a circle |
| `polygonOnCircleCorners` | limit | 12 count | The fewest corners a room on one circle has before it reads as a curve written as a polygon, so a hexagon or octagon drawn on purpose does not |
| `smoothRunTurn` | tolerance | 5 degree | The most two walls meeting end to end may turn where they meet and still be one smooth run, which a door or window may cross (VEW-77); a sharper turn is a corner |
| `gap` | tolerance | 0.02 m | A wall reaches the wall it meets when its end is within half the thicker wall plus this. The spaces check lengthens every wall by this much at both ends; the wall faults name a gap or an overrun past it, and two walls on top of each other when their bodies overlap by more than this |
| `wallContact` | tolerance | 0.01 m | Slack past the walls' bodies when a room outline is traced: walls that touch, carry on in a row or reach a corner |
| `strayCorner` | tolerance | 1 m | A room corner further than this from both its walls is not a corner, and the wall list is out of order |
| `nearlyParallel` | tolerance | 0.2588 sine | Neighbouring walls closer to parallel than 15 degrees may be one straight side |
| `squareWithin` | tolerance | 0.0523 sine | When a scan is squared, a wall within about 3 degrees of a main direction of the plan is turned onto it; one further off is left and named |
| `sameFace` | tolerance | 0.000001 m | Two faces in a row this close are one face; further apart they are joined by a step |
| `flushFaces` | tolerance | 0.0002 m | Two walls in a row along a side of a room whose inner faces are this close show the room one face, since a file holds centre lines to a tenth of a millimetre; further apart they are joined by a step |
| `writtenParallel` | tolerance | 0.001 sine | Two walls in a row along a side of a room whose directions differ by less than this are parallel when its outline is traced, since a file holds an angled side's ends to a tenth of a millimetre |
| `mitreReach` | tolerance | 4 ratio | How far a joined corner may reach along a wall, in half thicknesses of the thicker wall; sharper corners are left cut square, and are not tested against openings |
| `swingContact` | tolerance | 0.01 m | How far a wall must reach into a door's swing, or two swings overlap, to be in the way; how far a swing must reach into an activity zone to be named (ARE-73) |
| `stepPastFace` | tolerance | 0.05 m | How far past a wall's face the route check steps through a door |
| `areaReported` | tolerance | 0.01 m² | The smallest area a message names; a room "wholly inside" another may have this much outside it |
| `areaEqual` | tolerance | 0.000001 m² | Two areas closer than this are the same, so an area at a figure a check applies is that figure (ARE-7); a room with less has no floor |
| `wallShare` | tolerance | 0.001 m² | Wall under a room below this is not named wall by wall |
| `touch` | tolerance | 0.002 m | How close a wall must come to a piece of floor to be one of its walls |
| `touchLength` | tolerance | 0.02 m | How long that contact must be |
| `slit` | tolerance | 0.003 m | Half the width of a slit that does not join two spaces |
| `lineInside` | tolerance | 0.05 m | The shortest stretch of a dividing line, or of a wall, inside a room that a message names |
| `cutPieceShortest` | tolerance | 0.05 m | The shortest piece of a wall an edit keeps when it cuts the wall where a room's side ends; two rooms share a wall only along more than this (CMD-93) |
| `stretchShortest` | tolerance | 0.05 m | The shortest stretch of a wall between the walls that meet it, and the shortest piece a stretch given its own type cuts off the wall; two junctions this close are one (CNT-78) |
| `squareCorner` | tolerance | 0.0175 sine | Directions this close to a right angle are square: a room with four square corners is dimensioned by its width and depth, any other side by side, and a wall this close to one of the plan's main directions is dimensioned in the chains outside it (SHT-4) |
| `chainPoint` | tolerance | 0.001 m | Two points of a chain of dimensions outside the plan closer than this are one point (SHT-4) |
| `chainSliver` | tolerance | 0.01 m | Two points between a chain's ends closer than this are one point, so a wall a little off square leaves no sliver in it (VEW-22) |
| `chainThinWall` | tolerance | 0.12 m | A solid wall thinner than this that meets a facade is marked in the walls chain at its centre line, so its thickness is no figure of its own (VEW-22) |
| `wingShare` | tolerance | 0.25 ratio | Outside walls running one way that hold this share of the outside length, in three walls or more, are a wing dimensioned square to itself; half or more is the plan's main directions (VEW-22) |
| `curvePieceTurn` | tolerance | 20 degree | The most a room's outline turns between two short straight sides that are pieces of one curve; three or more turning the same way, their corners on one circle, are dimensioned by one radius and one chord (VEW-79) |
| `curveFit` | tolerance | 0.02 m | How far a corner of such a run may lie off its circle; also how near two curved walls' face radii on one centre are one circle with one radius (VEW-79), and how far past a curved wall's faces the site's outline may lie and still be its one curved face (CNT-56) |
| `radiusLineLongest` | tolerance | 10 m | The longest a radius dimension's line is drawn; a larger radius is drawn as this much of its line by the curve, with no centre mark, and still says the whole radius (VEW-79) |
| `roomsWallWidest` | tolerance | 0.6 m | The widest gap inferred as one wall in rooms text without a wider thickness stated |
| `roomsTouch` | tolerance | 0.02 m | Rooms written rooms first closer than this touch with no wall between them, refused unless they are open to each other |
| `underStairStrip` | tolerance | 0.3 m | A strip of stair room narrower than this between a flight and the room's face, beside a room written under the flight in rooms text, is taken into that room, never left as a sliver (WRT-106) |
| `underStairShare` | tolerance | 0.5 ratio | The share of a stair room's length along its run a room written under its flight takes from the high end when its line gives no length: to the flight's middle (WRT-106) |
| `roomsCurveJoint` | tolerance | 0.001 m | Two pieces of a curve written rooms first whose ends are closer than this meet and are one curved wall; a wall ending this near a joint of the curve ends on the curve |
| `drawingApart` | tolerance | 0.02 m | A wall face, room outline or opening further than this from a DXF or IFC drawing differs from it, when the plan is compared with the drawing and the call states no distance (CMD-86) |
| `drawingLineShortest` | tolerance | 0.1 m | The shortest stretch of a wall face or a drawn wall line that differs and is said when the plan is compared with a drawing; shorter ones are where walls meet (CMD-86) |
| `drawingSearch` | tolerance | 1 m | How far from a part of the plan its counterpart in a drawing is looked for: the drawing's opening paired with it, or the drawn line a wall is said to stand apart from (CMD-86) |
| `curveSweep` | tolerance | 0.001 radian | Two curved sides of a room whose turns round their centre differ by less than this turn through the same angle, so a room between them is a curved band; a curved side this near a whole turn goes all the way round (CMD-49) |
| `roomsCurveArea` | tolerance | 0.001 ratio | The share of a curved room's true area the area measured from its walls may differ by before the rooms-first answer says so |
| `bayCantAngle` | limit | 45 degree | The angle a canted bay window's two cheeks turn from the side of the room they stand out of, when its rooms text line states none (WRT-88) |
| `bayWindowPier` | limit | 0.1 m | The wall a bay window line leaves at each end of each of its windows, on a facet or between windows along a curve, when it states no window width (WRT-88) |
| `roomsFaceSkew` | tolerance | 0.02 m | Faces of rooms written rooms first that run the opposite way and whose distance apart changes by no more than this along the shorter face each other, as on an angled side written to the centimetre; between such faces, or faces not square to the drawing, a gap this near a thickness the text states is a wall of that thickness (WRT-92) |
| `roomsFaceTurn` | tolerance | 0.0872 sine | Faces of rooms written rooms first that run the opposite way within about 5 degrees of parallel, and no further apart than a wall at both ends of what they share, are one wall's two faces, drawn along their middle line (WRT-56) |
| `roomsFaceStep` | tolerance | 0.002 m | Faces of rooms written rooms first further out of line than this are named as sizes that do not add up |
| `scanFaceTurn` | tolerance | 0.0872 sine | Two scanned wall faces, or a scanned floor outline's edge and a face, within about 5 degrees of each other may be one wall's two faces, or the same face (HND-12) |
| `scanWallWidest` | tolerance | 1.8 m | The widest wall a scan pairs from two scanned wall faces (WRT-77) |
| `scanFaceReach` | tolerance | 0.05 m | An edge of a scanned floor outline this close to a scanned wall face lies on that face (HND-12) |
| `scanCornerGap` | tolerance | 0.15 m | In a scan with no floor outline, wall faces whose ends are this close meet at a corner of the room (HND-12) |
| `scanOnFloor` | tolerance | 0.05 m | A scanned door or opening whose bottom is this close to the floor stands on it, with a sill of 0 (HND-12) |
| `diffLength` | tolerance | 0.001 m | Lengths closer than this are unchanged between two versions of a plan |
| `diffMovement` | tolerance | 0.01 m | A change held to a scope that moved less than this is rounding, not an edit; a side of the outside outline that moved less is not said to have moved |
| `diffSameLine` | tolerance | 0.01 m | A removed and an added wall this close to one line may be the same wall |
| `diffOpeningOffset` | tolerance | 0.05 m | A removed and an added opening this close may be the same |
| `diffWallOverlap` | tolerance | 0.9 ratio | The share of its length a removed wall must share with an added one to be the same |
| `diffRoomAreaShare` | tolerance | 0.1 ratio | A removed and an added room whose areas differ by less than this share may be the same |
| `diffRoomCentre` | tolerance | 0.1 m | And whose centres are this close |
| `diffRoomKeptShare` | tolerance | 0.5 ratio | In a plan written rooms first, a room that kept its id or name is the same room only when the two share at least this share of the smaller one's floor (MSG-23) |
| `diffRoomOverlapShare` | tolerance | 0.75 ratio | Two rooms under any ids are the same room reshaped when they share at least this share of the larger one's floor (MSG-23) |
| `briefAbout` | tolerance | 0.05 ratio | A size the person asked for as a figure, not as at least or at most, is met when the drawn size is within this share of it, above or below (BRF-1) |
| `nameSize` | tolerance | 0.02 ratio | A size written in a room's name and the size drawn differ when they are further apart than this share of the size named (BRF-1) |
| `layoutHall` | limit | 1.1 m | Grid's own size, not a code figure. How wide the hall a first layout adds is, when the brief names no corridor (BRF-6) |
| `layoutRooms` | limit | 10 count | The most rooms a first layout places; every way of sharing them between its two rows is tried (BRF-6) |
| `layoutRowOrders` | limit | 6 count | The most rooms in one row of a first layout whose every order is tried for the rooms the brief wants to touch (BRF-6) |
| `layoutNarrowest` | limit | 1.2 m | Grid's own size, not a code figure. No side of a room a first layout draws from its area alone is narrower than this, or than the room's own square when it is smaller (WRT-61) |
| `layoutLongest` | limit | 2 ratio | A room a first layout draws from its area alone, keeping its area, is at most this many times as long as it is wide (WRT-61) |
| `layoutWingRooms` | limit | 200 count | The most rooms a first layout places in bars along corridors (rows, wings or a court), past the rooms every way of sharing between two rows is tried for (CMD-72) |
| `layoutYard` | limit | 12 m | Grid's own size, not a code figure. The open yard a first layout leaves between two bars of rooms side by side, and the smallest side of the court a ring of rooms stands round (CMD-72) |
| `layoutOptions` | limit | 4 count | The most options of one brief a first layout writes at once, and the most an options sheet prints side by side (CMD-72) |
| `alikeLines` | limit | 3 count | The fewest notes, warnings, refusals or diff lines alike in every word but the numbers in their ids that are said as one line listing the parts or floors (MSG-36); fewer stay one line each |
| `alikeRunsShown` | limit | 12 count | The most runs of ids (`"door-101" to "door-114"`) a line said once for many lists; the rest are counted, and every id stays in the data (MSG-36) |
| `diffPlace` | tolerance | 0.05 m | Two walls whose ends are this close, or two openings whose middles are, stand in the same place when two versions are compared by what stands where (WRT-8) |
| `linkedPlace` | tolerance | 0.01 m | Two parts on two copies of a typical floor or of a unit type are copies of one another when each point of one, carried to the other copy, lies this close to the other's, and their widths and thicknesses differ by no more than this (LVL-37) |
| `rebuiltEnds` | tolerance | 0.01 m | A wall to be demolished and a new wall whose ends are this close along one line, the thinner one's centre line inside the thicker one's thickness, are one wall taken down and rebuilt in its place: a room or a door on it stands before and after the work (CMD-88) |
| `compareResize` | tolerance | 0.25 ratio | A room of one name in two compared options whose net area changes by more than this share of the larger is checked by place, and is the same room only when it stands where the other stood (CMD-89) |
| `comparePlace` | tolerance | 0.5 ratio | Two rooms of one name checked by place stand in the same place when their boxes on one floor overlap by at least this share of the two together; less, and they are a room taken out and a new one (CMD-89) |
| `tapedAgree` | tolerance | 0.01 m | A length taped on site and the same length drawn agree when they are no further apart than this, unless the taped length states its own tolerance; further apart, `room/taped-differs` names both figures (HND-11) |
| `tapedAngleAgree` | tolerance | 0.5 degree | An angle taped on site at a corner of a room and the same angle drawn agree when they are no further apart than this, unless the taped angle states its own (WRT-107) |
| `roughWithin` | tolerance | 0.3 m | Grid's own figure for sizes taken as near: under a `rough` line with no `within`, a gap or an overlap up to this between two rooms is taken into the later room so they meet on their wall, a side no room faces this near a neighbour's is lined up with it, and a space between the rooms wider than this is written as an unknown area (WRT-115) |
| `panelFit` | tolerance | 0.001 m | What is left of a wall run after its whole panels is no cut panel when it is this short or shorter, and two runs this close in length are as long as each other at a corner (`grid_takeoff for=panels`, ARE-124) |
| `setbackShort` | tolerance | 0.005 m | The building stands short of a set-back the person asked for when its outside face is more than this nearer the boundary than their figure; less rounds to the figure (`plan/setback-short`, BRF-3) |
| `pastBoundary` | tolerance | 0.005 m | The building stands over an edge of the plot's boundary when its outside face reaches more than this past it (`plan/over-boundary`, BRF-3) |
| `wallAboveStorey` | tolerance | 0.001 m | How far a wall may rise past the height its floor states; past it, `wall/above-storey` names both heights |
| `sameSpaceAlong` | tolerance | 0.05 m | Two walls of two floors, one rising past the other floor's level, stand in the same space when they lie along each other, their bodies overlapping, for more than this (`wall/same-space`, LVL-26) |
| `sameLevelOverlap` | tolerance | 0.5 ratio | Two floors at one level whose walls' boxes share more than this of the smaller one stand one over the other (`plan/same-level`) |
| `outsideDoorAboveGround` | limit | 2 m | A door to the outside on a floor higher than this above the ground (the level the site states, else the ground floor's) is named and is not a way out |
| `outsideStepMost` | limit | 0.18 m | Grid's own size, not a code figure. One step, the most a deck's steps rise. A door to the outside whose floor stands higher than this above the ground outside it, and no higher than `outsideDoorAboveGround`, with nothing within a stride (`stairStepLength`) in front of it (a deck, a terrace or an outdoor room at its floor, steps, a ramp, a stair), is named (`opening/door-no-steps`); a deck higher than this, walled or guarded on every side with no steps and no door but the building's, is named (`item/deck-no-way-down`) (SHT-95) |
| `edgeDropGuarded` | limit | 0.6 m | Grid's own size, not a code figure. A little over three steps, about the height of a seat, past which a person who walks off an edge falls rather than steps down. An edge of a floor, a gallery, a landing, a loft, a balcony, a terrace or a deck open to a drop of more than this, with no wall, railing or glass along it, is named (`floor/edge-unguarded`) (SHT-95) |
| `openingBelowGround` | tolerance | 0.005 m | A door or window in an outside wall whose foot lies less than this under the site's stated ground level stands at the ground; further down, `opening/below-ground` names it |
| `headroomLow` | limit | 1.5 m | Grid's own size, not a code figure: a room's floor with at least this much height over it, to its ceiling or the roof above it, is reported as one area (LVL-6, [areas.md](areas.md)) |
| `headroomFull` | limit | 2.2 m | Grid's own size, not a code figure: a room's floor with at least this much height over it is reported as a second area |
| `roofWingsMost` | limit | 8 count | The most wings a gable or hip roof over an outline of square corners is laid as, one per largest rectangle it holds; an outline holding more keeps one roof over its whole rectangle |
| `passableWidth` | limit | 0.4 m | Grid's own size, not a code figure: a door or doorless opening narrower than this is named (`opening/too-small-to-pass`) and is not a way through; outside floor closed in by walls and narrower than this is a gap, not a courtyard (`opening/into-closed-court`) |
| `passableHeight` | limit | 1.2 m | Grid's own size, not a code figure: one lower than this is named and is not a way through |
| `passableSill` | limit | 0.3 m | Grid's own size, not a code figure: one whose sill stands higher than this above its floor is named and is not a way through |
| `passableRise` | limit | 0.3 m | Grid's own size, not a code figure: one between two rooms whose floors stand further apart than this is named with both levels (`opening/between-levels`) and is not a way through without a stair (LVL-17) |
| `itemIntoWall` | tolerance | 0.005 m | How far a fixture may reach into a solid wall's body and still stand against its face; past it, `item/into-wall` names the wall |
| `itemOverlap` | tolerance | 0.005 m | How far one item may reach into another, or into the clear floor another keeps in front of it; past it, `item/overlap` or `item/clearance-blocked` names both. The same for a fixture in an activity zone and two zones that overlap (`grid_measure what=activity`, ARE-73) |
| `itemLeavesRoom` | tolerance | 0.005 m² | How much of an item's floor may lie outside its room, where no wall stands; past it, `item/leaves-room` names the room and the floor outside |
| `itemRaised` | tolerance | 1 m | How high an item's underside may be above the floor and still stand on it; from it up, the item hangs above the plan's cut, is drawn dashed, takes no floor and stands in no clear floor another keeps |
| `itemAboveRoom` | tolerance | 0.001 m | How far a fixture may rise past the height of its room; past it, `item/too-tall` names both heights |
| `setOutBacksOnto` | tolerance | 0.05 m | How far a fixture's back may stand off the wall face behind it and still back onto that wall in its set-out (`grid_schedule of=setout`, CNT-67); further off, it stands free and the gap is given |
| `stoolSize` | limit | 0.4 m | How wide each stool a counter states is drawn, in front of it and spread along its length; the stools are drawn and counted as seats, and take no floor (CNT-62) |
| `seatRowSpacing` | limit | 0.9 m | Grid's own size, not a code figure: how far apart `grid_lay_seats` lays seat rows, back to back, when the call gives no spacing (CNT-65) |
| `seatAisle` | limit | 1.2 m | Grid's own size, not a code figure: how wide each aisle `grid_lay_seats` cuts across the rows is, and the floor it keeps clear between the seats and the walls, when the call gives none (CNT-65) |
| `seatFrontClear` | limit | 2 m | Grid's own size, not a code figure: how far the first row's front stands from the edge the rows follow, when the call gives no distance (CNT-65) |
| `seatAtTable` | tolerance | 0.5 m | How far from a table, a desk or a counter a chair or a stool may stand and still be at it, one seating set with it: the seat stands in no clear floor of its own set, and the set keeps its clear floor past its seats (CNT-71) |
| `pergolaPost` | limit | 0.15 m | How wide each of a pergola's square posts is drawn, and how deep its beams and slats are; its beams are as wide as its posts and its slats a third of that (CNT-72) |
| `pergolaSpan` | limit | 3 m | The farthest apart a pergola's posts are drawn along its length, a post at each corner and as many more between as keep each span within this (CNT-72) |
| `pergolaSlats` | limit | 0.3 m | How far apart, middle to middle, a pergola's slats are drawn across it, spread evenly about its middle (CNT-72) |
| `flowAtDoor` | tolerance | 0.05 m | How close a named flow's line must come to a door's or a doorless opening's width on its wall's axis to pass through it; the doors flows of different kinds share are named (`plan/flows-share-door`, CMD-99) |
| `hollowLiningDrawn` | limit | 0.2 m | How thick the lining of a pool, a tank or a pit set into a floor is drawn in 3D, in section and in the exports, outside its outline; a drawing size only (CNT-69) |
| `deckJoists` | limit | 0.4 m | How far apart, middle to middle, a deck's joists are drawn and counted when it states none, running from its back to its front (CNT-77) |
| `deckPosts` | limit | 1.8 m | The farthest apart a deck's posts are drawn and counted when it states none, along each row and between the rows (CNT-77) |
| `deckBoard` | limit | 0.145 m | How wide each of a deck's boards is drawn and counted, laid along its width from its back to its front (CNT-77) |
| `deckPost` | limit | 0.1 m | How wide each of a deck's square posts is drawn, or a quarter of its shorter side when that is less (CNT-77) |
| `deckFrame` | limit | 0.2 m | How deep a deck's boards and joists are drawn together under its top, or half its height when that is less (CNT-77) |
| `deckRiser` | limit | 0.18 m | The most each of a deck's steps is drawn to rise, as many equal risers as keep each within this (CNT-77) |
| `deckGoing` | limit | 0.28 m | How deep each tread of a deck's steps is drawn (CNT-77) |
| `deckStepWidth` | limit | 1 m | How wide a deck's steps are drawn when it states none, or the side's length when that is less (CNT-77) |
| `deckAgainstWall` | tolerance | 0.05 m | How near a wall's outside face a deck's edge may lie and still stand against the building, not an open edge (CNT-77) |
| `useOpenLeaf` | limit | 0.05 m | Grid's own size, not a code figure: what an open door leaf and its stop take of a doorway; the clear width a door leaves is its hole less this (CNT-13) |
| `useApproachDepth` | limit | 0.3 m | Grid's own size, not a code figure: a fixture within this of a doorway's or a window's hole, across its width, stands in front of it (`item/blocks-doorway`, `item/blocks-window`) |
| `doorApproachReach` | limit | 1.5 m | Grid's own size, not a code figure: how far from a door's face, and along its wall past its latch edge, `grid_measure what=access` looks for clear floor; floor clear this far is said to be at least this (CMD-117) |
| `windowGlassKept` | limit | 1.2 m | Grid's own size, not a code figure: how much of a window's height must stay clear above a fixture in front of it; a fixture higher than the sill leaving less than this blocks it (`item/blocks-window`, CNT-29) |
| `useDoorwayClear` | limit | 0.8 m | Grid's own size, not a code figure: Grid's own indicator for the clear width a doorway leaves, when the person gives none |
| `usePassageWidth` | limit | 0.9 m | Grid's own size, not a code figure: Grid's own indicator for the way through a room, clear of its fixtures, when the person gives no body or trolley width |
| `useTurningCircle` | limit | 1.5 m | Grid's own size, not a code figure: Grid's own indicator for the turning circle tried in a room's free floor, when the person gives none |
| `useClearSpace` | limit | 0.6 m | Grid's own size, not a code figure: Grid's own indicator for the clear floor in front of and beside a fixture, when the person gives none |
| `clinicalBedSideClear` | limit | 1.2 m | Grid's own size, not a code figure: the clear floor Grid's clinical bed entries keep at each side, as wide as the bed is long; the person's own figure, on the bed or in the brief, wins (CNT-66) |
| `clinicalBedFootClear` | limit | 1.2 m | Grid's own size, not a code figure: the clear floor Grid's clinical bed entries keep at the foot, as wide as the bed; the person's own figure wins (CNT-66) |
| `clinicalCotSideClear` | limit | 0.6 m | Grid's own size, not a code figure: the clear floor Grid's clinical cot entry keeps at each side; the person's own figure wins (CNT-66) |
| `clinicalCotFootClear` | limit | 0.6 m | Grid's own size, not a code figure: the clear floor Grid's clinical cot entry keeps at its foot; the person's own figure wins (CNT-66) |
| `pendantZoneClear` | limit | 0.6 m | Grid's own size, not a code figure: the clear floor Grid's pendant zone entry keeps at each side and in front, under the pendant; the person's own figure wins (CNT-66) |
| `capacityPrayerWidth` | limit | 0.6 m | Grid's own size, not a code figure: how wide one place to pray is, side by side in a row, when `grid_measure what=capacity` counts by Grid's prayer module (ARE-105) |
| `capacityPrayerDepth` | limit | 1.2 m | Grid's own size, not a code figure: how deep one place to pray is, row behind row, in Grid's prayer module |
| `capacitySeatWidth` | limit | 0.5 m | Grid's own size, not a code figure: how wide one seat in a row, or one place on a pew, is in Grid's seat module |
| `capacitySeatDepth` | limit | 0.9 m | Grid's own size, not a code figure: how far one row of seats or pews stands behind the one in front in Grid's seat module |
| `capacityDeskWidth` | limit | 1.6 m | Grid's own size, not a code figure: how wide one desk is, side by side in a row, in Grid's desk module |
| `capacityDeskDepth` | limit | 1.8 m | Grid's own size, not a code figure: how deep one desk and the floor its chair takes are, row behind row, in Grid's desk module |
| `useRaster` | tolerance | 0.02 m | The step of the grid the way through a room is measured on: the widest body is found to within about this |
| `useRasterCells` | limit | 250000 count | The most points one room's way through is measured on; a bigger room is measured on a coarser grid, and the answer says the step |
| `farthestPointStep` | tolerance | 0.25 m | The step along each side of a room's outline, between its corners, at which the walk to the nearest way is measured when the room's farthest point is sought: the farthest point is found to within about this much |
| `walkProbe` | tolerance | 0.01 m | How far to each side of a walked line Grid looks for what is in the way: a line with a fixture, a column or a wall within this on both sides runs through it, or along the seam where two meet, and is not walked (ARE-99) |
| `walkSampleStep` | tolerance | 0.5 m | The step along a walked line at which Grid checks that it keeps to the floor, besides checking that it crosses no side of a room or of anything in the way (ARE-99) |
| `sightlineOverlap` | tolerance | 0.01 m | The narrowest width of another opening a sightline must reach, seen square to it, for it to be said to be reached or in line (ARE-106) |
| `corridorRasterAcross` | limit | 24 count | The steps of the grid across a corridor's widest circle when its narrowest point is found, never finer than `useRaster`; the width there is taken from the walls themselves (ARE-25) |
| `corridorEndTurn` | tolerance | 0.5236 radian | A side of a corridor is one of its ends when the outline turns into the corridor by at least this (30 degrees) at both its corners; a jog and the pieces of a curve never are |
| `sameFloorLevel` | tolerance | 0.005 m | Rooms side by side whose floors stand closer than this in height share a level, and no step is drawn between them; so do floors that state their elevations, and neither is set against the other as a floor below it (LVL-11) |
| `datumLevel` | tolerance | 0.005 m | A floor whose finished floor stands closer than this to a named datum of the site is at it, and is not said to be below the person's flood level (ARE-91) |
| `sameFootprintShare` | tolerance | 0.25 ratio | Two floors of one building whose outlines share more than this share of the smaller one stand over the same footprint: a floor's floor to floor runs to the nearest such floor over it, never to a half level beside it (ARE-76) |
| `repeatSame` | tolerance | 0.01 m | Two rooms of the same use, finishes and kinds of opening are one type when each of their sides, ordered by length, and each of their openings' sizes differs by no more than this, and their areas by no more than this times half the room's perimeter (CMD-76) |
| `floorOffsetLargest` | limit | 1.5 m | A room set further than this above or below its storey is asked about (`room/offset-question`) |
| `stairRoomOverlap` | tolerance | 0.5 ratio | Rooms used as a stair (or a lift) on neighbouring floors that share at least this of the smaller one are one stair (or shaft); less, and they are named as out of line |
| `homeOverShare` | tolerance | 0.5 ratio | When homes are counted, rooms on two floors of one building that share at least this of the smaller one stand one over the other: a room in no flat over one flat is counted with it, and a home with another over or under it is a flat |
| `stackShift` | tolerance | 0.05 m | A floor whose outline reaches past the floor below it, or sits back from it, by more than this and half the thickest wall that stretch runs along does not line up with it (`floor/out-of-line`, or `floor/set-back` for a floor wholly inside the one below), nor does a stair room or a lift shaft moved by more than this from the one below (`room/stair-shifted`, `room/lift-shifted`), unless the plan marks it as meant (LVL-5). A lower floor lies under a floor only where their outlines share more than this and the whole of the thickest wall along that share, so the two halves of a split level, which overlap by the wall between them, are neither under the other (LVL-11). So for the floors a stair room, a shaft or a wall through floors is set over (LVL-42): the boxes round two floors' own walls lie one over the other only where they overlap, each way, by more than this and the thickest wall of either |
| `stairStepLength` | limit | 0.63 m | A stair that states no number of risers gets the number that brings twice the riser plus the going nearest this |
| `stairSnap` | tolerance | 0.05 m | A flight or landing drawn in a section within this of a wall or a slab it faces is drawn touching it, so the cut is one outline with no sliver of white between them (VEW-57) |
| `stairWaist` | limit | 0.15 m | How thick a flight of stairs is drawn in a section, under the roots of its steps and square to its slope, and a landing, at least one riser: the plan states no waist (VEW-11) |
| `ladderRung` | limit | 0.05 m | How thick a ladder's stiles and rungs are drawn in a section and built in 3D: each rung a bar at its height, never a solid step (LVL-35) |
| `escalatorTruss` | limit | 1 m | How deep an escalator's truss is drawn in a section and built in 3D under its steps, square to its slope (LVL-35) |
| `stairStrideOff` | limit | 0.12 m | Grid's own size, not a code figure: a stair that states its risers is questioned (`stair/steps-off-stride`, LVL-48) when twice its riser plus its going is further than this from `stairStepLength` |
| `stairHeadroomLeast` | limit | 2 m | Grid's own size, not a code figure: a flight with less clear height than this over a nosing, up to the slab or the stair above, is questioned (`stair/headroom-short`, LVL-49) |
| `inclinedLiftTrack` | limit | 0.3 m | How deep an inclined lift's track is drawn in a section and built in 3D under the line it runs on, square to its slope (LVL-54) |
| `stairGoingLeast` | limit | 0.15 m | Grid's own size, not a code figure: a stair whose treads are shallower on its walking line is questioned (`stair/going-short`, LVL-35) |
| `planCutHeight` | limit | 1.2 m | How high above a floor its plan is cut: a stair rising from the floor is drawn solid up to this height, with a break line there, and dashed above (SHT-11) |
| `guardHeight` | limit | 1 m | Grid's own drawing size, not a code figure: how high a guard the plan does not state is drawn along an open edge over a drop, in sections and facades, listed as taken (SHT-60) |
| `guardThickness` | limit | 0.05 m | How thick a guard the plan does not state is drawn where a section cuts it (SHT-60) |
| `plinthLeast` | tolerance | 0.005 m | A floor on the ground whose slab stands higher than this above the site's stated ground is carried down to the ground on a plinth in its sections and facades (VEW-16); lower, it stands at the ground |
| `buriedSlabAboveGround` | tolerance | 0.3 m | A flat roof over a floor whose floor stands below the ground, with its top no higher than this above the ground, is a buried slab with the soil over it in the take-off, not a roof (ARE-77) |
| `sectionEarthBelow` | limit | 1 m | How far below the lowest thing a section cuts under the ground, or below the ground where it cuts nothing there, the earth is drawn (VEW-65) |
| `buildUpCavityWall` | limit | 0.25 m | An outside wall at least this thick is drawn in section as a cavity wall (outer leaf, cavity, insulation, inner leaf); a thinner one with its insulation outside (SHT-62) |
| `footingDepth` | limit | 0.8 m | How far below the ground beside it a strip footing under a wall on the ground is drawn in section (SHT-62) |
| `footingThickness` | limit | 0.3 m | How thick the pad of a strip footing is drawn in section (SHT-62) |
| `footingProjection` | limit | 0.15 m | How far a strip footing's pad is drawn past each face of the wall it carries, in section (SHT-62) |
| `groundBeamDepth` | limit | 0.45 m | How deep under the slab's underside a ground beam under an inside wall on the ground is drawn in section (SHT-62) |
| `groundBeamProjection` | limit | 0.1 m | How far a ground beam is drawn past each face of the inside wall over it, in section (SHT-62) |
| `roofFall` | limit | 0.0125 ratio | The fall a flat roof is drawn with in section, rise over run (1 in 80), its tapered insulation falling to the edges of the cut (SHT-62) |
| `buildUpAgree` | tolerance | 0.001 m | A wall's or a slab's own thickness within this of its build-up's total agrees with it (SHT-65); further apart, the check says so |
| `ceilingVoidLeast` | tolerance | 0.1 m | A room whose stated height is at least this much less than its storey's is drawn in section with its ceiling at that height and the void over it (SHT-62); a smaller gap is the room reaching the slab |
| `elevationMarkOffset` | limit | 1.2 m | How far outside the drawing and its dimensions an elevation mark stands on a plan (LVL-9) |
| `aboveSameEdge` | tolerance | 0.02 m | A stretch of the outline of the floor above this close to the outline of the floor drawn, along it, is the same wall face, and is not drawn dashed (SHT-11) |
| `roofPlanSameLine` | tolerance | 0.001 m | Two edges of a roof's pieces this close on plan are one line of the roof plan, where two of its planes meet, drawn once (VEW-118). It only draws the line |
| `wideSingleLeaf` | limit | 1.5 m | A door at least this wide that states no kind is taken as one swinging leaf and asked about (`opening/wide-single-leaf`, CNT-14) |
| `pierNarrowest` | limit | 0.3 m | Grid's own size, not a code figure: a pier of wall between two openings on one wall narrower than this is noted (`opening/narrow-pier`, CMD-109); touching openings leave none |
| `headClearance` | limit | 0.15 m | Grid's own size, not a code figure: an opening whose head stands closer than this under the top of its wall, with a floor above, is noted (`opening/head-near-floor-above`, CMD-109); and one closer than this under the roof's underside at either face of its wall (`opening/head-at-roof`, SHT-96) |
| `walkHeadroom` | limit | 2 m | Grid's own size, not a code figure. The same 2.00 m as `stairHeadroomLeast`, a tall person's height and a little over. The roof's edge or soffit over the walk in front of a door to the outside (its width and `stepPastFace` each side, out to the roof's edge) lower than this over the door's threshold, or lower than its head, whichever is higher, is named (`opening/eave-low`, SHT-96) |
| `eaveWalkStep` | tolerance | 0.02 m | How finely the walk out of a door, and the roof over a window, is read for the roof's edge (`opening/eave-low`, `opening/eave-over-window`): one point this far from the next, the edge found by halving (SHT-96) |
| `foldingPanel` | limit | 0.6 m | The widest panel a folding door is drawn and checked with: it folds in as many panels as this needs, two at least, and sweeps a strip one panel deep (CNT-14) |
| `frameFace` | limit | 0.05 m | How wide a door's or window's frame, and the frame round each part of a window that opens, is drawn in 3D (CNT-14), and each side's frame on a plan drawn in detail (SHT-10) |
| `frameDepth` | limit | 0.07 m | How deep a window's frame is drawn in 3D and on a plan drawn in detail, in the middle of its wall; a door's frame lines the wall's whole depth (CNT-14, SHT-10); a door or window set in its wall has one this deep where it is set (VEW-119) |
| `leafThickness` | limit | 0.04 m | How thick a door leaf or panel is drawn in 3D, hung from the face of the wall it opens toward (CNT-14) |
| `glassThickness` | limit | 0.02 m | How thick a window's glass and a glass wall's panes are drawn in 3D, in the middle of their frames (CNT-14, MOD-3), and how far apart its two panes are on a plan drawn in detail (SHT-10) |
| `floorLift` | limit | 0.005 m | How far a room's floor is raised above the slab it stands on in an OBJ or GLB, so the two never share a plane and flicker in a viewer (VEW-73) |
| `walkableLift` | limit | 0.01 m | How far the walkable floor a GLB is asked for is raised above the room floor under it, so the two never share a plane and flicker in a viewer (ARE-117) |
| `seatBlockGap` | limit | 0.6 m | Grid's own size, not a code figure: how near two seats at one level stand, footprint to footprint, to be one block of seats in an OBJ written for acoustic and render tools; an aisle wider than this parts two blocks (VEW-125) |
| `wallPieceShortest` | limit | 0.05 m | The shortest piece a GLB writes a wall split at the rooms beside it as; a shorter stretch joins the piece before it (VEW-82) |
| `doorOpenAngle` | limit | 90 degree | How far a GLB written with its doors open turns each swinging leaf on its hinge (VEW-82) |
| `cameraNear` | limit | 0.05 m | How near a GLB's camera, made from a saved view, starts to see: its near plane (VEW-82) |
| `liningOnFace` | tolerance | 0.02 m | How far a side of a room's inside outline may be from a wall's face and still be drawn as that face, tinted by the room's wall finish in 3D (VEW-78) |
| `liningOffset` | limit | 0.002 m | How far into the room a wall finish is drawn off its wall's face in 3D, and a ceiling under the slab above, so each shows over what it covers; a band twice as far (VEW-78) |
| `interiorElevationReach` | limit | 0.3 m | How far from a wall's face inside a room a fixture or piece of furniture may stand and still be drawn on that wall's interior elevation; an island further out is left off (VEW-113) |
| `sillProjection` | limit | 0.03 m | How far a window's sill stands out from each face of its wall, and past each side of its hole, on a plan drawn in detail (SHT-10) |
| `facadeFacing` | tolerance | 0.0175 sine | A face of the building is drawn on a facade when it turns at least this much (about one degree) toward the side the facade is seen from (LVL-8) |
| `facadeOnFace` | tolerance | 0.01 m | A wall whose outside face lies within this of a stretch of the floor's outline is the wall that stretch of a facade shows, with its height and openings (LVL-8) |
| `facadeRoofProjection` | limit | 0.3 m | How far a pitched roof is drawn past its outside walls in elevation (VEW-71) when the roof states no overhang (LVL-29) |
| `curtainMullion` | limit | 1.5 m | How far apart the upright members (mullions) of a glazed wall are drawn in elevation (SHT-30) when its wall type states no `mullionSpacing` |
| `curtainTransom` | limit | 1.5 m | How far apart the cross members (transoms) of a glazed wall are drawn in elevation, from the floor up (SHT-30), when its wall type states no `transomSpacing` |
| `roofOverhangLargest` | limit | 3 m | The largest overhang a roof line takes on a side, past the walls (LVL-29) |
| `roofPartDepthLargest` | limit | 6 m | The deepest canopy or brise-soleil a roof line takes, out from its side (LVL-29) |
| `briseSoleilBladeSpacing` | limit | 0.3 m | How far apart a brise-soleil that states no number of blades has its blades (LVL-29) |
| `briseSoleilBladeWidth` | limit | 0.08 m | How wide each blade of a brise-soleil is drawn, across its depth (LVL-29) |
| `vaultPiecesRound` | limit | 48 count | How many straight pieces a dome, its drum and a round tower are drawn with round a whole circle (LVL-47) |
| `vaultPiecesUp` | limit | 16 count | How many straight pieces the curve of a dome or a barrel vault is drawn with from its springing to its crown (LVL-47) |
| `towerWallThickness` | limit | 0.3 m | How thick the walls of a tower rising past the roof are drawn (LVL-47) |
| `louvreBladeSpacing` | limit | 0.15 m | How far apart a louvre on a facade that states no number of blades has its blades, up its height (SHT-63) |
| `louvreBladeThickness` | limit | 0.04 m | How thick each blade of a louvre on a facade is drawn (SHT-63) |
| `facadeSameDepth` | tolerance | 0.05 m | Faces of a facade within this of each other, front to back, are one plane, drawn with one line weight; a face set back further is drawn lighter (LVL-8) |
| `facadeToneDepth` | limit | 6 m | How far behind the front of a facade a face stands before it is drawn at its full tone (SHT-50): its lines greyed toward the paper and its wash at its darkest; a face nearer is toned in proportion |
| `facadeSillDepth` | limit | 0.05 m | How deep a window's sill is drawn on a facade, under its hole and running past each side as far as a sill stands out on a plan drawn in detail (VEW-63) |
| `facadeHeadDepth` | limit | 0.15 m | How deep a window's head is drawn on a facade, over its hole and as wide as it, no higher than its wall (VEW-63) |
| `roofGlazingHead` | limit | 0.05 m | The strip of wall kept between a window whose top follows the roof and the roof's underside over it: its head stands this far under its wall's top (WRT-109) |
| `roofGlazingStep` | limit | 0.1 m | The widest piece a window whose top follows the roof is raised in, in 3D: its frame and glass are cut into pieces no wider than this, each as high as its head over it (WRT-109) |
| `facadeHandrailDepth` | limit | 0.05 m | How deep a balustrade's handrail is drawn on a facade, along its top, and how wide its posts are (SHT-37); in 3D, how deep and high a rail's top rail is and how deep a glass balustrade's shoe and handrail are (MOD-3) |
| `facadeBalustradeBase` | limit | 0.1 m | How deep the base a balustrade's glass stands in is drawn on a facade, along its foot (SHT-37); in 3D, how high the shoe is (MOD-3) |
| `facadeBalustradePanel` | limit | 1.5 m | The widest panel of a balustrade drawn on a facade or in 3D; a longer one is drawn as panels of one width, with a post between each two on a facade (SHT-37, MOD-3) |
| `columnRoundPieces` | limit | 32 count | How many straight sides a round column is drawn and exported with, and cut to its room with; its own area, and what it takes off a room it stands wholly in, is the true circle's (CNT-16) |
| `gridLinesMost` | limit | 100 count | The most lines one set of a structural grid may have; a set with more is refused (CNT-16) |
| `moduleOffLine` | tolerance | 0.005 m | How far a room's side, at the planning module's basis, may stand from the module grid's nearest line and still be on it (WRT-111) |
| `moduleCellsMost` | limit | 20000 count | The most modules of a planning module grid counted one by one on one floor (WRT-111) |
| `repeatCurveSteps` | limit | 16 count | How many straight pieces a curve a unit is repeated along is traced in between each two of its points; each unit is placed and turned by the piece its middle stands on (WRT-112) |
| `languageNamesLeast` | limit | 2 count | The fewest room names that are one language's word for a use, and none another's, before writing rooms text records that language as the plan's own (MSG-34) |
| `gridOverrun` | limit | 1.5 m | How far a structural grid's lines are drawn past the outermost line across them, where their names are written and their spacing is dimensioned (CNT-16) |
| `gridArcStep` | limit | 5 degree | The widest turn one straight piece of a radial grid's ring is drawn and exported with; a ring that is not whole stops this much short of closing at most (WRT-83) |
| `beamWidth` | limit | 0.3 m | How wide a downstand beam on a structural grid's lines is drawn and taken to be, across its line, when it states no width. It decides which rooms it passes over; its depth is always the plan's own (SHT-42) |
| `bayOverlap` | tolerance | 0.01 m² | Two parking bays of one floor that share more floor than this overlap: each is still counted, and the warning says the floor holds fewer bays than it counts (CNT-19) |
| `bayClash` | tolerance | 0.02 m | How far a parking bay may reach into the solid of a wall or into a column and still be drawn against it. Past it, the bay is named with the wall (`plan/bay-in-wall`) or the column (`plan/bay-on-column`) (ARE-118) |
| `bayDoorwayDepth` | limit | 1 m | Grid's own size, not a code figure. How far in front of a door or a doorless opening a parking bay counts as standing in it: one within this of the hole, across part of its width, is named (`plan/bay-blocks-doorway`), as a parked car there shuts it (ARE-118) |
| `rampSlopeDiffers` | tolerance | 0.5 % | A ramp's stated slope further than this, in percentage points, from the slope its two levels and its run give is worth a look; both are kept and returned (CNT-19) |
| `rampArcStep` | tolerance | 30 degree | The most a ramp's middle line may turn between two of its points and still be read as one arc: four points or more on one circle, at equal steps of no more than this, all the same way round, are a curved ramp, measured along the arc and drawn as arcs; a line that turns more at a point is straight stretches (WRT-114) |
| `rampClash` | tolerance | 0.02 m | How far a ramp may reach into a column or the solid of a wall, or past the side of an opening it passes through, and still be drawn against it. Past it, the ramp is named with the column (`plan/ramp-on-column`), the wall (`plan/ramp-through-wall`) or the opening (`plan/ramp-wider-than-opening`); an end further than this from the wall it meets is short of it or past it (CMD-125) |
| `rampEndReach` | limit | 1 m | How far past and back from each end of a ramp's middle line Grid looks for the wall the end meets: an end with a wall within this meets that wall, and one with none must land on a room of its floor or on the ground (CMD-125) |
| `rampEndOffCentre` | tolerance | 0.15 m | How far from the middle of a door or a doorless opening a ramp's middle line may cross its wall; further, the ramp is off the middle of the opening (`plan/ramp-end-off-centre`) (CMD-125) |
| `rampHeadroom` | limit | 2.2 m | Grid's own size, not a code figure. The clear height kept between a ramp and the floors round it: a bay under a ramp with less than this between the ramp's underside and its deck (`plan/ramp-headroom`), and a bay, a wall or a column of the upper floor with less than this between it and the ramp below, are named (CMD-125) |
| `rampVerySteep` | limit | 40 % | Grid's own sanity bound, taken from no document. A ramp whose middle line, or whose inner edge where it turns, climbs more than this per 100 m along it is worth a look even when the plan states no slope; it is kept (CMD-120) |
| `moduleOverlap` | tolerance | 0.01 m² | Two modules of one floor that share more floor than this overlap: two boxes cannot stand in one place, so the warning says one of them is misplaced; each is still counted (LVL-33) |
| `moduleJointShort` | tolerance | 0.001 m | Two modules of one floor whose clear gap is narrower than the joint their types state by more than this stand too close: the warning gives the gap and the joint (LVL-33) |
| `rampGradeChange` | tolerance | 8 % | A ramp whose slope changes by more than this, in percentage points, at one place (the level floor at either end included) is worth a look: a gentler stretch between eases it. Grid's own figure for the drawing (LVL-45) |
| `rampProfileRiseDiffers` | tolerance | 0.02 m | A ramp's stated profile whose stretches climb further than this from the rise between the two floors it joins is worth a look; the profile is kept as stated (LVL-45) |
| `rampProfileLengthDiffers` | tolerance | 0.05 m | A ramp's stated profile whose stretches take a length along it further than this from its run on plan is worth a look: the answer gives the length the profile needs (LVL-45) |
| `sunLowest` | tolerance | 0.5 degree | The sun lower than this above the horizon casts no shadow Grid works out: everything is taken as in shade (CNT-58) |
| `sunStepMinutes` | limit | 30 minute | The time between the moments the sun is worked out at over a range of hours, when the call gives none (CNT-58) |
| `sunStepDays` | limit | 7 day | The days between the dates the sun is worked out on over a range of dates, when the call gives none; the last date is always one (CNT-58) |
| `sunMomentsMost` | limit | 2000 count | The most moments one call works the sun and its shadows out at; more is refused with the step that fits (CNT-58) |
| `sunFaceFoot` | tolerance | 0.05 m | How far in front of a building face its foot is taken, to say how much of it lies in the shadow of something else (CNT-58) |
| `sunFaceShortest` | tolerance | 0.5 m | A straight stretch of a building's outline shorter than this is no face of its own when the sun on the faces is said (CNT-58) |
| `fenceCasts` | tolerance | 0.05 m | The thickness a site fence with a height is taken as when it casts a shadow (CNT-58) |
| `treeCrownBase` | tolerance | 0.4 ratio | Where a tree's crown starts, as a share of its height, when it casts a shadow: a disc of its canopy from there to its top (CNT-58) |
| `canopySides` | limit | 24 count | The straight sides a tree's round canopy is traced with when it casts a shadow (CNT-58) |
| `siteLift` | limit | 0.02 m | How far paving, a path and a neighbour with no height are raised above the ground in the 3D views and the GLB, so the two never flicker (CNT-60) |
| `fenceDrawnHeight` | limit | 1.2 m | How high a fence or a gate that states no height is drawn in 3D (CNT-60) |
| `fenceDrawnThickness` | limit | 0.05 m | How thick a fence or a gate is drawn in 3D (CNT-60) |
| `treeDrawnHeight` | limit | 6 m | How high a tree that states no height is drawn in 3D (CNT-60) |
| `treeDrawnCanopy` | limit | 4 m | How wide a tree's crown is drawn in 3D when it states no canopy (CNT-60) |
| `treeDrawnTrunk` | limit | 0.3 m | How wide a tree's trunk is drawn in 3D and the GLB (CNT-60) |
| `poolDrawnDepth` | limit | 1.5 m | How deep a pool is drawn below the ground in 3D (CNT-60) |
| `poolWaterBelowEdge` | limit | 0.15 m | How far below the ground a pool's water is drawn in 3D, so it reads as sunk (CNT-60) |
| `waterDrawnDepth` | limit | 1 m | How deep a pond or lake is drawn below its water level in the sections and 3D when the site states no bottom; never measured (VEW-91) |
| `hedgeDrawnHeight` | limit | 1.5 m | How high a hedge that states no height is drawn in 3D (MOD-2) |
| `hedgeDrawnWidth` | limit | 0.6 m | How thick a hedge that states no width is drawn in 3D (MOD-2) |
| `plantingDrawnHeight` | limit | 0.1 m | How high a planting bed's soil is drawn above the ground in 3D (MOD-2) |
| `deckDrawnHeight` | limit | 0.3 m | How high a deck that states no height is drawn above the ground in 3D (MOD-2) |
| `deckBoardGap` | limit | 0.01 m | How wide the gap between a deck's boards is drawn in 3D (MOD-2) |
| `deckBoardThickness` | limit | 0.03 m | How thick each board of a deck is drawn in 3D (MOD-2) |
| `worktopThickness` | limit | 0.04 m | How thick a kitchen run's worktop is drawn in 3D when the run states none (MOD-5) |
| `plinthHeight` | limit | 0.1 m | How high a kitchen run's plinth is drawn in 3D when the run states none (MOD-5) |
| `plinthRecess` | limit | 0.05 m | How far a kitchen run's plinth is drawn standing back from the units' fronts in 3D (MOD-5) |
| `cutoutMargin` | limit | 0.05 m | How much smaller on every side than its unit a sink's or hob's hole in the worktop is drawn in 3D when the unit states none (MOD-5) |
| `corniceHeight` | limit | 0.08 m | How high a kitchen run's cornice is drawn in 3D, hung from the room's ceiling (MOD-5) |
| `corniceDepth` | limit | 0.04 m | How far a kitchen run's cornice is drawn standing out from the wall in 3D (MOD-5) |
| `fittingUnitGap` | limit | 0.003 m | How wide the gap between two kitchen units' fronts is drawn in 3D (MOD-5) |
| `deckJoistWidth` | limit | 0.05 m | How wide each joist under a deck's boards is drawn in 3D (MOD-5) |
| `rooflightKerbHeight` | limit | 0.15 m | How high a rooflight's kerb is drawn standing over the roof's top in 3D (MOD-5) |
| `rooflightKerbThickness` | limit | 0.08 m | How thick a rooflight's kerb is drawn in 3D (MOD-5) |
| `rooflightFrameFace` | limit | 0.06 m | How wide the face of a rooflight's frame is drawn in 3D (MOD-5) |
| `rooflightFrameDepth` | limit | 0.05 m | How deep a rooflight's frame is drawn in 3D (MOD-5) |
| `rooflightGlassThickness` | limit | 0.024 m | How thick a rooflight's glass is drawn in 3D (MOD-5) |
| `rooflightLiningThickness` | limit | 0.015 m | How thick the lining of a rooflight's reveal is drawn in 3D (MOD-5) |
| `roofGlassMitreLimit` | limit | 3 ratio | How many times a frame's face a mitre of roof glazing may reach before it is cut short and capped in 3D (MOD-5) |
| `siteSlatsMost` | limit | 500 count | The most boards, rafters or bay lines one site thing is drawn with in 3D (MOD-2) |
| `stepRisersDrawn` | limit | 3 count | How many risers steps are drawn with in 3D when the site states neither levels nor risers (MOD-2) |
| `pergolaDrawnHeight` | limit | 2.4 m | How high a pergola that states no height is drawn in 3D (MOD-2) |
| `kerbDrawnWidth` | limit | 0.15 m | How wide a kerb is drawn in 3D, and the kerb down each side of a road (MOD-2) |
| `kerbDrawnHeight` | limit | 0.12 m | How high a kerb that states no height is drawn above the ground in 3D, and the kerb down each side of a road (MOD-2) |
| `edgingDrawnWidth` | limit | 0.05 m | How wide edging is drawn in 3D when the site states no width (MOD-2) |
| `edgingDrawnHeight` | limit | 0.05 m | How high edging that states no height is drawn above the ground in 3D (MOD-2) |
| `markingDrawnWidth` | limit | 0.1 m | How wide a painted marking and a road's centre line are drawn in 3D (MOD-2) |
| `markingDashLength` | limit | 3 m | How long each dash of a road's centre line is drawn in 3D (MOD-2) |
| `parkingBayWidth` | limit | 2.5 m | How wide a car park's bay is drawn in 3D when no number of bays is stated (MOD-2) |
| `bikeHoopPitch` | limit | 0.9 m | How far apart a bike store's hoops are drawn in 3D (MOD-2) |
| `bikeHoopSpan` | limit | 0.6 m | How wide each bike store hoop is drawn in 3D (MOD-2) |
| `bikeHoopHeight` | limit | 0.8 m | How high each bike store hoop is drawn in 3D (MOD-2) |
| `bikeRoofHeight` | limit | 2.4 m | How high a bike store that states no height has its roof drawn in 3D (MOD-2) |
| `lightDrawnHeight` | limit | 4 m | How high a site light that states no height is drawn in 3D (MOD-2) |
| `lightLampSize` | limit | 0.3 m | How wide a site light's lamp is drawn in 3D (MOD-2) |
| `signDrawnHeight` | limit | 2.2 m | How high the top of an assembly point's sign is drawn in 3D when it states no height (MOD-2) |
| `signDrawnWidth` | limit | 0.6 m | How wide and high an assembly point's sign is drawn in 3D (MOD-2) |
| `siteDrawnStep` | limit | 2 m | The longest piece a site line is drawn in on a sloping site, each on the ground at its middle (MOD-2) |
| `guardPostSize` | limit | 0.04 m | How wide each square post of a rail on posts is drawn in 3D (MOD-3) |
| `guardPostSpan` | limit | 1.2 m | The farthest apart, middle to middle, the posts of a rail are drawn along it in 3D: a post at each end and as many more between as keep each span within this (MOD-3) |
| `guardUprightSize` | limit | 0.02 m | How wide each upright bar between the posts of a rail is drawn in 3D (MOD-3) |
| `guardUprightGap` | limit | 0.099 m | The widest clear gap drawn between two uprights of a rail, or between an upright and a post, in 3D; Grid's own drawing size, not a code figure (MOD-3) |
| `guardGlassThickness` | limit | 0.012 m | How thick each panel of a glass balustrade is drawn in 3D (MOD-3) |
| `guardGlassGap` | limit | 0.02 m | The gap drawn between two panels of a glass balustrade in 3D (MOD-3) |
| `mullionWidth` | limit | 0.05 m | How wide a mullion and a transom of a glass wall are drawn in 3D, seen from the front, when its wall type states no `mullionWidth` (MOD-3) |
| `mullionDepth` | limit | 0.12 m | How deep a mullion and a transom of a glass wall are drawn in 3D, across the wall about its middle line, when its wall type states no `mullionDepth` (MOD-3) |
| `waterCornerSteps` | limit | 16 count | How many straight pieces a full turn of a water body's rounded corner is drawn and measured with, where its bank or bed is worked out from its shoreline, and how many steps a section draws its bed in (VEW-91) |
| `waterVolumeSteps` | limit | 8 count | How many even steps of level a water body's volume is summed over in each stretch of its sides, by Simpson's rule (VEW-91) |
| `porchPostSize` | limit | 0.2 m | How wide a square post is drawn under a roofed outdoor space's own edges in a presentation still, and the size of the posts grid_add_room stands along a new outdoor room's edges (VEW-93) |
| `porchPostSpacing` | limit | 3 m | The farthest apart the posts along one edge of a roofed outdoor space are drawn in a presentation still, and stood by grid_add_room along a new outdoor room's (VEW-93) |
| `shadowSpread` | limit | 3 degree | How far the light is turned each way for the soft edge of a presentation still's shadow on the ground (VEW-93) |
| `presentationTilt` | limit | 15 degree | How far down a presentation still looks when no tilt is asked, so the sky shows (VEW-93) |
| `frontageTurn` | tolerance | 30 degree | The most two street edges of the plot's boundary that follow one another may turn where they meet and still be one frontage, measured and named once; a sharper turn, a corner plot's two streets, is two frontages (ARE-129) |
| `siteThingUnder` | tolerance | 0.05 m² | How much of the building's footprint one of the site's things must share before it is said to stand under the building, or a tree's canopy to reach over it (WRT-90) |
| `siteThingPast` | tolerance | 0.1 m | How far one of the site's things must reach past the plot's boundary before it is said to (WRT-90) |
| `siteFitStep` | limit | 0.25 m | How far apart the places are that `grid_fit_on_site` tries a pool or an outbuilding at when the call gives no place; on a plot too large for `siteFitPlaces` at this spacing, they are spread further apart (ARE-131) |
| `siteFitPlaces` | limit | 20000 count | The most places `grid_fit_on_site` tries for each turn (ARE-131) |
| `siteFitTurns` | limit | 8 count | The most turns `grid_fit_on_site` tries, each lined up with an edge of the boundary, along it or square to it, the longest edges first (ARE-131) |
| `laneVehicleLength` | limit | 5 m | The length of a vehicle a lane's capacity is counted by when neither the call nor the lane states one; Grid's own round figure for a car, said so (ARE-89) |
| `laneVehicleGap` | limit | 1 m | The gap between queued vehicles when a lane's capacity is counted and the call states none; Grid's own, said so (ARE-89) |
| `walkingSpeed` | limit | 1.2 m/s | The walking speed a walk across the site is timed at when the call states none; Grid's own round figure for an unhurried walk, taken from no document, said so (ARE-132) |
| `aisleRowJoin` | tolerance | 0.1 m | How far apart the ends of two items facing the same way, side by side, may stand and still be one row when `grid_measure what=aisles` measures the aisles between rows (CMD-115) |
| `aisleRowLeast` | limit | 2 m | How long one item standing alone must be to be a row of its own (a run of shelving); two or more items side by side are a row whatever their length (CMD-115) |
| `aisleWidest` | limit | 6 m | The widest gap, where two parallel rows come nearest, still measured as an aisle between them; Grid's own figure for reading the drawing, not a size an aisle should be (CMD-115) |
| `aisleSkew` | tolerance | 0.0175 sine | Two items within about 1 degree face the same way, and two rows run parallel, when the aisles between rows are measured (CMD-115) |
| `largeHallArea` | limit | 500 m² | How large a hall (a room used as assembly) is drawn before the ways out measure lists it of its own; Grid's own round figure, taken from no document, said so (ARE-113) |
| `largeHallSeats` | limit | 100 count | How many seats a hall holds, as the furniture is drawn, before the ways out measure lists it of its own; Grid's own round figure, taken from no document, said so (ARE-113) |
| `sightStep` | limit | 0.5 m | How far apart the points a room, zone or item is looked from are set when what it sees is measured (ARE-121) |
| `sightPointsMost` | limit | 64 count | The most points one place is looked from; a larger place has them set further apart, and the answer says how far (ARE-121) |
| `sightUnseen` | tolerance | 0.001 ratio | A target with no more than this share of it hidden from a point is fully seen from there (ARE-121) |
| `sightPicturePoints` | limit | 12 count | The most of a place's points the floor it sees is worked out from for the picture; the shares use every point (ARE-121) |
| `loopRoundLeast` | tolerance | 1 m | The least mean width (twice its area over its length) of what a ring of rooms goes round for `grid_measure what=loop` to give it as a lap; a narrower ring goes round a wall only (ARE-127) |
| `carryTurnStep` | tolerance | 0.0087 radian | The step of the angle (half a degree) at which `grid_measure what=carry` tries a long body turning through a doorway; the longest body that turns is found to within about this (ARE-127) |
| `setArea` | tolerance | 0.005 m² | How far apart two areas `grid ci` sets side by side may be and still agree: the area a room states and the one it measures, a floor's total and the sum of its rooms, the plan's total and the sum of its floors; half the hundredth areas are written to (QAR-22) |
| `setLength` | tolerance | 0.005 m | How far apart the metres of wall of a kind the take-off gives and those of the plan's walls of that kind may be and still agree in `grid ci`; half the centimetre lengths are written to (QAR-22). Also a dimension chain's parts added up and the overall size it is drawn against, and a plan's overall size and the building's extent (QAR-23) |
| `chainDrawingsWallsMost` | limit | 600 count | The most walls a plan may have for `grid ci` to draw its elevations and sections and add up their dimension chains, about a second's work, done again after every change; a larger plan has its floor plans' chains added up and a warning, `dimension/chains-not-checked` (QAR-23) |
| `sheetTextLeast` | limit | 2 mm | The least height a text on a sheet may print at, on the paper (QAR-24); 2 mm since SHT-88, as a set drawn by hand reads well on A3, while Grid prints its own notes and figures at 2.5 mm |
| `sheetTextTouch` | tolerance | 0.05 mm | How far a line or another text may reach into a text's ink on a sheet and still be read as clear of it, a twentieth of a millimetre on the paper (QAR-24) |
| `sheetSparseShare` | limit | 0.35 ratio | The least share of a drawing sheet's drawing area the box round its drawings may cover before `grid ci` warns, `sheet/sparse` (SHT-88). Sets whose sheets read as empty measured about 0.3 to 0.4 at the median, and a full set drawn by hand about 0.85 |
| `sheetPaperRoom` | limit | 5 mm | The room a drawing must leave all round inside a smaller paper's drawing area for that paper to count as holding it at its scale, `sheet/paper-large` (SHT-88) |
| `glassJoint` | tolerance | 0.001 m | How far a glazed wall and a solid wall may run into each other as drawn, and how far a glazed wall's end cut may stray from square where it meets a solid one, before `grid ci` warns, `wall/glass-joint` (QAR-26) |
| `pagesFigureReach` | limit | 15 mm | How far from a room's label point on a composed page a text written as an area may stand and still be read as that room's area, and from a level a plan part writes for a room a text written as a level, to the text's nearest edge; `pages/area-differs`, `pages/level-differs` (SHT-84) |
| `pagesLevelReach` | limit | 4 mm | How far above or below the line of a level an elevation or a section draws a text written as a level may stand on a composed page, its middle measured square to the line, and still be that level's; `pages/level-differs` (SHT-84) |
| `pagesLevelAlong` | limit | 40 mm | How far past either end of a level's line on a composed page the middle of a text written as a level may stand and still be that level's (SHT-84) |
| `pagesRowSame` | tolerance | 0.5 ratio | How far apart the middles of two texts on a composed page may be, up and down, as a share of the smaller text's size, and still be cells of one row of a table (SHT-84) |
| `pagesCellGapMost` | limit | 60 mm | The widest gap between two texts on one line of a composed page that still reads as two cells of one row (SHT-84) |
| `pagesRowPitchMost` | limit | 3 ratio | How far below one row of a table on a composed page the next may stand, middle to middle, as a share of the rows' text size, and still be a row of the same table (SHT-84) |
| `pagesColumnSame` | tolerance | 1 mm | How far apart the left edges of the first texts of two rows on a composed page may be and still be one column, so the rows are of one table (SHT-84) |
| `pagesMarkReach` | limit | 8 mm | How far from the end of a section's cut on a plan part of a composed page a text of the part that is the section's name may stand, to its nearest edge, and still be that section's mark; grown with the part where the page draws it larger; `pages/mark-missing` (SHT-89) |
| `pagesScaleSame` | tolerance | 0.005 ratio | How far apart two scales on a composed set may be, as a share of the larger N, and still be one: a drawing list's and a page's drawings', or two plans'; `pages/list-differs`, `pages/floors-apart` (SHT-89) |
| `pagesMargin` | limit | 10 mm | The margin taken off every edge of a composed page before its drawing area is measured; `pages/sparse`, `pages/scale-small` (SHT-89) |
| `pagesStripLeast` | limit | 40 mm | The narrowest band down one side of a composed page, or across its foot, holding only text, read as its strip and taken off its drawing area (SHT-89) |
| `pagesStripLine` | limit | 0.5 ratio | How long a line along a composed page's strip must run, as a share of the page's height inside its margins (or its width, for a strip across the foot), to be read as the strip's edge (SHT-89) |
| `pagesSparseShare` | limit | 0.35 ratio | The least share of a composed page's drawing area its drawings' boxes cover, together, before `pages/sparse` warns; the sets studied had medians of 0.29 (the empty ones) and 0.88 (the full one) (SHT-89) |
| `pagesFloorsApart` | tolerance | 1 mm | How far apart on their pages one point of the plan may fall on the plans of two floors placed at one scale, and the plans still register; `pages/floors-apart` (SHT-89) |
| `keyFigureGlassShare` | limit | 0.5 ratio | The share of an outside wall's face its windows must cover, more than this, for the key figures to give its glass area as a wall that is mostly glass; a wall of a glazed type is glass whatever its windows; `grid_figures` (SHT-90) |
| `pagesWordGapMost` | limit | 12 count | How many characters may stand between a figure a composed page writes and the word beside it that says what it is (a door's width as "wide", a sill, a count of bedrooms) for it to be read as that figure; `pages/figure-differs`, `pages/opening-differs` (SHT-90) |
| `pagesCaptionReach` | limit | 25 mm | How far under a part's box on a composed page a text may start and still be that part's caption, so the scale and the title written under a drawing are read as the drawing's own (SHT-83) |
| `groundSplitsMost` | limit | 2000 count | How many points the ground's triangles may add on the middles of the breaklines and pad edges they miss, so each is an edge of a triangle (LVL-30) |
| `retainingWallDrawn` | limit | 0.25 m | How thick a retaining wall on the site that states no width is taken to be, so the ground on each side runs up to its face and steps down across it; drawn only (ARE-90) |
| `routeTableMost` | limit | 2000 count | The most routes one table of routes may walk, every start against every target; more is refused, with how many were asked (ARE-98) |
| `rampDrawnThickness` | limit | 0.2 m | How thick a ramp between two floors is drawn under its sloping top, measured upright, in a section, the 3D view and the GLB and OBJ files: the plan states none; drawn only (VEW-101) |
| `bayLineDrawn` | limit | 0.1 m | How wide the painted lines round a parking bay are drawn inside its footprint in the 3D view and the GLB and OBJ files; drawn only (VEW-101) |
| `largest` | limit | 10000000 m | The largest coordinate or size Grid accepts (10,000 km); past it the part is refused |
| `farFromOrigin` | limit | 500 m | A plan reaching further from the origin gets a warning when it also lies further from it than it is across (ARE-129): from `site.origin` where the plan states one, else from (0, 0) (HND-11) |
| `cameraTilt` | limit | 89 degree | How far a camera may look down at, or up to, what it is pointed at, from level; straight down or up a picture has no up, so a camera turned further is refused (VEW-3) |
| `cameraClosest` | limit | 0.1 m | The least distance from a camera to what it is pointed at (VEW-3) |
| `lensShortest` | limit | 8 mm | The shortest focal length a camera may have, on a 36 × 24 mm sensor: about 132° across (VEW-3) |
| `lensLongest` | limit | 800 mm | The longest focal length a camera may have, on a 36 × 24 mm sensor: under 3° across (VEW-3) |
| `pictureLongestSide` | limit | 4096 count | The most pixels a view picture may have along either side, its scale included (4K); larger is refused (VEW-87) |
| `pictureNarrowest` | limit | 200 count | The fewest pixels across a view picture may be asked at; narrower is refused (VEW-87) |
| `pictureScaleMost` | limit | 4 ratio | The most pixels per picture pixel a view may be drawn at; more is refused (VEW-87) |
| `drawingReadableSide` | limit | 1600 count | The most pixels an elevation or a section takes along its longer side from its own shape when no size is asked; a taller drawing is framed shorter, so its words stay readable (VEW-92) |
| `siteBuildingsListed` | limit | 12 count | The most buildings whose every face and every pair `grid_measure what=site` writes a line each; on a site of more, each building is one line, its nearest face and nearest building, and every face is in the data only (CMD-100) |
| `footprintShare` | limit | 0.1 ratio | On the picture of a site-sized floor, its flats are drawn as one footprint each, with their names and types, when the middle flat in size is no longer than this share of the longer side drawn (VEW-108) |
| `minimapPxPerMetre` | limit | 20 count | The pixels per metre a minimap or a bare map is drawn at when the call names none (VEW-109) |
| `minimapMargin` | limit | 0.5 m | The plan kept round the outside walls of a minimap or a bare map on every side (VEW-109) |
| `drawnPitch` | tolerance | 0.5 degree | How far an edge drawn in a section or an elevation may be off a roof's pitch and still be drawn at it, in the reference set of drawings (SHT-43) |
| `cutWeight` | tolerance | 2 ratio | How many times heavier than the heaviest line seen beyond it a section's cut line is at least, counting the half of it that shows past its fill, in the reference set (SHT-43) |
| `drawnJoin` | tolerance | 0.002 m | How far apart two ends of a drawn chain's dimensions may be and still join, and two chains measuring one height may differ, in the reference set (SHT-43) |
| `scaleBarTrue` | tolerance | 0.01 ratio | How far, as a share of its length, a drawn scale bar may be off the length it says, in the reference set (SHT-43) |
| `wallThinnest` | limit | 0.02 m | A thinner solid wall is questioned; a line with no substance should be virtual |
| `wallThickest` | limit | 3 m (1.5 in a home) | A thicker wall is questioned |
| `wallLowest` | limit | 0.1 m | A lower solid wall is questioned |
| `wallHighest` | limit | 40 m (10 in a home, 80 in a hall) | A higher wall is questioned |
| `wallBalustradeHighest` | limit | 2 m | A solid wall lower than this is a balustrade or rail, a little under a door: it is not counted in the typical wall of its floor |
| `wallHigherThanTypical` | limit | 4 ratio | A wall this many times higher than the typical one on its floor (with three others or more) is questioned |
| `openingNarrowest` | limit | 0.2 m | A narrower opening is questioned; whether a door is a way through is `passableWidth` |
| `openingLowest` | limit | 0.2 m | A lower opening is questioned |
| `storeyLowest` | limit | 2 m | Grid's own size, not a code figure: a floor stating a lower height is questioned, and one under another floor stating none whose tallest wall is lower; a floor under a roof of its own only below `wallLowest` (LVL-18); a lower wall is no storey high, and its own height is not set against its floor's (LVL-24) |
| `stairDoorLowest` | limit | 1.8 m | Grid's own size, not a code figure: a lower door or doorless opening onto a room used as a stair or a lift is questioned (LVL-18) |
| `roomLargest` | limit | 50000 m² (1000 in a home, 500000 in a hall) | A larger room is questioned |
| `homeRoomSmallest` | limit | 4 m² | Grid's own size, not a code figure: a bedroom, living room or dining room of a home with less net floor is asked about after the check, with no place needed (ARE-72) |
| `homeRoomNarrowest` | limit | 1.8 m | Grid's own size, not a code figure: a bedroom, living room or dining room of a home whose widest circle is narrower is asked about (ARE-72) |
| `homeWetRoomSmallest` | limit | 0.8 m² | Grid's own size, not a code figure: a kitchen, bathroom or toilet of a home with less net floor is asked about (ARE-72) |
| `homeWetRoomNarrowest` | limit | 0.6 m | Grid's own size, not a code figure: a kitchen, bathroom or toilet of a home whose widest circle is narrower is asked about (ARE-72) |
| `roomLeastSide` | limit | 0.5 m | Grid's own size, not a code figure: the least a room is inside, across either way, that an edit makes without a warning; a narrower one is made as asked and warned `edit/room-narrow` (WRT-123) |
| `typicalHeightLowest` | limit | 1.8 m | The units question: the typical wall height of a building, from this… |
| `typicalHeightHighest` | limit | 6 m (30 in a hall) | …to this |
| `typicalThicknessLowest` | limit | 0.08 m | The typical wall thickness that agrees with a unit, from this… |
| `typicalThicknessHighest` | limit | 1 m | …to this |
| `typicalDoorLowest` | limit | 0.5 m | The typical door width that agrees with a unit, from this… |
| `typicalDoorHighest` | limit | 2.5 m | …to this |
| `roomsSideAsked` | limit | 200 m (50 in a home, 1000 in a hall) | A room side written rooms first as a bare number, stretched with `*` or drawn as a polygon, longer than this is asked about (`rooms/size-question`); written with its unit it is taken as meant (WRT-22) |
| `roomsSideBare` | limit | 2000 m | A room side written rooms first as a bare number longer than this is refused as most likely millimetres (`rooms/size`); written with its unit it is taken (WRT-22) |
| `openingWidest` | limit | 1000 m | The widest door, window or opening an edit takes; below it the wall decides, and an opening that does not fit is refused with the free stretches (WRT-22) |
| `traceUnscaled` | limit | 0.01 m | A trace image with no scale of its own is drawn at this many metres a pixel, and said to be unscaled (HND-10) |
| `lintelBearing` | limit | 0.15 m | The bearing taken at each end of a lintel over a new opening cut through a wall that stays, when the work is costed (`grid_takeoff` with `for: "change"`); the plan holds no lintels, so the line is marked assumed (ARE-71) |
| `gradeStep` | limit | 0.5 m | How far apart the ground is read along each outside face of a building when a height limit is measured from the average finished ground round it; a face shorter than this is read at its middle (ARE-100) |
| `ceilingSlopeSpread` | tolerance | 0.05 m | The marks a sloping ceiling is stated by stand at least this far apart on the plan, and a third mark at least this far off the line through the other two; closer, they give no slope and are refused (LVL-57) |
| `mapResolution` | limit | 0.05 m | The side of one cell of a robot map (`grid_map`) when the call states no resolution (VEW-103) |
| `mapResolutionFinest` | limit | 0.01 m | The finest resolution a robot map is written at; a finer one is refused (VEW-103) |
| `mapResolutionCoarsest` | limit | 1 m | The coarsest resolution a robot map is written at; a coarser one is refused (VEW-103) |
| `mapMargin` | limit | 0.5 m | The unknown border a robot map keeps round the building when the call states no origin (VEW-103) |
| `mapCellsMost` | limit | 25000000 count | The most cells one floor of a robot map holds; a larger map is refused with the resolution it fits at (VEW-103) |
| `mapOccupiedShare` | limit | 0.65 ratio | The occupied threshold a robot map's YAML states: a cell darker than this share is read as occupied (VEW-103) |
| `mapFreeShare` | limit | 0.196 ratio | The free threshold a robot map's YAML states: a cell lighter than this share is read as free, and the grey of an unknown cell is just darker (VEW-103) |
| `markReach` | limit | 0.3 m | How near a line, an arrow or a note the person draws on the preview must come to a wall, a door, a window, an opening or an item for the mark to be about it (CMD-133) |
| `askStep` | limit | 0.1 m | The step a move the person asks for by dragging a part in the preview is rounded to; a drag that rounds to nothing asks for nothing (CMD-134) |
| `ceilingBoard` | limit | 0.02 m | How thick a ceiling is drawn in a section: a thin board over the room, its underside at the ceiling's height; the plan states no ceiling build-up (SHT-54) |
| `stripReach` | limit | 0.02 m | How far the side of a slab, a roof or a parapet may lie from an outside wall's face and still be the wall's surface: that stretch is drawn in the wall's material, so the wall's colour runs unbroken (MOD-1). |
| `stripNear` | limit | 0.15 m | How far a side may lie from an outside wall's face and still be named as a near miss in the left-out lines: it keeps its own colour, because it is not flush with the wall (MOD-1). |
| `stripLeast` | limit | 0.001 m | The shortest stretch of a slab's, roof's or parapet's side worth drawing as part of a wall: a shorter one is left as it is (MOD-1). |
| `ringReach` | limit | 0.6 m | How far the end of one outside wall may lie from the start of the next and still be one run round the building, so the texture goes on from the first wall to the second (MOD-1). |
| `stripAlign` | limit | 0.999 ratio | How nearly parallel the side of a slab, a roof or a parapet must run to an outside wall to be on its face (MOD-1). |
| `stripMatch` | limit | 0.00001 m | How far a drawn strip's end may lie from the edge of the solid it was cut from and still cover that edge, where the solid's side is left out for the strip (MOD-1). |
| `describeGroupLeast` | limit | 4 count | The fewest parts alike (doors, windows, columns) that a description says as one group, "60 doors 3 m wide", and not one by one (CMD-95) |
| `describeCentreEven` | tolerance | 0.02 m | How far the gaps between the centres of a group of parts may differ and the group still be described as evenly spaced (CMD-95) |
| `noLength` | arithmetic | 1e-9 m | A length, a height or a distance along a line below this is none: rounding noise |
| `sightTurn` | arithmetic | 0.000001 radian | How far either side of a corner a line of sight is turned when the floor seen from a point is swept (ARE-121) |
| `lengthEqual` | arithmetic | 1e-9 m | A length this close to the figure it is checked against is that figure (ARE-7); areas use `areaEqual` |
| `noArea` | arithmetic | 1e-12 m² | An area or a cross product below this is none: rounding noise |
| `onLine` | arithmetic | 1e-9 m² | A cross product below this puts a point on the line through two others |
| `parallel` | arithmetic | 1e-9 sine | Two directions whose sine is below this are parallel |
| `samePoint` | arithmetic | 1e-9 m | Points closer than this are one vertex when floors are cut into triangles |
| `sameAngle` | arithmetic | 1e-9 radian | Angles closer than this are one when floors are cut into triangles |
| `noTurn` | arithmetic | 0.000001 sine | Below this, a wall that moved between two versions was reshaped, not turned |
| `joint` | arithmetic | 0.000001 m | Ends of two walls closer than this are one joint, and two heights this close are one in the 3D build |
| `roomsWritten` | arithmetic | 0.0001 m | Rooms text holds lengths to a tenth of a millimetre, so two that agree to this are the same when a read-back is written again |
| `scanWritten` | arithmetic | 0.000001 m | A plan written from a phone room scan holds its walls to this (HND-12) |
| `lineHalfWidth` | arithmetic | 1e-9 m | Half the width a dividing line is given near the origin when spaces are worked out; it grows with the distance from the origin |
| `relativeNoise` | arithmetic | 1e-9 ratio | What a double can tell apart relative to the size it is measured against |
| `farNoise` | arithmetic | 1e-14 ratio | The share of the plan's reach a dividing line is widened by, so far from the origin it still has a width |
| `noSlope` | arithmetic | 1e-15 ratio | A slope below this is none when a segment is clipped |
| `sliverArea` | arithmetic | 0.00001 m² | A hole in the joined cut of a section smaller than this is a hair, not a room, and is not drawn (VEW-57) |
| `shellGrid` | arithmetic | 0.000001 m | The grid the corners of a slab, a roof and a parapet are rounded to, so each stays square |
| `joinGrids` | arithmetic | 0, 1e-9, 1e-7, 0.000001, 0.00001 m | The grids a join of walls or rooms is tried again on, coarsest last, when the polygon library cannot close a ring |
| `overlapGrids` | arithmetic | 0, 1e-9, 1e-7, 0.000001 m | The same, for cutting two rooms to see how much floor they share |
