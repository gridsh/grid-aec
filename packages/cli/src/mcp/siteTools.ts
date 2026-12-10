/**
 * The site's tools (CNT-41): `grid_set_site` writes the plot, its streets and set-backs, north and
 * where the building is on the earth, and answers with the plot as `grid_measure what=site` gives
 * it; `grid_change_site` adds, moves, resizes and removes the site's things. Both go through
 * `writeChange`, as every change does, and change the ground only, never the building: they come
 * after the changes to the building and before the saved views.
 *
 * A point is text, `x,y`, as rooms text writes it (a tool's lists hold text): each length in
 * metres, or with its unit (`40ft,0`). The changes are `edit/site.ts`.
 */
import { FALL_TOWARD, LANE_DIRECTIONS, SITE_THING_KINDS, type FallToward, type LaneDirection, type SiteThingKind } from '@ongrid/floorplan/types/floorplan'
import { groundLineOfWords, NORTH_WAYS, setbackOfWords, streetsOfWords, type SetbackWords } from '@ongrid/floorplan/rooms'
import { siteThingsText } from '@ongrid/floorplan/geometry'
import { LengthRefused, readLength } from '@ongrid/floorplan/types/units'
import { changeSiteThing, setSite, SITE_ACTIONS, SITE_FIELDS, WATER_KIND, type SiteAction, type SiteField, type ThingRequest } from '../edit/site'
import { siteAnswer } from '../quantities/site'
import { EditRefused } from '../edit/refused'
import { displayFor } from '../quantities/units'
import { NAME_MAX } from '../command/planText'
import { DECIMAL_IN_ARG, listSchema, PLAN_ARG, readPlan, STRING, ToolRefusal, type GridTool } from './toolkit'
import { EDIT_OUTPUT, OUT_ARG, writeChange } from './writeTools'
import { NORTH_BEARING_ARG, northOfArgs } from './northArg'

type Pair = [number, number]

/** The most corners or points one call takes, and the longest point text. */
const POINTS_MAX = 2000
const POINT_MAX = 60
const LARGEST = 100_000

/** A point written `x,y`, each length in metres or with its unit; refused naming the argument. */
export function pointArg(name: string, text: string): Pair {
  const parts = text.split(',').map((p) => p.trim())
  const length = (part: string): number => {
    if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(part)) return Number(part)
    try {
      return readLength(part)
    } catch (error) {
      if (error instanceof LengthRefused) throw new ToolRefusal(`${name} takes points written x,y, each a length in metres or with its unit (3.5,0 or 40ft,12ft), with a decimal point.`)
      throw error
    }
  }
  if (parts.length !== 2 || parts.some((p) => p === '')) throw new ToolRefusal(`${name} takes points written x,y, each a length in metres or with its unit (3.5,0 or 40ft,12ft), with a decimal point.`)
  const point: Pair = [length(parts[0]!), length(parts[1]!)]
  if (!point.every((v) => Number.isFinite(v) && Math.abs(v) <= LARGEST)) throw new ToolRefusal(`${name} takes points within ${LARGEST} m of the drawing's origin.`)
  return point
}

/** A level, in metres or with its unit; `refused` when it is none. */
function levelArg(text: string, refused: ToolRefusal): number {
  let level: number
  try {
    level = /^[-+]?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : readLength(text)
  } catch (error) {
    if (error instanceof LengthRefused) throw refused
    throw error
  }
  if (!(Number.isFinite(level) && Math.abs(level) <= LARGEST)) throw refused
  return level
}

/** VEW-86: a spot level written `x,y level`, the level in metres or with its unit; refused naming the argument. */
function spotArg(text: string): { at: Pair; level: number } {
  const parts = text.trim().split(/\s+/)
  const refused = new ToolRefusal('spot_levels takes each level written "x,y level": the point in plan metres and the ground\'s level there (0,12 -1.5).')
  if (parts.length !== 2) throw refused
  const at = pointArg('spot_levels', parts[0]!)
  return { at, level: levelArg(parts[1]!, refused) }
}

