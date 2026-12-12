/**
 * The reading commands (CMD-48): `grid areas`, `schedule`, `takeoff`, `measure`, `count`, `find`,
 * `fields`, `compare`, `brief` and `ci` (QAR-22), each one of the tool server's reading tools, run
 * the way the server runs it, so a shell, a script or CI gets the answer an agent gets.
 *
 * A command's options are its tool's arguments, with dashes for underscores, as `grid edit`'s
 * verbs take theirs; the plan file is the one file it names, or the project's own plan. It prints
 * the tool's text; `--json` prints exactly the tool's structured answer, never shortened;
 * `--csv` the table, where the answer is one; and `--fail-on` makes it exit 3 when the answer
 * holds the condition named, after printing it.
 */
import { openProject } from '../fs/projectFiles'
import { serverTool, GRID_TOOLS } from '../mcp/serveTools'
import { readArgs, ToolRefusal, type GridTool } from '../mcp/toolkit'
import { REFUSAL_DATA_NAME } from '../refusal/record'
import { CI_OPTIONS, runCiOptions } from '../ci/command'
import { HookRefused } from '../ci/hook'
import { asOptions, optionOf, valueOf, withBooleanWords } from './edit'
import { DETAIL_ASKED_COMMAND, DETAIL_OPTION, helpText, parseOptions, PROJECT_OPTION, textOf, UsageError, type OptionSpecs } from './options'

/** A reading tool refused the call: one line, exit 1. */
export class ReadCommandRefused extends Error {
  override readonly name = 'ReadCommandRefused'
  /** MSG-40: the code and line of the tool's refusal, kept for the record `--json` prints. */
  readonly code: string | undefined
  readonly line: number | null
  constructor(message: string, options: { readonly cause?: unknown; readonly code?: string; readonly line?: number | null } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.code = options.code
    this.line = options.line ?? null
  }
}

type Data = Readonly<Record<string, unknown>>

/** MSG-40: the code and line of the record a tool's refusal carries. */
function refusalOf(data: Data | undefined): { code?: string; line?: number | null } {
  const record = data?.[REFUSAL_DATA_NAME] as { code?: unknown; line?: unknown } | undefined
  return {
    ...(typeof record?.code === 'string' ? { code: record.code } : {}),
    ...(typeof record?.line === 'number' ? { line: record.line } : {}),
  }
}

/** A condition `--fail-on` names: what it means, and whether the answer holds it. */
interface Condition {
  readonly help: string
  /** Why the condition means nothing for this call, before anything runs; null when it does. */
  readonly refuse?: (args: Readonly<Record<string, unknown>>) => string | null
  readonly holds: (data: Data) => boolean
}

interface ReadCommand {
  readonly tool: GridTool['name']
  readonly usage: string
  readonly summary: string
  /** The tool's arguments the command line gives in its own way, or never. */
  readonly without?: readonly string[]
  /** How the answer is a table: the tool's own CSV, the command's own, or none. */
  readonly csv?: 'tool' | ((data: Data) => string)
  readonly failOn: Readonly<Record<string, Condition>>
  /** QAR-22: what makes it exit 3 with no `--fail-on` given: `grid ci`'s contradictions. */
  readonly fails?: (data: Data) => boolean
  /** QAR-22: options of the command's own, beside its tool's: `grid ci`'s. */
  readonly own?: OptionSpecs
}

