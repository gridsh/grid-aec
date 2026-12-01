/**
 * CMD-90: one design in several sizes (`sizes/`). `grid_write_sizes` keeps the design in its file
 * beside the plans and writes every size's plan from it in one call, with the types they share;
 * `grid_sizes` reads it back with each size's state and one take-off table across the sizes, or
 * across any plans named.
 */
import { loadPlan, loadPlanText, PlanRefused } from '../command/plan'
import { PATH_MAX, PathRefused, quoted } from '../fs/projectFiles'
import { PlanBusy } from '../edit/revision'
import { readDesign, SIZES_MAX, SizesRefused, isDesignFile, SIZES_SUFFIX } from '../sizes/design'
import { differenceLines, sizesTable, tableDifference, tableLines, type RowChange, type SizesTable } from '../sizes/table'
import { plansOfSizes, sizeState, writeSizes } from '../sizes/write'
import { checkpointText } from '../versions/history'
import { VIA_SERVER } from './revisions'
import { ROOMS_TEXT_MAX } from './writeTools'
import { listSchema, NUMBER, objectSchema, projectOf, STRING, ToolRefusal, type GridTool } from './toolkit'

const TABLE_SCHEMA = {
  ...objectSchema({
    columns: listSchema(STRING),
    rows: listSchema(objectSchema({ key: STRING, label: STRING, unit: STRING, values: { ...listSchema(NUMBER), description: 'One figure per column, in the row\'s unit (metres, square metres or a count); 0 where the plan has none.' } })),
  }),
  description: 'The take-off table across the plans: a column per plan (its size\'s name or its file), a row per figure.',
}

const CHANGE_SCHEMA = listSchema(objectSchema({ key: STRING, label: STRING, unit: STRING, column: STRING, before: NUMBER, after: NUMBER, change: NUMBER }))

const DESIGN_ARG = {
  type: 'string',
  required: true,
  maxLength: PATH_MAX,
  description: `The design file, inside the project, ending in ${SIZES_SUFFIX}; each size's plan is written beside it as <name>-<size>.json unless the size names its file.`,
  examples: [`cabin${SIZES_SUFFIX}`, `types/flat-a${SIZES_SUFFIX}`],
} as const

const SIZE_EXAMPLE = [
  { name: 'small', values: { width: 4, depth: 5 } },
  { name: 'medium', values: { width: 5, depth: 6 } },
  { name: 'large', values: { width: 6, depth: 7 }, file: 'cabin-large.json' },
]

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The table, and the difference when there is one, as the answer's lines. */
function tableAnswer(table: SizesTable, difference: readonly RowChange[] | null, after: string): string[] {
  return [
    `Take-off across ${table.columns.length === 1 ? 'the one plan' : `the ${table.columns.length} plans`}, as grid_takeoff measures each (slab and roof assumed from the outlines):`,
    ...tableLines(table),
    ...(difference === null ? [] : difference.length === 0 ? [`No figure of the table changed ${after}.`] : [`What changed ${after}:`, ...differenceLines(difference)]),
  ]
}

/** A sizes refusal, a path refusal or a busy plan as the tool's refusal. */
function refused(error: unknown): unknown {
  if (error instanceof SizesRefused || error instanceof PathRefused || error instanceof PlanBusy || error instanceof PlanRefused) return new ToolRefusal(error.message, { cause: error })
  return error
}

