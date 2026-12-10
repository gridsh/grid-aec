# Measuring areas

Read this to know what an area figure measures, which gross area comes first where, how the
room and opening schedules are made, and how the quantities for a first estimate are measured
and priced from your own rates.

Grid gives three areas, per floor and per use, from the spaces the walls enclose, and lists
outdoor space apart; a flat's area to the middle of its party walls and the free floor beside the
floor area (ARE-14), and the living area under air and the total under roof (ARE-60), are
measured from the same rooms. Each is
described in Grid's own words by what it measures, and no figure is said to follow a published
standard: a standard's rule would come in only as a figure record, with its document, edition,
clause, place, day read and status, and none is carried yet.

| Measure | What it measures | Not taken off | What the plan cannot say |
|---|---|---|---|
| Net area | Net area is the floor inside each room, measured to the faces of its walls, less any hole in it, any room drawn inside it and the floor the columns standing in it cover, a room marked as a void (open to the floor below, so with no floor) not counting at all; a stair or a lift shaft drawn as a room on floor after floor counts once, on the floor it rises from, and only the part of a stair or lift room that lies over the one below is taken off, so a landing, or a half flight of a split level beside the stair below, counts on the level it serves. | Nothing else inside a room is taken off: fixed units, a column drawn as a short wall rather than as a column, and floor under a low ceiling all count. | The plan cannot say which rooms the reader counts: a store drawn as a room counts unless it is named as outside, and a balcony, a terrace or a garden counts unless it is marked as outdoor space. |
| Gross internal area | Gross internal area is the floor inside the inside face of the walls that face outside, with the inner walls and partitions counted, and less any void, which has no floor. | Inner walls, partitions, stairs and floor no room claims are not taken off. | Which walls face outside is worked out from the rooms beside them, an outdoor space being the outside; floor no room claims, such as a courtyard or a light well not drawn as outdoor space, may be covered or not, so it counts. |
| Gross external area | Gross external area is the floor inside the outside face of the walls, every wall counted, and less any void, which has no floor. | Outer walls, inner walls and floor no room claims are not taken off. | A wall shared with a neighbour, or with common parts the plan does not draw, counts to its middle once the plan marks it separating; any other wall counts in full, a wall standing apart too. |
| Area by headroom | Area by headroom is the floor of each room with at least 1.5 m, and with at least 2.2 m, of height over it, from the room's floor to its ceiling or to the underside of the roof its floor states, whichever is lower. | It is measured on the room's whole floor: nothing standing in the room is taken off, a column neither, and floor under a lowered zone of the ceiling counts by that zone's height. | The plan cannot say how deep the roof is built up or where a low slope is boxed in, so the height is taken to the roof's underside as stated, from its eaves on the outside walls' lines. |
| Outdoor area | Outdoor area is the floor of each room the plan marks as outdoor space, roofed or open, measured to the faces of its walls and edges as a room is. | It is in no net, gross internal or gross external figure, and nor is a wall that bounds outdoor space and no room, such as a fence or a parapet. | The plan cannot say how much of an outdoor space a local rule counts, such as part of a balcony: Grid counts none of it unless the caller states such a rule, with where it comes from. |
| Area to the party walls | Area to the party walls is the floor of a flat's rooms with the walls and partitions between them, measured to the middle of each wall it shares with another flat, the common parts or a neighbour, and to the inside face of the walls that face outside, or to their outside face for the outside-face figure. | Nothing inside the flat is taken off: its inner walls, its partitions, its columns and its stair, on each floor it stands on, are all in it. | The plan cannot say which rooms make a flat but by its flats list, so floor no room claims and outdoor space are in no flat's figure, and a wall to a neighbour counts to its middle only once the plan marks it separating. |
| Free floor | Free floor is a room's net area less the floor its fixtures and furniture stand on: their footprints, joined where they overlap, within the room; a rug, which lies underfoot, and what hangs above the floor take none. | Only the fixtures and furniture placed in the plan are taken off, at the sizes it states: furniture not placed, and the floor kept clear in front of a fixture or round a table, count as free. The floor the furniture stands on is given apart, so the free floor with the furniture left in is the two added. | The plan cannot say what stands in a room beyond what is placed in it: a room with nothing placed is free floor all over, and a zone's fixtures and furniture are its room's too. |
| Living area under air | Living area under air is the floor inside the outside face of the walls round the rooms that are heated or cooled, the walls between two of them counted, and a wall between one of them and a room that is not, or the outside, counted in full; less any void, which has no floor. | Inner walls, partitions, stairs and floor no room claims among the rooms under air are not taken off. | The plan cannot say which rooms are heated or cooled unless a room states it: unstated, a room is under air unless it is used for parking, and outdoor space never is, so a lanai, a covered entry or an unheated store drawn as a room counts until it is marked unconditioned. |
| Total under roof | Total under roof is the gross external area, every enclosed room in it whether heated or not, a garage too, plus the floor of each outdoor space a roof covers, such as a porch, a carport or a lanai, measured to its own edges. | Outer walls, inner walls, rooms not under air and floor no room claims are not taken off. | The plan cannot say how far a roof reaches past the walls, so a covered outdoor space counts by its own floor and an overhang beyond it does not; a room named as outside is in neither figure. |

On every floor the gross external area is the net area, plus the floor under columns and over pools, tanks and pits set into the floor,
the walls and the floor no room claims, to a millionth of a square metre. A room named outside is the outside, as outdoor space is: the walls round it face outside and its floor is in no net, gross internal or gross external figure. Where rooms overlap, or run over
walls or outside them, the answer says how much floor that is, and the sum takes it off. The
gross internal area leaves out the walls that face outside, stretch by stretch, as Grid works
them out from the rooms beside them, with the corners between them; a floor with no such wall
has none. A room Grid could not draw is named and left out of every figure.

The three are held in order (ARE-20): on every floor and in all, the gross external area holds
the gross internal area, and the gross internal area holds the net. Where the drawing puts one
below a figure it must hold, most often a room that runs past the walls, so that its floor is in
the net and in no gross figure, the figure is still given, and `grid_areas` marks it not proven,
with a sentence in its state (`why`) and in the notes that says which figure is short of which, by
how much and why. In the library: each floor's `doubts` and each gross total's `doubt` in
`planAreaFigures(plan)`.

An outdoor space inside the walls, such as a courtyard, a cloister's garth or a light well marked
as outdoor space, is out of both gross figures, whatever bounds it: walls Grid works out as facing
it, or an open side drawn as a virtual wall, such as an arcade. Floor no
room claims still counts in both, since Grid cannot tell whether it is covered: mark an open
courtyard as outdoor space to take it out.

Gross internal area takes off the walls that face outside now, worked out from the rooms beside
each wall (ARE-39). A wall built as an outside wall (stated `exterior`) stays one as a fact of the
wall, but it faces outside only where it has no room on one face: where rooms stand on both faces,
as the old end wall of a building does once it is extended, its floor counts in gross internal area.

