/**
 * `grid_part` (SHT-79): one drawing part written to the project, an SVG of the drawing alone in
 * millimetres and its anchors beside it, for a page Claude composes on its own (`sheet/parts`,
 * `docs/drawing-parts.md`). The tool server's side of `grid part` (`command/part.ts`).
 */
import { say } from '@ongrid/floorplan/messages'
import { PlanRefused } from '../command/plan'
import { PartOutRefused, writePart } from '../command/part'
import { ExportWriteFailed } from '../command/export'
import { PATH_MAX, PathRefused, quoted } from '../fs/projectFiles'
import { CHAIN_KINDS, CHAIN_SIDES, PART_FRAMES, PART_KINDS, PART_LEVELS, PART_SCALE_LEAST, PART_SCALE_MOST, PART_TURNS, PartRefused, type PartAnchors, type PlanLayers } from '../sheet/parts'
import { BOOLEAN, FLOOR_ARG, floorArg, listSchema, NULLABLE_NUMBER, NUMBER, objectSchema, PLAN_ARG, readPlan, STRING, ToolRefusal, type GridTool } from './toolkit'

export const PART_TOOL_NAME = 'grid_part'

const BOOLEAN_LAYERS = ['names', 'areas', 'openingTags', 'wallTags', 'roomNumbers', 'grids', 'furniture', 'furnitureNumbers'] as const

/** The most chains one part asks for: each kind on each side. */
const CHAINS_MOST = CHAIN_KINDS.length * CHAIN_SIDES.length

/** The layers an agent sends, checked: each a yes or no, or the levels, chains or sections asked. */
export function readLayers(value: unknown): PlanLayers {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new ToolRefusal('layers is an object of the layers to change from their defaults, such as {"grids":true,"chains":[{"kind":"overall","side":"s"}]}.')
  const given = value as Record<string, unknown>
  const known = new Set<string>([...BOOLEAN_LAYERS, 'levels', 'chains', 'sections'])
  const unknown = Object.keys(given).filter((key) => !known.has(key))
  if (unknown.length > 0) throw new ToolRefusal(`layers has no ${unknown.map((key) => quoted(key)).join(', ')}: its layers are ${[...known].join(', ')}.`)
  const out: Record<string, unknown> = {}
  for (const key of BOOLEAN_LAYERS) {
    if (given[key] === undefined) continue
    if (typeof given[key] !== 'boolean') throw new ToolRefusal(`layers.${key} is true or false.`)
    out[key] = given[key]
  }
  if (given['levels'] !== undefined) {
    if (!(PART_LEVELS as readonly unknown[]).includes(given['levels'])) throw new ToolRefusal(`layers.levels is ${PART_LEVELS.join(', ')}.`)
    out['levels'] = given['levels']
  }
  if (given['chains'] !== undefined) {
    const chains = given['chains']
    if (!Array.isArray(chains) || chains.length > CHAINS_MOST) throw new ToolRefusal(`layers.chains is a list of at most ${CHAINS_MOST} chains, each {"kind":"overall","side":"s"}.`)
    out['chains'] = chains.map((chain: unknown) => {
      const { kind, side, ...rest } = (chain ?? {}) as Record<string, unknown>
      if (!(CHAIN_KINDS as readonly unknown[]).includes(kind) || !(CHAIN_SIDES as readonly unknown[]).includes(side) || Object.keys(rest).length > 0) {
        throw new ToolRefusal(`Each of layers.chains is {"kind": ${CHAIN_KINDS.join('|')}, "side": ${CHAIN_SIDES.join('|')}}.`)
      }
      return { kind, side }
    })
  }
  if (given['sections'] !== undefined) {
    const sections = given['sections']
    if (typeof sections === 'boolean') out['sections'] = sections
    else if (sections !== null && typeof sections === 'object' && !Array.isArray(sections) && Object.entries(sections).every(([name, sheet]) => name.length <= 20 && typeof sheet === 'string' && sheet.length <= 40)) out['sections'] = sections
    else throw new ToolRefusal('layers.sections is true, false, or each section\'s sheet by its name, such as {"A":"A-301"}.')
  }
  return out as PlanLayers
}