/** LVL-30: a breakline written `x,y level x,y level ...`: two or more points, each with the ground's level there. */
function breaklineArg(text: string): { points: [number, number, number][] } {
  const parts = text.trim().split(/\s+/)
  const refused = new ToolRefusal('breaklines takes each line written "x,y level x,y level ...": two or more points in plan metres, each with the ground\'s level there (0,0 -1 10,0 -1.5).')
  if (parts.length < 4 || parts.length % 2 !== 0) throw refused
  const points: [number, number, number][] = []
  for (let k = 0; k < parts.length; k += 2) {
    const at = pointArg('breaklines', parts[k]!)
    points.push([at[0], at[1], levelArg(parts[k + 1]!, refused)])
  }
  return { points }
}

/** LVL-30: a level pad written `level x,y x,y x,y ...`: its level, then its corners in order round it. */
function padArg(text: string): { points: Pair[]; level: number } {
  const parts = text.trim().split(/\s+/)
  const refused = new ToolRefusal('pads takes each pad written "level x,y x,y x,y ...": the level it is flat at, then three or more corners in order round it (-0.15 0,0 10,0 10,8 0,8).')
  if (parts.length < 4) throw refused
  return { level: levelArg(parts[0]!, refused), points: parts.slice(1).map((p) => pointArg('pads', p)) }
}