Under a sloped roof (LVL-6) a room's floor is also given by headroom band: how much of it has at
least 1.5 m (`headroomLow`) and at least 2.2 m (`headroomFull`) of height over it, Grid's own
figures, not a code figure ([tolerances.md](tolerances.md)). The height is measured from the room's
floor to the lower of its ceiling (its own `height`, else its storey's, with any lowered zone) and
the underside of the roof its floor states ([plan-file.md](plan-file.md#sloped-roofs-and-ceilings)).
`grid_areas` gives the bands for each room on such a floor, with its lowest and highest height,
and adds them up per floor and in all; a floor that states no roof gets none, since its ceilings
are level. In the library: `roomHeadroom(plan, room)`. No band is checked against a figure: the
bands are reported, and nothing says a room is high enough.

A column the plan states (CNT-16, [plan-file.md](plan-file.md#columns-and-a-structural-grid))
comes off the net area of the room it stands in: the smallest room on its floor whose floor holds
its middle, zones aside. What it takes off is the floor it covers inside that room's outline, so a
column built into a wall takes off only the part that stands in the room; a round column's is
its true circle's. Each room in `grid_areas` lists its columns and the floor they cover
(`columns`), each floor says how much its columns take (`columns`), and a note says it in words;
the gross figures still hold that floor. An open office of 90.09 m² with three columns 0.37 m
square measures 89.68 m² (lab EL-6). A column that rises through floors comes off each floor it
stands on. A column drawn as a short wall is not a column, and its room keeps that floor.

A pool, a tank or a pit set into a room's floor (CNT-69, an item's `hollow`,
[plan-file.md](plan-file.md)) has no floor to stand on: the floor inside its outline comes off the
net area of every room it lies in, cut to that room's outline. Each room in `grid_areas` lists
those items and the floor they open (`hollows`), each floor says how much they take (`hollows`),
and a note says it in words; the gross figures still hold that floor. A pool hall of 120 m² with
an 8 by 3 m pool measures 96 m². Its water area and volume are in `grid_takeoff` (`hollows`).

A stair is counted once (SHT-11, lab DR-5). Where rooms used as a stair lie one over the other
on neighbouring floors, joined as the way-out check joins them (they share at least half of the
smaller one), they are one stair, and its floor is counted on the floor it rises from: the
lowest of them. The stair rooms over it keep their own area in the room list, marked with the
room they are counted with (`countedWith`), and are in no net figure, no area by use and no
circulation figure; the answer says so in a note. The gross areas still hold them, so on every
floor the gross external area is the net area plus those stair rooms (`overStairs`), the rooms
named outside, the walls and the floor no room claims. The same holds when only some floors are
asked for: a floor's stair room over the stair below is counted on the floor below.

Only the floor that lies over the open stair below comes off (ARE-35). A stair room that lies
only partly over the one below, as the half flights of a split level step aside level by level,
loses just the part over it (`overStair`: that floor, and the room below it lies over): its
`area` is the rest, a landing or its own half flight, which is in the net, its use and the
circulation figure on the level it serves, and a note says how much was taken off. The part over
the stair below is in `overStairs`, so the floor's gross figures still add up. A stair room wholly
over the one below, to within `areaReported`, is counted with the lowest room of its stair as
above, found through the rooms that lie wholly over one another. Grid takes the whole of the stair
room below as open: it cannot say which part of it is flight and which is landing. A stair the
plan states (`stairs`) adds no floor of its own: its flights stand in rooms already measured. A
lift shaft is counted the same way (ARE-22): lift rooms one over the other on neighbouring floors
are one shaft, its floor is counted once on the floor it rises from, and the lift rooms over it are
in no net figure, so a tower's net area and its net to gross figure do not hold the shaft on every
floor. Lift rooms that do not line up are counted on each floor they stand on.

Every tool that counts rooms or adds up their areas counts them by this one rule (CNT-27): a zone
with its room, a stair or lift shaft once, on the floor it rises from, and no void, outdoor space
or room named outside. `grid_count` leaves those rooms out of its groups and lists each in
`notCounted` with why, so an area sum is the net; `stairs: "per floor"` counts each floor's stair
and lift rooms instead. The room schedule marks them, the brief counts a shaft once when it counts
rooms, and `grid_compare`'s room count and the verdict of every change count a shaft once.

Which gross area comes first follows the country the plan will be built in: the inside face of
the outer walls in the UK and most of Europe, the outside face for homes in the US. In Germany,
Austria and Switzerland (ARE-116) a building of any kind is quoted to the outside face, so both
are given there, the outside face first, and the answer leads with the area table people there
quote ([the area table by use group](#the-area-table-by-use-group)). With no country, or one Grid
has no usual measure for, both are given; either or both can be asked for. In the library:
`planAreaFigures(plan, options)`, `MEASURES`, `usualGross(country)` and `outsideFaceFirst(country)`. The
`grid_areas` tool ([tool-server.md](tool-server.md)) prints each figure with its rule, takes
`country` and `gross`, and marks each figure's state ([result-contract.md](result-contract.md)).

A flat's area (CNT-4, lab EL-1) is read from the plan's own list of flats
([plan-file.md](plan-file.md#flats-and-flat-types)), never from the rooms' names: the net area of
the rooms the plan lists for it, each counted as the net counts it, so a zone is in its room, a
room named outside is in no flat's figure, and a stair counts once, on the floor it rises from. A
duplex has its area floor by floor and in all. The rooms in no flat, the common parts, are given
apart, so the flats and the common parts add up to the net. `grid_areas` gives both on a plan
that lists flats; on the lab's four-flat floor that is 68.27 m² for each one-bedroom flat, 99.23 m²
for each two-bedroom flat and 84.49 m² in no flat. In the library: `planAreaFigures(plan).flats`
and `notInFlats`.

A stair is counted once only within one owner (LVL-44). Stair or lift rooms one over the other are
one stair when both are in the same flat or both in the common parts; a stair room in another flat
than the stair room below it, or in the common parts over a flat's (or in a flat over the common
parts'), is a stair of its own: its floor is counted on its own floor, in its own flat, and the
stair rooms over it of the same owner are counted with it. So in a house with a ground-floor flat
and a duplex above, a common stair on the ground floor and the duplex's stair rooms above it, the
duplex's own flight is in the duplex's area and the common stair in the common parts'; the net
holds both, each on the floor it rises from. The room carries `ownStair` (the room below, and who
each is in) and a note says it. On a plan that lists flats, `grid_areas` gives `stairs`: each
stair room and each stair the plan states, with the flat it is in (null for the common parts), its
floor (a stated stair's footprint, which is counted in the room it leaves from) and `countedIn`, the
room, floor and flat the net counts it in, or null when no net figure holds it.

A floor may state its outline before any wall (BRF-4,
[plan-file.md](plan-file.md#a-floor-outline-before-the-walls)). On a floor with walls the outline is
joined with what they enclose, and floor inside it that no wall encloses is floor no room claims,
in both gross figures. A floor with an outline and no walls is massing: its gross external area
is the area inside its outline, and it has no net area and no gross internal area, since there is
no inside face of walls to measure to; the answer names the massing floors. `grid_areas` also
counts the storeys, by level, from the floors that hold an outline or walls that close one.

### Living area under air and total under roof

A home is often sold by the floor of the rooms that are heated or cooled. A room says whether it
is with `conditioned` ([plan-file.md](plan-file.md)), or `conditioned` and `unconditioned` on its
rooms text line, or `grid_rename_room` with `conditioned: true` or `false`. Unstated, a room is
under air unless its use is parking; outdoor space and a void never are, and a zone is as its room
is. So a garage is out until it says otherwise, and a lanai, a covered entry or an unheated store
drawn as a room is in until it is marked unconditioned.

- The living area under air (`conditioned`) is measured as the gross external area is, with the
  rooms not under air as the outside: the wall between the house and its garage faces outside and
  counts in full with the house, and the garage's own walls, and the stretches of a long wall that
  run along it, are in no part of it. A house of a 6 × 5 m living room and a
  3 × 5 m garage under 0.3 m outer walls with a 0.1 m wall between, is 54.32 m² gross external and
  35.84 m² under air, 6.4 × 5.6 m.
- The total under roof (`underRoof`) is the gross external area, garage in, plus the floor of the
  outdoor spaces a roof covers (a porch, a carport, a roofed lanai), each to its own edges.

`grid_areas` gives both on every floor and in all (`conditioned`, `underRoof`), marks each room
not under air (`unconditioned`) and lists them (`notUnderAir`). For a plan built in the US, where
homes are measured to the outside face (the plan's `site.country`, or `country`), its answer, the
client sheet's cover and `grid_compare`'s rows lead with these two figures, so a home is never
headlined with its garage in; elsewhere `grid_areas` says them where a room states `conditioned`.
In the library: `planAreaFigures(plan).conditioned`, `.underRoof` and `.reader.underAirFirst`.

### One building measured apart

Two buildings built against each other on the same floors can be measured apart (ARE-20):
`grid_areas` with `apart_rooms`, the rooms of one of them, gives their net area, counted as the net
counts it, and their area to the middle of each wall they share with the rest of the plan, to the
inside face and to the outside face of the walls that face outside, as a flat's area to its party
walls is measured. Measured apart, the two buildings add up to the whole. An id that is no room the
net counts on the floors given (a zone, an outdoor space, a room named outside, a stair counted
below) is named and left out. In the library: `planAreaFigures(plan, { apart })`. A building the
plan names (CNT-6) is a group of floors, and is measured from its own floors without this.

### A flat to the middle of its party walls

The figure a developer quotes for a flat runs to the middle of its party walls (ARE-14, lab R-1).
Grid gives it beside the net for every flat the plan lists (`toPartyWalls`), in the same two kinds
as the gross areas and in the order the reader asked for: to the inside face of the walls that
face outside (`grossInternal`), or to their outside face (`grossExternal`). Each side of a room is
taken past the wall it lies on: by half that wall where another room of the flat, another flat,
the common parts or a neighbour lies beyond it, by none of it or all of it where it faces outside,
as the gross areas work that out ([the measures table](#measuring-areas)). The corner between two
such sides is filled to where their lines meet, and the rooms of a flat are joined, so a wall
inside the flat is counted once. A wall with no room drawn beyond it counts to its middle only
when the plan marks it separating ([plan-file.md](plan-file.md)); any other faces outside. An
outdoor space is the outside to the flat, and a zone is in its room. A duplex is measured floor by
floor and added up.

The rooms in no flat, the common parts, are measured the same way (`notInFlatsToPartyWalls`), so
on a floor where every room is in a flat or the common parts, the flats, the common parts and the
floor no room claims add up to the floor's gross internal area, and in the outside-face kind to
its gross external area. On the lab's four-flat floor each one-bedroom flat is 72.95 m² to the
inside face of the outer walls and 79.11 m² to their outside face, beside its 68.27 m² net.
`grid_areas` prints the figure after each flat's net, and the rule's sentence after the list.

## Lettable area, the core and efficiency

Net to gross holds every room the net counts, the lift shafts, the stairs, the plant rooms and the
corridors with them, so it is not the share of a building that can be let or sold. `grid_areas`
gives that apart (ARE-68):

- **Lettable area** is the net area of the rooms a tenant or a buyer has the use of, what is often
  called the net internal or net lettable area, counted by Grid's own rule from the rooms as
  drawn. A room that states its tenure ([plan-file.md](plan-file.md)) is lettable when it is
  `private`, `shared` or `commercial` and not when it is `common`; a room that states none is
  lettable unless its use is stair, lift, plant, corridor or parking. The person may choose
  instead (`lettable_uses`, `lettable_tenures`): a room of a chosen use or tenure is lettable, and
  no other. The answer lists the floor the net counts that is not lettable, by use, so a loading bay
  drawn as storage is seen.
- **The core** is the rooms used as stair, lift or plant on each floor plate, a stair or lift room
  counted with the one below included: its share of a plate is what stands on it, though the net
  counts a shaft's floor once (SHT-11, ARE-22). Each floor lists its core rooms.
- **Efficiency** is the lettable area over the gross internal area: per floor, per floor type (the
  floors whose largest lettable use is the same: the retail podium, the office floors, the hotel
  floors) and in all. A floor with no gross internal area has none.

Each floor's line in `grid_areas` ends with its lettable area, efficiency, core and core share;
the data is under `lettable` (`floors`, `floorTypes`, `lettableByUse`, `notLettable`, `states`,
`rules`), and each `grid_compare` row carries `lettable`, `core`, `efficiency` and `coreShare`. In
the library: `lettableFigures(planAreas(survey), choice)` in `packages/cli/src/quantities/lettable.ts`.

Between options (CMD-89), each `grid_compare` comparison carries `mixChange`: the lettable rooms
counted by type before and after (a room's type is its stated `roomType`, else its use and inside
size, smaller side first, else its use and net area), only the types whose count changed, the
rooms in all and the lettable area, each `{ before, after, change }`, by the same rule and choice
as the rows. Its line follows the verdict and names up to four types whose count changed by two rooms or more; when none did (a home whose rooms each took another size) there is no line, and every type is in the data. A room of one
name whose net changed by more than `compareResize` of the larger is the same room only when its
box overlaps the other's by `comparePlace` of the two together on one floor; otherwise its row is
two, the room taken out and the new one, each marked `notSameRoom`, so stores swapped for larger
ones are never read as stores that grew. A name several rooms share is summed as before.

### The area per person

Given who the building is for, `people` in the call or in the brief
([brief.md](brief.md#who-the-building-is-for)): `pupils`, `covers`, `keys`, `beds`, `capacity` or
`desks`, `grid_areas` and `grid_compare` give the gross internal, gross external, net and lettable
area per one: per pupil, per key, per cover. A figure for named rooms (80 covers in the dining
hall) is measured on those rooms' net only. With no figure, the covers and desks counted from the
furniture ([tool-server.md](tool-server.md#seats-desks-and-covers-counted-from-the-furniture)) give
theirs, and the beds counted in the plan ([below](#beds)) theirs once the plan draws a bed, said
as counted. The figure is
the person's, never an occupancy Grid works out.

### Beds

ARE-83 (`planBeds` in `packages/cli/src/quantities/beds.ts`): each bed drawn (furniture of kind
`bed`) is one bed, whatever its size, counted in the room that holds the middle of it, a zone's
bed in its room. A room with no bed drawn holds one bed for each of its zones used as a bedroom,
else one when it is used as a bedroom itself, so a plan drawn without furniture still has its
beds. Once the plan draws a bed, the beds give the area per bed with no figure given (a plan of
bedrooms with none drawn, such as a home, says its beds and no ratio), and a figure of beds for the whole
building, given or counted, gives the support area per bed too (`per.support`): the net of the
rooms that hold no bed, over the beds. `grid_compare` says each option's beds beside its bedrooms
(`beds`), and the flat schedule and its mix give their beds (below). It is Grid's own count of
what is drawn, never how many people a room may hold.

### Frontage zones

`grid_measure what=frontage` (with `room`) gives a shop's floor in bands of depth from its
frontage, A, B, C and the rest, each in m² and sq ft. The frontage is the side of the room on the
wall named (`wall`), else on the wall with the most opening width the room opens through (its shop
front), else its longest side on an outside wall. The room's floor as drawn is cut by lines
parallel to that side, `depth` metres apart, Grid's own default 6.1 m (20 ft), the depth shops are
often zoned by, into `bands` bands (3) and the rest; the bands add up to the floor. No band is
weighted: the bands are measured, not valued, and columns and fixtures are not taken off.

### A room as written

`grid_areas as_written` gives each room's floor to the middle of every wall it lies on, the
corners filled, whatever lies beyond the wall (`asWritten` on each room): the size a room written
to its walls' centre lines in rooms text was written at, as a stand or a module is sold by its
nominal size. It is beside the net area and in no total. A 6 × 20 m shop inside 0.2 m walls is
120 m² net and 125.24 m² as written. In the library: `toWallMiddles` in
`packages/floorplan/src/geometry/partyWalls.ts`.

### By kind of building or zone

A building of mixed use, such as a tower with shops at its foot, a hotel above and flats at the
top, states its kind floor by floor (`building` on a floor, [plan-file.md](plan-file.md)).
`grid_areas by=kind` gives each kind its floors, its net area by use, its gross internal and gross
external area, and the same three with its share of the core; `by=zone` does the same by the zone
each room states as its fact `zone`, else its floor's, for parts that do not follow the floors.
Rooms and floors that state none are a group of their own, said as such (ARE-120):

- **The shared core and plant** are the rooms used as stair, lift or plant that the net counts (a
  shaft counted once, on the floor it rises from), a group of their own, never in a kind's net.
- **Gross by group**: each floor's gross internal and gross external area are shared among the
  groups on it, the core one of them, by their net area on that floor; a floor with no net, such
  as massing, goes whole to its own kind or zone.
- **The core's share**: the core is shared among the other groups by each one's net over the
  floors measured.

This is Grid's own rule, said in the answer, and no standard is named for it: the groups and the
core add up to the net and to each gross area. The data is under `grouped` (`groups`, each with
`net`, `byUse`, `grossInternal`, `grossExternal`, `coreShare` and `withCore`; `core`; `rule`). A
client sheet's cover tables the net per kind, with its gross internal area and its net with its
share of the core, when the floors state two kinds or more, else per zone when two zones or more
are stated. In the library: `areasBy(plan, planAreas(survey), 'kind')` in
`packages/cli/src/quantities/areasBy.ts`.

## Outdoor space

A room the plan marks as outdoor space (CNT-7, [plan-file.md](plan-file.md#outdoor-space-roofed-or-open)),
a garden, a courtyard, a terrace, a balcony, a light well, a porch, a carport or another, roofed
or open, is measured as a room is and listed apart: it is in no net area, no area by use, no
flat's area and no gross figure, and the answer gives the outdoor area on each floor, by kind and
roofed or open (`outdoor`), with a note. To the building an outdoor space is the outside: the
gross figures are measured to the building's walls alone, so a wall between a room and an
outdoor space faces outside, and a wall that bounds outdoor space and no room (a fence, a
parapet round a terrace, the plot's edge drawn as a line, a porch's posts) is in no figure. An
outdoor space inside the walls, a courtyard or a light well, is taken off both gross figures.
The lab's house of 76.34 m² drawn with its gardens round it as rooms totals 436.34 m² net and
450 m² gross; with the gardens, the driveway and the side passages marked outdoor it is 76.34 m²
net, 78.96 m² gross internal and 90.00 m² gross external, and 360.00 m² of outdoor space listed
apart (lab EL-8).

No share of an outdoor space is counted by Grid. A local rule may count part of a balcony or a
terrace; the person can state one per kind, its share and the rule in their words with where it
comes from: `grid_areas` with `outdoor_rules` (ARE-14), such as
`{ "balcony": { "share": 0.5, "rule": "Half of each balcony, as my lender counts it" } }`, and in
the library `planAreaFigures(plan, { outdoorWeights })`. The weighted figure is then given beside
the outdoor area (`outdoor.weighted`, with each kind's share and what it counts, and `withNet`,
the net with that floor added), and each flat that holds outdoor space gives its own
(`outdoor`), never in the net or a gross figure. The answer always says which: with no rule, that
the outdoor space is left out of every total; with one, each kind it counts, at what share and by
which rule, said as the person's own and not checked by Grid, and the kinds no rule counts. Grid
holds no such rule of its own.

A rule may also say where its share goes and what it is taken of (ARE-96): `into` is `net` (the
default), `gross` or `both`, and `measured_to` is `floor` (the default, inside the walls) or
`outline`, the outdoor space's floor with the whole of each wall it lies on, so a balcony of 5.32 m²
inside its walls whose outline is 6.54 m² counts half of 6.54 m² under a half rule measured to its
outline. A share that goes into gross is given as the gross internal and gross external area with it
added (`outdoor.weighted.withGross`), beside the gross figures and never in them. A balcony drawn
with no walls of its own has its floor for outline.

A garden or boundary wall drawn as a wall, standing apart with no room on either side (CNT-26,
[plan-file.md](plan-file.md#inside-and-outside-walls)), is in no figure either, and a ring of them
round the plot encloses no floor: the lab's house with a 1.8 m wall round its 15 × 30 m plot is
76.34 m² net, 78.96 m² gross internal and 90.00 m² gross external, as it is alone.

The site's things (BRF-3: fences, gates, paths, paving, trees and pools) are in no area: they are
never rooms. The plot coverage, the building's shape seen from above against the plot's area, is
not one of these figures: `grid_measure` with `what=site` gives it, from the outside face of every
floor at or above the ground floor ([tool-server.md](tool-server.md#the-plot-distances-to-the-boundary-and-the-coverage)).
A floor area ratio the person gives is measured there too, by the gross measure they name: the
figure's name and what it measures are said with it. The same answer always gives the coverage,
the gross external area, the floor area ratio, the homes, the homes per hectare and the parking
per home, for the whole site and each building on its own (CNT-56,
[tool-server.md](tool-server.md#a-site-of-several-buildings-and-the-figures-always-given-cnt-56)).

## Before and after the work

On a plan with phases ([plan-file.md](plan-file.md#existing-demolished-and-new)), every measure
reads the building after the work unless asked otherwise. `grid_areas`, `grid_schedule`,
`grid_describe`, `grid_find` and `grid_export` take `state` (ARE-75): `before` reads the building
as it stands before the work (its existing parts and those to be demolished), `after` as it will
be (its existing and new parts), each as a plan of that state alone, with no phase, so every
figure, row and part found is of that building. A plan with no phases reads the same with each.

`grid_areas state=both` gives the area table of the work: each room's net area before
(existing), after (proposed) and the change, after less before, then the same by use, by floor
and for the net, gross internal and gross external totals. A room is the same room before and
after by its id: one to be demolished has no floor after the work, a new one none before. Each
side is measured exactly as `state=before` and `state=after` measure it. The data keeps the
figures after the work and adds the table as `work`; `format=csv` gives the table with a row for
each room, use, floor and total and the columns `existing m2`, `proposed m2`, `change m2` and
`change sq ft`.

`grid_view` draws the two drawings of the work by name: `state=demolition` the demolition plan
(the building before the work, the parts to be demolished dashed and in the key) and
`state=proposed` the proposed plan (the building after the work, its existing and new walls each
drawn as the key shows). `before` and `after` draw each building plain. `grid_export state=before`
writes `<plan>-before.<ext>` beside the export of the whole plan, never over it.

### The measures of the work

`grid_measure what=work` (ARE-79) gives the numbers a question about an extension or a
conversion turns on, for any country, as measures with no rule applied: no line says whether the
work needs permission or meets a limit. On a plan with phases it sets the new parts against the
building before the work:

- how far the building reaches past its old outline on each side, by the way that side faces, and
  how wide the new part is there. Each side is read square to the old outline's longest face,
  from its furthest point that way; the plan does not say which side is the rear, so the side is
  named by compass and the person says which one they mean;
- the footprint added on the ground, before and after, and the floor added, gross external and
  net, as `grid_areas state=both` measures them;
- the tops of the new walls above the ground under them (the walls stated to face outside, when
  any is, as the roof cuts them) and the highest point of the ceiling or the roof's underside
  over the new rooms. The roof's build-up, a parapet, a chimney and the eaves' overhang are not
  drawn, so they are in none of these;
- the volume of the new rooms, measured inside: each room's whole floor times the height over it,
  to its ceiling or under the roof's planes;
- the plot left unbuilt before and after the work, and its share of the plot;
- the least distance from the new parts to each edge of the boundary, beside the whole building's
  before and after.

A plan with no phases is answered with how to mark them (`grid_start_works`, `grid_set_phase`).
In the library: `workMeasures(plan)`.

### The figures a country quotes

Where the plan will be built (its `site.country`, or `country`), `grid_areas` also gives the
figures people there quote for a home, before the net line and under `local` in its data (ARE-79).
They are Grid's own measures, named as people there name them, and follow no published standard;
a local rule may count otherwise, such as part of a covered terrace, which only `outdoor_rules`
counts.

- Spain (`ES`): the useful area, the net area less the floor with under 1.5 m of height over it
  where a floor states its roof; the built area without the shared parts, each flat to the
  outside face of its outer walls and the middle of each wall it shares (its area to the party
  walls, outside-face kind), or the gross external area on a plan that lists no flats; and the
  built area with the shared parts, each flat's built area with the common parts' built area
  added, shared out by the flats' built areas, since the plan states no shares. Each flat is given
  on its own line.
- The US (`US`): the living area under air of the floors at or above the ground floor, so a
  heated basement is not in the headline, beside the area under air with it.
- China (`CN`): each flat's unit floor area and building area, [below](#a-flat-in-china).

Elsewhere there is none.

#### A flat in China

For a plan built in China (CMD-130) `grid_areas` gives, under `local` and before the net line,
the figures a buyer there asks for first, by the names people there give them. The names come
from the record of the document people quote them by (`HOME_AREA_DOCUMENTS` in `packages/rules`),
named only: its text was not read, an AI found it and no person has checked it (`ai-found`). The
figures are Grid's own, made from the flats' figures above and nothing measured again:

- **inside floor**: the flat's net area;
- **walls**: its area to the party walls in the outside-face kind less its net, so its walls to
  the outside face of its outer walls and the middle of each wall it shares with another flat,
  the common parts or a neighbour;
- **balconies**: the floor of the outdoor spaces it holds, counted only by the share the person
  states in `outdoor_rules`; with none, none of it, and the answer gives the floor apart;
- **unit floor area**: the three together;
- **share of the common parts**: the unit floor area times the person's shared-area coefficient
  (`shared_coefficient` in the call, else the one the brief's `gross_area` carries,
  [brief.md](brief.md#the-persons-own-figures)), said as theirs, beside what the common parts this
  plan draws come to; with none stated, the rooms in no flat, measured as a flat's walls are,
  shared out by the flats' unit floor areas, and the coefficient that comes to, said as worked out
  from this drawing and not the person's, since a developer's may hold common parts the plan does
  not draw;
- **building area**: the unit floor area with its share. A plan that lists no flats gets its gross
  external area as its building area, and nothing else.

A local rule may count otherwise, such as part of each outer wall or of a balcony; Grid applies
none. In the library: `chinaAreas(areas, coefficient)` in `packages/cli/src/quantities/chinaAreas.ts`.

### The area table by use group

For a plan built in Germany, Austria or Switzerland (`DE`, `AT`, `CH`) `grid_areas` leads with the
area table people there quote, per floor when there are several and in all, before the net line
and under `areaTable` in its data (ARE-116). Its rows carry the names people there give them, from
the document the place measures by; that document is named only from its record in
`packages/rules` (`MEASURING_DOCUMENTS`), which says its text was not read and no person has
checked the record. The figures are Grid's own, made from the figures above and nothing measured
again:

- gross: the gross external area, to the outside face of the walls;
- net room floor: the net area, with each stair and lift room counted on every floor it is drawn
  on (Grid's net counts it once, on the floor it rises from, and the answer says how much more
  this is), and the floor no room claims;
- construction: the gross less the net room floor, so the walls and the floor the columns cover;
- the net room floor's parts by the rooms' uses: technical (`plant`, `comms`), circulation
  (`corridor`, `stair`, `lift`) and usable (every other use), with a room that states no use and
  the floor no room claims apart as use not said, so the parts add up to the net room floor.

A floor whose gross area is not known has no construction figure, and a massing floor has neither
a net room floor nor a construction figure; a total over such a floor is not known. A local rule
may count otherwise, such as part of a balcony or a covered terrace, which only `outdoor_rules`
counts. In the library: `areaTableOf(areas)` in `packages/cli/src/quantities/useGroups.ts`.

### France: the habitable, lot and floor areas

For a plan built in France (`FR`) `grid_areas` gives the three figures people there quote for a
home, each by its own measure and never one for another, before the net line and under
`frenchAreas` in its data (CMD-132): the habitable area of each home, the area of each lot in a
co-owned building (`carrez`) and the floor area of each level. The habitable and lot areas are
given per flat (`homes`; with no flats listed, the plan's rooms are one home), and all three per
level, per building the plan names and in all.

Grid holds none of the figures these measures turn on, and takes none from a law, a code or a
standard. The person gives them on the call, in `french_figures`, from the document they measure
by, with `source`, where they come from:

- `lowest_height`, in metres: floor with less height over it is not counted. All three need it.
- `smallest_lot`, in square metres: a lot under it has no lot area. The lot area needs it.
- `common_share`, from 0 to 1: taken off the floor area where the flats are reached through rooms
  in no flat. The floor area needs it there.

A measure whose figure is not given gives no figure (null), and the answer names the figures it
needs (`needs`). Grid checks none of the person's figures.

With its figures, each is worked out from the plan: the rooms' net area, less the stairs (a stated
stair's flights on the floor it rises from) and the openings stairs, stair rooms, lifts and ramps
cut in the slab, less the floor under the lowest height (from the room's height, its lowered
ceilings and the roof over it), less the rooms each measure leaves out:

- habitable: outdoor space, voids, rooms named outside, rooms in no flat, stair and lift rooms,
  parking, plant and comms rooms, and rooms on a floor below the ground floor;
- lot: the same, except that plant and comms rooms and rooms below the ground floor count, and a
  storage room below the ground floor (a cellar) does not;
- floor area: each level's gross internal area less its slab openings, the parking rooms and the
  floor under the lowest height; in a building of more than one flat also the plant and comms
  rooms and the cellars; and where the flats are reached through rooms in no flat, less the
  common share of what is left.

Each measure lists what it leaves out, room by room, with why and how much (`leftOut`). The plan
cannot say which loft is fitted out, which room is a closed veranda or which parts of a lot are
sold apart: a room drawn indoors counts by its use. In the library:
`frenchAreasOf(plan, areas, figures)` in `packages/cli/src/quantities/frenchAreas.ts`.

## Free floor

Where fixtures stand (CNT-12, [plan-file.md](plan-file.md)), a room's free floor is given beside
its net area (ARE-14, lab S-6): the net less the floor its fixtures' footprints cover, joined where
they overlap, within the room. A shop of 60 m² with 15 m² of counters and shelving runs has 45 m²
of free floor: the two figures are a quarter apart, and each is said with its name. `grid_areas`
gives the free floor for each room with fixtures (`free`, with `fixtures`, the floor they take),
for each zone that holds a fixture's middle (the zone's part; its room's free floor holds it
too), for each flat, for each floor and in all, beside the net, and prints the total with its
rule. CMD-96: the furniture placed in the plan (sofas, tables, chairs, beds, desks, laid out with
`grid_add_item`, `grid_furnish_rooms` or seat rows) is taken off too, by default, beside the fixtures:
`furniture` is the floor it stands on beyond the fixtures', so `free + furniture` is the free floor
with the furniture left in, and `takenOff` counts what was taken off by kind, which the total's
line names ("the 41.20 m² taken by 1 shower, 30 chairs, 12 sofas"). A rug lies underfoot
and an item hung above the floor stands on none, so neither is taken off. A room with nothing
placed is free floor all over. The kinds of fixture are CNT-11's, none of them a shop's:
until shop kinds are decided, a counter or a run of shelving fixed to the floor is drawn as a
`kitchen-run` with its own label, and its footprint is taken off as any fixture's is.

## Volumes

`grid_measure` with `what=volume` (ARE-114) gives the air inside each room, each floor and the
building, so a hall's or a building's volume is never worked out by hand from areas and floor
offsets. Each room's line gives its floor, its clear height (from the least to the most under a
sloped roof) and its volume; a room whose floor stands above its storey's, such as a stage drawn
as a room inside a hall, says the solid under it, and each floor's line takes those solids off.
`room` gives one room and `floor` one floor. Outdoor space, voids and zones are named as in no
figure. The data holds `measure` (this rule, in the four parts an area measure has), `floors`
(each with `area`, `volume`, `solids` and its `rooms`, each with `area`, `lowest`, `highest`,
`volume`, `raised`, `solid`, `loweredOff`, `underRoof` and `inside`), the building's `area`,
`volume` and `solids`, and `left`. Volumes are in cubic metres, or cubic feet on a plan shown in
feet. The rule, in Grid's own words:

| Measure | What it measures | Not taken off | What the plan cannot say |
|---|---|---|---|
| Volume | A room's volume is the air inside it: its floor, measured to the faces of its walls less any hole in it and any room drawn inside it, times the clear height over it, from its own floor, raised or sunk, up to its ceiling (its own height, else its storey's), or to the underside of the roof its floor states where that is lower, flat or sloped, plane by plane, and down to each lowered zone of its ceiling; a floor's volume is its rooms' together, so the solid under a raised floor, such as a stage or a platform drawn as a room inside another, is taken off and only the air over it counts. | Nothing standing in a room is taken off: columns, fixtures, furniture, seating and a stair drawn in it all count as air, and no wall is in any room. | The plan cannot say how deep a ceiling or a roof is built up, so the height is taken to the ceiling or the roof's underside as stated; a curved roof or a vault cannot be stated, so a room under one counts to the height it states; a dormer adds no air; outdoor space, a void and a zone are in no figure, and a room open to a void above counts to its own height. |

A curved roof or a vault is not one of the roof shapes a plan states yet (flat, mono-pitch, gable
and hip), so a hall under one is measured to the height its room states.

## Schedules

Two schedules are built on these areas (ARE-12), as data first: the text of `grid_schedule`,
its CSV and the tables on the check set are all written from the same rows, so no part reads
another's printed text.

- **The room schedule** (`grid_schedule` with `of=rooms`): one row per room, with its number,
  name, use, net area, height and floor, then each floor's total, named by its floor, and the
  total of all floors. Grid numbers the rooms 1, 2, 3… floor by floor from the lowest, then by
  id, so the schedule is the same whatever the order of the file. A room that states its number
  in the plan (CNT-9) is given that number, and the rooms that state one come first on their
  floor, in its order; each row carries the room's facts of the person's own, and the CSV has a
  column for each ([Facts of your own](plan-file.md#facts-of-your-own-and-room-numbers)).
  The height follows the rule in [tool-server.md](tool-server.md) (a height the room states, or
  the lowest solid wall round it). A room Grid could not draw is listed with no area, and the
  totals say they leave it out. A room the net counts in no total (a stair or lift room over the
  lowest of its shaft, a void, outdoor space) is still a row, marked `notCounted` with why (CNT-27),
  and the CSV gains a `not in totals` column; the rows without it add up to each total, and a
  total's room count counts them only.
- **The flat schedule** (`grid_schedule` with `of=flats`, CNT-4): one row per flat the plan lists,
  numbered in id order, with its type, whether it is mirrored, its floors, its rooms, its
  bedrooms and its area as above, then all flats and the rooms in no flat, and the unit mix by
  type: for each flat type the plan states, how many flats of it, how many of those mirrored, the
  bedrooms of each when they all have as many (ARE-15), their share of the flats, their area and
  the area of one on average. Each flat, each type and all flats carry their [beds](#beds) and,
  where there is a bed, the area per bed (`beds`, `perBed`; a `beds` column in the CSV, ARE-83).
  On such a plan the room schedule
  gives each room's flat, and its CSV a `flat` column. `grid sheet --layout check` ends with the
  flat schedule and the mix. On a plan that says it is not homes (every floor states another
  kind of building), the flat schedule says no bedrooms and points to the unit mix (ARE-125).
- **Homes of every kind** (`grid_schedule` with `of=homes`, CMD-129): every home counted once,
  whether the plan lists it as a flat or not. A flat the plan lists is a home, with any rooms in
  no flat that stand over or under that one flat on floors it does not reach (a townhouse whose
  upper floors the list left out), named as counted with it by where they stand so the flat can
  be mended with `grid_group_flat`. On a plan of homes, each other group of rooms in no flat,
  joined by doors and by standing one over another (`homeOverShare` in the tolerances), that
  holds a bedroom or a living room and a kitchen or a living room is a home too: a villa, a
  house. Its kind comes from the drawing, never a name: a flat when another home stands over or
  under it or its only way in is through rooms of no home; else a townhouse when it shares a
  wall with another home; else a house. Each home gives its layout (bedrooms, 0 a studio), its
  type, its building, its floors, its net area (a flat's as above, plus the rooms counted with
  it) and its living area (the net of its bedrooms, living and dining rooms, kitchens and
  studies). The answer groups them by kind, layout, type and building, with each group's count
  and areas, counts each kind and each layout with its share, adds apart the homes massing
  floors state, and names the rooms used as a home's that are in no home counted. The brief's
  `homes` figure and its target `mix` read this count.
- **The unit mix** (`grid_schedule` with `of=mix`, ARE-125): any building's units by type, in its
  own words. The units are the plan's flats list (its lettable units, whatever the building calls
  them: storage units, hotel suites, office suites, stands), else the rooms the totals count that
  state their type (`type "King"` on a room line). For each type: how many, their share, their
  area in all and on average, how many of them are mirrored (a flats list only) and their count
  and area on each floor; then all of them. A unit on two floors is counted once, on the lowest
  floor it has a room on, its area going to each floor by its rooms. They are called keys in a
  hotel, suites in an office, stands in a hall for gatherings or culture, flats in homes or on a
  plan that states no kind, and units in any other building or where its floors are different
  kinds (`word` in the data); the bedrooms of each type are said for flats only. The CSV has one
  row per type and the total, with a count and an area column for each floor. `grid_compare`
  says no bedrooms in the line of a plan that is not homes (`homes` in its data).
- **The opening schedule** (`grid_schedule` with `of=openings`): every door, window and doorless
  opening once, numbered by floor, then doors, doorless openings and windows, each by id, with
  its size (the hole in the wall) and what lies on its two sides: a room's name, `outside`,
  `nothing drawn` or `a room left out`. A door between two rooms is one row, not one for each
  room. Each row carries the opening's facts of the person's own, a fire rating say, and the CSV
  has a column for each. Without `of`, `grid_schedule` groups the openings by type and size, as
  before.
- **The door schedule and the window schedule** (`grid_schedule` with `of=doors` or `of=windows`,
  ARE-15): the doors, or the windows, grouped into types, one row per type with its count and
  the marks of its openings, as a supplier orders them. A door or window of one of the plan's
  named types (CNT-15, [named types](plan-file.md#named-wall-door-and-window-types-and-finishes))
  is that type: a row of its own, first, in the order the plan lists its types, with
  `basis: named`, its key `door-type:<id>`, its `name`, `material` and `glazed`; one that states
  a size of its own is a type apart (`door-type:D90:1x2.1`). The others are grouped by the kind
  the plan states (CNT-14) and the size of the hole in the wall, and the part that opens when the
  plan states one, with `basis: kind-and-size`; their key is the one the estimate and the IFC
  use, `door:0.9x2.1`, `door:sliding:2.2x2.1` (with `:opens:0.9x2.1` for a stated part). A
  window type lists its sills. The CSV has `name` and `material` columns when a row is a named
  type.
- **Opening phases** (CNT-53) appear in the opening, door and window schedules as `existing`,
  `new` or `demolished` on each row. Grid uses the opening's stated phase or reads it
  from its wall and the plan as described in [Existing, demolished and new](plan-file.md#existing-demolished-and-new). Door and window
  types have a row for each phase present, with the same type key across phases.
  The **To be removed** section follows the openings that will stand after the work and
  describes each removal as it stood before. The schedule totals count the openings
  that will stand after the work. The CSV has `phase` and `section` columns, with
  `To be removed` in the section column on removal rows.
- **Openings, existing against proposed** (`grid_schedule` with `of=openings` and `compare`,
  CMD-78): every opening in either version once, paired by where it stands, as `grid_diff` pairs
  them, never by id alone. `compare` names the existing version: `phase` for the plan before its
  own work, a marker's name or any version `grid_diff since` takes (`git`, `last`, a revision, a
  date), or another plan file in the project, the survey kept as its own file (a marker wins over
  a file of the same name). Each row gives the opening's mark (an opening only in the existing
  version keeps that version's mark after `E-`), its type, the face of the building it is in
  (`north` to `north-west` by the plan's north, or `inside`), what lies on its two sides, its
  existing and proposed width, height and sill, its hole area (width by height) before and
  after, the change and its status: `kept` (same size and sill), `widened` or `narrowed` (more or
  less hole), `altered` (the same hole in another size or sill), `new`, `reopened`, `blocked`
  (filled in a wall that stays) or `removed` (gone with its wall). A blocked-up opening a survey
  draws is an opening with the fact `blocked: true` (a [fact of the person's
  own](plan-file.md)): it is listed, and its hole counts as no area, so opening it again is
  `reopened` and filling one is `blocked`. Then the totals before, after and the change for each
  face, each room (an opening between two rooms counts in both) and the plan, and how many rows
  have each status. The CSV has the rows, then a row for each face, each room and the plan. The
  plan holds no frames or glass, so this is the hole and not the glazed area. `state` is refused
  beside `compare`: each version is read as it stands after its own work. `grid sheet --layout
  check` on a plan with phases ends with the same table, compared by phase.
- **The finishes schedule** (`grid_schedule` with `of=finishes`, CNT-15): the finishes plan, one
  row per room with its floor, wall, ceiling and skirting finish and the quantity of each, then
  each zone that names a finish of its own, after its room, and each finish's total. See
  [finishes and wall types](#finishes-and-wall-types).

### Types that repeat

`grid_schedule of=types` (CMD-76) groups the rooms, and the blocks of rooms, that repeat into
types, so an agent never names module types of its own. A block is a flat the plan lists, or a unit
placed by a `place` or `repeat` line of the rooms text the plan was last written from: the unit's
rooms are found by their ids (`<room id in the unit>-<label>`, with a copied floor's id in front).
Rooms are one type when their use, finishes and kinds of opening are the same and their sides,
ordered by length, their openings' sizes and their areas differ by no more than `repeatSame`
(1 cm, [tolerances.md](tolerances.md)), so a mirrored or turned room is its type's; blocks are one
type when their rooms' types pair one to one. A type is named after its flat type, its unit or its
rooms' use, lettered A, B and on when one name holds several (most first, then the largest, then
by first id), and is the same on every call. Each type gives its count on each floor (a block on
its lowest), where each one is (the flat's id, the unit's label or the room's id) and its net area
each and in all, as `grid_areas` measures it; a zone, a void, outdoor space and a stair over the
lowest of its shaft are in no type. On the lab's hotel floor the twelve guest units are three
types: eight middle rooms, and the two first and two last rooms of the rows, a little narrower,
with baths of two widths.

The same types are the room field `repeat type` of `grid_find` and `grid_count`, and `by: "type"`
means it on a plan where no room states a room type. `grid_areas by=type` adds the net by type.

### Marks

Every row of the room and opening schedules has a mark, and `grid_view` with `marks schedule`
(`grid draw --marks schedule`, and every floor page of `grid sheet --layout check`) draws it
beside its part, so the drawing and the schedules point at each other (ARE-15):

- a room's mark is its number in the room schedule of every floor: the number it states, else
  Grid's;
- an opening's mark is its type's letter, `D` for a door, `W` for a window and `O` for a doorless
  opening, and its place among the openings of that type in the opening schedule of every floor:
  `D1`, `D2`… `W1`…. In English; the letters come from the plan's language (`schedule.mark.*`, MSG-52): `P1`, `F1` in French.

A mark belongs to its part's id, and is the same when one floor is asked for. An edit that keeps
the parts' ids keeps their marks: a room grown or shrunk, a door's kind or handing changed. A
part added by an edit, a room split say, takes its place in id order, so the marks after it in
that order move up by one. A room's stated number (CNT-9) holds whatever is added.

With `format=csv`, numbers are bare (a dot for decimals, no units in the cell, never a negative
zero), so a spreadsheet reads them as numbers; the units are in the column names. A row that
cannot be written, a missing name or an area that is not a number, stops the schedule with an
error naming the row; it is never left out in silence. `grid sheet --layout check` ends with
both schedules as tables, the opening schedule by mark, and the door and window types.


## Take-off

A void contributes zero floor, ceiling and skirting to `grid_takeoff`. The take-off
gives the length of its open edge for a guard, including doorways and doorless
openings in the surrounding walls. In CSV, each void has a `guard` row with the
measurement in the length column. A column through the void leaves the full
opening deducted from the gross floor areas.

### Earth against the building

ARE-77: a floor whose floor stands below the ground (the site's stated ground, else the ground
floor's level; its slope, `site.groundSides` and the like; a building's own `pad`) has earth
against it, and `grid_takeoff` measures it apart, marked assumed (`earth` in its data, left out
when nothing is in the earth; `packages/floorplan/src/geometry/earth.ts`):

- a retaining wall is an outer face of such a floor from its floor level up to the ground along
  it, no higher than the wall; the ground runs straight between the wall's ends, and the walls
  are grouped by the most earth they hold (`retaining`). That face is not outside face;
- a buried slab is the slab over a part of a floor below the ground that has no floor above and
  stands at or under the ground, or no more than `buriedSlabAboveGround` (0.3 m) above it: a
  basement reaching out under the garden. It has the soil over it (`cover`, the ground at its
  middle less its top) and is never a roof (`buried` on the floor's envelope line);
- a ground-bearing slab is the part of a floor's slab that rests on the ground with no floor under
  it, on any floor that stands on the ground (`onGround` on its slab, `bearing`): the half of a
  basement past the floor below it, a ground floor past the basement, a floor on a slope;
- the dig (`dig`, `excavation`, m³) is each ground-bearing slab of a floor below the ground, times
  the depth from the ground at its middle down to the slab's underside;
- a room's inside face on a retaining wall, by the share of that wall below the ground, is
  `earthFace`, out of its wall face to plaster. Its skirting stays: a room with none states so.

### Wall panels at a module

ARE-124: `grid_takeoff for=panels module=1.2` counts the wall panels of a timber-frame or
panelised kit (`packages/cli/src/quantities/panels.ts`; `panels` in its data):

- every solid straight wall is taken into a run: the walls in a row on one line, of one kind,
  thickness, height and wall type, joined end to end on one floor and carried on past the walls
  that meet it from the side. Runs are marked `W1`, `W2`, ... in floor order, then the order of
  the plan's walls; a dividing line, a railing, a garden wall and a fit-out's base walls hold no
  panels, and a curved wall is named and left out;
- a run is measured between its corners by `corner`: `long` (the default) runs the longer of the
  two runs at a corner on to the far face of the other, which stops at its near face; `short` the
  other way round; `centre` takes every run to the crossing of the centre lines. A run that ends
  against the side of another (a T) stops at its face, except by `centre`; a free end stays where
  it is drawn. The ends are worked out from where the lines of the walls cross, so a wall drawn to
  a face is read as one drawn to a centre line;
- each run is laid from its start (its left end, else its lower end) in whole panels of the module
  and one cut panel for what is left, each marked `W1-1`, `W1-2`, ... with its width, its height
  (the highest the wall's top stands over it, under the floor's roof, and `low`, the lowest) and
  the doors, windows and openings in it. What is left at or under `panelFit` (1 mm) is no cut panel;
- the answer gives the count, the panels by size, each run, and the runs off the module with the
  nearest lengths that would be whole panels; `format=csv` is the schedule, one row per panel.

A panel width stated on a wall type is not read yet: pass the module.

### Wall by wall

SHT-68: `grid_takeoff by=wall` (`grid takeoff --by wall`) gives every wall segment by the tag the
plans print for it ([wall tags](construction-set.md#wall-tags)), so a figure can be checked
against a wall on the drawing. A segment runs between two junctions: a wall another wall meets
partway is two segments, `W03a` and `W03b`. For each segment:

- `tag`, `wall`, `floor`, `kind` and the named wall `type` with its name, its `thickness` and its
  `height` under the roof;
- `length`, along its centre line, and `netLength`, less the width of every opening in it;
- `gross`, the length times the height (a gable or a sloping roof's face as it is cut), and
  `net`, less the openings;
- `openings`: each door, window or opening in it by its schedule mark (`D1`, `W2`), its width in
  the segment, its height in the wall (to the top of the wall where it reaches past it) and its
  area, which comes off both faces;
- `faces`, the left one first: each face's `side`, whether it is the `outside` face, the `rooms`
  it faces, its `length` and its `gross` and `net` areas. An inside face runs along the sides of
  the rooms it faces; an outside face, or a face no room is on, runs from end to end as the walls'
  joints cut it.

`byKind` and `byType` total the segments by kind of wall and by named wall type: the walls and
segments counted, the centre line with and without the openings, gross and net, and both faces'
gross and net (`faceGross`, `faceNet`). Each kind's centre line is the take-off by room's walls,
to the millimetre, and the inside faces add up to the rooms' wall faces. A wall the tags leave out
(a dividing line, a railing, a wall to be demolished) is left out here too.

The 6.00 by 4.00 m room of 0.30 m walls 2.70 m high, a 0.90 by 2.10 m door and a 1.20 by
1.20 m window:

```text
Ground floor:
  W03 (exterior, 0.30 m thick, 2.70 m high): centre line 5.70 m, 4.80 m less openings; gross 15.39 m²; openings off D1 1.89 m². Faces: "Room" 5.40 m, net 12.69 m²; outside 6.00 m, net 14.31 m².
```

and four segments, 18.80 m on the centre line. `floor` takes one floor; `for`, `rooms` and
`margin` belong to the take-off by room and are refused with `by=wall`. With `format=csv`
(`--csv`) the answer is a table, a `segment` row for each segment, then a `kind` row for each
kind and a `type` row for each named type.

The construction set prints the same on its take-off sheets, after the schedules
([the construction set](construction-set.md#the-take-off-sheets)). From code,
`wallTakeoff(plan, { floor })` in the library gives `{ ok: true, takeoff }` with the same
`segments`, `byKind` and `byType`, its figures unrounded; in the code the table is
`wallTakeoff(survey, floors)` in `packages/cli/src/quantities/takeoff.ts`.

## Finishes and wall types

A room or a zone may name its floor, wall, ceiling and skirting finishes, and a wall its named type
(CNT-15, [the plan file](plan-file.md#named-wall-door-and-window-types-and-finishes)). The
finishes plan, the take-off and the estimate measure them from the same rows
(`packages/cli/src/quantities/finishes.ts`), so a finishes plan and a flooring order agree:

- a room's finish covers the room, less each of its zones that names its own finish for that
  surface: that part is the zone's. A kitchen kept as a zone of an open-plan room keeps its tiled
  floor by its own area (lab AC-4);
- the floor and the ceiling are the net area, the walls the inside wall face less openings, the
  skirting the inside perimeter less doorways, as `grid_takeoff` measures each room;
- a surface no room or zone names a finish for is listed as not stated, never given one, and
  never read from the room's use;
- a band of finish (CNT-51) is its length on the room's inside faces (behind an item, the length
  of the item's back against them) times the height it takes under the wall's top, less the part
  of each opening in it; a wall face finished apart is that wall's face in the room less its
  openings and the bands on it. Both come off the room's walls finish, so the walls shares add up
  to the take-off's wall face. A splashback 600 high behind a 2.4 m kitchen run is about 1.4 m²,
  not the kitchen's whole wall face;
- a room or zone that states no skirting has none, in the take-off and the estimate too.

`grid_takeoff` gives, on a plan that names any, `wallTypes` (each named wall type's walls: how
many, their gross and net length, their face on one side, the type's material and whether it is
glazed) and `finishes` (each finish's total by surface, with the rooms and zones it covers), and
`bands` and `faces` (each band and wall face finished apart, with its room, place and area).
`grid_schedule of=finishes` gives them room by room. `grid_find` and `grid_count` ask by `floor
finish`, `wall finish`, `ceiling finish`, `skirting finish` (`none` for no skirting) and `band
finishes`.

## Quantities for a first estimate

`grid_takeoff` with `for=estimate` (ARE-13) turns the plan into the lines a first estimate
needs. Each line has a key, a quantity in m², m, nr or m³ (the excavation), its rule in one sentence and an
`assumed` mark. They are built on the measuring above: the rooms' take-off, the gross internal
area, each opening once as the schedule counts it, and each floor's outline.

| Key | Line | Assumed |
|---|---|---|
| `floor:finish:<name>` | CNT-15: the floor of the rooms and zones that name this finish (a zone's is its part of its room), each by its net area | no |
| `floor:<use>` | Floor finish: the net area of the rooms of that use that name no floor finish, so a stair is counted once, on the floor it rises from. The person decides which finish a use gets, by the key they price | no |
| `ceiling:finish:<name>`, `wall_finish:finish:<name>`, `skirting:finish:<name>` | CNT-15: the ceilings, inside wall faces and skirting of the rooms and zones that name this finish | no |
| `ceiling` | Ceilings: a flat ceiling as big as the floor below it, in every room but an outdoor space open to the sky | yes |
| `wall_finish:<use>` | Inside wall faces of the rooms of that use, at the height of each wall, less every door, window and opening at full size; both faces of an inside wall count | no |
| `skirting` | Each room's inside perimeter less the width of its doors and doorless openings | no |
| `reveals` | Round each door and window, its sides and head, and its sill when it has one, times its wall's thickness | no |
| `wall-type:<id>:<thickness>` | CNT-15: the walls of one of the plan's named types at one thickness, by the type, so a party wall is never priced as a partition (lab AC-5) | no |
| `wall:<kind>:<thickness>` | The other walls, by the kind the plan states and their thickness: the length between the faces of the walls each one meets (its centre line where it turns a corner, CNT-31) times its height, less openings | no |
| `wall_gable`, `external_finish_gable` | CNT-34: under a roof the floor states, the part of the walls' faces (and of the outside face) above the lowest their tops stand, a gable end's triangle, apart from the lines above, which take the rest; none where no roof cuts a wall | no |
| `external_finish` | The outer edge of each floor's outline, corners in, times the height of the wall it runs along, less openings and less the part below the ground (ARE-77) | no |
| `retaining_wall:<height>` | ARE-77: the outer face below the ground of the walls of a floor below the ground, by the most earth they hold; out of `external_finish` and `wall:<kind>` | yes |
| `retaining_face` | ARE-77: the inside face of the rooms' walls with earth behind them, out of `wall_finish:<use>` | yes |
| `door-type:<id>`, `window-type:<id>` | CNT-15: the doors and windows of one of the plan's named types, each counted once | no |
| `door:<w>x<h>`, `window:<w>x<h>` | The other doors and windows, by the size of their hole in the wall, each counted once | no |
| `slab` | A slab under the lowest floor's outline, as the take-off lays it: less its openings and any open outdoor space on the ground; ARE-77: with every other ground-bearing slab, the part of a floor's slab on the ground with no floor under it | yes |
| `upper_floor` | Each upper floor's gross internal area, less every opening in its floor over a stair, a stair room, a lift or a ramp (CNT-31); a void is out of the gross internal area already; ARE-77: less its ground-bearing share | yes |
| `buried_slab` | ARE-77: the slab over a floor below the ground that stands at or under the ground, with its soil cover in its words; never in `roof` | yes |
| `excavation` | ARE-77: the dig, in m³, from the ground to the underside of each ground-bearing slab of a floor below the ground | yes |
| `roof` | A roof over every part of a floor's outline that no floor above and no open outdoor space covers, so a single-storey part has its roof: on its slope where the floor states a sloped roof, else flat | yes |
| `ridge`, `eaves`, `verge`, `hip` | CNT-31: the edges of the sloped roofs the floors state, in metres, verges and hips along the slope, over the rectangle the roof spans with no overhang and no valleys, as Grid lays the roof | yes |
| `gross_internal` | The gross internal area, for a rate for the whole building: an alternative to the other lines, never added to them | no |

The plan holds no slab, floor structure, roof or ceiling yet, so those lines are worked out from
the outlines and say so. A floor that is part of a larger building gets a slab like any other,
and no roof where the plan states more of the building above it, as `grid_takeoff` does. A room Grid could not draw is left out
of the room lines, and the answer names it.

A cost comes only from the person's own rates, in a file of their own beside the plan:
`rates.json`, or the file passed as `rates`, inside the project folder. Grid has no prices.

```json
{
  "label": "Where these rates come from",
  "currency": "EUR",
  "rates": {
    "floor": { "rate": 40, "unit": "m2" },
    "floor:bathroom": { "rate": 85, "unit": "m2", "waste": 0.1 },
    "wall:exterior": { "rate": 120, "unit": "m2" },
    "door": { "rate": 350, "unit": "nr" }
  },
  "orders": {
    "Plasterboard": { "for": ["wall_finish", "ceiling"], "covers": 2.88, "waste": 0.1, "pack": "sheets of 1.2 x 2.4 m" },
    "Paint": { "for": ["wall_finish", "ceiling"], "covers": 50, "coats": 2, "pack": "tins of 5 l" }
  }
}
```

- A rates file that names no currency is refused, and so is a rate below 0 or in a unit other
  than `m2`, `m`, `nr`, `m3`, `ft2` or `ft`. A field Grid does not read is refused by name.
- A rate prices the lines whose key it is, or begins with followed by a colon: `wall:exterior`
  prices every outside wall thickness, `door` every door size, and an exact key wins over a
  shorter one. A rate per ft² or ft is turned into one per m² or m.
- A key is a word in small letters (`floor`, `wall-type`), then whatever follows its colons: a
  type's id or a finish's name stays as the plan writes it (`floor:finish:Oak boards`), so the
  rate card, filled in, is read back as it is (CNT-31).
- A rate's `waste` is a share added to the quantity before it is priced.
- A line with no rate, or with a rate left `null`, is listed and never filled. A rate in another
  unit than its line's is not used, and is listed apart from the lines with no rate. A rate that
  prices no line of the plan is named, so a mistyped key shows.
- The total adds up the priced lines only, and says when it is not the whole cost.
- An order says which lines it is for, how much one pack covers in their unit, the coats and
  the waste; Grid gives the whole packs needed. Every figure in it is the person's.

With no rates file the answer holds no money: it is a rate card, every line with its key and
unit, and the data's `rateCard` is a rates file ready to fill in. With `format=csv` the bill is
one row per line with its rule and assumed mark, then the total and the orders; amounts are
values, not formulas.

## Pricing the change between versions

`grid_takeoff` can measure and price the difference between two first estimates (ARE-74).

- Pass `for=estimate` and `since=start` to compare a saved marker with the current plan.
  Pass a project file such as `since=options/earlier.json` to use that file as the baseline.
  When a marker and file share a name, the marker is used.
- Pass `for=change` and `plans: ["earlier.json", "later.json"]` to price demolition,
  making good and new work between two unphased plans of the same building. Grid
  matches parts by id, as `grid_phase_from` does. The two files stay as they are.
  A single plan can give the same work lists from its own phases.
- Pass `rates` to `grid_diff` for the estimate change between the versions it compares, or
  to `grid_compare` to price each option against the first. Each pair's data includes
  `estimateChange`.

Lines match by estimate key and unit. Each carries `before`, `after` and signed `change`
(later minus earlier). A line absent from one bill contributes zero on that side, so a
different window size can appear as one removed key and one added key. The notes say what
each estimate could not measure. If a take-off or diff selects a floor, both measurements
use that floor's id in their respective plans.

The same rates apply to both versions, including any unit conversion and waste. The
take-off reads `rates.json` beside the later plan unless you pass `rates`. With no rates,
it gives a rate card for the keys from both plans. Each priced line has `beforeAmount`,
`afterAmount` and `changeAmount`. The three cost totals sum the priced detail lines.
A whole-building rate is an alternative, shown on the `gross_internal` line. The totals
are partial when detail lines lack a usable rate. A negative difference describes a lower
estimated value and gives no price for removal work. Use `format=csv` for the same
quantities and amounts in a spreadsheet.
