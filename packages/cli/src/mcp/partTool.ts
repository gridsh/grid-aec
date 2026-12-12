/**
 * `grid_part` (SHT-79): one drawing part written to the project, an SVG of the drawing alone in
 * millimetres and its anchors beside it, for a page Claude composes on its own (`sheet/parts`,
 * `docs/drawing-parts.md`). The tool server's side of `grid part` (`command/part.ts`). SHT-80:
 * of every kind: a floor's plan, an elevation, a section, the roof plan, the site plan and a
 * room's wall. SHT-81: a wall, floor or roof type, a junction's detail, a door or window type, a
 * floor's structure plan and the setting-out drawing.
 */
import { say } from '@ongrid/floorplan/messages'
import { PlanRefused } from '../command/plan'
import { PartOutRefused, writePart } from '../command/part'
import { ExportWriteFailed } from '../command/export'
import { PATH_MAX, PathRefused, quoted } from '../fs/projectFiles'
import {
  CHAIN_KINDS,
  CHAIN_SIDES,
  PART_FRAMES,
  PART_KINDS,
  PART_LEVEL_SIDES,
  PART_LEVELS,
  PART_SCALE_LEAST,
  PART_SCALE_MOST,
  PART_TURNS,
  PartRefused,
  SIDE_CHAIN_KINDS,
  type DetailAnchors,
  type OpeningTypeAnchors,
  type PartAnchors,
  type PartKind,
  type PartRequest,
  type PlanAnchors,
  type PlanLayers,
  type RoofAnchors,
  type SettingOutAnchors,
  type SideAnchors,
  type SiteAnchors,
  type StructureAnchors,
  type TypeAnchors,
} from '../sheet/parts'
import { BOOLEAN, FLOOR_ARG, floorArg, listSchema, NULLABLE_NUMBER, NUMBER, objectSchema, PLAN_ARG, readPlan, roomArg, STRING, ToolRefusal, type GridTool } from './toolkit'

export const PART_TOOL_NAME = 'grid_part'

/** Each kind's layers that are a yes or a no. */
const BOOLEAN_LAYERS: Readonly<Record<PartKind, readonly string[]>> = {
  plan: ['names', 'areas', 'openingTags', 'wallTags', 'roomNumbers', 'grids', 'furniture', 'furnitureNumbers'],
  elevation: ['ground', 'grids', 'openingTags', 'openingMarks', 'materials', 'caption'],
  section: ['ground', 'grids', 'openingTags', 'materials', 'caption', 'headroom', 'buildUps'],
  roof: ['walls', 'falls', 'drainage', 'dimensions'],
  site: ['neighbours', 'setbacks', 'names', 'dimensions', 'spotLevels'],
  interior: ['materials', 'furniture', 'caption'],
  type: ['labels'],
  detail: ['labels'],
  'opening-type': ['openingMarks', 'chains'],
  structure: ['names', 'grids'],
  'setting-out': ['boundary', 'centreLines', 'distances', 'origin', 'points'],
}

/** Each kind's layers that are not a yes or a no: levels, chains and sections. */
const OTHER_LAYERS: Readonly<Record<PartKind, readonly string[]>> = {
  plan: ['levels', 'chains', 'sections'],
  elevation: ['levels', 'chains'],
  section: ['levels', 'chains'],
  roof: [],
  site: [],
  interior: ['chains'],
  type: [],
  detail: [],
  'opening-type': [],
  structure: ['chains'],
  'setting-out': [],
}

/** The levels a kind writes, and the chains it measures. */
const levelsOf = (kind: PartKind): readonly string[] => (kind === 'plan' ? PART_LEVELS : PART_LEVEL_SIDES)
const chainKindsOf = (kind: PartKind): readonly string[] => (kind === 'plan' || kind === 'structure' ? CHAIN_KINDS : SIDE_CHAIN_KINDS)

/** The most chains one part asks for: each kind on each side. */
const CHAINS_MOST = SIDE_CHAIN_KINDS.length * CHAIN_SIDES.length