/** Rooms text's reading of site words, its refusals as the tool's. */
function siteWords<T>(read: () => T): T {
  try {
    return read()
  } catch (error) {
    if (error instanceof Error && /^rooms\//.test(String((error as { code?: unknown }).code))) throw new ToolRefusal(error.message.replace(/^line \d+: /, '').replace(/^./, (c) => c.toUpperCase()))
    throw error
  }
}

const words = (text: string): string[] => text.trim().toLowerCase().split(/\s+/).filter((w) => w !== '')

const POINT_ITEMS = { maxLength: POINT_MAX }
const number = (description: string, examples: number[], minimum: number, maximum: number, length = true): GridTool['args'][string] => ({ type: 'number', length, description, examples, minimum, maximum })

const SITE_OUTPUT = {
  ...EDIT_OUTPUT,
  properties: {
    ...(EDIT_OUTPUT['properties'] as Record<string, unknown>),
    // The plot after the change, as grid_measure what=site gives it.
    site: { type: 'object' },
  },
}

/** VEW-88: one street name, "<edge or side> <name>": the edge read as the streets are, the name kept as written. */
function streetNameArg(text: string): { where: number | { readonly side: string }; name: string } {
  const at = text.trimStart().replace(/^edge\s+/, '')
  const space = at.search(/\s/)
  const first = space < 0 ? at : at.slice(0, space)
  const name = space < 0 ? '' : at.slice(space).trim()
  const read = siteWords(() => streetsOfWords([first]))
  if (read.length !== 1) throw new ToolRefusal('street_names takes "<edge> <name>" for each street: an edge number or a side, then the name, as "2 Harbour Road".')
  return { where: read[0]!, name }
}

export const setSiteTool: GridTool = {
  name: 'grid_set_site',
  title: 'Set the plot, its streets and set-backs, and north',
  hint: 'change-plan',
  description:
    'Use this when the person gives the plot or where the building stands: "the plot is 12 by 25 m", "the street is to the south", "keep 5 m from the street and 2 m from the other sides", "a 40 m coastal set-back on the west", "north is to the top right", a north arrow on a sketch, or where the ground outside is: "the floor is 15 cm above the ground", "the basement is 3 m below ground", "the site falls 4.6 m from the north side to the south", "a 30% slope down to the south", "the street falls from 0 to -3 m along the front". '
    + 'It sets the plot\'s boundary (its corners, or plot_width by plot_depth from its south-west corner, centred on the building when plot_x and plot_y are left out, and said), the edges on a street, the set-backs the person asked for (their own figures, never a code\'s), north, where the building is on the earth, its address and own name (address, site_name: kept as written, never looked up), and the ground level (ground), each only when given; remove takes a field out. '
    + 'On a slope, give the ground at the building\'s sides (ground_north, ground_east, ground_south, ground_west), a fall (slope, in percent, toward a compass point; through ground, else 0, at the middle of the building) or the ground along edges of the plot (ground_edges, a street that falls along its edge): Grid takes the one even slope that fits them, says how far it is off any it cannot meet, and every check (below the ground, the way out), the footprint, the storeys, the height, the facades, the sections and the 3D ground read it at each wall. '
    + 'Where the ground is not one slope (a terrace stepping down a hill, a bank, a step at a retaining wall), give spot levels instead (spot_levels: one at each corner of the building, or a line of them; two lines a few centimetres apart are a step): the ground then passes through every level, and the sections and elevations draw its true profile. '
    + 'Give breaklines where the ground bends along a line (the top and the toe of a bank, a kerb, a lake bed\'s edge: each "x,y level x,y level ...") and pads where it is cut or filled flat (a house pad on a hillside, a terrace: each "level x,y x,y x,y ..."); with the spot levels they make one surface that bends along every breakline and lies flat on every pad, and the sections, the elevations, the 3D ground and the ground-floor rule all read it. Each replaces its list; [] for none. '
    + 'Sides are the sides of the drawing, north up it, as in rooms text: street "south" is every edge facing down the drawing. Edge 1 runs from the first corner to the second; a plot\'s edges are 1 south, 2 east, 3 north, 4 west. '
    + 'It answers with the plot\'s area (in acres too on a plan shown in feet and inches), the plot coverage and what it counts (roofed porches and carports in, open decks and terraces out), and each edge\'s distance to the building against its set-back, as grid_measure what=site does. '
    + 'Do not use for trees, paths, pools, fences or gates (grid_change_site), or to draw a path or a jetty as a room. Rooms text says the same in lines: plot 12 x 25, street south, setback all 2, north 135, ground -0.15. It replaces the plan file unless out is given. Lengths are metres, or text with their unit.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    boundary: { type: 'array', items: POINT_ITEMS, minItems: 3, maxItems: POINTS_MAX, description: 'The plot\'s corners in order round it, either way, each "x,y" in plan metres (or with a unit: "40ft,0").', examples: [['0,0', '15,0', '15,30', '0,30']] },
    plot_width: number('A rectangular plot\'s width, east-west on the drawing, in place of boundary.', [12, 15], 0.5, LARGEST),
    plot_depth: number('A rectangular plot\'s depth, north-south on the drawing, with plot_width.', [25, 30], 0.5, LARGEST),
    plot_x: number('With plot_width: x of the plot\'s south-west corner. Left out with plot_y, the plot is centred on the building.', [-3], -LARGEST, LARGEST),
    plot_y: number('With plot_width: y of the plot\'s south-west corner.', [-10], -LARGEST, LARGEST),
    streets: { type: 'array', items: { maxLength: 20 }, minItems: 0, maxItems: POINTS_MAX, description: 'The edges on a street: a side of the drawing ("south": every edge facing it) or an edge number ("2"). Replaces the streets; [] for none.', examples: [['south'], ['1', '2']] },
    // VEW-88: the names of the streets the edges are on.
    street_names: { type: 'array', items: { maxLength: 200 }, minItems: 0, maxItems: POINTS_MAX, description: 'The names of the streets, each "<edge> <name>": an edge number or a side of the drawing, then the street\'s name as the person gives it ("2 Harbour Road", "south Quay Street"). An edge named that is not on a street is put on one. The site plan writes each name along its edge. Replaces the names; [] for none.', examples: [['1 Harbour Road'], ['south Quay Street', 'east Mill Lane']] },
    setbacks: { type: 'array', items: { maxLength: 60 }, minItems: 0, maxItems: POINTS_MAX, description: 'The set-backs the person asked for, each "<from> <distance>" as rooms text writes them: "all 2", "street 5", "west 40", "edge 3 1.5"; "assumed" after it when it is not the person\'s figure yet. A side gives every edge facing it. Replaces the set-backs; [] for none.', examples: [['street 5', 'all 2'], ['west 40 assumed']] },
    north: number('Where north lies on the drawing, in degrees counter-clockwise from up the drawing (+y), as the plan file holds it: 0 up, 90 left, -90 right, 180 down. An arrow on a sketch turned 30° clockwise from up is -30.', [0, 135, -30], -360, 360, false),
    north_points: { type: 'string', enum: Object.keys(NORTH_WAYS), description: 'Where the north arrow points on the drawing, in place of north.', examples: ['up-right', 'left'] },
    // ARE-129: a true-north bearing, clockwise.
    north_bearing: NORTH_BEARING_ARG,
    origin: { type: 'string', maxLength: POINT_MAX, description: 'The point of the plan, "x,y", that latitude and longitude place on the earth, and that exports measure from.', examples: ['0,0'] },
    latitude: number('Where the origin is on the earth, degrees north positive, with longitude. With no origin, it is where (0, 0) is.', [31.2304], -90, 90, false),
    longitude: number('Degrees east positive, with latitude.', [121.4737], -180, 180, false),
    elevation: number('The origin\'s height above sea level, in metres.', [12], -500, 9000),
    ground: number('The ground outside, in metres from the ground floor\'s floor level, the level the sections, the 3D ground and the below-ground check read: -0.15 for a floor 15 cm above the ground, 0 for one at it. A basement is set by its floor\'s elevation below the ground floor, not here.', [-0.15, 0], -100, 100),
    ground_north: number('The ground at the building\'s north side (up the drawing), from the ground floor\'s floor level, on a slope.', [0], -100, 100),
    ground_east: number('The ground at the building\'s east side, on a slope.', [-1.2], -100, 100),
    ground_south: number('The ground at the building\'s south side, on a slope.', [-4.6], -100, 100),
    ground_west: number('The ground at the building\'s west side, on a slope.', [-1.2], -100, 100),
    slope: number('A fall of the ground, in percent (rise over run, times 100), with toward: 30 for 30%.', [30, 8], 0, 1000, false),
    toward: { type: 'string', enum: [...FALL_TOWARD], description: 'The compass point of the drawing the ground falls toward, with slope.', examples: ['south'] },
    ground_edges: { type: 'array', items: { maxLength: 60 }, minItems: 1, maxItems: POINTS_MAX, description: 'The ground along edges of the plot, each "<edge> <level> [to <level>]": its level at the edge\'s first corner and, when it falls along it, at its second. Replaces those edges\' levels.', examples: [['1 0 to -3'], ['2 -0.5']] },
    spot_levels: { type: 'array', items: { maxLength: 80 }, minItems: 1, maxItems: POINTS_MAX, description: 'The ground\'s level at points of the plan, each "x,y level" (from the ground floor\'s floor level): at each corner of the building, or a line of them down a street. A level at a point already stated replaces it; not with slope.', examples: [['0,0 -3', '10,0 -3', '10,12 0', '0,12 0']] },
    // LVL-30: breaklines and level pads.
    breaklines: { type: 'array', items: { maxLength: 4000 }, minItems: 0, maxItems: POINTS_MAX, description: 'Lines the ground bends along, each "x,y level x,y level ..." (two or more points, each with the ground\'s level there, from the ground floor\'s floor level): the top of a bank, its toe, a kerb. The ground runs straight along each between its points. Replaces the breaklines; [] for none. Lines may meet at a point but not cross; not with slope.', examples: [['-5,12 0 15,12 0', '-5,8 -3 15,8 -3']] },
    pads: { type: 'array', items: { maxLength: 4000 }, minItems: 0, maxItems: POINTS_MAX, description: 'Areas of the ground cut or filled flat, each "level x,y x,y x,y ...": the level, then three or more corners in order round it. The ground inside is at that level and runs from its edge to the levels round it. Replaces the pads; [] for none; not with slope.', examples: [['-0.15 -1,-1 9,-1 9,7 -1,7']] },
    country: { type: 'string', maxLength: NAME_MAX, description: 'Where it will be built, as a plain fact the plan keeps: a country\'s name or its two- or three-letter code. It guides the plan\'s units, its default words and its currency, and switches no check.', examples: ['ES', 'United States'] },
    // CNT-50: the site's address and its own name, kept as written and never looked up.
    address: { type: 'string', maxLength: NAME_MAX, description: 'The site\'s address, one line, as the person writes it; never looked up (latitude and longitude place it).', examples: ['12 Harbour Road, Bristol'] },
    site_name: { type: 'string', maxLength: NAME_MAX, description: 'The site\'s own name, in the person\'s words.', examples: ['Harbour House'] },
    remove: { type: 'array', items: { enum: SITE_FIELDS }, minItems: 1, maxItems: SITE_FIELDS.length, description: 'Fields to take out: the boundary takes its streets and set-backs with it; location is latitude and longitude.', examples: [['north'], ['setbacks']] },
    out: OUT_ARG,
  },
  outputSchema: SITE_OUTPUT,
  run(args, context) {
    const given = (key: string): boolean => args[key] !== undefined
    if ((given('plot_width') || given('plot_depth')) && !(given('plot_width') && given('plot_depth'))) throw new ToolRefusal('Give plot_width and plot_depth together: a rectangular plot.')
    if ((given('plot_x') || given('plot_y')) && !(given('plot_x') && given('plot_y'))) throw new ToolRefusal('Give plot_x and plot_y together: the plot\'s south-west corner.')
    if ((given('plot_x') || given('plot_y')) && !given('plot_width')) throw new ToolRefusal('plot_x and plot_y place a plot given by plot_width and plot_depth.')
    const boundary = given('boundary') ? (args['boundary'] as string[]).map((p) => pointArg('boundary', p)) : undefined
    const streets = given('streets') ? (args['streets'] as string[]).flatMap((s) => siteWords(() => streetsOfWords(words(s)))) : undefined
    const streetNames = given('street_names') ? (args['street_names'] as string[]).map((text) => streetNameArg(text)) : undefined
    const setbacks: SetbackWords[] | undefined = given('setbacks') ? (args['setbacks'] as string[]).map((s) => siteWords(() => setbackOfWords(words(s)))) : undefined
    const north = northOfArgs(args)
    // CNT-49: the ground on a slope.
    if (given('slope') !== given('toward')) throw new ToolRefusal('Give slope and toward together: how steep the ground falls and the way it falls.')
    const sides = Object.fromEntries((['north', 'east', 'south', 'west'] as const).filter((side) => given(`ground_${side}`)).map((side) => [side, args[`ground_${side}`] as number]))
    const groundEdges = given('ground_edges')
      ? (args['ground_edges'] as string[]).map((g) => {
          const read = siteWords(() => groundLineOfWords(['edge', ...words(g)], 1))
          if (read.kind !== 'edge') throw new ToolRefusal('ground_edges takes "<edge> <level> [to <level>]" for each edge.')
          return read.edge
        })
      : undefined
    // VEW-86: each spot level, "x,y level".
    const spotLevels = given('spot_levels') ? (args['spot_levels'] as string[]).map((text) => spotArg(text)) : undefined
    // LVL-30: each breakline and each level pad.
    const breaklines = given('breaklines') ? (args['breaklines'] as string[]).map((text) => breaklineArg(text)) : undefined
    const pads = given('pads') ? (args['pads'] as string[]).map((text) => padArg(text)) : undefined
    const changed = writeChange(context, args, (survey) =>
      setSite(survey, {
        ...(boundary === undefined ? {} : { boundary }),
        ...(given('plot_width') ? { plot: { width: args['plot_width'] as number, depth: args['plot_depth'] as number, ...(given('plot_x') ? { at: [args['plot_x'] as number, args['plot_y'] as number] as Pair } : {}) } } : {}),
        ...(streets === undefined ? {} : { streets }),
        ...(streetNames === undefined ? {} : { streetNames }),
        ...(setbacks === undefined ? {} : { setbacks }),
        ...(north === undefined ? {} : { north }),
        ...(given('origin') ? { origin: pointArg('origin', args['origin'] as string) } : {}),
        ...(given('latitude') ? { latitude: args['latitude'] as number } : {}),
        ...(given('longitude') ? { longitude: args['longitude'] as number } : {}),
        ...(given('elevation') ? { elevation: args['elevation'] as number } : {}),
        ...(given('ground') ? { ground: args['ground'] as number } : {}),
        ...(Object.keys(sides).length === 0 ? {} : { groundSides: sides }),
        ...(given('slope') ? { fall: { slope: args['slope'] as number, toward: args['toward'] as FallToward } } : {}),
        ...(groundEdges === undefined ? {} : { groundEdges }),
        ...(spotLevels === undefined ? {} : { spotLevels }),
        ...(breaklines === undefined ? {} : { breaklines }),
        ...(pads === undefined ? {} : { pads }),
        ...(given('country') ? { country: args['country'] as string } : {}),
        ...(given('address') ? { address: args['address'] as string } : {}),
        ...(given('site_name') ? { name: args['site_name'] as string } : {}),
        ...(given('remove') ? { remove: args['remove'] as SiteField[] } : {}),
      })
    )
    // The plot as it now is, as grid_measure what=site gives it, in the plan's own units.
    const { loaded } = readPlan(context, changed.data['written'])
    const site = siteAnswer(loaded.plan, displayFor(undefined, undefined, loaded.plan))
    return { text: [changed.text, '', ...site.lines].join('\n'), data: { ...changed.data, site: site.data } }
  },
}

