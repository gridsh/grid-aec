# The plan file

Read this when you write or change a plan file by hand, or need to know what a drawing check's
code means. Each section says what the plan may state; the list below names the codes each
section explains. Rooms text, the main way to write a plan, is in
[rooms-first.md](rooms-first.md); the figure behind each check is in
[tolerances.md](tolerances.md).

- [What a plan file may hold](#what-a-plan-file-may-hold)
- [What kind of building it is, and what each room is for](#what-kind-of-building-it-is-and-what-each-room-is-for): `plan/not-checked-sizes-for-building`, `plan/not-checked-escapes-for-building`, `floor/not-checked-sizes-for-building`, `floor/not-checked-escapes-for-building`, `plan/unknown-use`
- [Floor levels and heights](#floor-levels-and-heights): `plan/level-gap`, `plan/same-level`, `floor/empty-top`, `wall/above-storey`, `floor/wall-heights-differ`, `floor/height-past-next`, `floor/size-question`, `wall/same-space`, `wall/unknown-floor`, `room/unknown-floor`
- [A step inside a floor](#a-step-inside-a-floor): `room/offset-question`
- [A sloping floor](#a-sloping-floor): `room/spot-off-plane`, `room/spot-outside`
- [A raked floor, in rows](#a-raked-floor-in-rows): `room/rake-front`, `room/rake-deep`
- [Walls through floors, and floors that line up](#walls-through-floors-and-floors-that-line-up): `wall/through-floor`, `room/cross-floor`, `floor/out-of-line`, `floor/set-back`, `floor/split-level`, `floor/gap-under-slab`, `floor/walls-past-floor`, `floor/slab-in-storey`, `room/stair-shifted`, `room/lift-shifted`, `room/shaft-out-of-line`, `opening/floor-not-on-wall`
- [Stairs that join two floors](#stairs-that-join-two-floors): `stair/unknown-floor`, `stair/same-floor`, `stair/no-rise`, `stair/run-too-short`, `stair/too-few-risers`, `stair/duplicate-id`, `stair/end-in-no-room`, `stair/arc-ends-apart`, `stair/arc-too-tight`, `stair/going-short`, `stair/headroom-short`, `stair/steps-off-stride`, `stair/crosses-wall`, `stair/outside-rooms`, `room/stair-out-of-line`, `room/lift-out-of-line`, `floor/no-stair`
- [Slabs, roofs, ceilings and the ground](#slabs-roofs-ceilings-and-the-ground): `opening/below-ground`
- [Sloped roofs and ceilings](#sloped-roofs-and-ceilings): `opening/above-roof`, `floor/rooflight-misplaced`, `floor/dormers-not-drawn`, `floor/dormer-misplaced`, `floor/roof-part-misplaced`, `floor/vault-misplaced`, `floor/tower-misplaced`, `floor/roof-over-misplaced`, `floor/roof-not-drawn`, `wall/under-roof`, `opening/missing-wall`, `floor/loft-in-roof`, `floor/in-roof-below`
- [Chimneys, fascias and the facade's other parts](#chimneys-fascias-and-the-facades-other-parts): `floor/facade-part-misplaced`
- [A floor outline before the walls](#a-floor-outline-before-the-walls): `floor/past-outline`; massing, storeys, homes and parking spaces
- [Floor no room claims](#floor-no-room-claims): `floor/unclaimed`, `room/space-mismatch`, `room/not-enclosed`, `floor/spaces-unknown`
- [Rooms that overlap, and rooms inside rooms](#rooms-that-overlap-and-rooms-inside-rooms): `room/overlap`, `room/inside-no-host`, `room/overlap-unknown`, `floor/overlaps-unknown`
- [Zones inside one room](#zones-inside-one-room): `room/zone-not-in-room`
- [Flats and flat types](#flats-and-flat-types): `flat/unknown-room`, `flat/room-in-two`, `flat/unknown-type`, `flat/duplicate-id`, `flat/duplicate-type`, `flat/zone-without-room`
- [A way out that leads somewhere, and rooms to let](#a-way-out-that-leads-somewhere-and-rooms-to-let): `opening/into-closed-court`, `room/through-another-let`, `opening/door-out-above-ground`, `opening/between-levels`
- [Rooms with holes](#rooms-with-holes): `room/hole-outside`, `room/holes-overlap`, `room/unclosed`, `room/out-of-order`, `room/inside-out`
- [A curved wall](#a-curved-wall): `wall/arc-ends-apart`, `wall/arc-too-tight`
- [Ellipse and free-curve walls](#ellipse-and-free-curve-walls): `wall/curve-ends-apart`, `wall/curve-too-tight`, `wall/curve-not-drawn`
- [Opening patterns](#opening-patterns): `pattern/unknown-wall`, `pattern/does-not-fit`, `pattern/unknown-floor`, `pattern/no-wall-above`, `pattern/overlaps-opening`, `pattern/id-clash`
- [Fixtures](#fixtures): `item/unknown-kind`, `item/too-large`, `item/no-size`, `item/duplicate-id`, `item/unknown-floor`, `item/outside-rooms`, `item/into-wall`, `item/too-tall`, `item/blocks-doorway`, `item/blocks-window`, `opening/door-hits-item`
- [Columns and a structural grid](#columns-and-a-structural-grid): `plan/column-too-large`, `plan/column-duplicate-id`, `plan/column-unknown-floor`, `plan/column-through-floor`, `plan/grid-unknown-floor`
- [Parking bays and ramps](#parking-bays-and-ramps): `plan/bay-too-large`, `plan/bay-duplicate-id`, `plan/bay-unknown-floor`, `plan/bay-number-repeated`, `plan/bays-overlap`, `plan/bay-in-wall`, `plan/bay-on-column`, `plan/bay-blocks-doorway`, `plan/bay-in-room`, `plan/bay-outside-rooms`, `plan/ramp-too-large`, `plan/ramp-duplicate-id`, `plan/ramp-unknown-floor`, `plan/ramp-same-floor`, `plan/ramp-no-rise`, `plan/ramp-no-run`, `plan/ramp-unknown-point`, `plan/ramp-level-only-floor`, `plan/ramp-slope-differs`, `plan/ramp-past-centre`, `plan/ramp-very-steep`, `plan/ramp-profile-rise-differs`, `plan/ramp-profile-length-differs`, `plan/ramp-grade-change`, `plan/ramp-on-column`, `plan/ramp-through-wall`, `plan/ramp-under-bay`, `plan/ramp-headroom`, `plan/ramp-end-wall`, `plan/ramp-end-short`, `plan/ramp-end-overshoots`, `plan/ramp-end-off-centre`, `plan/ramp-wider-than-opening`, `plan/ramp-end-no-floor`
- [Volumetric modules](#volumetric-modules): `plan/module-too-large`, `plan/module-duplicate-id`, `plan/module-unknown-floor`, `plan/module-unknown-type`, `plan/module-no-inside`, `plan/modules-overlap`, `plan/module-joint-narrow`
- [Writing on the drawing, and the sketch layer](#writing-on-the-drawing-and-the-sketch-layer): `floor/sketch-drawn-only`, `plan/note-no-place`
- [Facts of your own, and room numbers](#facts-of-your-own-and-room-numbers): what a part may carry, and where it goes
- [Kinds of door and window, their handing and the part that opens](#kinds-of-door-and-window-their-handing-and-the-part-that-opens): `opening/wide-single-leaf`, `opening/kind-not-for-type`, `opening/part-too-large`, `floor/not-checked-door-swings`
- [Named wall, door and window types, and finishes](#named-wall-door-and-window-types-and-finishes): `type/unknown`, `type/duplicate-id`, `type/wrong-part`; materials, and the template an office keeps
- [Build-ups, layer by layer](#build-ups-layer-by-layer): `plan/build-up-unknown`, `plan/build-up-duplicate-id`, `plan/build-up-thickness`; what a wall, a slab and a roof are made of
- [Existing, demolished and new](#existing-demolished-and-new): `plan/read-after-work`, `opening/phase-wall`, `room/phase-wall`, `wall/replaces`, `wall/replaces-standing`; a fit-out on a base plan
- [Wall faults, each with its fix](#wall-faults-each-with-its-fix): `wall/short`, `wall/gap`, `wall/overrun`, `wall/duplicate`, `wall/line-on-wall`, `room/wall-listed-twice`, `wall/crosses-room`, `wall/stands-in-room`
- [Inside and outside walls](#inside-and-outside-walls): `wall/kind-differs`
- [A wall placed by its face](#a-wall-placed-by-its-face): a survey drawn from its own numbers, the thickness known or not
- [Lengths taped on site](#lengths-taped-on-site): `room/taped-differs`, `plan/taped-not-measured`
- [A trace image under the plan](#a-trace-image-under-the-plan): a scan, photo or sketch placed, scaled and drawn under a floor
- [North, front and where the building is](#north-front-and-where-the-building-is): `plan/front-not-said`, `plan/y-down`
- [Survey coordinates at a stored origin](#survey-coordinates-at-a-stored-origin): `plan/far-from-origin`
- [Where a value came from](#where-a-value-came-from): `plan/value-assumed`, `plan/mark-no-part`; a value left out stays not stated
- [Saved views, and the camera record](#saved-views-and-the-camera-record): a camera saved by name, as Grid sets it and as BCF writes it
- [What needs to be accessible](#what-needs-to-be-accessible): `plan/not-checked-access`
- [People are kept out of the plan](#people-are-kept-out-of-the-plan): who sits where, in a file of its own
- [How the format changes](#how-the-format-changes): what a new field may and may not do

## What a plan file may hold

Every field each part may hold is in the plan's JSON Schema, which the build writes beside the
command as `plan.schema.json` and the tool server serves as `grid://schema/plan` (CMD-7). It is
made from the schema Grid reads plans with, so it validates every plan Grid reads; it allows a
field Grid does not know, which Grid reads past and names (`plan/unknown-field`). Every property in it carries a `description` of what it means and
measures (MSG-46, `packages/floorplan/src/types/planDescriptions.ts`). Its five conventions,
each with a drawing, are in [conventions.md](conventions.md).

The command and the tool server read a plan file one way (`packages/cli/src/fs/textEncoding.ts`
and `packages/cli/src/command/planText.ts`). The file may be UTF-8, with or without a byte-order
mark, or UTF-16; anything else is refused with the first byte that is not UTF-8, so a Latin-1
file never reaches the exports with its letters turned into question marks. A file larger than
64 MB is refused before it is read. Then, before the schema:

| Text | At most | Also refused |
|---|---|---|
| a room, floor or stair name, a fixture's label, the plan's name or title, a note's or a sketch's text, a lowered zone's name, a saved view's name, a flat's or a flat type's name, a building's or a context shape's name, a column's label, a structural grid's name or a grid line's name, a ramp's name, an accepted choice's reason | 120 characters | line breaks of any kind, control characters, characters that change the direction text is shown in, characters that show nothing (a zero-width space, a word joiner, a soft hyphen, a byte-order mark inside the text, a Hangul filler, a tag character; the zero-width joiner and non-joiner stay, since scripts and emoji need them), and half of a character pair |
| an id: of a wall, room, opening, floor, stair, rooflight or opening pattern, a wall a room, an opening or a pattern names, a part's floor, the floors a stair joins or a pattern repeats on, the room a zone is part of, a flat's id, type and rooms, a flat type's id, a building's id and floors, a context shape's id and floor, a column's id, floor and `through`, a structural grid's id and floors, a parking bay's id, number and floor, a ramp's id and the floors it joins, an accepted choice's code and where | 64 characters | the same |
| the trace image's path, the base plan's path | 1,024 characters | the same |
| the place, `site.country` | 120 characters, and then a name or a code on Grid's list ([the place](#the-place)) | the same |
| the site's address and its own name, `site.address` and `site.name` (CNT-50) | 120 characters each | the same |
| a fact's name, or its value when it is text (CNT-9); a room's number | 120 characters; a number 64 | the same |
| a named type's id, and the type a wall, door, window or default names (CNT-15); a type's name, its material, a room's finish | 64 characters; 120 | the same |
| the wall types, door types or window types | 50,000 of each | |
| the facts one wall, opening, room or floor carries | 100 | |
| a thing on the site: its id; its label | 64 characters; 120 | the same |
| walls, rooms, openings, floors, items, stairs, opening patterns, annotations, sketch items, saved views, things on the site, taped lengths, flats, flat types, typical floors, unit types, buildings, context shapes, columns, structural grids, beams, slab spans, foundations, parking bays, ramps, module types, modules or accepted choices | 50,000 of each | |
| the floors one building lists | 50,000, and at least one | |
| the rooms one flat lists | 50,000, and at least one | |
| the floors one opening pattern repeats on | 200 | |
| the points of the site's boundary, of one of its things, of a floor's outline or of a context shape | 2,000 | |
| the points of one sketch line or shape, or of one lowered zone of a ceiling | 2,000 | |
| the lowered zones of one ceiling, the rooflights of one roof | 50,000 | |
| the walls a room lists | 2,000 | |

A refusal names the part and the limit (`rooms[0].name holds a line break (U+000A); it must be
one line`) and never repeats the text. Writing on the drawing and the facts of your own are not
refused (MSG-20): a note's or a sketch item's text, a fact's name or value, or the trace image's
path that breaks a rule here leaves out that note, sketch item, fact or trace image alone, with
one `plan/value-left-out` line at its place, and the rest of the plan is read. Markup in a name is allowed: it is drawn as text. The
ids in `grid check`'s drawing problems are quoted, and `grid_check` returns the rooms a finding
is about, by id and name, apart from its message.

## A fault stays where it is

A value Grid cannot read inside one part no longer refuses the whole plan (MSG-6). The plan is
read part by part with the format's own rules (`packages/floorplan/src/types/readParts.ts`), and
`grid check` gives one line for each part or value it could not read as written, by the part's
id (or its place, when it has no id that can be read) and its place in the file:

| What the file holds | What Grid does | Line |
|---|---|---|
| a number written as text (`"2.5"`, `"0.9 m"`), `"true"`, a word in other capitals (`"Exterior"`, `"Door"`, units `"M"`) | reads it as meant | `plan/read-as-meant` |
| a value a field can do without that cannot be read (a hinge `"left"`, a `null` thickness, units `"furlong"`) | uses the field's default, or reads it as not stated; a unit Grid has no word for is read as metres | `plan/value-left-out` |
| a room with no `name`, or one that is not text (`null`, a list) | reads the room with its id as its name, so it is drawn and measured by its id; a blank name (`""`) is read as written, and the drawing and the answers call that room by its id too (WRT-43) | `plan/value-left-out` |
| units `"mm"`, `"cm"`, `"ft"` or `"in"` | reads every length in that unit, and writes the plan back in metres when it changes it (see [Units](#units)) | `plan/read-as-meant` |
| a value the part needs that cannot be read (a negative offset, a missing start, an opening type `"gate"`) | leaves the part out, and the rooms and openings on a wall left out with it | `plan/part-left-out` |
| a wall's thickness or height, or an opening's sill, stated out of range or as a word; a wall's `face` that is not `left` or `right` | leaves the part out: a default would change what is drawn and measured | `plan/part-left-out` |
| `NaN`, `Infinity`, or a number with a decimal comma in an object (`"offset": 3,45`) | reads it as a value that is not there, and names it for what it is | as above |
| an entry of one of the plan's other lists that cannot be read (a sketch line with `from` and `to` where a line takes `points`, a note with too long a text, a stair) | leaves that entry out, each with its own line, and keeps the rest of the list (MSG-20) | `plan/value-left-out` |
| git's conflict markers | refuses the plan as an unfinished merge, with the line and what each side adds | `plan/unfinished-merge` |

Ids are unique across the whole plan. Of two parts that share an id, only the clash is left out
(`plan/id-clash`): the wall keeps its id, since rooms and openings name walls, so the rooms on it
are still measured. Two walls with one id are both left out (`plan/duplicate-id`), with an id to
rename one to. A blank id, and an id that differs from an earlier one only in capitals or spaces,
leave the part out (`plan/blank-id`, `plan/similar-id`). What is wrong at the plan's top level (a
version Grid does not read, `walls` that is not a list) still refuses the plan.

`grid check`, `draw`, `export`, `describe` and the reading tools read a plan this way. `grid tidy`,
`grid write` and the tools that change the plan write it back, so they read it whole and refuse a
plan with anything left out, naming the first. The record's codes are in
[the result contract](result-contract.md).

## What kind of building it is, and what each room is for

A plan may say what kind of building it is with `building`, and a floor may say otherwise for
itself with its own `building`: the shop on the ground floor of a block of flats (CNT-5). Both
are optional; unstated, a floor is the plan's kind, and a plan that says nothing is read and
checked as before.

```json
{ "version": "1", "building": "home", "floors": [{ "id": "ground", "name": "Ground floor", "level": 0, "building": "shop" }, …] }
```

| `building` | What it is |
|---|---|
| `home` | a house or a flat people live in |
| `office` | an office |
| `shop` | a shop |
| `food` | a café, restaurant or bar |
| `hotel` | a hotel or hostel |
| `school` | a school |
| `health` | a health building, such as a clinic |
| `sport` | a sports building |
| `assembly` | a building people gather in, such as a hall |
| `industry` | a workshop or factory |
| `warehouse` | a warehouse |
| `parking` | a car park |
| `vessel` | a ship or boat |
| `other` | another kind of building |

A check that applies a figure runs only in the kinds of building its figures were read for, or
where the plan does not say. Every figure Grid carries today was read for homes, so the room-size
and escape checks run on a floor that is a `home` or says nothing, and on no other: their rooms
are skipped (`not_for_building`), and one line says so. It is about the whole plan when the
plan's own kind is the reason on every floor (`plan/not-checked-sizes-for-building`,
`plan/not-checked-escapes-for-building`), and about the floor otherwise
(`floor/not-checked-sizes-for-building`, `floor/not-checked-escapes-for-building`). Each check in
the record's `coverage` says the uses it looks at and the kinds of building it runs in. A floor
the plan says is a home gets the figure checks, and their notes say the plan says it is a home.

Where the plan does not say, one thing holds the figures back. A bedroom, living or dining room
named as no home's room is (a bed bay, an ICU, HDU or UCI room, a ward, an isolation or patient
room, triage or resuscitation) makes the check ask what the building is
(`plan/not-checked-building-kind`). Until the plan, or the floor, states a kind, neither figure
check runs on a floor that states none (`kind_not_said`), nothing is asked about homes, and every
change's answer asks again. A home with such a room says `building home` and is read as before.

A room says what it is for with `use`, one of 27:

| Group | Uses |
|---|---|
| A home | `bedroom`, `living`, `dining`, `kitchen`, `bathroom`, `toilet`, `utility`, `study` |
| Work, trade, learning, care, sport | `office`, `meeting`, `reception`, `retail`, `classroom`, `treatment`, `waiting`, `sport`, `changing`, `staff`, `worship`, `assembly` |
| Moving about | `corridor`, `stair`, `lift` |
| Services | `storage`, `plant`, `parking` |
| Anything else | `other` |

The person's own word for a room is its `name`: "Pooja room", "Bryggers", "Open office (12
desks)". A use is read whatever its capitals, and a word that plainly means a use is read as it
(`USE_WORDS` in `packages/floorplan/src/types/floorplan.ts`): `WC` is `toilet`, `staff room` is
`staff`, `warehouse` is `storage`, `bryggers` is `utility`, `pooja room` is `worship`. No English
word is read as `bedroom`, `living` or `dining`, the uses the figure checks look at, so a room comes
under them only by its author's choice (a use's own name in another language, `dormitorio`,
`Schlafzimmer`, `卧室`, is that choice made in the author's words, see [Units](#units)): `lounge` and `living room` give a `plan/unknown-use`
line that suggests `living`. A word that means two things (`hall`, `studio`) is not read either.
Any other word is read as no use stated, with a line that names it.

A room may also say:

| Field | What it states |
|---|---|
| `tenure` | Who it is for: `private` (one household's or one tenant's own), `shared` (some households' or tenants', not all), `common` (the building's, for everyone in it, such as the stair or the bin store) or `commercial` (let or run as a business) |
| `roomType` | The firm's own type for the room, as its room data sheets name it ("B2 double bedroom"), beside the fixed use. At most 120 characters, one line. Grid keeps it and reads nothing from it |
| `conditioned` | `true` when the room is heated or cooled, `false` when it is not: whether it is in the living area under air ([areas.md](areas.md#living-area-under-air-and-total-under-roof)). Unstated, a room is conditioned unless its use is `parking`. Read as nothing on outdoor space, a void or a zone, which follows its room. Rooms text writes `conditioned` or `unconditioned` on a room line |
| `liftCar` | LVL-41: on a room used as a `lift`, its car as the person states it, in metres: `width` (inside, across its door), `depth`, and optionally `door` (the car door's clear width, no wider than the car) and `landingDoor` (the landing doors' clear width, taken where the plan draws a doorless opening into the shaft). Any room of the shaft may state it; when two state different cars, the least of each figure is taken. `grid_measure what=access` says it on every way through the lift and the brief's `lift_car` is set against it. Grid holds no car size of its own. `grid_set` sets it; rooms text has no line for it yet, so a plan with one reads back with that floor in Grid's own terms |

One check reads `tenure`: a room to let is left through the common parts ([a way out that leads
somewhere](#a-way-out-that-leads-somewhere-and-rooms-to-let)). No check reads `roomType`. Rooms text writes all of these: `building office`,
`floor ground "Ground floor" building shop`, and `tenure common` and `type "B2"` on a room line
([rooms-first.md](rooms-first.md)).

## Units

The plan file stores metres, always (WRT-7). The person's own units are read and written at
the edge, chosen per person:

- **Reading.** Every length a tool or `grid edit` takes is a number in metres, or text with its
  unit: `3.81`, `3.81 m`, `381 cm`, `3810 mm`, `12'6"`, `12' 6"`, `12'-6"`, `12 ft 6 in`, `150"`,
  `6 1/2"`, `23'-7 1/2"`, `23'7-1/2"`, `7½"` (WRT-103), and in shaku or ken (ARE-109): `9 shaku`, `9shaku`, `9尺`, `3 ken`, `3間` (a shaku is
  10/33 m, a ken six shaku). With the call's `decimal` set to `comma` (`--decimal comma`), `3,81` is 3.81 m; without
  it, `3,81` is refused with one line that names the decimal comma. A length past Grid's largest,
  or text Grid cannot read, is refused in words, by the argument's name. A plan file that states
  `"units": "mm"` (or `cm`, `ft`, `in`) is read in that unit and written back in metres.
- **Rooms text.** A plain number is metres, unless the display line is not metres and says what
  a plain number is with `numbers` (`display ft-in numbers ft`); a length may carry its unit in
  one word, with no space: `360cm`, `12ft`, `12ft6in`, `12'6"` ([rooms first](rooms-first.md)).
- **Writing.** A plan may say how its person reads lengths, in `display`. It changes no stored
  number. Rooms text sets it with a `display` line (`display ft-in precision 3`), and the
  read-back writes that line again:

  ```json
  "display": { "length": "ft-in", "area": "ft2", "decimal": "point", "precision": 0 }
  ```

  | Field | Takes | Left out |
  |---|---|---|
  | `length` | `m`, `cm`, `mm` or `ft-in` | `m` |
  | `area` | `m2`, `ft2`, `tsubo` (a ken square, 400/121 m²) or `jo` (one mat's floor, by `mat`) | `ft2` with `ft-in`, else `m2` |
  | `mat` | the mat a jo is counted by (ARE-109): `kyoma` (1.91 × 0.955 m), `chukyoma` (1.82 × 0.91 m), `edoma` (1.76 × 0.88 m), `danchi` (1.70 × 0.85 m), `listing` (1.62 m², as Japanese property listings count a jo), or the square metres one mat covers | none: a jo with no mat is read as `m2` |
  | `decimal` | `point` (2.40) or `comma` (2,40) | the language's: `comma` for `es`, else `point` |
  | `language` | any language, as a BCP-47 tag (`en`, `es`, `de`, `pt-BR`): the language Grid writes its own words in (MSG-11, MSG-24, [Languages](languages.md)) | `en` |
  | `words` | the plan's own words for Grid's keys, per language (C32, [below](#grids-words-in-another-language)) | none |
  | `precision` | decimals shown, 0 to 5; in feet and inches, the inch in 2^n parts (0 whole inches, 3 eighths) | 2 for m, 1 for cm, 0 for mm and ft-in |

  A call's `units` and `decimal` (`--units`, `--decimal` on `grid draw`) win over the plan's
  `display`. ARE-109: a call's `units` may also be `shaku` or `ken` (lengths in them, areas in
  tsubo), or `tsubo` or `jo` (areas only, `jo` by the plan's `mat`, the plan's own lengths); the
  plan's own `length` stays one of the four above, as rooms text reads it. An answer writes an
  area in tsubo or jo with its square metres beside it, as `47.7 jo (78.96 m²)`; a room's label
  writes `12.3 jo`, and a drawing for people adds the square metres. In feet and inches a length is written `12'-6"` and a sill `48"`; in millimetres,
  `2860`. The drawing's room areas and dimensions, and the figures of `grid_areas`,
  `grid_takeoff`, `grid_schedule`, `grid_measure` and `grid_view`, and the sheet's figures,
  tables and drawings, follow the display. The check's report and the edit answers are still in
  metres; the check's report and the sheet follow its language and decimal mark (MSG-11). The
  exports stay in metres and say so in the file, as DXF, IFC and glTF expect. A room's `use` may
  be written by its label in a language Grid writes (`dormitorio` is `bedroom`), or by a word for
  it in Spanish, German, French or Chinese (MSG-22, `USE_WORDS_BY_LANGUAGE` in
  `packages/floorplan/src/messages/uses.ts`: `cocineta`, `Flur`, `chambre`, `卧室`); its `name` is
  never translated. A `language` with a region (`es-MX`, `es-ES`) is read as its language. A plan
  with no `floors` stands on one floor Grid names in its language: "Ground floor", "Planta baja".

## Grid's words in another language

Grid ships its words in English and Spanish, and a draft in part in Simplified Chinese, German, French and Japanese. For any other language the plan keeps its own words
(MSG-24, C32), which the agent writes with `grid_words`; nobody writes a translation file:

```json
"display": {
  "language": "de",
  "decimal": "comma",
  "words": { "de": { "label": "Allgemeine Hinweise, nicht Ihre örtlichen Vorschriften", "join.and": " und " } }
}
```

- `words` maps a language, as its primary subtag in lower case (`de`, `pt`, `zh`, never `en`), to
  a map from a key of Grid's messages to its wording, with exactly the English key's placeholders
  (`{size}`), on one line.
- Grid writes a key in a language from the plan's word, else from the file it ships for the
  language, else in English. A word the reader cannot take (a key Grid does not have, a placeholder
  that differs from the English key's, a line break) is left out alone, with a reading line at its
  place (`display.words.de.<key>`), and the English is said.
- The decimal mark is the display's `decimal` (a point for a language Grid ships no file for),
  never the words'. Room names and floor names are the person's own and never words.

## Floor levels and heights

A floor in the plan's `floors` list has a `level`, which only orders the floors (0 the ground
floor, 1 the one above, -1 a basement, 0.5 a half level between). Where a floor stands and how
high it is may be stated apart from that order, in metres. All three are optional:

| Field | What it states |
|---|---|
| `elevation` | Where the top of the floor's slab stands, above the ground floor's floor level (0) |
| `height` | The floor's clear height. A solid wall on it that states no height of its own takes it |
| `slab` | The thickness of the slab the floor stands on (0.25 m when not stated) |

A floor that states nothing stands where it always did: its height is its tallest wall, and it
stands on the floor below it, one slab higher. A wall that stands to the top of a room it bounds
that states its height (LVL-26: a cinema raised past its storey, a duct stopped under it) is that
room's and sets no storey height, unless every wall of the floor is a room's; the flat roof steps
up over such a room to its top, where its ceiling is. Each part of a floor with nothing above it is
roofed on that floor's own walls ([Slabs, roofs, ceilings and the ground](#slabs-roofs-ceilings-and-the-ground));
the building's box, which the 3D view frames, still ends on the highest storey top, whichever floor
that is on, so a loft stated inside a taller storey does not shrink it. The 3D view, the IFC export
and the sheet all read the floors' heights from this one rule.

A floor's floor-to-floor is the distance from its level to the level of the floor over it in its
building, and the top floor's to the top of its roof slab, so a building's height is its floors'
floor-to-floor summed (LVL-24). The floor over it is the nearest floor up that stands over the same
footprint, the two outlines sharing more than a quarter of the smaller one (`sameFootprintShare`,
ARE-76): in a split-level house the street floor's floor-to-floor runs to the bedroom floor over
it, never to the garden floor half a level up beside it. A floor whose outline cannot be worked
out stands under the next level, as before.

Storeys are counted per building (ARE-76). A level whose floors stand inside the clear height of a
lower storey of their building, such as a half level or a mezzanine, is a split level of that
storey and no storey of its own, by where the floors stand whatever numbers their levels. A plan's
storey count is the most of any one building's, so a row of six two-storey split-level houses has
two storeys, each house two with two split levels. A building's height is measured from its own
ground: its `pad`; on a sloping site the lowest ground under its own walls; on one stated
`site.ground`, the site's ground lies under the lowest of the buildings' ground floors and a
building whose ground floor stands higher stands on ground as much higher, so each house up a
street is measured from its own pavement (`from: "under"` in `grid_areas`). A building that stands
otherwise states its `pad`.

The plan holds no field for a floor-to-floor: it is the difference of two
floors' `elevation`, which is how `grid_set_levels` writes it. Given a floor-to-floor for every
floor, one building's or the floors listed, it keeps the lowest floor at or above level 0 where it
stands, stands each floor over it its floor-to-floor over the one under it (and each basement its
floor-to-floor under the one over it), and gives each floor set the floor-to-floor less the slab
over it as its `height`, so its walls meet that slab; a ceiling under the slab is the rooms'
`height`. Its answer, and the answer to writing a plan of more than one level, lists each floor's
level, floor-to-floor and clear height, and the building's height with the datum it is measured
from: the ground floor's floor level, the site's ground or a building's pad.

The drawing's checks ask about levels that do not add up, as warnings: a missing level
(`plan/level-gap`; a plan of one floor alone, on level 3 say, is one floor of an existing building
and is not reported), two floors at one level one over the other (`plan/same-level`), an empty top floor
that still counts as a storey (`floor/empty-top`), a wall taller than the height its floor states
(`wall/above-storey`; not a wall that stands to the top of a room it bounds that states its height,
LVL-26), a wall of one floor that rises past the level of a floor above it where a wall of that
floor stands in the same place, so one wall is counted on two floors (`wall/same-space`), walls a storey high (at least `storeyLowest`) that state another height of
their own than the one their floor states, said once for the floor with which won: each wall stands
at its own, and the floor's stacks the storey (`floor/wall-heights-differ`), a clear height that
with the slab of the floor over it runs past that floor's level, a floor-to-floor written as the
height (`floor/height-past-next`; walls that rise past it are said as `floor/walls-past-floor`
instead), and a floor height far outside a storey's (`floor/size-question`): higher
than a wall is asked about, or lower than a storey a person stands in (`storeyLowest`, 2 m, Grid's
own size). A floor with another floor over it that states no height is asked about when its
tallest wall, which then sets its storey, is lower than that (the top floor is not: its low walls
may be a loft's); a floor under a roof of its own is
asked about only below `wallLowest`, since a loft's eaves may be that low (LVL-18). A wall
or room on a floor id the plan does not know is an error and is left out, with the nearest id the
plan has (`wall/unknown-floor`, `room/unknown-floor`); with no floor list, only an id spelt like
one more of the plan uses counts as unknown. A door to the outside on a floor more than 2 m above
the ground is named by the plan checks and is never a way out.

## A step inside a floor

A room's floor may stand a little above or below its storey's: a genkan a step down from the
hall, a sunken wet area, a raised stage. The room says so with `floorOffset`, in metres from its
storey's floor level, positive up and negative down. Unstated, the room stands on the storey's
floor.

```json
{ "id": "genkan", "name": "Genkan", "boundary": ["s", "x", "n", "w"], "floorOffset": -0.18 }
```

A platform that covers part of a room, such as a stage, a raised stand floor or a loading dock,
is a room inside that room (`"inside": true`), edged with dividing lines and with its own
`floorOffset`. It is floor, not a wall: its area is counted at its own level and taken off the
room around it.

Where two rooms at different levels meet, the 2D drawing shows the step as a solid line: across
each door or doorless opening between them, on the lower room's face of the wall, and over a
dividing line between them. A window gets none. Beside it, once for each pair of rooms, at the
middle of their longest step, stands a level mark: a small triangle and the figure, `−0.15` or
`+0.60`, in the room further off its storey's floor (the genkan, the stage) and in the drawing's
display. `grid describe` says the step on both rooms' lines ("Its floor is 150 mm below Hall's.";
`step:hall-0.15` for an agent), and `grid_write_rooms` lists every step after writing. In 3D, in the OBJ and glTF files and in the IFC
file, the room's floor and space stand at its own level, and a raised room is solid down to the
storey's floor. A room set more than 1.5 m off its storey, or raised to the height its floor
states, is asked about (`room/offset-question`): so far off, it is more likely a floor of its own.

## A sloping floor

A room's floor may slope a little: a wet room falling to its drain, an old floor that has
settled, a fall to a door onto a terrace. The room states spot levels on its floor,
`spotLevels`, two or more, each a point of the plan and its level in metres above (positive) or
below (negative) the room's own floor level, its storey's floor and any `floorOffset`.

```json
{ "id": "shower", "name": "Shower room", "boundary": ["s", "x", "n", "w"],
  "spotLevels": [{ "at": [1.45, 1.45], "level": 0, "label": "door" }, { "at": [0.5, 1], "level": -0.04 }, { "at": [0.5, 2], "level": -0.04 }] }
```

Grid takes the one even plane that fits the spots best; spots along one line leave the floor
level across that line. The floor's level at each door or doorless opening is the plane's at the
middle of the way through, so a floor that falls away from a door at its neighbour's level has no
step there, and the access measure counts none; where the two floors do differ at the door, the
step is drawn and counted as in [A step inside a floor](#a-step-inside-a-floor). The ceiling is
not moved: it stays level at the room's floor level and its height, so the room is lower over the
highest part of its floor, and `grid describe` says the fall and the height under the ceiling at
both ends ("Its floor falls 40 mm across it, under a level ceiling 2.36 to 2.4 m above it.";
`fall:0.04` for an agent). Spots that lie on no one plane by more than 5 mm (`sameFloorLevel`)
are said with the furthest one (`room/spot-off-plane`); a spot outside the room's outline is said
too (`room/spot-outside`), and one on its edge, at a door, is inside. The 2D and 3D pictures draw
the floor at the room's own level; rooms text does not write spot levels yet, so they are set on
the plan file (`grid_set`).

## A raked floor, in rows

A room's floor may rise in rows: a lecture hall, a small cinema, tiered seating. The room says so
with `rake`, and stays one room, measured, named and checked as one, instead of a room a row.

```json
{ "id": "hall", "name": "Lecture hall", "boundary": ["hall-s", "hall-e", "hall-n", "hall-w"],
  "rake": { "front": "hall-s", "rows": 8, "rowDepth": 0.9, "rise": 0.15, "start": 2 } }
```

- `front`: one of the room's walls. The rows run along it, the first nearest it.
- `rows`: how many rows, a whole number.
- `rowDepth`: how deep each row is, in metres, square to the front wall.
- `rise`: how much each row stands above the one in front, in metres.
- `start` (optional): the flat floor between the front wall's face and the first row, in metres.

The first row stands on the room's floor (its `floorOffset`, if it states one), each row behind it
one `rise` higher, and the floor behind the last row stays at the last row's level. A curved
front wall is read by its chord. The 2D drawing draws the front edge of each row that steps up as
a step; the section cuts the rows as a solid stair from the room's floor;
the 3D view, the OBJ and glTF files stand each row as a block; furniture whose middle stands on a
row stands at its level; and `grid_measure what=seats` gives each row's level, depth and width,
the seats on it and the seats its width has room for. A front that is not one of the room's walls
is named (`room/rake-front`) and its rows are not drawn; rows that reach past the room's back wall
are named (`room/rake-deep`) and drawn only as far as the room goes.

## Walls through floors, and floors that line up

A wall stands on one floor. It may also rise through the floors above it: `through` names the
highest floor it rises through, and it stands on its own floor and on every floor between, in the
order of `level`. It is one wall, shared by those floors: a room on any of them may list it, and
one edit moves it on all of them. Its `height` is how high it stands above the `through` floor's
level, as a wall of that floor would (left out, it takes that floor's `height`); below that it runs
up through every floor and slab between. A stair hall's wall, a double-height shopfront and a wall
rising past a mezzanine are written this way. Of the floors between, it stands only on those that
stand over its own floor, floor under floor (LVL-42): of split half-decks drawn as half floors, the
halves it serves, never the other half beside them. A floor stands over another when the boxes
round their own walls' centre lines (and their stated outlines) overlap by more than 0.05 m
(`stackShift`) and the thickest wall of either, each way; the two halves of a split level meet at
the wall between them and neither is over the other. A floor with no wall or outline of its own is
taken to stand over every floor, and two halves that interlock as an L, whose boxes overlap, are
read as one over the other, as before.

```json
{ "id": "g-n", "start": [8, 6], "end": [0, 6], "thickness": 0.3, "kind": "exterior", "height": 2.7, "floor": "ground", "through": "first" }
```

An opening in such a wall states its sill and height from the wall's own floor, as every opening
does, and may reach as high as the wall rises. The lab's stair window from 0.9 to 5.4 m is one
window: `"sill": 0.9, "height": 4.5` in the wall above, which rises 5.65 m (the ground floor's
2.70 m, its 0.25 m slab and the first floor's 2.70 m). A window that lies on the first floor only
states its sill from the ground floor too (3.85 m for a sill 0.90 m above the first floor). Two
openings one over the other in such a wall are not an overlap.

An opening may instead name its floor (LVL-38): `floor`, one of the floors its wall stands on, and
its sill is then measured from that floor's level, as a door of that floor would be. A lift core
written once from the ground floor to the roof holds a door on each floor this way, and each door
keeps to its floor when the floors' levels change:

```json
{ "id": "lift-5", "wall": "core-s", "type": "door", "offset": 1, "width": 1, "height": 2.1, "floor": "f5" }
```

An opening pattern on such a wall (`patterns`) puts one copy on each floor of its `floors` that the
wall stands on, on the same wall, at that floor's level, so `"floors": ["f1", "f2", "f3"]` gives a
door on every floor of the core; floors above the wall's top still go onto the wall in the same
line. `grid_add_opening` given a room on a floor above the wall's own names that floor itself, and
counts only the openings at that height as in the way. An opening whose `floor` its wall does not
stand on is read from the wall's own floor and said (`opening/floor-not-on-wall`, a warning), with
the floors the wall does stand on. `floor` is optional and never defaulted (version 1).

Each floor's plan draws the stretch of the wall that stands on it and the part of each opening that
lies there, as a wall of that floor: the stair window is drawn as a window on both floors. The 3D
view, the OBJ and glTF files and the IFC file raise the wall once, from its own floor to its top,
with each opening whole, so the IFC holds one wall and one window on the ground floor's storey. A
section cuts it once, whole, and the slab between the floors stops at its openings. The storeys
stand where they would with a wall of each floor: the wall counts toward the height of the floor it
rises through. A `through` that names a floor the plan does not have, or one not above the wall's
own, is said (`wall/through-floor`, a warning), and the wall stands on its own floor only. A room
that lists a wall of another floor that does not rise through its own is still an error and is left
out (`room/cross-floor`).

Floors are drawn one over the other, each with its own walls, so widening one floor leaves the one
above where it was (lab E-9). The drawing's checks set each floor's outline, as its walls draw it,
against the floors below it: where it reaches past them, or sits back from them, by more
than 0.05 m (`stackShift`) and half the thickest wall that stretch runs along (walls of different
thickness on one axis have their faces that far apart), it says so, with the side, by how much and the box
of each stretch (`floor/out-of-line`, a warning). A floor that lies wholly inside the floors
below, such as a mezzanine, a part upper floor or the floor over a single-storey extension, is a
part floor instead: it is said once, with each side it sits back on and how far, the sides it
lines up with and where it and the floor below stand (`floor/set-back`, a warning, LVL-10).

The floors below a floor are those of its own building (each building in `buildings`, and the
floors no building names together) that stand lower, by their floor levels when a floor states its
`elevation` (else by `level`), and that lie under its outline by more than a wall they share:
the two halves of a split level overlap by the wall between them, and neither is under the other.
A floor covered by a nearer one is left out, so a floor over a ground floor over a basement is set
against the ground floor (LVL-11). A floor with nothing under it that stands a half level up beside
a lower floor of its building, less than that floor's clear height above it, is a split level: the
plan's split levels are said once, each half level with how far up it stands and on which side of
the floor it steps from (`floor/split-level`, a warning), never as a floor that reaches past the
floor below. A floor with nothing under it that is no half level, such as one drawn a storey up
beside the floor below by mistake, is set against the floors of its building at the nearest level
below it, and said to be out of line.

Under another floor a storey's top is that floor's slab (VEW-33). Each floor under another, as the
pairs above find them, has its tallest drawn wall set against the underside of the upper floor's
slab (its `slab`, else 0.25 m), by the floors' levels: walls that stop short of it by more than
0.005 m (`sameFloorLevel`) leave a gap (`floor/gap-under-slab`, a warning), and walls that rise
past the upper floor's level stand in the storey above it (`floor/walls-past-floor`, a warning).
Walls that run into the slab and stop in it are not said, since writing each storey's walls floor
to floor, slab included, is a common way to state heights. A floor marked `"overhang": "meant"` is
still set against them: that mark is about outlines. Sections and facades draw no gap: a wall at
its storey's full height (its floor's tallest, or one whose height nothing states) that stops
short of the slab of a floor over it, or of the flat roof Grid lays over it, is drawn up to it,
and the section lists the walls it raised and marks the strip it added. A lower wall, such as a
dwarf wall or a parapet, keeps its own top.

A floor whose elevation puts its slab inside the height of a storey below it is said too
(LVL-40). Each floor's slab (its outline less its voids, at its floor level, its `slab` else
0.25 m thick) is set against the rooms of every lower floor of its building: a room it overlaps
on plan by more than `stackShift` across, whose top (its floor, its `floorOffset` and its stated
`height`, else its storey's clear height) passes the upper floor's level by more than
`sameFloorLevel`, stands under it with only the clear height left between its floor and the slab's
underside. One warning on the upper floor names both floors, where the slab stands and each such
room with what is left and what it would have had (`floor/slab-in-storey`). Voids, open-air
outdoor space and stair and lift rooms are left out; walls stated floor to floor, into the slab,
are not said. A section draws such a room up to the slab and labels it with the height left,
listing it under the drawing. A mezzanine over part of a tall room is said the same way: the room
has only that height under it.

A room used as a stair, or a lift shaft, that
lies over the one below enough to join it but is moved from it by more than 0.05 m is said too,
with which way, how far and where both stand (`room/stair-shifted`, `room/lift-shifted`). A lift
shaft is the same on every floor, so one whose sides stand off the one below's is said even when it
is not moved as a whole. An overhang, a set-back or a moved stair is often meant: a floor or a
room that states `"overhang": "meant"` is not asked about.

A room used as a `shaft` (a riser, a duct or a chase) is held to the shaft below it the same way, sides
and all (`room/shaft-out-of-line`): a duct that stands 0.9 m off the one below is said. A shaft that
lies over none below is paired with the one on the floor below that is left, nearest first. A shaft
on one floor and none on the next is a run that starts or ends there, and nothing is said. A shaft
joins no floors and is never a way out.

```json
{ "id": "first", "name": "First floor", "level": 1, "overhang": "meant" }
```

`through` and `overhang` are optional and never defaulted (version 1). Rooms text writes rooms
that rise through floors (`through <floor>` on a room line) as a room and its walls on each floor,
stacked, not as walls through floors.

## Stairs that join two floors

A stair is stated once, in the plan's `stairs` list, across the two floors it joins. The plan
says what is meant and Grid works out the rest. Rooms text writes it in a line of its own,
`stair s1 from ground to first in hall, 0.9 wide, straight, runs north`, and the tools
`grid_add_stair` and `grid_change_stair` write the same (LVL-21,
[rooms-first.md](rooms-first.md#the-whole-grammar)); in the file it is:

```json
{ "id": "s1", "name": "Main stair", "from": "ground", "to": "first", "width": 0.9, "run": [[0.6, 0.6], [0.6, 3.4]] }
```

| Field | What it states |
|---|---|
| `from`, `to` | The floor the walking line starts on and the floor it ends on. Either may be the higher |
| `width` | The width of the flight, in metres |
| `run` | The walking line, down the middle of the flight: from the stair's edge on `from` to its edge on `to`. Each point between is a turn, with a square landing as wide as the flight. A straight stair may give its two ends as `start` and `end` instead |
| `risers` | Optional: how many risers, when the design has chosen. Unstated, Grid takes the number that brings twice the riser plus the going nearest 0.63 m |
| `arc` | Optional (LVL-35): a curved or spiral stair. `centre` is the middle of its circle and `sweep` the angle its walking line turns through round it from `run`'s first point to its second, in degrees, counter-clockwise positive, never 0 and at most 1080 (three whole turns) either way. Its `run` has two points, one place twice for a whole turn; the radius of its walking line is the distance from the centre to the first |
| `kind` | Optional (LVL-35): `stair` (unstated), `ladder` or `escalator`; LVL-54: `inclined-lift` or `stair-lift`. Each is laid out as a stair is and joins its floors for the way-out check and routes. A ladder is drawn as its stiles and rungs with no walking line, each rung a bar 0.05 m deep in a section and in 3D (`ladderRung`); an escalator as its steps between two handrails, on a truss 1 m deep (`escalatorTruss`). Only a stair is asked about its going. An inclined lift is a car on a track up a slope between its two floors: a lift, so never a way out and never asked about its going, drawn as its outline, two rails and its car at its foot, cut in a section as a smooth track 0.3 m deep under its slope (`inclinedLiftTrack`); Grid counts it among the plan's lifts. A stair-lift is a stair of treads with a chair on a rail along one side, drawn with its rail, and a stair in every other way |
| `name` | Optional |

A curved stair is one flight round its centre, with no landing: its riser lines run square to the
walking line, towards the centre, its going is measured on the walking line, and its outline is the
part of a ring as wide as the stair (the whole ring for a turn or more). The plan draws its treads
along their arcs, with the break line across the tread the plan's cut falls on; a section cuts each
tread where it lies; 3D builds each tread as a wedge, and the IFC file names it a curved or a
spiral stair. One whose head is not where the sweep takes its foot (`stair/arc-ends-apart`, which
names where that is) or whose walking line is less than half its width from the centre
(`stair/arc-too-tight`) is left out.

```json
{ "id": "sp", "from": "ground", "to": "first", "width": 0.9, "run": [[3.2, 2], [3.2, 2]], "arc": { "centre": [2, 2], "sweep": 360 } }
```

From the two floors' levels (and the floor offset of the rooms the stair starts and ends in),
Grid works out the rise, the number of risers and their height, the going and the pitch, and
which room the stair leaves from and arrives in (`planStairs`). For the stair above: a 2.95 m
rise in 14 risers of 0.211 m, treads of 0.215 m. `grid describe` says them. The 2D drawing
shows the stair on both floors, with a line at every riser and its walking line ending in an
arrow pointing up. On the floor it rises from, the plan is cut 1.2 m above the floor
(`planCutHeight`): the stair is solid up to where its flight reaches that height, a break line
crosses it there, and the rest is dashed; on the floor it arrives on it is drawn whole (SHT-11).
3D, the OBJ and glTF files and the IFC file (an `IfcStair` of `IfcStairFlight`s and landing
slabs) draw a block per tread. The stair adds no floor of its own: its area is counted once, in
the rooms it stands in. Rooms used as a stair on floor after floor, one over the other, are
counted once too, on the floor the stair rises from ([areas.md](areas.md)). Nothing here judges a
riser, a going or a width against a code. A going on the walking line shallower than Grid's own
least drawn going, 0.15 m (`stairGoingLeast`, Grid's own size, not a code figure), is worth a look
(`stair/going-short`, a warning): treads that short are a ladder or an escalator drawn as a stair,
or a walking line drawn too short for its rise.

A stair that states its risers is asked about them (`stair/steps-off-stride`, a warning) when
twice its riser plus its going is further than 0.12 m (`stairStrideOff`, Grid's own size, not a
code figure) from the stride (`stairStepLength`) Grid chooses the risers of an unstated stair by:
13 risers of 0.12 m is a stair drawn for another rise. A ladder or an escalator is never asked.
Its walking line is also followed on plan, every 0.05 m: a stretch inside the solid body of a
wall of the floor it climbs from, where the wall has no opening (`stair/crosses-wall`), and a
stretch in no room of either floor it joins and in no wall's body (`stair/outside-rooms`, open
air) are each worth a look. Both are warnings: the stair stays in every view.

The headroom over a flight is read along its nosings (LVL-49): the clear height from each nosing
up to the slab of a floor that is not open over the flight, or to the underside of another flight
or landing over it. Less than 2 m (`stairHeadroomLeast`, Grid's own size, not a code figure) is
worth a look (`stair/headroom-short`, a warning) that names the slab's floor or the stair above: a
stair that climbs through a floor it does not open, or a loft stair that starts over the top treads
of the one below. A roof over a stair is not asked.

The way-out check follows routes up and down the stair, so an upper floor or a basement is
checked through it down to a door. Rooms used as a stair on neighbouring floors that lie one over
the other (sharing at least half of the smaller one) are taken as a stair too, as agents already
draw them; where both floors have stair rooms and none lies over another, they are named as out
of line (`stair_out_of_line`), and so are lift shafts (rooms used as a `lift`,
`lift_out_of_line`). A floor's stair rooms and shafts are set against those on the floors it
stands over (LVL-42, as walls through floors read it above): the nearest lower level holding a
floor under it, so each of split half-decks is set against the same half below and never against
the other half beside it, and a floor with no floor under it, such as the lower half of a split
level, is set against none. A lift shaft is drawn with a cross in it, corner to corner, on every floor
(SHT-11). A lift is never taken as a way out. LVL-54: lift rooms joined floor to floor this way
are one lift, however many floors it serves, named by the name its rooms share (else its lowest
room's name or id): `grid describe` says each lift once with its floors, and a brief's count of
lifts counts lifts, not lift rooms, an inclined lift among them. The lift rooms one over the other are one car
(LVL-55): it stops at a floor where its room has a door, an opening or an open side, and passes a
floor where it has none. A floor it passes needs no door and no route, so an express bank drawn
through twenty floors says nothing on them; a car with no way in on any floor is still a room
without a door. `grid_schedule of=lifts` gives each car's stops, the floors it passes and its
travel, the banks (cars opening onto one landing room) and the floors no passenger lift stops at
(a car is a passenger lift unless its name calls it a goods, service, freight or firefighting
lift). A floor no stair joins to the ground floor
is said not to be checked. A floor above the ground with nothing on it to reach it by (no room
used as a stair or a lift, and no stair or ramp stated from or to it) is a finding,
`floor/no-stair`, when the plan draws a ground floor; its fix is the rooms-text line that adds a
stair room on the ground floor rising `through` it, and `grid write` says it as soon as the plan
is written. A stair that cannot be laid out is said and left out
(`stair/unknown-floor`, `stair/same-floor`, `stair/no-rise`, `stair/run-too-short`,
`stair/too-few-risers`, `stair/duplicate-id`), and one whose end stands in no room joins nothing
(`stair/end-in-no-room`, a warning).

A stair, and a room used as a `lift`, may say which floors and places it serves in `serves`, a
list of names (`["theatres", "l1"]`): a name that is a floor of the plan, by its id or its name,
is that floor, and any other is a place the plan does not draw, so a bed lift down to the theatres
can be said before the theatres are modelled. Grid checks nothing against it and it joins nothing.
`grid_describe` says what each one serves, and `grid_measure what=route` to a place no room is
drawn as walks to the stair or lift that serves it and says so. Set it with `grid_set` (kind
`stair` or `room`, field `serves`); rooms text does not carry it yet.

## Slabs, roofs, ceilings and the ground

The plan states no slab and no roof: Grid works them out from each floor's outline, the floor its
walls enclose, walls and all, the same shape as its gross external area (`planEnvelope`). An
outline only exists where walls meet and close a floor; a floor whose walls close none has no slab
and no roof, and a garden wall standing apart carries neither.

- **One slab per floor**, the one it stands on: its top at the floor's level, as thick as the
  floor's `slab` (0.25 m when it states none). It is open over each stair and lift shaft that rises
  into it from the floor below: a stated stair opens it over its flights and landings; rooms used
  as a stair that lie one over the other, with no stated stair between them, open it over the floor
  they share, the whole stair room, because the plan does not say where the flights are; a lift
  shaft is open over the floor its rooms share. A room set below its storey (LVL-7) is cut out of it
  and has its own piece, lower down. The lowest level's slabs are base slabs. The floor inside a
  hole in a room that no room fills, a courtyard, is open: no slab and no roof.
- **A roof over every part with nothing above**: the floor's outline less the outlines of every
  floor whose floor stands higher, at any height, flat, on the floor's walls, 0.25 m thick, with no
  overhang. So a single-storey wing is roofed where the floor above does not reach. What stands
  above is read from the floors' elevations, not the order of `level`: the half-levels of a
  split-level house or car park are floors, with a roof over the top one of each part only
  (LVL-15). A floor that shares its `level` with another but stands at its own elevation, a step
  of a stepped house, is roofed on its own tallest wall unless it states its `height`. SHT-52: a floor alone on its level that
  states its `height`, with nothing over any part of it and no roof of its own, is roofed on its tallest wall too when that wall is a
  storey high (`storeyLowest`) and falls short of the height by more than 0.005 m: the roof lies on the walls
  in 3D, sections and elevations, and `floor/wall-heights-differ` still names the two figures. A roof that would lie at or
  under the ground (`site.ground`, else 0) is not laid: the ground covers a crypt or a basement
  where the floor above does not. On a floor with open outdoor space, the walls that bound it and
  no room (a terrace's parapet, a balcony's edge) have no roof over them, even where the same wall
  runs on past a room, such as a stair house on a roof terrace (LVL-13).
- **A void**: a room marked `"void": true` is open to the floor below. It has no floor, so its
  floor's slab is open over it, and it adds no floor area to the slab; it needs no door and has no
  route to check. The 3D view and the OBJ and glTF files lay no room floor for it, and lay every
  other room's floor round wherever its floor's slab is open (over a stair, a stair room or a lift
  shaft below, a ramp or a void), so no floor covers an opening (LVL-27).
- **A parapet**: a floor's `parapet` is how far its outside walls rise above the roof over it. The
  roof keeps its place on the walls, and the parapet stands on its edge.

```json
{ "floors": [{ "id": "ground", "name": "Ground floor", "level": 0, "parapet": 1.1 }],
  "site": { "ground": -0.15 },
  "rooms": [{ "id": "k", "name": "Kitchen", "boundary": ["s", "e", "n", "w"], "height": 2.6,
              "ceiling": { "lowered": [{ "name": "Bulkhead", "points": [[0, 3], [6, 3], [6, 4], [0, 4]], "height": 2.3 }] } }] }
```

| Field | What it states |
|---|---|
| `site.ground` | The level of the ground outside, in metres from the ground floor's floor level, the datum of a floor's `elevation`: `-0.15` for a floor 15 cm above the ground. One level for the whole site. It sits in the plan's one `site`, beside where the building is ([north, front and where the building is](#north-front-and-where-the-building-is)), and needs no `origin`; it is not `site.elevation`, which is metres above sea level. Rooms text writes it `ground -0.15` (or `ground 0.15 below`), and `grid_set_site` takes it as `ground` (ARE-62) |
| `site.groundSides` | CNT-49: the ground at the building's sides on a slope, a level for any of `north`, `east`, `south` and `west` (the drawing's sides, north up it, as the facades name them), in the same datum. Rooms text writes `ground north 0 south -4.6`; `grid_set_site` takes `ground_north` … `ground_west` |
| `site.fall` | CNT-49: a fall of the ground, `slope` in percent toward one of the eight compass points of the drawing (`toward`), through `site.ground`, else 0, at the middle of the building. Rooms text writes `ground slope 30% toward south` (or `slope 30% toward south`); `grid_set_site` takes `slope` and `toward` |
| `site.groundEdges` | CNT-49: the ground along edges of the plot, each `edge` (its number, as `streets` names them) with its level at its first corner (`start`) and at its second (`end`, else the same): a street that falls along the plot. Rooms text writes `ground edge 1 0 to -3`; `grid_set_site` takes `ground_edges` |
| `site.spotLevels` | VEW-86: the ground's level at points of the plan, each `{ "at": [x, y], "level": m }` in the same datum: one at each corner of the building, or a line of them down a street or across a terrace; two lines a few centimetres apart are a step. With them the ground passes through every stated level (see below). One level at a point; not with `fall`. `grid_set_site` takes `spot_levels` (`"x,y level"` each) |
| `site.breaklines` | LVL-30: lines the ground bends along, each `{ "points": [[x, y, level], …], "label": "top of bank" }`, two or more points with the ground's level at each, in the same datum: the top of a bank, its toe, a kerb, a lake bed's edge. The ground runs straight along each between its points. Lines may meet at a point but not cross; not with `fall`. `grid_set_site` takes `breaklines` (`"x,y level x,y level …"` each) |
| `site.pads` | LVL-30: areas of the ground cut or filled flat, each `{ "points": [[x, y], …], "level": m, "label": "house pad" }`, three or more corners in order round it: a house pad on a hillside, a terrace. The ground inside is at its level and runs from its edge to the levels round it. Its edges may meet the breaklines but not cross them; not with `fall`. `grid_set_site` takes `pads` (`"level x,y x,y x,y …"` each) |
| `site.datums` | ARE-91: the named levels the site is designed against, each `{ "id": "flood", "kind": "flood", "level": m, "name": "Base flood elevation" }`, `kind` one of `street-crown`, `flood`, `grade`, `other`, the level in the same datum: the person's own figures, never a default. Every floor's finished floor is said against them (`grid_measure what=site`), a floor below the highest `flood` datum is noted (`floor/below-flood-level`), and the elevations draw each as a dashed line marked with its level and name. `grid_set_datums` writes them |
| `site.datumReference` | ARE-91: the person's own survey reference and the ground floor's finished floor in it, `{ "name": "NAVD88", "zero": m }`. It changes only how a level is said: every stored level stays from the ground floor's finished floor |
| floor `parapet` | Metres the floor's outside walls rise above its roof. Unstated, no parapet |
| floor `clearHeight` | SHT-36: metres from the floor's level up to the underside of the structure over it (the roof's beams, trusses or frame): the height free to use, such as 12 m clear under 13.5 m eaves. Grid models no structure: the section dimensions it beside the eaves of the roof the floor states (else the underside over the storey) with the depth between, `grid describe` and the sheet's cover say it. `grid_set` sets it. Unstated, none |
| room `clearHeight` | SHT-36: the same for one room, from its own floor, read before its floor's |
| room `void` | The room is open to the floor below: no floor of its own |
| room `ceiling` | The room has a ceiling, at its `height` (else its storey's). `lowered` lists the zones lower than the rest, each with `points` (its outline, three or more) and `height` (from the room's floor), and an optional `name`. A zone is clipped to its room |

The slabs, roofs and parapets are in the 3D view (the roofs when the whole building is shown), in
the OBJ and glTF files of each floor (`slab_<floor>`, `roof_<floor>`, `parapet_<floor>`; each
floor's slab lies under its floor level, so floors stacked at their levels meet with no gap), and
in the IFC file: one `IfcSlab` per floor, voided by an `IfcOpeningElement` over each stair, lift
and void, an `IfcRoof` (a flat roof) of an `IfcSlab` `ROOF` over each roofed floor, an `IfcWall`
named `Parapet`, and an `IfcCovering` `CEILING` for each stated ceiling and each lowered zone.
`grid_takeoff` gives each slab and roof's area, every line marked assumed, with what was assumed:
the plan states none. A ceiling plan, lights and grilles are not in the plan yet.

With `site.ground` stated, the ground floor is the floor whose floor level lies nearest the ground,
and a floor stands above the ground by its height over that level: a door to the outside more than
2 m up is named and is no way out. A door, window or doorless opening in an outside wall whose
foot lies under the ground is named, wholly or in part (`opening/below-ground`). Unstated, the
ground floor is the floor at level 0, as before, and nothing is named: every report says the
check needs the ground level.

**A door's own ground (ARE-93).** A door may state the level of the ground it opens onto,
`ontoGround`, in metres in the same datum: `{ "id": "d-street", …, "ontoGround": 5.6 }` for a
hillside house's street door on its top floor. It is read before the site's ground at that door,
and the door the plan names as its `front` is read as opening onto the ground at its floor unless
its own level or the slope says otherwise. A door out of a floor above the ground that opens onto
ground at its floor (within the same 2 m) is a way out: the floor is checked from it as a ground
floor is, the floor's other doors out are still named in mid-air, and the routes out, the access
measure and the walk-through start there. A door out of a floor at the ground that opens over
ground more than 2 m below it is named in mid-air, and a door whose stated ground lies under its
foot is not below the ground. A stepped block entered at its top and its bottom states each
street door's level, with `site.ground` at either. `grid_change_opening` takes `onto_ground` and
`front`. Rooms text does not write it yet: a plan that states it reads back in Grid's own terms
for that floor.

The escape check excludes every window or door named by `opening/below-ground`. Grid accounts
for a light well whose floor reaches the opening's foot and for an opening at the foot of a ramp
before giving that note. If the escape check finds no other candidate, `room/no-escape-opening`
names the excluded openings so their below-ground notes can be found.

On a slope (CNT-49), Grid takes the one even slope that fits every level the site states: the sides
at the two ends of that face of the building, each plot edge at its corners, `ground` at the middle
of the building; with a fall, its slope, fitted in height only. Levels on one even slope are met
exactly; when they are not, `grid_set_site` says how far the slope taken is off the furthest one.
Then the ground is read where it is wanted. A floor's ground runs from the lowest to the highest
ground under its walls, and a floor whose level lies within that range is on the ground: a walk-out
floor is a ground floor, in the footprint and the storeys, and its way out is checked. A door or
window is below the ground by the ground at its own place on its wall, and a door out of a floor on
the ground that stands more than 2 m over the ground at its own place is named and is no way out. A
building's height is measured from the lowest ground round it. The facades and sections draw the
ground as a sloped line, the earth under it with it, and the 3D view tilts the ground sheet. A
building on its own `pad` (LVL-23) stands on that level, whatever the slope.

With spot levels (VEW-86) the ground is no longer one even slope: it passes through every level
the site states, the spot levels with the sides' ends, the plot edges' corners and `ground` at the
middle. Grid joins the levels into triangles and reads the ground linearly inside each; outside
them it runs on level from the nearest edge, and levels along one line alone are read along that
line and level across it. Every check reads that ground at each wall, as on a slope. The sections
and elevations draw its true profile: the ground line bends at each level and steps where two lines
of levels stand close, the earth hatch follows it, and a lower floor under the high side stands in
its hole, shown on the low side instead of cut off. A section's or facade's `ground.profile` gives
the profile's points, `[x, level]` along the line or `[u, level]` across the face; the slope words
(`grid_set_site`'s fall in percent) still read the one even slope nearest the levels.

Breaklines and pads (LVL-30) are part of the same ground. Their points are levels the site states,
and every piece of a breakline and every edge of a pad is an edge of the triangles (each one the
triangles miss is split at its middle until it is, at most 2,000 points added): the ground runs
straight along a breakline and bends at it, so a section across a bank has a corner at its top and
at its toe, and it lies flat on a pad, the bank round it running from the pad's edge to the levels
outside. A spot level stated inside a pad is not met, and `grid_set_site` says how far the pad is off
it. The ground-floor rule, the below-ground and way-out checks and the height read that ground at
each wall, so a house on its pad on a hillside stands on the ground. The 3D views and the GLB draw
the ground as that surface, each of its planar pieces lifted as it lies (`sceneGround`'s `facets`);
on one even slope they tilt the one sheet as before. A plan with none of them reads as before.

## Sloped roofs and ceilings

A floor may state its roof (LVL-6), and its walls and rooms are cut to it. Unstated, the roof is
flat on the floor's walls, as above.

The file always holds a roof's heights, a roof part's height and a room's `height` as metres above
the floor's own level. A survey gives them from the ground; `grid_set` with `from: "datum"` takes
each floor's level off the figures given from the plan's datum (0) and writes them as the file
holds them, so the file has no second way of stating a height (LVL-51).

```json
{ "floors": [{ "id": "attic", "name": "Attic", "level": 1,
               "roof": { "shape": "gable", "eaves": 1.0, "ridge": 3.6, "ridgeRuns": "east-west",
                         "rooflights": [{ "id": "rl-1", "at": [2, 1.5], "width": 0.78, "length": 1.18 }] } }] }
```

| Field | What it states |
|---|---|
| `roof.shape` | `flat`, `mono-pitch`, `gable` or `hip` |
| `roof.eaves` | Metres above the floor's level to the roof's underside at its eaves, on the outside walls' lines. A flat roof's underside is level at this height |
| `roof.pitch` | Degrees, above 0 and under 90. A sloped roof states its pitch or its ridge, never both |
| `roof.ridge` | Metres above the floor's level to the underside at the top: the ridge of a gable or a hip, the high side of a mono-pitch roof. Higher than the eaves |
| `roof.ridgeRuns` | A gable's only: `east-west` or `north-south`, along the drawing's sides. Unstated, along the longer sides |
| `roof.highSide` | A mono-pitch roof's, and needed there: the side it rises to, `north`, `east`, `south` or `west` |
| `roof.rooflights` | Windows in the slope: each an `id`, `at` (its middle on the plan), `width` along the slope's eaves and `length` up the slope, both measured on the slope |
| `roof.over` | The part of the floor the roof stands over (LVL-31): `"open"`, the part with no floor of a higher level over it; `{ "rooms": ["kitchen"] }`, those rooms of the floor and their walls; or `{ "outline": [[0, 8], [6, 8], [6, 12], [0, 12]] }`, that outline. Unstated, the whole floor |
| `roof.vaults` | Domes and barrel vaults over rooms of the floor (LVL-47): each an `id`, `shape` (`dome` or `barrel`), `room`, and optionally `springing`; a dome's `rise` (needed), `drum`, `centre` and `radius`; a barrel vault's `crown` (needed) and `axis` |
| `roof.towers` | Towers rising past the roof (LVL-47): each an `id`, an `outline` or `at` and `radius`, `top`, and optionally `base` and `spire` |
| `roof.dormers` | Dormers standing out of a slope (LVL-20): each an `id`, `shape` (`box` or `gable`), `at` (the middle of its front on the plan), `width` (its front's), `height` (above the floor's level: a box dormer's flat ceiling, the top of a gable dormer's sides) and, optionally, `depth` (on plan, up the slope from its front; unstated, until it meets the roof) and `pitch` (a gable dormer's own; unstated, the roof's). Sections, elevations, the 3D model and the GLB and OBJ files draw them (SHT-63) and the headroom counts the floor under them; the IFC and DXF files and the take-off do not show them yet (`floor/dormers-not-drawn`) |

Where the roof stands: its eaves run round the smallest rectangle that holds the lines of the
floor's outside walls (every solid wall when none is stated `exterior`), turned to the longest of
them, so a plan drawn off the drawing's axes gets a roof square to its walls. A curved wall
counts as the straight pieces it is traced by (LVL-36), so a round or oval floor's rectangle holds
its curve. A gable's two planes rise from the two sides along its ridge, a hip's four from all four
sides at one pitch, a mono-pitch roof's one from the side opposite its high side.

The roof follows the walls where they close into one ring (LVL-36):

- A hip over a convex outline that is no rectangle (a circle, an oval, an octagon) rises from every
  side of it, one plane per side at the roof's pitch, to a point or a ridge over the middle.
- A gable or a hip over an outline of square corners that is no rectangle (an L, a T, a U) is laid
  as wings, one per largest rectangle the outline holds (at most `roofWingsMost`), each its own
  gable or hip. Where wings overlap the higher one is the roof, so a hip closes with a valley at
  each inside corner and every wing's eaves meet its walls; gables cross, each running the length of
  its wing with its gable ends on the outside walls. A stated ridge is the highest wing's.
- Over separate blocks of one floor, each block has its own roof, rising from its own walls (a
  stated ridge is each block's top).
- A flat or mono-pitch roof over one block is one plane cut to the outline, and walls that close no
  ring (a wall standing off the outline, a courtyard) keep one roof over their rectangle.

Unstated, Grid's flat roof over a block standing apart from the rest lies on the tallest wall of
that block, not of the floor, unless the floor states its height (LVL-36).

A stated roof that is not drawn is named (`floor/roof-not-drawn`): its walls hold no area, or the
floor says something other than the open air lies above it.

A roof over part of the floor (`over`, LVL-31) stands on that part's rectangle instead: the floor's
outside walls whose middle lies in the open part (its own edges when none does), the walls its
rooms name, or the outline's edges. So a mono-pitch roof over a single-storey extension at the back
of a two-storey house rises across the extension, not the house, and nothing of it shows under the
first floor. Only the walls (both ends in its rectangle, the middle in what it covers) and the rooms
(the greater part of their floor) under it are cut to it; the rest of the floor keeps its heights,
and where it too has nothing above, Grid lays its flat roof there at the floor's clear height,
beside the stated one. A wall with no height takes the roof's top only inside its rectangle; under
`open`, which is worked out from the floors' outlines, every such wall takes its floor's height, and
a wall stated `exterior` still rises to the roof. A room `over` names that is not on the floor is
left out, and a roof that covers none of its floor is not laid (`floor/roof-over-misplaced`).
`grid_set` takes it as `roofOver`: `open`, `rooms kitchen utility`, `outline 0,8 6,8 6,12 0,12`, or
`whole`. Rooms text has no words for it yet: its read-back keeps such a roof on a `raw floor` line.

What it cuts:

- **Walls.** A wall standing inside the roof's rectangle is no higher, along its line, than the
  roof's underside over it: a gable is a gable, and a partition under the slope follows it. A wall
  that states no height, on a floor that states its roof, rises to the roof's top and is cut to it.
  So does a wall stated `exterior` whatever height it states (LVL-20), unless it stands round
  outdoor space alone or rises through floors: an outside wall meets the roof, so a gable end is
  closed and a mono-pitch extension's walls reach their roof; its stated height stays in the file.
  A wall on the building's outside that is not stated exterior keeps its height, and the check
  names the gap over it (`wall/under-roof`). `grid_measure what=wall` gives a wall's top along its
  length.
  A door or window whose top lies above the roof over its stretch of wall is refused, with the
  height that fits at its sill (`opening/above-roof`): the views, the exports and the checks read
  the cut top, and a floor's height (when it states none) is its tallest wall as cut. A window
  that states `"toRoof": true` (WRT-109) has its top follow the roof over its wall instead (the
  wall's top, less `roofGlazingHead`), a trapezoid or a pentagon in a gable, and its `height` is
  then its highest reach above its sill; left out, its top is level at its sill plus its height.
  Rooms text writes it `height to roof` on a window line.
- **Rooms.** A room's ceiling is the roof's underside, under its own `height` when it states one.
  Its floor is reported by headroom band ([areas.md](areas.md)), and its height in `grid_measure`
  is given from its lowest to its highest. A stated ceiling and its lowered zones lie only where
  the roof stands higher than them.
- **Rooflights.** Each lies on one slope of the roof, wholly inside it; one that leaves the roof or
  crosses a ridge or a hip is left out (`floor/rooflight-misplaced`). An opening sits in a wall:
  an opening whose `wall` names the roof, a room or a floor is told that a window in the roof is a
  rooflight (`opening/missing-wall`).
- **Dormers** (LVL-20). Each stands on the slope its front is on: a box dormer's underside is level
  at its `height`, a gable dormer's rises from its sides at its pitch to a ridge over its middle,
  and it runs back up the slope by its `depth`, or until it meets the roof. It raises the roof's
  underside where it stands: the section cuts it, and a room's headroom bands count the floor under
  it. One whose front is not inside the roof on one slope, higher than the roof there, or that runs
  past a ridge or a hip or off the roof, is left out (`floor/dormer-misplaced`). Dormers do not
  raise or cut walls yet. The 3D view, the GLB and OBJ files and the elevations draw each one as
  the solid under its own roof and over the slope's top: its front, its sides and its roof (SHT-63).
- **Overhang and parts** (LVL-29). `overhang` runs the roof past its walls, in metres on plan from
  their outside faces: one figure all round, or `{ "north": 0.3, "south": 0.9 }` per side of the
  roof's rectangle (a side left out has none). The roof's planes carry on over it, and it stops
  where a floor above stands. `parts` lists the roof's canopies and brise-soleil: `{ "id":
  "entrance", "kind": "canopy", "side": "south", "depth": 1.2, "height": 2.4, "width": 3, "at":
  [4, 0] }`, `depth` out from the walls on that side, `height` above the floor's level to its
  underside, `width` along the side round `at` (both unstated: the whole side), and on a
  brise-soleil `blades`, spread across its depth. One whose width takes in no outside wall on its
  side is left out (`floor/roof-part-misplaced`). A floor under another one states a flat roof at
  its own height to hold a canopy.
- **Domes, barrel vaults and towers** (LVL-47). `vaults` raises a vault over a room of the floor,
  and the roof is open under it, so the room rises into it. A dome, `{ "id": "dome", "shape":
  "dome", "room": "prayer", "rise": 6, "drum": 2 }`, stands on a circle inside its room, round its
  `centre` with its `radius` (unstated, the middle of the room's corners and the largest circle
  round it inside the room); it springs at `springing` (unstated, the eaves plus its `drum`, an
  upright round wall under it) and rises `rise` to its crown. A barrel vault, `{ "id": "shed",
  "shape": "barrel", "room": "hall", "crown": 11 }`, spans the rectangle that holds its room along
  its `axis` (`east-west` or `north-south`, unstated along the longer sides), from `springing`
  (unstated, the eaves) up to its `crown` over the middle, each end closed by a wall under it. Both
  curves are ellipses, as thick as Grid takes a roof. `towers` stand past the roof: `{ "id":
  "minaret", "at": [-4, -4], "radius": 1.5, "top": 30, "spire": 5 }`, or an `outline` in place of
  `at` and `radius`, its walls (`towerWallThickness`) rising from `base` (unstated, the eaves where
  its middle stands on the floor, else the floor's level) to `top`, with a pointed `spire` over
  it. All heights are metres above the floor's level. The 3D view, the stills, the OBJ and glTF
  files and the sections draw them; the elevations, the IFC and the take-off do not yet. A vault
  whose room is not on the floor, a dome that does not fit its room or a vault whose crown is no
  higher than its springing is left out (`floor/vault-misplaced`), and so is a tower that does
  not rise past the roof (`floor/tower-misplaced`). Rooms text has no words for them: write them
  on a `raw floor` line, or with `grid_set` (`"set": { "roof": { ... } }`). Reading a plan back as
  rooms text keeps such a roof whole on its `raw floor` line.

The roof is drawn in the 3D view and the OBJ and glTF files on its slopes, open at its rooflights;
in the IFC it is an `IfcRoof` of its type (`FLAT_ROOF`, `SHED_ROOF`, `GABLE_ROOF`, `HIP_ROOF`) over
one `IfcSlab` `ROOF`, each rooflight an `IfcOpeningElement` filled by an `IfcWindow`. A wall the
roof cuts, and a space under it, are clipped solids, so the file holds the volume under the roof.
A parapet stands on a flat roof only. Rooms text writes the roof as it is, on a `raw floor` line.

### A loft inside the roof below

A floor that states its `elevation` at a level inside the sloped roof of a floor below it (above
that floor's level and under its ridge), in the same building, with the middle of its walls under
that roof, is read as a loft under it (LVL-56): a cabin's
sleeping loft written as a floor of its own at 2.6 m inside a gable over the ground floor. The
nearest such roof below is taken, the levels as the floors under the loft stack them. The loft's
walls and its rooms' ceilings are cut to that roof as the lower floor's are, so a 2.7 m wall under
the slope stops where the slope meets it and the loft's headroom bands are measured under it. The
roof below is laid whole over the loft and the loft lays no roof of its own: in the 3D view, the
sections, the elevations and every export the gable stays one gable, and the building's top is its
ridge. The roof's rooflights, dormers, overhang and parts stay the lower floor's. The check says
once that the floor is read so, with the ridge's height over the loft's floor (`floor/loft-in-roof`),
in place of the part floor set back from the floor below, and the lower floor's walls are not said
to rise past the loft's floor: they are its gable ends.

It is read so only when the loft states no roof of its own and every solid wall of it stands under
the roof below (inside its eaves, and inside what it covers when it states `over`). Otherwise the
check says why, with the floor's level and the roof's eaves and ridge (`floor/in-roof-below`), and
the floor stands through the roof as a storey of its own, as before. A floor at or over the ridge,
or over a flat roof, is a storey on top of it, and so is a floor that states no elevation: Grid
stacks it on the storey below, and a lean-to under it meets it at an abutment.

### A sloping ceiling

LVL-57 (C36): a room's own ceiling may slope, roof or none: an attic's raked ceiling, a vaulted
room, a mono-pitch extension's ceiling under a flat roof. Its `ceiling` states `slope`, two or
three marks, each a point on the plan (`at`) and the ceiling's height there, in metres from the
room's floor:

```json
{ "rooms": [{ "id": "loft", "name": "Loft", "boundary": ["s", "e", "n", "w"], "height": 2.8,
              "ceiling": { "slope": [{ "at": [0, 0], "height": 2 }, { "at": [0, 6], "height": 3.2 }] } }] }
```

- **Two marks**: the ceiling rises steadily from the first mark's height to the second's along
  the line between them, and is level square to that line.
- **Three marks**: the ceiling is the plane through them.
- The marks stand at least `ceilingSlopeSpread` apart on the plan, and a third that far off the
  line through the other two; closer, the plan is refused (they give no slope).
- The ceiling is the slope, flat at the room's `height` where it states one and the slope would
  rise past it, and never higher than the roof its floor states. It is not cut to the storey's
  height, as a stated `height` is not. Lowered zones stay under it. Where the slope reaches the
  floor the room holds no air.

Every reader reads it: the room's volume (`grid_measure what=volume`), its floor by headroom band
(`grid_areas`, a room under a sloping ceiling has its bands as one under a roof does), its height
(`grid_measure what=room`, from its lowest to its highest, the highest as its one figure), the
section (its height is its highest; its ceiling's line on the cut is drawn and given as `ceiling`,
and its headroom bands along the line), the 3D view (the ceiling tilted, flat where it meets its
height; a wall finish stops at the slope) and `grid_describe` ("Its ceiling slopes from 2.02 m to
3.18 m over its floor."; `slope:2.02-3.18` for an agent). The IFC writes a ceiling's flat parts
only; a tilted piece is not written. Rooms text does not write a slope yet.

## Chimneys, fascias and the facade's other parts

A floor may list the parts of its facade in `facadeParts` (SHT-63): a chimney stack through its
roof, and on one side of its walls a fascia, a sign band, a pilaster, a stall riser or a louvre.
The 3D view, the stills, the GLB and OBJ files, the elevations and the sections draw them; they
add no area and close no outline, and the IFC and DXF files and the take-off do not hold them yet.

| Field | What it states |
|---|---|
| `id` | The part's own id |
| `kind` | `chimney`, `fascia`, `sign-band`, `pilaster`, `stall-riser` or `louvre` |
| `side` | Every kind but a chimney: the side of the floor it stands on, `north`, `east`, `south` or `west`, the sides of the rectangle a roof stands on (the floor's own roof's, else the same rectangle round its outline) |
| `at` | A chimney's: the middle of the stack on the plan. Any other kind's: a point whose place along the side is read; unstated, the side's middle |
| `width` | A chimney's, and needed: its size along the rectangle's east-west sides. Any other kind's: its length along the side round `at`; unstated, the whole side |
| `depth` | A chimney's: its size across. Any other kind's: how far it stands out from the walls' outside face on its side |
| `height` | Metres above the floor's level to its top |
| `base` | Metres above the floor's level to its foot. Unstated: a chimney's is the roof's underside where it stands (it rises through the roof), a pilaster's and a stall riser's the floor's level. A fascia, a sign band and a louvre state it |
| `blades` | A louvre's: how many blades, spread evenly up its height. Unstated, one every `louvreBladeSpacing`, each `louvreBladeThickness` thick ([tolerances.md](tolerances.md)) |

```json
"facadeParts": [
  { "id": "stack", "kind": "chimney", "at": [6, 3], "width": 0.6, "depth": 0.6, "height": 6.5 },
  { "id": "fascia", "kind": "fascia", "side": "south", "depth": 0.15, "base": 2.8, "height": 3.3 },
  { "id": "pier-west", "kind": "pilaster", "side": "south", "at": [0.4, 0], "width": 0.4, "depth": 0.1, "height": 2.8 },
  { "id": "riser", "kind": "stall-riser", "side": "south", "at": [4, 0], "width": 4, "depth": 0.05, "height": 0.6 },
  { "id": "vent", "kind": "louvre", "side": "south", "at": [7, 0], "width": 1, "depth": 0.05, "base": 1, "height": 2, "blades": 5 }
]
```

A part on a side stands, as a roof's canopy does, on the outline's furthest edge within its width,
so a pilaster at a point of a straight front stands on that front. An elevation draws each part
over the wall behind it, keeping the wall's line weight; a chimney behind the ridge shows only
what stands over the near slope, and a chimney and a dormer are drawn over the roof's planes they
stand out of. A section cuts the parts the line crosses and sees the rest beyond it.

A part whose width takes in no outside wall on its side, and a chimney whose top is no higher than
the roof where it stands, are left out (`floor/facade-part-misplaced`). `grid_set` writes the list
on a floor as the file holds it: `set: { "facadeParts": [...] }`. Rooms text has no words for them
yet, and a plan read back as rooms text leaves them out: write them with `grid_set` after the rooms.

## A floor outline before the walls

A floor may state its `outline` (BRF-4, convention C17): its outside face, its corners in plan
metres in order round it, either way round, as the plot's boundary is written; a last point on
the first closes it. It may also state how many `homes` it holds and how many `parking` spaces:
whole numbers, the agent's proposal, which Grid counts against the person's own limits and never
brings a figure for. All three are optional and never defaulted (version 1); a floor that states
none reads exactly as before.

```json
{ "floors": [{ "id": "ground", "name": "Ground floor", "level": 0, "height": 3, "building": "home",
               "outline": [[3, 5], [15.762, 5], [18.482, 22], [3, 22]], "homes": 2, "parking": 3 }] }
```

- **Massing.** A floor with an outline and no walls is massing: its level, height and kind of
  building (`building`) are the floor's own fields, and its outline gives its gross external
  area, its slab, its roof, its place in the plot coverage and the distances to the boundary, and
  a storey. It has no net area and no gross internal area until its walls are drawn, and nothing
  inside it is checked: it gives no `floor/unclaimed` and no `floor/empty-top`, and a plan of
  outlines only is not `plan/empty`. The plan of a floor draws its outline as a line round it.
  In 3D (ARE-92) it is a solid block from its floor to its ceiling, over its slab, storey by
  storey, and the camera frames every outline a floor states as well as the walls.
  `grid_shape_outline` moves, turns and resizes the outlines of a building's massing floors at once.
- **With walls inside it.** The outline is joined with what the floor's walls enclose: the slab,
  the roof and the gross external area cover both, and floor inside the outline that no wall
  encloses, a wing still to draw, is floor no room claims (`floor/unclaimed`), in the gross
  figures only. An outline that is the walls' own outside face changes no figure.
- **Walls past it.** Where the walls reach past the outline the floor states, the floor is
  larger than its outline, and `floor/past-outline` says by how much. The slab, the roof and the
  gross area still take in both.
- **Storeys.** A storey is a level with at least one floor that holds something, an outline or
  walls that close one: two floors at one level are one storey. Those at or above the ground
  floor are counted apart from those below it, and a floor that holds nothing is in none.
- **Homes and parking.** `homes` and `parking` are added up over the floors; the person's own
  parking per home is set against them ([brief.md](brief.md#the-persons-own-figures)).

An outline that crosses itself or encloses no ground is refused as a value, and read part by part
it is left out alone, the floor kept (`plan/value-left-out`). `grid_mirror` mirrors and turns the
outlines with the walls. Rooms text has no word for an outline, homes or parking yet: they are
kept on a `raw floor` line. A shadow picture of the massing is not part of Grid.

## Floor no room claims

Besides the findings, `grid check` lists problems in the drawing. Some of them come from the
spaces the walls enclose: once per floor, Grid joins the wall footprints and takes the spaces
they close off, without looking at any room, and then sets each room's outline against them.
Each of these is a warning ("worth a look"); nothing is left out because of it.

| Code | What it says |
|---|---|
| `floor/unclaimed` | Enclosed floor that no room claims: its area, a point inside it and the walls around it. A forgotten room no longer makes the total smaller in silence. Floor inside a floor's stated outline that no wall encloses counts too ([a floor outline before the walls](#a-floor-outline-before-the-walls)) |
| `room/space-mismatch` | A room whose outline is not the space its walls enclose: how much of it lies on walls it does not list (a pod, a column, furniture drawn as walls), outside the walls, or across a wall or dividing line into another space |
| `room/not-enclosed` | A room its walls do not close off at all, because they leave a gap |
| `floor/spaces-unknown` | A floor whose spaces could not be worked out, with the reason |

The joining uses `polygon-clipping` (MIT), named in `NOTICE`.

## Rooms that overlap, and rooms inside rooms

Grid also sets the rooms of each floor against each other. Two rooms that cover the same floor,
0.01 m² of it or more, get a warning naming both rooms and the floor they share, because that
floor is counted twice: a room that names one wrong wall and grows over its neighbour, or a room
listed twice. Rooms that meet face to face, across a wall or along a dividing line, share no
floor and get nothing.

A wardrobe pod, a lift shaft or an en-suite drawn inside a bigger room is said with
`"inside": true` on the inner room:

```json
{ "id": "ward", "name": "Wardrobe pod", "boundary": ["pod0", "pod1", "pod2", "pod3"], "inside": true }
```

Grid finds the room it sits in from the outlines: the smallest room on the same floor that
holds it. The inner room's floor, with its own walls, is taken off that room, so each square
metre is counted once, in the area of every room, the 2D drawing, the size check and the
comparison of two plans. A door in the inner room's walls opens into the room around it. The
outline of the room around it stays whole; only its area changes.

| Code | What it says |
|---|---|
| `room/overlap` | Two rooms on one floor share floor: both names, each one's area, the shared area and a point inside it. On the larger room, or the later of two copies |
| `room/inside-no-host` | A room marked `inside` that no room on its floor holds, with how much of it lies outside the room that holds most of it. It is counted on its own |
| `room/overlap-unknown` | Two rooms that could not be compared, with the reason |
| `floor/overlaps-unknown` | A floor whose rooms were not all compared: the plan has more than 200,000 pairs of rooms lying over each other (thousands of copies piled in one place), and Grid stopped there |

## Zones inside one room

An open-plan room holds several uses: a studio where you sleep, cook and sit. Draw the room once,
round its own walls, and each zone as a room of its own that names the room in `partOf`:

```json
"rooms": [
  { "id": "studio", "name": "Studio", "boundary": ["ext-s", "ext-e", "bath-s", "bath-w", "ext-n", "ext-w"] },
  { "id": "sleep", "name": "Sleeping corner", "use": "bedroom", "boundary": ["ext-s", "sleep-e", "kit-s", "ext-w"], "partOf": "studio" }
]
```

A zone's outline lies inside its room's, along the room's walls and dividing lines (virtual
walls) of the zone's own. The two overlap on purpose:

- The room is the place. It is measured, counted, reached and checked as a whole. A door or a
  fixture in it is in the room, whichever zone it is in, and the 3D view, the IFC and the floor
  slabs have the room's floor only. A zone's `ceiling`, `void` or floor offset is not read: the
  ceiling, the slab and any opening in it are the room's ([Slabs, roofs, ceilings and the
  ground](#slabs-roofs-ceilings-and-the-ground)), and a zone used as a stair or a lift opens no
  slab of its own.
- A zone is named and measured, and is in no total: `grid_areas` lists it with its room
  (`zoneOf`) and gives its floor to its own use in the area by use, the room schedule lists it
  under its room, and the takeoff, the estimate and the comparison of two plans count its floor
  once, in its room.
- The size and escape checks look at the room as a whole, at its whole area, with the room's own
  use or, when the check does not cover that, its zones' uses: a studio with a sleeping corner is
  checked as a room someone sleeps in, and a finding names the zone it read the use from. The
  studio drawn with zones and drawn as one bedroom get the same result. In the record's
  coverage, the zones are skipped as `part_of_room` and the room is listed in `wholeRooms` with
  the use applied.
- The overlap check leaves a zone and its room alone, and a dividing line that only zones list
  divides no room and makes no space of its own. Two zones of one room that share floor are
  still named (`room/overlap`).

A room is a zone only when the room it names is on its floor, is not a zone itself, and holds all
of it. Otherwise it is counted as a room of its own and named:

| Code | What it says |
|---|---|
| `room/zone-not-in-room` | A room marked as a zone of another that is not on its floor, is a zone itself, or does not hold it, with how much of it lies outside |

Merging two rooms of different uses (`grid_merge_rooms`, `grid edit merge`) asks for the merged
room's use, or keeps both as zones with `zones`: the stretch of wall between them becomes a
dividing line, each keeps its id, name and use, and a new room holds them.

`grid_mark_zone` (CMD-75) marks a zone in a room without drawing a wall, by its corners or as a
strip along one side of the room: it lists the room's walls where the zone runs along them and
writes a dividing line of its own for every other side ([Zones inside one open
room](tool-server.md#zones-inside-one-open-room)).

`partOf` is optional and never defaulted, so a plan written before it reads with no key added
(version 1). Rooms text has no word for it yet: a floor with zones is read back in Grid's own
terms, so nothing is lost.

## Flats and flat types

A plan may say which rooms make each flat (a dwelling, a unit), in `flats` (CNT-4, C18), and
state each kind of flat once, in `flatTypes`:

```json
"flatTypes": [{ "id": "one-bed", "name": "One bedroom" }],
"flats": [
  { "id": "A", "name": "Flat A", "type": "one-bed", "rooms": ["A-living", "A-bed1", "A-kitchen", "A-hall", "A-bath"] },
  { "id": "B", "name": "Flat B", "type": "one-bed", "rooms": ["B-living", "B-bed1", "B-kitchen", "B-hall", "B-bath"], "mirrored": true }
]
```

| Field | What it states |
|---|---|
| `flatTypes[].id`, `name` | A kind of flat, stated once and placed many times |
| `flatTypes[].keys` | How many keys a flat of the type is, 1 or more (a suite with a lock-off room is 2); unstated, one (ARE-108) |
| `flatTypes[].product`, `variant` | A variant of a product, one house type in several layouts: the product's id, which each of its variants states, and the variant's name (`villa`, `3bed`). The flat schedule counts the product with its variants; rooms text writes them as a unit's `variant` lines (WRT-110) |
| `flats[].id`, `name` | The flat; its name is read as its id when it states none |
| `flats[].type` | The flat type it is, by id |
| `flats[].rooms` | Its rooms, by id, at least one; on one floor or on several, for a duplex |
| `flats[].mirrored` | The flat is its type's mirror image (a handed flat) |

A flat is a named group of rooms, never a room: it adds no floor and closes no outline, and it is
never read from the rooms' names. What reads it:

- **Areas.** `grid_areas` gives each flat's net area, the rooms it lists counted as the net counts
  them, floor by floor for a duplex, and the rooms in no flat apart, each also to the middle of
  its party walls (ARE-14, [areas.md](areas.md#a-flat-to-the-middle-of-its-party-walls)).
- **Schedules.** `grid_schedule of=flats` lists each flat with its type, rooms, bedrooms and area,
  and the mix by type; the room schedule says each room's flat. On a hotel, or where a flat type
  states its `keys`, it gives the keys: one per flat unless its type states another, in all and
  per type, each type with its flats' net and outdoor area (ARE-108). A bedroom used, named or
  typed as a staff or back-of-house room ("Staff accommodation", "BOH dormitory", room type
  `staff`) is no guest's bedroom: it is in no flat's bedrooms and not on the sheet's cover, and
  the schedule names it. `grid_set kind=flatType` states a type's keys, and rooms text written
  again keeps them.
- **The drawing.** Each flat's outline is drawn on its floors: a chain line along the middle of
  the walls round its rooms, in the paper's colour over the walls, so one line runs between two
  flats and a doorway breaks it.
- **The IFC.** Each flat is an `IfcZone` grouping the spaces of its rooms
  (`IfcRelAssignsToGroup`), on every storey it is on, with its id, type, whether it is mirrored
  and its net area in `Grid_Flat`.

Rooms text writes both from a unit that is a flat type ([rooms-first.md](rooms-first.md#many-of-one-room-floors-copied-and-walls-through-floors)).
Nothing in the list is refused; what is wrong in it is named, worth a look, and the flat is read
without it:

| Code | What it says |
|---|---|
| `flat/unknown-room` | A flat names a room the plan does not have, with the room most likely meant; it is not counted |
| `flat/room-in-two` | A flat names a room another flat names too; it is counted in the flat whose id comes first only |
| `flat/unknown-type` | A flat is of a type the flat types do not state, with the type most likely meant |
| `flat/duplicate-id` | Two flats have one id; the first is read and the other left out |
| `flat/duplicate-type` | A flat type is stated twice; the first is read |
| `flat/zone-without-room` | A flat names a [zone](#zones-inside-one-room) and not its room: the zone's floor is counted in its room, so it adds nothing |

Both lists are optional and never defaulted, so a plan written before them reads with no key
added (version 1). Grid's edits do not carry a flat yet: a room merged or split away is named by
`flat/unknown-room` until the flat lists the room that is there now.

## Typical floors and unit types, kept linked

A plan may say which floors are copies of one typical floor, in `floorTypes`, and which groups of
rooms are placements of one unit type, in `unitTypes` (LVL-37). The parts stay in the plan's lists
as they are, every copy whole; a type only says which parts are copies of which, so a change made
to one copy is made to the others (`geometry/linked.ts`, `grid_link`).

```json
"floorTypes": [
  { "id": "typical-office", "name": "Typical office floor", "floors": ["l04", "l05", "l06"] },
  { "id": "core", "name": "Core", "floors": ["l00", "l01", "l02"], "rooms": ["lift", "stair"] }
],
"unitTypes": [
  { "id": "studio", "name": "Studio", "placements": [
    { "id": "s1", "floor": "l01", "rooms": ["s1-living", "s1-bath"] },
    { "id": "s2", "floor": "l01", "rooms": ["s2-living", "s2-bath"], "mirror": "east-west" }
  ], "own": ["s2-bath"] }
]
```

| Field | What it states |
|---|---|
| `floorTypes[].id`, `name` | A typical floor, stated once |
| `floorTypes[].floors` | Its floors, by id; the first is the one it is read from |
| `floorTypes[].rooms` | Only these rooms of its first floor are typical (a core through the floors), with their walls, openings and fixtures; the whole floor when left out |
| `unitTypes[].id`, `name` | A unit type, stated once and placed many times |
| `unitTypes[].placements[]` | Each placement: its `id`, its `floor`, its `rooms` by id, and `mirror` (`east-west` or `north-south`) when it is the first placement's mirror image |
| `own` | Parts, by id, that are their own copy's: a change to them is made on no other copy, nor one to the other copies on them |

Two parts on two floors of a typical floor are copies when they stand in the same place (floors
share one origin): walls by their ends and thickness, rooms by their outline, openings by their
wall's copy and their middle, fixtures by their kind, place and turn, all within `linkedPlace`.
On two placements of a unit, a point is carried from the box round one placement's rooms to the
other's, mirrored in it when one of the two is a mirror image; a wall is the copy that lies on
the same line, as thick, sharing most of its length, since a unit's walls meet the walls round
it, which need not be alike. A wall that rises through the floors (C19) is one wall.

A change made by any change tool (`grid_move`, `grid_stretch`, `grid_change_opening`,
`grid_add_opening`, `grid_split_room`, `grid_move_item` and the rest) is made on each copy of each
part it touches, and of their copies (a unit placed on a typical floor reaches every floor and
every placement): ends and places carried, an opening's place along its wall's copy and its
handing turned with a mirrored copy, and a part added given an id of its own on each copy. A
copy that no longer stands as the part does (changed apart) or that a type keeps as its `own` is
left, and the answer names the copies the change did not reach. A change of the whole plan (a
mirror, a turn) is not carried. `grid_link action=remove` takes rooms out of some copies only,
and is not carried.

Ids a type names that are no floor, room or part are left out, never refused. Both lists are
optional and never defaulted, so a plan with none reads and changes as before (version 1). Rooms
text does not write them yet: a plan written from `copy`, `repeat floors`, `unit` and `place`
lines is linked afterwards with `grid_link`.

## Part of a larger building

Read this when the plan is a flat on the fourth floor, a stand in a hall, or a house drawn with its
neighbours. A plan can say it is part of a larger building (CNT-6, C23), so Grid describes it as
what it is, with no false alarms.

```json
"walls": [
  { "id": "party", "start": [6, 0], "end": [6, 6], "kind": "separating" },
  { "id": "entrance", "start": [0, 0], "end": [3, 0], "kind": "separating", "beyond": "common" },
  { "id": "open-front", "start": [0, 0], "end": [4, 0], "virtual": true, "beyond": "common" }
],
"floors": [{ "id": "f4", "name": "Fourth floor", "level": 0, "above": "neighbour", "below": "neighbour" }],
"buildings": [{ "id": "house", "name": "House", "floors": ["ground", "upper"] }],
"context": [{ "id": "no-12", "name": "No. 12", "points": [[-10.5, 0], [-0.5, 0], [-0.5, 8], [-10.5, 8]], "height": 6 }]
```

| Field | What it states |
|---|---|
| a wall's `kind: "separating"` | A party wall, or a wall between a home and the building's common parts |
| a wall's `beyond` | What lies past its side with no room drawn on it: `outside`, `common` (a common part of the building that is not drawn: a landing, a stair, a hall's aisle) or `neighbour` (another home or property) |
| a floor's `above` | What lies above it: `outside`, `common` or `neighbour` |
| a floor's `below` | What lies below it: `ground`, `outside`, `common` or `neighbour` |
| `buildings[].id`, `name`, `floors` | A building of the plan and the floors that are its own, by id, at least one; a floor in one building at most |
| `buildings[].pad` | The level of the building's own ground, in metres from the plan's datum (the 0 a floor's `elevation` is measured from), LVL-23. Its lowest floor at or above level 0 that states no elevation stands on it and its other floors stack from there. Its ground floor, way out, height and storeys are read against it; unstated, a building's ground is the site's stated `ground`, else its own ground floor's floor level |
| `context[].id`, `name`, `floor`, `points`, `height` | A shape drawn round the plan for context: its outline, either way round, on a floor (unstated, the ground floor), with a name and a height |
| `context[].base`, `footing` | SHT-44: how far its building goes below the ground (a basement) and how far below the ground its foundations reach, in metres; a footing is deeper than the base |
| a wall's `underpinning` | SHT-44: how far below its foot the wall is carried down, in metres, as a party wall is next to a basement dug beside it |

**Separating walls and what lies beyond.** `beyond` holds along every stretch of the wall that has
a room on one side only, so a wall can be a party wall for part of its length ([inside and outside
walls](#inside-and-outside-walls)). A separating wall that states nothing beyond it is read as one
to a common part, the one way a door through it is right. Such a stretch is neither inside nor
outside: it is `separating` in `wallSides`, drawn as the home's outer walls are, not external in
the IFC, never a way out and never an escape window, and the gross external area is measured to
its middle ([areas.md](areas.md)). A wall that states `beyond: "outside"` faces outside, whatever
its kind.

**Doors between homes.** A door, a doorless opening or an open side between rooms of two different
[flats](#flats-and-flat-types), or a door through a wall with a neighbour beyond it, is never a
route: a home is not left through another, and `opening/between-homes` says so. A door onto a
common part that is not drawn is a way on: the flat gets no "leads to a space that is not drawn"
note, and its floor's way out is said not checked, through the common parts
(`floor/not-checked-way-out-common-parts`). ARE-70: on a floor up in the building that no stair
joins to a drawn ground floor (a flat drawn on its own on the third floor), such a door, or an open
edge onto the common parts, is the floor's way out: every room is checked to reach it, and the
floor is said to go on through the common parts, never that no stair joins it to the ground floor
(`floor/not-checked-no-stairs`, `floor/no-stair`). A front door in a wall that marks nothing is read
as a door to the outside, high above the ground (`opening/door-out-above-ground`); mark its wall
`separating` or `beyond: "common"`, for any number of walls in one `grid_set` call, and it is the
way out. Every flat needs a front door, onto a room in no flat,
a common part, a space not drawn or the outside (`flat/no-front-door`). A flat entered only through
doorless openings or open sides, with no door or stair on its way in, is noted too
(`flat/entrance-without-door`).

**Open edges.** A virtual wall with a room on one side only is an open edge, never a door. Its
`beyond` says where it leads; unstated, it leads where the drawing says, to the outside (a way out,
as a terrace's edge is) or into floor no room claims (a way on, with no note). A dividing line,
a virtual wall with two rooms on its sides along any stretch of it, joins those two rooms and
nothing else (ARE-28): where it runs on beside one room only (into the body of a wall it meets,
past the end of a narrower room, or along a row of lines that meet end to end) it leads nowhere,
never outside, unless its `beyond` says so. Rooms text ends a dividing line where its two rooms
stop sharing an edge.

**Above and below.** A floor with more of the building above it (`common` or `neighbour`) has no
roof in any take-off, the 3D view or the IFC; one with more of it below has no ground slab, and is
not a ground floor, so a door from it to the outside is never a way out.

**Buildings.** Each building stacks its own floors from 0, so a garden studio's floor does not
stand on the house's. `grid_areas` gives each building's net, gross internal and gross external
area, the sums of its own floors', and its height. A floor no building names is stacked with the
others no building names. The list's own faults are named, worth a look, and the building is read
without them:

| Code | What it says |
|---|---|
| `plan/building-unknown-floor` | A building names a floor the plan does not have, with the floor most likely meant; it is left out |
| `plan/building-floor-in-two` | A floor is named by two buildings; it is in the one listed first only |
| `plan/building-duplicate-id` | Two buildings have one id; the first is read |

**Context.** A context shape is drawn, dashed, on its floor's plan, and framed with it. It is never
a wall, a room or a part of any building: it is in no area, check, count or export of the building,
so neighbours drawn for context add 0 m² (lab EL-17).

**Neighbours, footings and party walls in a section** (SHT-44). A section cuts every context shape
with a height that its line crosses: a mass from its `base` below the ground (unstated, the
ground; on an upper floor, that floor's level) up to its height, drawn lighter than the
building's own cut, with its name. A stated `footing` is drawn dashed under it down to its depth,
with its level. A wall's `underpinning` is drawn as a part of its own under the wall, never joined
into its cut. A party wall (a `separating` wall, or one with a `neighbour` beyond it) is drawn as
shared: a line up the middle of its cut, the line it is shared on. Each is listed under the
drawing, in `grid_view kind=section`'s text and in its `section.context`. An elevation of a side
whose every wall is a party wall says so.

All of these are optional and never defaulted, so a plan written before them reads exactly as
before (version 1).

## A way out that leads somewhere, and rooms to let

A way out is a door or doorless opening a person fits through ([tolerances.md](tolerances.md),
`passableWidth`) that leads to open air, on a floor at the ground (MSG-17). Two things that once
counted no longer do:

- **A courtyard closed in on every side.** A door through a wall stated `exterior` onto outside
  floor that walls close in on every side, a courtyard or a light well no room claims, leads to
  open air only if a door or doorless opening leads on from it, with no room on either side, to
  floor no wall encloses: a gate or a passage to the street. Without one the door is not a way
  out. Where it is why the floor has none, `opening/into-closed-court` names the door beside
  `floor/no-exit`; beside a street door it says nothing, as a courtyard door. A courtyard drawn as
  a room (an [outdoor space](#outdoor-space-roofed-or-open) or a room of no use) was read this way
  already: a route leaves through it only by a door from it to the outside.
- **A door to the outside above the ground** is not taken as a way out, and where it leads (a
  balcony, a terrace, an outside stair) is not looked at: `opening/door-out-above-ground` is a
  `not-checked` line. A way out from an upper floor is followed down a stair ([stairs that join two
  floors](#stairs-that-join-two-floors)).
- **A door onto a floor much higher than its own** (LVL-17). A door or doorless opening between two
  rooms of one storey whose floors (their `floorOffset`) stand further apart than a step
  ([tolerances.md](tolerances.md), `passableRise`) is not a way through, and no route passes it:
  `opening/between-levels` names it with both rooms and both levels. A room whose only door it is
  has no route out. A door from or into a room used as a `stair` is a way through whatever the
  levels: the stair is how a person climbs between them. A dividing line between two such rooms
  is still an open side.
- **A door locked, out of use or exit only** (ARE-104). A door or doorless opening MAY state
  `state`: `locked` or `out-of-use` (closed for a time: works, a stair shut for repairs), which
  nobody passes either way, or `exit-only`, which a way out passes and a way in or a route between
  two rooms does not. Unstated, it is in use; a window's state is read as nothing. The route graph
  alone reads it, so the way-out check, `grid_measure what=route` and the walk all follow it: a
  room whose only door is locked has a door and no route out (`room/no-route-out`), a floor whose
  doors out are all locked has no door out that a person can pass (`floor/no-exit`), and an
  exit-only door is a way out for the check as any door is. A route says which doors on its
  floors it left out for their state (`doorStates`). It is not tied to the way a door swings.
  `grid_set_door_state` sets it and takes it off (`in-use`), so a door is never deleted to close
  it. Rooms text has no word for it yet: read back, a door with a state is given in Grid's own
  terms, so nothing is lost.

  ```json
  { "id": "stair-n-g", "wall": "core-n", "type": "door", "offset": 0.4, "width": 0.9, "height": 2.1, "state": "out-of-use" }
  ```

**Rooms to let.** A let is a [flat](#flats-and-flat-types), or a room whose `tenure` is `private`
in no flat when the plan marks some room `common` or `shared` (a house of rooms to let, student
rooms, a hotel). Where nothing is common, the private rooms are one household's and nothing is
asked. A let's way out goes through its own rooms and through rooms no let holds, up and down the
stairs; when every way out of it passes through a room another let holds, `room/through-another-let`
names the let and the rooms it goes through. A private bathroom, toilet, store or utility room in
no flat is an en-suite: no let of its own, and no other let passes through it. A let no route
reaches at all is said as before (`room/no-route-out`, `flat/no-front-door`).

| Code | When |
|---|---|
| `opening/into-closed-court` | the floor's only way out is a door onto a courtyard closed in on every side |
| `room/through-another-let` | every way out of a let passes through a room another let holds |
| `opening/between-levels` | a door or doorless opening between rooms whose floors stand further apart than a step, neither of them a stair |
| `opening/door-out-above-ground` (`not-checked`) | a door to the outside on a floor above the ground: not a way out, and where it leads is not looked at |

These are checks on the drawing, from Grid's own reading of it, and cite no document.

## Outdoor space, roofed or open

Read this when a plan draws a garden, a courtyard, a terrace, a balcony, a light well, a porch or
a carport. A room may be marked as outdoor space (CNT-7, C26), so the drawing shows it and the
figures leave it out.

```json
"rooms": [
  { "id": "garden", "name": "Back garden", "boundary": ["back-line", "plot-e", "plot-n", "plot-w"], "outdoor": "garden" },
  { "id": "porch", "name": "Porch", "boundary": ["ext-s", "por-e", "por-s", "por-w"], "outdoor": "porch" },
  { "id": "terrace", "name": "Terrace", "boundary": ["ext-n", "ter-w", "ter-n", "ter-e"], "outdoor": "terrace", "roofed": true }
]
```

| Field | What it states |
|---|---|
| a room's `outdoor` | That the room is outdoor space, and its kind: `garden`, `courtyard`, `terrace`, `balcony`, `light-well`, `porch`, `carport` or `other` (a driveway, a side passage). `true` is outdoor space of no named kind, read as `other` |
| a room's `roofed` | Whether a roof covers it. Unstated, a porch and a carport are roofed and every other kind is open. Read only with `outdoor` |

An outdoor space is drawn and measured as a room is, and to the building it is the outside:

- **Areas.** It is in no net, gross internal or gross external area, no area by use and no flat's
  area. It is listed apart, by kind and roofed or open ([areas.md](areas.md#outdoor-space)).
- **Walls.** A wall between a room and an outdoor space faces outside ([inside and outside
  walls](#inside-and-outside-walls)), and is external in the IFC. A wall that bounds outdoor space
  and no room (a fence, a parapet round a terrace, a balcony's edge, the plot drawn as dividing
  lines, a porch's or a carport's posts) is no part of the building: it is in no area and sets no
  storey height, so a tall garden wall leaves the house at its own height.
- **Checks.** It needs no door and no route of its own: a courtyard with no door, or a garden
  fenced in, gets no note. A route may pass through it, so a door onto a terrace or a garden is a
  way out when the space leads on to the outside, through an open edge or a door or gate in its
  fence; a door onto a terrace closed all round is not, and the floor's way out is said missing as
  before. A door onto a balcony above the ground is never a way out. No figure check reads an
  outdoor space, whatever its `use` says, and a bedroom window onto one is a window to the open air.
- **Slabs and roofs.** On the lowest level an outdoor space stands on the ground: the slab is the
  building's alone. Above it (a balcony, a roof terrace) it stands on a slab, as the floor does. Only
  a roofed one is roofed: the 3D view, the GLB, the OBJ and the IFC put a roof over a porch or a
  carport and none over an open terrace, a garden or a courtyard (lab EL-18). An open courtyard or
  light well above the lowest level that lies over open sky on the floor below has no slab either:
  the sky reaches down through every floor of it (LVL-12). A roofed outdoor space on a floor with
  no building to roof with it (a canopy on columns, drawn alone) is roofed at its stated `height`,
  else at the height of the tallest column standing in it, else at the storey's height; beside
  the building it is roofed with the floor, at the storey's height.
- **A courtyard not drawn as a room.** Floor the walls enclose that no room on its floor claims is
  read as floor someone has not drawn yet. It is read as open sky instead (LVL-12) when a window in
  a wall of a room looks into it, or when the greater part of it lies over open sky on the floor
  below (an open outdoor space there, or floor read as open sky the same way). Open sky has no slab
  and no roof in any view, export or section, a wall beside it faces outside, and the check does
  not call it floor no room claims. The areas still count it as floor no room claims: draw it as
  `outdoor: "courtyard"` to take it off them.
- **Exports.** The IFC writes it as an external space (`EXTERNAL`, `IsExternal` true), and
  `Grid_Space` holds its kind and whether it is roofed; its area there is outdoor area. In the GLB
  its floor's node carries `extras.gridOutdoor` and `extras.gridRoofed`; in the OBJ a comment
  `# grid-outdoor <kind> roofed=<true|false>` comes before its floor.
- **Rooms text.** A room line may end `outdoor <kind>` and then `roofed` or `unroofed`
  ([rooms-first.md](rooms-first.md)). A room marked `outdoor: true` has no words of its own there,
  so its floor is read back raw. The wall rooms text works out between a room and an outdoor space
  is an outside wall, `exterior` at the outside thickness, unless a line states it.

Both fields are optional and never defaulted, so a plan with no outdoor space reads, checks and
exports exactly as before (version 1).

An exposed edge can be a wall with `"virtual": true` for an open side, `"railing": true`
on a solid wall for a railing drawn as a line, or a solid wall with a stated `height`
for a parapet. In rooms text, outdoor sides that face no room default to virtual edges.

### Guards in sections and facades

A railing may say what kind of guard it is with `"guard"`: `"rail"` (a top rail on posts, the
kind when it says none), `"glass"` (a glass balustrade) or `"solid"` (a solid upstand). A wall
stating `guard` is a railing. Sections and facades draw every railing as its guard, as high as
the wall and of its kind, and never as a short wall: a section cuts the ones its line crosses
and shows the ones beyond facing you; a facade shows the ones on a floor's outside edge that
turn toward its side, a glass guard there as a balustrade with its base, posts and handrail (SHT-37).

Where the plan states no railing but a floor stands open to a drop, Grid draws a rail of its own,
`guardHeight` high (1 m, a drawing size, not a code figure), and a section lists it under what it
took: along an open edge with a room on one side and a void on the other (a gallery), along an
open edge with nothing beyond it on a floor above the ground (a balcony's open side, a
mezzanine's edge), and round a stated stair's opening in the floor it arrives at, except over the
edge the stair arrives at and where a wall already stands. An open edge between two rooms is no
drop and gets none. The plan file is never changed: state a railing to set its height and kind.

A raised terrace on the ground floor (a deck: `floor 0.45 outdoor terrace` in rooms text) is a
platform, not a drop (SHT-71): Grid takes no rail round it. Its open edges are drawn as the
platform's edge, solid on the plan and, on a facade, as a band from the deck's top down by its
frame (0.2 m, or half the height when that is less) as long as the deck; a guard is drawn only
where the plan states a railing.

## Rooms with holes

A ring gallery round a courtyard, or a car park round a core, is one room with a hole in it. Its
`boundary` lists the walls round the outside, as for any room, and `holes` lists the walls round
each hole, one list per hole, in the order they are met going round it:

```json
{ "id": "ring", "name": "Ring gallery", "boundary": ["os", "oe", "on", "ow"], "holes": [["cw", "cn", "ce", "cs"]] }
```

The room's floor is its outline less each hole, measured to the faces of the hole's walls that
look into the room, so those walls are not floor either. That one area is what the room's area,
the 2D drawing, the size check and the comparison of two plans give. Its label goes on its
floor, never in a hole; the 3D floor, the OBJ and GLB floors, the IFC space (as a profile with
voids) and the DXF (one more closed outline on the rooms layer) all leave each hole open, and the
floor's slab and roof are open over the floor inside a hole that no room fills. A door in a hole's wall leads from the room to whatever is in the hole: a room drawn
there, or the outside. A plan with no `holes` reads and measures as before.

| Code | What it says |
|---|---|
| `room/hole-outside` | A hole that does not lie inside its room with floor all round it: it reaches or crosses the outline. The room is not drawn |
| `room/holes-overlap` | Two holes of one room that overlap or touch. The room is not drawn |

A hole whose wall list cannot close, or is out of order, gets the same codes as an outline
(`room/unclosed`, `room/out-of-order`, `room/inside-out`), and the line names the hole.

## A dividing line that carries a wall above

A dividing line (`"virtual": true`) is open on the floor. It may carry a wall above a height
(SHT-61): an arcade between a nave and its aisles, open below the arches with a clerestory wall
over them; a bulkhead or a beam's downstand between two open rooms. `above` states it, in metres
from the line's floor:

```json
{ "id": "arcade", "start": [20, 10], "end": [0, 10], "virtual": true, "above": { "from": 6, "to": 14, "thickness": 0.6 } }
```

- `from` is the wall's underside: below it the line is open.
- `to` is its top. Left out, it rises as a solid wall on the line would: to the highest room either
  side that states its `height`, else the floor's `height`, else 2.70 m.
- `thickness` left out is a solid wall's, 0.20 m.

The section cuts the carried wall from `from` to its top and draws its faces beyond the cut; the
3D view, its stills and the 3D files raise it there, over the line drawn on the floor. Everything
else reads the line as before: the rooms either side are one open space on the plan, their areas
meet on the line, and a route crosses it. Only a dividing line carries a wall: `above` on a solid
wall, or a `to` not above `from`, is refused when the plan is read. Set it with `grid_set`
(`parts: ["arcade"]`, `set: { "above": { "from": 6 } }`).

## A curved wall

A wall may be an arc of a circle (CNT-18). It states `arc`: its `centre`, and its `sweep`, the
angle in degrees it turns through round the centre from `start` to `end`, counter-clockwise
positive as every turn in a plan is. Its radius is the distance from the centre to `start`, and
`end` lies on the circle where the sweep takes it. A whole circle sweeps 360 (or -360), and its
`start` and `end` are one point:

```json
{ "id": "round", "start": [8, 5], "end": [8, 5], "thickness": 0.2, "height": 2.7, "kind": "exterior", "arc": { "centre": [5, 5], "sweep": 360 } }
```

A round room is that one wall (`"boundary": ["round"]`); a half-round bay is a straight wall's
worth of room with one wall of `"sweep": 180` across its open side; a stair tower is a room of
one curved wall on each floor. A wall that states no `arc` is straight, and a plan with none
reads exactly as before (version 1). An `arc` Grid cannot read (with no centre, or a sweep of 0
or past a whole turn) is read as not stated, as a door's hinge is: the wall is drawn straight,
and `grid check` says so (`plan/value-left-out`).

The wall grows half its thickness either side of its curve, as a straight wall does of its line
(C1); its `left` face is the one on the left going from `start` to `end`, the inside of a
counter-clockwise curve. An opening's `offset` and `width` are measured along the curve (C2). A
window follows the curve (VEW-77): the gap it leaves, its lines in plan and the wall over and under
it bow with the wall, and in 3D its frame and glass are split into facets at the curve's stations,
each inside the wall's faces, so a wide window in a bay no longer flattens it. A door's leaf is
rigid: it stands straight between the two edges, so a 0.90 m door on a 3 m radius has a leaf
0.897 m across, and swings from that straight edge.

An opening may carry on past the end of its wall onto the next wall when the two are one smooth
run (VEW-77): they meet end to end with no third wall at the joint, turn by no more than
`smoothRunTurn` (5 degrees) there, and are as thick and as high, both walls or both dividing
lines. Its `offset` and `width` are measured on along the run from its own wall's start (a
negative `offset` runs back past the start). So a 0.90 m door fits on an outline traced by many
short walls, and a window where two arcs of an oval meet crosses the joint. Each wall of the run
leaves its gap, and the opening is drawn and counted once, on its own wall. Past the end of the
run, or at a corner, `opening/out-of-wall` refuses it as before. On a whole circle an opening may
run round past the circle's start (`offset + width` more than its length, or a negative
`offset`); only one wider than the whole circle is refused.

Grid works the room's outline out along the inside face of the curve, piece by straight piece,
each no more than `arcSagitta` (1 mm) off the curve and turning no more than `arcStep` (0.03
radians): a round room of 2.9 m inside radius measures 26.417 m² against the 26.421 m² of the true
circle, 0.016% short. The same pieces are what the area, the spaces, the outside walls and
the checks read; the gross internal area cuts a curved outside wall from the floor as one band
along those pieces, so a plate with round corners measures as a square one does (CNT-22). The 2D drawing, the sheet and the DXF draw the wall's faces as arcs; the 3D
view raises it as flat pieces mitred to each other, with a lintel over each hole. What each
export writes as pieces it says ([commands.md](commands.md#what-an-export-leaves-out-hnd-6)).

Rooms text writes straight walls: a floor with a curved wall is read back in Grid's own terms
(`raw wall` lines), which keep the curve. The room edits (move a side, merge, split, add a room
against a wall, stretch) leave a curved wall as it is and refuse a change that would move or cut
one. A curved wall an edit does not touch is no reason to refuse it: two rooms that share a
straight wall merge though either has a curved wall round it (CNT-22); an opening on it can still be widened, moved along it from its start or end, or turned.
A curved wall that lies wholly on one side of a change is carried whole, its ends and centre
moved together and its sweep, doors and windows as they were (WRT-91): a stretch moves a curve
whose two ends are beyond its line (a bay on the front that grows, an apse or a round pavilion
on that side); moving a side moves a curve in it or with both ends on it (a bay between two
pieces of a front, an apse on a nave's end wall), and a bay in line with a side is part of that
side by its compass word; a split takes a rectangle with a curve in one side, its curve given to
the part it lies in. A curve with one end each side of the line, one end on a moved side, or
under a new wall is still refused by name.

Squaring a scan leaves a curved wall as it is, and refuses to square a wall that ends on one.
The wall faults leave a curved wall out: none of them is about one, and `grid tidy` moves none.

| Code | What it says |
|---|---|
| `wall/arc-ends-apart` | The wall's end is not on its circle where the sweep takes its start, by more than `arcEnds` (5 mm): the line says where the end should be. The wall is not drawn |
| `wall/arc-too-tight` | The radius, from the centre to the start, is no more than half the wall's thickness, so its inside face has no curve. The wall is not drawn |

## Ellipse and free-curve walls

A wall may be part of an ellipse, a smooth curve through points, or a CAD polyline of straight
and arc pieces (ARE-133, C37). It states one of these, never with `arc` or `face`:

| Field | What it holds |
|---|---|
| `ellipse` | `centre`; `radii`, the first along the direction `turn` degrees counter-clockwise from +x (0 when left out), the second across it; `from` and `to`, the angles it starts and ends at, in degrees of the ellipse's own parameter: a point is the centre plus `cos t` of the first radius and `sin t` of the second, as a CAD ellipse is written. It runs counter-clockwise when `to` is more than `from`; 360 apart is a whole ellipse, whose `start` and `end` are one point. `start` and `end` must be where the angles put them |
| `spline` | `through`: the points a smooth curve passes through between `start` and `end`, at most `freeCurvePointsMost` (200). When `start` and `end` are one point, the curve closes on itself smooth all round, through two points at least |
| `polyline` | `through`: the points between `start` and `end`, and `bulges`: one per piece, one more than the points. A bulge is what a CAD polyline gives: 0 for a straight piece, 1 for a half circle, the tangent of a quarter of the piece's turn, positive counter-clockwise |

```json
{ "id": "oval", "start": [8, 0], "end": [8, 0], "thickness": 0.3, "height": 4, "kind": "exterior", "ellipse": { "centre": [0, 0], "radii": [8, 5], "from": 0, "to": 360 } }
{ "id": "pod", "start": [20, 0], "end": [20, 0], "thickness": 0.2, "height": 3, "spline": { "through": [[24, 1], [25, 5], [22, 8], [18, 7], [16, 3]] } }
{ "id": "bay", "start": [0, 0], "end": [8, 0], "thickness": 0.2, "height": 3, "polyline": { "through": [[3, 0], [5, 0]], "bulges": [0, 1, 0] } }
```

The smooth curve passes through every point and never loops or turns back between two of them
(a centripetal Catmull-Rom curve). When the plan is read, Grid follows each such wall with
curved walls of its own (C21): a polyline with its own pieces, an ellipse or a smooth curve with
pairs of tangent arcs that stand no more than `freeCurveFit` (1 mm) off the true curve, at most
`freeCurvePiecesMost` (400) of them. They are the walls `<id>.1`, `<id>.2`, ... from the wall's
start, each with the wall's thickness, height, kind and other fields (a sloping top shared out
along them, another tool's identity on the first only), and they meet without a kink, so a door
or window may run across a joint. A room that lists the wall lists them in its place, in the order
it goes round; an opening on the wall stands on the piece its `offset`, measured along the
curve, falls in; a finished face of the wall is a finished face of each. So every measure,
check, drawing and file reads the curve: an oval hall of 8 m by 5 m measures within a few
hundredths of a percent of its true area, and a free-form room is one wall. The drawings give
these arcs no radius dimensions of their own.

The plan file keeps the wall as written: the commands that change a plan read it whole, and the
pieces are the reading's (`curveOf` names the wall each piece follows). An edit that moves a
free-curve wall's ends, or a pattern on one, takes its straight line from `start` to `end`; move
it by writing its curve again. Rooms text does not write these walls yet.

| Code | What it says |
|---|---|
| `wall/curve-ends-apart` | An ellipse wall's `start` or `end` is more than `arcEnds` (5 mm) from where its angles put it: the line says where they should be. The wall is drawn straight from its start to its end |
| `wall/curve-too-tight` | Somewhere the curve bends round a radius no more than half the wall's thickness, so its inside face has no curve to follow: the line says the radius and where. The wall is drawn straight |
| `wall/curve-not-drawn` | Two points one after the other in one place, a closed curve through one point only, more than `freeCurvePiecesMost` arcs, or a piece's id (`<id>.<n>`) another part already has. The wall is drawn straight |

## Opening patterns

A facade's rhythm may be stated once, in the plan's `patterns` (LVL-8): one opening, the wall it
goes in, how many or how far apart, the margins kept clear at the wall's ends, and the floors
above to repeat it on. Rooms text writes one on a room's side (`pattern dock in wh south, 60 doors
3 x 3.2, margins 1`, WRT-109), and Grid works out the wall and its margins.

```json
"patterns": [
  { "id": "north-row", "wall": "gn", "opening": { "type": "window", "width": 1.2, "height": 1.4, "sill": 0.9 },
    "count": 4, "margins": { "start": 1, "end": 1 }, "floors": ["first", "second"] }
]
```

| Field | What it states |
|---|---|
| `id` | The pattern's id, unique in the plan like every id |
| `wall` | The wall the openings go in, by id |
| `opening` | The opening repeated: `type`, `width`, `height`, `sill` (0 when unstated), its `kind` and the part that opens (`opens`, CNT-14) and, for a door, `hinge` and `swing`, as an opening states them. On a wall above drawn the other way, `hinge` and `swing` are turned with it, so each door hangs from the same jamb and opens to the same side |
| `count` | How many: spread evenly, the first one's near edge at the start margin and the last one's far edge at the end margin; one alone sits in the middle |
| `spacing` | How far apart, centre to centre, in metres: the first at the start margin, as many as fit before the end margin. With `count` too, that many, from the start margin |
| `margins` | `start` and `end`: metres kept clear from the wall's start and from its end, along its axis, as an opening's offset is measured. Each 0 when unstated |
| `floors` | Optional: the floors above to repeat it on. On each, the openings stand where they stand on the pattern's wall, on the wall of that floor in the same line, whichever way it is drawn |

A pattern states one of `count` and `spacing`, or both; with neither it is left out, as any part
Grid cannot read is (`plan/part-left-out`).

A pattern is never an opening. Grid expands it into plain openings, with ids
`<pattern>-<floor>-<n>` (`north-row-first-2`), before it draws, measures, checks or exports the
plan, so every view, the checks (a window a pattern places counts for escape like one placed by
hand), the schedules and every export read plain openings only: a plan with a pattern exports
exactly the DXF, IFC, OBJ and GLB of the same plan with those openings written out by hand. Each
offset is kept to the micrometre, as a person writes it. The file keeps the pattern, never its
openings: `grid write`, `grid tidy` and the tools that change the plan leave `patterns` as the
file has them, and rooms text (`grid describe --as rooms`) holds the openings the file states and
says the patterns are kept apart. A pattern on a wall that moves follows it; one whose wall is cut
or renamed by an edit names a wall that is gone, and says so.

What a pattern cannot place is said, never dropped in silence. Each is left out, the rest placed:

| Code | What it says |
|---|---|
| `pattern/unknown-wall` | It names a wall the plan does not have (with the nearest id), or one two walls share. None of its openings is placed |
| `pattern/does-not-fit` | Its openings do not fit between the margins: how much room they need and how much there is; or its spacing is less than its openings' width. None is placed |
| `pattern/unknown-floor` | It is to be repeated on a floor the plan does not have. Nothing is placed there |
| `pattern/no-wall-above` | On a floor it repeats on, no wall in the line of its own holds an opening's whole width: which openings are not placed there |
| `pattern/overlaps-opening` | One of its openings would lie over another opening on its wall, one placed by hand or by another pattern. That one is not placed |
| `pattern/id-clash` | An id it would give is another part's. That opening is not placed |

## Fixtures

A plan may list its fixtures and furniture in `items`: a toilet, a basin, a shower, a bath or a
kitchen run (base units with their worktop), and a bed, a table, a chair, a sofa, storage (a
wardrobe, a cupboard, shelves, a TV unit), an armchair, a stool, a desk, a rug or a plant
(CNT-42), or equipment: a rack, a generator, a pump, a tank, a fixed seat, a pew, an altar, a
fume cupboard, a lab bench, a safety shower, a kennel, an exam table, a clinical sink, and
`equipment` for any other thing, a plain box called by its label (CNT-47). Equipment is a
fixture: it takes the floor it stands on. Or a bathroom's or a kitchen's fitting (CNT-55): a
`bidet`, a `urinal`, a `vanity`, a `double-basin`, a `towel-radiator`, a `shower-screen`, a
`sink`, a `hob`, an `oven`, a `fridge`, a `tall-unit`, a `wall-unit`, and a commercial kitchen's
`range`, `fryer`, `prep-table`, `dishwasher` and `hood`, drawn with their label. Or a counter or
built-in joinery (CNT-62): a `counter` (a shop's, a café's or a bar's, a top on a solid base), a
`bench` (a built-in bench seat) and `joinery` for any other built-in unit, drawn with its label;
`bar` is read as a counter and `banquette` as a bench. Or a run of `shelving` (CNT-68), a
library's stack or a store's racking, a fixture whose width is its length along the run;
`bookcase`, `bookshelf` and `shelves` are read as it. Or a garden's thing (CNT-72): a
`fountain` (a basin with its jet), a `pergola` (posts at its corners and along its length, two
beams along its back and front and slats across it on top, laid out from Grid's own drawing
sizes `pergolaPost`, `pergolaSpan` and `pergolaSlats`; it takes no floor and what stands under it
does not stand in it) and a `planter`. These, and a `bench`, may stand in the open: one in no
room is not named for it, and one in no room or in outdoor space is seen in the elevations, each
of its blocks a face of kind `item`. Or a `deck` (CNT-77), a raised timber platform:
its width along its back (against the building), its depth to its front and its height the top
of its boards above the ground; furniture that stands in the open and that things stand on. It
MAY state `deck`: `joists` (metres between them, middle to middle), `posts` (the farthest apart
they stand) and `steps` (`side`, `front`, `left`, `right` or `back`, and `width`); each unstated
is Grid's own drawing size (`deckJoists`, `deckPosts`, `deckStepWidth`), and with no `steps` it
has none. It is drawn with its boards and its steps' treads, raised on its posts, and counted by
`grid_measure what=deck`; its steps reach past its footprint, which the checks read. A `kind` written
in a plain word for one is read as it, whatever its capitals: `WC`, `loo` and `lavatory` are
`toilet`, `tub` is `bath`, `washbasin` is `basin`, `fridge-freezer` is `fridge`; a word that is
none is named with the kind it most likely means. Or a point (CNT-52): an `extinguisher`, an `aed`, a
`call-point`, a `first-aid` point, a `sensor`, a `desk-point`, a game's `spawn` point, a
`camera`, and the fire and wayfinding set `you-are-here`, `hose-reel`, `fire-door` (the mark by a
fire door; the door is an opening of its wall), `exit`, `refuge` and `assembly-point`. A point
takes no floor and is in no item's way: Grid says nothing of a point on a wall, outside or on
another item. Its `size` is the size its symbol is drawn at and its `height` the height it is
shown at; its library entry, by its kind's name, gives both. A drawing that shows a point keys
each kind by its symbol. Or a light (CNT-70), a point too: a `ceiling-light`, a `pendant-light`
(a shade hung on a cord, its `height` its drop from the ceiling) and a `wall-light`; `light`,
`lamp`, `downlight` and `spotlight` are read as a ceiling light, `chandelier` as a pendant and
`sconce` as a wall light. A light's mounting height is its `elevation`, metres from its room's
floor to its underside, and it is checked against its room's height as every item is. It is
written to IFC as an `IfcFlowTerminal` typed by an `IfcLightFixtureType` (`POINTSOURCE`), and to
a GLB as a point light (`KHR_lights_punctual`) on its own node.

An electrical point (SHT-73) is a point too: a `switch` (a light switch), a `socket` and a
`data-point`, each drawn with its own symbol, its back against the wall it is fixed to and its
mounting height its `elevation`; `light switch`, `outlet`, `power point`, `receptacle`, `data
socket` and `network point` are read as their kinds. A drawing keys each by its name, and the
construction set draws them, with the lights, on a lighting and sockets sheet
([construction-set.md](construction-set.md#structure-and-services)). They are placed only: no
circuit, rating or load is stated or worked out.

Each item has a `kind`, `at` (the middle of its footprint), a
`size` (its width along its back and its depth to its front), a `height`, and may have a `turn`
(degrees, counter-clockwise; unturned, its back faces down the drawing), a `label`, a
`floor`, a `clearance` (metres of clear floor kept in front of it) and `clearSides` (CNT-47:
`back`, `left` and `right`, the same behind it and at its own left and right, facing out of its
front), `elevation` (CNT-55: metres from its room's floor to its underside, for a thing hung on a
wall; its `height` is then its own, underside to top), and `properties`, facts of the person's own (CNT-52, as below). An item may instead name
a library entry in `library`, which gives what it leaves out (CNT-20, C30: [library.md](library.md));
the reading records the values the entry filled in `fromLibrary`, which Grid sets and never writes
back: do not write it. Every other figure is the author's.

```json
{ "id": "wc", "kind": "toilet", "at": [9.575, 5], "size": [0.4, 0.65], "height": 0.8, "turn": 90, "label": "WC" }
```

CNT-62: any item may be curved, a bar or a bench round a corner of a lounge: `curve` gives the
`radius` of its middle line in metres, its centre `behind` it (its front bows out, unstated) or
in `front` of it (it wraps round what it faces). Its `size` is then its length along its middle
line and its depth across it, and `at` is the middle of that line, halfway along. It is drawn,
raised in 3D, exported and checked as the curved shape it is, never as a wall; a radius no more
than half its depth, or a length past a whole turn, is `item/bad-curve` and leaves it out. An
item may state `stools`, how many stand along its front: they are drawn there, spread along its
length, each 0.4 m across (`stoolSize`), raised in 3D and counted as seats, and take no floor. And
`pass`, the id of the opening it stands in as a serving pass (a kitchen's pass, a hatch, a bar's
opening between two rooms): that opening is then no way through for the routes and is named
blocked by none, and the item standing in it is not named as blocking it, standing in no room or
leaving its room. An item that names a pass whose hole it does not reach into, or an opening the
plan does not have, is `item/pass-astray`, and the opening is read as before. CNT-68: an item may
state `shelving`, `{"shelves": 6, "sides": 2}`: `shelves`, how many shelves high it is (a whole
number, one or more), and `sides`, 1 for shelves on its front only or 2 for a double-sided run
reached from its front and its back (unstated, read as 1). Its shelf metres are its width times
its shelves times its sides, and `grid_measure what=shelving` totals them; unstated, it has no
shelves counted, and a run of shelving that states none is named.

CNT-69: a pool, a tank or a pit set into a room's floor is an item that states `hollow`, never a
room drawn inside another: `{ "id": "pool", "kind": "pool", "at": [6, 5], "size": [8, 3],
"hollow": { "depth": 1.4, "water": 1.3, "coping": 0 } }`. `depth` is metres from the room's floor
down to its bottom, `water` metres of water over its bottom (unstated, it is dry), `coping` metres
its coping's top stands above the floor (unstated, flush), and `outline` its edge, points in metres
from `at` along its width and towards its front, turned with it (unstated, its footprint). Its
`height` is not read and may be left out, and with an outline so may its `size`. The kinds `pool`
and `pit` are for it; a `tank` with a `hollow` is a tank set into the floor. It opens its floor's
slab over its outline (an opening of kind `hollow`), is drawn in plan by its edge with water marks
(a dry one with its diagonals), in section and 3D by its lining and its water below the floor, and
its outline comes off its rooms' net area ([areas.md](areas.md)). `item/hollow-outline` (an error)
is an outline that crosses itself or holds no floor; `item/hollow-overflow` water above its coping;
`item/hollow-missing` a pool or a pit with no `hollow`. Rooms text does not write a hollow yet.

CNT-73: an item, a kitchen run most often, may state `run`, a run of fitted units along walls.
The item is the run's first leg (`size` its length along its back and the run's depth), and each
of `legs` (`length`, and `corner`: `in`, toward the run's front round a room's inside corner,
unstated, or `out` round an outside one) turns a right angle at the far end of the one before.
An L or a U is one item, its corners joined: the corner square is the earlier leg's. `units`
stand along its back in order from its start, each a `width` and a `kind` (`cupboard`, unstated,
`drawers`, `sink`, `hob`, `corner`, `appliance` for an appliance's slot, `filler`), a `label` and,
for a sink or a hob, its worktop `cutout` (width along the run by depth); they fill each leg from
past an inside corner's square to its far end. `worktop` gives its `thickness`, its `overhang`
past the units' front (none, unstated) and `stock`, the longest length a piece is cut from;
`plinth` its plinth's height and `cornice` the depth of the wall units a cornice runs along. It is
drawn as its outline with a line between each two units and its cut-outs, and raised in 3D a
block a leg. `grid_schedule of=worktops` is its cut list and `of=units` its units, and the
take-off stops skirting and floor finish at it (`grid_takeoff`).

A fixture is never a wall and never a room: it adds no floor area and no finding, and the room
it stands in is the one that holds its middle. The 2D drawing, the sheet and the DXF (layer
`GRID-FIXTURES`) draw its symbol to scale inside its footprint; the IFC file holds it as an
`IfcFurnishingElement` on its storey. The 3D view, the stills and eye views, the OBJ and the GLB
(`item_<id>`) raise it as a few plain blocks its kind gives, inside its footprint and up to its
height, on the floor of its room: a table and a desk a top on four legs, a chair a seat and a back,
a sofa and an armchair a seat, a back and two arms, a plant its pot and leaves, any other its
footprint to its height (CNT-42). `grid_schedule` counts the fixtures by kind with their
rooms, `grid_areas` gives each room with fixtures its free floor (its net area less the floor
they stand on), and each zone, flat and floor and the plan theirs ([areas.md](areas.md#free-floor)), `grid_measure` measures between fixtures and fits a box clear of them, and
`grid check` names a fixture that runs into a wall or is taller than its room. A fixture is an
obstacle (CNT-13): a door whose leaf swings into it names it, and `grid_measure what=use` and
`what=route` with a width measure the turning circle, the way through and the floor round each
fixture clear of them ([use indicators](tool-server.md#use-indicators-will-it-fit-can-you-turn-is-the-window-blocked)). Furniture is drawn,
exported, measured and checked as a fixture is, and takes the floor it stands on from the free
floor beside the fixtures, given apart (CMD-96, [areas.md](areas.md#free-floor)). The DXF
writes each item as a block ([library.md](library.md#the-dxf-each-door-and-fixture-a-block)).

A rug lies on the floor (CNT-42): other items stand on it without standing in each other, and it
is in no item's clear floor, no doorway, no way through and no fixture's space; it is still
drawn, exported and counted.

An item hung above the floor (CNT-55, `elevation`) is raised to it in 3D, the section and the
IFC, and is too tall when its top passes its room's height. It stands in another item only where
their heights meet, so a wall unit over a kitchen run stands in nothing. From `itemRaised` (1 m)
up it hangs above the plan's cut: it is drawn dashed with no fill, over what stands under it
(in the DXF on `GRID-FIXTURES-ABOVE`), takes no floor and stands in no clear floor another keeps.
A sink, a hob and a shower screen are set into or onto another item and stand in none. The IFC
writes a sanitary fixture (a toilet, a basin, a shower, a bath, a bidet, a urinal, a vanity, a
double basin, a sink, a clinical sink, a safety shower) as an `IfcFlowTerminal` typed by an
`IfcSanitaryTerminalType` of its kind, and a towel radiator as one typed by an
`IfcSpaceHeaterType`; every other item stays an `IfcFurnishingElement`.

Rooms text writes an item in an `item` line, against a side of a room with its turn worked out or
at a point (CNT-45, [rooms-first.md](rooms-first.md#items)), and `grid_add_item`, `grid_move_item`
and `grid_remove_item` add, move and take one out. An item whose back stands against a wall's
face (to within `itemIntoWall`) moves with that wall when a change or a rewrite moves it, and
one in a corner keeps to both walls. An item put against a side or in a `corner`, with a `gap` of 0 when none is said, lies on the wall's inside face, not its centre line, and where the clear floor it keeps in front of it is cut short by a wall, another item or a door's swing it is placed all the same and answered with a line worth a look that gives the room it needs (WRT-124). `grid_find` and `grid_count` take `fixture` and `furniture`
as kinds of part, `grid_view` gives each item's box, and `grid_schedule of=fixtures` lists them.
A phone scan's furniture and appliances come in as items too (a fridge or a stove as storage,
labelled with what the scan calls it), and each scanned door keeps whether the scan saw it open
as the fact `scannedOpen`.

A kind Grid does not hold
is left out with a note, and the rest of the plan is drawn; a kind is added through the kinds
registry ([library.md](library.md#adding-a-kind-of-thing)).

| Code | What it says |
|---|---|
| `item/unknown-kind` | A kind Grid does not hold, such as a piano. The item is left out |
| `item/too-large`, `item/no-size` | A number Grid does not accept, or no size. The item is left out |
| `item/duplicate-id`, `item/unknown-floor` | An id another part has, or a floor the plan does not have. The item is left out |
| `item/outside-rooms` | Its middle is in no room on its floor |
| `item/into-wall` | It reaches more than 5 mm into a solid wall |
| `item/too-tall` | It is higher than the room it stands in |
| `item/leaves-room`, `plan/column-in-item`, `plan/column-overlap` | An item whose floor hangs out of its room through a doorway or an open side, a column standing in an item, and a column standing in another column |
| `plan/column-in-opening`, `plan/column-in-partition` | A column standing more than 5 mm in a door's or a window's hole (`hits` names the opening), and a partition drawn on through a column, past it both ways (`hits` names the wall). A column in any other wall, or a partition stopping at one, is not named; curved walls are not looked at |
| `item/unknown-library`, `item/overlap`, `item/clearance-blocked` | A library name no library holds, an item standing in another, and something in the clear floor an item keeps ([library.md](library.md#what-grid-checks)) |
| `opening/door-hits-item` | A door's leaf swings into the fixture: the line names it by its label, kind and id, `Door "d1" hits "Table 2" (kitchen run "table-2") when it opens` |
| `item/blocks-doorway` | It stands within 0.3 m (`useApproachDepth`) in front of a doorway's hole: the line says how much of the hole it covers and the clear width left, as an indicator |
| `item/blocks-window` | It is higher than a window's sill and stands within 0.3 m in front of it: the line says how much of the window it covers, as an indicator |

## Columns and a structural grid

Read this when the building stands on columns: an open office, a warehouse, a car park, a carport.
A column is a thing of its own (CNT-16, C25), never a very short wall, a room or a fixture, so it
comes off the room's area, exports as a column and draws as one.

```json
"columns": [
  { "id": "c1", "shape": "square", "width": 0.4, "at": [7.5, 10], "height": 6 },
  { "id": "c2", "shape": "round", "width": 0.5, "at": [15, 10], "label": "C2" },
  { "id": "c3", "shape": "square", "width": 0.3, "depth": 0.6, "at": [22.5, 10], "turn": 90, "through": "first" }
],
"grids": [
  { "id": "main", "name": "Main grid", "origin": [0, 0], "x": { "spacing": [7.5, 7.5, 7.5, 7.5] }, "y": { "spacing": [10, 10] } }
]
```

- `shape` is `square` or `round`. `width` is a square column's side along its own x and a round
  column's diameter; `depth` is a square column's side along its own y, and unstated it is as wide
  (a square). A round column with a `depth` is refused. `at` is its middle; `turn` turns a square
  column counter-clockwise, in degrees.
- `floor` is the floor it stands on (unstated, the ground floor). `through` names the highest
  floor it rises through, as a wall's does ([Walls through floors](#walls-through-floors-and-floors-that-line-up)):
  one column on each of those floors. `height` is how high it stands above the floor it rises
  through; unstated, it is that floor's storey height. A `through` that reaches no floor above its
  own is said (`plan/column-through-floor`), and the column stands on its own floor only.
- The room a column stands in is found from the outlines, never named: the smallest room on its
  floor whose floor holds its middle, zones aside. The floor it covers inside that room's outline
  comes off the room's net area ([areas.md](areas.md)), on each floor it stands on.
- A column with an id another part has, on a floor the plan does not have, or too large to build
  is left out of every view, measure and export (`plan/column-duplicate-id`,
  `plan/column-unknown-floor`, `plan/column-too-large`).
- It is drawn cut through, as the walls are, filled in the outside walls' tone, and is in the
  drawing's key. The IFC writes each as an `IfcColumn` on its own floor's storey, swept from that
  storey's level to its top, with its length, cross-section and volume; the DXF puts it on its own
  layer (`GRID-COLUMNS`), a round one as a true circle; the OBJ and the GLB hold a solid for each
  (`column_<id>`); the 3D view and the sheet's still show it. `grid_takeoff` counts the columns by
  shape and size, with their metres and volume, and `grid describe` says each floor's.
  `grid_find` and `grid_count` take `kind: ["column"]` and ask of them by room, room use, shape
  and size (CMD-53, [the tool server](tool-server.md#what-stands-in-a-room)).

A structural grid is a named set of lines the columns are set out on. Its `x` lines run along the
grid's own y, the first through `origin`, each `spacing` metres past the one before; its `y` lines
run along its x. `turn` turns the whole grid counter-clockwise, in degrees. A set's `names` name
its lines in order, one each (a set with no spacing is one line); unstated, the x lines are
numbered 1, 2, 3 and the y lines lettered A, B, C, then AA, AB. The schema refuses names that do
not match the lines, two lines of one grid with one name, and more than 100 lines in a set
(`gridLinesMost`). `floors` names the floors it is drawn on; unstated, every floor, and a floor it
names that the plan does not have is said (`plan/grid-unknown-floor`).

The grid is drawn only: each line a chain line running `gridOverrun` (1.5 m) past the outermost
line across it, its name in a circle past both ends, and its spacing dimensioned line to line
along the lines' start and in all along their other end (dimensions of kind `grid`, to the lines'
centre lines). Both looks draw it, so it is on the screen, in every picture, on the sheet and in
`grid draw`; the DXF puts the lines, circles and names on `GRID-STRUCTURAL-GRID` and the spacing
with the other dimensions. It is in no measure, check or count, and places no column: a column
states its own `at`.

A grid may be radial (WRT-83): it states `polar` with its first ring's `radius`. Its `origin` is
then its centre, its `x` lines are rays out from it, the first at `turn` degrees and each `spacing`
degrees counter-clockwise past the one before (less than 360 in all, else refused), and its `y`
lines are rings, the first `radius` metres out and each `spacing` metres past the one before.

```json
{ "id": "P", "origin": [15, 10], "turn": 0, "x": { "spacing": [45, 45, 45, 45, 45, 45, 45] }, "y": { "spacing": [3] }, "polar": { "radius": 5.9 } }
```

Each ray runs from `gridOverrun` inside the first ring to past the last, named past its outer end.
Each ring is an arc from before the first ray to past the last, named past both ends, drawn and
exported in pieces of at most `gridArcStep` (5 degrees); when the rays go all the way round (the
gap after the last ray is no wider than the widest between rays), each ring is a whole circle,
named once in that gap. The rings are dimensioned ring to ring along the first ray. A stretch moves
a radial grid whole with its centre, or leaves it. Rooms text writes both kinds and sets columns
out on them ([rooms-first.md](rooms-first.md#structural-grids)).

### Downstand beams and services zones

A set of a grid's lines may carry downstand beams (SHT-42), one along each line, from the first
line across it to the last (a ray from the first ring to the last, a ring from the first ray to
the last). `beam.depth` is how far it hangs under the slab or flat roof over the floor, in metres;
`width` is across its line (unstated, `beamWidth`, 0.3 m); `lines` names the lines of the set that
carry one (unstated, every line; a name the set does not have is refused) and `floors` the floors
whose ceiling it hangs under (unstated, the grid's own floors). A floor or a room may keep a
services zone, `servicesZone`, metres under that same underside (ducts, sprinklers, a ceiling's
void); a room's is read before its floor's.

```json
"grids": [
  { "id": "g", "origin": [0, 0], "x": { "spacing": [7.5, 7.5, 7.5], "beam": { "depth": 0.5, "width": 0.4 } }, "y": { "spacing": [10, 10] } }
],
"floors": [{ "id": "p1", "name": "Deck 1", "level": 0, "height": 2.6, "servicesZone": 0.3 }]
```

A room's lowest soffit is the lowest of its ceiling, the underside of every beam over it, its
services zone's lower edge and its lowered ceiling zones; its clear height is from its own floor
to that soffit. A section cuts the beams on its line and sees those beyond, gives each room it
crosses its lowest soffit (`soffit`, with `clearHeight` in the section's data) and adds the soffit
to its detail chain beside the ceiling, so the clear height and the depth over it are read off
the drawing. The brief's `clear_height` figure is measured to it ([brief.md](brief.md)). Beams are
not yet in the 3D view, the elevations or the exports, and rooms text does not write them.

### Structure drawn for the engineer

A plan may say which of its walls carry load and draw its beams, slab spans and foundations for
the engineer (SHT-73, C25 reopened). Grid draws them; it never sizes, loads or works anything out.

- A wall with `"loadBearing": true` is drawn with its cut hatched, apart from the partitions, on
  every plan of its floor.
- `structure.beams`: each a beam from `from` to `to` under the ceiling of its `floor` (unstated,
  the ground floor), drawn as two dashed lines `width` apart (unstated, `beamWidth`, 0.3 m), as
  what lies over the plan's cut. A grid line's beam (above) is drawn dashed the same way. A beam
  here is drawn only: a beam that lowers a room's clear height is stated on a grid line.
- `structure.spans`: the way the slab a floor stands on spans, `way`, as `north-south` or
  `east-west` (read from the north the plan states, else the top of the drawing) or in degrees
  counter-clockwise from the plan's x. It is drawn as one arrow, a head at each end, across the
  middle of each panel: its `outline`, else each room it names in `rooms`, else each room of its
  `floor` that is not outdoor. Naming both `outline` and `rooms` is refused; a room id that is no
  room of its floor draws nothing.
- `structure.foundations`: each a foundation's `outline`, drawn dashed on its `floor`, unstated
  the lowest floor.

```json
"walls": [{ "id": "W01", "start": [0, 0], "end": [9, 0], "thickness": 0.2, "height": 2.7, "kind": "exterior", "loadBearing": true }],
"structure": {
  "beams": [{ "id": "B1", "from": [0, 3], "to": [9, 3] }],
  "spans": [{ "id": "S1", "way": "north-south" }],
  "foundations": [{ "id": "F1", "outline": [[-0.3, -0.3], [9.3, -0.3], [9.3, 6.3], [-0.3, 6.3]] }]
}
```

The construction set draws them, with the grid and the columns, on its structure sheet
([construction-set.md](construction-set.md#structure-and-services)). None of it is in a measure,
a check, the 3D view or an export.

## Parking bays and ramps

Read this when the plan holds a car park: a basement, a podium, a garage. A parking bay and a ramp
are things of their own (CNT-19, C29): a bay is never a room closed by dividing lines, and a ramp
is never a flat room with its slope in its name, so each floor counts its bays and a ramp's slope
is a number.

```json
"bays": [
  { "id": "bay-1", "number": "1", "at": [4.85, 15.4], "width": 2.5, "length": 4.8, "floor": "B1" },
  { "id": "bay-9", "number": "9", "at": [17.25, 5.1], "width": 2.5, "length": 5, "turn": 0, "floor": "B1" }
],
"ramps": [
  { "id": "ramp", "name": "Car ramp", "from": "B1", "to": "ground", "width": 3.2, "run": [[1.8, 9], [1.8, 27]], "slope": 16.7 }
]
```

- A bay's `at` is its middle, `width` its size across (side to side) and `length` its size along
  (the way a car drives in), in metres. Unturned its length runs along the plan's y; `turn` turns
  it counter-clockwise about its middle, in degrees. `number` is its number as marked, as text
  (`"12"`, `"B1-07"`). `floor` is the floor it is on (unstated, the ground floor).
- ARE-88: `kind` says what a bay is for: `standard`, `ev`, `accessible`, `parent-child`,
  `motorcycle`, `compact` or `van` (another word is refused). A bay that states none counts as
  standard. Set it with `grid_set` on the bays' ids (`kind` of `bay`), never in the number. The
  drawing writes a short mark under the number of every bay but a standard one (`EV`, `A`, `PC`,
  `M`, `C`, `V`). `grid_takeoff` and `grid describe` count each floor's bays by kind beside the
  count by number (`kinds`), when any bay on the floor states one.
- Bays are counted per floor, numbered or not, and a floor's numbers are listed in number order (2
  before 10). A bay takes nothing off the area of the room it stands in: a car park's floor is its
  room's. Two bays of one floor with one number (`plan/bay-number-repeated`) and two bays that
  share more than `bayOverlap` (0.01 m²) of floor (`plan/bays-overlap`) are said, and both are
  counted. A bay with an id another part has, on a floor the plan does not have, or too large to
  build is left out of every view, count and export (`plan/bay-duplicate-id`,
  `plan/bay-unknown-floor`, `plan/bay-too-large`).
- ARE-118: a bay is held to what stands round it, each a warning naming the other part in
  `hits`: a bay reaching into the solid of a straight wall past `bayClash` (0.02 m)
  (`plan/bay-in-wall`; a bay in an opening's hole is not in the wall), standing on a column past
  the same (`plan/bay-on-column`), standing within `bayDoorwayDepth` (1 m) in front of a door or
  a doorless opening across part of its hole (`plan/bay-blocks-doorway`; a bay square behind a
  garage or roller door and within its width is the one the door serves), standing by its middle
  in a room whose stated use is neither parking nor other (`plan/bay-in-room`), or in no room on
  a floor that has a parking room and not on a car park of the site (`plan/bay-outside-rooms`).
  Curved walls and dividing lines are not looked at. `grid_find`, `grid_count` and `grid_fields`
  ask of bays as `kind=bay`, and `grid_measure what=between` measures from one.
- A ramp is stated once across the two floors it joins, as a [stair](#stairs-that-join-two-floors)
  is: `from` and `to` are the floors (either may be the higher), `width` its width across its
  middle line, and `run` that middle line from its edge on `from` to its edge on `to`; each point
  between is a turn. A straight ramp may say `start` and `end` instead of `run`. Its middle line
  may run past the floor's outline: a ramp out of a basement ends in the street.
- The two levels it joins are its floors' levels in metres ([Floor levels and
  heights](#floor-levels-and-heights)). Grid works out its rise (the upper level less the lower),
  its length along its middle line on plan, and its slope: the rise per 100 m of that length, in
  percent, and the same as "1 in n". `slope` states the slope the design means, also in percent.
  Grid keeps it beside the worked one and never puts one in place of the other; when the two are
  more than `rampSlopeDiffers` (0.5 percentage points) apart, it says so
  (`plan/ramp-slope-differs`), with the rise and the length.
- A curved ramp (WRT-114): a middle line of four points or more standing on one circle at equal
  steps of at most `rampArcStep` (30 degrees), all the same way round, as a helix's are, is read
  as the arc through them. Its length is measured along the arc, its slab opening follows it, and
  the drawing gives its two edges and its middle line as true arcs with the up arrow at its upper
  end; on a floor it starts or ends on, the turn nearest that floor is drawn solid and its other
  turns dashed. One whose width is twice its middle line's radius or more would cross its own
  centre (`plan/ramp-past-centre`, a warning): it is drawn to the centre. The file holds only the
  points, so nothing new is written.
- A ramp whose middle line turns also gets the length and slope along its inner edge (the shorter,
  the steeper) and its outer edge, each offset half the width (`edges` in the take-off's ramps).
  A ramp steeper than `rampVerySteep` (40 %, Grid's own sanity bound, taken from no document), by its
  middle line or by its inner edge, is named (`plan/ramp-very-steep`) whether or not it states a
  slope, and kept.
- An end of a ramp may state its own level instead of its floor's (LVL-39), so a ramp from a
  footway or the street needs no floor written to hold that level: `fromLevel` and `toLevel` (metres,
  from the ground floor's floor level, as a floor's `elevation`), `fromGround` and `toGround` (`true`:
  the ground's level at that end of the middle line, from the site's `ground`, slope or spot levels),
  or `fromPoint` and `toPoint` (the `label` of a spot level in `site.spotLevels`, a kerb or a street
  point). An end states at most one of them. `from` and `to` still name the floor the end is drawn
  on, and one floor may hold both ends when an end states its level. The rise and the slope come
  from the stated levels. A point no spot level is labelled so leaves the ramp out
  (`plan/ramp-unknown-point`). A floor that states its `elevation`, holds nothing and is joined only
  by a ramp is a floor written to hold a level: Grid questions it (`plan/ramp-level-only-floor`) and
  never takes it as the ground floor, so the real floors keep their ground and their stairs.
- A ramp MAY state `profile` (LVL-45): how it climbs, stretch by stretch from its edge on `from`
  along its run, each `{ "slope": <percent>, "length": <m> }` (0 for a level stretch). One stretch
  MAY leave its `length` out, and Grid works it out from the rise the others leave. A 1 in 10 ramp
  with 1 in 20 transitions of 3.6 m at each end is
  `"profile": [{ "slope": 5, "length": 3.6 }, { "slope": 10 }, { "slope": 5, "length": 3.6 }]`.
  `grid_takeoff` and `grid describe` give each stretch from the lower end with its slope and
  length, and the length the profile takes in all. Grid says when the stretches do not climb the
  floors' rise by more than `rampProfileRiseDiffers` (0.02 m, `plan/ramp-profile-rise-differs`),
  and when they need a run longer or shorter than the one drawn by more than
  `rampProfileLengthDiffers` (0.05 m, `plan/ramp-profile-length-differs`), with the length they
  need. The schema refuses two stretches left to Grid, a level one left to it, and more stretches
  than a run may have points.
- The floors at a ramp's two ends are level. Where its slope changes by more than
  `rampGradeChange` (8 percentage points, Grid's own figure for the drawing) at one place, Grid
  questions it (`plan/ramp-grade-change`), naming the sharpest place: so a ramp with no profile
  steeper than that is questioned at its foot and its head until a gentler stretch is stated. The
  section and the 3D view still draw a ramp as one slope from floor to floor.
- A ramp may state `use` (CMD-107): `vehicle` (what a ramp that states none is), `pedestrian` or
  `shared`. A pedestrian or shared ramp is a way through for people, as a stair is: it joins the room
  each end of its middle line stands in (or the room a step past the end, away from the ramp), and
  routes between rooms and the way out go up and down it. The route names it as a step of type
  `ramp` with its slope in percent, and walks its length along its middle line. A ramp with an end in
  no room joins nothing. The access measures count it as no step and do not judge its slope. Rooms
  text does not write `use`; `grid_add_ramp` does.
- A ramp with an id another part has, a floor the plan does not have, the same floor at both
  ends, two floors at one level, a middle line with no length, or a number too large to build is
  left out (`plan/ramp-duplicate-id`, `plan/ramp-unknown-floor`, `plan/ramp-same-floor`,
  `plan/ramp-no-rise`, `plan/ramp-no-run`, `plan/ramp-too-large`). A slope within one floor, such
  as a ramp up to a front door, is not a ramp Grid reads yet.
- A ramp opens the slab of its upper floor over the whole of it, where the slab is (an opening of
  kind `ramp`, as a stair opens its), so the 3D view, the IFC's slab and `grid_takeoff`'s slab area
  leave the hole.
- VEW-101: a section cuts a ramp as a sloping slab, from its lower floor's level to its upper
  floor's, `rampDrawnThickness` (0.2 m) thick under its top, each turn a level square, and draws
  the ramp past the cut; the list under it says the thickness is Grid's. The 3D view and every
  still draw that slab, and each bay as its painted lines (`bayLineDrawn`, 0.1 m wide). The OBJ and
  GLB hold `ramp_<id>` and `bay_<id>` ([3d-files.md](3d-files.md)); the IFC an `IfcRamp` per ramp
  on its lower floor's storey, of an `IfcRampFlight` per straight stretch and an `IfcSlab`
  (`LANDING`) per turn, with a `Grid_Ramp` set (its floors, rise, length and slope), and each bay as
  an `IfcBuildingElementProxy` of type `parking bay`, named by its number, with a
  `Grid_ParkingBay` set (its number and kind), never a space; the DXF puts the bays (outline,
  number, kind's mark) on `GRID-PARKING-BAYS` and the ramps (outline, middle line, arrow, slope)
  on `GRID-RAMPS`, the categories `parking-bays` and `ramps` of a layer profile.
- CMD-125: a ramp is held to what stands round it, each a warning on the ramp naming the other
  part in `hits`; the ramp is still drawn and measured. Its top rises evenly along its middle line
  and its underside lies its upper floor's slab below. A column or the solid of a straight wall
  reaching past `rampClash` (0.02 m) into its footprint is in its way (`plan/ramp-on-column`,
  `plan/ramp-through-wall`): on its lower floor where its top is below the upper floor's
  underside, on its upper floor where the ramp passes under with less than `rampHeadroom` (2.2 m,
  Grid's own size) between them. A bay of the lower floor under it with less than `rampHeadroom`
  between its underside and the deck (`plan/ramp-headroom`, the headroom given) and a bay of the
  upper floor over it with less than that (`plan/ramp-under-bay`) are named. A door or doorless
  opening its middle line crosses is one it passes through: its middle further than
  `rampEndOffCentre` (0.15 m) from the opening's (`plan/ramp-end-off-centre`), or its width across
  the wall more than the hole (`plan/ramp-wider-than-opening`), is named. Within `rampEndReach`
  (1 m) of an end, on that end's floor, a wall with no opening where the line meets it
  (`plan/ramp-end-wall`), or an end before the near face or past the far face of the wall whose
  opening it meets (`plan/ramp-end-short`, `plan/ramp-end-overshoots`), is named. An end that
  meets no wall must land in a room of its floor, unless that floor is the one at the ground or
  the end states its own level (`plan/ramp-end-no-floor`). Curved walls and dividing lines are not
  looked at, and a floor's own check leaves these to the whole plan's.
- Each bay is drawn as its marking, its number in its middle; each ramp on both floors it joins,
  its outline, its middle line ending in an arrow head pointing up, and its slope written halfway
  along. Both looks draw them, so they are on the screen, in every picture, on the sheet and in
  `grid draw`, with entries in the drawing's key. `grid_takeoff` counts the bays on each floor
  with their numbers and gives each ramp's two levels, rise, length and slope as numbers (`bays`
  and `ramps`), and `grid describe` says each floor's.
- Rooms text writes them in lines of their own after the rooms (CNT-46): `bays <group> in <room>
  fill, 2.5 x 5, aisle 6` fills a room with rows of bays and their aisles, `bays ... along <side>`
  is one row against a wall, `bay <id> at x,y, ...` one bay, and `ramp <id> from <floor> to
  <floor> in <room>, 3.5 wide, helix` or `..., straight, runs north` a ramp, whose helix Grid
  writes as the points of its middle line round the circle ([rooms-first.md](rooms-first.md#parking)).
  `grid describe --as rooms` writes them back, and `grid write` keeps the file's bays and ramps
  when the text writes none. `grid_place_bays` and `grid_add_ramp` write the same through the tools.
- Whether a car can turn into a bay or up a ramp is a swept-path check: bays and ramps make one
  possible, and Grid does not make it. Nothing here says a bay or a ramp is large enough or not
  too steep: General guidance, not your local rules.

## Volumetric modules

Read this when the building is made of volumetric modules, boxes made in a factory: a modular
school, a block of flats, a tiny house. A module is a part of its own (LVL-33, C23): never rooms
whose walls Grid joins to the neighbour's, so two modules side by side keep two walls, the joint
between them is a gap and no floor area, and the plan can count its modules by type.

```json
"moduleTypes": [
  { "id": "classroom", "name": "Classroom module", "width": 3.6, "length": 12, "height": 3.2,
    "wallThickness": 0.15, "floorThickness": 0.25, "ceilingThickness": 0.2, "joint": 0.02 }
],
"modules": [
  { "id": "m-1", "type": "classroom", "at": [1.8, 6] },
  { "id": "m-2", "type": "classroom", "at": [5.42, 6] },
  { "id": "m-3", "type": "classroom", "at": [1.8, 6], "floor": "first" }
]
```

- A module type is a box: `width` its outside size across its own x, `length` along its own y,
  `height` from the underside of its floor to the top of its ceiling, and the thickness of its own
  walls, floor and ceiling, all in metres. `joint` is the gap it keeps from the next module.
- A module's `at` is its middle on the plan; unturned its width runs along the plan's x, and
  `turn` turns it counter-clockwise about its middle, in degrees. It stands on its `floor`
  (unstated, the ground floor), its underside at that floor's level: modules stack by standing on
  the floors above. `label` is its mark as you write it.
- Its gross area is its outside footprint and its net area the floor inside its own walls. Grid
  counts each module once, on its floor, under its type: `grid_schedule of=modules` gives the
  module count and the schedule by type, each type with its size, its count on each floor and its
  gross and net area each and in all, never counting a joint.
- Two modules of one floor that share more than `moduleOverlap` (0.01 m²) of floor are said
  (`plan/modules-overlap`), and two that stand closer than the joint their types state, by more
  than `moduleJointShort` (1 mm), are said with the gap and the joint (`plan/module-joint-narrow`);
  both are counted. A module with an id another part has, on a floor the plan does not have, of a
  type the plan does not hold, whose walls, floor and ceiling leave no room inside, or too large
  to build is left out of every count and export (`plan/module-duplicate-id`,
  `plan/module-unknown-floor`, `plan/module-unknown-type`, `plan/module-no-inside`,
  `plan/module-too-large`).
- The IFC writes each module as one `IfcElementAssembly` made in the factory, holding its floor
  (an `IfcSlab`), its four walls (`IfcWall`) and its ceiling, with a `Grid_Module` set of its
  type, its gross and net area and its joint.
- `grid_place_modules` places a row of modules of a type, side by side or end to end, the joint
  between them, on the floors named so they stack, and adds the type when it is new.
- Rooms inside a module, and the drawing of modules in the plan, the 3D view and the sheet, are
  not there yet; rooms text has no module line yet, and its read-back names the modules as what
  it does not hold.

## The plan's name

`name` is the plan's own name, as the `plan "<name>"` line of rooms text gives it. `grid write`
keeps it, and a rooms text with no `plan` line leaves the file's name as it is. The client and
check sheets head their pages with it (a name in `sheet.json` still names the client sheet), the
IFC project carries it, and `grid describe --as rooms` writes the `plan` line back. A plan with
no name is called after its file, as before. It is not the `title`, which is drawn on the picture.

`projectId` is the project's own id (QAR-5), which `grid init` writes. The IFC builds every
element's identity from it, with the element's kind, floor and id, so a re-export is recognised as
the same model whatever the file is called ([the project folder](commands.md#the-project-folder)). Keep it, and the parts'
ids, stable: a new id reads as a new element. A plan with none falls back to the file's name.

## The construction set's settings

`sheets` (C47, SHT-66) keeps the settings of the construction set `grid sheet` makes with the
design, so they travel with the plan: `template` (`iso`, A sizes, metres, sheets numbered A-01;
or `us`, ANSI sizes, feet and inches, A-101), `paper` (such as `A3`, `A1`, `ANSI B` or `ARCH D`),
`scales` (N in 1:N for `plan`, `elevation` and `section`), `north` (whether the plans carry a
north arrow), `dimensions` (`overall` and `rooms`, the dimension chains the plans carry),
`schedules` (`doors-windows`, `rooms`), and the title block's `status`, `drawnBy` and `checkedBy`.
Every field may be left out. A status left out prints `Draft`; the client, check and other
sheets print the status too.

```json
"sheets": { "template": "us", "paper": "ARCH D", "scales": { "plan": 48 }, "status": "For permit", "drawnBy": "AB" }
```

The words file beside the plan, `<plan>.sheet.json`, may hold the same `sheets` and still reads;
so may the firm's `firm-standards.json`. **The plan's own `sheets` wins**, field by field: a field
the plan states is taken from the plan, one it leaves out from the words file, then from the
firm's file, then from the template ([the construction set](construction-set.md#the-settings-and-which-wins)).
A field Grid cannot read is left out of the plan and named, as any other (`plan/value-left-out`).

## Accepted design choices

`accepted` (C48, QAR-23) lists the design findings the plan's person keeps on purpose, so
`grid ci` reports them as accepted instead of failing on them. Each entry gives the finding's
`code`, `where` it is and the `reason`, in the person's words:

```json
"accepted": [
  { "code": "plan/setback-short", "where": "edge:north", "reason": "The neighbour agreed to the garage 2.96 m from the line" },
  { "code": "room/no-route-out", "where": "plant", "reason": "The plant room is entered from the roof hatch" }
]
```

- `code` is the code `grid ci` gives the finding. Only design findings can be accepted:
  `plan/setback-short`, `plan/over-boundary`, `room/no-route-out`, `room/no-route-to-door-out`,
  `room/no-door`, `floor/no-exit` and `floor/no-stair`. A contradiction (a dimension chain that does not add up,
  an open wall junction, a door or window past its wall) is not a choice: listed here, it still
  fails, and `grid ci` says it cannot be accepted.
- `where` is what the finding is about, as `grid ci` names it in its `where`: the id of the room
  or floor, or an edge of the plot's boundary as `edge:<number>` or `edge:<way it faces>`
  (`edge:2`, `edge:north`), the way `grid_measure` names an edge.
- `reason` is one line, at most 120 characters. `grid ci` repeats it on the accepted line.

An entry changes nothing else: no geometry, no drawing and no figure, and one that matches no
finding accepts nothing. A change's warning that names a choice to keep ("To keep this, list it
in accepted: edit/room-narrow on bed2") is written the same way, with that code and id. An entry
Grid cannot read is left out on its own, with its line, and the rest are kept.

## Section cuts

`sections` (C49, SHT-71) keeps where the plan's sections are cut. Each is a `name`, one to three
letters or digits (`A`, `B`, `C1`; two never share one, whatever their case), the line it is cut
along, `from` one point of the plan `to` another in metres, and the side it is `looking` at,
`left` or `right` of the line walking from `from` to `to` (`left` when left out):

```json
"sections": [
  { "name": "A", "from": [-1, 2.5], "to": [13, 2.5], "looking": "left" },
  { "name": "B", "from": [10.1, 12], "to": [10.1, -1.2] }
]
```

Start and end each line outside the building, so the cut runs right through it. The client and
check sheets and the construction set cut their sections there, in this order, and every floor's
plan marks them. With none stated, Grid chooses them ([the construction
set](construction-set.md#the-sections-grid-chooses)) and gives them in this form, to copy here and
move; `grid_view kind=section` with `cuts` gives each of its cuts in this form too, under
`planSections` in its data. A cut changes no geometry
and no figure. A line that misses the building is drawn as one that cuts nothing, and said. An
entry Grid cannot read is left out on its own, with its line, and the rest are kept.

## Written from rooms text

`written` records that the plan was last written from rooms text (WRT-2): `revision`, the plan's
fingerprint as Grid wrote it, against which `grid write` checks a text's `based on` line;
`boundaries`, each room's boundary fingerprint, so a boundary edited by hand is found
(`room/derived-edited`); `text` (WRT-87), the rooms text itself, as it was written; and
`gridVersion` (CMD-106), the version of Grid that wrote it, kept out of the fingerprint (a plan
written earlier has none).
`grid describe --as rooms` gives that text back while it still writes the plan as the file holds
it, and works the plan out otherwise ([reading a plan back](rooms-first.md)). A plan with no
`text` reads back as before. Taking `written` out keeps the plan as a hand-written one.

## Writing on the drawing, and the sketch layer

A plan may carry writing for its drawings (SHT-7). None of it is measured or checked, and none
of it changes an area, a check or a wall count.

- `title`: one line, drawn in the band under every floor's picture. The sheet leaves it off,
  because each page has its own title.
- `annotations`: notes, tags, symbols and a key. Each has an `id` and a `kind`:
  - `note`: `text`, drawn as it is;
  - `tag`: `text` in a box;
  - `symbol`: `symbol`, `north` (an arrow pointing up the drawing, turned by `turn` degrees
    counter-clockwise) or `entrance`, with `text` under it if given;
  - `key`: the drawing's key, in the band under it. It lists only what the drawing shows: the
    kinds of wall, windows, doors with their swing, the room uses when rooms are coloured by
    use, each sketch category, and the marks of what went wrong.

  A note, tag or symbol is placed `at` a point, `[x, y]` in metres, on its `floor` (unstated,
  the ground floor), or in a `room`, by id, where it goes under the room's name. Both at once is
  refused. A note in a room the plan does not have is not drawn (`plan/note-no-place`).
- `sketch`: lines, arcs, rectangles, shapes and text, each with an `id`, a `kind`, a `category`
  (the author's word for it: `garden`, `street`, `fence`) and a `floor` (unstated, the ground
  floor). Each kind needs its own fields:

  | Kind | Fields |
  |---|---|
  | `line` | `points`, two or more |
  | `shape` | `points`, three or more, closed back to the first |
  | `rect` | `from` and `to`, two opposite corners |
  | `arc` | `at` (its centre), `radius`, and `start` and `end` in degrees counter-clockwise from +x; it runs counter-clockwise |
  | `text` | `at` and `text` |

  A sketch is drawn in a soft line in every plan picture, the app's 2D view and the sheet, under
  the walls, and framed with the plan. A DXF puts each category on a layer of its own,
  `GRID-SKETCH-` and the category in capitals. Grid never takes a sketch as a wall, a room or
  anything it understands, and the record says so once per floor, as a line not checked
  (`floor/sketch-drawn-only`). Where a sketch is something Grid holds, such as a fixture, write
  it as that instead: a fence, a path, a tree or a pool is one of [the site's things](#the-plot-its-boundary-set-backs-and-what-is-on-it),
  and furniture is an item ([fixtures](#fixtures)).

A field the format does not have, on a note or a sketch item, is named like any other
(`plan/unknown-field`). The 3D views do not show the sketch yet.

Rooms text writes both in lines of their own, and `grid_annotate` places and takes out the same
on the tool server (SHT-22): `tag "You are here" at 3,4`, `tag "FE" in kitchen`,
`symbol entrance at 2,-0.5`, `route exit 2,5 2,1 6,1 on first`, `sketch shape garden ...`
([rooms text](rooms-first.md#writing-on-the-drawing)). A route is a sketch `line` whose last
three points draw an arrowhead at its end, a V back up its last leg, at most 0.4 m long, so
every drawing and the DXF show the arrow; the read-back writes such a line as a `route` again.

### Named flows

A route whose category is `flow-<kind>` is a named flow (CMD-99): a clean, dirty, staff or
material flow, or one of the person's own word, through the rooms and doors it passes. Its id is
its name. `grid_draw_flow` draws one from the rooms and doors named, room to room through each
door's middle; rooms text writes it as any route, `route flow-dirty 7.5,1.5 6,1.5 4.5,1.5 id
dirty-out`. The plan gains no field: what a flow passes is read from where it is drawn, the doors
and doorless openings its line crosses on their wall's axis (within `flowAtDoor`) and the rooms
its points stand in.

Every plan picture draws a flow in its kind's own colour and dash, a little heavier than a
sketch line, and the key lists it by kind ("clean flow"). `grid_check` names each door that flows
of two or more kinds pass through:

| Code | When |
|---|---|
| `plan/flows-share-door` | Flows of different kinds pass through one door or doorless opening; the line names the door and each flow by kind (a warning) |

## Facts of your own, and room numbers

A wall, a door, a window, a doorless opening, a room, a floor and an item (CNT-52: an
extinguisher's type and service date) may carry facts of the person's own, in `properties` (CNT-9): a name and a value each, the value text, a number, or
true or false. A room may state its number in `number`, as text.

```json
{ "id": "d-entry", "wall": "gs", "type": "door", "offset": 1.5, "width": 1, "height": 2.1,
  "properties": { "fire rating": "EI 30", "door set": "DS-01", "self-closing": true } }
{ "id": "g-office", "name": "Open office", "number": "G.02", "boundary": ["gs", "gx2", "gn", "gx1"],
  "properties": { "department": "Sales", "head count": 8 } }
```

The facts sit in their own object, never as loose fields of the part, so a misspelt field of the
format is still named (`plan/unknown-field`). A name is one line and not blank; one part may not
carry two names that differ only in capitals, spaces, dashes or underscores, which Grid matches
as one fact. A fact that cannot be read (an empty text, a list, a second name for the same fact)
is left out on its own, with a `plan/value-left-out` line, and the part keeps its other facts.

Grid checks nothing against a fact. A fire rating is the person's statement: no line says a door
or a wall meets one, and no check reads one. What Grid does with them:

- **Edits keep them.** Every change keeps the facts of the parts it changes. A wall cut in two
  (merging rooms, building a room against it) gives both pieces the wall's facts. A room split in
  two gives the new room the room's facts that describe the place (text, yes or no: a department,
  a cost centre), and the room keeps its number; the new one has none. A fact that is a number is
  taken for a count (seats, a head count) and is not copied: the room keeps it as stated, so the
  floor does not count it twice, and the answer names it with the `grid_set_facts` call that
  gives each part its own figure. Two rooms merged keep the first room's facts and number, take
  the second's facts the first does not carry, add up the numbers both carry (4 and 6 seats are
  10), and say each sum, each number only one of them carried, what the second said otherwise and
  which number is gone. A merge that gives the room another use names the first room's facts it
  keeps, which may no longer fit. `grid tidy` does the same: a copy of a wall taken out gives its
  facts to the wall kept, where it has none of that name, and a room split along a wall across it
  gives both parts its facts that describe the place, its numbers staying with the room. A plan read
  back as rooms text and written again keeps each part's facts and number by its id, and names
  the parts that carried some and are no longer there.
- **Schedules list them.** In `grid_schedule`'s room schedule a room that states its number is
  listed first on its floor, by that number, and given it; the other rooms follow, by id, with
  Grid's number. Every row of the room and opening schedules carries its part's facts, and the
  CSV has one column per fact. The check sheet's schedules show them too.
- **Exports carry them.** The IFC gives each part that carries facts one property set,
  `Grid_Properties`, of one `IfcPropertySingleValue` per fact (`IfcLabel`, `IfcInteger`,
  `IfcReal` or `IfcBoolean`), related to its wall, door, window, opening, space or storey by an
  `IfcRelDefinesByProperties`; a room's stated number is the space's name, its name the long name,
  and the number is in its set as `room number` too, and in `Pset_SpaceCommon` and `Grid_Space`
  where a room that states none has Grid's count
  ([what the IFC holds](commands.md#what-the-ifc-holds-hnd-2)). The DXF writes each fact as one
  line of text on the layer `GRID-FACTS`, `[id] name: value`, beside its part (a floor's over the
  drawing's upper left corner, above its dimensions). A plan with no facts writes none.
- **The tool server asks across them**: `grid_fields`, `grid_find` and `grid_count`
  ([tool-server.md](tool-server.md#asking-across-the-parts-fields-find-and-count)).
- **A tool and a room line write them** (WRT-74): `grid_set_facts` sets and takes out facts and
  a room's number on parts by id, or on every part a `where` picks; rooms text writes a room's on
  its line, `number "2.03"`, `dept "ED"` (the fact `department`) and `facts department=Sales
  capacity=4`, and `grid describe --as rooms` writes them back there ([rooms-first.md](rooms-first.md)).
- **Two are read by name, when asked** (ARE-103): a room's `zone` (`facts zone=dirty`) and a
  door's `one way`, the id of the room it is passed into (`outside` for a door out), are what
  `grid_measure what=separation` reads to say whether two zones are kept apart except through a
  named room ([tool-server.md](tool-server.md#two-zones-kept-apart-except-through-a-named-room)).
  Nothing else reads them, and no check does.

A fact travels with the plan into every export, like a room's name: keep people's names out of
facts too ([People are kept out of the plan](#people-are-kept-out-of-the-plan)).

### The plan's own colours for a field

A plan picture coloured by a field or a fact (`grid_view` with `colour`, or `grid_count`'s
`view`) draws each value in Grid's own colour unless it is told otherwise. The plan may keep the
colours itself, in `palettes` (C38, VEW-139): one palette a field, each naming its `field` as
`grid_fields` names it and its `colours`, each value as its words are written to a hex colour.

```json
"palettes": [
  { "field": "availability", "colours": { "available": "#2e9e4f", "reserved": "#f2a900", "sold": "#d93a3a" } }
]
```

Every plan picture coloured by that field then uses them, values and the field matched in any
letter case, and the answer says the colours are the plan's. A value the palette leaves out keeps
Grid's own colour, and the answer names it. `colours` on a `grid_view` call is used in the
palette's place for that picture. `grid_set_colours` keeps a palette (a colour by name or hex
code) and takes it out (`remove`). A list that cannot be read is read as if the plan kept none.
No sheet colours by a field, so no sheet reads it.

### A blocked-up opening (CMD-87)

One fact Grid reads: `"blocked": true` on a door, window or doorless opening says it was blocked
up, filled in to its wall, as a survey of an old building finds it; `"infill": "recessed"` beside
it says the filling is set back in the reveal (else it is flush with the wall's face).

```json
{ "id": "w-old", "wall": "s", "type": "window", "offset": 3, "width": 1.2, "height": 1.5, "sill": 0.9,
  "properties": { "blocked": true, "infill": "recessed" } }
```

- It is drawn as the wall it is filled in to, with a dashed outline where it was, in the plan and
  in elevation (with its reveal's inner edge when it is recessed), never as a door leaf or glass.
- It is no glass (the sun and window table, the eye view, the `glazed` field) and no way through
  (the routes between rooms and the ways out), and the door and window schedules by type, the
  lists a supplier reads, leave it out. The opening schedule lists it with its facts.
- On a plan with phases, blocking it up or opening it again is work: `grid_set_facts` with
  `blocked` set, or taken out, keeps the opening as it stood beside it, to be demolished, as a
  widened door keeps its old self. The change take-off then counts a reopened opening as its
  infill taken out (`demolish:infill:<kind>:<thickness>`, its hole in m²) and a new door or
  window, never as a door or window demolished or a hole cut; one blocked up as work is the open
  one demolished and its hole filled (`make_good:infill`), with no new door or window. A blocked
  opening in a wall to be demolished comes down with the wall, as wall.
- Rooms text does not state an opening's facts yet; a plan written again from its text keeps
  them by the opening's id.

## What another tool calls a part

A wall, a door, a window, a doorless opening, a room and a floor may keep what a consultant's
model calls it, in `identity` (CNT-59): its `guid`, its `name` and its `tag`, each optional. The
id stays Grid's: every tool and edit takes the id, and the identity sits beside it.

```json
{ "id": "w-hall-office", "start": [3.05, 0], "end": [3.05, 4], "thickness": 0.1,
  "identity": { "guid": "2O2Fr$t4X7Zf8NOew3FLOH", "name": "Basic Wall:Interior 100", "tag": "348112" } }
```

- `guid` is an IFC GlobalId, 22 characters of IFC's alphabet starting `0` to `3`, or a UUID
  (with or without dashes and braces), which the IFC writes in IFC's 22-character form. Other
  text, or an `identity` with a misspelt field, is left out with a `plan/value-left-out` line.
- **An import keeps it.** `grid write --from model.ifc` sets each part's identity from its
  element: a wall's, door's, window's and opening's GlobalId, Name and Tag, a room's space's
  GlobalId and Name, a floor's storey's GlobalId and Name. A wall drawn as one element that Grid
  writes as several keeps the element's identity on the longest of them. A DXF's handles are not
  GlobalIds, so a DXF import sets none (its handles stay facts, `handle`). Writing the rooms text
  again keeps every identity by id; a wall the text now cuts in pieces gives its identity to its
  longest piece on its line.
- **Edits keep it on one wall.** An edit that cuts a wall in pieces (a room built against it, two
  rooms merged across part of it) keeps the wall's id and identity on its longest piece; the
  other pieces are new walls with new ids and the wall's facts, but no identity, so a GlobalId is
  never on two walls. `grid_set` sets a wall's, a room's or a floor's identity as any other field.
- **Exports give it back.** The IFC writes `guid` as the element's GlobalId (a door's or window's
  on the door or window, a doorless opening's on its void), `name` as its Name and `tag` as its
  Tag (a door's or window's in place of its schedule mark). A space and a storey have no Tag in
  IFC2X3, so theirs is the fact `tag` in their `Grid_Properties`. No other element is given a
  kept GlobalId, and one two parts state (a copied building) is written on the first only. The
  DXF writes a door's or window's tag as its block's `MARK`, a room's as its tag's `NUMBER`, and
  each part's identity on `GRID-FACTS` after its facts, as `GUID`, `name` and `tag`.

## Kinds of door and window, their handing and the part that opens

A door or a window may state its `kind`, and the part of it that opens, `opens` (CNT-14). Both
are optional: a door that states no kind is one swinging leaf, and a window that states none is
drawn and measured as before.

```json
{ "id": "dock-1", "wall": "north", "type": "door", "kind": "roller", "offset": 2, "width": 3.5, "height": 4.5, "swing": "right" }
{ "id": "d-entry", "wall": "gs", "type": "door", "kind": "single", "offset": 1, "width": 1.8, "height": 2.1, "hinge": "start", "swing": "left", "opens": { "width": 1 } }
{ "id": "w-bed", "wall": "e", "type": "window", "offset": 0.6, "width": 1.2, "sill": 0.9, "height": 1.2, "opens": { "width": 0.6, "height": 1.2 } }
```

| Kind | A door | A window | Sweeps the floor | Needs |
|---|---|---|---|---|
| `single` | one swinging leaf (a door with no kind is this) | one casement | its quarter disc, as wide as the part that opens | `hinge` and `swing` |
| `double` | a pair of leaves, one from each jamb | two casements | a quarter disc from each jamb | `swing`; `hinge` names the main leaf's end |
| `double-acting` | one leaf that swings both ways, into the rooms on both faces (WRT-104) | | its quarter disc on each face | `hinge`; `swing` is not read |
| `folding` | panels that fold to one side, `foldingPanel` (0.6 m) wide at most | | a strip along it one panel deep | `hinge` (the end it folds to) and `swing` |
| `sliding` | two leaves that slide past each other in the wall | two panes that slide | nothing | nothing |
| `pocket` | a leaf that slides into the wall | | nothing | nothing; `hinge` names the end it slides into |
| `roller` | a curtain that rolls up | | nothing | nothing; `swing` names the face it runs on |
| `garage` | a door that lifts overhead | | nothing | nothing; `swing` names the face it lifts into |
| `fixed` | | glass that does not open | | |
| `high-level` | | a window set high in its wall, above the plan's cut, drawn dashed | | |
| `hatch` | | a serving hatch (WRT-109): a lined hole with its sill and head and no glass, drawn with its jambs and its board; never counted as glass, never said to be a window between rooms | | |
| `shopfront` | one glazed screen as wide and high as the opening, holding one swinging leaf (WRT-113): `opens` is the leaf (`at`, from the opening's edge nearer the wall's start, centred when left out; its `height` the transom's), `riser` the stall riser's height under the fixed glazing either side. Drawn as one frame in plan, elevation and 3D, one opening in every schedule, its clear width its leaf's | | the leaf's quarter disc | `hinge` and `swing` |

`hinge` and `swing` stay in the wall's terms (`start` is the end nearer the wall's start, `left`
the face its normal points at). An agent need not work them out: `grid_change_opening` takes
`opens_into` (a room, or `outside`) and `hinged` (`left` or `right`, standing in a room and
facing the door) seen from `seen_from`, else from the room it opens into, and rooms text takes
`opens into hall, hinged left` or `hinged right seen from bedroom`. Either turns them into
`hinge` and `swing` (`handingFromRooms` in `packages/floorplan/src/geometry/handing.ts`); the
schedule says them back in rooms.

`opens` is the part that opens: `width` along the wall and `height` from its foot (the opening's
height when left out), at the end the door hangs from (`hinge`), else at the wall's start. A
door with a part narrower than itself is a leaf beside a fixed glazed panel; a pair's part is
its main leaf; a window's is its casement, with fixed glass in the rest. The escape check
measures a window by its part, and a fixed window as opening nothing.

A door, window or doorless opening may also say what its place is kept from when an edit changes
its wall, `anchor` (WRT-3): `from`, an end of the wall (`start`, `end`, or `north`, `east`,
`south` or `west`, the end toward that side of the drawing), and optionally `room`, a room's id,
when the distance is kept from that room's inside face on the side `from` names (then `from` is a
side, never an end). `offset` stays the one place the opening is drawn from; the anchor only tells
an edit what to keep, as rooms text writes `0.4 from west of hall`. Left out, an edit keeps the
opening where it is in the building.

Each kind is drawn with its usual symbol in the plan, the sheet and the DXF (dashed what lies
above the cut or in the wall, on the DXF layer `GRID-OPENINGS-ABOVE`), and in 3D with its
frame, its leaves hung closed from the face of the wall it opens toward, and its glass, in the
views, the OBJ, the GLB and the IFC. The IFC types each door and window by its kind, size and
handing ([what the IFC holds](commands.md#what-the-ifc-holds-hnd-2)), and the schedules list
the kind, the part and the handing.

| Code | What it says |
|---|---|
| `opening/wide-single-leaf` | A door at least 1.5 m wide (`wideSingleLeaf`) states no kind, so it is checked as one swinging leaf that wide and drawn as Grid's guess, a pair or a sliding door (VEW-22): say its kind (lab EL-5: 176 of the lab's doors) |
| `opening/kind-not-for-type` | A kind its type does not take, such as a window that is a `garage`, or any kind on a doorless opening. It is drawn as one with no kind |
| `opening/part-too-large` | A part that opens wider or higher than the opening, or on a fixed window or a doorless opening. It is taken as the whole opening |
| `floor/not-checked-door-swings` | Not checked: the doors on a floor whose kind swings or folds and that state neither `hinge` nor `swing`. Each is drawn with a "?" on a sheet and its sweep is not checked |

### A door or window set in its wall

A door or window may say where its frame stands in the depth of its wall (VEW-119), `set`:
`"outside"` or `"inside"` (flush with that face), `"middle"`, or a depth in metres from the
outside face to the frame, `{ "id": "w-1", …, "set": 0.35 }` for a deep reveal in a 0.5 m wall.
The outside face is the face of the wall with no room on it, or only outdoor space, at the
opening's middle; on a wall with rooms on both faces, or on neither, it is the wall's right face as
walked from start to end. Unstated, a window's frame stands in the middle of its wall and a door's
lines its whole depth, as before; a doorless opening has no frame and its set is not read.

The 3D views, the OBJ, the GLB and the IFC put the frame (`frameDepth` deep), the sashes, the
glass and a door's leaves at the set; the plan puts the glass, a sliding or pocket opening's
tracks and, drawn in detail, the frame there, while the wall's faces and a swinging leaf stay
where they were (the DXF's blocks draw it as before); a facade draws the reveal as deep as the face it looks at is from the frame. The
estimate (`grid_measure what=estimate`) adds `reveals:outside` and `reveals:inside` beside the
total once any opening states a set. `grid_change_opening` takes `set` (`none` takes it out).
Rooms text writes it with a `raw opening` line for now.

| Code | What it says |
|---|---|
| `opening/set-too-deep` | A set deeper than its wall leaves room for its frame. It is drawn set flush with the inside face |

## Named wall, door and window types, and finishes

A plan may hold a short list of named types in `types`, and a wall, a door or a window may name
the one it is (CNT-15, convention C24). A type fills what a part leaves out, so one change to the
type changes every part of it: "make every partition 120 mm" is one change, to the type.

```json
"types": {
  "walls": [
    { "id": "party", "name": "Party wall 250", "thickness": 0.25, "kind": "interior", "material": "Concrete" },
    { "id": "stud-100", "name": "Stud partition 100", "thickness": 0.1, "height": "floor", "kind": "partition", "material": "Plasterboard on timber studs" },
    { "id": "glass", "name": "Glass partition", "thickness": 0.05, "kind": "partition", "glazed": true, "material": "Laminated glass" }
  ],
  "doors": [{ "id": "D90", "name": "Internal door 900", "width": 0.9, "height": 2.1, "kind": "single", "material": "Oak" }],
  "windows": [{ "id": "W12", "name": "Casement 1200", "width": 1.2, "height": 1.2, "sill": 0.9 }],
  "defaults": { "walls": { "partition": "stud-100" }, "door": "D90" }
}
{ "id": "w-hall-bath", "start": [4, 0], "end": [4, 3], "wallType": "stud-100" }
{ "id": "door-bath", "wall": "w-hall-bath", "type": "door", "offset": 0.4, "doorType": "D90", "swing": "left", "hinge": "start" }
```

| Type | It holds | It fills on a part that names it |
|---|---|---|
| a wall type (`types.walls`) | `id`, `name`; any of `thickness`, `height` (metres, or `floor`), `kind`, `glazed`, `mullionSpacing`, `transomSpacing` (metres, for a glazed wall's members in elevation), `mullionWidth`, `mullionDepth` (metres, for how wide and deep they are drawn in 3D), `material` | `thickness`, `height`, `kind` |
| a door type (`types.doors`) | `id`, `name`; any of `width`, `height`, `kind` (C20), `opens`, `glazed`, `material` | `width`, `height`, `kind`, `opens` |
| a window type (`types.windows`) | the same, a window's kinds, and `sill` | `width`, `height`, `sill`, `kind`, `opens` |

- **A part names its type** in `wallType`, `doorType` (a door) or `windowType` (a window), by id. A
  value the part states itself wins: the type fills only what the part leaves out. So a door of
  the type that states its own width is still of the type, and a supplier's schedule lists it as
  a type apart. A dividing line takes no type.
- **The reading fills the part** before anything else reads it, and says what it filled in
  `typed`, which no file writes (a file that does is told it is not read) and no change writes
  back: the file keeps only what the part states. Every reader, the drawing, the checks, the
  areas and the exports, sees the filled values.
- **A wall type's height** is metres, or `floor`: as high as a wall on its floor that states none,
  the floor's stated height or the roof over it ([floor levels](#floor-levels-and-heights)). A
  type that states no height leaves its walls' heights as they are.
- **`defaults`** names the type a part takes when it names none: `walls` by the wall's kind (a
  wall that states no kind is read as `interior`), `door` and `window`. A part given its type by a
  default is written back naming none. A door or window that names no type and states every size
  its default type would fill (width, height and the sill when the type has one) takes no default
  type, so a schedule never lists it as one; one that names the type is of it, whatever it states. The `types` block, defaults and all, is the template an
  office keeps: copy it into a new plan, and every wall, door and window drawn takes the office's
  types.
- **Materials.** A type's `material` is the person's own word for what it is made of. Grid checks
  none. The IFC writes it as the type's one layer, and `Not stated` where no material is given,
  for a wall of no type too (lab AU3-4); [what the IFC holds](commands.md#what-the-ifc-holds-hnd-2).
  Layered build-ups are not held.
- **The kind** a wall type states is one of the wall kinds (`WallKindSchema`): `exterior`,
  `interior`, `partition` or CNT-6's `separating` (a party wall, or one to the common parts), so
  a party wall type gives its walls the kind the route and estimate checks read, and the walls
  are priced by their type, apart from partitions of the same thickness (lab AC-5).
- **A file in other units** has its types' lengths read in that unit too ([units](#units)).

A room or a zone may name its `finishes`, each by the person's own name: `floor`, `walls` (the
inside faces of its walls), `ceiling` and `skirting`. A zone's finish is its part of its room:
the room's finish covers the rest. Grid checks no finish; it measures each one
(`grid_schedule of=finishes`, `grid_takeoff`, [areas](areas.md#finishes-and-wall-types)).

```json
{ "id": "kitchen", "name": "Kitchen", "boundary": ["…"], "use": "kitchen", "partOf": "open-plan", "finishes": { "floor": "Porcelain tile", "walls": "Tiled splashback" } }
```

A finish follows the room or zone that names it, never the room's use. Two rooms that name
different finishes for one surface are merged (`grid_merge_rooms`) only as zones of one
open-plan room (`zones: true`), each keeping its own, so a kitchen's tiled floor stays the
kitchen's after a knock-through (lab AC-4); the merged room names the finishes the two share. A
plan read back as rooms text and written again keeps every part's type and every room's
finishes, and leaves to a part's type each value the text writes that the type gives the same. A
part typed by a default stays typed by it: the read-back and the writing name a type only on the
parts that named one, so a later change of the default still reaches every other part (WRT-70).

CNT-51: a room's or zone's finishes may also say that it has no skirting (`"skirting": false`,
measured as none), finish one wall's face other than its walls (`faces`: a wall id and a
finish, a feature wall), and lay bands of finish on its wall faces (`bands`): a finish, a
`height` in metres and the `from` it starts at above the floor, on every face of the room, on one
wall's face (`wall`), or behind an item (`behind`) over the length of its back, from the item's
top unless `from` says. A band and a face take their area off the room's walls finish, so a tiled
splashback is priced as the splashback, not the kitchen's whole wall face.

```json
{ "id": "kitchen", "finishes": { "floor": "Porcelain tile", "walls": "Painted plaster", "bands": [{ "finish": "Ceramic tile", "height": 0.6, "behind": "k-run" }] } }
{ "id": "plant", "finishes": { "floor": "Sealed concrete", "skirting": false } }
{ "id": "bed1", "finishes": { "walls": "Paint", "faces": [{ "wall": "w-north", "finish": "Feature paint" }] } }
```

To change a type, give a part a type or make a type the default, use `grid_change_type` (`grid
edit type`); to set finishes, `grid_set_finishes`: many rooms at once (by id, `all`, by use, less
`except`, `wet` for the wet rooms), faces and bands, and `skirting_finish none` for no skirting.
`grid_rename_room` sets one room's four surfaces with `floor_finish`, `wall_finish`,
`ceiling_finish` and `skirting_finish` (`none` takes one out there).

A wall takes one type, so a partition that is glass beside one room and plasterboard beside the
next is two walls. `grid_change_type` makes them (CNT-78): with `room` and `side` (named as
`grid_move_room_side` names a side) the stretch along that side of the room takes the type, and
with `wall` and `stretch` the n-th stretch of the wall between the walls that meet or cross it,
counted from its start (left out, the answer lists them with their lengths and the rooms beside
each). The wall is cut where the walls meeting it have their centre lines: the piece along the
stretch takes the type, the other pieces keep what the wall states, the longest keeps the wall's
id, the rooms name the pieces beside them (their feature faces and bands too) and each door and
window moves to the piece it stands in. A stretch that is the whole wall is given the type with no
cut. A curved wall, a dividing line, a wall with an opening pattern and a stretch whose end falls
inside a door or window are refused.

| Code | What it says |
|---|---|
| `type/unknown` | A wall, door or window names a type the plan's types do not hold, with the type most likely meant; or a default does. The part is read as naming no type |
| `type/duplicate-id` | Two types of one list have the same id. The first is read |
| `type/wrong-part` | A type on a part that takes none of that list: a dividing line naming a wall type, a window naming a door type. It is not read |

## Build-ups, layer by layer

A plan may state what its walls, slabs and roofs are made of (C35, SHT-65): named `buildUps`, each
an `id`, a `name` and its `layers` in order, each layer a `material` by your own name for it, a
`thickness` in metres and, if you say, its `kind`: `solid` (left out), `cavity`, `insulation`,
`screed`, `covering` or `membrane`. Only a membrane may be 0 thick. A wall's layers run from its
outside face in; a slab's and a roof's from the top down.

```json
"buildUps": [
  { "id": "ext", "name": "Brick and block", "layers": [
    { "material": "Brick", "thickness": 0.1 },
    { "material": "Air", "thickness": 0.05, "kind": "cavity" },
    { "material": "Mineral wool", "thickness": 0.1, "kind": "insulation" },
    { "material": "Block", "thickness": 0.05 } ] }
]
```

A wall names one in `buildUp`, or takes its wall type's (`buildUp` on a type in `types.walls`); a
floor names the build-up of the slab it stands on in `slabBuildUp` and of the roof over it in
`roofBuildUp`. Nothing is filled in from a build-up: the wall's own `thickness` and the floor's
`slab` (else Grid's 0.25 m) are what is drawn and stacked, so a plan reads the same with or
without them. A section draws a part that names a build-up with its own layers, each its share of
the build-up's total, and gives each layer's material in `grid_view`'s data; the parts that name
none keep Grid's typical take, listed under the drawing. `grid_takeoff` lists each build-up with
the walls, slabs and roofs that take it, their area (a wall's face on one side less its openings,
a slab as built, a roof on its slope) and each layer's volume at its own thickness. A roof states
no thickness, so its build-up is checked against nothing. Rooms text does not write build-ups yet;
`grid_set_buildups` does (CMD-141): it adds, changes and removes them and gives them to walls,
wall types, slabs and roofs, refusing a name the plan does not hold and layers that do not add up
to the part's thickness.

A wall drawn from layers is hatched by them (SHT-70): at 1:50 and larger the plans hatch a wall by
its wall type's `material`, else by its build-up's chief material, its thickest solid layer (the
first when two are as thick), so a cavity, insulation or membrane never names the hatch. The
construction set's types sheet draws each type with the same hatch beside it, and its details
sheet draws the junctions from the layers ([the construction set](construction-set.md#types-and-details)).

Grid ships three examples to start from, named as examples and tied to no country, code or
standard: `example-timber-stud-wall` (board 12.5 mm, timber stud 90 mm, board 12.5 mm: 115 mm),
`example-masonry-cavity-wall` (facing masonry 100 mm, air 50 mm, insulation board 100 mm,
masonry block 100 mm: 350 mm) and `example-concrete-slab` (screed 50 mm, insulation board 50 mm,
a damp-proof membrane, concrete 150 mm: 250 mm). `grid_set_buildups` with `examples: true` adds
those the plan does not hold yet; change them to what you build.

| Code | What it says |
|---|---|
| `plan/build-up-unknown` | A wall, a wall type, or a floor's slab or roof names a build-up the plan does not hold, with the one most likely meant. The part is drawn with none |
| `plan/build-up-duplicate-id` | Two build-ups have the same id. The first is read |
| `plan/build-up-thickness` | A wall, or a floor's slab, is not as thick as its build-up's layers added up (within 1 mm), or the floor states no slab thickness and Grid's is not the build-up's. Its layers are drawn as shares of the part |

## Existing, demolished and new

A wall, a door, a window, a doorless opening and a room may state its `phase` (CNT-10): what the
work does to it. One plan then holds the building before the work and after it. A fixture or piece
of furniture (`items`) and a column state it the same way (CNT-74): a refit's old bath is
`demolished` and its replacement `new`. A demolished fixture or column is drawn dashed where it
stood, stands in no measure, count or check of the building after the work, and is listed in the
change take-off ("Fixtures to be removed", "Fixtures fitted"); `grid_set_phase` marks one by id.

| `phase` | It stands | Drawn |
|---|---|---|
| `existing` | before the work, and stays | in a tone: grey in the technical look, a mid tone on screen |
| `demolished` | before the work, and is taken out | as a dashed outline where it stood, with no fill |
| `new` | after the work: the work builds it | filled: black in the technical look, as walls are on screen |

```json
{ "id": "wk", "start": [0, 3], "end": [5, 3], "thickness": 0.1, "kind": "interior", "phase": "demolished" }
{ "id": "d-bath-old", "wall": "wb", "type": "door", "offset": 1, "width": 0.7, "height": 2.1, "phase": "demolished" }
{ "id": "d-bath", "wall": "wb", "type": "door", "offset": 0.9, "width": 0.9, "height": 2.1, "phase": "new" }
```

The building before the work is its existing and demolished parts; after it, its existing and
new parts. A part that states no phase:

- in a plan that states no phase anywhere: the plan is read, drawn, measured, checked and
  exported exactly as before;
- an opening, in a plan that does: its wall's phase when its wall is demolished or new, so a
  door goes with its wall and is built with it; else as below;
- any other part of a plan that states a phase: existing, standing before and after the work;
- a part of a plan fitted out in a base (below): new, since the plan is the work.

What Grid does with each state:

- **Checks and measures.** The drawing check reads each state on its own: a widened door, its
  old opening demolished and a new one in the same place, is accepted, as is a wall rebuilt where
  one is demolished; neither is in the other's state. What the plan holds after the work is
  checked in full; of the state before it, only what is about a part to be demolished. An opening
  or a room that stands when its wall does not is left out of both (`opening/phase-wall`,
  `room/phase-wall`): a new door in a wall to be demolished, an existing room round a new wall.
  Every area, size, schedule, take-off, description and plan check is of the building after the
  work, and says so: `grid check` gives one line, `plan/read-after-work`, with the counts;
  `grid_areas` a note; `grid describe` a sentence. Two rooms knocked into one are both
  `demolished`, and the room they become is `new`.
- **Drawing.** Each phase as the table says, through every look, with a key. Sizes are of the
  building after the work: a demolished wall has none. VEW-104: a new opening made through an
  existing wall draws the stretch of wall it takes out dashed, as to be demolished, and a small
  filled triangle beside the wall, away from a door's swing, which the key lists as a new opening
  in an existing wall (red in the working looks, black on a technical drawing); a new wall's
  openings are new by their wall and carry no mark. A room to be demolished that no room stands on
  after the work (a shed taken down) is named where it stood, "Shed, to be demolished". The 3D view, the stills and the facades
  show the building after the work.
- **Exports.** The DXF puts each wall on its phase's layer, `GRID-WALLS-EXISTING`,
  `GRID-WALLS-NEW` (its fill on `GRID-WALLS-FILL-NEW`) or `GRID-WALLS-DEMOLISHED` (dashed), and
  each opening to be demolished, as its outline, on `GRID-OPENINGS-DEMOLISHED` (dashed). Each new
  door, window or opening goes on `GRID-DOORS-NEW`, `GRID-WINDOWS-NEW` or `GRID-OPENINGS-NEW`,
  and the stretch of an existing wall taken out for a new opening is its outline on
  `GRID-WALLS-DEMOLISHED` (VEW-104). A profile may rename them (`walls-existing`, `walls-new`,
  `walls-demolished`, `wall-fill-new`, `openings-demolished`, `doors-new`, `windows-new`,
  `openings-new`). The IFC writes every wall and opening, the demolished ones as they stood
  before the work, and every room, a demolished one as a space too (VEW-114), each element with a
  property set, `Grid_Phase`, whose `Phase` is `existing`, `demolished` or `new`, and `Status`
  (`NEW`, `EXISTING` or `DEMOLISH`) in its `Pset_WallCommon`, `Pset_DoorCommon`, `Pset_WindowCommon`
  or `Pset_SpaceCommon`, which BIM tools filter by. Room numbers count the rooms after the work.
- **The comparison.** `grid diff --since phase` (`grid_diff` with `since: "phase"`) compares the
  plan before its work with after it, by what stands where: what is removed is to be demolished,
  what is added is new, and a widened door is a door whose width changed. A door whose room the
  work replaces is no issue there; an old window the work leaves between two rooms is (CMD-31).
- **The cost.** `grid_takeoff` with `for: "change"` gives the work as three lists: demolish
  (walls by kind and thickness, doors and windows by size, and the holes cut through walls that
  stay for new openings, by the wall's kind and thickness, less what an old opening in the same
  place leaves open), make good (the floor where a wall stood, the wall faces where it met walls
  that stay, each opening filled in, less what a new one in the same place takes, and the reveals
  of new doors, windows and doorless openings cut in walls that stay) and new (walls, doors and
  windows, a lintel over each opening cut through a wall that stays whose head is below the
  wall's top, in metres, its width and `lintelBearing` at each end, marked assumed, and the new
  rooms' floor by use). Each line has a key a rates file prices, `demolish:wall:interior:0.1`,
  `demolish:cut:interior:0.3`, `make_good:infill:exterior:0.3`, `new:door:0.9x2.1`,
  `new:lintel:interior:0.3`; a shorter key covers longer ones, so `demolish` prices every
  demolition line.
- **Slabs, roofs and new floor in the cost (ARE-102).** The slabs and roofs are compared before
  and after the work, floor by floor, as `grid_takeoff` works them out from the outlines: the slab
  and roof of an extension, a new storey or an outbuilding are new (`new:slab:base:0.25`,
  `new:slab:floor:0.25`, `new:roof:flat`, `new:roof:gable`), those of a building taken down are
  broken out and stripped (`demolish:slab:...`, `demolish:roof:...`), and a storey built on a roof
  strips the part of it under the storey. Slabs are on plan, by kind and thickness; roofs on the
  slope, by shape; all marked assumed, since the plan states no slab or roof. A fit-out on a base
  has none. A new room is new floor only where no room stood before (where a wall stood, or
  outside the building), so two rooms knocked into one price the strip of the wall, not the
  room again. A new room that names a floor finish (`finishes.floor`) its old room did not is new
  finish over that old room too, keyed `new:floor:<use>:<finish>`; a rate for `new:floor:<use>`
  still covers it. Rooms that stand before and after are left out.
- **Setting them.** No file needs editing by hand. `grid_start_works` (`grid edit start-works`)
  marks every wall, door, window and room that states no phase as `existing`; a door or window
  with none on a wall that is demolished or new is left to go with its wall. `grid_set_phase`
  (`grid edit phase`) marks parts by id, or rooms, each with the walls only it uses and the doors
  and windows in them; a wall another room still stands against is left, and named.
  `grid_phase_from` (`grid edit phase-from`) writes one plan from two plans with no phases, the
  building `before` and `after` the work, pairing parts by id: only in the first is demolished,
  only in the second new, the same in both existing, and a part that changed is new beside
  `<id>-before`, demolished. Fixtures, stairs and everything else are the second plan's.
- **A wall rebuilt in its place (CMD-88).** A wall to be demolished and a new wall in its place,
  their ends within `rebuiltEnds` of each other along one line, either way round, the thinner
  one's centre line inside the thicker one's thickness, both straight and solid and on one floor,
  are one wall taken down and rebuilt. No field says so. A room or a door on either stands
  before and after the work: each state reads it against the wall of the pair that stands then,
  so a room on it stays existing, in every check and every area, and is no `room/phase-wall`.
  The drawing shows the new wall over the old one's faces, dashed; `grid diff --since phase`
  says the wall is taken down and rebuilt, from its old thickness to its new; the take-off lists
  it under `demolish:wall:<kind>:<thickness>:rebuilt` ("Walls taken down to be rebuilt", less
  the openings kept in it, with no floor made good) and `new:wall:<kind>:<thickness>:rebuilt`
  ("Walls rebuilt in place"), which the shorter `demolish:wall` and `new:wall` keys still price.
  `grid_rebuild_wall` (`grid edit rebuild`) makes one from a wall that stands: the wall keeps its
  id, becomes new at `thickness` and keeps its centre line or the face toward the room in
  `keep`; its old self is kept as `<id>-before`, demolished; the doors and windows in it that
  state no phase are marked existing. `grid_phase_from` reads a wall that changed only in its
  place (its thickness) the same way, and keeps the rooms and doors on it existing.
- **A wall that names the wall it replaces (CMD-139, C40).** A new wall may state `replaces`, the
  id of the wall it takes the place of: `{"id": "wn", "phase": "new", "replaces": "wn-before", ...}`.
  The pair it states is read before any pairing by place, and neither wall pairs by place with
  another. In place (as above), the wall is rebuilt there. Away from its place (moved, longer or
  shorter, curved), the rooms on the old wall are not carried, but `grid diff --since phase` reads
  the two as one wall ("Wall "g-old" is taken down and wall "g" replaces it, from 0.20 to 0.25 m
  thick.") and the take-off lists them under `demolish:wall:<kind>:<thickness>:replaced` ("Walls
  taken down to be replaced", the floor where it stood made good) and
  `new:wall:<kind>:<thickness>:replacing` ("Walls built to replace others"). The check says a `replaces` that cannot hold:

  | Code | What it says |
  |---|---|
  | `wall/replaces` | An error: the wall names no wall the plan has, names itself, names a new wall or one another wall names before it, or is not new itself |
  | `wall/replaces-standing` | A warning: the wall it names is existing, so it still stands after the work |

  Rooms text does not write `replaces` yet: a floor with one is read back in Grid's own terms
  (raw lines), so nothing is lost.
- **Corrections.** To fix the survey rather than make work, pass `correction` (`--correction`) to
  a change of an opening or a wall, a side moved, a stretch, a mirror or turn, a merge, a split, a
  room or opening added, or a scan squared. The change is made in place and no part's phase
  changes; a part it adds states none, so it is existing (new on a wall that is new). A mirror or
  turn takes the whole plan, what is to be demolished too. Any other correction is worked out on
  the building after the work, leaves what is only to be demolished as it was, and says so.
  The first change that makes work in a plan that has none yet, made without `correction`,
  says in its guesses that it was taken as the work, and that `grid_undo` and the same change
  with `correction` make it a fix of the survey instead: a surveyed door moved just after
  `grid_start_works` is the case it is for. Once work stands, later changes do not say it.
- **Edits.** In a plan with phases a change is the work: what it adds is new; a door, window,
  wall or room it takes out of what stood before stays, demolished; a door or window it changes
  keeps its old self beside it as `<id>-before`, demolished, so widening a door is an old opening
  and a new one. The room edits (WRT-15) keep what stood before too: a wall made longer stays
  and each stretch added is new, `<id>-new`; a wall made shorter takes its new ends and the
  stretch cut off is kept as `<id>-before`, demolished; a wall moved off its line is new under its
  id and the wall it was is kept as `<id>-before`, demolished, with its doors and windows (a door
  left on it is new). A room that a change reshapes, or that would stand on a new wall, is new
  under its id, and the room it was is kept as `<id>-before`, demolished, round the walls as they
  stood; a room on the pieces of a wall cut where it stood keeps its shape and stays. A door whose
  place along its wall changes only because the wall's start moved is not new work. The answer
  lists what stays to be demolished and what is new, and the comparison by phase reads a room kept
  as `<id>-before` as the room it became. A curved wall a change moves is changed in place, and
  the answer says so under what it could not keep. `grid write` will not
  write rooms text over a plan with phases without `--replace` (rooms text holds no phase), and
  `grid tidy --apply` will not change one.

### A fit-out on a base plan

A plan may name the plan it is fitted out in, `base`, by its path from the project folder:

```json
{ "version": "1", "base": "shell.json",
  "walls": [{ "id": "p1", "start": [4, 0], "end": [4, 5], "thickness": 0.1, "kind": "partition" }],
  "rooms": [{ "id": "front", "name": "Reception", "boundary": ["s1", "p1", "s3", "s4"] }] }
```

The command and the tool server read the base as they read a plan, through the project's one
resolver: inside the project folder, never through a link out of it, never an address (CMD-15).
A base may be a fit-out on a base of its own (CMD-85): it is read with its own base in it, as it
stands after its own work, so phase 3 on phase 2 on phase 1 reads phases 1 and 2 as existing. A
chain that comes back to a plan already in it is refused. Its walls and openings, as they stand
after its own work, are read into the plan as existing. So are its rooms (CMD-85), after the
fit-out's own, unless the fit-out replaces them: by a room with the same id, or by a room over the
same floor (two rooms that share floor, as the overlap check finds it). A fit-out that states
every room of the base reads as it always did; one that states only the rooms it changes keeps the
others. A base room on a base wall the fit-out demolishes is read as demolished. The fit-out's
rooms may rest on the base's walls; its own parts that state no phase are new.

A part of the fit-out with the id of a base wall or opening refuses the plan, naming the id, unless
it states its phase (CMD-85): then it restates that base part, and is read in its place as the
fit-out's own work on it. `demolished` takes the base part out (a door in a base wall restated as
demolished goes with it), `existing` keeps it as the fit-out states it, and `new` builds it again;
a widened base door is the door under its id, `new`, beside its old self, `<id>-before`,
`demolished`. The base file itself is never written.

The base's columns, structural grids, stairs and fixtures and furniture (`items`) are read in too,
after the fit-out's own (WRT-85). The columns and fixtures are read as existing (CNT-74), the grids
and stairs state no phase, so all of them stand before and after the work:
the shell's columns are drawn and take their floor off the fit-out's rooms, its grid is drawn and
dimensioned, its stair joins the floors, and its fixtures (a chimney breast drawn as a storage
unit, a WC the fit-out keeps) take their free floor and go into every export. A column, grid,
stair or item of the fit-out's own with the id of one of the base's of the same kind refuses the
plan, naming the id. The base's floors the fit-out does not list are read in whole; a floor it
lists by a base floor's id takes the base's `level` (when the fit-out's reads 0), `elevation`,
`height`, `slab`, `parapet`, `roof`, `outline`, `above` and `below` wherever it states none, so
the fit-out stands at the shell's levels on the shell's slab. Parking bays and ramps are not read
in.

The base file is never written. It is drawn as existing, measured and checked with the fit-out.
An edit that reaches a base wall, opening or room (CMD-85) is the fit-out's work on it, worked out
as the work in a plan with phases is: a base door widened is new and its old self is kept,
demolished; a base door or wall taken out stays, to be demolished; a base wall moved is new and the
wall it was is kept as `<id>-before`, demolished; a base room reshaped is new and kept as it stood.
Each base part the change reached is written into the fit-out under its id with its phase, and the
answer names them. A door or window put in a base wall is new work of the fit-out. A change that
would take a base part out of the plan altogether (a base wall cut into pieces), a correction that
would reach a base part, and a change of the whole plan (a mirror, a turn) are refused, naming
them, and nothing is written; so is a change that would move, change or take out a base column,
grid, stair or item. A floor the fit-out lists is written back as it states it. To change what an
earlier phase built for every fit-out on it, change the base plan.

A fit-out is written in rooms text by its first line, `base <plan>` (WRT-75): the rooms are
written by their inside faces as always, and a wall Grid works out whose room faces lie on the
faces of a base wall is not written: the room names the base's wall in its boundary instead, by
the base's id. `grid write` and `grid_write_rooms` read the base through the same resolver and
write `base` into the plan with only the fit-out's own walls, rooms and openings; a door or window
the text puts in a base wall is refused. `grid describe --as rooms` reads a fit-out back with its
`base` line, and that text writes the same fit-out again; rooms text that names another base, or
none, over a fit-out is refused unless `--replace` is given. `grid_start_fit_out` (`grid edit
fit-out --base <plan>`) starts one: a new plan naming the base, with the base's rooms as its own.

### Stages of the work

Work done in several stages, one after another (a renovation in two phases, a campus built in
three), is one plan with its stages in it (C39, CMD-82, CMD-138): `stages`, written by
`grid_set_stages` as a change of the plan, so its change log holds it and `grid_undo` takes it
back as it takes back any change.

```json
"stages": [
  { "id": "phase-1", "name": "Kitchen and dining", "start": "2027-03-01", "end": "2027-04-30" },
  { "id": "phase-2", "name": "Study", "start": "2027-05-01", "builds": ["wst", "study"], "removes": ["living-old"] }
]
```

Each stage has an `id` of its own and a `name`; `start`, `end`, `builds` and `removes` may be left
out. A day is written `YYYY-MM-DD` and a stage may not end before it starts. Ids in `builds` and
`removes` that are no wall, opening or room of the plan are named in the answers and read as
nothing. Rooms text written over the plan keeps its stages, as it keeps every field it does not
write.

An older Grid kept the stages beside the plan, in `<plan>.stages.json` (`plan.stages.json` beside
`plan.json`, the same stages with `"version": "1"` round them). A plan with no `stages` of its own
is still read from that file; the next `grid_set_stages` moves them into the plan and leaves the
file in place, no longer read, for the person to delete. A plan that has its own `stages` reads only those.

The stages are in the order the work is done; each may give its `start` and `end` days. A wall,
an opening or a room is built in the stage whose `builds` names it and taken out in the stage
whose `removes` names it. A part no stage names keeps its phase as the first stage's work: no
phase or `existing` stands from the start and stays, `demolished` is taken out in the first
stage, `new` is built in it. So the first stage's edits are made as the plan's work, as always,
and the stage file names only the later stages' parts. A door or window stands only while its
wall does. A part taken out in an earlier stage than the one that builds it is refused.

Seen from one stage, a part is existing (it stands before the stage's work and after it),
demolished (the stage takes it out), new (the stage builds it) or temporary (the stage builds it
and takes it out again); a part one stage builds and a later one takes out is temporary over the
work. A reading tool given `stage` (`grid_areas`, `grid_describe`, `grid_view`, `grid_find`,
`grid_schedule`) reads the plan with that stage's work as its phases and leaves out the parts that
stand neither before nor after it, so `state` (before, after, both) reads that stage as it reads
the plan's phases. `grid_diff stage=<stage>` compares the building before the stage's work with
after it, as `since=phase` compares the plan's. `grid_stages` lists the stages with what each
builds and takes out and the net and gross internal area before the work and after each stage.

A plan read with no `stage` is read by its phases as before: a part built in one stage and taken
out in a later one is then read by its phase alone.

## Wall faults, each with its fix

A room's outline is made by crossing the lines of its walls, so where a wall ends does not
change it: a wall 1.5 m short of its corner leaves the room closed and measured as before. Grid
also sets each wall against its corners and against the other walls, and names what an agent's
slip leaves behind at the wall, with the change that would fix it. Each is a warning.

| Code | What it says |
|---|---|
| `wall/short` | At a corner of a room, one of its two walls stops short of where their lines cross: the gap, both points and the move that closes it |
| `wall/gap` | The pieces of one straight side of a room leave a gap between their ends, in whatever order they are listed. A gap that the body of a wall across the side closes, where one of the pieces ends in it (the corner of two outside walls at the end of a dividing line), is no gap |
| `wall/overrun` | A wall runs on past the last corner any room makes on it, and its end meets no other wall. A wall longer than one room, or a T-junction, is normal and gets nothing |
| `wall/duplicate` | Two walls, or two dividing lines, on one line lie on top of each other: the drawing and every export show that stretch twice |
| `wall/line-on-wall` | A dividing line lies on top of a solid wall, so that stretch is both open and solid |
| `room/wall-listed-twice` | A room names one wall twice in its wall list |
| `wall/crosses-room` | A wall runs across a room that does not list it, from one side to another, and the room can be split in two along it |
| `wall/stands-in-room` | Walls stand inside a room that does not list them and stop there: a stub, or a pod, a column or furniture drawn as walls. One line per room, with no fix: what they are is for the person to say |

Two walls reach each other when the end of one lies within half the thicker plus `gap` of the
other's line, so walls drawn to centre lines, to faces and 1 mm apart all meet. A fix is offered
only when it has been tried and every room it touches still has an outline; otherwise the line
says what to do instead. In the library, `wallFaults(plan)` gives each fault with an id
(`short:n:start`, `duplicate:copy`), the walls and rooms it is about, the distance, the message
and the fix as plain edits (`move-end`, `remove-wall`, `set-boundary`, `add-room`,
`move-opening`, `remove-opening`). `tidyPlan(plan, ids)` makes the fixes chosen, or every one
on offer when no ids are given, and looks for the faults again before each, so the faults it
fixed are gone afterwards. `applyWallEdits` makes a list of edits on a plan file as read and
keeps every other key in it.

## Inside and outside walls

Whether a wall faces outside is worked out from the rooms on its two sides, stretch by stretch
along it: where an edge of a room's outline runs along one face, that room is on that face. A
stretch with rooms on both faces stands inside; one with a room on one face only faces outside,
unless the walls enclose floor on the other face (a space no room claims is not the outside).
A face with no listed room tries the point just past it, so the walls of a pod marked `inside`
face the room around it. One wall can face an extension for part of its length and the outside
for the rest, without being cut in pieces.

The 2D drawing, the 3D scene, the DXF layers, the IFC `IsExternal` mark, the order a plan is
built in, and the route and escape checks all read this one answer. A wall stated `exterior`
stays an outside wall where rooms lie on both its sides (a courtyard, a balcony or a terrace
drawn as a room). Every other kind is worked out, because `interior` is also what a wall that
states no kind reads as. Where they disagree, one warning says so:

| Code | What it says |
|---|---|
| `wall/kind-differs` | A wall stated exterior with rooms on both sides, kept as an outside wall; or a wall stated a partition that faces outside, treated as an outside wall. With how long, and the rooms |

A wall stated `separating`, or one that states a common part or a neighbour `beyond` it, is
neither: it is a separating wall ([part of a larger building](#part-of-a-larger-building)).

In the library, `wallSides(index, wallId)` gives the stretches with the rooms on each face, the
worked-out exposure and the one used; `wallExposure(index, wallId)` gives the one used.

A wall that stands apart from the building is a garden or boundary wall (CNT-26). On a floor that
has rooms, a wall is loose when no room lists it, no room lies just past either face, it stands
in no outdoor space and it rises through no other floor. Loose walls that touch are one group,
and the group stands apart when it touches no wall of the building, touches it at one place only
and closes no ring of its own, or closes a ring round rooms. A boundary wall round the plot, a
garden wall standing apart and a wall run out from the house are; a low wall inside a room is
not, and nor are walls that close a space against the house at two places or more (a porch or a
landing not drawn as a room), which stay floor no room claims.
It stands in the open (`detached`) whatever kind it states, `exterior` included: it is no part
of the floor's outline, slab or roof, of any area or of the storey height, and a closed ring of
them encloses a garden, not floor. The drawing draws it in a partition's lighter fill and keys it
"Garden or boundary wall", and the take-off lists its metres on a run of their own, `garden`. It
is still drawn, exported and checked as the wall it is. A floor drawn as walls alone, with no
rooms yet, keeps every wall as the building's. In the library, `landscapeWalls(plan)` gives
their ids, and `wallSides` marks each `landscape`.

A wall may say that it holds earth back with `retains` (WRT-89): `left` or `right`, the side the
earth is on, seen from its start to its end. It is then a retaining wall whatever its place: the
earth on that side stands at the floor of the room there, else at the ground at the wall's two
ends, and the other side at the floor of the room there, else at the wall's foot. How much it holds
is worked out from that ground, held to its top, and the take-off counts it with the walls in the
earth ([areas.md](areas.md#earth-against-the-building)). A wall may also state `heightEnd`
(WRT-89), its height in metres at its end: its `height` is then its height at its start, and its
top runs straight between the two. Both are optional and never defaulted (version 1).

## A wall placed by its face

A wall's `start` and `end` are its centre line, and its thickness grows half each side of it. A
survey is taped to the faces of the walls, though, and nobody can tape inside one: the outside
walls' thickness is a guess, or unknown. So a wall may say that its line is one of its faces
(HND-11, lab WR-14), with `face`: `left` or `right`, as you walk from `start` to `end`. The wall's
body lies on the other side of the line, and its thickness, stated or not, grows away from it.

```json
{ "id": "ext-s", "start": [0, 0.16], "end": [7.35, 0.16], "face": "left", "kind": "exterior" }
```

Walls round a building listed counter-clockwise, as rooms list them, have the inside on their
left: `face: "left"` on each places them by the inside faces the tape ran along. The wall above
states no thickness, so it is drawn 0.2 m thick, and says so ([a value left out stays not
stated](#a-value-left-out-stays-not-stated)); state `0.4` later, or guess it 8 cm thicker, and the
building grows outward while every room keeps the inside sizes taped. Placed on its centre line,
the same guess would take 4 cm off each room beside it.

Grid reads the wall on its centre line, so every drawing, measure, check and export reads it as
any other wall. Its edits keep the face: a wall moved, cut in two or stretched stays placed by
the same face, on that face's line, and a mirrored plan turns each such wall to its other face,
so the inside stays inside. `grid tidy` does the same. Moving a side of a room carries the walls
placed by their faces that end on it, as it carries walls on their centre lines (WRT-38).
`grid_change_wall` (`grid edit wall`) sets one wall's thickness: a wall placed by its face keeps
that face and grows or shrinks on its other side, any other wall keeps its centre line, and a wall
that ended in a thinner wall is carried to its new centre line, so it stays joined. The answer of
every change, its areas and its taped lengths among them, is measured on the plan as the written
file will be read, so it is what `grid check` gives afterwards. A `face` Grid cannot read leaves the wall
out, rather than draw it half its thickness off. A dividing line has no thickness, so its face is
its line. A [curved wall](#a-curved-wall) placed by its face has its line on that
face's circle, round the same centre: Grid moves each end along its radius to the curve's middle,
and writes it back the same way, so a bow-fronted room taped on its inside faces reads as taped
however often Grid writes it (CNT-32). Rooms text writes rooms by their inside sizes already ([rooms-first.md](rooms-first.md)):
there a thicker wall moves the rooms apart and leaves each room's size as written. A plan that
places walls by their faces is read back as rooms text in Grid's own terms, so nothing is lost.

## Lengths taped on site

What was taped is kept beside the drawing, in `taped` (HND-11, lab WR-14): the checks a survey
brings with it. Nothing is drawn or placed from a taped length; every run sets each one against
the drawing.

```json
"taped": [
  { "id": "t1", "room": "bedroom", "wall": "ext-s", "length": 3.47 },
  { "room": "bedroom", "from": ["ext-w", "ext-s"], "to": ["bed-hall", "row"], "length": 4.69, "tolerance": 0.02 }
]
```

| Field | What it states |
|---|---|
| `room` | The room it was taped in, by id |
| `wall` | The room's side along this wall, corner to corner on its inside face: every edge of the room's outline on that face, end to end |
| `from`, `to` | Instead of `wall`: two corners of the room, each named by the two walls that meet there, for a diagonal or any corner to corner |
| `length` | The length taped, in metres |
| `tolerance` | Optional: how far the drawing may be from it and still agree. Unstated, `tapedAgree` (0.01 m, [tolerances.md](tolerances.md)) |
| `id` | Optional: the person's own reference for it |
| `kind` | Optional (WRT-107): `length`, `diagonal`, `height`, `angle` or `overall`. Unstated, a side is a length and two corners a diagonal |
| `outside` | Optional, with `wall` (WRT-107): the side measured on the wall's outside face, along the floor's outline, past every room on it |
| `corner` | An angle's corner, the two walls that meet there (WRT-107); `length` is then the angle, in degrees |
| `faces` | An overall's two faces (WRT-107), each `{ "room", "wall", "outside"? }`: the wall's face toward the room, or its outside face; `room` is then the first face's room |
| `unit` | Optional (WRT-107): the unit it was read in, `m`, `cm`, `mm`, `ft-in` or `deg`; the figure stays in metres (degrees for an angle), and rooms text writes it back in that unit |

A height is set against the room's ceiling over its floor, the nearest of its lowest and highest
(so a sloping ceiling agrees with a tape run anywhere under it); an angle against the inside angle
of the room's outline at that corner, within `tapedAngleAgree` (0.5 degree) unless it states its
own; an overall against the distance square across its two faces, which must be parallel. Rooms
text writes them `taped kitchen height 2.45`, `taped kitchen angle sw 90`, `taped kitchen south
outside 12.4` and `taped overall kitchen west to living east outside 9.8`.

Both are measured on the room's outline along the inside faces of its walls, the outline its area
is measured on. A tape was run on the building as surveyed, so a plan with [phases](#existing-demolished-and-new) is read in its existing state, never the one the work proposes: the check and every change's answer give the same rows, and a length taped in a room that is new is not measured. Along a [curved wall](#a-curved-wall), a side is the outline round the curve, its
own stretch of the circle only, and a corner where a straight wall meets the curve, or two curves
meet, is the outline's corner where their inside faces cross (CNT-32). Where the same two walls
meet at two corners of the room, as a half-round bay closed by one straight wall does, the order
they are named in tells the corners apart: going round the room counter-clockwise, `["W", "S"]` is
the corner where wall `W` gives way to wall `S`, and `["S", "W"]` the other. `grid check` and `grid_check` print the table after the notes, and every change
to the plan (the edit tools, `grid edit`, `grid write`, `grid_write_rooms`) prints it in its
answer, the ones that differ first ([the result contract](result-contract.md#taped-against-drawn)):

```text
Taped against drawn (4; 1 differs): each length taped on site, set against the drawing's inside faces.
  What was taped                                                taped    drawn     off
  Bedroom, the side along wall "ext-s"                        3.470 m  3.470 m   0.000  agrees (within 0.010 m)
  Bedroom, the side along wall "ext-w"                        3.200 m  3.200 m   0.000  agrees (within 0.010 m)
  Hall, the side along wall "ext-s"                           1.400 m  1.200 m  -0.200  differs (within 0.010 m)
  Bedroom, corner "ext-w"/"ext-s" to corner "bed-hall"/"row"  4.690 m  4.684 m  -0.006  agrees (within 0.010 m)
```

| Code | What it says |
|---|---|
| `room/taped-differs` | A length taped and the same length drawn are further apart than its tolerance: both figures, and by how much the drawing is longer or shorter |
| `plan/taped-not-measured` | A taped length that names a room or a wall the plan does not have, a wall that is not one of the room's, two walls that make no corner of it, or a room that cannot be drawn |

Rooms text writes them by the room's sides and corners, not the walls' ids (WRT-97,
[rooms-first.md](rooms-first.md#survey)): `taped kitchen north 4.215` is the kitchen's side
facing north, `taped kitchen sw to ne 5.12 within 0.01 id d1` the diagonal between two of its
corners, a corner `ne`, `nw`, `se` or `sw`, or its two sides with a slash (`north.2/east`); the
words are set on the plan as drawn and the record keeps the walls' ids. `raw taped {...}` writes
the record as it is. `grid_record_taped` records them, by the same words, in a plan already
written, and takes them off by id or by place (`#2`). The read-back (`grid describe --as rooms`,
`grid_describe as=rooms`) writes each again as its words, or raw when the words would not give
back the very record.

A wall the tape placed by its face says so on its wall line in rooms text, `face [<room>]`:
`wall kitchen north face` is written by the kitchen's face of that wall, `wall between kitchen
and hall face hall` by the hall's, so the file holds that face (`face`) and a thickness changed
later grows away from the room.

## A trace image under the plan

A scan, a photo, a sketch or a page of a PDF can be traced over (HND-10, C31). The plan names it
in `referenceImage`, says where it lies and how large it is, and Grid draws it under that floor's
plan in every picture an agent gets: `grid_view`, `grid draw` and the preview, its picture and
its page's own drawing. It is in no measure, check, export or sheet. `grid_place_trace` and
`grid edit trace` (VEW-67) write it without editing the file by hand: the picture, its floor and
opacity, its corner and turn, and its scale stated, set from two points on it and their length
(a scale bar's two ends and the length marked on it), or with its corner and turn from two of its
pixels pinned to the two points of the plan they show.

```json
"referenceImage": {
  "path": "assets/ground-floor-scan.png",
  "floor": "ground",
  "at": [-1.2, 9.4],
  "rotation": 0,
  "calibration": { "from": [212, 148], "to": [1012, 148], "length": 8.4 },
  "opacity": 0.5
}
```

| Field | What it states |
|---|---|
| `path` | The picture, from the project folder: a relative path that stays inside it and ends in `.png`, `.jpg`, `.jpeg` or `.pdf` |
| `page` | Optional, for a PDF: the page traced, from 1. Unstated, the first. The page's largest raster picture is traced, in its own pixels: a scanned sheet's scan. A page drawn only in lines and text has none, and is said not to be drawn |
| `floor` | Optional: the floor it lies under. Unstated, the ground floor, the one a picture draws when none is asked for |
| `at` | Optional: the point of the plan, in metres, that the picture's top-left corner lies on. Unstated, `[0, 0]` |
| `rotation` | Optional: its turn about that corner, in degrees counter-clockwise. Unstated, 0 |
| `calibration` | Optional: its scale, set from two points on it and the length between them: `from` and `to` in the picture's own pixels, from its top-left corner with y down, and `length`, how far apart they are on the building in metres |
| `scale` | Optional: its scale stated outright, in metres per pixel. Never with `calibration` |
| `opacity` | How strongly it is drawn, 0 to 1. Unstated, 0.4 |
| `updatedAt` | Set by Grid, never by hand: a number bumped on every write, so a replaced picture of the same name is shown again |

The picture's pixel (u, v) lies on the plan at `at + turn(rotation)(u × scale, −v × scale)`: its
pixels run down the page, the plan's y runs up. Pixels are counted on the picture as it is shown:
a phone's photo stored on its side with an EXIF turn is counted turned, as any image viewer shows it. A trace image with neither `calibration` nor
`scale` has no scale: it is drawn at one centimetre a pixel (`traceUnscaled`,
[tolerances.md](tolerances.md)) and every answer says it is not to scale. To scale a photo, pick
two points on it whose distance on the building you know, in the same plane as what you trace
(a photo of a wall at an angle has no one scale). Two points that are the same, a length of 0,
or a scale beside a calibration are refused; the reader leaves that one field out and keeps the
image ([a fault stays where it is](#a-fault-stays-where-it-is)).

It is drawn over the rooms' fills and under every line of the plan, so a wall traced off its line
shows by eye, and the view frames the picture with the drawing: on a floor with nothing drawn
yet, the picture alone. `grid_view`'s answer and `grid draw`'s standard error say where it lies,
its scale and where it came from, and how to turn a pixel into a point of the plan:

```text
The trace image "assets/ground-floor-scan.png", 1600 × 1200 px, is drawn under the plan, 1 px = 0.0105 m, set from two points on it 800 px apart that are 8.4 m apart on the building. Its top-left corner is at (-1.2, 9.4) m, and its pixel (u, v) lies at x = -1.2 + 0.0105·u, y = 9.4 − 0.0105·v.
```

A plan may come from someone else, so the path is held to the project folder: another folder,
`..`, a web address, a script (`javascript:`), an absolute path, a link out of the folder or an
ending that is not a picture is never followed, in any command or tool
([the project folder](commands.md#the-project-folder)). The plan is read without the trace image
(MSG-20): `grid check` and `grid_check` give one `plan/trace-left-out` line with the path, the
folder and why, and so does a picture that is not in the folder yet. The plan file keeps
`referenceImage` as written. A path that is fine but leads to nothing yet, to a file that is not
a PNG or a JPEG whatever its ending, to a file over 32 MB or to a picture more than 16,384 pixels
along a side is not drawn, and the picture's answer says which. The
picture is read through the project's own files and handed to the drawing as the picture
itself; the drawing reads no file and fetches nothing.

A hand sketch with its sizes written on is best written rooms first ([rooms-first.md](rooms-first.md)),
from the sketch's numbers, with the sketch as the trace image to check the result by eye. Mark
the parts whose sizes the sketch gave as `given` ([where a value came from](#where-a-value-came-from))
and anything you took from the picture alone as `assumed`, for the person to confirm.

## North, front and where the building is

The drawing's sides have names of their own: its top is called north, as rooms text, the
anchors, `grid describe` and the edits call it. A plan may also say how it sits on the earth
(CNT-3). All four fields are optional; a plan that states none reads, draws and exports as
before, with no north and y up the page.

```json
{ "north": 30, "yAxis": "up", "front": { "opening": "entry" }, "site": { "origin": [0, 0], "latitude": 40.4168, "longitude": -3.7038, "elevation": 650 } }
```

| Field | What it states |
|---|---|
| `north` | Where north lies on the drawing, in degrees counter-clockwise from its top (+y), as a north symbol's `turn` is: 0 is up the drawing, 90 to the left (-x), -90 or 270 to the right (+x). Rooms text writes it as `north 30`, `north 30 clockwise` or `north up-left`, and `grid_set_site` as `north` or `north_points` (CNT-41) |
| `yAxis` | Which way +y runs on the page with +x to the right: `up`, as Grid draws every plan, or `down`, as a screen or an image's pixels run. Unstated, it is `up` |
| `front` | The part whose outside face is the front of the building: `wall`, a wall's id, or `opening`, an opening's id such as the front door, by the wall it is in. One of the two |
| `site` | Where the building sits: `origin`, a point of the plan in metres, and, if known, where that point is on the earth: `latitude` and `longitude` in degrees (north and east positive, given together) and `elevation`, metres above sea level. Each is optional; `latitude`, `longitude` and `elevation` stated without `origin` are where (0, 0) is (ARE-129); a field Grid does not hold is named and read without. A plan kept at survey coordinates states a point near the building as `origin`, and is measured and exported from it ([survey coordinates at a stored origin](#survey-coordinates-at-a-stored-origin)). `site` also holds `ground`, the level of the ground outside ([slabs, roofs, ceilings and the ground](#slabs-roofs-ceilings-and-the-ground)), which needs no `origin`. `country` is [the place](#the-place) the figure checks are for, and `boundary`, `streets`, `setbacks` and `things` are [the plot](#the-plot-its-boundary-set-backs-and-what-is-on-it). `address` and `name` (CNT-50) are the site's address and its own name ("Harbour House") in the person's words, one line each, kept as written: Grid never looks an address up or checks it against a map, and only `latitude` and `longitude` place the building on the earth. `grid describe`, the sheets and the band under a drawing show them; `grid_set_plan` and `grid_set_site` set them, and rooms text writes them as `site address "..."` and `site name "..."` |

North is drawn and written where the plan states it:

- **The drawing.** Each floor's plan, in `grid draw`, `grid_view` and the sheet, shows a north
  arrow in the top-right corner of its view, turned to the stated north: the north symbol of
  [the writing on the drawing](#writing-on-the-drawing-and-the-sketch-layer), on a disc. A
  floor that places a north symbol of its own gets no second arrow, and a north symbol that
  states no `turn` points to the stated north. The 3D views name their sides by the drawing,
  as before.
- **The IFC file.** The model's `TrueNorth` is the stated north, as a direction in the plan's
  x and y. A plan that states none gets none: `TrueNorth` is left empty, where Grid wrote +y
  for every plan before. A program that reads IFC takes an empty `TrueNorth` as +y, so the
  model lands the same; the file only stops claiming a north it was never told. A plan with a
  `site` puts the IFC site's origin on that point, with its latitude, longitude and elevation
  (`RefLatitude`, `RefLongitude`, `RefElevation`); the building keeps the plan's coordinates.
- **Which way the rooms face.** `grid_measure` with `what=facing` says which way each outside
  wall, each opening in one and each room behind them faces: the normal of the wall's outside
  face, the one with no room on it ([inside and outside walls](#inside-and-outside-walls)),
  turned into a compass point by the stated north. A room faces each way its outside walls do,
  longest first, and lists the ways its windows face. So "which rooms face east" has an answer.
  For a 6 × 4 m house of two rooms, the living room to the west and the kitchen to the east,
  with `"north": 30` and the front door named as its front:

  ```text
  North, as the plan states it: 30° counter-clockwise from the top of the drawing (north 30).
  Rooms by the way their outside walls face:
    north-east: "Living" (living, window), "Kitchen" (kitchen)
    south-east: "Kitchen" (kitchen, window)
    south-west: "Living" (living), "Kitchen" (kitchen)
    north-west: "Living" (living)
  The front, opening "entry", faces south-west (bearing 210°).
  ```

  A plan that states no north is answered with north taken as the top of the drawing, and the
  answer says first that this is not known to be north. `grid describe` adds the same in a few
  lines, with which real way each side of the drawing faces, for a plan that states its north
  or its front. `grid_measure` with `what=sun` lists each room's window walls, the way each faces,
  the window area against the floor area and the depth from each wall, as a table of geometry
  ([tool-server.md](tool-server.md#which-rooms-get-the-sun-a-table-of-geometry)).

A rotation cannot undo a mirror: a plan drawn with its y running down the page is the
building's mirror image, and no north makes it right. So the plan says which way its y runs.
Grid draws and exports the coordinates as the file holds them, with y up, and `grid check`
says that the drawings are mirrored (`plan/y-down`); the ways the rooms face are read the right
way round.

`grid_mirror` makes a new design, the old one mirrored. The stated north is mirrored with it,
to minus itself, so the swap it promises is the real one: left to right, what faced east faces
west, whichever way the drawing is turned. The site's origin, its boundary and its things are
mirrored with the walls (each edge keeps its number), the
front stays the part it names, and `yAxis` is kept.

`grid_mirror` with `turn` turns the plan a quarter or half round about the middle of its walls
(WRT-4): 90 degrees is a quarter counter-clockwise on the drawing as Grid draws it, with y up,
the way `north` is measured; 270 or -90 a quarter clockwise. Every room keeps its size and its
walls, every door its swing, and the fixtures and the site's origin turn with the walls. The
stated north is kept: the building turns on its site, so what faced south faces east after a
quarter counter-clockwise. `yAxis` is kept too, so on a page whose y runs down the same turn
looks clockwise, and the answer says so.

| Code | What it says |
|---|---|
| `plan/front-not-said` | The front names a part the plan does not have, or a wall that does not face outside: no front is said |
| `plan/y-down` | The plan says its y runs down the page, so every drawing and export shows the building mirrored |

## Survey coordinates at a stored origin

A survey or a map gives coordinates in the millions of metres: 432000, 4580000. A plan may keep
them as they are and state a point near the building as `site.origin` (HND-11, lab MS-12):

```json
{ "site": { "origin": [432000, 4580000] }, "walls": [{ "id": "s", "start": [432000, 4580000], "end": [432009.2, 4580000], … }] }
```

- **The check** measures how far the plan reaches from that point (`farFromOrigin`, 500 m), so a
  building at survey coordinates with its origin stated raises no `plan/far-from-origin`, which
  asks whether a unit slipped. Without an origin, or with one far from the building, it is asked.
- **The exports** write the geometry near zero and keep the offset: a plan that reaches further
  than 500 m from (0, 0) is written from `site.origin`, or, with none stated, from the middle of
  its walls in whole steps of 500 m (HND-2). The IFC puts its site on that point and its elements
  from it, so a BIM tool reads small numbers and places them where they are. A GLB holds its
  points as 32-bit numbers, about seven digits, so the building is built near zero and the file's
  root node (`building`, or the one floor asked for, VEW-64) is moved by the offset, with
  `asset.extras.gridOrigin`: every point within 1 mm of the plan. The DXF and OBJ write their numbers as text, to the micrometre,
  and keep the survey coordinates as they are. A plan near (0, 0) exports as before.

Survey coordinates still cost the drawing digits: every check and measure runs on the plan's own
numbers, and at 4,580 km from (0, 0) an area can come out a few tenths of a square centimetre off
(HND-2's 4.8003 m² for 4.8). A plan drawn near (0, 0) avoids that, and says where it is on the
earth with `site.origin`, `latitude` and `longitude` (above). LVL-4's `site.ground` and COD-3's
`site.country` need no origin.

## The plot: its boundary, set-backs and what is on it

The site may hold the plot as well as where the building is (BRF-3): its boundary, which edges
are on a street, the set-backs the person asked for, and what stands on the ground outside. All
four are optional and never defaulted, so a plan that states none reads as before.

```json
"site": {
  "boundary": [[0, 0], [15, 0], [15, 30], [0, 30]],
  "streets": [1],
  "streetNames": [{ "edge": 1, "name": "Harbour Road" }],
  "setbacks": [{ "from": "all", "distance": 3, "source": "given" }, { "from": "street", "distance": 5 }],
  "things": [
    { "id": "fence", "kind": "fence", "points": [[0, 0], [15, 0], [15, 30], [0, 30], [0, 0]], "height": 1.8 },
    { "id": "oak", "kind": "tree", "at": [3, 4], "canopy": 5 },
    { "id": "pool", "kind": "pool", "points": [[1, 21], [5, 21], [5, 29], [1, 29]] }
  ]
}
```

| Field | What it states |
|---|---|
| `boundary` | The plot's corners, in plan metres, in order round it, either way round. Edge 1 runs from the first point to the second, and the last edge back to the first point; a last point written on the first again closes it and adds no edge. Three corners at least |
| `streets` | The edges on a street, by number |
| `streetNames` | VEW-88: the name of the street an edge is on, each `{ "edge": 1, "name": "Harbour Road" }`: an edge `streets` names, once, and a name of one line, at most 120 characters, kept as written. The site plan writes it along the edge. Rooms text writes `street edge 1 "Harbour Road"`; `grid_set_site` takes `street_names` |
| `setbacks` | The set-backs the person asked for: each `from` every edge (`all`), the street edges (`street`) or one edge by its number, with its `distance` in metres and, if known, its `source`: `given` by the person, or `assumed` for them to confirm. An edge takes the one asked for it, else the street's when it is on the street, else the one for every edge. One set-back for each `from` |
| `things` | What is on the site, each with an `id` and a `kind`, and a `label` if wanted (below) |
| `water` | VEW-91: the ponds and lakes on the site, each `{ "id", "points", "level" }` and when known `bank`, `bottom`, `slope` and `shelf` (`width`, `depth`), and a `label`: `points` its shoreline at its normal water `level`, three or more; `bank` the level of the top of its bank, at or above the water; `bottom` below it; `slope` metres across per metre up or down its sides (upright when left out); `shelf` a level shelf `width` wide, `depth` under the water. Levels are from the ground floor's floor level, as `ground`. Its id is not another thing's. Drawn as water in the site plan, the sections and 3D, and measured by `grid_measure what=site`; rooms text does not write it and names it as a part it does not hold. `grid_change_site` takes `kind: "water"` |
| `lots` | ARE-95: the lots of a community, each with its `id`, its corners (`points`) and the house on it ([below](#lots-of-a-community)). Their ids are not the things' or the water's |

The set-backs are the person's own figures, never a code's: Grid compares the drawing with them,
applies no figure of its own, and never says a distance is enough. A street or a set-back that
names an edge the boundary does not have, a second set-back from the same edge, one from the
street with no street edge, or a street name on an edge not on a street or named twice, is left out alone, and `grid check` says so (`plan/value-left-out`).

None of it needs the file written by hand (CNT-41). Rooms text writes the plot in lines of its own
(`plot 15 x 30 at 0,0`, `street south`, `setback all 3`, `site tree oak at 3,4 canopy 5`; see
[rooms first](rooms-first.md#site)); `grid_set_site` sets the boundary, streets, set-backs, north
and where the building is, and `grid_change_site` adds, moves, resizes and removes the site's
things ([the tool server](tool-server.md#the-plot-distances-to-the-boundary-and-the-coverage)).

### Lots of a community

A lot (ARE-95) is a shape of the site's own, never a room: it adds no wall, room or floor area,
lots may touch or leave ground between them, and nothing asks that ground to be filled.

```json
{ "id": "L12", "points": [[0, 8], [15, 8], [15, 38], [0, 38]], "label": "Lot 12",
  "status": "sold", "type": "corner", "view": "lake", "properties": { "price": 189000 },
  "house": { "plan": "houses/type-a.json", "turn": 90, "mirror": true } }
```

| Field | What it states |
|---|---|
| `id` | The lot's id, unique among the site's things, water and lots |
| `points` | Its corners in plan metres, in order round it, either way round; three at least |
| `label` | Its name on the drawing, when not its id |
| `status`, `type`, `view` | The person's words for it ("sold", "corner", "lake"), kept as written: Grid holds no list of them |
| `properties` | Any other fact of the person's own, as on a room (a price, a phase) |
| `house` | The house on it: `plan`, a plan file of the project from the project folder, placed by reference and never copied in; `mirror` flips it left to right across the up line through the middle of its footprint's box; `turn` turns it about that middle, degrees counter-clockwise; `at` is where that middle stands, the middle of the lot's area when left out |

A lot that cannot be read is left out alone, and `grid check` says so (`plan/value-left-out`).
`grid_set_lots` writes them and `grid_lots` reads them back with the houses' figures
([the tool server](tool-server.md#the-lots-of-a-community)); rooms text does not write them.

Each of the site's things has a kind of its own: never a wall, a room or a fixture, so it adds no
wall, no area, no note and no storey height, and the roof stays where the walls put it.

| Kind | Fields |
|---|---|
| `fence` | `points`, two or more, along it; `height` if known |
| `gate` | `points`, its two posts |
| `path` | `points`, two or more, along its middle, and its `width` |
| `paving` | `points`, three or more, round it |
| `pool` | `points`, three or more, round its edge |
| `tree` | `at`, its trunk; `canopy`, its crown's width across, the diameter and never the radius, and `height` if known |
| `parking` | `points`, three or more, round it; `bays`, the bays it holds, if known (WRT-90) |
| `bike-store`, `lawn`, `courtyard`, `planting`, `deck`, `steps`, `pergola`, `pond` | `points`, three or more, round it (WRT-90) |
| `road`, `street` | `points`, two or more, along its middle, and its `width` (WRT-90) |
| `hedge`, `kerb`, `edging`, `retaining-wall` | `points`, two or more, along it; `width` and `height` if known (WRT-90) |
| `light`, `assembly-point` | `at`, where it stands (WRT-90) |
| `other` | `at`, or `points`, two or more; its `label` says what it is (WRT-90) |
| `lane` | `points`, two or more, along its centre line, and its `width`; `direction`, `one-way` (along its points, first to last) or `two-way` (unstated: two-way), and `vehicle`, the length in metres of the vehicle it queues, if known (ARE-89) |
| `marking` | `points`, two or more, along it: a stop line, a lane line, a hatched area's edge (ARE-89) |

A thing of a kind Grid does not know is read as `other`, its word kept as its `label`, so it is
drawn and measured instead of being left out (WRT-90).

The garden's levels (ARE-90), each in the ground's datum (metres from the ground floor's floor
level), all optional:

| Field | On | What it says |
|---|---|---|
| `level` | any thing | Its level. An area (paving, a deck, a lawn, a pool's edge) or a path's strip is flat at it, a pad in the ground; a line (a kerb, a fence's foot) a breakline along it; a point (a tree, a lighting point) a spot level |
| `levels` | `steps`, `path` | `[first, last]`: the levels at the first and the last point of its walking line. A path between two levels is a ramp: the ground runs along its two edges from one level to the other |
| `risers` | `steps` | How many risers, when the person says; else worked out as a stair's are |
| `sides` | `retaining-wall` | `{ "left": m, "right": m }`: the ground on each side, looking from its first point to its second. The ground runs up to each face (its `width`, else `retainingWallDrawn`) and steps down across it |
| `depth` | `pool` | How deep it is under its level |

Standing on piles (ARE-130): `piles: true` on a `deck`, `paving`, `courtyard`, `path` (a jetty or
boardwalk), `steps`, `pergola` or `bike-store` says it stands on piles over water, not on a
ground-bearing slab. A thing of those kinds that reaches over a water body (`site.water`) without
it is named by `plan/site-thing-over-water`; the building's own footprint inside a water body's
shoreline is named by `plan/building-in-water`. Both are measured against the shoreline at the
water's normal level, and the least overlap noted is `siteThingUnder`.

Steps may be drawn by their walking line: `points`, two or more, with a `width`. A thing's levels
are part of the ground with the spot levels, breaklines and pads: the sections, the elevations,
the 3D ground and the ground-floor rule read them. When nothing else gives the ground a shape, the
corners of the building stand on the site's `ground` (else 0), so a sunken terrace takes only
itself down. A thing whose lines cross a breakline, a pad's edge or a thing's before it is left out
of the ground and named by `grid_measure what=site`; beside a `fall` the things' levels are drawn
only. `level` beside `levels`, and a field on a kind it is not for, are refused.

Steps between two levels climb in risers worked out as a stair's are: the number that brings twice
the riser plus the going nearest `stairStepLength`, one flight, its last riser onto the top, over
their run (the walking line's length; steps drawn as a shape, along their longest edge). A ramp's
slope is its rise over its length. `grid_measure what=site` gives both, and each retaining wall's
height held back, under "The garden's levels" (data `levels`: `steps`, `retainingWalls`,
`setAside`); it judges no riser, going or slope.

The ground floor's plan marks each spot level and each thing's level (a cross and its level;
steps' and a ramp's at their two ends), and an open outdoor space stating no `floorOffset` at the
ground under its label, not at the floor's level. A section names each thing it runs through with
its level (`things`), and draws a pool as a hollow: its water at its `level` (else the ground at
its middle) down to its `depth` (else `waterDrawnDepth`), as a pond's.

A gap in a low wall from its foot to its top (a garden wall, a retaining wall drawn as a wall) has
nothing over it: however low the wall, the gap is a way through when it is wide enough, never "too
small for a person". Between two outdoor spaces at different levels its drop is a step, as at any
opening between rooms at two levels (LVL-7, LVL-17).

The site is the ground: it is drawn on the ground floor's plan, in every look, in its own style:
the boundary in a long dash and a dot, its street edges heavier, paving and paths a pale fill, a
pool its water, a tree its crown, a fence a fine line and a gate its posts, all under the building.
The view frames the whole plot. `grid check` says once what the site holds
(`plan/site-things-drawn-only`).

The site's things are measured as drawn (WRT-90), never as building: a line's length, a strip's
area and length along its middle, a shape's area and its edge. `grid_measure what=site` totals
them for an estimate of the external works: fences and gates, hedges, kerbs and edging and
retaining walls in metres; paving, paths, courtyards, decks and steps, roads, streets and
parking, lawn and planting, pools and ponds, bike stores and pergolas in square metres; the bays
the car parks state; and the soft remainder of the plot, the plot less the building and its hard
surfaces (paving, paths, roads, parking, water and structures). Each is a quantity, never a
price. `grid check` names a thing that stands under the building (a tree's trunk or a pool inside
the footprint, or a shape sharing more than `siteThingUnder` with it), one that reaches more than
`siteThingPast` past the boundary (never a road or a street, which run outside the plot), and a
tree whose stated canopy reaches over the building, each worth a look.

Grid measures the building against the plot from its outside face: the outer faces of the walls
of every floor at or above the ground floor, joined into one shape seen from above. A basement is
under the ground and is left out; an upper floor that reaches out past the one below counts where
it reaches; nothing outside the walls, such as eaves or steps, is drawn to measure.

- **Each edge.** The least distance from the building to the edge, as a tape between the two
  nearest points measures it. A building nearer an edge than the set-back asked for, by more than
  `setbackShort` (0.005 m), is a finding: "The building is 1.00 m from the east boundary; you
  asked for 3.00 m" (`plan/setback-short`). One reaching past an edge, by more than
  `pastBoundary`, is "The building reaches 0.50 m over the east boundary, out of the plot"
  (`plan/over-boundary`). An edge is named by the way it faces out of the plot, by the plan's
  north (the top of the drawing when it states none, and the answer says so), with its number when
  two edges face one way.
- **Each face.** The distance from each face of the building to the edge of the boundary in
  front of it, square to the face.
- **The plot coverage.** The part of the building's shape inside the boundary against the
  boundary's area: 90 m² on 450 m² is 20%. Open outdoor space is left out of the shape and given
  as a second figure beside it.

`grid_measure` with `what=site` answers with all three
([tool-server.md](tool-server.md#the-plot-distances-to-the-boundary-and-the-coverage)), and
`grid describe` with the plot's area, its coverage and the edge the building comes nearest.

| Code | What it says |
|---|---|
| `plan/setback-short` | The building is nearer an edge than the set-back the person asked for, with both figures |
| `plan/over-boundary` | The building reaches past an edge of the boundary, out of the plot |
| `plan/boundary-crosses` | The boundary crosses itself or encloses no ground: nothing is measured from it |
| `plan/not-checked-boundary` | The building has no outline to measure from, so no distance was measured |
| `plan/site-things-drawn-only` | What the site holds: its things, measured as drawn, never building |
| `plan/site-thing-under-building` | One of the site's things stands under the building (WRT-90) |
| `plan/site-thing-past-boundary` | One of the site's things reaches past the plot's boundary (WRT-90) |
| `plan/site-canopy-over-building` | A tree's canopy reaches over the building (WRT-90) |
| `plan/building-in-water` | The building's footprint stands inside the shoreline of one of the site's water bodies, with how much (ARE-130) |
| `plan/site-thing-over-water` | A deck, paving, path or other ground thing reaches over the site's water and is not said to stand on piles (ARE-130) |
| `floor/below-flood-level` | A floor's finished floor is below the highest flood level the person named in `site.datums`, by how much (ARE-91) |

## The place

The figure checks apply figures from building codes, and a figure holds only where its code
does. So the plan says where it will be built, in `site.country` (COD-3):

```json
{ "site": { "country": "United States" } }
```

The place is a country's name or its two- or three-letter code (ISO 3166-1), as Grid's own list
has it (`packages/floorplan/src/types/places.ts`): every country and territory with a code, its
short English name, and a few other names people use, such as `USA`, `United States of America`,
`UK`, `Great Britain`, `Holland` or `Ivory Coast`. Capitals, accents, dots and the spaces round
it do not matter: `US`, `usa`, ` United States ` and `U.S.A.` are one place. A name that could
mean two places (`Congo`, `Korea`) and a part of a country (`England`) are not on the list:
write the code. It is kept as written, and every report names it by Grid's name for it, never
by the text in the file. Anything else is not a place: the plan is read without it, the rest of
the `site` kept, and `grid check` says so with a `plan/value-left-out` line at `site.country`
that names the field and never repeats the text.

- **The US.** The figure checks run on the figures carried here, from US model codes.
- **Another place.** No US figure is applied; `grid check` says which checks did not run for
  want of figures for the place.
- **No place stated.** No figure is applied, and the report says so on its first line after the
  label.

`grid check --country` and `grid_check`'s `country` name another place for one check, in place
of the plan's; the report says which was used ("from the plan", "from --country"). `grid write`
keeps `site` as the file has it, so rooms text, which holds the walls, rooms and openings, loses
nothing of the place. The sheet does not print it.

## Where a value came from

A plan may say where its values came from, and how sure each is (WRT-6). It says so in `marks`,
one list beside the parts, so no number becomes an object and no part changes shape: a plan with
no marks reads exactly as before.

```json
"marks": [
  { "part": "wall", "id": "s", "source": "scanned", "tolerance": 0.02 },
  { "part": "wall", "id": "w1", "value": "height", "source": "assumed" },
  { "part": "room", "id": "bed2", "value": "use", "source": "given" }
]
```

| Field | What it states |
|---|---|
| `part` | `wall`, `room`, `opening`, `floor` or `item` |
| `id` | The part's id |
| `value` | Optional: the one value the mark is about. A wall's `start`, `end`, `thickness`, `height` or `kind`; a room's `name`, `use`, `height` or `floorOffset`; an opening's `type`, `offset`, `width`, `height`, `sill`, `hinge` or `swing`; a floor's `name`, `level`, `elevation`, `height` or `slab`; a fixture's `kind`, `at`, `size`, `height` or `turn`. Left out, the mark is about the whole part |
| `source` | `given` (by the person), `measured` (taped or lasered), `scanned` (from a capture of the building) or `assumed` (by whoever wrote the plan) |
| `tolerance` | Optional: how sure, in metres, give or take, on each length the mark covers. Only on a whole part or a length, never on a word such as a kind or a use |

A mark on a value wins over a mark on its part; of two marks on the same value, the first is read.
A part no mark names says nothing about where it came from: it is not taken as given.
Rooms text writes them at the end of a room, door or window line (`room bed "Bedroom" bedroom 3 x 4
east of living assumed`, `door d1 ... 0.9 wide measured width within 0.005`) or as a `mark` line for
any part by id (`mark wall s assumed height`), and `grid_mark_source` sets them on a plan already
written (WRT-107). The read-back writes each mark as a mark line.

These marks are part of the plan. A note of `grid check` the person sets aside as seen is kept
apart, in `plan.seen.json` beside the plan ([a note set aside as seen](tool-server.md#a-note-set-aside-as-seen)).

- **Assumed.** Whatever the plan marks assumed is drawn in its own style in every look (a dashed
  line in the look's warning colour round the wall, room or fixture, or across the opening; the
  key says "Assumed, to confirm with the person") and listed by `grid check` and `grid_check`
  under "To confirm", one `plan/value-assumed` line each, of the kind `to-confirm`. When the
  person confirms a value, mark it `given` or `measured`, or take the mark out.
- **Scanned or measured, with a tolerance.** `grid_areas` gives each room whose walls are marked
  its give or take: "from a scan, about ± 1.6% (± 0.20 m²)". It is each side of the room times
  its wall's tolerance, added up, over the area: the most the area moves if every marked face
  moves its full tolerance one way. A scanned wall with no tolerance gives "how sure is not
  stated", never a figure. The floor and plan totals add up their rooms' the same way.
- **A size or a thickness give or take (CMD-97).** A mark with a `tolerance` on a whole room
  gives that room's area a range: each length of the room is give or take it, so each face moves
  half of it. A mark on a wall's `thickness` (assumed, or given with a tolerance) moves each face
  of the wall half of its tolerance, the centre line staying: it adds to the range of the rooms
  against it and gives the gross internal and gross external areas their own, from the length of
  the outside walls (`grossSureness` in `grid_areas`, per floor and in all). An assumed thickness
  with no tolerance says the range is not stated. Each range names what it rests on ("rooms marked
  give or take: 2; walls with an assumed thickness: 4"). Corners where marked walls meet are left
  out, so it is a first figure, not a bound.
- **Squaring a scan** is a step of its own: `grid_square_scan`, or `grid edit square`. It turns
  each wall marked scanned (every wall with `all`) that is within about 3 degrees of the plan's
  main directions (`squareWithin`, see [tolerances.md](tolerances.md)) onto them, about its
  middle, puts each corner back where the new lines cross, and answers with how far each wall
  turned and how far its ends moved. A wall further off is left as it is and named. The marks
  stay.
- **Written from a scan.** `grid write --scan` marks every part it draws `scanned` and each
  value it assumed `assumed` (an outside wall's thickness, a fixture's turn), and keeps the scan
  beside the plan in `plan.scan.json`, not in the plan ([a plan from a phone room scan](commands.md#a-plan-from-a-phone-room-scan-grid-write---scan)).

| Code | What it says |
|---|---|
| `plan/value-assumed` | A value, or a whole part, the plan marks assumed: for the person to confirm. Listed last, under "To confirm" |
| `plan/mark-no-part` | A mark names a part the plan does not have, so it is not read: a part renamed or taken out since |

### A value left out stays not stated

A wall may leave out its thickness, height and kind. Grid draws and measures it with its floor's
`height`, or 2.7 m high, 0.2 m thick and `interior`, but the reading keeps that the file stated
none (lab AU3-6). `grid describe` says "wall height not stated (drawn 2.7 m high)", never "walls 2.7 m high";
`grid describe --as rooms` writes no height for such walls; `grid write` writes a wall the rooms
text gives no height with none, so its floor's height or the default reaches it when the plan is
read; and Grid's edits never write a filled-in value into a file that stated none: a wall cut in
two, or a new wall beside walls with no stated height, states none either. A wall that takes its
floor's height states none of its own, so the height is said once, on the floor.

## Saved views, and the camera record

Every 3D picture Grid takes, in `grid_view`, `grid draw --view` and the app's 3D view when it is
handed one, comes from one camera record (VEW-3, `cameraRecord` in
`packages/floorplan/src/geometry/camera.ts`). A plan may keep cameras by name in `views`, saved
with `grid_save_view`; called up again (`grid_view view=…`, `grid draw --view …`) a view gives
the same record, digit for digit, while the plan keeps what it was taken of. A plan with no
`views` reads as before.

A camera is set by six things. Grid works the rest out from them, and reads only these when a
record is sent back or a view is called up:

| Field | What it sets |
|---|---|
| `target` | What the camera is pointed at: `point`, `[x, y, z]` in metres, and `room`, the room it is for (left out for the building as a whole). Grid points a camera at a room at the middle of its floor, half way up its storey |
| `bearing` | The compass bearing from the target to the camera, in degrees clockwise. With `bearingFrom` `north` it is read from the north the plan states, which the view keeps as `north` (degrees counter-clockwise from the top of the drawing, as the plan's `north`); with `plan up`, the plan states no north and bearing 0 is the top of the drawing. A view saved before the plan's north changed keeps its place, and is given back with its bearing from the north stated now |
| `tilt` | Degrees the camera looks down at the target, from level; below 0 it looks up. At most 89 either way (`cameraTilt`) |
| `distance` | Metres from the camera to the target, at least 0.1 (`cameraClosest`) |
| `lens` | `focalLength` in millimetres, 8 to 800 (`lensShortest`, `lensLongest`), on `sensor` `{ "width": 36, "height": 24 }` |
| `cut` | The floor shown cut away: it and the floors below it are drawn, nothing above it. Left out, the whole building |

Then, worked out and written for other programs, with no say in the camera:

| Field | What it is |
|---|---|
| `floors` | The floors drawn, lowest first |
| `position`, `direction`, `up` | The camera as the open BCF format writes a perspective camera: where it stands, the unit direction it looks and its unit up, with no roll, in the plan's metres: x and y as the plan's, z up from the ground floor's floor level as the 3D model stands its floors (a plan of one floor stands it at 0) |
| `fieldOfView` | BCF's field of view: the vertical angle, in degrees, of the lens on its sensor |
| `aspectRatio` | The picture's width over its height: 1.5, as the sensor and Grid's 1200 by 800 pictures are |

```json
"views": [
  { "name": "Garden corner", "target": { "room": "living", "point": [6.9625, 5.0125, 1.3] },
    "bearing": 200, "bearingFrom": "plan up", "tilt": 25, "distance": 11.121147,
    "lens": { "focalLength": 28.970563, "sensor": { "width": 36, "height": 24 } },
    "floors": ["ground"], "position": [3.515217, -4.458833, 6], "direction": [0.309976, 0.851651, -0.422618],
    "up": [0.144544, 0.397131, 0.906308], "fieldOfView": 45, "aspectRatio": 1.5 }
]
```

The record an answer carries adds what the plan says about the camera now: `eyeHeight`, metres
from `floor`'s floor level up to the camera (the target room's floor, else the floor cut away,
else the ground floor), and `standingIn`, the room the camera stands in, or `outside any room`
when it stands in none: outside the walls, inside a wall, above a storey's height or under its
floor (lab S-16). Every number is rounded to a millionth.

A view's name follows the plan's text rule, and names a view, never a person: it travels with the
plan file. When a view cannot be read (a tilt past 89 degrees, a lens of 2 mm), the plan's `views`
are left out as a value that cannot be read (`plan/value-left-out`, [A fault stays where it
is](#a-fault-stays-where-it-is)), and the rest of the plan is read.

`grid_mirror` mirrors each saved view with the plan; the other changes leave them where they are,
so a view of a room that moves keeps pointing where the room was. The sheet does not draw them
(`coverage.ts`): it takes its own pictures.

## What needs to be accessible

A plan may say which rooms and routes need to be accessible, in `accessible` (CNT-17, C14):

```json
"accessible": { "rooms": ["bath", "bed1"], "routes": [{ "to": "kitchen" }, { "from": "bed1", "to": "bath" }] }
```

| Field | What it states |
|---|---|
| `rooms` | Rooms that need to be accessible, by id: each is measured, and the way in to it from the entrance |
| `routes` | Ways that need to be accessible: `to` a room, and `from` a room or, left out, from the entrance (the front door the plan names, else its doors to the outside on the ground floor) |

It is a mark of what is needed, never a finding. `grid_measure what=access` measures what it
marks, as numbers ([the tool server](tool-server.md#accessibility-measurements-as-numbers)):
each door's hole and clear width, each corridor's narrowest point, each room's turning space and
the steps on the way in with their heights, set only against the person's own figures from the
brief. With no mark it measures every room, and says so. An id the mark names that is no room
is said in that answer and not measured; the plan is never refused for it. A mark that cannot be
read is left out with a line (`plan/value-left-out`) and the rest of the plan is kept.

Rooms text writes it with `accessible` at the end of a room line, an `accessible <room> [<room> ...]`
line and a `route accessible [from <room>] to <room>` line, and `grid_mark_accessible` marks a plan
already written (WRT-107); the read-back writes it as those lines.

`grid check` gives a plan that marks anything one line, `plan/not-checked-access`: what is
marked was not checked, as Grid holds no figure for it that a named person has confirmed. No
line says a room, a route or the plan is accessible. The sheet draws no mark. Grid's edits do
not carry the mark yet: a room merged or split away is named in the answer as no room.

## People are kept out of the plan

A plan travels. Room names and ids go into every export and sheet: the DXF writes each room's
name, the IFC its name and id, OBJ and GLB its id, and the sheet its name (its `check` layout its
id too). Whoever is handed the plan file reads both. So a room is named for what it is
(`Office 2`, `bed1`), and for a person, in its name or its id, only when the person asks and knows
it travels. The same holds for a floor's
name and a fixture's label.

Who sits where is kept in a file of its own beside the plan, named after it:
`plan.occupancy.json` beside `plan.json`. The plan knows nothing of it, and no export, sheet or
tool of the tool server reads it.

```json
{
  "version": "1",
  "seats": [
    { "room": "bedroom", "occupants": ["A. Person"] },
    { "room": "office", "desk": "Desk 2", "occupants": ["B. Person", "C. Person"] }
  ]
}
```

| Field | What it states |
|---|---|
| `room` | The id of a room of the plan. The seat is linked to it |
| `desk` | Optional: a desk in that room, by a label of this file's own. It is not linked to a desk among the plan's items |
| `occupants` | The people at that seat, at most 100 |

Ids, desk labels and names follow the plan's text rule: an id at most 64 characters, a label or
name 120, each one line. A file that is wrong is refused naming the place (`seats[2].occupants[0]`)
and never the text, which is a person's name. `grid seats` (`grid occupancy` is its earlier name) lists who sits where by room name
and names any seat whose room the plan no longer has ([commands.md](commands.md#who-sits-where-grid-seats)).
The query tools read it as a count only (CMD-94): `occupants` is how many people it seats in a room,
or on a floor, and no tool answer carries a name from it.

Keep the file out of what you hand over: an export or a sheet never needs it.

## How the format changes

The plan format is version 1, and a change to it keeps every plan written before it reading and
drawing as it did:

- A new field is optional and never defaulted. A plan that leaves it out reads exactly as before,
  and a plan written back gains no key it did not state.
- A new field is named in the reading's list of the fields each part may hold, so a field it
  does not know is still named (`plan/unknown-field`), and its text is held to the limits in
  [What a plan file may hold](#what-a-plan-file-may-hold).
- A rule a new field relaxes is relaxed only for a plan that states the field. LVL-5's `through`
  lets a room list a wall of the floor below, which was always `room/cross-floor`; a plan with no
  wall through floors is checked as before.
- A new top-level part has its place in every drawing and export, and on the sheet
  (`packages/cli/src/sheet/coverage.ts`).
- A change that would read an existing plan differently needs a new version.