export const writeSizesTool: GridTool = {
  name: 'grid_write_sizes',
  title: 'Write one design in several sizes',
  hint: 'write-file',
  description:
    'Use this when one design is wanted in several sizes, or a change must reach every size of it: "the cabin in three sizes, 4, 5 and 6 m wide", "make the windows 1.4 m wide in all the sizes", "the same flat type 6.5 and 7.2 m deep". '
    + 'It keeps the design once in its file (design): rooms text with $name for each figure that changes with the size, the sizes with their figures, the wall, door and window types every size shares and which parts take them, and writes every size\'s plan from it in one call, through the same writer as grid_write_rooms. '
    + 'Called again with only what changes (types, parts, sizes or rooms; the rest is the design\'s), it writes every size again: a type changed here is changed in every size. A type in types is given by its id, with only the values that change; a new type with its name. parts gives a wall, door or window its type by id in every size; a door or window then takes the type\'s size, its near edge where the text put it; a wall keeps the thickness the text gives it. '
    + 'It answers with one take-off table across the sizes and, when the sizes were there before, every figure that changed in each. A size changed since the design wrote it (by another tool) is refused unless replace is true, and every size written can be undone with grid_undo on its plan. '
    + 'Do not use for one plan (grid_write_rooms), an option to try (grid_copy_plan), or to read the sizes back (grid_sizes). Lengths are metres.',
  args: {
    design: DESIGN_ARG,
    rooms: {
      type: 'string',
      lines: true,
      maxLength: ROOMS_TEXT_MAX,
      description: 'The design\'s rooms text, as grid_write_rooms takes it, with $name where a figure changes with the size ($width, $depth). Needed the first time; the design\'s own when left out.',
      examples: ['walls outside 0.2 inside 0.1 height 2.6\nroom living "Living" living $width x $depth at 0,0\nwindow w1 in living south, 1.0 from west, 1.2 wide, sill 0.9, height 1.2'],
    },
    sizes: {
      type: 'object',
      description: `The sizes, up to ${SIZES_MAX}: each a name, its figures (one for every $name the text uses) and, if not <name>-<size>.json beside the design, its plan file. Needed the first time; the design's own when left out.`,
      examples: [SIZE_EXAMPLE],
      schema: { type: 'array', minItems: 1, maxItems: SIZES_MAX, items: { type: 'object', properties: { name: { type: 'string', maxLength: 40 }, values: { type: 'object' }, file: { type: 'string', maxLength: PATH_MAX } }, required: ['name', 'values'], additionalProperties: false } },
      read: (value) => value,
    },
    types: {
      type: 'object',
      description: 'The types every size shares, as the plan file holds them (walls, doors, windows, defaults), merged into the design\'s by id: give a type\'s id and only the values that change; a new type also its name.',
      examples: [{ windows: [{ id: 'W1', width: 1.4 }] }, { windows: [{ id: 'W1', name: 'Cabin window', width: 1.2, height: 1.2, sill: 0.9 }], doors: [{ id: 'D1', name: 'Front door', width: 0.9 }] }],
      schema: { type: 'object', properties: { walls: { type: 'array' }, doors: { type: 'array' }, windows: { type: 'array' }, defaults: { type: 'object' } }, additionalProperties: false },
      read: (value) => value,
    },
    parts: {
      type: 'object',
      description: 'Walls, doors and windows by id, each to the id of the type it takes in every size; null takes a part\'s type away. Merged into the design\'s.',
      examples: [{ w1: 'W1', w2: 'W1', front: 'D1' }, { w2: null }],
      schema: { type: 'object', properties: {}, additionalProperties: { type: ['string', 'null'], maxLength: 64 } },
      read: (value) => {
        if (!isRecord(value)) throw new ToolRefusal('parts is an object of part ids to type ids.')
        return value
      },
    },
    replace: { type: 'boolean', description: 'true to write over a size changed since the design wrote it, or a plan already at a size\'s file. Refused when left out.', examples: [true] },
  },
  outputSchema: objectSchema({
    design: { type: 'string', description: 'The design file written, inside the project.' },
    made: { type: 'boolean', description: 'True when the call made the design; false when it changed one there.' },
    said: { ...listSchema(STRING), description: 'What changed in the design\'s types and parts, each in words.' },
    written: listSchema(objectSchema({ size: { type: 'string', description: 'The size\'s name.' }, file: STRING, rooms: NUMBER, toLookAt: { type: 'object' }, typed: { ...listSchema(STRING), description: 'The doors and windows that took their type\'s values over the text\'s, each with the values it gave up, in words.' } })),
    table: TABLE_SCHEMA,
    difference: { type: ['array', 'null'] },
  }),
  run(args, context) {
    const project = projectOf(context)
    try {
      const done = writeSizes(project, args['design'] as string, {
        ...(args['rooms'] === undefined ? {} : { rooms: args['rooms'] as string }),
        ...(args['sizes'] === undefined ? {} : { sizes: args['sizes'] }),
        ...(args['types'] === undefined ? {} : { types: args['types'] }),
        ...(args['parts'] === undefined ? {} : { parts: args['parts'] }),
        ...(args['replace'] === true ? { replace: true } : {}),
        tool: 'grid_write_sizes',
        via: VIA_SERVER,
      })
      const lines = [
        `${done.made ? 'Made' : 'Wrote'} the design ${quoted(done.design)} and its ${done.written.length === 1 ? 'one size' : `${done.written.length} sizes`}: ${done.written.map((w) => `${w.size} → ${quoted(w.file)} (${w.rooms} room${w.rooms === 1 ? '' : 's'})`).join(', ')}.`,
        ...(done.said.length === 0 ? [] : [`In the design: ${done.said.join('; ')}.`]),
        ...done.written.filter((w) => w.typed.length > 0).slice(0, 1).map((w) => `Parts that take the type's values over the text's: ${w.typed.join(', ')}.`),
        ...done.written.filter((w) => w.toLookAt.after > 0).map((w) => `${w.size}: grid check lists ${w.toLookAt.after} thing${w.toLookAt.after === 1 ? '' : 's'} to look at.`),
        ...tableAnswer(done.table, done.difference, 'from the plans before this call'),
      ]
      return { text: lines.join('\n'), data: { ...done } }
    } catch (error) {
      throw refused(error)
    }
  },
}