/** ARE-90: the garden's levels a call gives, two by two where they come in pairs. */
function levelArgs(args: Record<string, unknown>): Pick<ThingRequest, 'levels' | 'risers' | 'sides' | 'depth'> {
  const pair = (a: string, b: string): [number, number] | undefined => {
    if (args[a] === undefined && args[b] === undefined) return undefined
    if (args[a] === undefined || args[b] === undefined) throw new EditRefused(`Give ${a} and ${b} together: the levels it joins.`)
    return [args[a] as number, args[b] as number]
  }
  const levels = pair('from_level', 'to_level')
  const sides = pair('left_level', 'right_level')
  return {
    ...(levels === undefined ? {} : { levels }),
    ...(sides === undefined ? {} : { sides: { left: sides[0], right: sides[1] } }),
    ...(args['risers'] === undefined ? {} : { risers: args['risers'] as number }),
    ...(args['depth'] === undefined ? {} : { depth: args['depth'] as number }),
  }
}

export const changeSiteTool: GridTool = {
  name: 'grid_change_site',
  title: 'Add, move, resize or remove a tree, path, pool, pond, fence, lawn, car park or other site thing',
  hint: 'change-plan',
  description:
    'Use this when the person asks to change what stands on the site, outside the building: "move the tree 2 m east", "widen the path to 3 m", "add a gate in the fence", "a pool behind the house", "take the old fence out", "an 80 m jetty". '
    + 'One call is one change of one thing: action add (kind, and points or at), move (id, and by: how far, or to: where its middle goes), resize (id, and its new width, canopy, height, points, at or label) or remove (id). A fence is a line through points, a gate the two posts it hangs between, a path its middle line through points with its width (a jetty or boardwalk is a path), paving and a pool a shape through three or more points, and a tree its trunk at a point with its canopy across. '
    + 'The rest of the ground is its own kind, never a room behind thin walls: parking (with bays, the bays it holds), bike-store, lawn, courtyard, planting, deck, steps, pergola and pond are shapes; road and street a middle line with its width; hedge, kerb, edging and retaining-wall lines; light and assembly-point a point at; other anything else, with its label. A vehicle lane (a ferry\'s or lorry park\'s marshalling lane, a drive-through queue) is kind lane: its centre line through points, its width, direction one-way (along its points) or two-way, and vehicle, the length of the vehicle it queues; a stop line or lane line painted on the ground is kind marking, a line; grid_measure what=lanes gives each lane\'s length and how many vehicles it holds. '
    + 'Levels (from the ground floor\'s floor level): level on any thing (a sunken terrace\'s paving, a deck, a lawn, a path) and the ground is cut or filled flat to it; steps or a path (a ramp) take from_level and to_level, the levels at their first and last point (steps may be their walking line through points with a width), and the answer works out the risers as a stair\'s, or the ramp\'s slope; a retaining-wall takes left_level and right_level, the ground either side; a pool takes depth, drawn as a hollow in the sections. '
    + 'A pond, lake or basin is kind water: points round its shoreline at its normal water level, level (that water level, from the ground floor\'s floor level), and when known bank (the top of its bank), bottom, slope (metres across per metre up or down its sides: 3 for 3:1) and shelf_width with shelf_depth (a shelf under the water round its edge); it is drawn as water in the site plan, the sections and 3D, and grid_measure what=site gives its area, shoreline, shelf band, area inside the top of its bank and volumes, so a lake is never drawn as a room. '
    + 'Things add no wall, room or floor area: grid_measure what=site measures them for the external works (fences in metres, paving in square metres, the bays) and the soft remainder of the plot, and grid_check says one under the building or past the boundary. It answers with what changed, and says when a thing stands outside the plot\'s boundary. '
    + 'Do not use for the plot, its streets, set-backs or north (grid_set_site), or for a terrace or deck that is outdoor space of the building (a room, outdoor). It replaces the plan file unless out is given. Lengths are metres, or text with their unit.',
  args: {
    plan: PLAN_ARG,
    decimal: DECIMAL_IN_ARG,
    action: { type: 'string', enum: SITE_ACTIONS, required: true, description: 'add, move, resize or remove.', examples: ['move', 'add'] },
    id: { type: 'string', id: true, description: 'The thing to move, resize or remove; for add, its id (made from its kind when left out). grid_measure what=site lists them.', examples: ['tree-1', 'path-1'] },
    kind: { type: 'string', enum: [...SITE_THING_KINDS, WATER_KIND], description: 'For add: what it is; water for a pond or lake.', examples: ['gate', 'tree', 'water'] },
    points: { type: 'array', items: POINT_ITEMS, minItems: 2, maxItems: POINTS_MAX, description: 'Its points, each "x,y": a fence\'s or a path\'s line, a gate\'s two posts, the edge of paving or a pool.', examples: [['4,-10', '5,-10']] },
    at: { type: 'string', maxLength: POINT_MAX, description: 'A tree\'s trunk, "x,y".', examples: ['10,15'] },
    by: { type: 'string', maxLength: POINT_MAX, description: 'For move: how far, "dx,dy" (2,0 is 2 m east on the drawing).', examples: ['2,0'] },
    to: { type: 'string', maxLength: POINT_MAX, description: 'For move: where its middle goes, "x,y": a tree\'s trunk, or the middle of the box round its points.', examples: ['12,15'] },
    width: number('How wide a walk, drive or jetty is, across its middle line.', [1.2, 3], 0.05, 1000),
    canopy: number('A tree\'s canopy: its crown\'s width across, the diameter, never the radius.', [5], 0.1, 200),
    height: number('A fence\'s, a gate\'s or a tree\'s height, drawn only.', [1.8], 0.05, 200),
    bays: number('Parking: how many bays the car park holds, a whole number, counted in grid_measure what=site.', [24], 0, 100000, false),
    // ARE-89: a lane's direction and the vehicle it queues.
    direction: { type: 'string', enum: LANE_DIRECTIONS, description: 'Lane: one-way, driven from its first point to its last, or two-way (the default).', examples: ['one-way'] },
    vehicle: number('Lane: the length of the vehicle it queues, which grid_measure what=lanes counts its capacity by unless asked for another.', [4.5, 16.5], 0.5, 100),
    label: { type: 'string', maxLength: NAME_MAX, description: 'The person\'s word for it.', examples: ['Old oak', 'Jetty'] },
    // VEW-91: a pond's or lake's levels, slope and shelf. ARE-90: any thing's level.
    level: number('Water: its normal water level. Any other thing: its level (paving, a deck, a lawn or a path flat at it, a pool\'s edge). From the ground floor\'s floor level.', [-1.2], -LARGEST, LARGEST),
    // ARE-90: steps and ramps between two levels, a retaining wall's sides, a pool's depth.
    from_level: number('Steps, or a ramp: the level at its first point, with to_level.', [-0.6], -LARGEST, LARGEST),
    to_level: number('Steps, or a ramp: the level at its last point, with from_level.', [0], -LARGEST, LARGEST),
    risers: number('Steps: how many risers, when the person says; else worked out as a stair\'s are.', [4], 1, 1000, false),
    left_level: number('A retaining wall: the ground on its left, walking from its first point, with right_level.', [0.4], -LARGEST, LARGEST),
    right_level: number('A retaining wall: the ground on its right, with left_level.', [-0.6], -LARGEST, LARGEST),
    depth: number('A pool: how deep it is under its level.', [1.5], 0.05, 1000),
    piles: { type: 'boolean', description: 'A deck, jetty, paving or other ground thing over water: true when it stands on piles, so the check leaves it alone.', examples: [true] },
    bank: number('Water: the level of the top of its bank, at or above its water.', [-0.2], -LARGEST, LARGEST),
    bottom: number('Water: the level of its bottom, below its water.', [-3.5], -LARGEST, LARGEST),
    slope: number('Water: its sides\' slope, metres across per metre up or down (3 for 3:1); upright when left out.', [3, 4], 0, 1000, false),
    shelf_width: number('Water: how wide the shelf under the water runs in from its shoreline, with shelf_depth.', [3], 0.05, 1000),
    shelf_depth: number('Water: how far under the water the shelf lies.', [0.3], 0.01, 1000),
    out: OUT_ARG,
  },
  outputSchema: { ...EDIT_OUTPUT, properties: { ...(EDIT_OUTPUT['properties'] as Record<string, unknown>), thing: STRING, things: listSchema(STRING), water: listSchema({ type: 'object' }) } },
  run(args, context) {
    const point = (key: string): Pair | undefined => (args[key] === undefined ? undefined : pointArg(key, args[key] as string))
    const changed = writeChange(context, args, (survey) =>
      changeSiteThing(survey, {
        action: args['action'] as SiteAction,
        ...(args['id'] === undefined ? {} : { id: args['id'] as string }),
        ...(args['kind'] === undefined ? {} : { kind: args['kind'] as SiteThingKind | typeof WATER_KIND }),
        ...(args['level'] === undefined ? {} : { level: args['level'] as number }),
        ...(args['bank'] === undefined ? {} : { bank: args['bank'] as number }),
        ...(args['bottom'] === undefined ? {} : { bottom: args['bottom'] as number }),
        ...(args['slope'] === undefined ? {} : { slope: args['slope'] as number }),
        ...(args['shelf_width'] === undefined ? {} : { shelfWidth: args['shelf_width'] as number }),
        ...(args['shelf_depth'] === undefined ? {} : { shelfDepth: args['shelf_depth'] as number }),
        ...(args['points'] === undefined ? {} : { points: (args['points'] as string[]).map((p) => pointArg('points', p)) }),
        ...(point('at') === undefined ? {} : { at: point('at')! }),
        ...(point('by') === undefined ? {} : { by: point('by')! }),
        ...(point('to') === undefined ? {} : { to: point('to')! }),
        ...(args['width'] === undefined ? {} : { width: args['width'] as number }),
        ...(args['canopy'] === undefined ? {} : { canopy: args['canopy'] as number }),
        ...(args['height'] === undefined ? {} : { height: args['height'] as number }),
        ...(args['bays'] === undefined ? {} : { bays: args['bays'] as number }),
        ...(args['direction'] === undefined ? {} : { direction: args['direction'] as LaneDirection }),
        ...(args['vehicle'] === undefined ? {} : { vehicle: args['vehicle'] as number }),
        ...(args['label'] === undefined ? {} : { label: args['label'] as string }),
        ...(args['piles'] === undefined ? {} : { piles: args['piles'] as boolean }),
        ...levelArgs(args),
      })
    )
    const { loaded } = readPlan(context, changed.data['written'])
    const things = loaded.plan.site?.things ?? []
    const line = things.length === 0 ? ((loaded.plan.site?.water ?? []).length === 0 ? 'The site has no things now.' : null) : `The site's things: ${siteThingsText(things)}.`
    // VEW-91: the ponds and lakes, measured, as grid_measure what=site gives them.
    const water = siteAnswer(loaded.plan, displayFor(undefined, undefined, loaded.plan)).data['water'] as Record<string, unknown>[] | undefined
    return { text: [changed.text, ...(line === null ? [] : [line])].join('\n'), data: { ...changed.data, things: things.map((t) => t.id), ...(water === undefined ? {} : { water }) } }
  },
}

export const SITE_TOOLS: readonly GridTool[] = [setSiteTool, changeSiteTool]