const list = (value: unknown): readonly Record<string, unknown>[] => (Array.isArray(value) ? (value as Record<string, unknown>[]) : [])
export const READ_COMMANDS: Readonly<Record<string, ReadCommand>> = {
  areas: {
    tool: 'grid_areas',
    usage: 'grid areas [<plan.json>] [options] [--json | --csv] [--fail-on unproven] [--project <folder>]',
    summary: 'Prints the net, gross internal and gross external areas, by floor, room and use, as grid_areas gives them.',
    csv: 'tool',
    failOn: {
      unproven: { help: 'a figure is not proven from the drawing', holds: (data) => Object.values((data['states'] ?? {}) as Record<string, { state?: unknown }>).some((figure) => figure?.state !== 'proven') },
    },
  },
  schedule: {
    tool: 'grid_schedule',
    usage: 'grid schedule [<plan.json>] [--of rooms|openings|doors|windows|flats|finishes|fixtures] [options] [--json | --csv] [--fail-on found|none] [--project <folder>]',
    summary: 'Prints a schedule of rooms, doors, windows, flats, finishes or fixtures, as grid_schedule gives it.',
    csv: 'tool',
    failOn: {
      found: { help: 'the schedule has at least one row', holds: (data) => list(data['rows']).length > 0 },
      none: { help: 'the schedule has no row', holds: (data) => list(data['rows']).length === 0 },
    },
  },
  takeoff: {
    tool: 'grid_takeoff',
    usage: 'grid takeoff [<plan.json>] [--for estimate|change] [--by room|wall] [options] [--json | --csv] [--fail-on assumed] [--project <folder>]',
    summary: 'Prints the quantities to build it: walls, floors, ceilings, skirting and wall faces, and with --for a bill of quantities, as grid_takeoff gives them.',
    csv: 'tool',
    failOn: {
      assumed: {
        help: 'a line of the bill is assumed, not measured (with --for)',
        refuse: (args) => (args['for'] === undefined ? '--fail-on assumed goes with --for estimate or --for change: only a bill has lines that may be assumed.' : null),
        holds: (data) => list(data['lines']).some((line) => line['assumed'] === true),
      },
    },
  },
  // SHT-79: a drawing part, the one reading command that writes a file: the part and its anchors.
  part: {
    tool: 'grid_part',
    usage: 'grid part [<plan.json>] --kind plan|elevation|section|roof|site|interior|type|detail|opening-type|structure|setting-out [--floor <id>] [--side n|e|s|w] [--section <name>] [--room <id> --wall <way>] [--type <id|mark>] [--junction <name>] --scale <N> [--turn 0|90|180|270] [--frame building|floors] [--layers <json>] --out <file.svg> [--json] [--project <folder>]',
    summary: 'Writes one drawing as a part for a page you compose (a floor\'s plan, an elevation, a section, the roof or site plan, a room\'s wall, a wall, floor or roof type, a detail, a door or window type, a structure plan or the setting-out): an SVG of the drawing alone in mm, and its anchors beside it as <name>.part.json.',
    failOn: {},
  },
  // SHT-90: the plan's key figures, each with its value, unit, printed text and the words it answers to.
  figures: {
    tool: 'grid_figures',
    usage: 'grid figures [<plan.json>] [--json] [--project <folder>]',
    summary: 'Prints the plan\'s key figures as the cover prints them, each with its value, unit, printed text in the plan\'s units and the words a page names it by: the footprint and plot, the areas, the outdoor spaces, the storeys, the heights, the roof pitches, the glass and the counts.',
    failOn: {},
  },
  ci: {
    tool: 'grid_ci',
    usage: 'grid ci [<plan.json>] [--json] [--fail-on warn] [--composed <set.pdf>] [--sheets own|both] [--project <folder>] | grid ci <file>... --plans-only | grid ci --install-hook',
    summary: 'Checks the whole set against itself, the plan, the brief beside it and the firm\'s sheet list, as grid_ci does, and exits 3 when a finding fails, with no --fail-on.',
    failOn: {
      warn: { help: 'a finding warns, as well as when one fails', holds: (data) => Number(data['warns']) > 0 },
    },
    fails: (data) => data['pass'] === false,
    own: CI_OPTIONS,
  },
}

export function isReadCommand(name: string): boolean {
  return Object.hasOwn(READ_COMMANDS, name)
}

const toolOf = (command: ReadCommand): GridTool => GRID_TOOLS.find((tool) => tool.name === command.tool)!

/**
 * A tool's refusal with its arguments spelt as the command line's options: `of=openings` as
 * `--of openings`, and a name with an underscore, which is no word of a sentence, wherever it is.
 */
function spelt(message: string, tool: GridTool): string {
  let text = asOptions(message, tool)
  for (const name of Object.keys(tool.args)) {
    text = text.replace(new RegExp(`\\b${name}=`, 'g'), `${optionOf(name)} `)
    if (name.includes('_')) text = text.replace(new RegExp(`(?<!-)\\b${name}\\b`, 'g'), optionOf(name))
  }
  return text
}

/** The command's own arguments: the tool's, less the plan and those it gives otherwise. */
function argsOf(command: ReadCommand, tool: GridTool): [string, GridTool['args'][string]][] {
  const without = new Set(['plan', ...(command.without ?? [])])
  return Object.entries(tool.args).filter(([name]) => !without.has(name))
}

export function readOptions(command: ReadCommand): OptionSpecs {
  const tool = toolOf(command)
  const specs: Record<`--${string}`, { takesValue: boolean; help: string }> = {}
  for (const [name, spec] of argsOf(command, tool)) specs[optionOf(name)] = { takesValue: spec.type !== 'boolean', help: spec.description }
  specs['--json'] = { takesValue: false, help: "Print exactly the tool's structured answer, as JSON." }
  // CMD-146: the answer short unless --detail.
  Object.assign(specs, DETAIL_OPTION)
  if (command.csv !== undefined) specs['--csv'] = { takesValue: false, help: 'Print the table as comma-separated values, its header on line 1.' }
  const conditions = Object.entries(command.failOn)
  if (conditions.length > 0) specs['--fail-on'] = { takesValue: true, help: `Exit 3, after printing the answer, when ${conditions.map(([word, condition]) => `${word}: ${condition.help}`).join('; ')}.` }
  return { ...specs, ...(command.own ?? {}), ...PROJECT_OPTION, '--help': { takesValue: false, help: 'Show this help.' } }
}