/** The layers an agent sends for a part of the kind, checked: each a yes or no, or the levels, chains or sections asked. */
export function readLayers(value: unknown, kind: PartKind = 'plan'): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new ToolRefusal('layers is an object of the layers to change from their defaults, such as {"grids":true,"chains":[{"kind":"overall","side":"s"}]}.')
  const given = value as Record<string, unknown>
  const booleans = BOOLEAN_LAYERS[kind]
  const known = new Set<string>([...booleans, ...OTHER_LAYERS[kind]])
  const unknown = Object.keys(given).filter((key) => !known.has(key))
  if (unknown.length > 0) throw new ToolRefusal(`layers has no ${unknown.map((key) => quoted(key)).join(', ')} for a part of kind ${kind}: its layers are ${[...known].join(', ')}.`)
  const out: Record<string, unknown> = {}
  for (const key of booleans) {
    if (given[key] === undefined) continue
    if (typeof given[key] !== 'boolean') throw new ToolRefusal(`layers.${key} is true or false.`)
    out[key] = given[key]
  }
  if (given['levels'] !== undefined) {
    if (!levelsOf(kind).includes(given['levels'] as string)) throw new ToolRefusal(`layers.levels of a part of kind ${kind} is ${levelsOf(kind).join(', ')}.`)
    out['levels'] = given['levels']
  }
  if (given['chains'] !== undefined && !booleans.includes('chains')) {
    const chains = given['chains']
    const kinds = chainKindsOf(kind)
    if (!Array.isArray(chains) || chains.length > CHAINS_MOST) throw new ToolRefusal(`layers.chains is a list of at most ${CHAINS_MOST} chains, each {"kind":"overall","side":"s"}.`)
    out['chains'] = chains.map((chain: unknown) => {
      const { kind: measured, side, ...rest } = (chain ?? {}) as Record<string, unknown>
      if (!kinds.includes(measured as string) || !(CHAIN_SIDES as readonly unknown[]).includes(side) || Object.keys(rest).length > 0) {
        throw new ToolRefusal(`Each of layers.chains of a part of kind ${kind} is {"kind": ${kinds.join('|')}, "side": ${CHAIN_SIDES.join('|')}}.`)
      }
      return { kind: measured, side }
    })
  }
  if (given['sections'] !== undefined) {
    const sections = given['sections']
    if (typeof sections === 'boolean') out['sections'] = sections
    else if (sections !== null && typeof sections === 'object' && !Array.isArray(sections) && Object.entries(sections).every(([name, sheet]) => name.length <= 20 && typeof sheet === 'string' && sheet.length <= 40)) out['sections'] = sections
    else throw new ToolRefusal('layers.sections is true, false, or each section\'s sheet by its name, such as {"A":"A-301"}.')
  }
  return out
}

const EVERY_BOOLEAN = [...new Set(Object.values(BOOLEAN_LAYERS).flat())].filter((key) => key !== 'chains')

const LAYERS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ...Object.fromEntries(EVERY_BOOLEAN.map((key) => [key, BOOLEAN])),
    levels: { type: 'string', enum: [...new Set([...PART_LEVELS, ...PART_LEVEL_SIDES])] },
    // A list of chains, or with kind opening-type, true or false.
    chains: { anyOf: [{ type: 'boolean' }, { type: 'array', maxItems: CHAINS_MOST, items: { type: 'object', additionalProperties: false, properties: { kind: { type: 'string', enum: [...SIDE_CHAIN_KINDS] }, side: { type: 'string', enum: [...CHAIN_SIDES] } }, required: ['kind', 'side'] } }] },
    sections: { anyOf: [{ type: 'boolean' }, { type: 'object', additionalProperties: { type: 'string', maxLength: 40 } }] },
  },
}

