/**
 * CMD-38: the whole rooms grammar, where agents read it. The compiler's header
 * (`packages/floorplan/src/rooms/compile.ts`) is the language; this is the same language for
 * an agent, by topic, each with one short example Grid writes with no problem
 * (`__tests__/roomsGrammar.test.ts` writes each). One source, three readers: the `rooms`
 * argument of grid_write_rooms, the resource `grid://guide/rooms` and the section "The whole
 * grammar" of `docs/rooms-first.md`, which a test holds to `roomsGrammarMarkdown()`.
 *
 * Its words never say file, folder or path: the `rooms` argument is no path
 * (`everyPath.e2e.test.ts`).
 *
 * Pure: it builds text and touches no file.
 */

/** The tool server's address of the grammar. */
export const ROOMS_GRAMMAR_URI = 'grid://guide/rooms'

/** One topic of the grammar: its name, what its lines say, and one example of them. */
export interface GrammarTopic {
  readonly topic: string
  readonly says: string
  readonly example: readonly string[]
}

export const ROOMS_GRAMMAR: readonly GrammarTopic[] = [
  {
    topic: 'rooms',
    says: 'room <id> "<name>" <use|-> <width> x <depth> [inside|centre|outside] <where>. Width runs east-west, depth north-south. <where>: at x,y (the first room\'s south-west corner) or <north|south|east|west> of <room> [align <side|centre>] [shift <m>] [until [near] <room>]. A size may be * to stretch until a room. front|back of <room> (the front faces south unless rough front <side> says), between <room> and <room> (the space between them, its size there * or near it) and off <room> (the first place free along its long sides) place a room as a listing does. rough [within <m>] [front <side>] [unknown "<name>"] takes sizes as near, from a viewing: a gap or overlap up to within (0.3 m) is taken into the later room, a hall stretched to reach the rooms off it, a space no room fills written as an unknown area, each change said; never make rooms up to fill a gap. walls <t> [kind] after the place sets the thickness between this room and other indoor rooms. Use edge wall to set the exposed sides to this thickness. number "<text>", dept <text> and facts <name>=<value> ... give it its room number, its department and facts of the person\'s own.',
    example: [
      'walls outside 0.3 inside 0.1 height 2.7',
      'room living "Living room" living 5.0 x 4.0 at 0,0',
      'room kitchen "Kitchen" kitchen 3.0 x 4.0 east of living',
      'room hall "Hall" corridor * x 1.2 north of living until kitchen',
      'room office "Office" office 3.0 x 3.0 west of living number "2.03" facts department=Sales capacity=4',
    ],
  },
  {
    topic: 'openings',
    says: 'door|window|opening <id> ["<name>"] between <room> and <room> | in <room> <side>, centred | <m> from <side> [of <room>], <w> wide [, sill <m>, height <m> or head <m> (its top above the floor), opens into <room>|in|out, hinged <direction>, set inside|middle|outside|<m> (where the frame stands in the wall\'s depth, <m> in from its outside face), a kind: single, double, sliding (or sliding double, bypass: two leaves passing), pocket, folding, roller, garage, double-acting (swings both ways), fixed, high-level, hatch (a serving hatch, no glass, between rooms by design; or a line of its own, hatch <id> ...)]; height to roof on a window: its top follows the roof (gable glazing to the ridge). pattern <id> in <room> <side>, [<n>] doors|windows|openings <w> x <h> [, sill <m>, every <m>, margins <m> [<m>], <kind>, floors <floor> ...] repeats them along that side. An opening has no leaf. A side faced by several of a room\'s sides is <side>.<k>, counted from the west, then the south. A wall all of glass (a curtain wall, a glass partition) takes no windows: glazed on its wall line (wall lobby south glazed, wall between lobby and office glazed, or after curve radius <r>), or edge glazed on a room line for every side no room faces.',
    example: [
      'room living "Living room" living 5.0 x 4.0 at 0,0',
      'room kitchen "Kitchen" kitchen 3.0 x 4.0 east of living',
      'door front in living south, 1.0 from west, 0.9 wide, opens in, hinged east',
      'opening pass between living and kitchen, centred, 1.2 wide',
      'window w1 in kitchen east, centred, 1.4 wide, sill 0.9, height 1.2',
      'window w2 in living south, 0.4 from east, 1.8 wide, sliding',
    ],
  },
  {
    topic: 'floors',
    says: 'floor <id> ["<name>"] [level <n>] [elevation <m>] [height <m>] [slab <m>] [copy <floor> [with openings]] starts a floor; every room after it is on it. level is the storey number (0, 1, 0.5), elevation the metres from the ground floor\'s level up to this one, height to its ceiling, slab the floor under it. copy takes another floor\'s rooms (with openings: its doors and windows too), turned, moved or scaled when it says (see turned floors). through <floor> on a room line stands the room and its walls on every floor up to that one, in the same place: a stair, a lift, a shaft. All floors are written in one rooms text, never one plan per floor.',
    example: [
      'floor ground "Ground floor" level 0 elevation 0 height 2.75',
      'room hall "Hall" corridor 2.0 x 4.0 at 0,0',
      'room stair "Stair" stair 1.2 x 4.0 east of hall through second',
      'room flat "Flat" living 3.3 x 4.0 north of hall align west',
      'door front in hall south, centred, 0.9 wide, opens in',
      'opening o-stair between hall and stair, 0.3 from south, 1.0 wide',
      'door d-flat between hall and flat, centred, 0.9 wide, opens into flat',
      'floor first "First floor" level 1 elevation 3.0 height 2.75 copy ground with openings',
      'floor second "Second floor" level 2 elevation 6.0 height 2.75 copy first with openings',
    ],
  },
  {
    topic: 'shapes',
    says: 'room <id> "<name>" <use|-> polygon x,y x,y x,y ... draws a room of any shape from its inside corners, counter-clockwise or not: an L, a room turned at any angle, a corner cut on the slant (a chamfer). Its points are where it is, so no at or of on the line. inside <room> corner <ne|nw|se|sw> [wall <t> [kind]] places a room in a corner of another and cuts it out of it. rest on a room line makes it the floor its other rooms leave, an open plan: the box round them (or the outline its line gives, 20 x 12 at 0,0 rest) less each room and the wall round it; a room standing free in it is a hole in it. Never compute that outline by hand. around <room> ... on a room line cuts only those rooms out of it, a hole with its wall for each (a core in a plate). corners round <r> after a polygon\'s points rounds every corner to that radius as curved walls.',
    example: [
      'room hall "Prayer hall" assembly polygon 0,0 12,0 14.5,4.5 4.5,9.3',
      'room lobby "Lobby" corridor polygon 0,-4 12,-4 12,-0.1 0,-0.1',
      'room store "Store" storage 2.0 x 1.5 inside lobby corner sw wall 0.1',
      'door d1 between lobby and hall, centred, 1.8 wide, double',
    ],
  },
  {
    topic: 'curves',
    says: 'room <id> "<name>" <use|-> circle <across> | circle radius <r> | oval <w> x <d> at x,y draws a round or oval room by its centre, to its inside faces (an oval is four arcs that meet without a kink). band <r1> to <r2> [from <degrees>] [sweep <degrees>] at x,y is the floor between two radii round that centre, from (east is 0, counter-clockwise) turning sweep degrees, less than a whole turn. arc <degrees> [<chord>] <side> of <room> is a round end on that side of a room: its chord along that side (as long as it unless written) and its curve turning that many degrees out. wall <room> <side> curve radius <r> [inward] bows a straight outside side. A room beside a curved room stands along its straight stretch, clear of the curve, or its polygon follows the curve (x,y follows <room> x,y): a straight side against the curve is refused (rooms/beside-curve) with the stretch and that polygon. Grid writes true curved walls, one wall where two rooms share a curve, and doors and windows go on them like any other: centred on the curve\'s point facing the side, or <m> from <side> along the curve. A curved wall may also be written raw: raw wall {..., "arc": {"centre": [x, y], "sweep": <degrees>}}, counter-clockwise positive, 360 a whole circle; or by its start and end (or from and to) with "arc": {"through": [x, y]} (a point on the curve), {"radius": <m>, "side": "left"|"right"} (the side it bows to going from start to end, the shorter way) or {"bulge": <b>} (as CAD stores it: the tangent of a quarter of the sweep), and Grid works out the centre and sweep and says them. When a sweep misses its end, wall/arc-ends-apart names the sweep that reaches it. bay in <room> <side>, [<m> from <end>,] <w> wide, <d> deep, curved | canted [<degrees>] [, windows <n> [<w> wide]] puts a bay window into a straight side, centred unless <m> from <end> places its near edge, its width and depth to the inside faces: curved is an arc, its chord the width, bowing that deep (at most a half circle), one curved wall <room>-bay-wall; canted is a front and two cheeks at 45 degrees or the angle written, walls <room>-bay-wall-1 to -3. windows 3 on a canted bay puts one in each facet, windows 1 the front only; on a curved bay n windows share the curve. Each fills its facet or share less a pier unless a width is written, clear of the walls that meet it, named <room>-bay-1, -2 and on (a second bay on the room is <room>-bay2).',
    example: [
      'room nave "Nave" assembly 20 x 10 at 0,0',
      'room apse "Apse" assembly arc 180 east of nave',
      'wall nave south curve radius 14',
      'room pav "Pavilion" assembly circle 12 at 40,5',
      'room ring "Ring" corridor band 6.1 to 9 from 0 sweep 180 at 40,5',
      'door d1 between nave and apse, centred, 2 wide',
      'door d2 between pav and ring, centred, 1.2 wide',
      'window w1 in apse east, centred, 1.5 wide',
      'bay in nave north, 4 wide, 1.2 deep, canted, windows 3',
    ],
  },
  {
    topic: 'raw parts',
    says: 'raw wall|room|opening|stair|bay|ramp {...} writes one part as Grid\'s own JSON, for what rooms lines cannot say: a free-standing wall, a room bounded by walls of its own (boundary: its wall ids in order round it), a room with a hole. A door line may name a raw room (the wall both rooms\' boundaries name, or the one facing <side>). Structural grids are a list of the plan of its own, never rooms text; roofs, columns, stairs, fixtures, parking bays, ramps and the site have lines of their own (below).',
    example: [
      'raw wall {"id": "s", "start": [0, 0], "end": [4, 0], "thickness": 0.2, "height": 3, "kind": "exterior"}',
      'raw wall {"id": "e", "start": [4, 0], "end": [4, 3], "thickness": 0.2, "height": 3, "kind": "exterior"}',
      'raw wall {"id": "n", "start": [4, 3], "end": [0, 3], "thickness": 0.2, "height": 3, "kind": "exterior"}',
      'raw wall {"id": "w", "start": [0, 3], "end": [0, 0], "thickness": 0.2, "height": 3, "kind": "exterior"}',
      'raw room {"id": "kiosk", "name": "Kiosk", "use": "retail", "boundary": ["s", "e", "n", "w"]}',
      'door d1 in kiosk south, centred, 0.9 wide, opens in',
    ],
  },
  {
    topic: 'free curves',
    says: 'wall <id> ellipse centre x,y radii <a> <b> [turn <degrees>] from <degrees> to <degrees>, wall <id> spline x,y x,y x,y ... and wall <id> polyline x,y [bulge <b>] x,y ... write a wall that is part of an ellipse (its first radius along turn degrees from east; the angles the ellipse\'s own, as CAD writes them; from 0 to 360 a whole one), a smooth curve through its points (start, the points between, end; the start again to close it) or a CAD polyline (a bulge after a point bows the piece from it to the next: 0 straight, 1 a half circle). Each may end with its thickness, its kind and height <m>; unwritten, the floor\'s outside thickness, exterior and the walls line\'s height. A raw room names it in its boundary by its id. Read back, such a wall is written with these words.',
    example: [
      'walls outside 0.3 inside 0.1 height 4',
      'wall oval ellipse centre 0,0 radii 8 5 from 0 to 360',
      'raw room {"id": "hall", "name": "Hall", "use": "assembly", "boundary": ["oval"]}',
      'wall pod spline 20,0 24,1 25,5 22,8 18,7 16,3 20,0 0.2 interior height 3',
      'raw room {"id": "studio", "name": "Studio", "use": "office", "boundary": ["pod"]}',
    ],
  },
  {
    topic: 'outdoor',
    says: 'outdoor <garden|courtyard|terrace|balcony|light-well|porch|carport|other> [roofed|unroofed] on a room line makes it outdoor space: a garden, a terrace, a balcony off a room, a courtyard. Its outside edges and the sides it shares with other outdoor rooms are open by default. Set the sides facing no room with edge open, edge railing <h> or edge wall [<h>]. A room without outdoor is indoors, walled and roofed, whatever its name: a patio, a colonnade or a loggia open to the air needs outdoor <kind>.',
    example: [
      'room living "Living room" living 5.0 x 4.0 at 0,0',
      'room garden "Garden" - 5.0 x 6.0 south of living outdoor garden unroofed',
      'room terrace "Terrace" - 3.0 x 4.0 east of living outdoor terrace roofed edge railing 1.1',
      'door d-garden between living and garden, centred, 1.8 wide, sliding',
      'door d-terrace between living and terrace, centred, 0.9 wide, opens into terrace',
    ],
  },
  {
    topic: 'heights',
    says: 'height <h> on a room line gives that room its own ceiling height; floor <m> sets its floor that far above (or, negative, below) its storey\'s: a lowered entrance, a raised stage. The walls line\'s height is every wall\'s; wall lines (below) give one wall its own. A room\'s height also sets the walls only it bounds: a room taller than its storey (a cinema, a nave) raises them to its top, a lower one (a duct) stops them there, a wall between two rooms stands as high as the taller, and the storey keeps its height; a room that would rise into a room of a floor above is refused. walls <t> [kind] height <h> on a room line gives the walls it adds that height (a booth in a tall hall); walltype <t> <kind> height <h> every wall of that thickness.',
    example: [
      'walls outside 0.3 inside 0.1 height 2.6',
      'room genkan "Entrance" corridor 1.5 x 1.8 at 0,0 floor -0.15',
      'room living "Living room" living 4.5 x 3.6 east of genkan height 3.2',
      'room stage "Stage" - 4.5 x 2.4 north of living floor 0.6',
      'door front in genkan south, centred, 0.9 wide, opens out',
      'opening o1 between genkan and living, centred, 0.9 wide',
      'opening proscenium between living and stage, centred, 3.6 wide',
    ],
  },
  {
    topic: 'earth and wall tops',
    says: 'retaining [<room>] on a wall line makes the wall hold earth back: on an outside wall the earth is outside, between two rooms it is on the side of the room named, else of the one whose floor stands higher (a garden behind a terrace). Never type its retained height or name it as a wall type: Grid works it out from the ground (ground lines) or the floor of the room on the earth side, lists it in the takeoff by that height and never asks about it as a wall taller than its storey. height <h> to <h> on a wall line slopes its top from its west end to its east end (south to north for a wall running north-south); top <level> [to <level>] gives the level of its top in the floors\' datum instead, on a floor whose elevation is stated or at level 0: the walls of a cutting whose tops follow a falling street. open above on a room line makes a ramp or cutting open to the sky: outdoor space with no roof or slab over it, its use kept, dug out of the earth in section.',
    example: [
      'walls outside 0.3 inside 0.1 height 3',
      'ground 0',
      'floor basement "Basement" level -1 elevation -3',
      'room park "Car park" parking 12 x 12 at 0,0',
      'room ramp "Ramp" parking 4 x 12 east of park open above',
      'wall ramp east 0.3 retaining top 0 to -2.5',
      'wall ramp north 0.3 retaining',
      'floor ground "Ground" level 0',
      'room hall "Hall" office 12 x 12 at 0,0',
    ],
  },
  {
    topic: 'voids',
    says: 'void on a room line, after its use or as its use (room atrium "Hall void" void 6 x 8 at 0,0), makes the room a void, open to the floor below: an atrium, a double-height space, a stair well, a pole drop. It has no floor, in 3D or in the files, adds no area and needs no door; its storey\'s slab is open over it and the room under it rises through it. Write it on the upper floor, over the room it opens onto: on the lowest floor, or with outdoor, floor <m> or conditioned, it is refused. A void is open to the rooms it touches and to the room it is placed beside or cut out of, with no wall between: its open edge. wall between <void> and <room> railing height <h> puts a guard there instead, and wall <t> after its place a wall.',
    example: [
      'walls outside 0.3 inside 0.1 height 3',
      'floor ground level 0',
      'room hall "Hall" - 10 x 8 at 0,0',
      'door entrance in hall south, centred, 1.2 wide',
      'floor first level 1',
      'room atrium "Hall void" void 6 x 8 at 0,0',
      'room gallery "Gallery" - 4 x 8 east of atrium',
    ],
  },
  {
    topic: 'open sides',
    says: 'open [<room>] after a room\'s place leaves no wall between it and the room it is placed beside (or the room named): one space in two rooms, a kitchen open to a living room, a stage open to its hall. wall between <room> and <room> virtual writes a dividing line with no wall. Use open <north|south|east|west> on a room, unit or unit placement to open that side, including where it faces no room. Use wall <room> <side> virtual to set a single outside edge. An opening line makes a gap of a given width in a wall.',
    example: [
      'room living "Living room" living 5.0 x 4.0 at 0,0',
      'room kitchen "Kitchen" kitchen 3.0 x 4.0 east of living open',
      'room dining "Dining" dining 3.0 x 3.0 north of kitchen',
      'wall between kitchen and dining virtual',
    ],
  },
  {
    topic: 'roofs',
    says: 'roof <flat|gable|hip|mono-pitch> [pitch <degrees> | ridge <m>] eaves <m> [ridge runs east-west|north-south] [high <north|east|south|west>] under a floor\'s line is the roof over that floor, which its walls and rooms are cut to and the sections, elevations, 3D model and headroom read: its eaves and ridge are metres above the floor\'s level to the roof\'s underside, a sloped roof gives its pitch or its ridge (one of the two), a gable\'s ridge runs along the longer sides unless ridge runs says, and a mono-pitch roof rises to the side high names. roof none takes a roof copied from another floor off. rooflight <id> over <room>, <width> x <length> puts a roof light over the middle of a room written above it (rooflight <id> at x,y, ... at a point): its width along the eaves, its length up the slope, on one slope. raw floor {...} still sets a floor\'s parapet, outline, homes, parking and dormers in Grid\'s own JSON. grid_set roof writes the same roof on a floor already drawn. overhang <m> on the roof line runs the roof that far past the walls all round, overhang north <m> south <m> ... side by side; a pitched roof\'s planes carry on over it, and it stops where a floor above stands. canopy <id> <north|east|south|west> depth <m> height <m> [width <m>] [at x,y] under the roof line is a level canopy out from the walls on that side, at its height above the floor\'s level; brise-soleil <id> <side> depth <m> height <m> [width <m>] [at x,y] [blades <n>] a row of sun-shading blades: each runs the whole side unless width (round at) says, and is drawn in 3D, the plan (dashed), elevations and sections. A canopy belongs to the roof of the floor it stands out from: a floor under another one states its flat roof (roof flat eaves <its height>) to hold one. Never fake an overhang with a floor or a roofed terrace. grid_set roofPart adds one on a floor already drawn. grid_set roofOver stands the roof over part of its floor (open, rooms <id> ..., outline x,y ...), so an extension\'s roof does not span the house.',
    example: [
      'walls outside 0.3 inside 0.1',
      'floor ground "Ground floor" level 0 height 2.6',
      'room living "Living room" living 6.0 x 5.0 at 0,0',
      'room kitchen "Kitchen" kitchen 3.0 x 5.0 east of living',
      'door front in living south, centred, 0.9 wide, opens in',
      'door d1 between living and kitchen, centred, 0.9 wide',
      'floor loft "Loft" level 1 height 2.4',
      'room bed "Bedroom" bedroom 9.0 x 2.5 at 0,0',
      'room study "Study" office 9.0 x 2.4 north of bed',
      'door d2 between bed and study, centred, 0.8 wide',
      'roof gable pitch 40 eaves 1.2 ridge runs east-west overhang 0.4',
      'rooflight r1 over bed, 1.2 x 0.8',
      'rooflight r2 at 2,3.9, 0.8 x 0.8',
      'brise-soleil shade west depth 0.6 height 1.8 width 2 blades 3',
    ],
  },
  {
    topic: 'columns',
    says: 'column <id> [square|round] <width> [x <depth>] at x,y [turn <degrees>] [height <m>] [through <floor>] [on <floor>] ["<label>"] is one of the plan\'s columns, never a wall or a room: a round column\'s width is its diameter, a square one is as deep as wide unless x <depth> says, through stands it on every floor up to that one, height is its own (left out, its storey\'s). It stands on the floor whose line it is under unless on says. columns <group> [square|round] <width> at x,y, count <n> [x <m>], every <spacing> [x <spacing>] sets out a grid of them from the first one\'s middle, east then north, named <group>-1, <group>-2 and on. raw column {...} takes Grid\'s own JSON for one. A column takes its floor off the area of the room it stands in. A column with no floor line above it stands on the floor at level 0. Never write a column as a wall stub or a room, nor compute their places in a script: use the grid and ring lines (structural grids). projection <id> ["<label>"] in <room> <side>, centred | <m> from <end>, <w> wide, <d> deep [through <floor>] stands a chimney breast, a boxed riser or a pier against the room\'s face as such a column: never cut the wall round it into pieces.',
    example: [
      'walls outside 0.3 inside 0.1 height 4',
      'room hall "Warehouse" storage 24 x 16 at 0,0',
      'door d1 in hall south, centred, 3 wide, roller',
      'columns c round 0.5 at 6,5.3, count 3 x 2, every 6 x 5.4',
      'column k1 0.4 x 0.6 at 3,8 "Crane post"',
    ],
  },
  {
    topic: 'structural grids',
    says: 'grid <id> ["<name>"] [at x,y] [turn <degrees>] x <spacing> ... [names ...] y <spacing> ... [names ...] [floors <floor> ...] is one of the plan\'s structural grids, drawn with its names in circles and its spacing dimensioned, in no measure or check: x lines numbered 1, 2, 3 run north from at, each the spacing east of the one before, y lines lettered A, B, C; 4@7.5 is four spacings of 7.5. grid <id> polar [at x,y] rings <radius> ... rays <degrees> ... is a radial grid round at: rings lettered, rays numbered counter-clockwise from east, either list one by one, as steps (3 2@2.5) or as 0 to 315 every 45. columns <group> <width> on grid <grid> stands a column at every crossing, named <group>-<x>-<y>; column [<id>] <width> at grid [<grid>] 7/B one at a crossing (c-7-B with no id; on a radial grid ray/ring); columns [<group>] ring <n> radius <r> [at x,y] [start <degrees>] <width> sets out n evenly round a circle, round the one radial grid when at is left out. A square column is turned as its grid line, in a ring to face the centre. module <length> sets a planning module: then 5mod is five of it, in any length or point. raw grid {...} takes Grid\'s own JSON for one.',
    example: [
      'module 1.5',
      'walls outside 0.3 inside 0.1 height 6',
      'room nave "Nave" worship 20mod x 14mod at 0,0',
      'door d1 in nave south, centred, 2.4 wide, opens in',
      'grid G at 3,3 x 4@6 y 2@7.5',
      'columns c 0.6 on grid G',
      'grid P polar at 15,10.5 rings 4.5 rays 0 to 315 every 45',
      'columns pier ring 8 radius 4.5 round 0.4',
    ],
  },
  {
    topic: 'planning module',
    says: 'module <width> x <depth> [at x,y] [turn <degrees> [clockwise]] [centre|outside] declares the planning module\'s grid (a module of one length, module 3.6 at 0,0, is square): a room sized <a> x <b> modules and placed at module <i>,<j> (a crossing, counted from at) measures to the walls\' centre lines, or with outside to the outer envelope, and Grid works out its inside from the walls. In a unit, at module counts from the unit\'s 0,0, and place <unit> as <label> at module <i>,<j> puts the unit on the grid, turned with it. The write answers each room\'s modules and each floor\'s modules used and empty, says a side off the grid (rooms/off-module) and draws the grid as grid module.',
    example: [
      'walls outside 0.3 inside 0.15 height 3',
      'module 3.6 x 12',
      'room c1 "Class 1" classroom 2 x 1 modules at module 0,0',
      'room c2 "Class 2" classroom 2 x 1 modules at module 2,0',
      'room hall "Hall" assembly 4 x 1 modules at module 0,1',
    ],
  },
  {
    topic: 'repeats',
    says: 'unit <name> [setting=default ...] ... end writes rooms and openings once, $setting in its lines; unit <name> flat "<type>" ["Flat {n}"] makes each placement a flat, and the walls between two flats separating walls, as thick as separating <t> on the walls line gives (walls outside 365mm separating 240mm inside 115mm). flat <id> ["<name>"] rooms <room> ... groups rooms written one by one into a flat; on a plan already written, grid_group_flat does. place <unit> as <label> <where> [mirror east-west|north-south] [gap <t>] [setting=value ...] places it once; repeat <unit> <n> <east|west|north|south> as <first label> <where> [mirror ...] [first setting=value ...] [last setting=value ...] places it n times in a row. {n} in a name is the label; a label ending in digits counts up (301, 302). <setting>=* fill <length> makes the row that long. One house type in several layouts is one flat type with variants: variant <name> lines in the unit, the lines before the first every variant\'s, and place <unit>.<variant> as <label> places one; the flat schedule counts the type with its variants. Write a row of units this way, and a row of single rooms as one rooms line (Rows of rooms); never line by line or by a script.',
    example: [
      'unit cell w=3.0',
      '  room room "Room {n}" bedroom $w x 4.0',
      '  door door in room north, 0.3 from east, 0.9 wide, opens in',
      '  window win in room south, centred, 1.2 wide',
      'end',
      'repeat cell 4 east as 101 at 0,0',
      'room corridor "Corridor" corridor * x 1.5 north of 101 until 104',
      'repeat cell 4 east as 105 north of corridor mirror north-south',
    ],
  },
  {
    // WRT-96: a row of single rooms by count, without a unit.
    topic: 'rows of rooms',
    says: 'rooms <id> <n> "<name>" <use|-> <width> x <depth> <where> [runs <north|east|south|west>] [fill <length> | fill <room>] [open to <room>] [door to <room> <w> wide ...] writes n rooms side by side, <id>-1 to <id>-<n>, {n} in the name their number (a name without it takes the number after it): the first where <where> says, each next one beside the one before, the way runs says (left out: east for a row placed north or south of a room or at x,y, north for one placed east or west of a room; a row running west or south starts at that room\'s far end). * for the size along the row with fill <length> works each room\'s width out so the rooms and the walls between them are that long; fill <room> makes the row as long as that room. open to <room> opens each room to it with no wall; door to <room> and a door line\'s words give each room its door, <id>-<k>-door, centred unless placed, the row\'s id in them naming each room (opens into <id>). Every other word of a room line holds for each room, and the row\'s id names the whole row (north of <id>). grid_respace_row gives a row a new count and answers with the width each room gets and what it breaks. Write cubicles, bedrooms along a hall or classrooms this way, never one line a room.',
    example: [
      'walls outside 0.3 inside 0.1 height 2.7',
      'room corridor "Corridor" corridor 40 x 2 at 0,0',
      'rooms cub 14 "Cubicle {n}" - * x 3 north of corridor fill corridor door to corridor 1.2 wide',
      'rooms bed 10 "Bedroom {n}" bedroom 3.4 x 3.6 south of corridor runs west door to corridor 0.9 wide, 0.2 from east, opens into bed',
    ],
  },
  {
    // WRT-94: a unit that holds several floors and its stair.
    topic: 'homes on several floors',
    says: 'unit <name> [flat "<type>" ["House {n}"]] floors <n> holds a home on n storeys: its lines up to storey 2 are its lowest storey, and storey <k> starts the next, each written in the unit\'s own frame (at 0,0 on storey 2 stands over at 0,0 below). through <k>|top on a room of it stands the room on its storeys up to that one, in the same place: the house\'s stair, which the storeys above name as their own room. Place or repeat it on the lowest floor: each next storey stands on the next floor written, moved as the storey below, so a row keeps one pitch and the same party walls on every storey, and a flat type\'s home holds the rooms of all its storeys. Write a townhouse or a maisonette this way, never as one unit per floor.',
    example: [
      'walls outside 0.3 inside 0.1 height 2.7',
      'unit th flat "Townhouse" "House {n}" floors 2',
      '  room living "Living {n}" living 4.5 x 5 at 0,0',
      '  room stair "Stair {n}" stair 1 x 4 north of living align west through top',
      '  room kitchen "Kitchen {n}" kitchen 3.4 x 4 east of stair',
      '  door d-in in living south, centred, 0.9 wide',
      '  opening o-st between living and stair, centred, 0.9 wide',
      'storey 2',
      '  room bed1 "Bedroom {n}" bedroom 4.5 x 5 at 0,0',
      '  room landing "Landing {n}" corridor 1.2 x 4 east of stair',
      '  room bed2 "Bedroom {n}b" bedroom 2.1 x 4 east of landing',
      '  opening o-up between stair and landing, centred, 0.9 wide',
      '  door d-bed1 between landing and bed1, centred, 0.8 wide',
      '  door d-bed2 between landing and bed2, centred, 0.8 wide',
      'end',
      'floor ground "Ground floor" level 0 elevation 0',
      'repeat th 3 east as 1 at 0,0',
      'floor first "First floor" level 1 elevation 2.95',
    ],
  },
  {
    // WRT-95: units inside units, and a group of them placed mirrored.
    topic: 'units inside units',
    says: 'A unit may hold place and repeat lines of other units, placed in its own frame among its rooms, to any depth: write the bedroom once, the household that repeats it once, and place the household as often as the building has one, mirrored where it faces the other way. An inner placement\'s labels and ids take the outer label after them: r-A1-2 is room r of bed A1 in household 2. In the unit, name an inner placement by the label written (east of A4) and its rooms as placed alone (r-A4); the inner unit names a room of the unit around it by its id there (door e between r and hall). A unit placed mirrored mirrors the units in it. Not inside a unit: the unit itself, a unit with floors, a flat type in a flat type, turn, along arc. Never print repeated groups of rooms from a script.',
    example: [
      'walls outside 0.3 inside 0.1 height 2.7',
      'unit bed',
      '  room r "Bedroom {n}" bedroom 3 x 4 at 0,0',
      '  room s "En-suite {n}" bathroom 1.8 x 2 east of r',
      '  door e between r and hall, 0.4 from west, 0.9 wide',
      '  door d between r and s, 0.3 from south, 0.8 wide',
      '  window w in r north, centred, 1.2 wide',
      'end',
      'unit household flat "Household" "Household {n}"',
      '  room hall "Hall {n}" corridor 19.9 x 2 at 0,0',
      '  repeat bed 4 east as A north of hall align west',
      '  repeat bed 3 east as B south of hall align west mirror north-south',
      '  room day "Day room {n}" living 4.9 x 5 south of hall align east',
      '  door dd between hall and day, centred, 1.2 wide',
      '  door in in hall west, centred, 1.2 wide',
      'end',
      'place household as 1 at 0,0',
      'place household as 2 east of 1 gap 0.3 mirror east-west',
    ],
  },
  {
    topic: 'turned wings',
    says: 'A wing not square to the drawing is a unit written square and turned: place <unit> as <label> <where> turn <deg> [clockwise] [about x,y] turns it once placed (degrees counter-clockwise; about left out, the point at names, else the south-west corner of its rooms), and turn on a repeat turns the row as one. repeat <unit> <n> along arc radius <r> as <first label> [about x,y] [from <deg>] [every <deg> [clockwise]] [gap <t>] puts n units round a circle (about left out, 0,0), each one\'s south side on it facing the centre, the first at from (east 0, counter-clockwise; 90 unless written), the next every degrees on (left out, as far as the units\' widths and the gap, twice the outside wall unless written, take). The unit\'s own lines name its sides as it is written; other lines name them by the way they face now (se, nw ...). Never work out turned corners in a script.',
    example: [
      'walls outside 0.35 inside 0.2 height 3',
      'unit wing',
      '  room c1 "Class 1" office 7.5 x 8 at 0,0',
      '  room c2 "Class 2" office 7.5 x 8 east of c1',
      '  room k "Corridor" corridor * x 2.4 north of c1 until c2',
      '  door d1 between c1 and k, centred, 0.9 wide',
      '  window w1 in c1 south, centred, 2 wide',
      'end',
      'place wing as a at 0,0 turn 30',
      'unit hut',
      '  room r "Hut {n}" bedroom 3 x 4 at 0,0',
      '  door d in r south, centred, 0.9 wide',
      'end',
      'repeat hut 5 along arc radius 20 as h1 about 0,40 from 300',
    ],
  },
  {
    topic: 'units along a path',
    says: 'repeat <unit> <n> along line x,y x,y as <first label>, or along curve x,y x,y x,y ... (a smooth curve through every point), places n units along the path, each one\'s south side on it and turned with it, on its left as it runs (written west to east, north of it): the first one\'s middle from <m> along it (half its width unless written), each next every <m> on (left out, as far as half of each one\'s width and the gap take; gap, else on a line the inside wall, so the units share a wall, and round a curve twice the outside wall). cut to x,y x,y x,y ... cuts every room to an outline (a hull, a plot line) so its outside wall\'s face stands on it: each placement keeps its rooms, doors, windows and flat, and a door or window on a side cut away goes to the side the cut made that faces its way. The write lists each placement\'s rooms, inside area and whether it was cut. Never work out cut or turned corners by hand.',
    example: [
      'walls outside 0.3 inside 0.1 height 2.6',
      'unit cabin flat "Cabin" "Cabin {n}"',
      '  room bath "Bath {n}" bathroom 1.4 x 1.6 at 0,0',
      '  room lobby "Lobby {n}" corridor 1.5 x 1.6 east of bath',
      '  room sleep "Cabin {n}" bedroom 3 x 3.5 north of bath align west',
      '  door d-in in lobby south, centred, 0.8 wide',
      '  door d-bath between lobby and bath, centred, 0.7 wide',
      '  door d-sleep between lobby and sleep, centred, 0.8 wide',
      '  window w in sleep north, centred, 1.2 wide',
      'end',
      'repeat cabin 6 along line 0,0 20,0 as 1 cut to -1,-2 20,-2 20,4.5 -1,7',
    ],
  },
  {
    topic: 'turned floors',
    says: 'copy <floor> [with openings] [turn <deg> [clockwise]] [about x,y] [move dx,dy] [scale <s>] copies a floor turned (degrees counter-clockwise, or clockwise with the word), about a point (left out, the middle of its rooms), scaled about it (rooms smaller or larger, walls as thick) and then moved; on its own line or at the end of a floor line. repeat floors <n> from <floor> [as <first id>] [with openings] [turn <deg>] [about x,y] [move dx,dy] [scale <s>] [rise <m>] writes n floors after it, each a copy turned, moved and scaled once more than the one below and rise metres higher: a twisting, stepping or tapering tower in one line, never corner points worked out by hand. The ids count up from the floor\'s digits (f00: f01, f02 ...) or from as. A room written with through stays where it is on every floor. Doors and windows keep their sizes and the sides of their rooms.',
    example: [
      'walls outside 0.3 inside 0.1 height 2.8',
      'floor f00 "Typical floor" level 0 elevation 0 slab 0.2',
      'room east "East flat" living 3.95 x 8 at 0,0',
      'room west "West flat" living 3.95 x 8 east of east',
      'door d1 between east and west, centred, 0.9 wide',
      'window w1 in east south, centred, 1.8 wide',
      'repeat floors 3 from f00 with openings turn 90 rise 3',
      'floor top "Top floor" level 4 elevation 12 slab 0.2 copy f00 with openings turn 90 clockwise about 4,4',
    ],
  },
  {
    topic: 'stairs',
    says: 'stair <id> ["<name>"] from <floor|room> to <floor|room> in <room>, <width> wide, straight|L|U, runs <north|south|east|west> [then <side>] [along <side>] [risers <n>] lays the plan\'s own stair in the room, after the rooms: the drawing\'s treads and break line, the sections, the 3D model, the IFC export and the way-out check read it. A room after from or to stands for its floor, and with no in the stair goes in that room. runs is the way the walking line goes from the from floor; each end keeps a landing as deep as the stair is wide inside the room. L turns on a square landing in the far corner (then: the way it turns, clockwise when left out); U goes up one side and down the other, a short flight across the well, in a room wider than twice the stair; along puts a straight one against that side. ..., <width> wide, run x,y x,y ... gives the walking line itself. Never draw treads as walls. grid_add_stair and grid_change_stair write the same. room <id> "<name>" <use> under <stair> [<length>] puts a room (a cupboard) under the high end of a straight stair laid in its room, as wide as the flight, back to the flight\'s middle unless a length is written, its walls sloping under the flight; the stair room is cut round it on that floor only.',
    example: [
      'floor ground "Ground floor"',
      'room hall "Hall" corridor 2.4 x 5 at 0,0',
      'door front in hall south, centred, 0.9 wide, opens in',
      'floor first "First floor" level 1',
      'room landing "Landing" corridor 2.4 x 5 at 0,0',
      'stair st "Main stair" from ground to first in hall, 1 wide, U, runs north',
    ],
  },
  {
    topic: 'items',
    says: 'item <id> ["<label>"] <name> [<w> x <d>] [<h> high] [above <m>] [clear <m>] in <room> against <north|east|south|west> [, at <end> | , <m> from <end> | , full width [<d> deep]] [gap <m>] stands a fixture or a piece of furniture with its back on that side\'s inside face, its turn worked out so it faces into the room: centred on the side, in a corner (at west), that far from one end, or as long as the side (a built-in wardrobe). <name> is a library entry (bath, wc, basin, shower-900, kitchen-run-2400, double-bed, wardrobe, sofa-3, desk; grid_measure what=library lists them) or a kind (toilet, basin, shower, bath, kitchen-run, bed, table, chair, sofa, storage, armchair, stool, desk, rug, plant; the equipment rack, generator, pump, tank, seat, pew, altar, fume-cupboard, lab-bench, safety-shower, kennel, exam-table, clinical-sink, pendant, and equipment for any other thing, given its size, height and label; the bathroom\'s bidet, urinal, vanity, double-basin, towel-radiator, shower-screen; the kitchen\'s sink, hob, oven, fridge, tall-unit, wall-unit, range, fryer, prep-table, dishwasher, hood), or a plain word for a kind (WC, loo, tub, washbasin, fridge-freezer). above <m> hangs it with its underside that far above the floor (a wall unit above 1.45); its height is then its own. clear back|left|right <m> keeps clear floor on that side too. item <id> <name> ... at x,y [turn <degrees>] [on <floor>] places one by its middle. raw item {...} takes Grid\'s own JSON for one. item <id> <name> ... in <room> corner north-east [against <side>] [gap <m>] puts it in that corner of the room (north-east, north-west, south-east or south-west, the two sides in either order): its back against the first side named, or the one against names, and its side against the other, both on the walls\' inside faces. gap <m> leaves that distance between the wall\'s inside face and the item (0 when it is not said), at its side too in a corner; the item\'s back always lies on the inside face, never on the wall\'s middle line, so a WC on a 0.30 m wall stands 0.15 m clear of its centre line. An item that keeps clear floor in front of it (a WC keeps 0.6 m) is checked where it is put: when a wall, another item before it in the text or a door\'s swing cuts that floor short, the item is placed all the same and the compiler warns, in metres, how much is clear, how short it is and how much room it needs (a 0.70 m deep WC with 0.60 m clear needs 1.30 m from its back wall). An item against a wall moves with it. grid_add_item, grid_move_item and grid_remove_item write the same (grid_add_item also takes corner and gap), and the library\'s placeItem(plan, { item, room, against, corner, gap }).',
    example: [
      'room bath "Bathroom" bathroom 2.4 x 2 at 0,0',
      'room bed "Bedroom" bedroom 3.5 x 4 east of bath',
      'door d1 between bath and bed, centred, 0.8 wide',
      'item tub "Bath 1700" bath 1.7 x 0.7 in bath against north, at west',
      'item wc1 wc in bath against east, 0.1 from south',
      'item robe "Built-in wardrobe" wardrobe in bed against east, full width',
      'item bed1 double-bed in bed against north, at west',
    ],
  },
  {
    topic: 'rows',
    says: 'row <id> <the words of an item line> repeat <n> [every <m>] [, <k> rows [every <m>] [behind]] lays the item out n times side by side along their backs, every metres from middle to middle (their width, so they touch, when left out), and k rows of them, each in front of the last (behind it with behind, for a row at a point), every metres apart (their depth and the clear floor in front when left out). Against a side, the first row is centred on it or set at or from one end. The items are <id>-<n>, or <id>-<row>-<n> in several rows, each a plain item, counted and checked: racks in a data hall, seats in a cinema, pews, kennels. grid_add_item with repeat and rows writes the same.',
    example: [
      'room hall "Data hall" plant 12 x 8 at 0,0',
      'door d1 in hall south, centred, 1.2 wide',
      'row r rack in hall against north, at west, repeat 15, 3 rows every 2.4',
      'row ups "UPS" equipment 1.2 x 0.8 1.9 high at 9.5,0.5 repeat 2 every 1.5',
    ],
  },
  {
    topic: 'parking',
    says: 'After the rooms, the plan\'s own parking bays and ramps, which the drawing, the bay counts, the takeoff and the slope check read; never draw a bay or a ramp as a room. bays <group> in <room> fill, <width> x <length> [aisle <m>] [rows east-west|north-south] [from <side>] [count <n>] [numbered <first>] fills the room with rows of bays and the aisles between them (a row, an aisle, two rows back to back, an aisle; aisles 6 m, Grid\'s own, when left out); bays <group> in <room> along <side>, <width> x <length> [count <n>] [offset <m>] [inset <m>] [from <end>] is one row against that side; bays <group> at x,y, <w> x <l>, count <n>, runs <side> [pitch <m>] [turn <deg>] a row by its first bay\'s middle; bay <id> at x,y, <w> x <l> [turn <deg>] [number <n>] [on <floor>] one bay. car, small, accessible or motorcycle in place of the size is Grid\'s own starting size, not a code\'s. A row\'s bays are <group>-1, <group>-2 and on; numbered B1-01 numbers them on. ramp <id> ["<name>"] from <floor|room> to <floor|room> [in <room>], <width> wide, straight, runs <side> [along <side>] lays a ramp face to face of its room; ..., helix [at x,y] [radius <m>] [turns <n>] [starts <side>] [clockwise] turns it round a circle (curved centre x,y radius <inner> to <outer> sweep <deg> by its edges), drawn as arcs; ..., run x,y x,y ... gives its middle line; slope <%> is the slope the design means. The answer gives each ramp\'s rise, length and slope. raw bay {...} and raw ramp {...} take Grid\'s own JSON. grid_place_bays and grid_add_ramp write the same.',
    example: [
      'floor b1 "Basement" level -1 height 3',
      'room deck "Deck" parking 30 x 20 at 0,0',
      'room spiral "Ramp" parking 12 x 12 east of deck',
      'opening o-b1 between deck and spiral, 5.35 from south, 5.6 wide',
      'floor g "Ground" level 0 height 3',
      'room deck "Deck" parking 30 x 20 at 0,0',
      'room spiral "Ramp" parking 12 x 12 east of deck',
      'opening o-g between deck and spiral, centred, 6 wide',
      'door way-in in deck south, centred, 1 wide, opens out',
      'bays b1 in deck fill, 2.5 x 5, aisle 6, numbered B1-01, on b1',
      'ramp h "Helix" from b1 to g in spiral, 3.5 wide, helix, turns 2',
    ],
  },
  {
    topic: 'stands',
    says: 'room <id> "<name>" <use|-> <w> x <d> in <room> at x,y [number "<n>"] [type "<t>"] stands a room free in a hall, away from its walls: a zone of the hall with dividing lines of its own, never a room cut out of it. stands|booths <w>x<d> row <letter> <n> <east|west|north|south> at x,y [gap <g>] [rows <k>] [aisle <a>] [in <room>] lays out numbered stands (A1, A2; ids stand-a1), each a zone of its hall, from x,y, the first one\'s south-west corner; each next row is lettered on, the aisle north (or east) of the one before. The write counts the stands per floor and gives each hall\'s circulation, its floor less its zones; a zone in an aisle is said (rooms/aisle-blocked). No later line names a zone.',
    example: [
      'walls outside 0.3 inside 0.15 height 4',
      'room hall "Exhibition hall" - 30 x 20 at 0,0',
      'door d1 in hall south, centred, 2 wide, opens in',
      'stands 3x3 row A 6 east at 4,3 aisle 3 rows 2',
      'room info "Information" - 4 x 2 in hall at 22,15',
    ],
  },
  {
    topic: 'site',
    says: 'plot <width> x <depth> [at x,y] (its south-west corner; centred on the building when left out) or site boundary x,y x,y x,y ... writes the plot; street <north|south|east|west|edge n> ["<name>"] names the edges on a street, by the side of the drawing they face, and the street\'s name in quotes, written along the edge on the site plan (VEW-88); setback <all|street|side|edge n> <m> [assumed] the person\'s own set-backs; north <degrees> (counter-clockwise from up the drawing, or <degrees> clockwise) or north <up|left|up-right|...> where the arrow points. site origin x,y, site location <latitude>,<longitude>, site elevation <m> and site country <name> say where it is; site address "<address>" and site name "<name>" keep the site\'s address and its own name as written, never looked up (CNT-50). ground <m> (or ground <m> below|above) is the ground outside, in metres from the ground floor\'s floor level, the level the sections, the 3D ground and the below-ground check read: ground -0.15 for a floor 15 cm above the ground. plinth <m> says the same from the other side: the ground floor stands that far above the ground outside, a plinth or a raised floor (plinth 0.6 is ground -0.6). On a slope (CNT-49), ground north 0 south -4.6 gives the ground at the building\'s sides, ground slope 30% toward south (or slope 30% toward south) a fall through the ground level at the middle of the building, and ground edge 1 0 to -3 the ground along an edge of the plot, a falling street; every check and picture reads the ground at each wall. site <kind> [<id>] <at x,y | points> [width <m>] [canopy <m>] [height <m>] [bays <n>] ["<label>"] is one of the site\'s things (a tree\'s canopy is its crown\'s width across, the diameter), never a room behind thin walls, its kind one grid_change_site lists: a tree, paving, a pool, a fence, a gate, a path with its width, parking with its bays, lawn, planting, a deck, a road or street with its width, a hedge, a kerb, a light, or other with its label; the garden\'s words garden, patio, drive, bed, car-park, jetty and lamp are read as kinds, and fence, hedge, garden and lawn lines need no site in front. grid_measure what=site measures them for the external works. grid_set_site and grid_change_site write the same.',
    example: [
      'room house "House" living 8.0 x 9.0 at 0,0',
      'door front in house south, centred, 0.9 wide, opens in',
      'plot 15 x 30 at -3.5,-10',
      'street south',
      'setback street 5',
      'setback all 2',
      'north 30 clockwise',
      'ground -0.15',
      'site tree oak at 9,15 canopy 5 "Old oak"',
      'site pool pool 0,12 3,12 3,18 0,18',
    ],
  },
  {
    topic: 'writing on the drawing',
    says: 'note "<text>" or tag "<text>" (short words in a box: you are here, FE), then at x,y or in <room> (under its name, on its floor); symbol north|entrance at x,y | in <room> [turn <degrees>] ["<label>"]; key [at x,y] (under the drawing with no at); route [<category>] x,y x,y ... draws a line with an arrowhead at its last point, the way out; sketch line|shape|rect <category> x,y ..., sketch arc <category> at x,y radius <m> start <degrees> end <degrees> and sketch text <category> at x,y "<text>" draw the sketch layer, its category the author\'s word for it (garden, street, fence). Each may end on <floor> and id <id>: with no on, a line under a floor line is on that floor; with no id, Grid gives tag-1, route-1, sketch-1. Drawn and exported only, never measured or checked; raw note|sketch {...} takes Grid\'s own JSON. Never draw your own map to add them. grid_annotate writes the same.',
    example: [
      'room office "Office" office 5.0 x 4.0 at 0,0',
      'room hall "Hall" corridor 2.0 x 4.0 east of office',
      'door d1 between office and hall, centred, 0.9 wide, opens into hall',
      'door exit in hall south, centred, 1.0 wide, opens out',
      'tag "You are here" at 2.5,2',
      'tag "FE" in hall',
      'symbol entrance at 6.1,-0.6 "Way out"',
      'route exit 2.5,2 6.1,2 6.1,-1',
      'sketch shape garden -1,-1.5 9,-1.5 9,-4 -1,-4',
    ],
  },
  {
    topic: 'phases',
    says: 'phase existing|demolished|new on a room, door, window, opening, place or repeat line says what the work does with it; alone on a line it holds for the room and opening lines after it (phase existing at the top makes a survey). Grid writes the text as the building before the work (existing and demolished) and after it (existing and new): a wall in both is existing, one only before is demolished, one only after is new, and a door into a demolished room goes with it. A room the work changes the walls of is new, and its old self <id>-before demolished. phase <word> on a wall line marks that wall whatever its rooms say. Place a new room beside rooms that stand after the work, or at x,y. grid_describe as=rooms writes these words back.',
    example: [
      'walls outside 0.3 inside 0.1 height 2.6',
      'phase existing',
      'room front "Front room" living 4.0 x 4.0 at 0,0',
      'room back "Back room" bedroom 4.0 x 4.0 east of front phase demolished',
      'room bath "Bathroom" bathroom 4.0 x 1.8 east of front phase new',
      'room study "Study" office 4.0 x 2.1 north of bath phase new',
      'door d1 between front and back, centred, 0.9 wide',
      'door d2 between front and study, centred, 0.9 wide, phase new',
      'door d3 between study and bath, centred, 0.8 wide',
      'door entry in front south, centred, 0.9 wide',
    ],
  },
  {
    topic: 'fit-out',
    says: 'base <base plan> names the plan this one is fitted out in, as the project knows it (base shell.json; in quotes when the name holds a space): the shell, whose walls, doors and windows are read in as existing, drawn, measured and checked with the fit-out, and never written into it. Write the rooms by their inside faces as always: a wall Grid works out whose room faces lie on a base wall\'s faces is the base\'s, and the room names it by the base\'s id. Put a room\'s face on the base wall\'s face (a 0.3 m wall on x = 0 has its faces at -0.15 and 0.15) to rest it there; a face a little off one is said, with how far. A door or window in a base wall is refused, as the shell is read-only: its doors and windows are the base\'s. grid_start_fit_out starts a fit-out with the base\'s rooms as its own.',
    example: [
      'base shell.json',
      'walls outside 0.2 inside 0.1',
      'room front "Reception" office 5.8 x 7.7 at 0.15,0.15',
      'room back "Treatment" office 5.8 x 7.7 east of front',
      'door d1 between front and back, centred, 0.9 wide, opens into back',
    ],
  },
  {
    topic: 'survey',
    says: 'taped <room> <side> <length> keeps a length taped on site along a room\'s side, its whole inside face corner to corner; taped <room> <corner> to <corner> <length> one between two corners, a diagonal or any corner to any corner. A side is north, south, east or west (ne and the like for an angled side), <side>.<k> when more than one of the room\'s sides faces that way, counted from the west, then the south; a corner is ne, nw, se or sw, or the two sides that meet there with a slash (north.2/east). within <m> is how far the drawing may be from it and agree, id <id> its own name. A taped length is a check, never geometry: nothing is drawn or placed from it, and every write, every change and grid_check give each one taped against drawn. raw taped {...} takes Grid\'s own JSON for one, its walls by id. face [<room>] on a wall line places that wall by its face toward the room (on wall <room> <side> the room\'s own; on wall between, the room named first unless one is named): that face stays where the tape put it, so a thickness written or changed later grows away from the room. grid_record_taped records taped lengths in a plan already written; grid_describe as=rooms writes both back. overall <room> <room> ... <east-west|north-south> <length> [inside|outside] [within <m>] checks a row of rooms, written in the order they stand, and the walls between them against the overall taped across it, to the end rooms\' inside faces or with outside to the outside faces of the walls beyond them: a row that does not add up is refused with its chain written out, and nothing is kept from the line. Where a size or place came from goes at the end of a room, door or window line: given, measured, scanned or assumed, then the values it is about when it is not the whole part (a door\'s width or offset, a room\'s height), then within <m>, how sure it is; mark <room|door|window|opening|wall|floor|item> <id> <source> [<value> ...] [within <m>] marks any part by id. What is assumed is drawn dashed and listed by grid_check to confirm; grid_mark_source marks a plan already written. accessible at the end of a room line, accessible <room> [<room> ...] and route accessible [from <room>] to <room> (from the entrance when no room is named) mark what needs to be accessible, so grid_measure what=access measures those rooms and the ways to them; it is a mark of what is needed, never a finding. grid_mark_accessible marks a plan already written. taped <room> height <length> keeps the room\'s height, floor to ceiling; taped <room> angle <corner> <degrees> its inside angle at that corner; taped <room> <side> outside <length> the wall\'s outside face along that side, past every room on it; taped overall <room> <side> [outside] to <room> <side> [outside] <length> the distance across two faces, of one room or two, toward their rooms or the walls\' outside faces. A length written with its unit (4215mm, 13ft9in) keeps it, and is written back in it. survey <room> "<name>" <use|-> at x,y [heading <deg>] [clockwise] [square] [within <m>], then sides <l> <l> ... round the room from corner A (at x,y, side A-B along the heading), <corner>-<corner> <l> for a diagonal, angle <corner> <deg>, then end: Grid places the corners by a least-squares fit of every reading, says how far each is from the fit and where they fail to close, and keeps them as the room\'s taped lengths. A room of n corners needs 2n-3 readings; square takes the corners with no angle as square. Never solve a survey by hand.',
    example: [
      'walls outside 0.3 inside 0.1 height 2.7',
      'room kitchen "Kitchen" kitchen 4.2 x 3.6 at 0,0',
      'room hall "Hall" corridor 1.2 x 3.6 east of kitchen',
      'door d1 between kitchen and hall, centred, 0.9 wide',
      'door front in hall south, centred, 0.9 wide',
      'wall kitchen north face',
      'wall between kitchen and hall face kitchen',
      'taped kitchen north 4.2',
      'taped kitchen sw to ne 5.53 within 0.01 id d1',
      'taped hall east 3.6',
      'overall kitchen hall east-west 5.5',
      'mark door d1 measured width within 0.005',
      'route accessible to hall',
      'taped kitchen height 2.6',
      'taped kitchen angle sw 90',
      'taped overall kitchen west to hall east 5.5',
      'survey store "Store" storage at 12,0',
      '  sides 2.4 1.8 2.4 1.8',
      '  A-C 3',
      'end',
    ],
  },
  {
    topic: 'other lines',
    says: 'One statement a line, # starts a comment. A plain number is metres; a length may carry its unit in one word (360cm, 12ft6in), and feet and inches may be written as drawings write them (23\'-7 1/2", 23\'7-1/2"). Under display ... decimal comma, or the write\'s decimal, 3,20 x 2,80 is read with its comma; a point stays x,y with a decimal point. plan "<name>"; building <kind>; display <m|cm|mm|ft-in> [...]; walls outside <t> [separating <t>] inside <t> [kind] height <h> (before the rooms of its floor); walltype <t> <kind> [height <h>]; sizes inside|centre|outside; doors height <h>; windows sill <s> height <h>; wall between <room> and <room> [<side>] [<t>] [kind|virtual|railing] [height <h>] [id <id>]; wall <room> <side> [<t>] [kind|virtual|railing] [height <h>]; rename <room> <new id> "<name>" [use]; remove <id>; copy <floor> [with openings] [turn <deg>] [about x,y] [move dx,dy] [scale <s>]; repeat floors <n> from <floor> [...] [rise <m>].',
    example: [
      'plan "Corner shop"',
      'building shop',
      'walls outside 0.3 inside 0.1 height 3.0',
      'doors height 2.2',
      'wall between shop and store 0.2',
      'room shop "Shop" retail 6.0 x 5.0 at 0,0',
      'room store "Store" storage 2.0 x 5.0 east of shop',
      'door front in shop south, centred, 1.2 wide, opens in',
      'door d1 between shop and store, 0.5 from north, 0.9 wide, opens into store',
    ],
  },
]

/** The grammar as one argument description: every topic, its lines and its example. */
export function roomsGrammarText(): string {
  return ROOMS_GRAMMAR.map((t) => `${t.topic.toUpperCase()}: ${t.says} Example:\n${t.example.join('\n')}`).join('\n\n')
}

/** The grammar as markdown, for the resource and `docs/rooms-first.md`. */
export function roomsGrammarMarkdown(): string {
  const topics = ROOMS_GRAMMAR.flatMap((t) => [`### ${t.topic[0]!.toUpperCase()}${t.topic.slice(1)}`, '', t.says, '', '```rooms', ...t.example, '```', ''])
  return [
    '## The whole grammar',
    '',
    'Every line rooms text takes, by topic, each with one example Grid writes with no problem. The tool server serves this section as `grid://guide/rooms` and carries it in the `rooms` argument of `grid_write_rooms`; it is written once, and a test holds the two equal.',
    '',
    ...topics,
  ].join('\n')
}