export const sizesTool: GridTool = {
  name: 'grid_sizes',
  title: 'Read a design\'s sizes and their take-off',
  hint: 'read',
  description:
    'Use this when the person asks about the sizes of one design or for a parts or take-off table side by side: "what sizes does the cabin come in", "the parts list for all three sizes", "compare the take-off of these plans", "which size was edited by hand". '
    + 'With design it gives the design\'s sizes, each size\'s plan file and its state (as the design wrote it, changed since, not written by the design, or not there), the types they share, and one take-off table across the sizes: floor, ceiling, skirting and wall face, walls by kind and by type, doors and windows by type or size, slab and roof, a column per size. For a size changed since the design wrote it, what changed in its column. With plans instead, the same table across any 2 to 12 plans. '
    + 'Do not use to write or change the sizes (grid_write_sizes), for one plan\'s take-off with its rules (grid_takeoff) or for the areas and the rooms that differ between options (grid_compare). Figures are in metres.',
  args: {
    design: { ...DESIGN_ARG, required: false, description: `The design file, ending in ${SIZES_SUFFIX}. Give design or plans.` },
    plans: { type: 'array', description: 'Plan files to tabulate side by side instead of a design, 2 to 12, inside the project.', examples: [['cabin-small.json', 'cabin-large.json']], items: { maxLength: PATH_MAX }, minItems: 2, maxItems: SIZES_MAX },
  },
  outputSchema: objectSchema({
    design: { type: ['string', 'null'], description: 'The design file read; null when plans were named instead.' },
    sizes: { ...listSchema(objectSchema({ name: STRING, file: STRING, state: { type: 'string', description: 'The size\'s plan against the design: as written, changed since written, not written by the design, or not there.' }, values: { type: 'object', description: 'The size\'s figures by name, as the design gives them.' } })), description: 'The design\'s sizes, each with its plan file, its state and its figures.' },
    table: TABLE_SCHEMA,
    changed: CHANGE_SCHEMA,
  }),
  run(args, context) {
    const project = projectOf(context)
    const design = args['design'] as string | undefined
    const plans = args['plans'] as string[] | undefined
    if ((design === undefined) === (plans === undefined)) throw new ToolRefusal('Give design (a design file) or plans (the plan files to tabulate), one of them.')
    try {
      if (plans !== undefined) {
        const read = plans.map((file) => ({ label: file, plan: loadPlan(project, file).plan }))
        const table = sizesTable(read)
        return { text: tableAnswer(table, null, '').join('\n'), data: { design: null, sizes: [], table, changed: [] } }
      }
      if (!isDesignFile(design!)) throw new ToolRefusal(`design must name a file ending in ${SIZES_SUFFIX}: got ${quoted(design!)}.`)
      const held = readDesign(project, design!)
      if (held === null) throw new ToolRefusal(`${quoted(design!)} holds no design: grid_write_sizes makes one.`)
      const sizes = held.sizes.map((size) => ({ name: size.name, file: size.file, state: sizeState(project, held, size), values: size.values }))
      const table = sizesTable(plansOfSizes(project, held.sizes))
      // For each size changed since the design wrote it, its column then (the plan its log kept) against now.
      const then = held.sizes.flatMap((size) => {
        const wrote = held.written?.[size.name]
        if (wrote === undefined || sizes.find((s) => s.name === size.name)!.state !== 'changed since written') return []
        const text = checkpointText(project, size.file, wrote)
        if (text === null) return []
        try {
          return [{ label: size.name, plan: loadPlanText(project, size.file, text, project.resolve(size.file)).plan }]
        } catch {
          return []
        }
      })
      const changed = then.length === 0 ? [] : tableDifference(sizesTable(then), table)
      const types = held.types
      const typeCount = (types?.walls?.length ?? 0) + (types?.doors?.length ?? 0) + (types?.windows?.length ?? 0)
      const lines = [
        `Design ${quoted(design!)}: ${sizes.length === 1 ? 'one size' : `${sizes.length} sizes`}, ${typeCount === 0 ? 'no shared types' : `${typeCount} shared type${typeCount === 1 ? '' : 's'}`}.`,
        ...sizes.map((s) => `${s.name} → ${quoted(s.file)}: ${s.state}; ${Object.entries(s.values).map(([k, v]) => `$${k}=${v}`).join(' ')}.`),
        ...tableAnswer(table, then.length === 0 ? null : changed, 'in the sizes changed since the design wrote them'),
      ]
      return { text: lines.join('\n'), data: { design: design!, sizes, table, changed } }
    } catch (error) {
      throw refused(error)
    }
  },
}

export const SIZES_TOOLS: readonly GridTool[] = [writeSizesTool, sizesTool]