/** The answer's line of what the anchors hold, by the part's kind. */
function anchorsLine(language: Parameters<typeof say>[0], kind: PartKind, anchors: PartAnchors): string {
  const chains = (found: { readonly chains?: readonly { readonly figures: readonly unknown[] }[] }): string =>
    found.chains === undefined ? '' : say(language, 'part.anchors.chains', { n: found.chains.length, figures: found.chains.reduce((sum, chain) => sum + chain.figures.length, 0) })
  if (kind === 'plan') {
    const found = anchors.anchors as PlanAnchors
    const more = [
      found.grids === undefined ? '' : say(language, 'part.anchors.grids', { n: found.grids.length }),
      chains(found),
      found.sections === undefined ? '' : say(language, 'part.anchors.sections', { n: found.sections.length }),
      found.levels === undefined ? '' : say(language, 'part.anchors.levels', { n: found.levels.length }),
      found.furniture === undefined ? '' : say(language, 'part.anchors.furniture', { n: found.furniture.length }),
    ].join('')
    return say(language, 'part.anchors', { rooms: found.rooms.length, openings: found.openings.length, more })
  }
  if (kind === 'structure') {
    const found = anchors.anchors as StructureAnchors
    const more = [
      found.grids === undefined ? '' : say(language, 'part.anchors.grids', { n: found.grids.length }),
      chains(found),
      say(language, 'part.anchors.structure', { columns: found.structure.columns.length, beams: found.structure.beams.length, spans: found.structure.spans.length, foundations: found.structure.foundations.length }),
    ].join('')
    return say(language, 'part.anchors', { rooms: found.rooms.length, openings: found.openings.length, more })
  }
  if (kind === 'type') {
    const found = anchors.anchors as TypeAnchors
    return say(language, 'part.anchors.type', { layers: found.layers.length, width: found.strip.width, height: found.strip.height })
  }
  if (kind === 'detail') {
    const found = anchors.anchors as DetailAnchors
    return say(language, 'part.anchors.detail', { layers: found.layers.length, frames: found.frames.length === 0 ? '' : say(language, 'part.anchors.frames'), width: found.drawing.width, height: found.drawing.height })
  }
  if (kind === 'opening-type') {
    const found = anchors.anchors as OpeningTypeAnchors
    return say(language, 'part.anchors.openingType', { mark: found.mark, width: found.drawing.width, height: found.drawing.height, left: found.drawing.x, top: found.drawing.y, count: found.count, marks: found.marks.join(', '), more: chains(found) })
  }
  if (kind === 'setting-out') {
    const found = anchors.anchors as SettingOutAnchors
    return say(language, 'part.anchors.settingOut', { points: found.points.length, distances: found.distances.length, more: found.boundary === null ? '' : say(language, 'part.anchors.boundary', { n: found.boundary.length }) })
  }
  if (kind === 'roof') {
    const found = anchors.anchors as RoofAnchors
    return say(language, 'part.anchors.roof', { roofs: found.roofs.length, more: found.falls === undefined ? '' : say(language, 'part.anchors.falls', { n: found.falls.length }) })
  }
  if (kind === 'site') {
    const found = anchors.anchors as SiteAnchors
    const plot = found.plot === null ? say(language, 'part.anchors.noPlot') : say(language, 'part.anchors.plot', { width: found.plot.width, height: found.plot.height })
    return say(language, 'part.anchors.site', { buildings: found.buildings.length, plot })
  }
  const found = anchors.anchors as SideAnchors
  const more = [
    found.ground === null ? '' : say(language, 'part.anchors.ground', { y: found.ground.y }),
    found.levels === undefined ? '' : say(language, 'part.anchors.levels', { n: found.levels.length }),
    found.grids === undefined ? '' : say(language, 'part.anchors.grids', { n: found.grids.length }),
    chains(found),
    found.tags === undefined ? '' : say(language, 'part.anchors.tags', { n: found.tags.length }),
    found.buildUps === undefined ? '' : say(language, 'part.anchors.buildUps', { n: found.buildUps.length }),
  ].join('')
  return say(language, 'part.anchors.side', { width: found.drawing.width, height: found.drawing.height, left: found.drawing.x, top: found.drawing.y, openings: found.openings.length, more })
}

/** An argument that goes with one kind only, refused with another. */
function onlyWith(args: Record<string, unknown>, kind: PartKind, name: string, kinds: readonly PartKind[]): void {
  if (args[name] !== undefined && !kinds.includes(kind)) throw new ToolRefusal(`${name} goes with kind ${kinds.join(' or ')}; a part of kind ${kind} takes none.`)
}

/** An argument a kind needs, refused when left out. */
function needs(args: Record<string, unknown>, kind: PartKind, name: string, what: string): string {
  const given = args[name]
  if (typeof given !== 'string' || given.trim() === '') throw new ToolRefusal(`A part of kind ${kind} needs ${name}: ${what}.`)
  return given
}