const LAYERS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ...Object.fromEntries(BOOLEAN_LAYERS.map((key) => [key, BOOLEAN])),
    levels: { type: 'string', enum: [...PART_LEVELS] },
    chains: { type: 'array', maxItems: CHAINS_MOST, items: { type: 'object', additionalProperties: false, properties: { kind: { type: 'string', enum: [...CHAIN_KINDS] }, side: { type: 'string', enum: [...CHAIN_SIDES] } }, required: ['kind', 'side'] } },
    sections: { anyOf: [{ type: 'boolean' }, { type: 'object', additionalProperties: { type: 'string', maxLength: 40 } }] },
  },
}

/** The answer's line of what the anchors hold beyond the rooms and openings. */
function anchorsLine(language: Parameters<typeof say>[0], anchors: PartAnchors): string {
  const found = anchors.anchors
  const more = [
    found.grids === undefined ? '' : say(language, 'part.anchors.grids', { n: found.grids.length }),
    found.chains === undefined ? '' : say(language, 'part.anchors.chains', { n: found.chains.length, figures: found.chains.reduce((sum, chain) => sum + chain.figures.length, 0) }),
    found.sections === undefined ? '' : say(language, 'part.anchors.sections', { n: found.sections.length }),
    found.levels === undefined ? '' : say(language, 'part.anchors.levels', { n: found.levels.length }),
    found.furniture === undefined ? '' : say(language, 'part.anchors.furniture', { n: found.furniture.length }),
  ].join('')
  return say(language, 'part.anchors', { rooms: found.rooms.length, openings: found.openings.length, more })
}

