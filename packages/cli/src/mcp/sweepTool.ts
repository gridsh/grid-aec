/**
 * CMD-124: `grid_sweep_rooms` writes one plan per row of a table from one rooms-text template
 * (`sweep/template.ts`), through the rooms-text compiler as `grid_write_rooms` does, and answers
 * one table of totals (`sweep/totals.ts`), written as a CSV beside the plans. Each variant is a new
 * file under `out`; a plan already there is refused unless `replace`, and nothing else is changed.
 */
import { PlanRefused } from '../command/plan'
import { refusePlanTarget } from '../command/planFile'
import { readRoomsFile, RoomsRefused, writeRoomsIntoProject } from '../command/write'
import { PlanBusy, readRevision, withPlanLock } from '../edit/revision'
import { CSV_BYTE_ORDER_MARK, tableCsv } from '../export/table'
import { PATH_MAX, PathRefused, type Project } from '../fs/projectFiles'
import { fillTemplate, placeholdersOf, readSweepRows, SWEEP_ROWS_MOST, SweepRefused, VARIANT_KEY, type SweepRow } from '../sweep/template'
import { FIGURE_COLUMNS, sweepFigures, sweepTable, type SweepFigures, type SweepTotal } from '../sweep/totals'
import { recordChange } from '../versions/history'
import { VIA_SERVER } from './revisions'
import { listSchema, NULLABLE_NUMBER, NULLABLE_STRING, NUMBER, objectSchema, projectOf, readPlan, STRING, ToolRefusal, type GridTool } from './toolkit'
import { ROOMS_TEXT_MAX } from './writeTools'

/** The folder a sweep writes into when the call names none, and the CSV's name there. */
const SWEEP_FOLDER = 'sweep'
const SWEEP_CSV = 'sweep.csv'
/** The longest problem a refused row keeps, in characters. */
const PROBLEM_MAX = 400

const quoted = (text: string): string => JSON.stringify(text)

const FIGURES_OUTPUT = objectSchema(Object.fromEntries(FIGURE_COLUMNS.map((column) => [column, column === 'rooms' || column === 'bedrooms' || column === 'toLookAt' ? NUMBER : NULLABLE_NUMBER])))

const SWEEP_OUTPUT = objectSchema({
  folder: STRING,
  csv: STRING,
  placeholders: listSchema(STRING),
  written: { ...NUMBER, description: 'How many variants were written as plans. A count.' },
  refused: { ...NUMBER, description: 'How many variants were refused, with nothing written for them. A count.' },
  variants: listSchema(objectSchema({ variant: STRING, file: NULLABLE_STRING, values: { type: 'object' }, figures: { ...FIGURES_OUTPUT, type: ['object', 'null'] }, problem: NULLABLE_STRING })),
})

/** The folder as given, with no `/` at its end. */
function folderOf(given: unknown): string {
  // As given, so a refusal names the path the call sent; only a / at its end is taken off.
  const folder = typeof given === 'string' ? given.replace(/\/+$/, '') : SWEEP_FOLDER
  if (folder === '' || folder === '.') throw new ToolRefusal('out names the folder the variants are written into, inside the project: name one, such as sweep or options/widths.')
  return folder
}

/** A refused row's problem, in one line, as long as a table cell needs. */
function problemOf(error: Error): string {
  const line = error.message.replace(/\s+/g, ' ').trim()
  return line.length > PROBLEM_MAX ? `${line.slice(0, PROBLEM_MAX - 1)}…` : line
}

/** A row in the answer: its variant and values, then its figures or why it was not written. */
function totalLine(total: SweepTotal, placeholders: readonly string[]): string {
  const values = placeholders.map((name) => `${name} ${total.values[name]}`).join(', ')
  const head = `${total.variant} (${values})`
  if (total.figures === null) return `${head}: not written: ${total.problem}`
  const f: SweepFigures = total.figures
  const gross = f.grossInternal === null ? 'gross internal not known' : `gross internal ${f.grossInternal} m²`
  return `${head}: ${f.rooms} rooms, ${f.bedrooms} bedrooms, net ${f.net} m², ${gross}, ${f.toLookAt} to look at.`
}

/** Writes one row's plan and measures it; a refusal of its text is the row's problem. */
function writeRow(project: Project, context: Parameters<GridTool['run']>[1], template: string, row: SweepRow, file: string, replace: boolean): SweepTotal {
  const text = fillTemplate(template, row.values)
  try {
    return withPlanLock(project, file, () => {
      const before = readRevision(project, file)
      const done = writeRoomsIntoProject(project, text, file, { replace })
      recordChange(project, file, before, { tool: 'grid_sweep_rooms', via: VIA_SERVER })
      // The file as the call names it, from the project folder: the write's own is as a person reads it.
      const { loaded } = readPlan(context, file)
      return { variant: row.variant, file, values: row.values, figures: sweepFigures(loaded.plan, done.toLookAt.after), problem: null }
    })
  } catch (error) {
    // A plan another call is writing is that row's problem too: the rows before it are written.
    if (error instanceof RoomsRefused || error instanceof PlanRefused || error instanceof PlanBusy) return { variant: row.variant, file: null, values: row.values, figures: null, problem: problemOf(error) }
    throw error
  }
}