export const partTool: GridTool = {
  name: PART_TOOL_NAME,
  title: 'Draw a part for a page you compose',
  hint: 'write-file',
  description:
    'Use this when you compose a page of your own (a board, a sheet of drawings, a report) and want one of Grid\'s drawings on it: an SVG of the drawing alone at 1:N in mm, with its anchors. '
    + 'kind plan draws a floor\'s plan; elevation a side of the building (side n, e, s or w); section a cut by its name (section A); roof the roof plan; site the site plan, framed to the plot; interior one wall of a room seen from inside (room, and wall as the way it looks out, such as n, or its id); type a wall, floor or roof type\'s layers (type, its id); detail a junction drawn from its build-ups (junction, such as wall-base); opening-type a door or window type as the schedules group them, from outside (type, its type mark such as WT1); structure a floor\'s structure plan; setting-out the setting-out drawing. '
    + 'Its width, height and viewBox are in mm from 0,0, black and white with the drafting table\'s pens and text, with no title, scale bar, north point, frame or margin. '
    + 'Beside it, <name>.part.json holds the anchors: the size in mm, the transform from the drawing\'s metres to part mm (x_mm = a*x + c*y + e, y_mm = b*x + d*y + f, y up), the north on the paper, and where each layer falls. A plan gives rooms, openings, grid lines, chains, section marks and levels; an elevation, a section or a wall gives the drawing\'s own box in the part, the ground line, levels, grid lines, openings, chain figures, and for a section its floor and roof lines; a roof plan its roofs and falls; a site plan the plot and buildings; a type or a detail each layer\'s band and its name\'s leader; an opening type its box, chain figures, count and marks; a structure plan a plan\'s and its columns, beams, spans and foundations; the setting-out the origin, each point with its coordinates and each distance to the boundary. Place parts on the page from those, and draw your own title, scale and north from them. '
    + 'For a plan, frame floors, the default, frames every floor at once, so the parts of two floors at one scale and turn line up when placed at the same point; frame building fits the floor\'s own walls. A structure plan frames and turns as a plan. Elevations, sections, walls, types, details, opening types and the setting-out stand upright and are not turned. The answer is the anchors and the files written; the part is written into the exports folder beside the plan when out is a bare name. '
    + 'Place the parts on your own SVG pages, make them one PDF with grid_compose and check that set against the plan with grid_ci composed=. '
    + 'Do not use for a picture to look at (grid_view), a sheet Grid composes (grid_sheet) or a file to build from (grid_export).',
  args: {
    plan: PLAN_ARG,
    kind: { type: 'string', required: true, enum: [...PART_KINDS], description: 'What the part draws: plan (one floor\'s plan), elevation, section, roof, site, interior (one wall of a room), type, detail, opening-type, structure or setting-out.', examples: ['plan', 'elevation', 'opening-type'] },
    floor: { ...FLOOR_ARG, description: 'With kind plan, structure or setting-out: the floor drawn, by its id, its name, its level or a word of its name. The plan\'s first floor when left out (the floor on the ground for setting-out).' },
    type: { type: 'string', maxLength: 80, description: 'With kind type: the wall type\'s or build-up\'s id (walls:, floors: or roofs: before it picks one). With kind opening-type: its type mark (DT1, WT2), its schedule key or a named type\'s id.', examples: ['ext', 'WT1'] },
    junction: { type: 'string', maxLength: 120, description: 'With kind detail: the junction, by its kind (wall-base, eaves, window-head, window-sill, threshold) when the plan has one of it, else <kind>:<wall build-up>[:<what it meets>].', examples: ['wall-base', 'eaves'] },
    side: { type: 'string', maxLength: 5, description: 'With kind elevation: the side it looks at, n, e, s or w (or north, east, south, west), the drawing\'s top being north.', examples: ['s', 'east'] },
    section: { type: 'string', maxLength: 20, description: 'With kind section: the section by the name its marks carry on the plans, such as A.', examples: ['A'] },
    room: { type: 'string', maxLength: 64, description: 'With kind interior: the room, by its id, its number or its name.', examples: ['kitchen'] },
    wall: { type: 'string', maxLength: 64, description: 'With kind interior: the wall drawn, by the way it looks out of the room (n, e, s, w, ne...) or its wall id.', examples: ['n', 'w3'] },
    scale: { type: 'number', required: true, minimum: PART_SCALE_LEAST, maximum: PART_SCALE_MOST, description: `N of the scale 1:N, a whole number from ${PART_SCALE_LEAST} to ${PART_SCALE_MOST}: 50 draws a metre as 20 mm.`, examples: [50, 100] },
    turn: { type: 'number', minimum: 0, maximum: 270, description: `With kind plan, structure, roof or site: degrees the plan is turned clockwise on the paper: ${PART_TURNS.join(', ')}. 0 when left out. Names stay upright.`, examples: [90] },
    frame: { type: 'string', enum: [...PART_FRAMES], description: 'With kind plan or structure: floors, the default, frames the box round every floor\'s drawing, so floors register; building frames this floor\'s own drawing.', examples: ['floors', 'building'] },
    layers: {
      type: 'object',
      description:
        'The layers that differ from their defaults, by kind. '
        + 'plan: walls, openings and swings always; names true, areas false, levels none (floor, room), openingTags false, wallTags false, roomNumbers false, grids false (with bubbles), chains none (a list of {kind: overall|grids|openings, side: n|e|s|w}, the plan\'s own top, right, bottom and left), sections false (true, or each section\'s sheet such as {"A":"A-301"}), furniture true, furnitureNumbers false. '
        + 'elevation: ground true, levels none (left, right, both), grids false, chains none ({kind: overall|grids|openings|heights, side}: s under it, n over it, w and e up its ends), openingTags false, openingMarks false, materials true, caption false. '
        + 'section: as elevation without openingMarks, and headroom false, buildUps false (each build-up cut, named with its layers). '
        + 'roof: walls true, falls true, drainage true, dimensions false. site: neighbours true, setbacks true, names true, dimensions false, spotLevels false. interior: materials true, furniture true, chains none, caption false. '
        + 'type and detail: labels true. opening-type: openingMarks true, chains true (its width, sill and height). structure: names true, grids true, chains none (as a plan\'s). setting-out: boundary true, centreLines true, distances true, origin true, points true.',
      examples: [{ grids: true, chains: [{ kind: 'overall', side: 's' }] }, { levels: 'both', grids: true }, { names: false, furniture: false }],
      schema: LAYERS_SCHEMA,
      read: (value, earlier) => readLayers(value, (PART_KINDS as readonly unknown[]).includes(earlier['kind']) ? (earlier['kind'] as PartKind) : 'plan'),
    },
    out: { type: 'string', required: true, maxLength: PATH_MAX, description: 'The SVG file, ending .svg: a bare name goes into the exports folder beside the plan, a path where it says. Its anchors go beside it as <name>.part.json.', examples: ['ground.svg', 'board/south.svg'] },
  },
  outputSchema: objectSchema({
    svg: { ...STRING, description: 'The SVG written, relative to the project folder.' },
    anchorsFile: { ...STRING, description: 'The anchors written beside it, <name>.part.json.' },
    part: { ...STRING, description: 'The part, as data-grid-part on its root group: plan:<floor>, elevation:<side>, section:<name>, roof:all, site:plot, interior:<room>:<way>, type:<id>, detail:<name>, opening-type:<mark>, structure:<floor> or setting-out:<floor>.' },
    plan: { ...STRING, description: 'The plan file\'s revision the part was drawn from, 12 hex digits.' },
    scale: NUMBER,
    turn: NUMBER,
    size: objectSchema({ width: NUMBER, height: NUMBER }),
    frame: { ...objectSchema(Object.fromEntries(['minX', 'minY', 'maxX', 'maxY'].map((edge) => [edge, { ...NUMBER, description: 'An edge of the frame, in the drawing\'s metres.' }]))), description: 'The frame, in plan metres, or for an elevation, a section or a wall in its own metres (x across from its left, y up from the datum).' },
    transform: { ...listSchema(NUMBER), description: 'The drawing\'s metres to part mm, [a, b, c, d, e, f].' },
    north: { ...NULLABLE_NUMBER, description: 'Degrees clockwise from the top of the paper that north points; null when the plan states none or the part stands upright.' },
    layers: { type: 'object', description: 'Each layer as drawn, its default filled in.' },
    anchors: { type: 'object', description: 'Where each layer falls, in part millimetres, by kind (docs/drawing-parts.md).' },
  }),
  run(args, context) {
    const { project, file, loaded } = readPlan(context, args['plan'])
    const language = context.language ?? 'en'
    const kind = args['kind'] as PartKind
    onlyWith(args, kind, 'floor', ['plan', 'structure', 'setting-out'])
    onlyWith(args, kind, 'frame', ['plan', 'structure'])
    onlyWith(args, kind, 'type', ['type', 'opening-type'])
    onlyWith(args, kind, 'junction', ['detail'])
    onlyWith(args, kind, 'side', ['elevation'])
    onlyWith(args, kind, 'section', ['section'])
    onlyWith(args, kind, 'room', ['interior'])
    onlyWith(args, kind, 'wall', ['interior'])
    try {
      const scale = args['scale'] as number
      const turn = args['turn'] === undefined ? {} : { turn: args['turn'] as 0 }
      const layers = args['layers'] === undefined ? {} : { layers: args['layers'] as Record<string, never> }
      const request: PartRequest =
        kind === 'plan' ? (() => {
          const floor = floorArg(loaded.plan, args['floor'])
          return { kind, scale, ...(floor === undefined ? {} : { floor }), ...turn, ...(args['frame'] === undefined ? {} : { frame: args['frame'] as 'floors' }), ...(layers as { layers?: PlanLayers }) }
        })()
        : kind === 'elevation' ? { kind, side: needs(args, kind, 'side', 'n, e, s or w'), scale, ...turn, ...layers }
        : kind === 'section' ? { kind, section: needs(args, kind, 'section', 'the name its marks carry, such as A'), scale, ...turn, ...layers }
        : kind === 'interior' ? { kind, room: roomArg(loaded.plan, needs(args, kind, 'room', 'the room, by id, number or name')), wall: needs(args, kind, 'wall', 'the way it looks out of the room, such as n, or its wall id'), scale, ...turn, ...layers }
        : kind === 'type' ? { kind, type: needs(args, kind, 'type', 'the wall type\'s or build-up\'s id'), scale, ...turn, ...layers }
        : kind === 'opening-type' ? { kind, type: needs(args, kind, 'type', 'its type mark, such as WT1'), scale, ...turn, ...layers }
        : kind === 'detail' ? { kind, junction: needs(args, kind, 'junction', 'the junction, such as wall-base'), scale, ...turn, ...layers }
        : kind === 'structure' || kind === 'setting-out' ? (() => {
          const floor = floorArg(loaded.plan, args['floor'])
          return { kind, scale, ...(floor === undefined ? {} : { floor }), ...turn, ...(kind === 'structure' && args['frame'] !== undefined ? { frame: args['frame'] as 'floors' } : {}), ...layers } as PartRequest
        })()
        : { kind: kind as 'roof', scale, ...turn, ...layers }
      const done = writePart(project, file, loaded, request, args['out'] as string)
      const { anchors } = done.part
      const drawn = Object.entries(anchors.layers).filter(([, on]) => on !== false && on !== 'none' && !(Array.isArray(on) && on.length === 0)).map(([name]) => name)
      const lines = [
        say(language, 'part.written', { svg: done.svg, width: anchors.size.width, height: anchors.size.height, scale: anchors.scale, anchors: done.anchors }),
        ...(kind === 'plan' || kind === 'structure' || kind === 'roof' || kind === 'site' || kind === 'setting-out' ? [anchors.north === null ? say(language, 'part.turnedNoNorth', { turn: anchors.turn }) : say(language, 'part.turned', { turn: anchors.turn, north: anchors.north })] : []),
        say(language, 'part.layers', { layers: drawn.join(', ') }),
        anchorsLine(language, kind, anchors),
      ]
      return { text: lines.join('\n'), data: { svg: done.svg, anchorsFile: done.anchors, ...anchors } }
    } catch (error) {
      if (error instanceof PartRefused || error instanceof PartOutRefused || error instanceof PathRefused || error instanceof PlanRefused || error instanceof ExportWriteFailed) throw new ToolRefusal(error.message, { cause: error })
      throw error
    }
  },
}