export const partTool: GridTool = {
  name: PART_TOOL_NAME,
  title: 'Draw a part for a page you compose',
  hint: 'write-file',
  description:
    'Use this when you compose a page of your own (a board, a sheet of floors, a report) and want a floor\'s plan on it: an SVG of the drawing alone at 1:N in mm, with its anchors. '
    + 'Its width, height and viewBox are in mm from 0,0, black and white with the drafting table\'s pens and text, with no title, scale bar, north point, frame or margin. '
    + 'Beside it, <name>.part.json holds the anchors: the size in mm, the transform from plan metres to part mm (x_mm = a*x + c*y + e, y_mm = b*x + d*y + f, the plan\'s y up), the north on the paper, and where each layer falls: rooms (label point, area), openings (mark, box), grid lines (both ends, bubbles), chains (each figure and where it stands), section marks and levels. Place parts on the page from those, and draw your own title, scale and north from them. '
    + 'frame floors, the default, frames every floor at once, so the parts of two floors at one scale and turn line up when placed at the same point; frame building fits the floor\'s own walls. The plot never sets the frame. The answer is the anchors and the files written; the part is written into the exports folder beside the plan when out is a bare name. '
    + 'Do not use for a picture to look at (grid_view), a sheet Grid composes (grid_sheet) or a file to build from (grid_export).',
  args: {
    plan: PLAN_ARG,
    kind: { type: 'string', required: true, enum: [...PART_KINDS], description: 'What the part draws: plan, one floor\'s plan.', examples: ['plan'] },
    floor: { ...FLOOR_ARG, description: 'The floor drawn: its id, its name, its level or a word of its name. The plan\'s first floor when left out.' },
    scale: { type: 'number', required: true, minimum: PART_SCALE_LEAST, maximum: PART_SCALE_MOST, description: `N of the scale 1:N, a whole number from ${PART_SCALE_LEAST} to ${PART_SCALE_MOST}: 50 draws a metre as 20 mm.`, examples: [50, 100] },
    turn: { type: 'number', minimum: 0, maximum: 270, description: `Degrees the plan is turned clockwise on the paper: ${PART_TURNS.join(', ')}. 0 when left out. Room names stay upright.`, examples: [90] },
    frame: { type: 'string', enum: [...PART_FRAMES], description: 'floors, the default, frames the box round every floor\'s drawing, so floors register; building frames this floor\'s own drawing.', examples: ['floors', 'building'] },
    layers: {
      type: 'object',
      description: 'The layers that differ from their defaults. Walls, openings and swings are always drawn. names true, areas false, levels none (floor, room), openingTags false, wallTags false, roomNumbers false, grids false (with bubbles), chains none (a list of {kind: overall|grids|openings, side: n|e|s|w}, the plan\'s own top, right, bottom and left), sections false (true, or each section\'s sheet such as {"A":"A-301"}), furniture true, furnitureNumbers false.',
      examples: [{ grids: true, chains: [{ kind: 'overall', side: 's' }] }, { names: false, furniture: false }],
      schema: LAYERS_SCHEMA,
      read: (value) => readLayers(value),
    },
    out: { type: 'string', required: true, maxLength: PATH_MAX, description: 'The SVG file, ending .svg: a bare name goes into the exports folder beside the plan, a path where it says. Its anchors go beside it as <name>.part.json.', examples: ['ground.svg', 'board/first-floor.svg'] },
  },
  outputSchema: objectSchema({
    svg: { ...STRING, description: 'The SVG written, relative to the project folder.' },
    anchorsFile: { ...STRING, description: 'The anchors written beside it, <name>.part.json.' },
    part: { ...STRING, description: 'The part, as data-grid-part on its root group: plan:<floor>.' },
    plan: { ...STRING, description: 'The plan file\'s revision the part was drawn from, 12 hex digits.' },
    scale: NUMBER,
    turn: NUMBER,
    size: objectSchema({ width: NUMBER, height: NUMBER }),
    frame: { ...objectSchema(Object.fromEntries(['minX', 'minY', 'maxX', 'maxY'].map((edge) => [edge, { ...NUMBER, description: 'An edge of the frame, in plan metres.' }]))), description: 'The frame, in plan metres.' },
    transform: { ...listSchema(NUMBER), description: 'Plan metres to part mm, [a, b, c, d, e, f].' },
    north: { ...NULLABLE_NUMBER, description: 'Degrees clockwise from the top of the paper that north points; null when the plan states none.' },
    layers: { type: 'object', description: 'Each layer as drawn, its default filled in.' },
    anchors: { type: 'object', description: 'Where each layer falls, in part millimetres: rooms, openings, and grids, chains, sections, levels and furniture when drawn (docs/drawing-parts.md).' },
  }),
  run(args, context) {
    const { project, file, loaded } = readPlan(context, args['plan'])
    const language = context.language ?? 'en'
    try {
      const floor = floorArg(loaded.plan, args['floor'])
      const done = writePart(project, file, loaded, {
        kind: 'plan',
        scale: args['scale'] as number,
        ...(floor === undefined ? {} : { floor }),
        ...(args['turn'] === undefined ? {} : { turn: args['turn'] as 0 }),
        ...(args['frame'] === undefined ? {} : { frame: args['frame'] as 'floors' }),
        ...(args['layers'] === undefined ? {} : { layers: args['layers'] as PlanLayers }),
      }, args['out'] as string)
      const { anchors } = done.part
      const drawn = Object.entries(anchors.layers).filter(([, on]) => on !== false && on !== 'none' && !(Array.isArray(on) && on.length === 0)).map(([name]) => name)
      const lines = [
        say(language, 'part.written', { svg: done.svg, width: anchors.size.width, height: anchors.size.height, scale: anchors.scale, anchors: done.anchors }),
        anchors.north === null ? say(language, 'part.turnedNoNorth', { turn: anchors.turn }) : say(language, 'part.turned', { turn: anchors.turn, north: anchors.north }),
        say(language, 'part.layers', { layers: drawn.join(', ') }),
        anchorsLine(language, anchors),
      ]
      return { text: lines.join('\n'), data: { svg: done.svg, anchorsFile: done.anchors, ...anchors } }
    } catch (error) {
      if (error instanceof PartRefused || error instanceof PartOutRefused || error instanceof PathRefused || error instanceof PlanRefused || error instanceof ExportWriteFailed) throw new ToolRefusal(error.message, { cause: error })
      throw error
    }
  },
}
