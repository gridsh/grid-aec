# The brief

Read this when you keep what a person asked for beside their plan, or need to know what a line
met or missed after an edit means.

- [What the brief holds](#what-the-brief-holds)
- [Totals, floors, departments and rooms inside a room](#totals-floors-departments-and-rooms-inside-a-room)
- [Fixtures, a door to a named room, and the people a room is for](#fixtures-a-door-to-a-named-room-and-the-people-a-room-is-for)
- [One wish added, removed or changed](#one-wish-added-removed-or-changed)
- [What a write replaced, and the brief kept with a marker](#what-a-write-replaced-and-the-brief-kept-with-a-marker)
- [The person's own figures](#the-persons-own-figures)
- [Who the building is for](#who-the-building-is-for)
- [Met and missed after every change](#met-and-missed-after-every-change)
- [One brief for every option](#one-brief-for-every-option)
- [A size written in a room's name](#a-size-written-in-a-rooms-name)
- [The rooms every home is assumed to have](#the-rooms-every-home-is-assumed-to-have)
- [Questions about homes after the check](#questions-about-homes-after-the-check)
- [The first plan with no brief](#the-first-plan-with-no-brief)
- [A first layout from the brief](#a-first-layout-from-the-brief)
  - [In a stated outline, on a module](#in-a-stated-outline-on-a-module)
  - [Big briefs: rows, wings and courts, and options side by side](#big-briefs-rows-wings-and-courts-and-options-side-by-side)

## What the brief holds

The brief is what the person asked for, kept in a file of its own beside the plan:
`plan.brief.json` beside `plan.json`, `option-b.brief.json` beside `option-b.json`. It is read
and written only inside the project folder, like the plan. The plan knows nothing of it, and no
export, sheet or drawing reads it.

An agent writes it in one call, `grid_write_brief`, from the person's words, before the first
room is drawn: the plan need not exist yet. The call replaces the whole brief; with no `brief`
it reads the one there and writes nothing. A plan that is there and that Grid refuses is refused
here too, as by every tool, and no brief is written.

```json
{
  "version": "1",
  "rooms": [
    { "name": "Bathroom 1", "area": 4.5, "level": "must", "source": "given", "quote": "a small bathroom, about 4.5 square metres" },
    { "use": "bedroom", "count": 3, "level": "must", "source": "given", "quote": "three bedrooms" },
    { "name": "Kitchen", "inside": [3, 4], "level": "should", "source": "assumed" }
  ],
  "footprint": { "width": 10, "depth": 12, "level": "should", "source": "given", "quote": "the plot takes about 10 by 12" },
  "touch": [{ "rooms": ["Kitchen", "Bathroom 1"], "level": "avoid", "source": "given", "quote": "not the bathroom next to the kitchen" }],
  "in_line": [{ "openings": ["front-door", "balcony-door"], "level": "avoid", "source": "given", "quote": "the front door not straight onto the balcony door" }],
  "figures": {
    "heading": "The person's own figures: theirs, not from any code or standard.",
    "door_width": { "value": 0.8, "level": "must", "source": "given", "quote": "my chair needs 80 cm doors" }
  },
  "open": [{ "quote": "somewhere to work from home", "about": "its size, and which room" }]
}
```

- **A room wish** names one room by the name it has in the plan (`name`, any case, or its id; a name also means the rooms numbered after it, "Consult" for "Consult 1" and "Consult 2", and a count line lists the rooms it counted),
  or the rooms of a use (`use`). It may give a `count` (exactly how many) or `count_at_least` and `count_at_most` ("at least 4 toilet rooms"), always rooms and never square metres, a net area (`area`, about; or `at_least`,
  `at_most`, in m² only) and an inside size (`inside`, metres, either way round). With none of them it
  asks only for the room to be there. A name also means the rooms whose room type (`roomType`) it is,
  and a name in the plural the rooms named in the singular ("Phone booths" counts "Phone booth 1"
  to "Phone booth 6", ARE-67).
- **Seats, desks and covers** (ARE-67): a room wish may give `seats`, `desks` or `covers` (a cover
  is a seat at a table), exactly, or `<what>_at_least` and `<what>_at_most`. They are counted from the
  furniture as [`grid_measure what=seats`](tool-server.md#seats-desks-and-covers-counted-from-the-furniture)
  counts them: in the room, in a zone when the wish names one, or in all the rooms of the name or
  use together, the line listing each room's count. A wish that gives none of them but whose quote
  says a number of seats, covers or desks ("a cafe with 24 seats") is counted against at least that
  many, and the line says the number was read from the person's words.
- **The footprint** gives the outside sizes (`width` and `depth`, either way round) or the area
  it covers (`area`), or both. With `measure: "inside"` (ARE-69) they are measured inside the
  outside walls: the sizes of the box round the ground floor's rooms, the area its gross internal
  area. Left out, `outside`.
  With `bound` (CMD-110) the figures are `about` (the default, within 5%), `at_most` or `at_least`:
  a plan within an at-most is met, and the line says "at most 42 x 30".
- **Rooms that touch**: two rooms' names that must share a wall (`must`, `should`) or must not
  (`avoid`). Rooms kept apart are judged by the ways between them too: a door straight between
  them, or a way through other rooms by open gaps only (doorless openings and open edges), joins
  them, and the line names the rooms and gaps that do ("joined through "Reception" by two open
  gaps"). A door anywhere on the way keeps them apart, and the line says so; the outside is never
  a room between.
- **Rooms within a walk** (`reach`, ARE-98): `from`, a room's name or a use (every room of it),
  within `within` metres' walk of the nearest room `to` names, by name or use, or of the nearest
  way out (`"to": "outside"`): "every bedroom within 25 m walk of a staff base". Each room is
  walked as `grid_measure what=route` walks a route, from its middle; the line says how many are
  not within the person's figure, the longest walk and from where, and names the rooms over it.
  It takes `must` or `should`, and is measured after every change like every other wish.
- **A target mix of homes** (`mix`, CMD-129): homes of a layout (`bedrooms`, 0 for studios), a
  kind (`kind`: `flat`, `townhouse` or `house`) or both, asked as a count (`homes`, exactly) or a
  share of all the homes (`share`, a percentage). They are counted as `grid_schedule of=homes`
  counts them, so villas and townhouse floors in no flat count; a share is met when the homes
  drawn are the asked share of all of them rounded either way (30% of 37 homes is 11 or 12). It
  takes `must` or `should`; its place is `mix[0]` and on.
- **Openings in line** (`in_line`, ARE-106): two doors, windows or openings, by id, to be in line
  (`must`, `should`) or kept out of line (`avoid`: the front door not straight onto the balcony
  door). They are in line when some of the second is seen straight through the first's band, as
  `grid_measure what=sightline` measures it; the line gives that width and the distance, or the
  overlap and the width seen when they are out of line. An opening the plan does not hold yet
  leaves the line open. Its place is `in_line[0]`.
- **Where a room is** (`place`, CMD-119): one room, by name, and its `order` along the walk from
  the way in (`first`, or `last`: at the end, the farthest walk) and its `side` as you come in
  (`left` or `right` of the line in, `front` or `back` half, or one of each as a list): "the small
  bedroom at the very end on the left" is `{ "room": "Bedroom 2", "order": "last", "side": "left" }`.
  The way in is the flat's door to the outside or to a room not the flat's (the plan's front door
  first), else the plan's entrance as `grid_measure what=access` finds it. Each room of the home on
  that floor is walked from it as `grid_measure what=route` walks a route; corridors, stairs, lifts
  and foyers are the way, not ranked. The side is read from the middle of the room (the centre of
  its widest circle) against the line square through the way in; a plan whose y runs down is read
  the right way round. The line gives the room's place in the walk order and its walk, how far left
  or right of the line in it stands, and how deep into the home. A name meaning several rooms, or a
  home with no way in, leaves it open. Its place is `place[0]`.
- **How big beside the others** (`size_order`, CMD-119): one room `largest` or `smallest` (`true`)
  of the rooms of its home, corridors and stairs left out, or of the rooms of a use or name
  (`among`), or `larger_than` or `smaller_than` another room by name (every room the name means),
  by net area as `grid_areas` gives it. The line gives its area, its rank and the next or the
  largest room. Its place is `size_order[0]`.
- **Words of place not yet measured** (CMD-119): a room wish whose quote says where the room is or
  how big it is beside the others ("at the end", "on the left", "the biggest") and that no `place`
  or `size_order` wish names gets an open line saying so, at the room wish's place: the room being
  there does not show those words.
- **Every wish has a level**: `must`, `should`, or `avoid`, a wish for the drawing not to hold
  it (no garage; the bathroom not next to the kitchen). The footprint and the figures take
  `must` or `should`.
- **Every wish says where it came from**, in the words a plan's own marks use: `given` by the
  person, with their words in `quote` (a given wish without them is refused), or `assumed` by the
  agent, for the person to confirm. An assumed figure is written "assumed 4.5", not "asked 4.5".
- **A wish may come from a document** the person handed over (a listing, a brochure): `document`
  names it and stands in for `quote`, on a given wish only (an assumed wish came from no document).
  `drawn_otherwise` records why the drawing differs from what was given. The line says
  "(must, from "Listing")" and "Drawn otherwise: ...".
- **What is still open**: the person's words for something with no figure yet go in `open`, with
  what is still to ask in `about`.

A wish Grid cannot read is refused naming its place (`rooms[2].area must be a number of square
metres above 0…`), never repeating the person's words. It names every fault of that wish, not
the first, joined by `;` (MSG-33). The wish is left out and returned in `refused`; the other
wishes are written. A field the brief does not take (`notes`), a list that is no list and figures
that are no object are refused lines of their own the same way, and the rest is kept. Only a
brief with no wish Grid can read, or a wrong `version`, writes nothing.

## Totals, floors, departments and rooms inside a room

ARE-69. A room wish may say more of what the person said:

- **`total_area`** (or `total_at_least`, `total_at_most`, m²): the net area of all the rooms the
  wish means together, one line. "About 30,000 m² of offices" is
  `{ "use": "office", "total_area": 30000 }`, never `area`, which is each room's own.
- **`floor`**: only the rooms on that floor, by its id or name, any case: a wish per floor.
- **`fact`**: only the rooms carrying a fact of the person's own (`properties`, CNT-9),
  `{ "name": "department", "value": "Surgery" }`, the value left out for any: a wish per
  department. The line names both: `rooms used as ward on floor "Level 2" with department "Surgery"`.
- **`with_inner: true`**: each room measured with the rooms inside it, those whose every way in
  is through it (an en-suite, a wardrobe), on its floor. The line names them: `"Bedroom 1" with
  "En-suite 1" inside it area asked 15.75, drawn 15.75 m²`.
- **`diameter`** (m): about this diameter, the widest circle the room holds, as `grid_measure`
  gives it, for a round room or courtyard; met within 5%.

**Many rooms missed the same way** are said as one line: when a wish's sizes (area, inside or
diameter) miss in four rooms or more, the misses are one line with how many of how many, the
size drawn, the same or from least to most, and the rooms by name (at most 12, then how many
more), its `parts` every room. A size asked per room far above the largest drawn (more than
twice) adds that a total is given by `total_area`.

## Fixtures, a door to a named room, and the people a room is for

ARE-119. A room wish may ask more of each room it means, for a nursery, a school or a care home:

- **`items`**: the fixtures each room holds, each `{ "kind": "WC", "count": 3 }` (or `at_least`,
  `at_most`). The kind is read as the plan reads one, so `WC` is a toilet and `wash basin` a basin,
  and must be a kind of fixture Grid holds. A fixture is counted in the room that holds the middle
  of its footprint, as every count of the plan's items reads it, with the rooms inside it when the
  wish says `with_inner`: `"Toilets" toilets asked 3, drawn 2`.
- **`door_to`**: a room, by name or id, each room has a door straight into, an outdoor space most
  often: "a garden door from every group room" is `{ "use": "classroom", "door_to": "Garden" }`.
  A door or a doorless opening between the two on the room's floor meets it; a window never
  does. With `avoid`, a room is met when it has none.
- **`occupants`**: how many people each room is for, a whole number. With it:
  - **`area_per_occupant`** (m²): at least this net area per person in each room, its net area
    (with the rooms inside it when asked) over its people.
  - an item with **`per_occupants`** instead of a count: one of that kind for at most so many
    people, `{ "kind": "WC", "per_occupants": 10 }`. It is counted in the whole plan against the
    people of every room the wish means together, since one toilet room often serves several
    rooms: two group rooms of 20 children need at least 4.

A ratio or an area per person with no `occupants` is refused, and so is an item with both a count
and `per_occupants`.

## One wish added, removed or changed

ARE-69. Every line names its wish's place in the brief in `where`: `rooms[2]`, `touch[0]`, `reach[0]`,
`open[1]`, `footprint`, `figures.door_width` (null on a size read from a room's name). To change
one wish, `grid_write_brief` takes, in place of `brief` and with no `replace`:

- **`add`**: wishes as a brief holds them. Rooms, touch and open go after the ones kept; a
  footprint, a figure or `people` replaces its own. With no brief kept, it starts one.
- **`remove`**: places to take out, each as the brief is before the call.
- **`update`**: `{ "where": "rooms[0]", "with": { "area": 5 } }`: the fields to set on one wish,
  a field set to null taken out.

The update comes first, then the removals, then what is added, and the brief is read again whole:
a wish made wrong is refused as any line is, and a place the brief does not hold is refused naming
it. `brief` together with any of them is refused.

## What a write replaced, and the brief kept with a marker

CMD-57. A write over a brief kept, whole with `replace: true` or one wish at a time, says what it
replaced, wish by wish, and gives the brief it replaced in its data as `replaced.previous`, in the
form `brief` takes, so passing it back with `replace: true` puts it back. `replaced` is null when
there was no brief before. Each wish is paired with the one it was by what it is about, not by its
place: a room wish by its name or use, floor and fact; a touch by its two rooms; an open wish by
its quote; the footprint, a figure and `people` by their key. A wish is:

- **weakened** when it asks for less: a must made a should, a smallest figure lowered, a largest
  raised (an `_at_most`, a step, a site limit), or a figure taken out of it;
- **tightened** the other way round;
- **changed** for anything else: a quote, its source, an about size, a level to or from avoid;
- **removed** or **added**.

The weakened and removed come first. `grid_mark_start` (and `grid mark`) keeps the brief beside
the plan with the marker, and `grid_diff` since that marker lists the brief's changes the same way
(see [the tool server](tool-server.md#what-a-change-did)).

## The person's own figures

The figures under `figures` are the person's, not a code's or a standard's. The file holds them
under the heading "The person's own figures: theirs, not from any code or standard.", and every
answer lists them under it. Grid knows seven sizes, all in metres, four site limits (BRF-4) and three counts of the furniture (ARE-67), the whole plan's efficiency, homes and storeys (ARE-69), the clear floor round the beds (CNT-66), each flat's gross area (CMD-130), the parking bays (CMD-128), a lift car (LVL-41) and the whole plan's gross area (ARE-122):

| Figure | Measured as | Short of it |
|---|---|---|
| `door_width` | the clear width every door and doorless opening leaves, leaf by leaf, as `grid_measure what=access` gives it; with `measure`, `leaf` (the leaf it opens by) or `hole` (the hole in the wall) instead | narrower |
| `corridor_width` | each room used as a corridor at its narrowest point from end to end, clear of fixtures, the figure `grid_measure what=access` gives, with a line saying where it is and whether it meets the figure for each measured corridor | less |
| `turning_circle` | the widest circle each room holds, in the empty room; `rooms` names the rooms it is for, every room when left out | less |
| `step` | the sill of every door and doorless opening above its floor; 0 for none | higher |
| `ceiling_height` | each room's height, as `grid_measure` gives it | lower |
| `lift_car` | LVL-41: every lift's car as its rooms state it (`liftCar`, [plan-file.md](plan-file.md)): `value` is its least inside width, `depth` (needed) its least depth, and `door` its least car door clear width; one line per lift, open when a lift states no car, or no car door when `door` is asked. `grid_measure what=access` sets each lift on a way against it, and its car door against `door_width` when `door` is left out | narrower or shallower |
| `clear_height` | SHT-42: each room's clear height, from its floor to the lowest soffit over it: a downstand beam's underside, its services zone's, a lowered ceiling's, else its ceiling ([plan-file.md](plan-file.md#downstand-beams-and-services-zones)) | lower |
| `plot_coverage` | a percentage: the building seen from above, every floor at or above the ground floor, inside the plot's boundary, over the plot's area | more |
| `floor_area_ratio` | the gross area of every floor at or above the ground floor over the plot's area, by `measure`: `gross_external` or `gross_internal` ([areas.md](areas.md)) | more |
| `building_height` | metres from the ground (`site.ground`, else the ground floor's floor level) to the top of the highest roof, every building of the plan on its own; ARE-100: from the `datum` the limit states | more |
| `parking_per_home` | the parking spaces the floors state over the homes they state (`floors[].parking`, `floors[].homes`); 0 for none | fewer |
| `seats`, `desks`, `covers` | ARE-67: the whole plan's seats, desks or covers, a whole number, counted from the furniture as `grid_measure what=seats` counts them; the line gives each floor's count | fewer |
| `efficiency` | ARE-69: a percentage, the whole plan's lettable area over its gross internal area, as `grid_areas` gives it ([areas.md](areas.md)) | less |
| `homes` | ARE-69: a whole number, the homes `grid_schedule of=homes` counts (CMD-129: the flats the plan lists and the houses no flat holds), with the homes massing floors state | fewer |
| `storeys` | ARE-69: a whole number, exactly: the floors at or above the ground floor | other than asked |
| `bays` | CMD-128: a whole number, the fewest parking bays the plan draws, as `grid_takeoff` counts them: in all, or only on the floor (`floor`, by id or name) or of the kind (`kind`: standard, ev, accessible, parent-child, motorcycle, compact or van; a bay stating none is standard) the figure names. One figure holds one wish: state the total, or one floor or kind | fewer |
| `bed_side_clear`, `bed_foot_clear` | CNT-66: metres, the clear floor square out from each side (left and right) or the foot of every bed, over its whole length, to the nearest wall face, room edge, column or standing item, as `grid_measure what=beds` gives it; a line for each side short of it, naming the bed, its room and what bounds it | less |
| `window_sill` | ARE-119: the sill of every window above its floor; 0 for windows down to the floor | higher |
| `gross_area` | CMD-130: m², each flat's gross area as it is quoted where the plan will be built: in China its building area, with its share of the common parts by the `shared_coefficient` the figure carries, else the common parts as drawn ([areas.md](areas.md#a-flat-in-china)); elsewhere its area to the middle of its party walls and the outside face of its outer walls; with no flats listed, the whole plan's gross external area. One line, the flats short of it named | less |
| `plan_gross_area` | ARE-122: about this many m², the whole plan's gross internal or gross external area by `measure`, as `grid_areas` gives it, met within `tolerance` per cent (5 when left out) | further than the tolerance, short or over |

**A total area** (ARE-122): when the person gives only a total ("112.0 m² in all", from a
listing), keep it as `plan_gross_area`, never as rooms Grid would have to invent:

```json
"plan_gross_area": { "value": 112, "measure": "gross_internal", "tolerance": 5, "level": "must", "source": "given", "quote": "112.0 m2 in total" }
```

`measure` names the rule, `gross_internal` (inside the outside walls) or `gross_external` (to their
outside face, [areas.md](areas.md)); left out, the one usual for the plan's place, else gross
internal, and the line says it was assumed, for the person to confirm. The line says the figure
asked, the area drawn, how far short or over it is, and where the drawn floor goes beyond the
rooms: the walls (every wall for gross external, the inner walls for gross internal), the
circulation (rooms used as corridor or stair) and the floor no room claims, with columns, rooms
named outside and overlaps only when there are some. The parts add up to the area drawn:

```text
missed (must): gross internal area of the whole plan asked about 112 m² (within 5%), drawn 67.91 m², 44.09 m² short of it. Beyond the rooms' 56.00 m², the drawn floor goes to the walls 2.31 m², circulation 9.60 m² and floor no room claims 0.00 m². A total names no rooms: grow the rooms drawn or the circulation, or ask the person, rather than add rooms the brief does not list or shrink the ones it does.
```

A floor drawn only as an outline, with no walls, gives the area with no split; a gross area Grid
cannot work out is an open line saying why.

**A figure for some rooms, uses, a fact or a way** (ARE-69): `door_width`, `corridor_width`,
`turning_circle`, `step`, `ceiling_height`, `clear_height`, `bed_side_clear`, `bed_foot_clear` and `window_sill` (ARE-119, a window counted for the rooms it opens from) take `rooms` (by name), `uses`, `fact` (as on a room
wish) and `routes`, each `{ "from": "Ward", "to": "Theatre" }`, from the entrance when `from` is
left out. A room is measured when it is named, of a use, carries the fact or is on a way; a door
when it opens into a room named, of a use or carrying the fact, or is on a way. A way is the one
with the fewest rooms between, on one floor, by the doors and openings `grid_measure` walks; a way
Grid cannot find is an open line, and nothing on it is measured. With none of them, every room and
door is measured, as before. A bed-sized door width is
`{ "value": 1.1, "routes": [{ "from": "Ward", "to": "Theatre" }] }`. `grid_measure what=access`
still sets every door against the figure.

**A height limit per building, from a stated datum** (ARE-100): `building_height` is set against
every building the plan names (and the floors in no building), each met or missed with its own
height and its margin, "0.50 m over" or "2.75 m to spare", so a second building as tall as the
tallest is named too. `datum` says what the height is measured from, kept apart from the site's
ground, so it never moves which floor is the ground floor: `{ "from": "ground" }` (each
building's own ground, as when left out), `{ "from": "level", "level": 1.2 }` (a level you
state), `{ "from": "road", "level": -0.4 }` (the road crown at a level you state) or
`{ "from": "grade" }` (the average of the finished ground round each building: the ground the
plan states, its slope, spot levels or the building's pad, read round its footprint every
`gradeStep`). A level is in metres from the plan's 0, the ground floor's floor level. `grid_view`
draws the limit dashed on an elevation and a section, at the datum's level plus the limit, over
the buildings it is for.

The site limits are measured on the plan as drawn, massing or walls
([plan-file.md](plan-file.md#a-floor-outline-before-the-walls)), and the plan's own set-backs
(`site.setbacks`) are reported with them: `grid_measure what=site` gives each as used, allowed and
met or not, with the area rule named
([the tool server](tool-server.md#the-plot-distances-to-the-boundary-and-the-coverage)). A ratio
that names no `measure` is measured by the gross measure usual for the plan's place, else by gross
external area, and the line says it was assumed, for the person to confirm. A limit that cannot
be measured (no boundary, a gross internal area on a floor with no walls, no homes stated) is open,
with the reason. Grid brings no limit of its own, and no line says a plan is allowed.

```json
"figures": {
  "plot_coverage": { "value": 40, "level": "must", "source": "given", "quote": "the plot can be 40% built on" },
  "floor_area_ratio": { "value": 1, "measure": "gross_external", "level": "must", "source": "given", "quote": "a ratio of one" }
}
```

`grid_measure what=access` sets its accessibility measurements against `door_width` (by a door's
clear width past its leaf), `corridor_width` (by a corridor's narrowest point), `turning_circle`
and `step`, and says each as "your figure" (CNT-17,
[the tool server](tool-server.md#accessibility-measurements-as-numbers)).

`grid_measure what=access against=brief` (ARE-123) lists every missed line as one shortfall, with
its part, floor, measured, target, how far short and where on the drawing
([the tool server](tool-server.md#one-list-of-shortfalls-against-the-brief)).

When Grid finds no two ends of a corridor, both the brief and the access measure give the widest
circle it holds and say why.

A door is judged by one rule wherever a figure meets it (ARE-27): the brief's lines,
`grid_measure what=access`, a firm's `door_clear_width` and `grid check` read the same width, and
each says which width it measured. `door_width` takes `measure`: `clear` (left out, the default),
`leaf` or `hole`:

```json
"door_width": { "value": 0.9, "measure": "leaf", "level": "must", "source": "given", "quote": "90 cm door leaves" }
```

- **Clear width**: the hole less what an open leaf and its stop take (`useOpenLeaf`), leaf by
  leaf, and less what fixtures stand in front of it. A door that swings or folds takes the
  allowance; a sliding, pocket, roller or garage door leaves its whole hole.
- **A pair** (`kind: "double"`) is two leaves. With `opens`, the plan states its active leaf, and
  the door is judged by that leaf. With none, both leaves open together, each taking its own
  allowance: a 1.8 m pair leaves 1.70 m. A single door with `opens` beside a fixed panel is judged
  by the part that opens.
- **Leaf width** is the width of the leaf or leaves it is judged by, with no allowance.

`grid check` and `grid_check` list the figures of the brief beside the plan that the drawing
misses, after the report and under their own heading: the person's, not from any code or
standard. They carry no code in the record.

**A target gross area with the person's coefficient** (CMD-130): `gross_area` takes
`shared_coefficient`, 0 to 1, the person's share of the common parts over a flat's unit floor
area. `grid_areas` reads it too when the call gives none, and says it as the person's, stated in
the brief:

```json
"gross_area": { "value": 90, "shared_coefficient": 0.25, "level": "must", "source": "given", "quote": "about 90 square metres built, with the shared part" }
```

A figure Grid does not know is refused with the ones it knows. Each door, room or opening short
of a figure is one line; a figure nothing is short of is one line met.

## Who the building is for

`people` (ARE-68) holds who the building, or some of its rooms, is for: `pupils`, `covers`, `keys`,
`beds`, `capacity` or `desks`, each a whole number, or a `count` with the `rooms` it is for, by name
or id. It is a fact, not a wish: no line measures it, and a brief may hold it alone. `grid_areas`
and `grid_compare` read it for the area per person ([areas.md](areas.md#the-area-per-person)), the
gross internal area per pupil or the net per key; a figure in the call comes first.

```json
{ "version": "1", "people": { "pupils": 420, "covers": { "count": 80, "rooms": ["Dining hall"] } } }
```

## Met and missed after every change

Every change to the plan answers with the brief beside the plan it read, line by line, against
the plan as it now is: each edit tool, `grid edit`, `grid_write_rooms` and `grid write`. The
answer's data holds the lines as `brief`: `{ file, problem, lines }`, each line with its `state`,
`wish`, `level`, `source`, `quote`, `asked`, `drawn`, `unit`, the `parts` it is about and its
`text`, and `where`, its wish's place in the brief (ARE-69). An edit lists 12 lines, missed first; `grid_write_brief` with no `brief` lists them all.
CMD-91: an edit tool's text lists the lines the change moved (a line whose state or words are
not what they were before it) and every line missed, and counts the rest, met or open as they
were, in one line; a change that moved none, with none missed, says so in one line. Its data
keeps every line.

```text
The brief ("plan.brief.json"), each line measured as the drawing is: …
  missed (must): "Bathroom 1" area asked 4.5, drawn 11.93 m².
  met (must): rooms used as bedroom: asked 3, drawn 3.
  The person's own figures: theirs, not from any code or standard.
    missed (must): door "door-bath" ("Hall" to "Bathroom") width asked at least 0.8, drawn 0.55 m.
  A line met says the drawing holds what the person asked for, and nothing about any rule.
```

- A line is **met**, **missed** or **open** (nothing drawn yet, or a room that cannot be
  measured). It is written in words, asked against drawn, and never as a score.
- **The target and the drawing are measured by the same rule**: a room's net area and inside
  size as [`grid_areas`](areas.md) gives them, to the faces of its walls; widths and circles as
  `grid_measure` gives them; the footprint to the outside face of the ground floor's walls, its
  area the gross external area.
- An `area` or an `inside` size is met within 5% of the figure asked (`briefAbout` in
  [tolerances.md](tolerances.md)); `at_least` and `at_most` are met at the figure.
- A line met says only that the drawing holds what was asked. It never says a plan is allowed,
  and the answer says so.
- A brief that cannot be read is said in one line, and the change is written as asked.

## One brief for every option

Options copied from one plan each keep a copy of the brief beside them, and the copies drift
apart. `grid_compare` (CMD-80) holds every option it compares to one brief: the one its `brief`
argument names (a `<name>.brief.json` inside the project, the brief `grid_write_brief` keeps beside
`<name>.json`), else, when two or more options keep a brief, the first option's own. Each wish of that brief is measured on every option
by the rules above and said once, with each option's state; each option's count of lines met,
missed and open comes first.

```text
One brief for every option: "option-a.brief.json", beside A; B's own ("option-b.brief.json") has drifted from it: lacks 3 of its wishes and adds 1.
  A: 4 met, 0 missed; B: 1 met, 3 missed.
  Where the options differ:
    "X-ray" (must), asked 6 m²: A met (6.00), B missed.
  1 more line the same in every option, in the data.
  A line met says the drawing holds what the person asked for, and nothing about any rule.
```

- An option's own brief is held against the one brief wish by wish, by what each wish says:
  the same, drifted (the wishes it lacks and the ones it adds), none, or not read. Nothing is
  rewritten: `grid_compare` only reads.
- The wishes where the options differ are listed first, at most eight; then the wishes missed in
  every option; the rest are counted. The data's `brief` holds them all: `{ file, from, beside,
  options, lines }`, each option with `own`, `lacks`, `adds` (places in the brief, such as
  `rooms[2]`) and its counts, each line with its `where`, what it is `about`, `level`, `asked`,
  and each option's `states` and `drawn`.
- The sizes in room names and the rooms every home is assumed to have are each plan's own and
  stay out of it. The people a brief is for stay each plan's own.
- With fewer than two options keeping a brief and none named (a plan against the building as it
  is, say), the answer has no brief lines. The rule the lines are measured by is in the data's
  `rules`, to keep the answer short.

## A size written in a room's name

Until the brief gives a room a size, a size written in its name is read against the room as
drawn (lab R-14): square metres (`12 m²`, `12 m2`, `12 sqm`), square feet (`120 sq ft`) or mats
(`6 tatami`, `6 jo`, `6畳`). A mat is taken as 0.9 × 1.8 m, Grid's own reading of one, citing no
document. When the drawn size is further than 2% from the size named (`nameSize`), the answer
says so: `differs: "6 tatami room" is named 6 mats; drawn 5.80 mats (9.40 m², a mat taken as
0.90 × 1.80 m), net area.`

A count of mats is read the way the room was written (CMD-127). When the room's name, or the
brief's quote for it, says centre lines or a module, the room is counted to the middle of its
walls (`grid_areas as_written`), and the line ends `as written, read to centre lines`. When the
plan states its mat (`grid_set_plan mat`), that mat is counted by, and the line says `the plan's
mat`; with none, the 0.9 × 1.8 m default is used. A 6-mat room on the 910 grid, 2.73 × 3.64 m to
centre lines, holds 6.00 mats of the chukyoma kind.

## The rooms every home is assumed to have

A home is each flat the plan lists, or, with no flats, the whole plan when a room in it is used
as a bedroom or a living room (ARE-72). Grid assumes every home has a bathroom, a kitchen and a
way in: a room used as one or named so ("Kitchen / living" has a kitchen), and a door, opening or
open edge from one of its rooms to the outside or to a room that is not the home's (a flat's way
in is through the common corridor). When a home lacks one and the brief says nothing of it, the
brief's lines offer it as an assumed line, with or without a brief yet:

`missed (should, assumed): a kitchen in every home, Grid's assumption, missing from the home: …`

It is the agent's to confirm with the person. A room wish of that use, or whose name says it, at
any level (`avoid` when the home has none on purpose), is the person's word and ends the line; for
a way in, a wish whose name or words say entrance, entry, front door or way in. The line has
`source: "assumed"` and `where: null`. A survey, which records what stands, gets none.

## Questions about homes after the check

After `grid check` and `grid_check`, brief or none and with no place needed, Grid asks about the
plan's homes under "Worth a look in the homes": each home lacking a bathroom, a kitchen or a way
in; a bedroom, living room or dining room under 4 m² of net floor or narrower than 1.8 m, and a
kitchen, bathroom or toilet under 0.8 m² or narrower than 0.6 m, a room's width being the widest
circle it holds as `grid_measure` gives it (`homeRoomSmallest`, `homeRoomNarrowest`,
`homeWetRoomSmallest`, `homeWetRoomNarrowest` in [tolerances.md](tolerances.md)); and a room whose
name says one use ("Bedroom 2") while its use says another (`living`). Near uses are not asked
about: a WC used as a bathroom, a dining room used as living, a study as an office, a store as a
utility room or a garage. Each is a question in Grid's own figures, never a rule, and the check's
record and count are unchanged. The measures are `packages/cli/src/quantities/homes.ts`.

Grid also asks (ARE-84) when the only way into a home passes through a bedroom, a bathroom or a
toilet, every one of its ways in leading into such a room while it has another room to be entered
by, and when the only way to a room of a home does, from the home's ways in (on an upper floor,
its stair): a kitchen whose only door a split gave to a bedroom, or a bedroom behind another. Each
such room on the way is named, nearest the way in first. A room reads as a bedroom, bathroom or
toilet by its use, or by its name when it states no use. An en-suite, a toilet or a store reached
through its bedroom is the usual layout and is not asked about, nor is a room of no known use, nor
a studio whose every room is a bedroom or a bathroom. A change to the plan (`grid_split_room` and
the other edit tools) says in its answer, "Worth a look after this change: …", and in
`homesCaused`, each such way that it made.

## The first plan with no brief

When a plan is first written (`grid_write_rooms` or `grid write` on a plan that is not there, is
empty or is still the starter plan) and no brief is kept beside it, the answer gives one line
saying so, and the plan is written as asked. It is a reminder, never a refusal, and it is not
repeated on the writes after.

## A first layout from the brief

From the brief's rooms, with their sizes and the rooms it wants to touch, Grid writes a first
layout (BRF-6): `grid_write_rooms` with `layout` in place of `rooms`, or `grid write --layout`.
It packs the rooms into rooms text and writes that as any rooms text is
([rooms-first.md](rooms-first.md)), so the plan is an ordinary plan written rooms first, and
the answer gives the rooms text back to change and write again.

```text
First layout from the brief ("plan.brief.json"): 5 rooms in two rows along "Hall", 7.00 x 8.90 m inside the outside walls, in a rectangle. It places no door or window: add them to the rooms text.
Added "Hall", 1.10 m wide (Grid's own size, not a code figure): the brief names no corridor for the rooms to stand along.
Sizes not kept (3):
  met (must): "Kitchen" inside asked 2.4 x 3, drawn 2.40 x 3.10 m: 0.24 m² more.
  missed (must): "Bathroom" inside asked 1.7 x 2, drawn 1.70 x 3.10 m: 1.87 m² more.
  missed (must): "Bedroom 1" inside asked 4.1 x 3.2, drawn 3.30 x 4.50 m: 1.73 m² more.
```

- **`tidy`**: the outline is a rectangle. Every room in a row is as deep as the row, and the
  shorter row's room already changed, else its largest, takes up the length left over. Each
  size not kept is the brief's own line for it, met or missed, with how much its area changed.
- **`sizes`**: every size is kept, and the outline steps where the rooms differ.
- **How it packs**: three rooms or more, or a corridor in the brief, stand in two rows, one on
  each side of a hall running east-west: the brief's first room used as a corridor, or a hall
  Grid adds (`layoutHall` in [tolerances.md](tolerances.md)). Fewer stand in one row. A size is
  either way round, so a room may be turned; a room given only an area (or `at_least`,
  `at_most`) takes its row's depth and the width that keeps it, so long as no side of it is
  under `layoutNarrowest` (or its own square's side, when it is smaller) and, keeping its area,
  it is no more than `layoutLongest` times as long as wide (both Grid's own, WRT-61). In a row
  deeper than that it is as narrow as that allows: with `sizes` only as deep as its area needs,
  the outline stepping; with `tidy` as deep as the row, and named as a size not kept. No row is
  shallower than such a room's shortest side. Of every way of sharing the rooms
  between the rows and every depth a row could take, it keeps the one that holds the most wishes
  to touch, then the smallest rectangle, then the squarest. The same brief gives the same plan,
  byte for byte.
- **What it places**: a room wish by name, `count` times; a wish for the rooms of a use, as many
  more as its `count` asks, named after the use ("Bedroom 3"). A wish to avoid a room, or a count
  of 0, places nothing. A room with no size is not placed, and the answer says so.
- **What it does not do**: doors and windows, the orientation and rooms that are not
  rectangles. A brief with a footprint, or a call with `outline`, is laid out in that outline
  (below). More than `layoutRooms` rooms, or floors, are laid out in bars (below).
- With no brief beside the plan, or one that can't be read, nothing is written. Over a plan
  written some other way it is refused as rooms text is, and `replace` writes over it.
- `layout` is one of three ways in, with `rooms` and `scan` (a phone room scan,
  [commands.md](commands.md#a-plan-from-a-phone-room-scan-grid-write---scan)): a call with none of
  them, or more than one, is refused naming them, and so is `grid write --layout` with a rooms
  file or `--scan`.

The answer's data adds `layout`: `shape`, `rooms` (the rooms text written), `outline`, `added`
(the hall Grid added, by name, or null), `notKept` (each `room`, `name`, `text` and `by`, the
change of its area in m²), `notPlaced` and `touch` (`wished`, `held`). Every answer of
`grid_write_rooms` carries `layout`, null unless a layout was written, as it carries `scan`.

### In a stated outline, on a module

A first layout fills a stated outline (WRT-112) when the brief has a footprint, or the call gives
`outline`: `<width> x <depth>` (east-west by north-south), `<area> m2` for an area alone, either
to the outside faces of the outside walls or with `inside` after it, or `plot`, the plan's plot
less its set-backs (a plot that is a rectangle square to the drawing; any other is refused). A
narrow house of a fixed outside width, or a flat whose area is all there is, is asked for so.

- **How it fills**: the rooms go in one row through the outline's depth with no hall, in one row
  along a hall, or in two rows either side of it, the rows running east-west or north-south,
  whichever fits best: fewest rooms of a poor shape (as above), then the most wishes to touch,
  then the areas missed by least. In a row each room takes the length in proportion to its area
  asked, and the rows take the depth in proportion to their rooms' areas, so the outline is filled
  to its faces. With `sizes` each room keeps its area where its row has room for it, and the rest
  of the row is a spare room. An area alone is tried as rectangles from a square to
  `layoutLongest` times as long as wide, and the best kept.
- **A main space** (WRT-113): with no corridor in the brief and three rooms or more, a room whose
  area is at least that of all the others together (a shop's sales floor, a studio's main room) is
  the main space. It runs the outline's whole length and the other rooms stand in one row along
  it, each opening off it, and no hall is added; the answer says so. Without an outline the main
  space is the north row alone, the others the south row, no hall between.
- **What Grid adds is named in the plan's language** (WRT-113): the hall and a spare room take
  the plan's language, else the call's, else the one the brief's room names are plainly in
  (`Pasillo` in Spanish), and a plan with no language records it.
- **A room that must hold a turning circle** (WRT-113) is never drawn narrower than it: its
  wish's `diameter`, the largest `turning_circle` figure that covers it (by name, by use, or
  unscoped), else, for a room whose name says it is accessible (`Aseo accesible`, `Accessible
  WC`, `PMR`), Grid's own `useTurningCircle`. In a row the room is widened to it and the others
  give way in proportion. Ids drop accents: `Almacén` is `almacen`.
- **A footprint by one side** (WRT-113): a width or depth with the footprint's area gives the
  other side, the width east-west as stated; one side alone takes the other from the rooms'
  areas.
- **`module`** (with an outline, such as `0.91`): every wall between two rooms stands on a line of
  the module, counted from the outside walls' centre lines, and the rooms text starts with the
  module's grid line, so the grid is drawn and its modules counted
  ([rooms-first.md](rooms-first.md)). The hall is the fewest whole modules whose clear width is
  at least the hall Grid adds (`layoutHall`) or the corridor the brief names: on 0.91 m, two
  modules, 1.72 m clear. An outline that is not a whole number of modules leaves its last room
  off the module, and the answer says which way.
- The answer says the outline, the arrangement and which way the rows run, then each room's area
  asked and drawn, and the total; the rooms text follows it.

```text
First layout from the brief ("plan.brief.json"), in its footprint in an outline of 3.00 x 14.00 m to the outside faces (2.40 x 13.40 m, 32.16 m², inside the outside walls): 4 rooms in one row through its depth, with no hall, the rows running north-south. It places no door or window: add them to the rooms text.
```

### Big briefs: rows, wings and courts, and options side by side

A brief of more than `layoutRooms` rooms, up to `layoutWingRooms` (200), or one given
`arrangement` or `floors`, is laid out in bars (CMD-72): two rows of rooms along a corridor,
every room written with its corner (`at x,y`), so the bars meet at the inside wall's thickness.

- **`arrangement`**: `rows` (the default) stands bars side by side north to south, an open yard
  of `layoutYard` between two, joined at their west end by a spine corridor; of every count of
  bars, the squarest outline is kept. `wings` stands two, three or four bars round a central
  hall as wide as a bar. `court` stands a ring of rooms, a corridor ring inside it and, when one
  ring does not hold the rooms in less space, a ring of rooms facing the court, round an
  unroofed outdoor courtyard no narrower than `layoutYard`; the walls round the court are
  outside walls.
- **Depth**: every row is as deep as one depth: of the sides the brief asks, the one that keeps
  the most rooms' sizes, never less than the deepest room needs. A room given only an area keeps
  it at that depth (WRT-61's narrowest still holds). A room shallower than the row is made as
  deep as it, and named as a size not kept.
- **Filling**: the rooms fill the rows in the brief's order, each row up to its share of them.
  With `tidy` a row's end left over takes a spare room ("Spare 1") when one is at least
  `layoutNarrowest` wide, else a room of the row given only an area (else its last room) takes
  it up; with `sizes` the rows of bars end where their rooms end. A court always closes.
- **`floors`**: the rooms are dealt over that many floors in the brief's order, every floor on
  the frame of the first, so floors of alike rooms are drawn alike (and print once, below).
- The answer names everything Grid added (corridors, the central hall, spare rooms, the court),
  each size not kept (the first 24, then how many more) and the rooms text, or, past 24 lines,
  where it is in the data. It places no door, window or stair.
- **`options`** (2 to `layoutOptions`, 4): that many options of the brief, each its own
  arrangement (the one asked, else `rows`, then the others, then the first with the other
  shape), written into `<plan>-option-a.json` and on with the brief copied beside each, each
  change in that file's own log. The plan named is not changed. Option files there already are
  refused, before anything is written, unless `replace`.

The answer's `layout` adds `arrangement` (null for the two rows above), `floors`, `addedRooms`
(each `id`, `name` and `kind`: `corridor`, `hall`, `spare` or `court`) and `options` (null, or
each option's `file`, `arrangement`, `shape`, `outline`, `floors`, `rooms`, `notKept`, `met`,
`missed` and `missedLines`).

`grid_sheet layout=options` prints up to four options side by side on one A3 page, landscape,
at the largest usual scale every option fits its panel at: the files in `options`, else the
option files beside the plan. Each panel is an option's floors, floors alike drawn once as a
typical floor with how many, then the brief against it: how many lines are met and missed, the
person's own figures as measured and the lines it misses (as many as the panel holds, then how
many more). The title block carries the project with the site's name and address and the label.
It writes `<plan>-options.pdf`, `.svg` and `.png` into the exports folder beside the plan and
answers `options` (each `label`, `file`, `drawn`, `met`, `missed` and `notPrinted`).