export const SWEEP_ROOMS_TOOL: GridTool = {
  name: 'grid_sweep_rooms',
  title: 'Write one plan per row from a rooms-text template',
  hint: 'write-file',
  description:
    'Use this when the person wants one layout tried at several sizes or counts and the results side by side: "the living room at 4.0, 4.4 and 4.8 m wide", "try 2 and 3 bedrooms at each depth", "which width gives 70 m² net". '
    + 'rooms (or roomsFile) is rooms text, as grid_write_rooms takes it, with each value that changes written as a placeholder, {{name}}; params is a table, one row per variant, each an object giving every placeholder its value (a number in metres, or one line of text), and variant to name the row\'s plan file (v1, v2 ... when left out). '
    + `Each row is written as its own plan, out/<variant>.json (out is sweep when left out), and the answer is one table of totals, a row per variant: rooms, bedrooms, net, gross internal and gross external area in square metres, net to gross, circulation share and what grid_check lists, measured as grid_compare measures options; the same table is written as out/${SWEEP_CSV}. `
    + 'A row whose rooms text is refused (a room that no longer fits) is a row of the table with its problem and no figures, and the other rows are still written. '
    + `Refused with nothing written: a placeholder some row does not fill, a value no placeholder takes, a variant named twice, more than ${SWEEP_ROWS_MOST} rows, and a variant's plan already there unless replace is true. No plan already there is changed otherwise, and the template is never written as a plan. `
    + 'Do not use for one plan (grid_write_rooms), for the options of a first layout from the brief (grid_write_rooms layout with options), or to copy a plan to change it by hand (grid_copy_plan). Compare two variants in full with grid_compare.',
  args: {
    rooms: { type: 'string', lines: true, maxLength: ROOMS_TEXT_MAX, description: 'The rooms text template, as grid_write_rooms takes it, with each value that changes written {{name}}. Pass it or roomsFile.', examples: ['walls outside 0.3 inside 0.1 height 2.6\nroom living "Living" living {{width}} x 4.2\nroom bed "Bedroom" bedroom 3.2 x 4.2 east of living\ndoor d1 between living and bed, centred, 0.8 wide\ndoor front in living south, centred, 0.9 wide, opens in'] },
    roomsFile: { type: 'string', maxLength: PATH_MAX, description: 'In place of rooms: the template as a rooms text file, as a path inside the project folder.', examples: ['house.rooms'] },
    params: {
      type: 'object',
      description: `The rows, one per variant, each an object giving every placeholder its value (a number in metres, or one line of text) and, as variant, the name of its plan file. 1 to ${SWEEP_ROWS_MOST} rows.`,
      examples: [[{ variant: 'narrow', width: 4 }, { variant: 'wide', width: 4.8 }]],
      schema: { type: 'array', minItems: 1, maxItems: SWEEP_ROWS_MOST, items: { type: 'object', properties: { [VARIANT_KEY]: { type: ['string', 'number'] } }, additionalProperties: { type: ['string', 'number'] } } },
      read: (value) => {
        if (!Array.isArray(value) || value.length < 1 || value.length > SWEEP_ROWS_MOST) throw new ToolRefusal(`params takes a list of 1 to ${SWEEP_ROWS_MOST} rows.`)
        return value
      },
      required: true,
    },
    out: { type: 'string', maxLength: PATH_MAX, description: `The folder inside the project the variants' plans and ${SWEEP_CSV} are written into. ${SWEEP_FOLDER} when left out.`, examples: ['sweep', 'options/widths'] },
    replace: { type: 'boolean', description: 'true to write over variants\' plans already there. Refused when left out.', examples: [true] },
  },
  outputSchema: SWEEP_OUTPUT,
  run(args, context) {
    const project = projectOf(context)
    if ((args['rooms'] === undefined) === (args['roomsFile'] === undefined)) throw new ToolRefusal('Pass rooms (the rooms text template) or roomsFile (a rooms text file in the project): one of the two.')
    const folder = folderOf(args['out'])
    const replace = args['replace'] === true
    try {
      // The folder first, so a path out of the project is refused before anything is read or written.
      project.resolve(folder)
      const template = args['roomsFile'] === undefined ? (args['rooms'] as string) : readRoomsFile(project, args['roomsFile'] as string)
      const rows = readSweepRows(template, args['params'] as unknown[])
      const placeholders = placeholdersOf(template)
      const files = rows.map((row) => `${folder}/${row.variant}.json`)
      for (const file of files) refusePlanTarget(project, file)
      const there = files.filter((file) => project.exists(file))
      if (!replace && there.length > 0) {
        throw new ToolRefusal(`${there.length === 1 ? `${quoted(there[0]!)} holds a plan already` : `${there.length} variants' plans are there already, ${quoted(there[0]!)} first`}: pass replace=true to write over ${there.length === 1 ? 'it' : 'them'}, or name another out. Nothing was written.`)
      }
      const totals = rows.map((row, k) => writeRow(project, context, template, row, files[k]!, replace))
      const table = sweepTable(placeholders, totals)
      const csv = project.relative(project.writeFile(`${folder}/${SWEEP_CSV}`, CSV_BYTE_ORDER_MARK + tableCsv(table, 'point')))
      const written = totals.filter((total) => total.figures !== null).length
      const refused = totals.length - written
      const lines = [
        `Wrote ${written} of ${totals.length} variant${totals.length === 1 ? '' : 's'} into ${quoted(folder)}, the totals in ${quoted(csv)}${refused === 0 ? '' : `; ${refused} not written`}:`,
        ...totals.map((total) => `  ${totalLine(total, placeholders)}`),
        'Areas in square metres. Read a variant whole by naming its file as plan; compare two with grid_compare.',
      ]
      return { text: lines.join('\n'), data: { folder, csv, placeholders, written, refused, variants: totals } }
    } catch (error) {
      if (error instanceof SweepRefused) throw new ToolRefusal(`${error.message} Nothing was written.`, { cause: error })
      if (error instanceof PlanBusy) throw new ToolRefusal(error.message, { cause: error })
      if (error instanceof PlanRefused || error instanceof PathRefused) throw new ToolRefusal(/nothing (was|is) written/i.test(error.message) ? error.message : `${error.message} Nothing was written.`, { cause: error })
      throw error
    }
  },
}