/** The plan files and the rest of the arguments the positionals give. */
function positionalArgs(name: string, positionals: readonly string[], tool: GridTool, given: Record<string, unknown>): void {
  if (positionals.includes('-')) throw new UsageError(`${name} reads a plan from a file, not from standard input: name the file.`)
  if (name === 'compare') {
    if (positionals.length < 2 || positionals.length > 6) throw new UsageError(`compare takes 2 to 6 plan files, the first compared with each of the others, but was given ${positionals.length}: grid_compare a.json b.json.`)
    given['plans'] = [...positionals]
    return
  }
  let rest = positionals
  if (name === 'measure') {
    const whats = (tool.args['what'] as { enum?: readonly string[] }).enum ?? []
    const [first] = positionals
    if (first !== undefined && whats.includes(first)) {
      if (given['what'] !== undefined) throw new UsageError(`measure was given what to measure twice: as ${JSON.stringify(first)} and with --what. Give it once.`)
      given['what'] = first
      rest = positionals.slice(1)
    } else if (given['what'] === undefined) throw new UsageError(`measure needs what to measure, as its first word: ${whats.join(', ')}.`)
  }
  if (rest.length > 1) throw new UsageError(`${name} takes one plan file, but was given ${rest.length}.`)
  if (rest[0] !== undefined) given['plan'] = rest[0]
}

/**
 * Runs one reading command. Resolves to whether the answer holds the `--fail-on` condition, for
 * the command to exit 3.
 */
export async function runRead(name: string, args: readonly string[], cwd: string, stdout: (text: string) => void): Promise<boolean> {
  const command = READ_COMMANDS[name]!
  const tool = toolOf(command)
  const options = readOptions(command)
  const parsed = parseOptions(name, withBooleanWords(args, tool), options)
  if (parsed.values.has('--help')) {
    stdout(helpText(command.usage, `${command.summary} ${tool.description.replace(/^Use this when /, 'For when ')}`, options))
    return false
  }
  const json = parsed.values.has('--json')
  const asCsv = parsed.values.has('--csv')
  if (json && asCsv) throw new UsageError('--json and --csv were both given: give one.')
  const failWord = textOf(parsed, '--fail-on')
  const condition = failWord === undefined ? undefined : command.failOn[failWord]
  if (failWord !== undefined && (condition === undefined || !Object.hasOwn(command.failOn, failWord))) {
    throw new UsageError(`--fail-on takes ${Object.keys(command.failOn).join(' or ')}.`)
  }
  if (name === 'ci') {
    // QAR-25: with the tool's other arguments for each plan, the lock among them.
    const run = (file: string, args: Readonly<Record<string, unknown>>) => serverTool(tool, { project: openProject(textOf(parsed, '--project'), cwd, 'project'), detailAsked: DETAIL_ASKED_COMMAND }).call({ ...args, plan: file, whole: true, detail: parsed.values.has('--detail') })
    const ran = await runCiOptions(
      parsed,
      () => openProject(textOf(parsed, '--project'), cwd, 'project'),
      async (file, args) => {
        const answer = await run(file, args)
        if (answer.isError === true) throw new ReadCommandRefused(spelt(answer.text, tool).replace(/\s+/g, ' ').trim(), refusalOf(answer.data))
        return { text: answer.text, data: answer.data ?? {} }
      },
      (data) => condition?.holds(data) ?? false,
      stdout
    ).catch((error: unknown) => {
      if (error instanceof HookRefused) throw new ReadCommandRefused(error.message)
      throw error
    })
    if (ran !== null) return ran
  }
  const given: Record<string, unknown> = {}
  for (const [arg, spec] of argsOf(command, tool)) {
    const value = parsed.values.get(optionOf(arg))
    if (value !== undefined) given[arg] = valueOf(arg, spec, value)
  }
  positionalArgs(name, parsed.positionals, tool, given)
  if (asCsv && command.csv === 'tool') {
    if (given['format'] === 'text') throw new UsageError('--csv and --format text were both given: give one.')
    given['format'] = 'csv'
  }
  let checked: Record<string, unknown>
  try {
    checked = readArgs(tool, given)
  } catch (error) {
    if (error instanceof ToolRefusal) throw new UsageError(spelt(error.message, tool))
    throw error
  }
  const refused = condition?.refuse?.(checked) ?? null
  if (refused !== null) throw new UsageError(refused)
  const project = openProject(textOf(parsed, '--project'), cwd, 'project')
  // The tool server's own path, so the text and the data are the server's; whole, never cut to
  // the size budget. CMD-146: the text short, as the server's, unless --detail.
  const answer = await serverTool(tool, { project, detailAsked: DETAIL_ASKED_COMMAND }).call({ ...given, whole: true, detail: parsed.values.has('--detail') })
  if (answer.isError === true) throw new ReadCommandRefused(spelt(answer.text, tool).replace(/\s+/g, ' ').trim(), refusalOf(answer.data))
  const data = answer.data ?? {}
  if (json) stdout(`${JSON.stringify(data, null, 2)}\n`)
  else if (asCsv && typeof command.csv === 'function') stdout(command.csv(data))
  else stdout(answer.text.endsWith('\n') ? answer.text : `${answer.text}\n`)
  return (condition?.holds(data) ?? false) || (command.fails?.(data) ?? false)
}
