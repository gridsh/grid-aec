# The guide for agents

Read this before you write your first plan with Grid. It is all an agent needs to write a valid plan without reading Grid's source: rooms first, then the raw-wall form for what rooms text cannot say, then the answers to the questions every test model asked. The tool server serves this page as the resource `grid://guide`, and the plan file's structure as the JSON Schema `grid://schema/plan`.

- [Start here](#start-here)
- [What agents ask first](#what-agents-ask-first)
- [Writing rooms](#writing-rooms)
- [Structure and the site](#structure-and-the-site)
- [The raw-wall form](#the-raw-wall-form)
- [Check, read back and change](#check-read-back-and-change)
- [Retelling what Grid says](#retelling-what-grid-says)
- [Where to read more](#where-to-read-more)

## Start here

Grid draws floor plans for any small space (a van, a cabin, a module, a container) as well as whole buildings, and gives a picture and the free-floor numbers in one or two calls: grid_view draws, grid_areas measures, and grid_export and grid_sheet make files, a whole-building 3D model (GLB) among them. Grid's tools read, measure, check, draw and change floor plans kept in plan files inside the project folder. Pass plan: the plan file, as a path inside that folder.

Before the first room, keep what the person asked for with grid_write_brief, from their own words, each wish given or assumed; every change then says which lines are met and which missed.

Before the first change to a plan, check it has a version to compare with: Grid keeps the plan as it was as the marker start at the first change, unless a marker named start is there, and grid_diff with no since compares with it. since=first and since=last (or previous) name the plan before the first and the last change. To keep a version of your own, set a marker with grid_mark_start before the change; a marker is never replaced unasked.

Work in the person's units: settle them with the brief, from their words (12 ft, 1,800 sq ft, 4 m) or their place, and ask only when neither says. Record them with a display line in the rooms text (display ft-in, display m): Grid's drawings, figures and sheets follow it, and the plan file stays in metres. A length may carry its unit in one word (360cm, 12ft, 12'6").

Write a plan rooms first, the main way to write one: name the rooms with their inside sizes and neighbours, and the doors and windows by the rooms they join, and grid_write_rooms works out the walls.

The plan file is the source of truth; rooms text is a way of writing and reading it. To change a plan, read it back with grid_describe as=rooms, change the text and write it with grid_write_rooms. Each room's boundary is derived: never edit it by hand.

The tools and the commands do the same things: `grid_write_rooms` is `grid write`, `grid_check` is `grid check`, `grid_describe` is `grid describe`. The smallest plan:

```rooms
room living  "Living room" living  4.0 x 3.5 at 0,0
room kitchen "Kitchen"     kitchen 2.5 x 3.5 east of living
door front in living south, centred, 0.9 wide, opens in
opening pass between living and kitchen, centred, 0.9 wide
window w-kitchen in kitchen east, centred, 1.2 wide
```

## What agents ask first

A room's size is to the inside faces of its walls, unless its line says centre or outside. A stair is a room used as stair on every floor it joins, in the same place (through <top floor> writes it once); a lift is a room used as lift. A room's use is one of Grid's words: an office is office, a toilet or a WC is toilet, and the room's name keeps the person's own word. Where one open space has parts, such as a kitchen open to a living room, the line between them is a dividing line with no thickness: open on the room line, or a virtual wall. An L-shaped room is one room, written with polygon and its inside corners.

### Is a size inside or outside?

Inside. A room's size is east-west by north-south, to the inside faces of its walls: the floor you walk on, which is the area Grid gives the room. `centre` after the size measures it to the walls' centre lines and `outside` to their outside faces; `sizes outside` on its own line makes that the default for every room after it. A building's footprint, measured round the outside of its walls, is its gross external area, which Grid works out from the walls (`grid_areas`); you never draw it as a room. Below, the three bedrooms are each written 3.4 x 3.0, and only the first is 3.4 x 3.0 inside:

```rooms
room bed1 "Bedroom 1" bedroom 3.4 x 3.0 at 0,0
room bed2 "Bedroom 2" bedroom 3.4 x 3.0 centre east of bed1
room bed3 "Bedroom 3" bedroom 3.4 x 3.0 outside east of bed2
door d1 in bed1 south, centred, 0.8 wide, opens in
door d2 in bed2 south, centred, 0.8 wide, opens in
door d3 in bed3 south, centred, 0.8 wide, opens in
```

Each answer says what each size was measured to, and the room's inside size.

### What do I draw for a stair?

A room used as `stair` on every floor the stair joins, in the same place, with an opening or a door from the hall or landing on each floor. `through first` on the room line writes it once and stands it on every floor after its own up to `first`. Grid follows the way out down the stair, and checks that the stair rooms lie over one another. A lift shaft is a room used as `lift` in the same way; a lift is never taken as a way out. A riser or duct is a room used as `shaft` on each floor it passes, and Grid says one that stands off the one below it.

```rooms
floor ground "Ground floor" level 0
room hall  "Hall"  corridor 2.0 x 4.0 at 0,0
room stair "Stair" stair    1.0 x 4.0 east of hall through first
door front in hall south, centred, 0.9 wide, opens in
opening o-stair between hall and stair, 0.3 from south, 1.0 wide

floor first "First floor" level 1
room landing "Landing" corridor 2.0 x 4.0 at 0,0
opening o-landing between landing and stair, 0.3 from south, 1.0 wide
```

The flight itself, with its treads, is optional: the plan file's `stairs` list holds it (its two floors, its width and its walking line), and rooms text does not write it ([Stairs that join two floors](plan-file.md#stairs-that-join-two-floors)). A floor's `level` orders the floors (0 the ground, 1 the one above, -1 a basement); it is not a height. A floor's height is `height` on its line.

### How do I draw a car park?

The decks are rooms used as `parking`; the bays and the ramps are lines of their own after the rooms, never rooms or walls. `bays <group> in <room> fill, <width> x <length>` fills a room with rows of bays and the aisles between them (`aisle 6`, `rows east-west`, `from north`, `count 40`); `bays <group> in <room> along <side>, ...` is one row against a wall (`offset`, `inset`, `from <end>`); a kind word (`car`, `small`, `accessible`, `motorcycle`) gives Grid's own starting size in place of the size, not a code's. Its bays are `<group>-1`, `<group>-2` and on, and `numbered B1-01` numbers them on. A ramp joins two floors as a stair does: `ramp <id> from <floor> to <floor> in <room>, <width> wide, straight, runs <side>`, or `..., helix [radius <m>] [turns <n>] [clockwise]` for a spiral ramp, or `..., run x,y x,y ...` along its middle line. The answer says how many bays each line placed and their numbers, and each ramp's rise, length and slope from the floors' levels; `grid_takeoff` and `grid_describe` count the bays by floor. `grid_place_bays` and `grid_add_ramp` write the same through the tools, and `raw bay {...}` and `raw ramp {...}` take the plan file's own JSON.

```rooms
building parking
walls outside 0.3 inside 0.2 height 3
floor b1 "Basement" level -1 height 3
room deck "Deck" parking 30 x 20 at 0,0
room spiral "Ramp" parking 12 x 12 east of deck
opening o-b1 between deck and spiral, 5.35 from south, 5.6 wide
floor g "Ground" level 0 height 3
room deck "Deck" parking 30 x 20 at 0,0
room spiral "Ramp" parking 12 x 12 east of deck
opening o-g between deck and spiral, centred, 6 wide
door way-in in deck south, centred, 1 wide, opens out
bays b1 in deck fill, 2.5 x 5, aisle 6, numbered B1-01, on b1
bays g in deck along north, accessible, count 4, numbered G-01, on g
ramp h "Helix" from b1 to g in spiral, 3.5 wide, helix, turns 1
```

### Which word is the use for an office, a toilet or a stair?

The word after a room's name is its use, one of the words in the table below. A word in the right-hand column is read as the use on its row, in any capitals (`WC` is `toilet`), and `-` means no use. The room's name keeps the person's own word: `room wc1 "Guest loo" toilet`. The right-hand column holds the words read in other languages, Spanish, German, French, Chinese and Japanese (`cocina`, `Flur`, `chambre`, `卧室`): each is a use's own name or a word that means it and nothing else. A word that is not in the table is not a use. Rooms text, the way to write a plan, refuses it on its line, lists the uses it takes and writes nothing (`kennel` is refused); write `other` if no use fits, or `-` for none. Only a plan file reads it with no use, with a note that names it, so the checks that need a use skip the room. No other word is read as `bedroom`, `living` or `dining` but the old ones `parlour`, `parlor`, `sitting` and `box room`: the room size checks look at those, so only you choose them, in your own language or Grid's. `building office` on its own line says what kind of building the plan is (`home`, `flats`, `office`, `shop`, `food`, `hotel`, `school`, `health`, `sport`, `assembly`, `industry`, `warehouse`, `parking`, `vessel`, `transport`, `culture`, `lab`, `custody` or `other`; a plain word such as `hospital`, `apartments`, `airport`, `museum` or `prison` is read as its kind); a floor line takes `building shop` for one floor.

| Use | Also read as this use | In other languages |
|---|---|---|
| `bedroom` | `box` | `dormitorio`, `Schlafzimmer`, `chambre`, `寝室`, `recámara`, `Schlafen`, `Kinderzimmer`, `Kind`, `卧室`, `主卧`, `次卧`, `主寝室`, `子供部屋`, `洋室` |
| `living` | `parlour`, `parlor`, `sitting` | `salón`, `Wohnzimmer`, `séjour`, `リビング`, `sala de estar`, `Wohnen`, `客厅`, `起居室`, `居間`, `リビングルーム` |
| `dining` | (only this word) | `comedor`, `Esszimmer`, `salle à manger`, `ダイニング`, `Essen`, `餐厅`, `食堂` |
| `kitchen` | `kitchenette` | `cocina`, `Küche`, `cuisine`, `キッチン`, `cocineta`, `Kochen`, `厨房`, `台所` |
| `bathroom` | `shower`, `showers`, `ensuite` | `baño`, `Bad`, `salle de bains`, `浴室`, `cuarto de baño`, `baño completo`, `Badezimmer`, `Duschbad`, `salle de bain`, `salle d'eau`, `卫生间`, `風呂`, `バスルーム`, `ユニットバス` |
| `toilet` | `wc`, `loo`, `lavatory`, `restroom`, `washroom` | `aseo`, `WC`, `toilettes`, `トイレ`, `medio baño`, `Gäste-WC`, `Toilette`, `厕所`, `洗手间`, `便所` |
| `utility` | `laundry`, `scullery`, `bryggers` | `lavadero`, `Hauswirtschaftsraum`, `buanderie`, `家事室`, `lavandería`, `cuarto de lavado`, `HWR`, `Waschküche`, `洗衣房`, `洗濯室`, `ランドリー` |
| `study` | (only this word) | `estudio`, `Arbeitszimmer`, `bureau d’étude`, `書斎`, `书房` |
| `office` | `offices`, `workspace` | `oficina`, `Büro`, `bureau`, `事務室`, `办公室`, `事務所` |
| `meeting` | `boardroom`, `conference` | `sala de reuniones`, `Besprechungsraum`, `salle de réunion`, `会議室`, `sala de juntas`, `会议室` |
| `reception` | (only this word) | `recepción`, `Empfang`, `accueil`, `受付` |
| `retail` | `shop`, `sales`, `servery` | `tienda`, `Verkaufsraum`, `commerce`, `店舗`, `local comercial` |
| `classroom` | `teaching` | `aula`, `Klassenraum`, `salle de classe`, `教室` |
| `treatment` | `consulting`, `consultation`, `examination`, `surgery` | `consulta`, `Behandlungsraum`, `salle de soins`, `診察室` |
| `waiting` | (only this word) | `sala de espera`, `Wartebereich`, `salle d’attente`, `待合室` |
| `sport` | `gym`, `fitness` | `sala de deporte`, `Sportraum`, `salle de sport`, `体育室`, `gimnasio` |
| `changing` | `locker`, `lockers` | `vestuario`, `Umkleide`, `vestiaire`, `更衣室` |
| `staff` | `staffroom` | `sala de personal`, `Personalraum`, `local du personnel`, `職員室` |
| `worship` | `prayer`, `pooja`, `puja`, `chapel` | `sala de culto`, `Andachtsraum`, `lieu de culte`, `礼拝室` |
| `assembly` | (only this word) | `salón de actos`, `Versammlungsraum`, `salle polyvalente`, `集会室` |
| `corridor` | `hallway`, `passage`, `landing`, `lobby`, `circulation` | `pasillo`, `Flur`, `couloir`, `廊下`, `vestíbulo`, `recibidor`, `distribuidor`, `Diele`, `dégagement`, `走廊`, `过道`, `玄关`, `通路` |
| `stair` | `stairs`, `staircase`, `stairwell` | `escalera`, `Treppenhaus`, `escalier`, `階段`, `escaleras`, `Treppe`, `楼梯`, `階段室` |
| `lift` | `elevator` | `ascensor`, `Aufzug`, `ascenseur`, `エレベーター`, `elevador`, `电梯` |
| `shaft` | `riser`, `duct`, `chase` | `patinillo`, `Installationsschacht`, `gaine`, `パイプシャフト` |
| `storage` | `store`, `stockroom`, `warehouse`, `closet`, `cupboard`, `pantry`, `larder`, `wardrobe`, `archive` | `almacén`, `Abstellraum`, `rangement`, `収納`, `trastero`, `despensa`, `alacena`, `bodega`, `vestidor`, `Speisekammer`, `cellier`, `placard`, `储藏室`, `储物间`, `衣帽间`, `納戸`, `物置`, `倉庫`, `クローゼット`, `押入れ` |
| `plant` | `plantroom`, `boiler` | `instalaciones`, `Technikraum`, `local technique`, `機械室`, `cuarto de máquinas`, `Heizraum`, `chaufferie` |
| `parking` | `garage`, `carpark` | `aparcamiento`, `Stellplatz`, `stationnement`, `駐車場`, `garaje`, `cochera`, `车库`, `車庫`, `ガレージ` |
| `platform` | `platforms` | `andén`, `Bahnsteig`, `quai`, `プラットホーム` |
| `concourse` | (only this word) | `vestíbulo general`, `Bahnhofshalle`, `hall principal`, `コンコース` |
| `ticketing` | `tickets`, `ticketing`, `tickethall` | `sala de billetes`, `Fahrkartenschalter`, `billetterie`, `券売所` |
| `checkin` | `bagdrop` | `facturación`, `Check-in`, `enregistrement`, `チェックインカウンター` |
| `security` | `screening` | `control de seguridad`, `Sicherheitskontrolle`, `contrôle de sûreté`, `保安検査場` |
| `gate` | `gates`, `boarding` | `puerta de embarque`, `Flugsteig`, `porte d’embarquement`, `搭乗口` |
| `ward` | `wards`, `bedbay`, `bedbays` | `sala de hospitalización`, `Krankenzimmer`, `chambre d’hospitalisation`, `病室` |
| `operating` | `theatre`, `operatingtheatre` | `quirófano`, `Operationssaal`, `salle d’opération`, `手術室` |
| `anteroom` | `ante`, `airlock` | `antesala`, `Vorraum`, `antichambre`, `前室` |
| `gallery` | `galleries`, `exhibition`, `exhibit` | `galería`, `Galerie`, `galerie`, `ギャラリー` |
| `auditorium` | `lecture`, `cinema` | `auditorio`, `Auditorium`, `auditorium`, `講堂` |
| `stage` | (only this word) | `escenario`, `Bühne`, `scène`, `舞台` |
| `foyer` | `foyers` | `foyer`, `Foyer`, `ホワイエ` |
| `library` | `libraries`, `reading` | `biblioteca`, `Bibliothek`, `bibliothèque`, `図書室` |
| `cafe` | `cafes`, `cafeteria`, `coffee` | `cafetería`, `Café`, `café`, `カフェ` |
| `bar` | `buffet`, `pub`, `bars` | `bar`, `Bar`, `バー` |
| `breakout` | (only this word) | `zona de descanso`, `Aufenthaltsbereich`, `espace de détente`, `休憩スペース` |
| `print` | `printing`, `printer`, `copy` | `sala de impresión`, `Druckerraum`, `salle de reprographie`, `印刷室` |
| `comms` | `server`, `servers`, `comm` | `sala de comunicaciones`, `Kommunikationsraum`, `local de télécommunications`, `通信室` |
| `phonebooth` | `phone`, `phonepod` | `cabina telefónica`, `Telefonbox`, `cabine téléphonique`, `電話ブース` |
| `focus` | `quiet` | `sala de concentración`, `Konzentrationsraum`, `salle de concentration`, `集中ブース` |
| `wellbeing` | `wellness` | `sala de bienestar`, `Ruheraum`, `espace bien-être`, `静養室` |
| `training` | (only this word) | `sala de formación`, `Schulungsraum`, `salle de formation`, `研修室` |
| `lab` | `laboratory`, `labs`, `laboratories` | `laboratorio`, `Labor`, `laboratoire`, `実験室` |
| `cleanroom` | `clean` | `sala blanca`, `Reinraum`, `salle blanche`, `クリーンルーム` |
| `cell` | `cells`, `detention` | `celda`, `Zelle`, `cellule`, `独房` |
| `prep` | `foodprep`, `preparation` | `preparación de alimentos`, `Vorbereitungsraum`, `préparation des repas`, `調理準備室` |
| `other` | (only this word) | `otro`, `sonstiger Raum`, `autre`, `その他` |

```rooms
building office
room work "Open office" office  8.0 x 6.0 at 0,0
room wc1  "WC"          wc      1.6 x 2.0 north of work
room tea  "Tea point"   kitchen 2.4 x 2.0 east of wc1
door front in work south, centred, 1.0 wide, opens in
door d-wc between work and wc1, centred, 0.8 wide, opens into wc1
opening o-tea between work and tea, centred, 1.2 wide
```

### Does a dividing line have a thickness?

No. Where one open space has parts, such as a kitchen open to a living room or a reception area in an open office, the line between them is a dividing line: a virtual wall with no thickness, drawn dashed, so each part is measured and named on its own. Write `open` at the end of the room line to divide it from the room it is placed against, or `wall between dining and kitchen virtual` for any other pair. Rooms that touch with no wall and no `open` are refused (`rooms/touching`), and so are rooms that leave a gap that is neither a wall nor a room (`rooms/gap`). In the plan file a dividing line is a wall with `"virtual": true`; its `thickness` may be 0 and is never used.

```rooms
room living  "Living"  living  5.0 x 4.5 at 0,0
room kitchen "Kitchen" kitchen 3.0 x 4.5 east of living open
door front in living south, 1.0 from west, 0.9 wide, opens in
```

A zone you only want to name inside one room, such as where you sleep in a studio, is a room with `partOf` in the plan file ([Zones inside one room](plan-file.md#zones-inside-one-room)).

### What about an L-shaped room?

It is one room. Write it with `polygon` and the corners of its inside faces in order round it, in metres from the drawing's origin; Grid works out its walls as for any other room.

```rooms
room living "Living room" living polygon 0,0 6,0 6,3 3,3 3,5 0,5
door front in living south, 1.0 from west, 0.9 wide, opens in
```

A room cut out of another's corner, such as a wardrobe in a bedroom, leaves that room L-shaped too: `inside <room> corner <ne|nw|se|sw>` on the cut-out's line. Never split one room into two to draw an L: two rooms are two rooms in every area, schedule and check.

```rooms
room bed  "Bedroom"  bedroom  4.0 x 3.6 at 0,0
room robe "Wardrobe" storage  1.2 x 0.9 inside bed corner ne
door d-bed in bed south, centred, 0.8 wide, opens in
door d-robe in robe south, centred, 0.8 wide, sliding
```

## Writing rooms

One statement per line; `#` starts a comment. A plain number is metres, unless a display line that is not metres says what it is (`display ft-in numbers ft`).

- `room <id> "<name>" <use> <width> x <depth> <where>`: the id is yours and stays the same on every writing; the name is what people read. `<where>` is `at x,y` (the south-west inside corner, for the first room) or `<north|south|east|west> of <room>`, which may add `align <side|centre>`, `shift <m>`, `until <room>` and `open`.
- `*` as a size stretches the room as far as the room named after `until`: `room hall "Hall" corridor 1.3 x * east of living until kitchen`.
- `walls outside 0.3 inside 0.1 height 2.6` sets the thickness of outside and inside walls and their height; Grid decides which walls are outside. Without it, Grid takes its own defaults and says so.
- `door <id> between <room> and <room>, <place>, <w> wide` or `door <id> in <room> <side>, <place>, <w> wide`, and the same for `window` and `opening` (a gap with no door). `<place>` is `centred` or `<m> from <side>`. Then `opens into <room>`, `opens in` or `opens out`, and `hinged <side>` or `hinged left|right`; `sill` and `height` for a window; `sliding`, `double`, `pocket` and the other kinds.
- `floor <id> "<name>" level <n> [elevation <m>] [height <h>]` starts a floor; every room after it is on that floor. `copy <floor>` starts a floor from another. A lone upper floor of an existing building is written at its own level, with its `elevation` in metres when it is known (`floor lounge "Lounge" level 1 elevation 6.5`), and is not reported as a gap.
- `display ft-in` records that the person reads feet and inches; the file stays in metres.
- `raw wall|room|opening {...}` writes one part the plan file's way ([The raw-wall form](#the-raw-wall-form)).

Rooms are placed in the order written, so a room is named only after its line. Rooms that overlap, touch with no wall, or leave a gap are refused, each with a code such as `rooms/overlap` and the line that would mend it. The whole language is in [rooms-first.md](rooms-first.md), and three realistic plans written this way are in [samples/](samples/): a flat (`flat.rooms`), a two-storey house (`house.rooms`) and an open-plan home (`open-plan.rooms`), each beside the plan file it writes.

## Structure and the site

Columns, structural grids and the site are lines of rooms text of their own, never walls or rooms. `column <id> <width> at x,y` stands one column (`round`, or `<width> x <depth>`); `columns <group> <width> at x,y, count <n> x <m>, every <s>` sets out rows of them. `grid <id> at x,y x <spacing> ... y <spacing> ...` is a structural grid (`2@6` is two spacings of 6 m; `polar` for a radial one), which is drawn only; `columns <width> on grid <id>` stands a column at each of its crossings. `plot <width> x <depth> at x,y`, or `site boundary x,y x,y ...`, is the plot, with `street <side>` and `north <degrees>`; `site <kind> <points | at x,y>` is one of the site's things, such as a car park, a lawn, a fence or a tree ([rooms-first.md](rooms-first.md)). `grid_set_site` and `grid_change_site` change the site of a plan as it is.

```rooms
room unit "Unit" storage 18 x 12 at 0,0
door way-in in unit south, centred, 1 wide, opens out
grid s at 3,3 x 2@6 y 6
columns 0.3 on grid s
plot 30 x 24 at -6,-8
street south
north 20
site parking -5,-7 5,-7 5,-2 -5,-2 bays 4
site tree at 21,-3 canopy 4
```

To count columns and parking bays, call `grid_takeoff` (`grid takeoff`); never count them from the plan file. It gives the columns by shape and size, each counted once on its own floor, with their metres and volume, and the parking bays on each floor with their numbers; `floor` counts one floor. `grid_find` and `grid_count` with `kind=column` list columns and group them, by room or by floor; they do not ask of parking bays. A bay is one drawn by a `bay` or `bays` line: the number a site car park states (`bays 4` above) is not in the take-off's count.

## The raw-wall form

Rooms text cannot say everything. A free-standing wall, a curved wall, a room with a hole in it, or a part placed by coordinates you were given is written the plan file's own way, on one line of rooms text after `raw`:

```rooms
room living "Living room" living 5.0 x 4.0 at 0,0
door front in living south, centred, 0.9 wide, opens in
raw wall {"id": "garden-wall", "start": [-0.15, -3.0], "end": [5.15, -3.0], "thickness": 0.2, "height": 1.0, "kind": "exterior"}
```

The plan file itself is JSON: `walls`, `rooms` and `openings`, in metres, with `floors` when there is more than one. Writing it by hand is for exceptions; read it to understand what Grid wrote. Its five conventions, each with a drawing, are in [conventions.md](conventions.md):

- C1, a wall's thickness: its `start` and `end` are its centre line, and it grows half its `thickness` to each side.
- C2, an opening's place: `offset` is from the wall's `start` to the near edge of the opening, along the wall; `offset + width` is at most the wall's length.
- C3, a room's boundary: `boundary` lists the room's walls by id, counter-clockwise seen from above, and its area is measured to their inside faces.
- C4, the coordinates: x to the right (east), y up the drawing (north), in metres.
- C5, floors: every floor shares one origin; a wall or room names its `floor` (unstated, the ground floor), and an opening is on its wall's floor. `level` orders the floors and is never a height.

The smallest plan file by hand: one room 4.0 by 3.0 inside, its walls 0.2 thick on centre lines 4.2 by 3.2 apart, a door opening into the room and a window:

```json
{
  "version": "1",
  "units": "m",
  "walls": [
    { "id": "w-south", "start": [0, 0], "end": [4.2, 0], "thickness": 0.2, "height": 2.6, "kind": "exterior" },
    { "id": "w-east", "start": [4.2, 0], "end": [4.2, 3.2], "thickness": 0.2, "height": 2.6, "kind": "exterior" },
    { "id": "w-north", "start": [4.2, 3.2], "end": [0, 3.2], "thickness": 0.2, "height": 2.6, "kind": "exterior" },
    { "id": "w-west", "start": [0, 3.2], "end": [0, 0], "thickness": 0.2, "height": 2.6, "kind": "exterior" }
  ],
  "rooms": [
    { "id": "living", "name": "Living room", "use": "living", "boundary": ["w-south", "w-east", "w-north", "w-west"] }
  ],
  "openings": [
    { "id": "front", "wall": "w-south", "type": "door", "offset": 1.6, "width": 0.9, "height": 2.1, "hinge": "start", "swing": "left" },
    { "id": "w1", "wall": "w-north", "type": "window", "offset": 1.5, "width": 1.2, "sill": 0.9, "height": 1.2 }
  ]
}
```

A wall's `kind` is `exterior`, `interior`, `partition` or `separating` (a party wall). A door's `hinge` is the end of the opening it turns on (`start` is the end nearer the wall's start) and `swing` the face it opens toward (`left` is the side to your left as you walk from `start` to `end`); a door with neither draws no swing. The JSON Schema says every field a plan may hold ([Where to read more](#where-to-read-more)); [plan-file.md](plan-file.md) says what each means.

## Check, read back and change

- `grid_check` (`grid check`) after every change: what to look at first, then what each check looked at. A clean check only means these checks found nothing.
- `grid_describe` (`grid describe`) says the plan in words; `as=rooms` (`--as rooms`) reads any plan back as rooms text, which writes the same plan again.
- For one change, one call: `grid_change_opening`, `grid_move_room_side`, `grid_merge_rooms`, `grid_split_room`, `grid_add_room`, `grid_stretch`, `grid_rename_room` or `grid_mirror` (`grid edit`). For more, read the plan back as rooms, change the text and write it again.
- `grid_view` (`grid draw`) draws it, in 2D or 3D.

## Retelling what Grid says

Every report carries the label General guidance, not your local rules. When you retell what Grid said, start with its label, "General guidance, not your local rules", and keep it. Never give a verdict on the plan, such as that it is allowed, signed off or up to code: say what the checks found and what they did not check, which is general guidance and not the local rules. Give a figure as the figure used here, with its basis (the document, edition and clause, or where it was looked up) and its status, such as found by an AI and not yet checked by a person. The answers that apply no figure from a code (reading the plan, a picture, a count, a comparison) carry the label in their data and do not repeat it in their text: give it once, where you first give a figure or a check, and not at the head of every message.

Room names and ids go into every export (DXF, IFC, OBJ, GLB) and sheet, and travel with the plan file: put a person's name in one only when the person asks, and then say so once. Who sits where belongs in the occupancy file beside the plan (plan.occupancy.json), which no export carries.

## Where to read more

- [conventions.md](conventions.md): the plan file's five conventions, each with a drawing, and the later ones in a table.
- [rooms-first.md](rooms-first.md): the whole rooms language: units, kinds of door and window, many of one room, floors copied.
- [plan-file.md](plan-file.md): every part a plan file may hold, and what each drawing check's code means.
- [samples/](samples/): a flat, a two-storey house and an open-plan home, as rooms text and as the plan file each writes. Every check looks at each of them.
- The plan's structure as a JSON Schema (draft-07): `plan.schema.json` beside the built command (`packages/cli/dist/` and the package), and the resource `grid://schema/plan`. It is made from the code on every build and carries the format version in `$id` and `version`. It allows a field Grid does not know, as Grid does, which reads past it and names it in a note; what JSON Schema cannot say, such as an id naming a part that exists, `grid check` checks.
- [tool-server.md](tool-server.md) and [commands.md](commands.md): every tool and every command.

Every report keeps the label "General guidance, not your local rules".
